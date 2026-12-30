import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LudoGameOverlay } from '../components/ludo/LudoGameOverlay';
import { createLocalLudoMatch } from '../components/ludo/ludoEngine';
import { subscribeLudoRoomStream } from '../components/ludo/ludoOnlineClient';
import type { LudoOverlayConfig, LudoOverlayScoreReport } from '../components/ludo/ludoTypes';
import { resetArcadeAudioForTests } from '../lib/arcadeAudio';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function createMockCanvas2dContext(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn(() => ({ width: 24 })),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
    lineDashOffset: 0,
  } as unknown as CanvasRenderingContext2D;
}

function makeBaseLudoConfig(overrides: Partial<LudoOverlayConfig> = {}): LudoOverlayConfig {
  return {
    mode: 'classic_vn',
    boardTheme: 'royal_wood',
    maxPlayers: 2,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-ludo-self',
    playerName: 'Ky Si Test',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('LudoGameOverlay & useLynxHostBridge Integration', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    resetArcadeAudioForTests();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn(() =>
      createMockCanvas2dContext(),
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
    container.remove();
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = origGetContext;
    globalThis.fetch = origFetch;
    resetArcadeAudioForTests();
    vi.restoreAllMocks();
  });

  it('mounts and closes LudoGameOverlay via minigame.openLudo / minigame.closeLudo bridge actions and suppresses snowfall', async () => {
    const lynxEl = {
      globalProps: {},
      sendGlobalEvent: vi.fn(),
      onNativeModulesCall: undefined as
        | ((name: string, data: Record<string, unknown> | undefined, moduleName: string) => unknown)
        | undefined,
      resolveResource: undefined as ((src: string) => string) | undefined,
    };

    const initialProps: LynxHostBridgeBaseProps = {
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

    let latestHost: ReturnType<typeof useLynxHostBridge> | null = null;

    function BridgeMountHarness() {
      const host = useLynxHostBridge({
        reloadKey: 0,
        initialProps,
        preferElementWidth: false,
        applyThemeToDocument: false,
        syncGlobalPropsOnSnowfallStorage: false,
        getBridge: () => undefined,
        resolveResource: (src) => src,
        onCanGoBackChange: () => {},
      });
      host.lynxViewRef.current = lynxEl as unknown as LynxViewElement;
      latestHost = host;
      if (!host.ludoConfig) return null;
      return (
        <LudoGameOverlay
          config={host.ludoConfig}
          backHandlerRef={host.ludoBackHandlerRef}
          onScoreUpdated={host.handleLudoScoreUpdated}
          onClose={host.handleCloseLudo}
        />
      );
    }

    act(() => {
      root!.render(<BridgeMountHarness />);
    });
    await flushMicrotasks();

    act(() => {
      const res = lynxEl.onNativeModulesCall?.(
        'minigame.openLudo',
        { mode: 'turbo_arcade', boardTheme: 'neon_arcade', maxPlayers: 2, aiDifficulty: 'hard' },
        'bridge',
      );
      expect(res).toEqual({ ok: true });
    });
    await flushMicrotasks();

    expect(latestHost!.ludoConfig).not.toBeNull();
    expect(latestHost!.ludoConfig?.mode).toBe('turbo_arcade');
    expect(latestHost!.ludoConfig?.boardTheme).toBe('neon_arcade');
    expect(container.querySelector('[data-testid="ludo-game-overlay"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="ludo-canvas"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="ludo-roll-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="ludo-speed-btn"]')).not.toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(true);

    // Cycle animation speed 1x -> 1.5x -> 2x
    const speedBtn = container.querySelector('[data-testid="ludo-speed-btn"]') as HTMLButtonElement;
    expect(speedBtn.textContent).toContain('1x');
    act(() => {
      speedBtn.click();
    });
    expect(speedBtn.textContent).toContain('1.5x');
    act(() => {
      speedBtn.click();
    });
    expect(speedBtn.textContent).toContain('2x');

    act(() => {
      const closeRes = lynxEl.onNativeModulesCall?.('minigame.closeLudo', {}, 'bridge');
      expect(closeRes).toEqual({ ok: true });
    });
    await flushMicrotasks();
    expect(latestHost!.ludoConfig).toBeNull();
    expect(lynxEl.sendGlobalEvent).toHaveBeenCalledWith('minigameClosed', [{ game: 'ludo' }]);
  });

  it('closes SSE on 404 probe, resolves Player 2 via myActorId, gates /step-ai strictly to bot turns, and emits onScoreUpdated once', async () => {
    vi.useFakeTimers();
    const listeners: Record<string, Array<(evt: Event) => void>> = {};
    let esCreatedCount = 0;
    let esClosedCount = 0;
    const origES = globalThis.EventSource;
    class MockES {
      constructor() {
        esCreatedCount += 1;
      }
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
      // 1. SSE error probes GET /rooms/room-gone -> 404 closes EventSource and invokes onRoomClosed
      const closedReasons: string[] = [];
      const unsub = subscribeLudoRoomStream(
        makeBaseLudoConfig({ roomId: 'room-gone', isSoloAi: false }),
        () => {},
        undefined,
        (reason) => closedReasons.push(reason ?? ''),
      );
      listeners.error?.forEach((fn) => fn(new Event('error')));
      await flushMicrotasks();
      expect(closedReasons).toEqual(['room_not_found']);
      expect(esClosedCount).toBeGreaterThanOrEqual(1);
      unsub();

      // 2. Online PvP room: Player 2 resolves via myActorId, human turn NEVER calls /step-ai
      postedUrls.length = 0;
      esCreatedCount = 0;
      esClosedCount = 0;
      const seeded = createLocalLudoMatch(makeBaseLudoConfig({ maxPlayers: 2 }), 7701);
      seeded.players[0].id = 'guest:p1';
      seeded.players[0].displayName = 'Doi Thu Mot';
      seeded.players[0].isBot = false;
      seeded.players[1].id = 'guest:p2';
      seeded.players[1].isBot = false;
      seeded.currentPlayerIndex = 1;
      seeded.currentPlayerId = 'guest:p2';
      seeded.phase = 'rolling';

      const scores: LudoOverlayScoreReport[] = [];
      act(() => {
        root!.render(
          <LudoGameOverlay
            config={makeBaseLudoConfig({
              isSoloAi: false,
              roomId: 'room-live',
              roomCode: 'LD99',
              playerId: 'p2',
              initialState: {
                id: 'room-live',
                roomCode: 'LD99',
                status: 'playing',
                myActorId: 'guest:p2',
                gameState: seeded,
              } as unknown as Record<string, unknown>,
            })}
            onScoreUpdated={(rep) => scores.push(rep)}
            onClose={() => {}}
          />,
        );
      });
      await flushMicrotasks();

      // Cycling board theme during online play MUST NOT tear down or reconnect SSE EventSource
      expect(esCreatedCount).toBe(1);
      expect(esClosedCount).toBe(0);
      const themeBtn = container.querySelector(
        'button[aria-label="Đổi chủ đề bàn cờ"]',
      ) as HTMLButtonElement;
      expect(themeBtn).not.toBeNull();
      act(() => {
        themeBtn.click();
        themeBtn.click();
      });
      await flushMicrotasks();
      expect(esCreatedCount).toBe(1);
      expect(esClosedCount).toBe(0);

      // Incoming Go emote without displayName + web 'crown' ID displays sender name & localized label
      const emoteEvt = new MessageEvent('state_update', {
        data: JSON.stringify({
          id: 'room-live',
          roomCode: 'LD99',
          status: 'playing',
          myActorId: 'guest:p2',
          gameState: {
            ...seeded,
            version: seeded.version + 1,
            lastEmote: { seq: 1, playerId: 'guest:p1', emoteId: 'crown' },
          },
        }),
      });
      act(() => {
        listeners.state_update?.forEach((fn) => fn(emoteEvt));
      });
      await flushMicrotasks();
      const emoteBannerEl = container.querySelector('.ld-banner--emote');
      expect(emoteBannerEl?.textContent).toContain('Doi Thu Mot');
      expect(emoteBannerEl?.textContent).toContain('Vương miện!');

      // Human turn (guest:p2): Roll button enabled, zero /step-ai polls after 1500ms
      const rollBtn = container.querySelector('[data-testid="ludo-roll-btn"]') as HTMLButtonElement;
      expect(rollBtn).not.toBeNull();
      expect(rollBtn.disabled).toBe(false);

      await act(async () => {
        vi.advanceTimersByTime(1500);
        await Promise.resolve();
      });
      expect(postedUrls.some((u) => u.includes('/step-ai'))).toBe(false);

      // Clicking Roll posts /rooms/room-live/action
      act(() => {
        rollBtn.click();
      });
      await flushMicrotasks();
      expect(postedUrls.some((u) => u.includes('/rooms/room-live/action'))).toBe(true);

      // Finished state emitted via SSE -> onScoreUpdated fires exactly ONCE with verifiedResult
      const finishedState = {
        ...seeded,
        version: seeded.version + 2,
        phase: 'match_over',
        winnerId: 'guest:p2',
        players: seeded.players.map((p) =>
          p.id === 'guest:p2' ? { ...p, horsesFinished: 4, score: 4500 } : p,
        ),
      };
      const stateUpdateEvt = new MessageEvent('state_update', {
        data: JSON.stringify({
          id: 'room-live',
          roomCode: 'LD99',
          status: 'finished',
          myActorId: 'guest:p2',
          gameState: finishedState,
        }),
      });
      act(() => {
        listeners.state_update?.forEach((fn) => fn(stateUpdateEvt));
      });
      await flushMicrotasks();
      // Duplicate SSE delivery does NOT double-emit onScoreUpdated
      act(() => {
        listeners.state_update?.forEach((fn) => fn(stateUpdateEvt));
      });
      await flushMicrotasks();
      expect(scores).toHaveLength(1);
      expect(scores[0].game).toBe('ludo');
      expect(scores[0].won).toBe(true);
      expect(scores[0].dedupeKey).toBeTruthy();
      expect(scores[0].verifiedResult?.gameSlug).toBe('ludo');
    } finally {
      vi.useRealTimers();
      (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
    }
  });
});
