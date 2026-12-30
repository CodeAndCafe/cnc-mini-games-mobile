import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BauCuaGameOverlay from '../components/baucua/BauCuaGameOverlay';
import { createLocalBauCuaMatch } from '../components/baucua/baucuaEngine';
import { subscribeBauCuaRoomStream } from '../components/baucua/baucuaOnlineClient';
import type { BauCuaOverlayConfig, BauCuaOverlayScoreReport } from '../components/baucua/baucuaTypes';
import { resetArcadeAudioForTests } from '../lib/arcadeAudio';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function createMockCanvas2dContext(): CanvasRenderingContext2D {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    fillStyle: '#000000',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

function makeBaseConfig(overrides: Partial<BauCuaOverlayConfig> = {}): BauCuaOverlayConfig {
  return {
    mode: 'festival_chaos',
    maxPlayers: 4,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-bc-self',
    playerName: 'Khach Tet',
    isGuest: true,
    accessToken: null,
    guestToken: null,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-bc-self',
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

describe('BauCuaGameOverlay, Nan Bat Pointer Drag, SSE & useLynxHostBridge Integration', () => {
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

  it('mounts & closes BauCuaGameOverlay via minigame.openBauCua / minigame.closeBauCua and handles betting + interactive Nan Bat drag-to-reveal', async () => {
    vi.useFakeTimers();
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

    function BridgeHarness() {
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
      if (!host.baucuaConfig) return null;
      return (
        <BauCuaGameOverlay
          config={host.baucuaConfig}
          backHandlerRef={host.baucuaBackHandlerRef}
          onScoreUpdated={host.handleBaucuaScoreUpdated}
          onClose={host.handleCloseBaucua}
        />
      );
    }

    try {
      act(() => {
        root!.render(<BridgeHarness />);
      });
      await flushMicrotasks();

      act(() => {
        const res = lynxEl.onNativeModulesCall?.(
          'minigame.openBauCua',
          { mode: 'festival_chaos', maxPlayers: 4, aiDifficulty: 'hard' },
          'bridge',
        );
        expect(res).toEqual({ ok: true });
      });
      await flushMicrotasks();

      expect(latestHost!.baucuaConfig).not.toBeNull();
      expect(latestHost!.baucuaConfig?.mode).toBe('festival_chaos');
      expect(latestHost!.snowfallSuppressed).toBe(true);
      expect(container.querySelector('[data-testid="baucua-overlay"]')).not.toBeNull();
      expect(container.querySelectorAll('.bc-cube')).toHaveLength(3);

      // Bet 100 Xu on Bau -> Shake -> Advance timer into peeking -> Drag Bowl >55% (Nan Bat) -> Auto-Reveal!
      const bauTile = container.querySelector('[data-testid="baucua-tile-bau"]') as HTMLButtonElement;
      act(() => {
        bauTile.click();
      });
      const shakeBtn = container.querySelector('[data-testid="baucua-shake-btn"]') as HTMLButtonElement;
      act(() => {
        shakeBtn.click();
      });
      await act(async () => {
        vi.advanceTimersByTime(700);
      });
      expect(container.textContent).toContain('Kéo bát để Nặn Bát');

      // Drag the bowl by +100px (>55% of 148px) to trigger Nan Bat auto-reveal!
      const bowl = container.querySelector('[data-testid="baucua-bowl"]') as HTMLDivElement;
      act(() => {
        bowl.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }));
      });
      act(() => {
        bowl.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 205, clientY: 100 }));
      });
      await flushMicrotasks();

      expect(container.querySelector('[data-testid="baucua-next-btn"]')).not.toBeNull();
      expect(container.querySelector('.bc-result-strip')).not.toBeNull();

      // Close via bridge
      act(() => {
        const closeRes = lynxEl.onNativeModulesCall?.('minigame.closeBauCua', {}, 'bridge');
        expect(closeRes).toEqual({ ok: true });
      });
      await flushMicrotasks();
      expect(latestHost!.baucuaConfig).toBeNull();
      expect(lynxEl.sendGlobalEvent).toHaveBeenCalledWith('minigameClosed', [{ game: 'baucua' }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes SSE on 404 probe, sends token= for members, handles host shake_reveal vs non-host lock_bets, and emits onScoreUpdated once', async () => {
    const listeners: Record<string, Array<(evt: Event) => void>> = {};
    const openedUrls: string[] = [];
    let esClosedCount = 0;
    const origES = globalThis.EventSource;
    class MockES {
      onmessage: ((evt: MessageEvent) => void) | null = null;
      onerror: ((evt: Event) => void) | null = null;
      constructor(url: string) {
        openedUrls.push(url);
      }
      addEventListener(type: string, fn: (evt: Event) => void) {
        listeners[type] = [...(listeners[type] ?? []), fn];
      }
      close() {
        esClosedCount += 1;
      }
    }
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockES;

    const postedActions: Array<{ url: string; body: Record<string, unknown> }> = [];
    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST' && typeof init.body === 'string') {
        try {
          postedActions.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
        } catch {
          // ignore
        }
      }
      if (url.includes('/rooms/GONE404')) {
        return Promise.resolve(new Response('{}', { status: 404 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }) as unknown as typeof fetch;

    try {
      // 1. 404 probe closes EventSource and SSE URL includes token= for logged-in users
      const reasons: string[] = [];
      const unsub = subscribeBauCuaRoomStream(
        makeBaseConfig({
          isSoloAi: false,
          roomId: 'GONE404',
          roomCode: 'GONE404',
          accessToken: 'jwt-member-123',
        }),
        {
          onSnapshot: () => {},
          onRoomClosed: (r) => reasons.push(r),
        },
      );
      expect(openedUrls[0]).toContain('/rooms/GONE404/stream?token=jwt-member-123');
      listeners.error?.forEach((fn) => fn(new Event('error')));
      await flushMicrotasks();
      expect(reasons).toEqual(['room_not_found']);
      expect(esClosedCount).toBeGreaterThanOrEqual(1);
      unsub();

      // 2. Online Non-Host player sees "Chốt Cược" -> dispatches { type: 'lock_bets' } -> disabled once locked!
      const multiSeed = createLocalBauCuaMatch(makeBaseConfig({ mode: 'classic_tet', maxPlayers: 2 }), 777);
      multiSeed.players[0].id = 'user:host-a';
      multiSeed.players[0].isAi = false;
      multiSeed.players[0].locked = false;
      multiSeed.players[1].id = 'p-bc-self';
      multiSeed.players[1].isAi = false;
      multiSeed.players[1].locked = false;

      act(() => {
        root!.render(
          <BauCuaGameOverlay
            key="non-host-online"
            config={makeBaseConfig({
              mode: 'classic_tet',
              isSoloAi: false,
              roomId: 'room-mp-1',
              roomCode: 'MP100',
              initialState: {
                id: 'room-mp-1',
                roomCode: 'MP100',
                status: 'playing',
                hostActorId: 'user:host-a',
                myActorId: 'p-bc-self',
                gameState: multiSeed,
              } as unknown as Record<string, unknown>,
            })}
            onClose={() => {}}
          />,
        );
      });
      await flushMicrotasks();

      const nonHostBtn = container.querySelector('[data-testid="baucua-shake-btn"]') as HTMLButtonElement;
      expect(nonHostBtn.textContent).toBe('Chốt Cược');
      expect(nonHostBtn.disabled).toBe(false);
      act(() => {
        nonHostBtn.click();
      });
      await flushMicrotasks();
      expect(postedActions.some((a) => a.url.endsWith('/rooms/room-mp-1/action') && a.body.type === 'lock_bets')).toBe(
        true,
      );

      // Once SSE marks non-host as locked (while host still unlocked), CTA becomes disabled waiting label
      const lockedState = {
        ...multiSeed,
        players: multiSeed.players.map((p) => (p.id === 'p-bc-self' ? { ...p, locked: true } : p)),
      };
      act(() => {
        listeners.state_update?.forEach((fn) =>
          fn(
            new MessageEvent('state_update', {
              data: JSON.stringify({
                id: 'room-mp-1',
                roomCode: 'MP100',
                status: 'playing',
                hostActorId: 'user:host-a',
                myActorId: 'p-bc-self',
                gameState: lockedState,
              }),
            }),
          ),
        );
      });
      await flushMicrotasks();
      expect(nonHostBtn.disabled).toBe(true);
      expect(nonHostBtn.textContent).toContain('Đã Chốt');

      // 3. Online Host (or Solo Online) sees "Lắc Bát!" -> dispatches { type: 'shake_reveal' } directly!
      postedActions.length = 0;
      const seeded = createLocalBauCuaMatch(makeBaseConfig({ mode: 'classic_tet', maxPlayers: 2 }), 888);
      const scores: BauCuaOverlayScoreReport[] = [];

      act(() => {
        root!.render(
          <BauCuaGameOverlay
            key="host-online"
            config={makeBaseConfig({
              mode: 'classic_tet',
              isSoloAi: false,
              roomId: 'room-bc-live',
              roomCode: 'BC777',
              initialState: {
                id: 'room-bc-live',
                roomCode: 'BC777',
                status: 'playing',
                hostActorId: 'p-bc-self',
                myActorId: 'p-bc-self',
                gameState: seeded,
              } as unknown as Record<string, unknown>,
            })}
            onScoreUpdated={(rep) => scores.push(rep)}
            onClose={() => {}}
          />,
        );
      });
      await flushMicrotasks();

      const hostBtn = container.querySelector('[data-testid="baucua-shake-btn"]') as HTMLButtonElement;
      expect(hostBtn.textContent).toBe('Lắc Bát!');
      act(() => {
        hostBtn.click();
      });
      await flushMicrotasks();
      expect(
        postedActions.some((a) => a.url.endsWith('/rooms/room-bc-live/action') && a.body.type === 'shake_reveal'),
      ).toBe(true);

      const finishedHistory = Array.from({ length: 8 }, (_, idx) => ({
        round: idx + 1,
        dice: ['bau', 'cua', 'tom'],
        luckyMascot: 'bau',
        event: 'none',
        isTriple: false,
        jackpotWonAmount: 0,
        settlements: [],
      }));
      const finishedState = {
        ...seeded,
        phase: 'match_over',
        round: 8,
        totalRounds: 8,
        winnerId: 'p-bc-self',
        finishedAt: '2026-12-30T10:00:00Z',
        rollHistory: finishedHistory,
        currentDice: ['bau', 'cua', 'tom'],
        players: seeded.players.map((p) =>
          p.id === 'p-bc-self' ? { ...p, coins: 2400 } : { ...p, coins: 900 },
        ),
        finalStandings: [
          {
            playerId: 'p-bc-self',
            displayName: 'Khach Tet',
            placement: 1,
            finalCoins: 2400,
            netProfit: 1400,
            tripleHits: 1,
            jackpotsWon: 0,
            dealerWins: 0,
            roundsWon: 5,
            rescuesUsed: 0,
            eloDelta: 24,
            isBot: false,
          },
          {
            playerId: seeded.players[1].id,
            displayName: seeded.players[1].displayName,
            placement: 2,
            finalCoins: 900,
            netProfit: -100,
            tripleHits: 0,
            jackpotsWon: 0,
            dealerWins: 0,
            roundsWon: 2,
            rescuesUsed: 0,
            eloDelta: -12,
            isBot: true,
          },
        ],
      };

      const evt = new MessageEvent('state_update', {
        data: JSON.stringify({
          id: 'room-bc-live',
          code: 'BC777',
          status: 'finished',
          myActorId: 'p-bc-self',
          gameState: finishedState,
        }),
      });
      act(() => {
        listeners.state_update?.forEach((fn) => fn(evt));
      });
      await flushMicrotasks();
      act(() => {
        listeners.state_update?.forEach((fn) => fn(evt));
      });
      await flushMicrotasks();

      expect(scores).toHaveLength(1);
      expect(scores[0].game).toBe('baucua');
      expect(scores[0].won).toBe(true);
      expect(scores[0].coins).toBe(2400);
      expect(scores[0].verifiedResult?.gameSlug).toBe('baucua');
      expect(scores[0].verifiedResult?.integrityPassed).toBe(true);

      // 4. Local offline solo finish awaits POST /api/minigames/baucua/solo/record before emitting onScoreUpdated
      let resolveSolo!: (res: Response) => void;
      const soloPromise = new Promise<Response>((r) => {
        resolveSolo = r;
      });
      globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
        if (String(input).includes('/api/minigames/baucua/solo/record')) return soloPromise;
        return Promise.resolve(new Response('{}', { status: 200 }));
      }) as unknown as typeof fetch;

      const soloScores: BauCuaOverlayScoreReport[] = [];
      act(() => {
        root!.render(
          <BauCuaGameOverlay
            key="solo-finish-await"
            config={makeBaseConfig({
              mode: 'classic_tet',
              isSoloAi: true,
              roomId: undefined,
              roomCode: undefined,
              initialState: { gameState: finishedState } as unknown as Record<string, unknown>,
            })}
            onScoreUpdated={(rep) => soloScores.push(rep)}
            onClose={() => {}}
          />,
        );
      });
      await flushMicrotasks();
      expect(soloScores).toHaveLength(0); // Not emitted until solo/record completes!

      resolveSolo(
        new Response(
          JSON.stringify({
            eloDelta: 33,
            verifiedResult: {
              schemaVersion: 1,
              gameSlug: 'baucua',
              matchId: seeded.matchId,
              mode: 'classic_tet',
              outcome: 'win',
              winnerId: 'p-bc-self',
              winnerTeam: null,
              isDraw: false,
              turns: 8,
              durationSec: 90,
              rankedEligible: true,
              integrityPassed: true,
              verificationSource: 'server_verified',
              digest: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
              verifiedAt: '2026-12-30T10:05:00Z',
              checks: [{ code: 'phase_terminal', passed: true, detail: 'ok' }],
              violations: [],
              standings: [
                {
                  playerId: 'p-bc-self',
                  displayName: 'Khach Tet',
                  rank: 1,
                  outcome: 'win',
                  score: 2400,
                  eloDelta: 33,
                  isBot: false,
                },
              ],
            },
          }),
          { status: 200 },
        ),
      );
      await flushMicrotasks();
      expect(soloScores).toHaveLength(1);
      expect(soloScores[0].eloDelta).toBe(33);
      expect(soloScores[0].verifiedResult?.verificationSource).toBe('server_verified');
    } finally {
      (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
    }
  });
});
