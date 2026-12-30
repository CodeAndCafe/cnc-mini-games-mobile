import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { subscribeBauCuaRoomStream } from '../components/baucua/baucuaOnlineClient';
import { subscribeBoardRoomStream } from '../components/board/boardOnlineClient';
import { subscribeBomberRoomStream } from '../components/bomber/bomberOnlineClient';
import { subscribeGunnyRoomStream } from '../components/gunny/gunnyAiAndOnline';
import { subscribeKittensRoomStream } from '../components/kittens/kittensOnlineClient';
import { subscribeLudoRoomStream } from '../components/ludo/ludoOnlineClient';
import { subscribeOnlineRoomStream } from '../components/monopoly/monopolyOnlineClient';
import {
  ROOM_KICKED_NOTICE_VI,
  ROOM_KICKED_REASON,
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
  formatRoomClosedNotice,
  isSelfKickedPayload,
  parseRoomKickedEvent,
} from '../components/shared/roomPresenceGuard';
import { subscribeUnoRoomStream } from '../components/uno/unoOnlineClient';
import { subscribeSkygardenRoomStream } from '../components/skygarden/skygardenApi';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SHELL_ROOT = path.resolve(__dirname, '..');

class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  closed = false;
  private listeners = new Map<string, Set<(evt: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
    const cb =
      typeof fn === 'function'
        ? (fn as (evt: MessageEvent) => void)
        : (evt: MessageEvent) => fn.handleEvent(evt);
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(cb);
  }

  removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
    this.listeners.get(type)?.delete(fn as (evt: MessageEvent) => void);
  }

  emit(type: string, data: unknown) {
    const evt = { data: typeof data === 'string' ? data : JSON.stringify(data) } as MessageEvent;
    for (const fn of this.listeners.get(type) ?? []) {
      fn(evt);
    }
  }

  close() {
    this.closed = true;
  }
}

