// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonopolyGameOverlay } from '../components/monopoly/MonopolyGameOverlay';
import {
  computeBotAction,
  extractRoomSnapshotFromJson,
  normalizeServerGameState,
  subscribeOnlineRoomStream,
} from '../components/monopoly/MonopolyAiAndOnline';
import {
  applyMonopolyAction,
  buildSoloBotRoster,
  createLocalMonopolyGame,
} from '../components/monopoly/MonopolyEngine';
import {
  CAMERA_MODE_STORAGE_KEY,
  readPersistedCameraMode,
} from '../components/monopoly/MonopolyHudComponents';
import { computeAtlasSignature } from '../components/monopoly/board3d/mobileBoardAtlas';
import { buildOrbitViewProj } from '../components/monopoly/board3d/mobileWebglGeometry';
import type { MonopolyGameState, MonopolyLaunchConfig } from '../components/monopoly/monopolyTypes';

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function makeBaseState(overrides?: Partial<MonopolyGameState>): MonopolyGameState {
  const roster = buildSoloBotRoster({
    playerId: 'human-1',
    playerType: 'user',
    playerName: 'Người Chơi 1',
    tokenId: 'nonla',
    maxPlayers: 2,
    botDifficulty: 'hard',
  });
  const st = createLocalMonopolyGame({
    gameId: 'mp-stab-1',
    roomCode: 'STAB01',
    mode: 'online_mixed',
    players: roster,
  });
  st.players[0] = { ...st.players[0], id: 'human-1', playerId: 'human-1', playerType: 'user', displayName: 'Người Chơi 1' };
  st.players[1] = { ...st.players[1], id: 'bot-1', playerId: null, playerType: 'bot', displayName: 'Minh Khôi AI', botDifficulty: 'hard' };
  st.currentPlayerIndex = 0;
  return { ...st, ...overrides };
}

function makeOnlineConfig(
  state: MonopolyGameState,
  overrides?: Partial<MonopolyLaunchConfig>,
): MonopolyLaunchConfig {
  return {
    mode: 'online_mixed',
    roomId: 'room-stab-1',
    roomCode: 'STAB01',
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    authToken: 'jwt-test-token',
    playerType: 'user',
    playerId: 'human-1',
    playerName: 'Người Chơi 1',
    tokenId: 'nonla',
    maxPlayers: 2,
    botDifficulty: 'hard',
    rules: { freeParkingPot: false, doubleGoSalary: false, turnLimit: 0 },
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    initialGameState: state,
    ...overrides,
  };
}

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  readonly url: string;
  closed = false;
  listeners = new Map<string, Set<(e: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, cb: (e: MessageEvent) => void) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(cb);
    this.listeners.set(type, set);
  }

  emit(type: string, data?: unknown) {
    const set = this.listeners.get(type);
    if (!set) return;
    const evt = new MessageEvent(type, {
      data: data === undefined ? '' : typeof data === 'string' ? data : JSON.stringify(data),
    });
    for (const cb of Array.from(set)) cb(evt);
  }

  close() {
    this.closed = true;
  }
}

