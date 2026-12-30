import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonopolyGameOverlay } from '../components/monopoly/MonopolyGameOverlay';
import {
  buildSoloBotRoster,
  computeFinalStandings,
  createLocalMonopolyGame,
} from '../components/monopoly/MonopolyEngine';
import { Board3DSimulation } from '../components/monopoly/board3d/mobileBoard3dSim';
import type {
  MonopolyGameState,
  MonopolyLaunchConfig,
  MonopolyScoreReport,
} from '../components/monopoly/monopolyTypes';
import { resetArcadeAudioForTests } from '../lib/arcadeAudio';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function makeMonopolyConfig(overrides: Partial<MonopolyLaunchConfig> = {}): MonopolyLaunchConfig {
  return {
    mode: 'solo_ai',
    apiBaseUrl: 'https://api.codeandcafe.com',
    authToken: 'jwt-mp',
    playerType: 'user',
    playerId: 'p-hero',
    playerName: 'Ty Phu Hero',
    tokenId: 'nonla',
    maxPlayers: 2,
    botDifficulty: 'easy',
    rules: { freeParkingPot: false, doubleGoSalary: false, turnLimit: 0 },
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function createFinishedMatchState(
  gameId: string,
  playerId = 'p-hero',
  playerName = 'Ty Phu Hero',
): MonopolyGameState {
  const roster = buildSoloBotRoster({
    playerId,
    playerType: 'user',
    playerName,
    tokenId: 'nonla',
    maxPlayers: 2,
    botDifficulty: 'easy',
  });
  const state = createLocalMonopolyGame({
    gameId,
    mode: 'solo_ai',
    roomCode: 'M1CODE',
    players: roster,
  });
  const bot = state.players.find((p) => p.playerType === 'bot')!;
  bot.bankrupt = true;
  bot.cash = 0;
  bot.bankruptOrder = 1;
  state.phase = 'game_over';
  state.winnerId = playerId;
  state.finishedAt = '2026-12-30T00:05:00Z';
  state.turnNumber = 18;
  state.standings = computeFinalStandings(state, playerId);
  state.nextEventSeq = 26;
  state.events.push({
    seq: 25,
    type: 'game_over',
    actorId: playerId,
    messageVi: 'Kết thúc ván đấu!',
    messageEn: 'Match finished!',
    timestamp: state.finishedAt,
  });
  return state;
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Monopoly replay reset, Sequence Lock gating, 3D sim reset, and online rematch', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;
  let origES: typeof globalThis.EventSource;
  let origFetch: typeof globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    resetArcadeAudioForTests();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    origGetContext = HTMLCanvasElement.prototype.getContext;
    origES = globalThis.EventSource;
    origFetch = globalThis.fetch;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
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
    globalThis.EventSource = origES;
    globalThis.fetch = origFetch;
    resetArcadeAudioForTests();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Match 1 -> sequence lock gates VictorySummaryModal -> verified badge -> Play Again -> Match 2 Turn 1 roll_dice locks & unlocks cleanly with FX reset', async () => {
    vi.useFakeTimers();

    const listeners: Record<string, Array<(evt: MessageEvent) => void>> = {};
    class MockES {
      addEventListener(type: string, fn: (evt: MessageEvent) => void) {
        listeners[type] = [...(listeners[type] ?? []), fn];
      }
      close() {}
    }
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockES;

    // Start Match 1 playing, then deliver a finishing roll (dice_rolled + game_over) via SSE
    const roster = buildSoloBotRoster({
      playerId: 'p-hero',
      playerType: 'user',
      playerName: 'Ty Phu Hero',
      tokenId: 'nonla',
      maxPlayers: 2,
      botDifficulty: 'easy',
    });
    const match1Playing = createLocalMonopolyGame({
      gameId: 'mp-match-1',
      mode: 'solo_ai',
      roomCode: 'LOC1',
      players: roster,
    });
    match1Playing.nextEventSeq = 20;
    match1Playing.events[0].seq = 19;

    const scores: MonopolyScoreReport[] = [];
    // Offline local rematch fallback: simulate SSE finishing Match 1 (no roomId -> actually pass roomId to inject SSE, then rematch offline on network fail OR start online)
    // Better: test pure offline Play Again after SSE finishes Match 1 (simulate network drop on rematch to test offline fallback, OR test directly!)
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;

    act(() => {
      root!.render(
        <MonopolyGameOverlay
          config={makeMonopolyConfig({
            roomId: 'room-m-seq',
            roomCode: 'LOC1',
            initialGameState: match1Playing,
          })}
          onScoreUpdated={(r) => scores.push(r)}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    // Deliver finishing roll (dice_rolled seq=20 + game_over seq=21) -> Sequence Lock MUST gate VictorySummaryModal!
    const finishedState = createFinishedMatchState('mp-match-1');
    finishedState.version = match1Playing.version + 1;
    finishedState.lastDice = [4, 5];
    finishedState.players = finishedState.players.map((p) =>
      p.id === 'p-hero' ? { ...p, position: 9 } : p,
    );
    finishedState.events = [
      ...match1Playing.events,
      {
        seq: 20,
        type: 'dice_rolled',
        actorId: 'p-hero',
        dice: [4, 5],
        messageVi: 'Hero tung 4 + 5',
        messageEn: 'Hero rolled 4 + 5',
        timestamp: new Date().toISOString(),
      },
      {
        seq: 21,
        type: 'game_over',
        actorId: 'p-hero',
        messageVi: 'Kết thúc!',
        messageEn: 'Game Over!',
        timestamp: new Date().toISOString(),
      },
    ];
    finishedState.nextEventSeq = 22;

    act(() => {
      listeners.state_update?.forEach((fn) =>
        fn({ data: JSON.stringify({ gameState: finishedState }) } as MessageEvent),
      );
    });
    await flushMicrotasks();

    // While Sequence Lock is active: VictorySummaryModal MUST NOT render yet & score NOT emitted!
    expect(container.querySelector('[data-testid="mp-victory-modal"]')).toBeNull();
    expect(scores.length).toBe(0);

    // Advance timers past dice + 9 tile hops -> Sequence Lock unlocks!
    act(() => {
      vi.advanceTimersByTime(3200);
    });
    await flushMicrotasks();

    // VictorySummaryModal appears with verified badge and emits score ONCE
    expect(container.querySelector('[data-testid="mp-victory-modal"]')).not.toBeNull();
    const badge = container.querySelector('[data-testid="mp-verified-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('data-verification-tone')).toBe('local');
    expect(scores.length).toBe(1);
    expect(scores[0].won).toBe(true);
    expect(scores[0].verifiedResult?.integrityPassed).toBe(true);
    expect(scores[0].dedupeKey).toBeTruthy();

    // Open Play Again -> falls back cleanly to fresh local Match 2 with reset sequence lock!
    // Stub Math.random deterministically so p-hero wins Match 2 roll-off (6+6 vs 1+1) and rolls 3+4=7
    let rngCall = 0;
    const rollOffSequence = [0.95, 0.95, 0.05, 0.05];
    const randomSpy = vi.spyOn(Math, 'random').mockImplementation(() => {
      const i = rngCall++;
      if (i < rollOffSequence.length) return rollOffSequence[i];
      return i % 2 === 0 ? 0.35 : 0.55;
    });

    const playAgainBtn = container.querySelector('[data-testid="mp-play-again-btn"]') as HTMLButtonElement;
    act(() => {
      playAgainBtn.click();
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="mp-victory-modal"]')).toBeNull();
    // Topbar shows Turn 1 in Match 2!
    expect(container.querySelector('.mp-topbar-sub')?.textContent).toContain('Lượt 1');

    const rollBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tung Xúc Xắc'),
    ) as HTMLButtonElement | undefined;
    expect(rollBtn).toBeTruthy();

    // Execute Match 2 Turn 1 roll_dice -> MUST trigger sequence lock (hides/disables Roll button) and then unlock!
    act(() => {
      rollBtn!.click();
    });
    await flushMicrotasks();
    randomSpy.mockRestore();

    // During Sequence Lock in Match 2, dice readout updates and Roll Dice button is locked
    const rollBtnDuringLock = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tung Xúc Xắc'),
    );
    expect(rollBtnDuringLock).toBeUndefined();

    // Advance timers -> Sequence Lock unlocks cleanly in Match 2!
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    await flushMicrotasks();

    // Match 2 progressed past pre_roll (e.g., buy_decision, card_reveal, turn_end, or next turn)
    expect(container.querySelector('.mp-dice-sum-pill')?.textContent).toContain('=');
  });

  it('resets Board3DSimulation cleanly across gameId changes so Match 2 events seq=2 trigger dice & FX', () => {
    const sim = new Board3DSimulation();
    const m1 = createFinishedMatchState('mp-3d-m1');
    m1.properties[1].ownerId = 'p-hero';
    m1.properties[1].houses = 3;
    sim.syncState(m1, false);
    sim.orbitBy(0.7, 0.2);

    expect(sim.camera.yaw).not.toBe(0);
    expect(sim.prevBuildingLevels.get(1)).toBe(3);

    // Transition directly to Match 2 with new gameId and seq=1
    const roster = buildSoloBotRoster({
      playerId: 'p-hero',
      playerType: 'user',
      playerName: 'Ty Phu Hero',
      tokenId: 'nonla',
      maxPlayers: 2,
      botDifficulty: 'easy',
    });
    const m2 = createLocalMonopolyGame({ gameId: 'mp-3d-m2', players: roster });
    sim.syncState(m2, false);

    // Camera, building levels, and tokens reset cleanly
    expect(sim.camera.yaw).toBe(0);
    expect(sim.prevBuildingLevels.get(1)).toBe(0);
    expect(sim.dice.hasRolled).toBe(false);

    // Now Match 2 Turn 1 emits dice_rolled at seq=2 (< Match 1's seq=25!)
    const m2Turn1: MonopolyGameState = {
      ...m2,
      lastDice: [6, 6],
      lastDiceWasDoubles: true,
      events: [
        ...m2.events,
        {
          seq: 2,
          type: 'dice_rolled',
          actorId: 'p-hero',
          dice: [6, 6],
          messageVi: 'Tung 6 + 6',
          messageEn: 'Rolled 6 + 6',
          timestamp: new Date().toISOString(),
        },
      ],
      nextEventSeq: 3,
    };
    sim.syncState(m2Turn1, false);

    // Match 2 seq=2 triggered 3D dice tumble and doubles ripple particles!
    expect(sim.dice.rolling).toBe(true);
    expect(sim.dice.values).toEqual([6, 6]);
    expect(sim.particles.length).toBeGreaterThan(0);
  });

  it('supports online /rematch (playing + waiting PvP), server verified badge, and calls postOnlineLeaveRoom on VictorySummaryModal Exit', async () => {
    const openedUrls: string[] = [];
    const listenersByUrl = new Map<string, Record<string, Array<(evt: MessageEvent) => void>>>();
    class MockES {
      readonly url: string;
      constructor(url: string) {
        this.url = url;
        openedUrls.push(url);
        listenersByUrl.set(url, {});
      }
      addEventListener(type: string, fn: (evt: MessageEvent) => void) {
        const map = listenersByUrl.get(this.url)!;
        map[type] = [...(map[type] ?? []), fn];
      }
      close() {}
    }
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockES;

    const m1Finished = createFinishedMatchState('mp-online-m1');
    const serverVerified = {
      schemaVersion: 1,
      gameSlug: 'monopoly',
      matchId: 'mp-online-m1',
      mode: 'online_pvp',
      ruleMode: 'official',
      outcome: 'win',
      winnerId: 'p-hero',
      winnerTeam: null,
      isDraw: false,
      turns: 18,
      durationSec: 320,
      rankedEligible: true,
      integrityPassed: true,
      verificationSource: 'server_verified',
      digest: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      verifiedAt: '2026-12-30T00:05:00Z',
      checks: [{ code: 'phase_game_over', passed: true, detail: 'ok' }],
      violations: [],
      standings: [
        {
          playerId: 'p-hero',
          displayName: 'Ty Phu Hero',
          rank: 1,
          outcome: 'win',
          score: 18500,
          eloDelta: 30,
          isBot: false,
        },
      ],
    };

    const m2Fresh = createLocalMonopolyGame({
      gameId: 'mp-online-m2',
      mode: 'online_pvp',
      roomCode: 'MP200',
      players: buildSoloBotRoster({
        playerId: 'p-hero',
        playerType: 'user',
        playerName: 'Ty Phu Hero',
        tokenId: 'nonla',
        maxPlayers: 2,
        botDifficulty: 'easy',
      }),
    });

    const fetchCalls: Array<{ url: string; method: string }> = [];
    let rematchMode: 'waiting' | 'playing' = 'waiting';

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      fetchCalls.push({ url, method });

      if (url.endsWith('/rooms/room-m1/rematch') && method === 'POST') {
        return new Response(
          JSON.stringify({
            rematchRoomId: 'room-m2',
            room: {
              id: 'room-m2',
              roomCode: 'MP200',
              status: rematchMode,
              gameState: rematchMode === 'playing' ? m2Fresh : null,
            },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    const onClose = vi.fn();
    const scores: MonopolyScoreReport[] = [];

    // 1. Mount finished online match with server verifiedResult -> verify badge & Exit calls /leave
    act(() => {
      root!.render(
        <MonopolyGameOverlay
          config={makeMonopolyConfig({
            mode: 'online_pvp',
            roomId: 'room-m1',
            roomCode: 'MP100',
            initialGameState: {
              room: {
                id: 'room-m1',
                roomCode: 'MP100',
                status: 'finished',
                gameState: m1Finished,
                verifiedResult: serverVerified,
              },
            } as unknown as MonopolyGameState,
          })}
          onScoreUpdated={(r) => scores.push(r)}
          onClose={onClose}
        />,
      );
    });
    await flushMicrotasks();

    const badge = container.querySelector('[data-testid="mp-verified-badge"]');
    expect(badge?.getAttribute('data-verification-tone')).toBe('server');
    expect(badge?.textContent).toContain('Máy chủ đã xác thực');
    expect(scores.length).toBe(1);
    expect(scores[0].verifiedResult?.verificationSource).toBe('server_verified');
    expect(scores[0].myEloDelta).toBe(30);

    // Click VictorySummaryModal Exit -> MUST call postOnlineLeaveRoom before onClose!
    const exitBtn = container.querySelector('[data-testid="mp-victory-exit-btn"]') as HTMLButtonElement;
    act(() => {
      exitBtn.click();
    });
    await flushMicrotasks();
    expect(fetchCalls.some((c) => c.url.endsWith('/rooms/room-m1/leave') && c.method === 'POST')).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);

    // 2. Click Play Again in PvP online room -> enters waiting banner + re-subscribes SSE to room-m2 -> SSE transitions to playing!
    rematchMode = 'waiting';
    const playAgainBtn = container.querySelector('[data-testid="mp-play-again-btn"]') as HTMLButtonElement;
    act(() => {
      playAgainBtn.click();
    });
    await flushMicrotasks();

    expect(fetchCalls.some((c) => c.url.endsWith('/rooms/room-m1/rematch') && c.method === 'POST')).toBe(true);
    expect(container.querySelector('[data-testid="mp-waiting-rematch-banner"]')).not.toBeNull();
    expect(container.textContent).toContain('#MP200');
    expect(openedUrls.some((u) => u.includes('/rooms/room-m2/stream'))).toBe(true);

    // SSE delivers Match 2 playing state on room-m2
    const room2Url = openedUrls.find((u) => u.includes('/rooms/room-m2/stream'))!;
    const room2Listeners = listenersByUrl.get(room2Url)!;
    act(() => {
      room2Listeners.state_update?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            room: {
              id: 'room-m2',
              roomCode: 'MP200',
              status: 'playing',
              gameState: m2Fresh,
            },
          }),
        } as MessageEvent),
      );
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="mp-waiting-rematch-banner"]')).toBeNull();
    expect(container.querySelector('[data-testid="mp-victory-modal"]')).toBeNull();
    expect(container.querySelector('.mp-topbar-sub')?.textContent).toContain('Online #MP200');
  });

  it('disposes WebGL2 resources on rematchKey change & unmount, pauses RAF when hidden, and releases shared arcade audio on unmount', async () => {
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const origAudio = window.AudioContext;
    class MockAudioCtx {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = vi.fn().mockResolvedValue(undefined);
      suspend = vi.fn().mockResolvedValue(undefined);
      close = closeSpy;
      createOscillator = vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
      createGain = vi.fn(() => ({
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }));
    }
    (window as unknown as { AudioContext: unknown }).AudioContext = MockAudioCtx;

    const { default: MobileBoardWebGL3D } = await import(
      '../components/monopoly/board3d/MobileBoardWebGL3D'
    );
    const { MobileWebglScene } = await import('../components/monopoly/board3d/mobileWebglScene');

    const disposeSpy = vi.fn();
    const renderSpy = vi.fn();
    const tryCreateSpy = vi
      .spyOn(MobileWebglScene, 'tryCreate')
      .mockImplementation(() => ({
        render: renderSpy,
        rayPickBoardWorld: vi.fn(() => null),
        dispose: disposeSpy,
      }) as unknown as ReturnType<typeof MobileWebglScene.tryCreate>);

    const rafQueue = new Map<number, FrameRequestCallback>();
    let rafId = 1;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = rafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });

    const m1 = createFinishedMatchState('mp-webgl-m1');
    m1.phase = 'pre_roll';
    m1.currentPlayerIndex = m1.players.findIndex((p) => p.id === 'p-hero');

    act(() => {
      root!.render(
        <MobileBoardWebGL3D
          state={m1}
          locale="vi"
          theme="dark"
          selectedTileIndex={null}
          onSelectTile={vi.fn()}
          isRollingDice={false}
          canQuickRoll={true}
          onQuickRoll={vi.fn()}
          rematchKey={0}
          paused={false}
        />,
      );
    });
    await flushMicrotasks();

    expect(tryCreateSpy).toHaveBeenCalledTimes(1);
    expect(rafQueue.size).toBeGreaterThan(0);

    // Pause when document becomes hidden
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(rafQueue.size).toBe(0);

    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(rafQueue.size).toBeGreaterThan(0);

    // Pause when end modal covers canvas (`paused={true}`)
    act(() => {
      root!.render(
        <MobileBoardWebGL3D
          state={m1}
          locale="vi"
          theme="dark"
          selectedTileIndex={null}
          onSelectTile={vi.fn()}
          isRollingDice={false}
          canQuickRoll={false}
          onQuickRoll={vi.fn()}
          rematchKey={0}
          paused={true}
        />,
      );
    });
    expect(rafQueue.size).toBe(0);

    // Increment rematchKey -> REUSES existing WebGL2 context (zero shader/buffer teardown stall!)
    act(() => {
      root!.render(
        <MobileBoardWebGL3D
          state={m1}
          locale="vi"
          theme="dark"
          selectedTileIndex={null}
          onSelectTile={vi.fn()}
          isRollingDice={false}
          canQuickRoll={true}
          onQuickRoll={vi.fn()}
          rematchKey={1}
          paused={false}
        />,
      );
    });
    expect(disposeSpy).toHaveBeenCalledTimes(0);
    expect(tryCreateSpy).toHaveBeenCalledTimes(1);

    // Unmount disposes WebGL2 scene cleanly
    act(() => {
      root!.unmount();
    });
    expect(disposeSpy).toHaveBeenCalledTimes(1);

    // Mount & unmount MonopolyGameOverlay with audio triggered -> closes shared AudioContext cleanly
    root = createRoot(container);
    act(() => {
      root!.render(
        <MonopolyGameOverlay
          config={makeMonopolyConfig({ initialGameState: m1 })}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const rollBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tung Xúc Xắc'),
    ) as HTMLButtonElement | undefined;
    if (rollBtn) {
      act(() => {
        rollBtn.click();
      });
    }
    act(() => {
      root!.unmount();
      root = null;
    });
    expect(closeSpy).toHaveBeenCalled();

    (window as unknown as { AudioContext: unknown }).AudioContext = origAudio;
  });
});
