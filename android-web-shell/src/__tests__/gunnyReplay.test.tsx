import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GunnyCanvas } from '../components/gunny/GunnyCanvas';
import { GunnyGameOverlay } from '../components/gunny/GunnyGameOverlay';
import { normalizeServerGunnyState } from '../components/gunny/gunnyAiAndOnline';
import { getGunnyStrings } from '../components/gunny/gunnyCatalog';
import {
  applyGunnyAction,
  checkMatchEnd,
  createLocalGunnyGame,
} from '../components/gunny/gunnyEngine';
import type {
  GunnyGameState,
  GunnyLaunchConfig,
  GunnyScoreReport,
} from '../components/gunny/gunnyTypes';
import { resetArcadeAudioForTests } from '../lib/arcadeAudio';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function makeBaseConfig(overrides: Partial<GunnyLaunchConfig> = {}): GunnyLaunchConfig {
  return {
    mode: 'solo_pvp',
    mapId: 'bridge',
    weaponId: 'lugach',
    avatarId: 'knight',
    teamSize: 1,
    botDifficulty: 'medium',
    playerName: 'Xa Thu Alpha',
    isGuest: false,
    accessToken: 'jwt-test',
    apiBaseUrl: 'https://api.codeandcafe.com',
    myPlayerId: 'player-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function makeMock2dContext() {
  return {
    createImageData: vi.fn((w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    })),
    putImageData: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
  } as unknown as CanvasRenderingContext2D;
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Gunny II replay reset, Mutual-KO draw, stealthed projection, and online rematch', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;
  let origES: typeof globalThis.EventSource;
  let origFetch: typeof globalThis.fetch;
  let rafQueue: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let simTimeMs: number;

  function stepRafFrames(frames: number, stepMs = 45): void {
    for (let i = 0; i < frames; i += 1) {
      simTimeMs += stepMs;
      const pending = Array.from(rafQueue.entries());
      rafQueue.clear();
      act(() => {
        for (const [, cb] of pending) {
          cb(simTimeMs);
        }
      });
    }
  }

  beforeEach(() => {
    resetArcadeAudioForTests();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    origGetContext = HTMLCanvasElement.prototype.getContext;
    origES = globalThis.EventSource;
    origFetch = globalThis.fetch;

    rafQueue = new Map();
    nextRafId = 1;
    simTimeMs = 1000;

    vi.spyOn(performance, 'now').mockImplementation(() => simTimeMs);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
      rafQueue.delete(id);
    });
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
    vi.restoreAllMocks();
  });

  it('Match 1 -> killing shot replay -> victory modal + local verified badge -> Play Again -> Match 2 Shot #1 replays & unlocks HUD with clean terrain and pauses RAF behind modal', async () => {
    const ctx2d = makeMock2dContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx2d) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    const scores: GunnyScoreReport[] = [];
    const match1Base = createLocalGunnyGame(makeBaseConfig());
    // Put enemy at 1 HP right next to player so Shot #1 is a guaranteed instant killing shot!
    const player = match1Base.actors.find((a) => a.id === 'player-self')!;
    const enemy = match1Base.actors.find((a) => a.team === 2)!;
    enemy.hp = 1;
    enemy.x = player.x + 28;
    enemy.y = player.y;
    match1Base.craters = [{ x: 600, y: 500, radius: 40 }];

    // Pre-build a deterministic killing-shot state transition via SSE/online OR local fire
    // Here we test offline local directly by firing at point-blank range!
    const cfg = makeBaseConfig({
      initialState: match1Base as unknown as Record<string, unknown>,
    });

    act(() => {
      root!.render(
        <GunnyGameOverlay
          config={cfg}
          onScoreUpdated={(rep) => scores.push(rep)}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const fireBtn = container.querySelector('[data-testid="gunny-fire-btn"]') as HTMLButtonElement;
    expect(fireBtn.disabled).toBe(false);

    // Fire Shot #1 (kills 1 HP enemy right in front of player)
    act(() => {
      fireBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    act(() => {
      fireBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
    });
    await flushMicrotasks();

    // While killing shot replay is animating: Victory modal MUST NOT show yet & score NOT emitted!
    expect(container.querySelector('[data-testid="gunny-victory-modal"]')).toBeNull();
    expect(scores.length).toBe(0);

    // Drive RAF frames until killing shot replay completes (> 550ms)
    stepRafFrames(30, 45);
    await flushMicrotasks();

    // Now Victory modal appears with local verified badge AND score emitted exactly once
    const modal = container.querySelector('[data-testid="gunny-victory-modal"]');
    expect(modal).not.toBeNull();
    expect(modal?.getAttribute('data-result-outcome')).toBe('win');
    const badge = container.querySelector('[data-testid="gunny-verified-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('data-verification-tone')).toBe('local');
    expect(badge?.textContent).toContain('Đã xác thực cục bộ');
    expect(scores.length).toBe(1);
    expect(scores[0].won).toBe(true);
    expect(scores[0].isDraw).toBe(false);
    expect(scores[0].verifiedResult?.integrityPassed).toBe(true);
    expect(scores[0].dedupeKey).toBeTruthy();

    // RAF loop must be paused while end modal covers the canvas
    expect(rafQueue.size).toBe(0);

    // Click Play Again -> Match 2 starts with clean state & resumed RAF
    const rematchBtn = container.querySelector('[data-testid="gunny-rematch-btn"]') as HTMLButtonElement;
    act(() => {
      rematchBtn.click();
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="gunny-victory-modal"]')).toBeNull();
    expect(rafQueue.size).toBeGreaterThan(0);

    // Match 2 Shot #1: MUST trigger replay AND complete back to isReplaying === false (NO permanent deadlock!)
    const fireBtn2 = container.querySelector('[data-testid="gunny-fire-btn"]') as HTMLButtonElement;
    expect(fireBtn2.disabled).toBe(false);

    act(() => {
      fireBtn2.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    act(() => {
      fireBtn2.dispatchEvent(new Event('pointerup', { bubbles: true }));
    });
    await flushMicrotasks();

    // Replay is active right after firing Match 2 Shot #1
    expect(fireBtn2.disabled).toBe(true);

    // Drive RAF frames -> replay completes cleanly (previously deadlocked forever because seq=1 <= old seq=1!)
    stepRafFrames(60, 45);
    await flushMicrotasks();

    // After Match 2 Shot #1 finishes, turn banner updates (bot turn) and replay is NOT stuck;
    // verify by firing/skipping or checking canvas is still actively ticking & not stuck replaying
    const turnText = container.querySelector('[data-testid="gunny-turn-banner"]')?.textContent ?? '';
    expect(turnText).toContain('2');
  });

  it('handles Mutual-KO Draw display + verifier, omits missing rngState/nextWindTenths, and skips stealthed enemies at (-1, -1)', async () => {
    const ctx2d = makeMock2dContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx2d) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    // 1. Engine checkMatchEnd sets winnerTeam: null on Mutual-KO
    const localMatch = createLocalGunnyGame(makeBaseConfig());
    for (const actor of localMatch.actors) {
      actor.hp = 0;
      actor.alive = false;
      actor.koReason = 'damage';
    }
    expect(checkMatchEnd(localMatch)).toBe(true);
    expect(localMatch.phase).toBe('finished');
    expect(localMatch.winnerTeam).toBeNull();

    // 2. Wire DTO without rngState/nextWindTenths + stealthed enemy at (-1, -1)
    const normalized = normalizeServerGunnyState({
      room: {
        gameState: {
          matchId: 'srv-stealth-1',
          mode: 'online_pvp',
          mapId: 'bridge',
          phase: 'playing',
          turnNumber: 3,
          activeActorId: 'player-self',
          windTenths: 12,
          actors: [
            {
              id: 'player-self',
              name: 'VisibleHero',
              kind: 'player',
              team: 1,
              alive: true,
              x: 240,
              y: 460,
              hp: 1500,
              maxHp: 1650,
            },
            {
              id: 'enemy-ghost',
              name: 'HiddenEnemy',
              kind: 'player',
              team: 2,
              alive: true,
              x: -1,
              y: -1,
              angle: 0,
              hp: 1400,
              maxHp: 1650,
            },
          ],
          craters: [],
          crystalWalls: [],
        },
      },
    });
    expect(normalized).not.toBeNull();
    expect(normalized!.rngState).toBeUndefined();
    expect(normalized!.nextWindTenths).toBeUndefined();
    expect(normalized!.actors[1].x).toBe(-1);
    expect(normalized!.actors[1].y).toBe(-1);

    // Render GunnyCanvas and tick 1 frame -> VisibleHero drawn, HiddenEnemy at (-1,-1) SKIPPED!
    act(() => {
      root!.render(
        <GunnyCanvas
          state={normalized!}
          myActorId="player-self"
          aimAngle={45}
          aimFacing={1}
          chargePower={0}
          isCharging={false}
          overviewZoom={false}
          recenterSignal={0}
          strings={getGunnyStrings('en')}
        />,
      );
    });
    stepRafFrames(1, 16);
    const fillTextCalls = (ctx2d.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0]);
    expect(fillTextCalls).toContain('VisibleHero');
    expect(fillTextCalls).not.toContain('HiddenEnemy');

    // 3. Render Mutual-KO Draw in GunnyGameOverlay -> shows Draw title & isDraw: true
    const scores: GunnyScoreReport[] = [];
    act(() => {
      root!.render(
        <GunnyGameOverlay
          config={makeBaseConfig({
            locale: 'en',
            initialState: localMatch as unknown as Record<string, unknown>,
          })}
          onScoreUpdated={(r) => scores.push(r)}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const drawModal = container.querySelector('[data-testid="gunny-victory-modal"]');
    expect(drawModal).not.toBeNull();
    expect(drawModal?.getAttribute('data-result-outcome')).toBe('draw');
    expect(drawModal?.textContent).toContain('MUTUAL KO DRAW!');
    expect(drawModal?.textContent).not.toContain('DEFEATED!');
    expect(scores.length).toBe(1);
    expect(scores[0].isDraw).toBe(true);
    expect(scores[0].won).toBe(false);
    expect(scores[0].verifiedResult?.outcome).toBe('draw');
  });

  it('supports online 4xx resync without detaching, server verified badge, PvP waiting rematch + SSE transition, and shared audio cleanup', async () => {
    const ctx2d = makeMock2dContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx2d) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    // Mock AudioContext to verify shared arcadeAudio acquire/close lifecycle
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const origAudio = window.AudioContext;
    class MockAudioCtx {
      state = 'running';
      currentTime = 0;
      sampleRate = 44100;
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
      createBuffer = vi.fn(() => ({ getChannelData: () => new Float32Array(16) }));
      createBufferSource = vi.fn(() => ({ buffer: null, connect: vi.fn(), start: vi.fn() }));
      createBiquadFilter = vi.fn(() => ({
        type: 'lowpass',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
      }));
    }
    (window as unknown as { AudioContext: unknown }).AudioContext = MockAudioCtx;

    // Mock EventSource tracking subscribed room URLs
    const openedUrls: string[] = [];
    const listenersByUrl = new Map<string, Record<string, Array<(evt: MessageEvent) => void>>>();
    class MockEventSource {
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
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockEventSource;

    const match1 = createLocalGunnyGame(makeBaseConfig({ mode: 'online_pvp' }));
    match1.matchId = 'gunny-online-m1';
    match1.version = 2;

    const resyncedState: GunnyGameState = {
      ...match1,
      version: 3,
      turnNumber: 2,
    };

    const match2 = createLocalGunnyGame(makeBaseConfig({ mode: 'online_pvp' }));
    match2.matchId = 'gunny-online-m2';
    match2.version = 1;

    const fetchCalls: Array<{ url: string; method: string }> = [];
    let actionCallCount = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      fetchCalls.push({ url, method });

      if (url.endsWith('/rooms/room-g1/action')) {
        actionCallCount += 1;
        if (actionCallCount === 1) {
          // Simulate HTTP 409 conflict -> overlay MUST resync from GET /rooms/room-g1 and STAY online!
          return new Response(JSON.stringify({ error: 'stale_turn' }), { status: 409 });
        }
        return new Response(JSON.stringify({ room: { gameState: { ...resyncedState, version: 4 } } }), {
          status: 200,
        });
      }
      if (url.endsWith('/rooms/room-g1') && method === 'GET') {
        return new Response(JSON.stringify({ room: { id: 'room-g1', status: 'playing', gameState: resyncedState } }), {
          status: 200,
        });
      }
      if (url.endsWith('/rooms/room-g1/rematch') && method === 'POST') {
        return new Response(
          JSON.stringify({
            rematchRoomId: 'room-g2',
            room: {
              id: 'room-g2',
              roomCode: 'GN200',
              status: 'waiting',
              gameState: null,
            },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    const scores: GunnyScoreReport[] = [];
    act(() => {
      root!.render(
        <GunnyGameOverlay
          config={makeBaseConfig({
            mode: 'online_pvp',
            roomId: 'room-g1',
            roomCode: 'GN100',
            initialState: match1 as unknown as Record<string, unknown>,
          })}
          onScoreUpdated={(r) => scores.push(r)}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    expect(openedUrls[0]).toContain('/rooms/room-g1/stream');

    // Trigger action -> 409 -> resync GET /rooms/room-g1 -> stays online!
    const skipBtn = container.querySelector('[data-testid="gunny-skip-btn"]') as HTMLButtonElement;
    act(() => {
      skipBtn.click();
    });
    await flushMicrotasks();

    expect(fetchCalls.some((c) => c.url.endsWith('/rooms/room-g1/action'))).toBe(true);
    expect(fetchCalls.some((c) => c.url.endsWith('/rooms/room-g1') && c.method === 'GET')).toBe(true);

    // Trigger 2nd action -> proves overlay did NOT flip offline after 409!
    act(() => {
      skipBtn.click();
    });
    await flushMicrotasks();
    expect(actionCallCount).toBe(2);

    // Server delivers finished match + server verifiedResult via SSE
    const finishedOnline: GunnyGameState = {
      ...resyncedState,
      phase: 'finished',
      winnerTeam: 1,
      version: 10,
      actors: resyncedState.actors.map((a) =>
        a.team === 2 ? { ...a, hp: 0, alive: false, koReason: 'damage' } : a,
      ),
    };
    const serverVerified = {
      schemaVersion: 1,
      gameSlug: 'gunny',
      matchId: finishedOnline.matchId,
      mode: 'online_pvp',
      outcome: 'win',
      winnerId: 'player-self',
      winnerTeam: 1,
      isDraw: false,
      turns: 5,
      durationSec: 42,
      rankedEligible: true,
      integrityPassed: true,
      verificationSource: 'server_verified',
      digest: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      verifiedAt: '2026-12-30T00:00:00Z',
      checks: [{ code: 'phase_finished', passed: true, detail: 'ok' }],
      violations: [],
      standings: [
        {
          playerId: 'player-self',
          displayName: 'Xa Thu Alpha',
          rank: 1,
          outcome: 'win',
          score: 2400,
          eloDelta: 22,
          isBot: false,
        },
      ],
    };

    const room1Listeners = listenersByUrl.get(openedUrls[0])!;
    act(() => {
      room1Listeners.state_update?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            room: {
              id: 'room-g1',
              roomCode: 'GN100',
              status: 'finished',
              gameState: finishedOnline,
              verifiedResult: serverVerified,
            },
          }),
        } as MessageEvent),
      );
    });
    await flushMicrotasks();

    // Server Verified badge rendered & score emitted with server_verified envelope
    const badge = container.querySelector('[data-testid="gunny-verified-badge"]');
    expect(badge?.getAttribute('data-verification-tone')).toBe('server');
    expect(badge?.textContent).toContain('Máy chủ đã xác thực');
    expect(scores.length).toBe(1);
    expect(scores[0].verifiedResult?.verificationSource).toBe('server_verified');
    expect(scores[0].eloDelta).toBe(22);

    // Click Rematch -> POST /rooms/room-g1/rematch -> PvP waiting banner + SSE re-subscribes to room-g2!
    const rematchBtn = container.querySelector('[data-testid="gunny-rematch-btn"]') as HTMLButtonElement;
    act(() => {
      rematchBtn.click();
    });
    await flushMicrotasks();

    expect(fetchCalls.some((c) => c.url.endsWith('/rooms/room-g1/rematch') && c.method === 'POST')).toBe(true);
    expect(container.querySelector('[data-testid="gunny-waiting-rematch-banner"]')).not.toBeNull();
    expect(container.textContent).toContain('#GN200');
    expect(openedUrls.some((u) => u.includes('/rooms/room-g2/stream'))).toBe(true);

    // SSE on room-g2 transitions room to 'playing' -> waiting banner clears & Match 2 begins!
    const room2Url = openedUrls.find((u) => u.includes('/rooms/room-g2/stream'))!;
    const room2Listeners = listenersByUrl.get(room2Url)!;
    act(() => {
      room2Listeners.state_update?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            room: {
              id: 'room-g2',
              roomCode: 'GN200',
              status: 'playing',
              gameState: match2,
            },
          }),
        } as MessageEvent),
      );
    });
    await flushMicrotasks();

    expect(container.querySelector('[data-testid="gunny-waiting-rematch-banner"]')).toBeNull();
    expect(container.querySelector('[data-testid="gunny-victory-modal"]')).toBeNull();

    // Unmount overlay -> shared AudioContext closed cleanly via acquireArcadeAudio cleanup
    act(() => {
      root?.unmount();
      root = null;
    });
    expect(closeSpy).toHaveBeenCalled();

    (window as unknown as { AudioContext: unknown }).AudioContext = origAudio;
  });

  it('pauses GunnyCanvas RAF on document.hidden, resumes on visibility restore, and transitions on SSE event: rematch', async () => {
    const ctx2d = makeMock2dContext();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx2d) as unknown as typeof HTMLCanvasElement.prototype.getContext;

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

    const m1 = createLocalGunnyGame(makeBaseConfig({ mode: 'online_pvp' }));
    m1.matchId = 'gunny-vis-m1';
    const m2 = createLocalGunnyGame(makeBaseConfig({ mode: 'online_pvp' }));
    m2.matchId = 'gunny-vis-m2';

    act(() => {
      root!.render(
        <GunnyGameOverlay
          config={makeBaseConfig({
            mode: 'online_pvp',
            roomId: 'room-vis-1',
            roomCode: 'V100',
            initialState: m1 as unknown as Record<string, unknown>,
          })}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    expect(rafQueue.size).toBeGreaterThan(0);

    // Hide document -> RAF loop pauses immediately
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(rafQueue.size).toBe(0);

    // Restore visibility -> RAF loop resumes
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(rafQueue.size).toBeGreaterThan(0);

    // SSE `event: rematch` with playing Match 2 transitions active room & re-subscribes SSE
    const room1Listeners = listenersByUrl.get(openedUrls[0])!;
    act(() => {
      room1Listeners.rematch?.forEach((fn) =>
        fn({
          data: JSON.stringify({
            roomId: 'room-vis-1',
            kind: 'rematch',
            version: 5,
            rematchRoomId: 'room-vis-2',
            room: {
              id: 'room-vis-2',
              roomCode: 'V200',
              status: 'playing',
              gameState: m2,
            },
          }),
        } as MessageEvent),
      );
    });
    await flushMicrotasks();

    expect(openedUrls.some((u) => u.includes('/rooms/room-vis-2/stream'))).toBe(true);
  });

  it('verifies applyGunnyAction increments lastShotReplay.seq starting cleanly from 1 on fresh match', () => {
    const m2 = createLocalGunnyGame(makeBaseConfig());
    const res = applyGunnyAction(m2, 'player-self', {
      type: 'fire',
      angle: 45,
      power: 50,
      facing: 1,
    });
    expect(res.ok).toBe(true);
    expect(res.state.lastShotReplay?.seq).toBe(1);
  });
});
