import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BomberGameOverlay } from '../components/bomber/BomberGameOverlay';
import { createLocalBomberMatch } from '../components/bomber/bomberEngine';
import { subscribeBomberRoomStream } from '../components/bomber/bomberOnlineClient';
import {
  createBomberVisualFxState,
  ingestBomberFxEvents,
  renderBomberFrame,
} from '../components/bomber/bomberRenderer';
import {
  BOMBER_ALL_ASSET_FILES,
  resolveBomberAssetUrl,
} from '../components/bomber/bomberSpriteAtlas';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';
import type { BomberOverlayConfig } from '../shell/useMinigameOverlayState';
import { isMinigameSurfacePresent, isSnowfallSuppressedSurfacePresent } from '../winter/snowfallSurface';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULT_HOST_PROPS: LynxHostBridgeBaseProps = {
  theme: 'dark',
  themePreference: 'dark',
  themePreset: 'apple-glass',
  systemTheme: 'dark',
  locale: 'vi',
  safeAreaTop: 24,
  safeAreaBottom: 16,
  snowfallEnabled: true,
  keyboardHeightDp: 0,
  keyboardVisible: false,
};

function makeBaseBomberConfig(overrides?: Partial<BomberOverlayConfig>): BomberOverlayConfig {
  return {
    mode: 'campaign',
    stage: 1,
    mapId: 'cafe_plaza',
    characterId: 'classic',
    maxPlayers: 4,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-bm-self',
    playerName: 'Cao Thu Dat Boom',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-bm-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function createMockCanvas2d(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn(() => ({ width: 24 })),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    setLineDash: vi.fn(),
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('BomberGameOverlay interactive UI, Codex drawer, back handler, result modal, SSE & bridge mount', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;
  let origFetch: typeof globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    origGetContext = HTMLCanvasElement.prototype.getContext;
    origFetch = globalThis.fetch;
    HTMLCanvasElement.prototype.getContext = vi.fn(() =>
      createMockCanvas2d(),
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('{}', { status: 503 }),
    ) as unknown as typeof fetch;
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
    container.remove();
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = origGetContext;
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it('renders BomberGameOverlay with .bomber-overlay snowfall suppression, Codex drawer, Touch controls, and hardware back priority', async () => {
    const onClose = vi.fn();
    const backRef = { current: null as (() => boolean) | null };

    act(() => {
      root!.render(
        <BomberGameOverlay
          config={makeBaseBomberConfig()}
          containerMode="contained"
          safeAreaTop={20}
          safeAreaBottom={12}
          backHandlerRef={backRef}
          onClose={onClose}
        />,
      );
    });
    await flushMicrotasks();

    const rootEl = container.querySelector('[data-testid="bomber-game-overlay"]');
    expect(rootEl).not.toBeNull();
    expect(rootEl?.className).toContain('bomber-overlay');
    expect(isMinigameSurfacePresent(container)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(container)).toBe(true);
    expect(container.querySelector('[data-testid="bomber-canvas"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="bomber-btn-bomb"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="bomber-btn-throw"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="bomber-btn-detonate"]')).not.toBeNull();

    // Open Easter Egg Codex drawer -> Hardware Back closes Codex first
    const codexBtn = container.querySelector('[data-testid="bomber-codex-btn"]') as HTMLButtonElement;
    expect(codexBtn).not.toBeNull();
    act(() => {
      codexBtn.click();
    });
    expect(container.querySelector('[data-testid="bomber-codex-drawer"]')).not.toBeNull();

    act(() => {
      expect(backRef.current?.()).toBe(true);
    });
    expect(container.querySelector('[data-testid="bomber-codex-drawer"]')).toBeNull();

    // Next Hardware Back opens Leave confirm modal -> Confirm triggers onClose
    act(() => {
      expect(backRef.current?.()).toBe(true);
    });
    expect(container.querySelector('[data-testid="bomber-leave-modal"]')).not.toBeNull();

    const confirmLeave = container.querySelector(
      '[data-testid="bomber-leave-confirm-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      confirmLeave.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders terminal Result modal with verified badge and emits onScoreUpdated once with dedupeKey & verifiedResult', async () => {
    const onScoreUpdated = vi.fn();
    const cfg = makeBaseBomberConfig({ mode: 'campaign', stage: 1 });
    const finished = createLocalBomberMatch(cfg, 9101);
    finished.phase = 'victory';
    finished.winnerId = 'p-bm-self';
    finished.elapsedSec = 28;
    finished.tick = 1680;
    finished.players[0].score = 3250;
    finished.players[0].monstersKilled = 6;
    finished.players[0].cratesBroken = 12;
    finished.easterEggsTriggered = ['phin_coffee_rush'];

    act(() => {
      root!.render(
        <BomberGameOverlay
          config={{
            ...cfg,
            initialState: {
              id: 'bm-fin-1',
              myActorId: 'p-bm-self',
              gameState: finished,
            } as unknown as Record<string, unknown>,
          }}
          onScoreUpdated={onScoreUpdated}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="bomber-result-modal"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="bomber-next-stage-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="bomber-rematch-btn"]')).not.toBeNull();

    expect(onScoreUpdated).toHaveBeenCalledTimes(1);
    expect(onScoreUpdated).toHaveBeenCalledWith(
      expect.objectContaining({
        game: 'bomber',
        mode: 'campaign',
        stage: 1,
        won: true,
        score: 3250,
        dedupeKey: expect.stringContaining('bomber:'),
        verifiedResult: expect.objectContaining({
          gameSlug: 'bomber',
          integrityPassed: true,
          outcome: 'win',
        }),
      }),
    );
  });

  it('mounts BomberGameOverlay via minigame.openBomber bridge and tears down SSE cleanly on room_closed', async () => {
    const listeners: Record<string, Array<(evt: MessageEvent) => void>> = {};
    let closedCount = 0;
    let openedUrl = '';
    const origES = globalThis.EventSource;
    class MockES {
      constructor(url: string) {
        openedUrl = url;
      }
      addEventListener(type: string, fn: (evt: MessageEvent) => void) {
        listeners[type] = [...(listeners[type] ?? []), fn];
      }
      close() {
        closedCount += 1;
      }
    }
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockES;

    const reasons: string[] = [];
    const unsub = subscribeBomberRoomStream(
      makeBaseBomberConfig({ roomId: 'room-bm-9', guestToken: 'gt-bm-9', mode: 'online_pvp' }),
      () => {},
      undefined,
      (reason) => reasons.push(reason ?? ''),
    );
    expect(openedUrl).toContain('/api/minigames/bomber/rooms/room-bm-9/stream?guestToken=gt-bm-9');
    listeners.room_closed?.forEach((fn) =>
      fn({ data: JSON.stringify({ reason: 'host_deleted' }) } as MessageEvent),
    );
    expect(reasons).toEqual(['host_deleted']);
    expect(closedCount).toBeGreaterThanOrEqual(1);
    unsub();
    (globalThis as unknown as { EventSource: unknown }).EventSource = origES;

    // Full useLynxHostBridge integration for minigame.openBomber / closeBomber
    let latestHost: ReturnType<typeof useLynxHostBridge> | null = null;
    const lynxEl = document.createElement('lynx-view') as unknown as LynxViewElement;
    lynxEl.sendGlobalEvent = vi.fn();
    document.body.appendChild(lynxEl as unknown as HTMLElement);

    function BridgeMountHarness() {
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
      if (!host.bomberConfig) return null;
      return (
        <BomberGameOverlay
          config={host.bomberConfig}
          backHandlerRef={host.bomberBackHandlerRef}
          onScoreUpdated={host.handleBomberScoreUpdated}
          onClose={host.handleCloseBomber}
        />
      );
    }

    act(() => {
      root!.render(<BridgeMountHarness />);
    });
    await flushMicrotasks();

    act(() => {
      const res = lynxEl.onNativeModulesCall?.(
        'minigame.openBomber',
        { mode: 'campaign', stage: 5, mapId: 'lava_forge', characterId: 'barista' },
        'bridge',
      );
      expect(res).toEqual({ ok: true });
    });
    await flushMicrotasks();

    expect(latestHost!.bomberConfig).not.toBeNull();
    expect(latestHost!.bomberConfig?.stage).toBe(5);
    expect(latestHost!.bomberConfig?.characterId).toBe('barista');
    expect(container.querySelector('[data-testid="bomber-game-overlay"]')).not.toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(true);

    act(() => {
      const closeRes = lynxEl.onNativeModulesCall?.('minigame.closeBomber', {}, 'bridge');
      expect(closeRes).toEqual({ ok: true });
    });
    await flushMicrotasks();
    expect(latestHost!.bomberConfig).toBeNull();
    expect(lynxEl.sendGlobalEvent).toHaveBeenCalledWith('minigameClosed', [{ game: 'bomber' }]);
  });

  it('prevents D-pad tap sticking, repeats held moves online without step-ai polling, and closes SSE on 404/410 error probe', async () => {
    vi.useFakeTimers();
    const listeners: Record<string, Array<(evt: Event) => void>> = {};
    let esClosedCount = 0;
    const origES = globalThis.EventSource;
    class MockES {
      addEventListener(type: string, fn: (evt: Event) => void) {
        listeners[type] = [...(listeners[type] ?? []), fn];
      }
      close() {
        esClosedCount += 1;
      }
    }
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockES;

    const postedUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      postedUrls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/rooms/room-gone')) {
        return Promise.resolve(new Response('{}', { status: 404 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }) as unknown as typeof fetch;

    try {
      // 1. SSE onerror probes GET room -> 404 closes EventSource & triggers onRoomClosed
      const closedReasons: string[] = [];
      const unsub = subscribeBomberRoomStream(
        makeBaseBomberConfig({ roomId: 'room-gone', mode: 'online_pvp' }),
        () => {},
        undefined,
        (reason) => closedReasons.push(reason ?? ''),
      );
      listeners.error?.forEach((fn) => fn(new Event('error')));
      await flushMicrotasks();
      expect(closedReasons).toEqual(['room_not_found']);
      expect(esClosedCount).toBeGreaterThanOrEqual(1);
      unsub();

      // 2. Online overlay: D-pad tap (pointerdown -> pointerup -> click) sends 1 move, never sticks,
      //    hold repeats every 140ms, and zero /step-ai polling requests are made!
      postedUrls.length = 0;
      const onlineCfg = makeBaseBomberConfig({
        mode: 'online_pvp',
        isSoloAi: false,
        roomId: 'room-live',
        roomCode: 'LIVE1',
      });
      const seeded = createLocalBomberMatch(onlineCfg, 9202);
      act(() => {
        root!.render(
          <BomberGameOverlay
            config={{
              ...onlineCfg,
              initialState: {
                id: 'room-live',
                roomCode: 'LIVE1',
                status: 'playing',
                myActorId: 'p-bm-self',
                gameState: seeded,
              } as unknown as Record<string, unknown>,
            }}
            onClose={() => {}}
          />,
        );
      });
      await flushMicrotasks();

      const rightBtn = container.querySelector('[data-testid="bomber-dpad-right"]') as HTMLButtonElement;
      expect(rightBtn).not.toBeNull();

      // Single tap: pointerdown -> pointerup -> click -> exactly 1 move action, then idle
      act(() => {
        rightBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        rightBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
        rightBtn.click();
      });
      const movesAfterTap = postedUrls.filter((u) => u.includes('/rooms/room-live/action')).length;
      expect(movesAfterTap).toBe(1);

      // Advance 750ms while released -> zero extra moves & zero /step-ai polls!
      await act(async () => {
        vi.advanceTimersByTime(750);
        await Promise.resolve();
      });
      expect(postedUrls.filter((u) => u.includes('/rooms/room-live/action')).length).toBe(1);
      expect(postedUrls.some((u) => u.includes('/step-ai'))).toBe(false);

      // Hold pointerdown for 320ms -> initial move + at least 2 hold-repeat moves, stops on pointerup
      act(() => {
        rightBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      });
      await act(async () => {
        vi.advanceTimersByTime(320);
        await Promise.resolve();
      });
      const movesAfterHold = postedUrls.filter((u) => u.includes('/rooms/room-live/action')).length;
      expect(movesAfterHold).toBeGreaterThanOrEqual(4);

      act(() => {
        rightBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
      });
      await act(async () => {
        vi.advanceTimersByTime(450);
        await Promise.resolve();
      });
      expect(postedUrls.filter((u) => u.includes('/rooms/room-live/action')).length).toBe(
        movesAfterHold,
      );
      expect(postedUrls.some((u) => u.includes('/step-ai'))).toBe(false);
    } finally {
      vi.useRealTimers();
      (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
    }
  });

  it('unlocks konami_gold via touch-only D-pad + Throw + Bomb sequence without a keyboard', async () => {
    act(() => {
      root!.render(
        <BomberGameOverlay
          config={makeBaseBomberConfig({ mode: 'campaign', stage: 1, mapId: 'cafe_plaza' })}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    const tapDir = (dir: 'up' | 'down' | 'left' | 'right') => {
      const btn = container.querySelector(`[data-testid="bomber-dpad-${dir}"]`) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      act(() => {
        btn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        btn.dispatchEvent(new Event('pointerup', { bubbles: true }));
      });
    };

    const seq: Array<'up' | 'down' | 'left' | 'right'> = [
      'up',
      'up',
      'down',
      'down',
      'left',
      'right',
      'left',
      'right',
    ];
    for (const dir of seq) {
      tapDir(dir);
    }

    const throwBtn = container.querySelector('[data-testid="bomber-btn-throw"]') as HTMLButtonElement;
    const bombBtn = container.querySelector('[data-testid="bomber-btn-bomb"]') as HTMLButtonElement;
    expect(throwBtn).not.toBeNull();
    expect(bombBtn).not.toBeNull();
    act(() => {
      throwBtn.click();
      bombBtn.click();
    });
    await flushMicrotasks();

    const rawEggs = window.localStorage.getItem('cnc_minigame_bomber_eggs');
    expect(rawEggs).toBeTruthy();
    const parsedEggs = JSON.parse(rawEggs || '{}');
    expect(parsedEggs.unlocked).toContain('konami_gold');
    expect(container.querySelector('[data-testid="bomber-egg-toast"]')).not.toBeNull();
  });

  it('resolves Bomber sprite URLs cleanly and renders 2.5D FX + bosses across all stages without error', () => {
    expect(BOMBER_ALL_ASSET_FILES).toHaveLength(27);
    expect(resolveBomberAssetUrl('char_classic.webp')).toBe('./minigames/bomber/char_classic.webp');

    const ctx = createMockCanvas2d();
    const visual = createBomberVisualFxState();
    const bossStages = [1, 2, 3, 4, 5, 7, 9, 10, 11];
    for (const stage of bossStages) {
      const st = createLocalBomberMatch(makeBaseBomberConfig({ mode: 'campaign', stage }), 700 + stage);
      st.events.push({ seq: st.eventSeq + 1, type: 'boom', x: 5.5, y: 5.5, text: 'BOOM!', color: '#fb923c' });
      st.events.push({ seq: st.eventSeq + 2, type: 'boss_hit', x: 9.5, y: 5.5, text: '-1 HP', color: '#f43f5e' });
      ingestBomberFxEvents(visual, st.events, 0.016);
      expect(() => renderBomberFrame(ctx, st, visual, 960, 704, 1500 + stage * 100)).not.toThrow();
    }
    expect(visual.shockwaves.length).toBeGreaterThan(0);
    expect(visual.scorches.length).toBeGreaterThan(0);
    expect(visual.particles.length).toBeGreaterThan(0);
  });
});