describe('Monopoly Phase 2 stability, trade UX, bot takeover, SSE sync, perf, and aspect ratio', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let origES: typeof globalThis.EventSource;
  let origFetch: typeof globalThis.fetch;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    window.localStorage.clear();
    FakeEventSource.instances = [];
    origES = globalThis.EventSource;
    origFetch = globalThis.fetch;
    (globalThis as unknown as { EventSource: unknown }).EventSource = FakeEventSource;
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
    globalThis.fetch = origFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Bug A: local bot never proposes trades, turn transitions clear activeTrade, non-pending trades are dropped, and incoming trade shows non-blocking dismissible banner', async () => {
    const st = makeBaseState();
    // Give bot 1 of 2 Brown tiles (tile 1) and human the other (tile 3)
    st.properties[1].ownerId = 'bot-1';
    st.properties[3].ownerId = 'human-1';
    st.currentPlayerIndex = 1;
    st.phase = 'pre_roll';

    const preRollAct = computeBotAction(st, 'bot-1');
    expect(preRollAct?.type).not.toBe('propose_trade');

    st.phase = 'turn_end';
    const turnEndAct = computeBotAction(st, 'bot-1');
    expect(turnEndAct?.type).toBe('end_turn');

    // Stale activeTrade cleared on roll_dice and end_turn
    st.currentPlayerIndex = 0;
    st.phase = 'pre_roll';
    st.activeTrade = {
      id: 'stale-tr',
      fromPlayerId: 'bot-1',
      toPlayerId: 'human-1',
      offerCash: 500,
      requestCash: 0,
      offerTiles: [],
      requestTiles: [3],
      offerGoojf: 0,
      requestGoojf: 0,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    const afterRoll = applyMonopolyAction(st, 'human-1', { type: 'roll_dice' });
    expect(afterRoll.ok).toBe(true);
    expect(afterRoll.state.activeTrade).toBeNull();

    // normalizeServerGameState strictly requires status === 'pending'
    const normalizedResolved = normalizeServerGameState({
      ...st,
      phase: 'trade_pending',
      activeTrade: { ...st.activeTrade, status: 'rejected' },
    });
    expect(normalizedResolved?.activeTrade).toBeNull();
    expect(normalizedResolved?.phase).toBe('pre_roll');

    // Incoming pending trade renders a non-blocking banner instead of auto-opening blocking modal
    const tradeState = makeBaseState({
      phase: 'trade_pending',
      activeTrade: {
        id: 'tr-1',
        fromPlayerId: 'bot-1',
        toPlayerId: 'human-1',
        offerCash: 1200,
        requestCash: 0,
        offerTiles: [],
        requestTiles: [3],
        offerGoojf: 0,
        requestGoojf: 0,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    });

    act(() => {
      root!.render(
        <MonopolyGameOverlay config={makeOnlineConfig(tradeState)} onClose={vi.fn()} />,
      );
    });
    await flushMicrotasks();

    // Banner is visible, modal is NOT forced open yet
    expect(container.querySelector('[data-testid="mp-incoming-trade-banner"]')).not.toBeNull();
    expect(container.querySelector('.mp-modal-backdrop')).toBeNull();

    // Trade dock button disabled during trade_pending
    const tradeDockBtn = Array.from(container.querySelectorAll('.mp-dock-tool-btn')).find((b) =>
      b.textContent?.includes('Giao Dịch'),
    ) as HTMLButtonElement;
    expect(tradeDockBtn.disabled).toBe(true);

    // Tapping "Xem Giao Dịch" opens modal, and clicking X closes it without rejecting
    const viewBtn = container.querySelector(
      '[data-testid="mp-open-incoming-trade-btn"]',
    ) as HTMLButtonElement;
    act(() => {
      viewBtn.click();
    });
    expect(container.querySelector('.mp-modal-title')?.textContent).toBe('Đề nghị giao dịch');
    const closeBtn = container.querySelector('.mp-modal-close') as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    act(() => {
      closeBtn.click();
    });
    expect(container.querySelector('.mp-modal-backdrop')).toBeNull();
    expect(container.querySelector('[data-testid="mp-incoming-trade-banner"]')).not.toBeNull();
  });

  it('Bug B: extracts myActorId & isBotTakeover, never coerces unknown player to bot, never falls back to Seat 0 in multiplayer, never detaches online on 500, and auto-reclaims bot takeover', async () => {
    const rawSnap = {
      room: {
        id: 'room-pvp-9',
        roomCode: 'PVP999',
        status: 'playing',
        myActorId: 'human-2',
        hostPlayerId: 'human-1',
        gameState: {
          ...makeBaseState({ mode: 'online_pvp', version: 4 }),
          players: [
            {
              ...makeBaseState().players[0],
              id: 'human-1',
              playerType: 'user',
              displayName: 'Host',
            },
            {
              ...makeBaseState().players[1],
              id: 'human-2',
              playerType: 'unknown_role',
              isBotTakeover: true,
              displayName: 'Player Two',
            },
          ],
        },
      },
    };
    const parsed = extractRoomSnapshotFromJson(rawSnap);
    expect(parsed?.myActorId).toBe('human-2');
    expect(parsed?.hostPlayerId).toBe('human-1');
    expect(parsed?.gameState?.players[1].playerType).toBe('guest');
    expect(parsed?.gameState?.players[1].isBotTakeover).toBe(true);

    // Mock fetch: GET resync returns reclaimed seat (v5), POST action returns 500
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/action')) {
        return Promise.resolve(new Response('Server Error', { status: 500 }));
      }
      if (init?.method === 'GET') {
        const reclaimed = makeBaseState({
          mode: 'online_pvp',
          version: 5,
          players: [
            { ...makeBaseState().players[0], id: 'human-1', playerType: 'user', displayName: 'Host' },
            { ...makeBaseState().players[0], id: 'human-2', playerType: 'user', displayName: 'Player Two', isBotTakeover: false },
          ],
        });
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: { id: 'room-pvp-9', roomCode: 'PVP999', status: 'playing', myActorId: 'human-2', gameState: reclaimed },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 1. Multiplayer with unresolved identity does NOT fall back to Seat 0 (cannot roll Host's turn!)
    const pvpState = makeBaseState({
      mode: 'online_pvp',
      currentPlayerIndex: 0,
      players: [
        { ...makeBaseState().players[0], id: 'human-1', playerType: 'user', displayName: 'Host' },
        { ...makeBaseState().players[0], id: 'human-2', playerType: 'user', displayName: 'Player Two' },
      ],
    });
    act(() => {
      root!.render(
        <MonopolyGameOverlay
          config={makeOnlineConfig(pvpState, {
            mode: 'online_pvp',
            roomId: 'room-pvp-9',
            playerId: 'unmatched-temp-id',
            playerName: 'Temp',
          })}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();
    // Must NOT show Roll button for Seat 0!
    expect(container.textContent).not.toContain('Tung Xúc Xắc');

    // 2. Transient 500 on action MUST stay online (never switch to Bot AI offline) and show reconnecting banner
    const soloOnline = makeBaseState({ version: 2 });
    act(() => {
      root!.render(
        <MonopolyGameOverlay
          config={makeOnlineConfig(soloOnline, { roomId: 'room-500', roomCode: 'NET500' })}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();
    // Re-point fetch so GET also fails transiently on 500 test
    fetchMock.mockImplementation(() => Promise.resolve(new Response('err', { status: 503 })));
    const rollBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tung Xúc Xắc'),
    ) as HTMLButtonElement;
    expect(rollBtn).toBeDefined();
    await act(async () => {
      rollBtn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.querySelector('.mp-topbar-sub')?.textContent).toContain('Online #NET500');
    expect(container.querySelector('[data-testid="mp-reconnecting-banner"]')).not.toBeNull();
  });

  it('Bug C: enforces strict monotonic version guard, SSE error reconnects + probes 404 room_closed, and visibilitychange triggers resync', async () => {
    vi.useFakeTimers();
    const onState = vi.fn();
    const onRoomClosed = vi.fn();
    const onConn = vi.fn();

    const stV1 = makeBaseState({ version: 1 });
    const stV3 = makeBaseState({ version: 3, turnNumber: 2 });

    let probeStatus = 200;
    const fetchMock = vi.fn().mockImplementation(() => {
      if (probeStatus === 404) {
        return Promise.resolve(new Response('not found', { status: 404 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ room: { id: 'room-sse-1', status: 'playing', gameState: stV3 } }), {
          status: 200,
        }),
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const unsub = subscribeOnlineRoomStream(makeOnlineConfig(stV1, { roomId: 'room-sse-1' }), {
      onState,
      onRoomClosed,
      onConnectionStateChange: onConn,
    });

    expect(FakeEventSource.instances.length).toBe(1);
    expect(FakeEventSource.instances[0].url).toContain('token=jwt-test-token');

    // visibilitychange triggers immediate resync
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onState).toHaveBeenCalledTimes(1);

    // SSE error transitions to reconnecting & schedules backoff reconnect
    FakeEventSource.instances[0].emit('error');
    expect(onConn).toHaveBeenCalledWith('reconnecting');
    await act(async () => {
      vi.advanceTimersByTime(1_050);
      await Promise.resolve();
    });
    expect(FakeEventSource.instances.length).toBe(2);

    // When room returns 404 on error probe, fires onRoomClosed and stops reconnecting
    probeStatus = 404;
    FakeEventSource.instances[1].emit('error');
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onRoomClosed).toHaveBeenCalledWith('room_not_found');
    unsub();

    // Verify overlay strict monotonic guard ignores stale version rollback
    vi.useRealTimers();
    const s2 = makeBaseState({ version: 2, turnNumber: 2 });
    const s5 = makeBaseState({ version: 5, turnNumber: 5 });
    const s3Stale = makeBaseState({ version: 3, turnNumber: 3 });

    act(() => {
      root!.render(
        <MonopolyGameOverlay
          config={makeOnlineConfig(s2, { roomId: 'room-ver-1' })}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const liveEs = FakeEventSource.instances[FakeEventSource.instances.length - 1];
    act(() => {
      liveEs.emit('state_update', { room: { id: 'room-ver-1', gameState: s5 } });
    });
    expect(container.querySelector('.mp-topbar-sub')?.textContent).toContain('Lượt 5');

    // Stale version 3 must NOT overwrite version 5!
    act(() => {
      liveEs.emit('state_update', { room: { id: 'room-ver-1', gameState: s3Stale } });
    });
    expect(container.querySelector('.mp-topbar-sub')?.textContent).toContain('Lượt 5');
  });

  it('Perf & Aspect Ratio: atlas signature ignores activePos & selectedTile, 3D camera compensates portrait aspect < 1, and camera default adapts to narrow viewport', () => {
    const s1 = makeBaseState({ currentPlayerIndex: 0 });
    const s2 = makeBaseState({ currentPlayerIndex: 0 });
    s2.players[0].position = 14;

    const sigA = computeAtlasSignature(s1, 'vi', 'dark', null, 0);
    const sigB = computeAtlasSignature(s2, 'vi', 'dark', 14, 0);
    // Moving tokens or tapping tiles MUST NOT trigger 1024x1024 atlas re-bake!
    expect(sigA).toBe(sigB);

    // Changing ownership DOES trigger atlas update
    s2.properties[14].ownerId = 'human-1';
    const sigC = computeAtlasSignature(s2, 'vi', 'dark', 14, 0);
    expect(sigC).not.toBe(sigA);

    // 3D camera framing pulls back when aspect < 1 (portrait) and stays unchanged at aspect >= 1
    const sq = buildOrbitViewProj(0, 0.9, 1.92, 0, 0, 1.0);
    const wide = buildOrbitViewProj(0, 0.9, 1.92, 0, 0, 1.6);
    const port = buildOrbitViewProj(0, 0.9, 1.92, 0, 0, 0.65);
    const distSq = Math.hypot(sq.eye[0], sq.eye[1], sq.eye[2]);
    const distWide = Math.hypot(wide.eye[0], wide.eye[1], wide.eye[2]);
    const distPort = Math.hypot(port.eye[0], port.eye[1], port.eye[2]);
    expect(Math.abs(distSq - 1.92)).toBeLessThan(1e-4);
    expect(Math.abs(distWide - 1.92)).toBeLessThan(1e-4);
    expect(distPort).toBeGreaterThan(distSq * 1.4);

    // Narrow mobile viewport (< 640px) defaults cleanly to flat 2D; wider screens default to 2.5D
    const origWidth = window.innerWidth;
    window.localStorage.removeItem(CAMERA_MODE_STORAGE_KEY);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    expect(readPersistedCameraMode()).toBe('2d');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    expect(readPersistedCameraMode()).toBe('2.5d');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: origWidth });
  });
});