describe('Shared WebView Room Presence & Kick Guard', () => {
  const originalFetch = globalThis.fetch;
  const originalEventSource = globalThis.EventSource;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.EventSource = originalEventSource;
    MockEventSource.instances = [];
    vi.restoreAllMocks();
  });

  it('respects shouldLeave (waiting vs playing), sends keepalive + credentials: include once, and cleans up on detach', () => {
    const fetchSpy = vi.fn(
      async (_url?: RequestInfo | URL, _init?: RequestInit) => ({ ok: true }) as Response,
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    let status: 'playing' | 'waiting' = 'playing';
    const detach = attachRoomPagehideLeave({
      url: 'https://api.example.com/api/minigames/ludo/rooms/r-1/leave',
      headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
      shouldLeave: () => status === 'waiting',
    });

    // While playing, pagehide/beforeunload MUST NOT forfeit the seat or mark sent=true
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('beforeunload'));
    expect(fetchSpy).not.toHaveBeenCalled();

    // Once waiting, pagehide fires exactly one keepalive leave with credentials: 'include'
    status = 'waiting';
    window.dispatchEvent(new Event('beforeunload'));
    window.dispatchEvent(new Event('pagehide'));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.example.com/api/minigames/ludo/rooms/r-1/leave',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        body: '{}',
      }),
    );

    detach();
    fetchSpy.mockClear();

    const detach2 = attachRoomPagehideLeave({
      url: 'https://api.example.com/api/minigames/ludo/rooms/r-2/leave',
    });
    detach2();
    window.dispatchEvent(new Event('pagehide'));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('parses room_kicked SSE events, supports dynamic selfCandidates getter, and formats Vietnamese notice', () => {
    const parsed = parseRoomKickedEvent(
      JSON.stringify({
        roomId: 'r-1',
        kickedActorId: 'user:abc-123',
        reason: 'Chủ phòng đã mời bạn rời phòng',
      }),
    );
    expect(parsed?.kickedActorId).toBe('user:abc-123');
    expect(isSelfKickedPayload(parsed, ['abc-123'])).toBe(true);
    expect(isSelfKickedPayload(parsed, ['user:abc-123'])).toBe(true);
    expect(isSelfKickedPayload(parsed, ['other-999'])).toBe(false);
    expect(formatRoomClosedNotice(ROOM_KICKED_REASON)).toBe(ROOM_KICKED_NOTICE_VI);
    expect(formatRoomClosedNotice('Chủ phòng đã mời bạn rời phòng')).toBe(ROOM_KICKED_NOTICE_VI);

    const es = new MockEventSource('https://api.example.com/stream') as unknown as EventSource;
    const onKicked = vi.fn();
    let dynamicActorId: string | null = null;
    attachRoomKickedSseListener(es, () => [dynamicActorId, 'local-fallback'], onKicked);

    (es as unknown as MockEventSource).emit('room_kicked', {
      roomId: 'r-1',
      kickedActorId: 'guest:server-42',
    });
    expect(onKicked).not.toHaveBeenCalled();

    // After server snapshot updates dynamicActorId, room_kicked matches dynamically
    dynamicActorId = 'guest:server-42';
    (es as unknown as MockEventSource).emit('room_kicked', {
      roomId: 'r-1',
      kickedActorId: 'guest:server-42',
    });
    expect(onKicked).toHaveBeenCalledWith(ROOM_KICKED_REASON);
  });

  it('protects playing rooms from pagehide leave, leaves waiting rooms, and uses dynamic snapshot myActorId for room_kicked across all 7 streams', () => {
    const fetchSpy = vi.fn(
      async (_url?: RequestInfo | URL, _init?: RequestInit) => ({ ok: true }) as Response,
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    globalThis.EventSource = MockEventSource as unknown as typeof EventSource;

    const closedReasons: string[] = [];

    const unsubs = [
      subscribeOnlineRoomStream(
        {
          mode: 'online_pvp',
          roomId: 'm-1',
          apiBaseUrl: 'https://api.example.com',
          playerType: 'guest',
          playerId: 'local-fallback',
          playerName: 'A',
          tokenId: 'nonla',
          maxPlayers: 4,
          botDifficulty: 'medium',
          locale: 'vi',
          theme: 'dark',
          themePreset: 'default',
        } as unknown as Parameters<typeof subscribeOnlineRoomStream>[0],
        { onState: () => {}, onRoomClosed: (r) => closedReasons.push(`monopoly:${r}`) },
      ),
      subscribeGunnyRoomStream(
        {
          mode: 'online_pvp',
          roomId: 'g-1',
          apiBaseUrl: 'https://api.example.com',
          myPlayerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeGunnyRoomStream>[0],
        { onState: () => {}, onRoomClosed: (r) => closedReasons.push(`gunny:${r}`) },
      ),
      subscribeUnoRoomStream(
        {
          roomId: 'u-1',
          apiBaseUrl: 'https://api.example.com',
          playerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeUnoRoomStream>[0],
        () => {},
        undefined,
        (r) => closedReasons.push(`uno:${r}`),
      ),
      subscribeKittensRoomStream(
        {
          roomId: 'k-1',
          apiBaseUrl: 'https://api.example.com',
          playerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeKittensRoomStream>[0],
        () => {},
        undefined,
        (r) => closedReasons.push(`kittens:${r}`),
      ),
      subscribeBomberRoomStream(
        {
          roomId: 'b-1',
          apiBaseUrl: 'https://api.example.com',
          playerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeBomberRoomStream>[0],
        () => {},
        undefined,
        (r) => closedReasons.push(`bomber:${r}`),
      ),
      subscribeLudoRoomStream(
        {
          roomId: 'l-1',
          apiBaseUrl: 'https://api.example.com',
          playerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeLudoRoomStream>[0],
        () => {},
        undefined,
        (r) => closedReasons.push(`ludo:${r}`),
      ),
      subscribeBauCuaRoomStream(
        {
          roomId: 'bc-1',
          apiBaseUrl: 'https://api.example.com',
          playerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeBauCuaRoomStream>[0],
        { onSnapshot: () => {}, onRoomClosed: (r) => closedReasons.push(`baucua:${r}`) },
      ),
      subscribeSkygardenRoomStream(
        {
          roomId: 'sg-1',
          apiBaseUrl: 'https://api.example.com',
          playerId: 'local-fallback',
        } as unknown as Parameters<typeof subscribeSkygardenRoomStream>[0],
        { onSnapshot: () => {}, onRoomClosed: (r) => closedReasons.push(`skygarden:${r}`) },
      ),
      subscribeBoardRoomStream(
        {
          game: 'chess',
          roomId: 'bd-1',
          apiBaseUrl: 'https://api.example.com',
          accessToken: null,
          guestToken: null,
          playerId: 'local-fallback',
          myPlayerId: 'local-fallback',
        },
        { onSnapshot: () => {}, onRoomClosed: (r) => closedReasons.push(`board:${r}`) },
      ),
    ];

    expect(MockEventSource.instances).toHaveLength(9);

    // 1. Default status is 'playing' -> pagehide MUST NOT call /leave (preserves 60s reclaim!)
    window.dispatchEvent(new Event('pagehide'));
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. Deliver waiting-room snapshot with server-issued myActorId on all 9 streams
    for (const es of MockEventSource.instances) {
      es.emit('state_update', {
        room: {
          id: 'room-dyn',
          code: 'DYN001',
          status: 'waiting',
          myActorId: 'guest:server-dyn-42',
          players: [],
        },
        status: 'waiting',
        myActorId: 'guest:server-dyn-42',
      });
    }

    // 3. Now in 'waiting' -> pagehide sends keepalive POST /leave with credentials: 'include' for all 9
    window.dispatchEvent(new Event('pagehide'));
    expect(fetchSpy).toHaveBeenCalledTimes(9);
    for (const call of fetchSpy.mock.calls) {
      expect(call[1]).toEqual(
        expect.objectContaining({
          method: 'POST',
          keepalive: true,
          credentials: 'include',
        }),
      );
    }

    // 4. room_kicked targeting server-issued 'guest:server-dyn-42' closes all 9 streams
    for (const es of MockEventSource.instances) {
      es.emit('room_kicked', {
        roomId: 'room-dyn',
        kickedActorId: 'guest:server-dyn-42',
        reason: 'Chủ phòng đã mời bạn rời phòng',
      });
      expect(es.closed).toBe(true);
    }

    expect(closedReasons).toEqual([
      'monopoly:room_kicked',
      'gunny:room_kicked',
      'uno:room_kicked',
      'kittens:room_kicked',
      'bomber:room_kicked',
      'ludo:room_kicked',
      'baucua:room_kicked',
      'skygarden:room_kicked',
      'board:room_kicked',
    ]);

    for (const u of unsubs) u();
  });

  it('respects strict per-game file line-count caps across android-web-shell', () => {
    const caps: Array<[string, number]> = [
      ['components/kittens/KittensGameOverlay.tsx', 800],
      ['components/kittens/kittensOnlineClient.ts', 800],
      ['components/uno/UnoGameOverlay.tsx', 850],
      ['components/uno/unoOnlineClient.ts', 850],
      ['components/bomber/BomberGameOverlay.tsx', 850],
      ['components/bomber/bomberOnlineClient.ts', 850],
      ['components/ludo/LudoGameOverlay.tsx', 850],
      ['components/ludo/ludoOnlineClient.ts', 850],
      ['components/baucua/BauCuaGameOverlay.tsx', 850],
      ['components/baucua/baucuaOnlineClient.ts', 850],
      ['components/skygarden/SkygardenGameOverlay.tsx', 850],
      ['components/skygarden/skygardenApi.ts', 850],
      ['components/board/BoardGameOverlay.tsx', 850],
      ['components/board/boardOnlineClient.ts', 850],
      ['shell/useMinigameOverlayState.ts', 850],
      ['components/monopoly/MonopolyGameOverlay.tsx', 1000],
      ['components/monopoly/MonopolyOverlayChrome.tsx', 1000],
      ['components/monopoly/monopolyOnlineClient.ts', 1000],
      ['components/gunny/GunnyGameOverlay.tsx', 1000],
      ['components/gunny/gunnyAiAndOnline.ts', 1000],
    ];
    for (const [rel, cap] of caps) {
      const lines = fs.readFileSync(path.join(SHELL_ROOT, rel), 'utf8').split(/\r?\n/).length;
      expect(lines, `${rel} (${lines}L) must be <= ${cap}L`).toBeLessThanOrEqual(cap);
    }
  });
});
