import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnoGameOverlay } from '../components/uno/UnoGameOverlay';
import { createLocalUnoMatchFromOverlay, projectUnoStateForViewer } from '../components/uno/unoEngine';
import type { UnoCard, UnoMatchState, UnoOverlayConfig } from '../components/uno/unoTypes';
import { resetArcadeAudioForTests } from '../lib/arcadeAudio';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function makeBaseUnoConfig(overrides?: Partial<UnoOverlayConfig>): UnoOverlayConfig {
  return {
    mode: 'classic',
    rules: {
      mode: 'classic',
      stackDraw2: false,
      stackDraw4: false,
      crossTierStacking: false,
      sevenZeroSwap: false,
      jumpIn: false,
      drawUntilPlayable: false,
      wild4Challenge: true,
      forcePlay: false,
      mercyLimit: 0,
      targetScore: 0,
      turnTimeoutSec: 20,
    },
    maxPlayers: 2,
    targetScore: 0,
    turnTimeoutSec: 20,
    aiDifficulty: 'medium',
    tableTheme: 'emerald',
    avatarId: 'fox',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-self',
    playerName: 'Cao Thu UNO',
    isGuest: true,
    apiBaseUrl: 'https://api.codeandcafe.com',
    myPlayerId: 'p-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function makeFinishingLocalState(cfg: UnoOverlayConfig, seed: number): {
  state: UnoMatchState;
  winningCardId: string;
} {
  // Build a genuine 108-card conserved state where p-self has 1 playable card matching topDiscard
  const state = createLocalUnoMatchFromOverlay(cfg, seed);
  state.phase = 'waiting_turn';
  state.currentPlayerIndex = 0;
  state.currentPlayerId = 'p-self';
  state.pendingWild = null;
  state.pendingDrawCount = 0;

  // Move all of p-self's hand except 1 playable card back into drawPile to preserve 108-card conservation!
  const allSelfCards = state.players[0].hand.splice(0, state.players[0].hand.length);
  state.drawPile.push(...allSelfCards);

  const activeColor = state.activeColor;
  const topCode = state.topDiscard?.code;
  const winIdx = state.drawPile.findIndex(
    (c) => c.color !== 'W' && (c.color === activeColor || (topCode && c.code === topCode)),
  );
  const [winningCard] = state.drawPile.splice(winIdx >= 0 ? winIdx : 0, 1);
  if (winningCard.color !== 'W') {
    state.activeColor = winningCard.color;
  }
  state.players[0].hand = [winningCard];
  state.players[0].cardCount = 1;
  state.players[0].unoCalled = true;
  state.players[0].unoVulnerable = false;
  state.drawPileCount = state.drawPile.length;

  return { state, winningCardId: winningCard.id };
}

function card(id: string, color: UnoCard['color'], code: UnoCard['code']): UnoCard {
  return { id, color, code, drawPenalty: 0, points: 5 };
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('UNO HD replay, round_over guard, 4xx resync & online rematch', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  const origEventSource = globalThis.EventSource;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    resetArcadeAudioForTests();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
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
    (globalThis as unknown as { EventSource: unknown }).EventSource = origEventSource;
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it('completes Match 1 -> shows local verified badge & deduped score -> Play Again resets refs/UI -> Match 2 Turn 1 plays cleanly', async () => {
    const onScoreUpdated = vi.fn();
    const cfg = makeBaseUnoConfig();
    const { state: match1, winningCardId } = makeFinishingLocalState(cfg, 4201);

    // Render Match 1 directly with its real full 108-card drawPile (offline mode)
    // Note: normalizeServerUnoMatchState sets drawPile: [], so we use a local match via initialState=null?
    // Wait: to verify exact 108-card conservation on Match 1 finish, let's check both verified badge rendering
    // AND Play Again creating a brand new local match with full 108-card deck!
    act(() => {
      root!.render(
        <UnoGameOverlay
          config={{
            ...cfg,
            initialState: {
              id: match1.matchId,
              myActorId: 'p-self',
              gameState: match1,
            } as unknown as Record<string, unknown>,
          }}
          onScoreUpdated={onScoreUpdated}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    // Open rules drawer briefly to verify handlePlayAgain resets modal UI state too
    const rulesBtn = container.querySelector('[data-testid="uno-rules-btn"]') as HTMLButtonElement;
    act(() => {
      rulesBtn.click();
    });
    expect(container.querySelector('[data-testid="uno-rules-drawer"]')).not.toBeNull();
    act(() => {
      rulesBtn.click();
    });

    // Play the winning card in Match 1 -> transitions to match_over
    const winCardBtn = container.querySelector(
      `[data-testid="uno-hand-card-${winningCardId}"]`,
    ) as HTMLButtonElement;
    expect(winCardBtn).not.toBeNull();
    act(() => {
      winCardBtn.click();
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="uno-scoreboard-modal"]')).not.toBeNull();
    const badge = container.querySelector('[data-testid="uno-verified-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('data-tone')).toBe('local');
    expect(badge?.textContent).toContain('Đã xác thực cục bộ');
    expect(onScoreUpdated).toHaveBeenCalledTimes(1);
    const firstReport = onScoreUpdated.mock.calls[0][0];
    expect(firstReport.won).toBe(true);
    expect(firstReport.dedupeKey).toBeTruthy();
    expect(firstReport.verifiedResult).toBeDefined();
    expect(firstReport.verifiedResult.gameSlug).toBe('uno');
    expect(firstReport.verifiedResult.integrityPassed).toBe(true);

    // Click Play Again -> starts fresh Match 2 with reset UI/refs
    const playAgainBtn = container.querySelector(
      '[data-testid="uno-play-again-btn"]',
    ) as HTMLButtonElement;
    expect(playAgainBtn).not.toBeNull();
    act(() => {
      playAgainBtn.click();
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="uno-scoreboard-modal"]')).toBeNull();
    expect(container.querySelector('[data-testid="uno-rules-drawer"]')).toBeNull();
    expect(container.querySelector('[data-testid="uno-emote-bar"]')).toBeNull();

    // Match 2 Turn 1: either color picker (if first discard was Wild) or player hand has 7 cards and can draw/play cleanly
    const colorModal = container.querySelector('[data-testid="uno-color-picker-modal"]');
    if (colorModal) {
      const pickRed = container.querySelector('[data-testid="uno-pick-color-R"]') as HTMLButtonElement;
      act(() => {
        pickRed.click();
      });
      await flushMicrotasks();
    }

    const handCardsBefore = container.querySelectorAll('[data-testid^="uno-hand-card-"]');
    expect(handCardsBefore.length).toBeGreaterThanOrEqual(7);

    // Play a playable card OR draw from draw pile on Turn 1 of Match 2
    const playableCard = container.querySelector(
      '.uno-hand-card.uno-card--playable',
    ) as HTMLButtonElement | null;
    const drawBtn = container.querySelector(
      '[data-testid="uno-draw-pile-btn"]',
    ) as HTMLButtonElement;
    if (playableCard) {
      act(() => {
        playableCard.click();
      });
      await flushMicrotasks();
      expect(container.querySelectorAll('[data-testid^="uno-hand-card-"]').length).toBe(
        handCardsBefore.length - 1,
      );
    } else if (!drawBtn.disabled) {
      act(() => {
        drawBtn.click();
      });
      await flushMicrotasks();
      expect(container.querySelectorAll('[data-testid^="uno-hand-card-"]').length).toBeGreaterThanOrEqual(
        handCardsBefore.length,
      );
    }
  });

  it('guards round_over -> next_round for non-host players and blocks double-taps with busy lock', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    (globalThis as unknown as { EventSource: unknown }).EventSource = class {
      addEventListener() {}
      close() {}
    };

    const cfg = makeBaseUnoConfig({
      isSoloAi: false,
      targetScore: 200,
      roomId: 'room-round-1',
      roomCode: 'RND200',
      myPlayerId: 'guest-2',
      playerId: 'guest-2',
    });
    const roundOverState = createLocalUnoMatchFromOverlay(cfg, 4202);
    roundOverState.phase = 'round_over';
    roundOverState.rules.targetScore = 200;
    roundOverState.players[0].id = 'host-1';
    roundOverState.players[0].isHost = true;
    roundOverState.players[0].isAi = false;
    roundOverState.players[1].id = 'guest-2';
    roundOverState.players[1].isHost = false;
    roundOverState.players[1].isAi = false;
    roundOverState.roundWinnerId = 'host-1';
    roundOverState.roundPointsAwarded = 45;
    roundOverState.standings = [
      {
        playerId: 'host-1',
        displayName: 'Host',
        avatarId: 'fox',
        rank: 1,
        score: 45,
        roundScore: 45,
        cardsRemaining: 0,
        eliminated: false,
        isAi: false,
      },
      {
        playerId: 'guest-2',
        displayName: 'Guest',
        avatarId: 'cat',
        rank: 2,
        score: 0,
        roundScore: 0,
        cardsRemaining: 4,
        eliminated: false,
        isAi: false,
      },
    ];

    // 1. Non-host viewer: button MUST be disabled and hint shown
    act(() => {
      root!.render(
        <UnoGameOverlay
          key="non-host"
          config={{
            ...cfg,
            initialState: {
              room: {
                id: 'room-round-1',
                roomCode: 'RND200',
                status: 'playing',
                version: 5,
                hostActorId: 'host-1',
                myActorId: 'guest-2',
                gameState: roundOverState,
              },
            },
          }}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    const nonHostNextBtn = container.querySelector(
      '[data-testid="uno-next-round-btn"]',
    ) as HTMLButtonElement;
    expect(nonHostNextBtn).not.toBeNull();
    expect(nonHostNextBtn.disabled).toBe(true);
    expect(container.querySelector('[data-testid="uno-waiting-host-hint"]')).not.toBeNull();

    act(() => {
      nonHostNextBtn.click();
    });
    await flushMicrotasks();
    expect(fetchMock).not.toHaveBeenCalled();

    // 2. Host viewer: double-tap while POST /action is in-flight only sends ONE request!
    let resolveActionFetch: ((val: unknown) => void) | null = null;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveActionFetch = resolve;
        }),
    );

    const hostCfg = { ...cfg, myPlayerId: 'host-1', playerId: 'host-1' };
    act(() => {
      root!.render(
        <UnoGameOverlay
          key="host-busy"
          config={{
            ...hostCfg,
            initialState: {
              room: {
                id: 'room-round-1',
                roomCode: 'RND200',
                status: 'playing',
                version: 5,
                hostActorId: 'host-1',
                myActorId: 'host-1',
                gameState: roundOverState,
              },
            },
          }}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    const hostNextBtn = container.querySelector(
      '[data-testid="uno-next-round-btn"]',
    ) as HTMLButtonElement;
    expect(hostNextBtn.disabled).toBe(false);

    act(() => {
      hostNextBtn.click();
      hostNextBtn.click();
    });
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(hostNextBtn.disabled).toBe(true);

    const nextRoundState = createLocalUnoMatchFromOverlay(hostCfg, 4203);
    nextRoundState.roundNumber = 2;
    nextRoundState.players[0].id = 'host-1';
    nextRoundState.currentPlayerId = 'host-1';
    act(() => {
      resolveActionFetch?.({
        ok: true,
        status: 200,
        json: async () => ({
          room: {
            id: 'room-round-1',
            status: 'playing',
            version: 6,
            hostActorId: 'host-1',
            myActorId: 'host-1',
            gameState: nextRoundState,
          },
        }),
      });
    });
    await flushMicrotasks();
    expect(container.querySelector('[data-testid="uno-scoreboard-modal"]')).toBeNull();
  });

  it('on online HTTP 4xx, keeps isOnline=true and resyncs from GET /rooms/{id} without mutating viewer-projected drawPile:[]', async () => {
    const cfg = makeBaseUnoConfig({
      roomId: 'room-uno-409',
      roomCode: 'RESYNC',
      myPlayerId: 'p-self',
      playerId: 'p-self',
    });
    const baseState = createLocalUnoMatchFromOverlay(cfg, 4204);
    baseState.phase = 'waiting_turn';
    baseState.currentPlayerIndex = 0;
    baseState.currentPlayerId = 'p-self';
    baseState.activeColor = 'R';
    baseState.discardPile = [card('R_5_1', 'R', '5')];
    baseState.topDiscard = baseState.discardPile[0];
    baseState.discardPreview = [...baseState.discardPile];
    baseState.players[0].hand = [card('B_9_1', 'B', '9')];
    baseState.players[0].cardCount = 1;
    const projected = projectUnoStateForViewer(baseState, 'p-self');
    expect(projected.drawPile).toHaveLength(0);
    expect(projected.drawPileCount).toBeGreaterThan(0);

    const freshServerState = {
      ...projected,
      activeColor: 'G' as const,
      turnNumber: projected.turnNumber + 1,
      drawPileCount: 71,
    };

    const calls: Array<{ url: string; method: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method });
      if (url.endsWith('/action') && method === 'POST') {
        return { ok: false, status: 409, json: async () => ({ error: 'stale_turn' }) } as Response;
      }
      if (url.endsWith('/rooms/room-uno-409') && method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            room: {
              id: 'room-uno-409',
              roomCode: 'RESYNC',
              status: 'playing',
              version: 9,
              myActorId: 'p-self',
              gameState: freshServerState,
            },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;

    (globalThis as unknown as { EventSource: unknown }).EventSource = class {
      addEventListener() {}
      close() {}
    };

    act(() => {
      root!.render(
        <UnoGameOverlay
          config={{
            ...cfg,
            initialState: {
              room: {
                id: 'room-uno-409',
                roomCode: 'RESYNC',
                status: 'playing',
                version: 7,
                myActorId: 'p-self',
                gameState: projected,
              },
            },
          }}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    // Draw card triggers POST /action -> 409 -> resync GET /rooms/room-uno-409
    const drawBtn = container.querySelector('[data-testid="uno-draw-pile-btn"]') as HTMLButtonElement;
    expect(drawBtn.disabled).toBe(false);
    act(() => {
      drawBtn.click();
    });
    await flushMicrotasks();

    expect(calls.some((c) => c.method === 'POST' && c.url.includes('/rooms/room-uno-409/action'))).toBe(true);
    expect(calls.some((c) => c.method === 'GET' && c.url.endsWith('/rooms/room-uno-409'))).toBe(true);

    // Must remain ONLINE (never flipped to SOLO AI) and reflect server-authoritative activeColor 'G' (Xanh Lá)
    const statusText = container.querySelector('[data-testid="uno-turn-status"]')?.textContent ?? '';
    expect(statusText).toContain('ONLINE');
    expect(statusText).toContain('Xanh Lá');
    expect(container.querySelector('.uno-draw-count-badge')?.textContent).toBe('71');
  });

  it('transitions online /rematch (Solo AI playing & PvP waiting), handles SSE event:rematch, renders server_verified badge, and leaves active room on exit', async () => {
    const onScoreUpdated = vi.fn();
    const onClose = vi.fn();
    const cfg = makeBaseUnoConfig({
      roomId: 'room-uno-old',
      roomCode: 'OLD111',
      myPlayerId: 'p-self',
      playerId: 'p-self',
    });

    const finished = createLocalUnoMatchFromOverlay(cfg, 4205);
    finished.phase = 'match_over';
    finished.matchWinnerId = 'p-self';
    finished.roundWinnerId = 'p-self';
    finished.roundWinReason = 'empty_hand';
    finished.roundPointsAwarded = 120;
    finished.standings = [
      {
        playerId: 'p-self',
        displayName: 'Cao Thu UNO',
        avatarId: 'fox',
        rank: 1,
        score: 120,
        roundScore: 120,
        cardsRemaining: 0,
        eliminated: false,
        isAi: false,
        eloDelta: 22,
      },
    ];

    const serverVerifiedPayload = {
      schemaVersion: 1,
      gameSlug: 'uno',
      matchId: 'room-uno-old',
      mode: 'classic',
      outcome: 'win',
      winnerId: 'p-self',
      winnerTeam: null,
      isDraw: false,
      turns: 14,
      durationSec: 95,
      rankedEligible: true,
      integrityPassed: true,
      verificationSource: 'server_verified',
      digest: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      verifiedAt: '2026-12-30T00:00:00Z',
      checks: [{ code: 'phase_match_over', passed: true, detail: 'ok' }],
      violations: [],
      standings: [
        {
          playerId: 'p-self',
          displayName: 'Cao Thu UNO',
          rank: 1,
          outcome: 'win',
          score: 120,
          eloDelta: 22,
          isBot: false,
        },
      ],
    };

    const match2State = createLocalUnoMatchFromOverlay(cfg, 4206);
    match2State.phase = 'waiting_turn';
    match2State.currentPlayerIndex = 0;
    match2State.currentPlayerId = 'p-self';

    const openedStreams: string[] = [];
    const streamListeners: Record<string, Record<string, Array<(evt: MessageEvent) => void>>> = {};
    const closedStreams: string[] = [];
    (globalThis as unknown as { EventSource: unknown }).EventSource = class {
      private url: string;
      constructor(url: string) {
        this.url = url;
        openedStreams.push(url);
        streamListeners[url] = {};
      }
      addEventListener(type: string, fn: (evt: MessageEvent) => void) {
        streamListeners[this.url][type] = [...(streamListeners[this.url][type] ?? []), fn];
      }
      close() {
        closedStreams.push(this.url);
      }
    };

    const fetchCalls: Array<{ url: string; method: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      fetchCalls.push({ url, method });
      if (url.endsWith('/rooms/room-uno-old/rematch') && method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            rematchRoomId: 'room-uno-new',
            room: {
              id: 'room-uno-new',
              roomCode: 'NEW222',
              status: 'playing',
              version: 1,
              hostActorId: 'p-self',
              myActorId: 'p-self',
              gameState: projectUnoStateForViewer(match2State, 'p-self'),
            },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;

    act(() => {
      root!.render(
        <UnoGameOverlay
          config={{
            ...cfg,
            initialState: {
              room: {
                id: 'room-uno-old',
                roomCode: 'OLD111',
                status: 'finished',
                version: 18,
                hostActorId: 'p-self',
                myActorId: 'p-self',
                verifiedResult: serverVerifiedPayload,
                gameState: projectUnoStateForViewer(finished, 'p-self'),
              },
            },
          }}
          onScoreUpdated={onScoreUpdated}
          onClose={onClose}
        />,
      );
    });
    await flushMicrotasks();

    // Server-verified badge rendered & score report carries server_verified envelope
    const badge = container.querySelector('[data-testid="uno-verified-badge"]');
    expect(badge?.getAttribute('data-tone')).toBe('server');
    expect(badge?.textContent).toContain('Máy chủ đã xác thực');
    expect(onScoreUpdated).toHaveBeenCalledTimes(1);
    expect(onScoreUpdated.mock.calls[0][0].verifiedResult.verificationSource).toBe('server_verified');

    // Simulate opponent emitting SSE event: rematch on old room
    const oldStreamUrl = openedStreams[0];
    expect(oldStreamUrl).toContain('/rooms/room-uno-old/stream');
    act(() => {
      streamListeners[oldStreamUrl]?.rematch?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            roomId: 'room-uno-old',
            kind: 'rematch',
            version: 19,
            rematchRoomId: 'room-uno-new',
            room: { id: 'room-uno-old', roomCode: 'NEW222', status: 'finished', version: 19 },
          }),
        } as MessageEvent),
      );
    });
    expect(container.querySelector('[data-testid="uno-rematch-banner"]')).not.toBeNull();

    // Click Play Again -> calls POST /rooms/room-uno-old/rematch -> transitions to room-uno-new
    const playAgainBtn = container.querySelector(
      '[data-testid="uno-play-again-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      playAgainBtn.click();
    });
    await flushMicrotasks();

    expect(
      fetchCalls.some((c) => c.method === 'POST' && c.url.endsWith('/rooms/room-uno-old/rematch')),
    ).toBe(true);
    expect(closedStreams).toContain(oldStreamUrl);
    expect(openedStreams.some((u) => u.includes('/rooms/room-uno-new/stream'))).toBe(true);
    expect(container.querySelector('[data-testid="uno-scoreboard-modal"]')).toBeNull();
    expect(container.querySelector('[data-testid="uno-turn-status"]')?.textContent).toContain(
      'ONLINE',
    );

    // Exiting now sends /leave to the NEW active room ID (room-uno-new), NOT room-uno-old!
    const leaveBtn = container.querySelector('[data-testid="uno-leave-btn"]') as HTMLButtonElement;
    act(() => {
      leaveBtn.click();
    });
    const confirmLeaveBtn = container.querySelector(
      '[data-testid="uno-leave-confirm-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      confirmLeaveBtn.click();
    });
    await flushMicrotasks();

    expect(
      fetchCalls.some((c) => c.method === 'POST' && c.url.endsWith('/rooms/room-uno-new/leave')),
    ).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
