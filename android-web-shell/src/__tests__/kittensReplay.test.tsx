import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KittensGameOverlay } from '../components/kittens/KittensGameOverlay';
import { makeKittensCard } from '../components/kittens/kittensDecks';
import {
  createLocalKittensMatchFromOverlay,
  projectKittensStateForViewer,
  syncDerivedKittensState,
} from '../components/kittens/kittensEngine';
import type { KittensMatchState, KittensOverlayConfig } from '../components/kittens/kittensTypes';
import { resetArcadeAudioForTests } from '../lib/arcadeAudio';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function makeBaseKittensConfig(overrides?: Partial<KittensOverlayConfig>): KittensOverlayConfig {
  return {
    mode: 'classic',
    maxPlayers: 2,
    turnTimeoutSec: 20,
    nopeWindowMs: 4000,
    aiDifficulty: 'medium',
    tableTheme: 'cat_cafe',
    avatarId: 'bomber',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-self',
    playerName: 'Cao Thu Meo No',
    isGuest: true,
    apiBaseUrl: 'https://api.codeandcafe.com',
    myPlayerId: 'p-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function makeOneDrawFinishState(cfg: KittensOverlayConfig, seed: number): KittensMatchState {
  // Valid 56-card conserved 2-player state where p-self has NO Defuse and top of drawPile is Exploding Kitten
  const state = createLocalKittensMatchFromOverlay(cfg, seed);
  state.phase = 'waiting_turn';
  state.currentPlayerIndex = 0;

  // Move any Defuse from p-self's hand into discardPile (preserving exact 56-card conservation!)
  for (let i = state.players[0].hand.length - 1; i >= 0; i -= 1) {
    if (state.players[0].hand[i].code === 'defuse') {
      const [def] = state.players[0].hand.splice(i, 1);
      state.discardPile.push(def);
    }
  }
  // Place an existing Exploding Kitten from drawPile on index 0 (top)
  const ekIdx = state.drawPile.findIndex((c) => c.code === 'exploding_kitten');
  if (ekIdx > 0) {
    const [ek] = state.drawPile.splice(ekIdx, 1);
    state.drawPile.unshift(ek);
  }
  syncDerivedKittensState(state);
  return state;
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Exploding Kittens HD replay, fresh matchId, 4xx resync & online rematch', () => {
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
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('always generates a fresh unique matchId (never reusing config.roomId) and plays Match 1 -> Finish -> verified badge -> Play Again -> Match 2 Turn 1 cleanly', async () => {
    const cfgWithRoom = makeBaseKittensConfig({ roomId: 'finished-room-99' });
    const localA = createLocalKittensMatchFromOverlay(cfgWithRoom);
    const localB = createLocalKittensMatchFromOverlay(cfgWithRoom);
    expect(localA.matchId).not.toBe('finished-room-99');
    expect(localB.matchId).not.toBe('finished-room-99');
    expect(localA.matchId).not.toBe(localB.matchId);
    expect(localA.matchId.startsWith('kittens-local-')).toBe(true);

    const onScoreUpdated = vi.fn();
    const offlineCfg = makeBaseKittensConfig();
    const match1 = makeOneDrawFinishState(offlineCfg, 5101);

    act(() => {
      root!.render(
        <KittensGameOverlay
          config={{
            ...offlineCfg,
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

    // Open discard inspector before finishing to verify handlePlayAgain resets modal flags too
    const discardBtn = container.querySelector(
      '[data-testid="ek-discard-pile-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      discardBtn.click();
    });
    expect(container.querySelector('[data-testid="ek-discard-inspector-modal"]')).not.toBeNull();
    act(() => {
      (
        container.querySelector(
          '[data-testid="ek-discard-inspector-modal"] button',
        ) as HTMLButtonElement
      ).click();
    });

    // Draw top Exploding Kitten without Defuse -> Match 1 finishes with 100% intact 56-card deck!
    const drawBtn = container.querySelector('[data-testid="ek-draw-btn"]') as HTMLButtonElement;
    expect(drawBtn.disabled).toBe(false);
    act(() => {
      drawBtn.click();
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="ek-scoreboard-modal"]')).not.toBeNull();
    const badge = container.querySelector('[data-testid="ek-verified-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('data-tone')).toBe('local');
    expect(badge?.textContent).toContain('Đã xác thực cục bộ');

    expect(onScoreUpdated).toHaveBeenCalledTimes(1);
    const report1 = onScoreUpdated.mock.calls[0][0];
    expect(report1.won).toBe(false);
    expect(report1.dedupeKey).toBeTruthy();
    expect(report1.verifiedResult.integrityPassed).toBe(true);
    expect(report1.verifiedResult.matchId).toBe(match1.matchId);

    // Click Play Again -> Match 2 starts cleanly with fresh deck & Turn 1
    const playAgainBtn = container.querySelector(
      '[data-testid="ek-play-again-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      playAgainBtn.click();
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="ek-scoreboard-modal"]')).toBeNull();
    expect(container.querySelector('[data-testid="ek-discard-inspector-modal"]')).toBeNull();

    // Match 2 Turn 1: p-self has 8 cards (7 safe + 1 Defuse) and can draw cleanly!
    const handCardsM2 = container.querySelectorAll('[data-testid^="ek-hand-card-"]');
    expect(handCardsM2.length).toBe(8);
    const drawPileCountBefore = Number(
      container.querySelector('.ek-draw-count-pill')?.textContent ?? '0',
    );
    expect(drawPileCountBefore).toBeGreaterThan(20);

    const drawBtnM2 = container.querySelector('[data-testid="ek-draw-btn"]') as HTMLButtonElement;
    expect(drawBtnM2.disabled).toBe(false);
    act(() => {
      drawBtnM2.click();
    });
    await flushMicrotasks();

    // Either drew a safe card (hand +1, deck -1) OR drew Exploding Kitten and opened Defuse placement modal
    const defuseModal = container.querySelector('[data-testid="ek-defuse-modal"]');
    const drawPileCountAfter = Number(
      container.querySelector('.ek-draw-count-pill')?.textContent ?? '0',
    );
    expect(drawPileCountAfter).toBe(drawPileCountBefore - 1);
    if (defuseModal) {
      const confirmPlace = container.querySelector(
        '[data-testid="ek-place-confirm-btn"]',
      ) as HTMLButtonElement;
      act(() => {
        confirmPlace.click();
      });
      await flushMicrotasks();
      expect(container.querySelector('[data-testid="ek-defuse-modal"]')).toBeNull();
    } else {
      expect(container.querySelectorAll('[data-testid^="ek-hand-card-"]').length).toBe(9);
    }
  });

  it('on online HTTP 4xx (resolve_nope race), resyncs via GET /rooms/{id} without flipping offline into empty-deck soft-lock, and blocks eliminated viewers from spamming resolve_nope', async () => {
    vi.useFakeTimers();

    const cfg = makeBaseKittensConfig({
      roomId: 'room-ek-409',
      roomCode: 'MEO409',
      myPlayerId: 'p-self',
      playerId: 'p-self',
    });

    const nopeState = createLocalKittensMatchFromOverlay(cfg, 5102);
    nopeState.phase = 'nope_window';
    nopeState.currentPlayerIndex = 0;
    nopeState.pendingAction = {
      kind: 'card',
      actorId: 'p-self',
      lastActorId: 'p-self',
      cardCode: 'skip',
      nopeCount: 0,
      isCancelled: false,
      nopeChain: [],
      passedActorIds: [],
      deadlineMs: Date.now() + 600,
    };
    syncDerivedKittensState(nopeState);
    const projectedNope = projectKittensStateForViewer(nopeState, 'p-self');
    expect(projectedNope.drawPile).toHaveLength(0);
    expect(projectedNope.drawPileCount).toBeGreaterThan(20);

    const resyncedState = createLocalKittensMatchFromOverlay(cfg, 5102);
    resyncedState.phase = 'waiting_turn';
    resyncedState.turnNumber = 4;
    resyncedState.currentPlayerIndex = 0;
    syncDerivedKittensState(resyncedState);
    const projectedFresh = projectKittensStateForViewer(resyncedState, 'p-self');

    const calls: Array<{ url: string; method: string; body?: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });
      if (url.endsWith('/rooms/room-ek-409/action') && method === 'POST') {
        return {
          ok: false,
          status: 409,
          json: async () => ({ error: 'nope_already_resolved' }),
        } as Response;
      }
      if (url.endsWith('/rooms/room-ek-409') && method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            room: {
              id: 'room-ek-409',
              roomCode: 'MEO409',
              status: 'playing',
              version: 14,
              myActorId: 'p-self',
              gameState: projectedFresh,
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
        <KittensGameOverlay
          key="alive-nope-race"
          config={{
            ...cfg,
            initialState: {
              room: {
                id: 'room-ek-409',
                roomCode: 'MEO409',
                status: 'playing',
                version: 12,
                myActorId: 'p-self',
                gameState: projectedNope,
              },
            },
          }}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="ek-nope-banner"]')).not.toBeNull();

    // Advance past deadline -> single setTimeout fires resolve_nope -> 409 -> GET /rooms/room-ek-409 resync
    await act(async () => {
      vi.advanceTimersByTime(700);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      calls.some(
        (c) =>
          c.method === 'POST' &&
          c.url.endsWith('/rooms/room-ek-409/action') &&
          c.body?.includes('resolve_nope'),
      ),
    ).toBe(true);
    expect(calls.some((c) => c.method === 'GET' && c.url.endsWith('/rooms/room-ek-409'))).toBe(
      true,
    );

    // Must STILL be ONLINE (NOT flipped to SOLO AI!) and updated to authoritative waiting_turn
    expect(container.querySelector('[data-testid="ek-turn-status"]')?.textContent).toContain(
      'ONLINE',
    );
    expect(container.querySelector('[data-testid="ek-nope-banner"]')).toBeNull();
    expect(Number(container.querySelector('.ek-draw-count-pill')?.textContent ?? '0')).toBe(
      projectedFresh.drawPileCount,
    );

    // Verify eliminated viewer in nope_window does NOT send resolve_nope at all!
    calls.length = 0;
    const eliminatedNope = projectKittensStateForViewer(nopeState, 'p-self');
    eliminatedNope.players[0].alive = false;
    eliminatedNope.players[0].eliminated = true;
    eliminatedNope.pendingAction!.deadlineMs = Date.now() + 500;

    act(() => {
      root!.render(
        <KittensGameOverlay
          key="eliminated-viewer"
          config={{
            ...cfg,
            initialState: {
              room: {
                id: 'room-ek-409',
                roomCode: 'MEO409',
                status: 'playing',
                version: 15,
                myActorId: 'p-self',
                gameState: eliminatedNope,
              },
            },
          }}
          onClose={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    expect(
      calls.some((c) => c.body?.includes('resolve_nope')),
    ).toBe(false);
  });

  it('transitions online /rematch (Solo AI playing & PvP waiting), handles SSE event:rematch, renders server_verified badge, and leaves active room on exit', async () => {
    const onScoreUpdated = vi.fn();
    const onClose = vi.fn();
    const cfg = makeBaseKittensConfig({
      roomId: 'room-ek-old',
      roomCode: 'OLDMEO',
      myPlayerId: 'p-self',
      playerId: 'p-self',
    });

    const finished = createLocalKittensMatchFromOverlay(cfg, 5103);
    finished.phase = 'match_over';
    finished.winnerId = 'p-self';
    finished.players[1].alive = false;
    finished.players[1].eliminated = true;
    finished.standings = [
      {
        seatIndex: 0,
        playerId: 'p-self',
        playerType: 'guest',
        displayName: 'Cao Thu Meo No',
        avatarId: 'bomber',
        isAi: false,
        rank: 1,
        finalRank: 1,
        survived: true,
        eliminated: false,
        defusesUsed: 1,
        nopesPlayed: 2,
        combosPlayed: 0,
        cardsDrawn: 5,
        eloBefore: 1200,
        eloAfter: 1226,
        eloDelta: 26,
      },
    ];

    const serverVerifiedPayload = {
      schemaVersion: 1,
      gameSlug: 'kittens',
      matchId: 'room-ek-old',
      mode: 'classic',
      outcome: 'win',
      winnerId: 'p-self',
      winnerTeam: null,
      isDraw: false,
      turns: 11,
      durationSec: 88,
      rankedEligible: true,
      integrityPassed: true,
      verificationSource: 'server_verified',
      digest: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      verifiedAt: '2026-12-30T00:00:00Z',
      checks: [{ code: 'phase_match_over', passed: true, detail: 'ok' }],
      violations: [],
      standings: [
        {
          playerId: 'p-self',
          displayName: 'Cao Thu Meo No',
          rank: 1,
          outcome: 'win',
          score: 1310,
          eloDelta: 26,
          isBot: false,
        },
      ],
    };

    const match2 = createLocalKittensMatchFromOverlay(cfg, 5104);
    match2.players[0].hand.push(makeKittensCard('skip', 99));
    syncDerivedKittensState(match2);

    const openedStreams: string[] = [];
    const closedStreams: string[] = [];
    const streamListeners: Record<string, Record<string, Array<(evt: MessageEvent) => void>>> = {};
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
      if (url.endsWith('/rooms/room-ek-old/rematch') && method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            rematchRoomId: 'room-ek-pvp-wait',
            room: {
              id: 'room-ek-pvp-wait',
              roomCode: 'MEOW99',
              status: 'waiting',
              version: 1,
              myActorId: 'p-self',
              gameState: null,
            },
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;

    act(() => {
      root!.render(
        <KittensGameOverlay
          config={{
            ...cfg,
            initialState: {
              room: {
                id: 'room-ek-old',
                roomCode: 'OLDMEO',
                status: 'finished',
                version: 21,
                myActorId: 'p-self',
                verifiedResult: serverVerifiedPayload,
                gameState: projectKittensStateForViewer(finished, 'p-self'),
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
    const badge = container.querySelector('[data-testid="ek-verified-badge"]');
    expect(badge?.getAttribute('data-tone')).toBe('server');
    expect(badge?.textContent).toContain('Máy chủ đã xác thực');
    expect(onScoreUpdated).toHaveBeenCalledTimes(1);
    expect(onScoreUpdated.mock.calls[0][0].verifiedResult.verificationSource).toBe('server_verified');

    // Emit SSE event: rematch on old room
    const oldStreamUrl = openedStreams[0];
    act(() => {
      streamListeners[oldStreamUrl]?.rematch?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            roomId: 'room-ek-old',
            kind: 'rematch',
            version: 22,
            rematchRoomId: 'room-ek-pvp-wait',
            room: { id: 'room-ek-old', roomCode: 'MEOW99', status: 'finished', version: 22 },
          }),
        } as MessageEvent),
      );
    });
    expect(container.querySelector('[data-testid="ek-rematch-banner"]')).not.toBeNull();

    // Click Play Again -> POST /rematch returns waiting PvP room -> re-subscribes SSE & shows waiting banner
    const playAgainBtn = container.querySelector(
      '[data-testid="ek-play-again-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      playAgainBtn.click();
    });
    await flushMicrotasks();

    expect(
      fetchCalls.some((c) => c.method === 'POST' && c.url.endsWith('/rooms/room-ek-old/rematch')),
    ).toBe(true);
    expect(closedStreams).toContain(oldStreamUrl);
    const newStreamUrl = openedStreams.find((u) => u.includes('/rooms/room-ek-pvp-wait/stream'));
    expect(newStreamUrl).toBeDefined();
    expect(container.querySelector('[data-testid="ek-rematch-banner"]')?.textContent).toContain(
      'MEOW99',
    );
    // Score MUST NOT double-emit while waiting in PvP rematch room
    expect(onScoreUpdated).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="ek-verified-badge"]')?.getAttribute('data-tone')).toBe(
      'server',
    );

    // When PvP rematch room starts, SSE emits state_update with status: 'playing' -> enters Match 2!
    act(() => {
      streamListeners[newStreamUrl!]?.state_update?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            room: {
              id: 'room-ek-pvp-wait',
              roomCode: 'MEOW99',
              status: 'playing',
              version: 2,
              myActorId: 'p-self',
              gameState: projectKittensStateForViewer(match2, 'p-self'),
            },
          }),
        } as MessageEvent),
      );
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="ek-scoreboard-modal"]')).toBeNull();
    expect(container.querySelector('[data-testid="ek-turn-status"]')?.textContent).toContain(
      'ONLINE',
    );

    // Leave active room calls POST /rooms/room-ek-pvp-wait/leave
    const leaveBtn = container.querySelector('[data-testid="ek-leave-btn"]') as HTMLButtonElement;
    act(() => {
      leaveBtn.click();
    });
    const confirmLeave = container.querySelector(
      '[data-testid="ek-leave-confirm-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      confirmLeave.click();
    });
    await flushMicrotasks();

    expect(
      fetchCalls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/rooms/room-ek-pvp-wait/leave'),
      ),
    ).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
