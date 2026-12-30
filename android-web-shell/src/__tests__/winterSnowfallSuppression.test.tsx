import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectShadowAccountSurfaceActive,
  detectShadowSnowfallSuppressedSurface,
} from '../shell/hostRuntimeHooks';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';
import { detectDocumentSnowfallSuppressedSurface } from '../winter/snowfallSurface';
import { WinterSnowfallOverlay } from '../winter/WinterSnowfallOverlay';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function createMockCanvasContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    setTransform: vi.fn(),
    createRadialGradient: vi.fn(() => gradient),
    fillStyle: '#ffffff',
    strokeStyle: '#ffffff',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

const DEFAULT_HOST_PROPS: LynxHostBridgeBaseProps = {
  theme: 'dark',
  themePreference: 'dark',
  themePreset: 'apple-glass',
  systemTheme: 'dark',
  locale: 'vi',
  safeAreaTop: 0,
  safeAreaBottom: 0,
  snowfallEnabled: true,
  keyboardHeightDp: 0,
  keyboardVisible: false,
};

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('WinterSnowfallOverlay and useLynxHostBridge Account/Auth snowfall suppression', () => {
  let mountContainer: HTMLDivElement;
  let root: Root | null = null;
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    vi.useFakeTimers();
    // Dec 24 is squarely inside the Dec 10 - Jan 6 winter snowfall season
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));

    mountContainer = document.createElement('div');
    document.body.appendChild(mountContainer);
    root = createRoot(mountContainer);

    origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn(() =>
      createMockCanvasContext(),
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    mountContainer.remove();
    document.body.innerHTML = '';
    delete document.documentElement.dataset.snowfall;
    delete document.documentElement.dataset.snowfallLayer;
    HTMLCanvasElement.prototype.getContext = origGetContext;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('allows ambient snowfall on Arcade Catalog, Hub, Leaderboard, Account, and Auth while suppressing ONLY live full-screen game overlays', () => {
    const lynxView = document.createElement('lynx-view');
    document.body.appendChild(lynxView);
    const sr = lynxView.attachShadow({ mode: 'open' });

    const allowedClasses = [
      'minigame-screen',
      'minigame-hub-card',
      'minigame-lobby-sheet',
      'account-hub',
      'account-screen',
      'profile-screen',
      'auth-screen',
      'auth-card',
    ];

    for (const cls of allowedClasses) {
      const node = document.createElement('div');
      node.className = cls;
      sr.appendChild(node);
      expect(detectShadowSnowfallSuppressedSurface(lynxView as unknown as LynxViewElement)).toBe(
        false,
      );
      expect(detectDocumentSnowfallSuppressedSurface(document)).toBe(false);
      node.remove();
    }

    // Account surface helper still recognizes account classes for diagnostics
    const acctNode = document.createElement('div');
    acctNode.className = 'account-hub';
    sr.appendChild(acctNode);
    expect(detectShadowAccountSurfaceActive(lynxView as unknown as LynxViewElement)).toBe(true);
    acctNode.remove();

    // All 8 live full-screen game overlays MUST suppress snowfall to preserve 60 FPS gameplay
    const liveOverlayClasses = [
      'monopoly-overlay',
      'gunny-overlay',
      'uno-overlay',
      'kittens-overlay',
      'bomber-overlay',
      'ludo-overlay',
      'baucua-overlay',
      'skygarden-overlay',
    ];
    for (const cls of liveOverlayClasses) {
      const overlay = document.createElement('div');
      overlay.className = cls;
      sr.appendChild(overlay);
      expect(detectShadowSnowfallSuppressedSurface(lynxView as unknown as LynxViewElement)).toBe(
        true,
      );
      expect(detectDocumentSnowfallSuppressedSurface(document)).toBe(true);
      overlay.remove();
      expect(detectDocumentSnowfallSuppressedSurface(document)).toBe(false);
    }
  });

  it('suppresses snowfall via live overlay detection or explicit bridge call with zero permanent Shadow DOM MutationObservers', async () => {
    const mutationObserverCtorSpy = vi.spyOn(globalThis, 'MutationObserver');
    let latestHost: ReturnType<typeof useLynxHostBridge> | null = null;
    const lynxEl = document.createElement('lynx-view') as unknown as LynxViewElement;
    const sr = (lynxEl as unknown as HTMLElement).attachShadow({ mode: 'open' });
    const homeEl = document.createElement('div');
    homeEl.className = 'minigame-screen';
    sr.appendChild(homeEl);
    document.body.appendChild(lynxEl as unknown as HTMLElement);

    function Harness() {
      const host = useLynxHostBridge({
        reloadKey: 0,
        initialProps: DEFAULT_HOST_PROPS,
        preferElementWidth: false,
        applyThemeToDocument: false,
        syncGlobalPropsOnSnowfallStorage: false,
        getBridge: () => undefined,
        resolveResource: (src) => src,
        onCanGoBackChange: () => {},
      });
      host.lynxViewRef.current = lynxEl;
      useEffect(() => {
        latestHost = host;
      });
      return null;
    }

    act(() => {
      root!.render(<Harness />);
    });
    await flushMicrotasks();

    expect(latestHost).not.toBeNull();
    // Zero permanent Shadow DOM MutationObservers created by useLynxHostBridge
    expect(mutationObserverCtorSpy).not.toHaveBeenCalled();

    // 1. On Arcade Catalog/Hub/Leaderboard: snowfall is active (not suppressed)
    expect(latestHost!.snowfallSuppressed).toBe(false);
    expect(document.documentElement.dataset.snowfall).toBe('on');
    expect(document.documentElement.dataset.snowfallLayer).toBe('ambient');

    const callBridge = (name: string, data: Record<string, unknown>) =>
      lynxEl.onNativeModulesCall?.(name, data, 'bridge');

    // 2. Single-shot app.ready check catches an already-mounted live game overlay
    const liveOverlay = document.createElement('div');
    liveOverlay.className = 'monopoly-overlay';
    sr.appendChild(liveOverlay);
    act(() => {
      callBridge('app.ready', {});
    });
    expect(latestHost!.snowfallSuppressed).toBe(true);
    expect(document.documentElement.dataset.snowfallLayer).toBe('behind');
    liveOverlay.remove();

    // 3. Explicit bridge signal still works if invoked
    act(() => {
      expect(
        callBridge('surface.setSnowfallSuppressed', { suppressed: true, surface: 'minigame' }),
      ).toEqual({ ok: true, suppressed: true });
    });
    expect(latestHost!.snowfallSuppressed).toBe(true);
    expect(document.documentElement.dataset.snowfallLayer).toBe('behind');

    act(() => {
      expect(
        callBridge('surface.setSnowfallSuppressed', { suppressed: false, surface: 'minigame' }),
      ).toEqual({ ok: true, suppressed: false });
    });
    expect(latestHost!.snowfallSuppressed).toBe(false);
    expect(document.documentElement.dataset.snowfallLayer).toBe('ambient');
    expect(mutationObserverCtorSpy).not.toHaveBeenCalled();
  });

  it('renders WinterSnowfallOverlay canvas in Light & Dark modes, honors suppressed prop + live overlay mount guard, and creates zero MutationObservers', async () => {
    const mutationObserverCtorSpy = vi.spyOn(globalThis, 'MutationObserver');
    const lynxEl = document.createElement('lynx-view');
    const sr = lynxEl.attachShadow({ mode: 'open' });
    const catalogEl = document.createElement('div');
    catalogEl.className = 'minigame-screen';
    sr.appendChild(catalogEl);
    document.body.appendChild(lynxEl);

    // Arcade Catalog -> canvas renders cleanly with zero MutationObservers
    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={true} theme="dark" suppressed={false} />);
    });
    await flushMicrotasks();

    let canvas = mountContainer.querySelector('canvas.winter-snowfall-canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('data-snowfall-layer')).toBe('ambient');
    expect(document.documentElement.dataset.snowfall).toBe('on');
    expect(document.documentElement.dataset.snowfallLayer).toBe('ambient');
    expect(mutationObserverCtorSpy).not.toHaveBeenCalled();

    // Explicit suppressed={true} -> zero canvas painted
    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={true} theme="dark" suppressed={true} />);
    });
    expect(mountContainer.querySelector('canvas')).toBeNull();
    expect(document.documentElement.dataset.snowfallLayer).toBe('behind');

    // Light mode -> canvas renders with light-mode frosted winter-blue sprites
    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={true} theme="light" suppressed={false} />);
    });
    canvas = mountContainer.querySelector('canvas.winter-snowfall-canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('data-snowfall-theme')).toBe('light');
    expect(document.documentElement.dataset.snowfallLayer).toBe('ambient');

    // Single-shot mount guard: if a live game overlay is present in DOM when mounted,
    // zero canvas paints even if caller forgot suppressed={true}
    const overlayEl = document.createElement('div');
    overlayEl.className = 'gunny-overlay';
    sr.appendChild(overlayEl);
    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={true} theme="dark" suppressed={true} />);
    });
    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={true} theme="dark" suppressed={false} />);
    });
    expect(mountContainer.querySelector('canvas')).toBeNull();
    expect(document.documentElement.dataset.snowfallLayer).toBe('behind');
    expect(mutationObserverCtorSpy).not.toHaveBeenCalled();
  });

  it('renders WinterSnowfallOverlay year-round by default and turns off cleanly when user disables the snowfall toggle', async () => {
    vi.setSystemTime(new Date(2026, 6, 15, 12, 0, 0));

    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={true} theme="light" suppressed={false} />);
    });
    await flushMicrotasks();

    const canvas = mountContainer.querySelector('canvas.winter-snowfall-canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('data-snowfall-theme')).toBe('light');
    expect(document.documentElement.dataset.snowfall).toBe('on');

    act(() => {
      root!.render(<WinterSnowfallOverlay enabled={false} theme="light" suppressed={false} />);
    });
    expect(mountContainer.querySelector('canvas')).toBeNull();
    expect(document.documentElement.dataset.snowfall).toBe('off');
  });
});
