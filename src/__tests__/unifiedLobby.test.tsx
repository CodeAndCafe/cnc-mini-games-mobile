import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ARCADE_LOBBY_GAMES,
  LobbyApiError,
  buildMobileInviteUrl,
  fetchArcadeLobbySummary,
  getLobbyErrorKind,
  kickGameRoomPlayer,
  quickJoinGameRoom,
  setApiBaseUrl,
  setAuthToken,
  toggleGameRoomReady,
  updateGunnyRoomConfig,
  updateMonopolyRoomConfig,
} from '../api/client';
import {
  MONOPOLY_RULE_PRESETS,
  type MonopolyRoomSummary,
} from '../api/minigames';
import { BOMBER_MAP_OPTIONS } from '../api/bomberMinigame';
import viLocale from '../locales/vi.json';
import { ArcadeGameCatalog } from '../screens/minigame/ArcadeGameCatalog';
import { BomberLobbySheet } from '../screens/minigame/BomberLobbySheet';
import { RoomLobbySheet } from '../screens/minigame/RoomLobbySheet';
import { QuickRejoinStrip } from '../screens/minigame/UnifiedLobbyControls';
import type { TranslateFn } from '../utils/time';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

const t: TranslateFn = (key, params) => {
  const parts = key.split('.');
  let cur: unknown = viLocale;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      cur = key;
      break;
    }
  }
  let text = typeof cur === 'string' ? cur : key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
    }
  }
  return text;
};

function mockJsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function makeMonopolyRoom(overrides: Partial<MonopolyRoomSummary> = {}): MonopolyRoomSummary {
  return {
    id: 'room-mono-1',
    code: 'MNP123',
    name: 'Ban Anh Em',
    isPrivate: false,
    hasPassword: false,
    hostPlayerId: 'user:host-1',
    status: 'waiting',
    mode: 'online_pvp',
    ruleMode: 'official',
    rules: { ...MONOPOLY_RULE_PRESETS.official },
    maxPlayers: 4,
    botDifficulty: 'medium',
    players: [
      {
        id: 'seat-host',
        actorId: 'user:host-1',
        playerType: 'user',
        playerId: 'host-1',
        displayName: 'Chu Phong',
        tokenId: 'nonla',
        isHost: true,
        ready: true,
        connected: true,
      },
      {
        id: 'seat-guest',
        actorId: 'guest:guest-2',
        playerType: 'guest',
        playerId: 'guest-2',
        displayName: 'Khach Choi',
        tokenId: 'xichlo',
        isHost: false,
        ready: false,
        connected: true,
      },
    ],
    gameState: null,
    version: 1,
    createdAt: '2026-12-30T10:00:00Z',
    updatedAt: '2026-12-30T10:00:00Z',
    ...overrides,
  };
}

describe('Unified Mobile Lobby API Layer (minigameLobbyShared)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setApiBaseUrl('https://api-mini-games.codeandcafe.com');
    setAuthToken('jwt-test');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('builds canonical mobile invite URLs for all 7 games', () => {
    for (const game of ARCADE_LOBBY_GAMES) {
      expect(buildMobileInviteUrl(game, ' ab12cd ')).toBe(
        `https://mini-games.codeandcafe.com/?game=${game}&room=AB12CD`,
      );
    }
  });

  it('fetches arcade lobby summary across all 7 games and gracefully falls back on 404/network error', async () => {
    globalThis.fetch = vi.fn(async () =>
      mockJsonResponse({
        updatedAt: '2026-12-30T10:00:00Z',
        totalOpenRooms: 5,
        totalOnlinePlayers: 14,
        games: {
          monopoly: { openRooms: 2, activeRooms: 1, playersOnline: 6 },
          ludo: { openRooms: 3, activeRooms: 0, playersOnline: 8 },
        },
        myRooms: [
          {
            game: 'ludo',
            roomId: 'r-ludo-9',
            roomCode: 'LUD999',
            name: 'Ban Tet',
            status: 'waiting',
            playerCount: 2,
            maxPlayers: 4,
            isHost: true,
            hasPassword: true,
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const summary = await fetchArcadeLobbySummary('jwt-test', null);
    expect(summary.totalOpenRooms).toBe(5);
    expect(summary.games.monopoly.openRooms).toBe(2);
    expect(summary.games.ludo.openRooms).toBe(3);
    expect(summary.games.baucua.openRooms).toBe(0);
    expect(summary.myRooms).toHaveLength(1);
    expect(summary.myRooms[0].roomCode).toBe('LUD999');
    expect(summary.myRooms[0].hasPassword).toBe(true);

    // Graceful fallback on 404
    globalThis.fetch = vi.fn(async () =>
      mockJsonResponse({ error: 'Not Found' }, 404),
    ) as unknown as typeof fetch;
    const empty = await fetchArcadeLobbySummary('jwt-test', null);
    expect(empty.totalOpenRooms).toBe(0);
    expect(empty.myRooms).toEqual([]);
    expect(Object.keys(empty.games)).toHaveLength(12);
  });

  it('quickJoinGameRoom calls /quick-join and gracefully falls back on 404 to public non-password room', async () => {
    const joinedRoom = makeMonopolyRoom({ code: 'QJ0001' });
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toContain('/api/minigames/monopoly/rooms/quick-join');
      return mockJsonResponse({ room: joinedRoom, joined: true, created: false });
    }) as unknown as typeof fetch;

    const direct = await quickJoinGameRoom(
      'monopoly',
      { mode: 'online_pvp', tokenId: 'nonla' },
      'jwt-test',
      null,
    );
    expect(direct.joined).toBe(true);
    expect(direct.room.code).toBe('QJ0001');

    // Older backend 404 fallback skips password/private/full rooms
    globalThis.fetch = vi.fn(async () =>
      mockJsonResponse({ error: 'not found' }, 404),
    ) as unknown as typeof fetch;

    const lockedRoom = makeMonopolyRoom({ id: 'r-lock', code: 'LOCK01', hasPassword: true });
    const openRoom = makeMonopolyRoom({ id: 'r-open', code: 'OPEN02', hasPassword: false });
    const joinSpy = vi.fn(async () => openRoom);

    const fb = await quickJoinGameRoom(
      'monopoly',
      {},
      'jwt-test',
      null,
      {
        listRooms: async () => [lockedRoom, openRoom],
        joinRoom: joinSpy,
      },
    );
    expect(joinSpy).toHaveBeenCalledWith('OPEN02');
    expect(fb.room.code).toBe('OPEN02');

    // Throws no_open_room when none available
    await expect(
      quickJoinGameRoom('monopoly', {}, 'jwt-test', null, {
        listRooms: async () => [lockedRoom],
        joinRoom: joinSpy,
      }),
    ).rejects.toBeInstanceOf(LobbyApiError);
  });

  it('supports ready toggle, host kick, monopoly /config, and gunny /config -> /loadout fallback', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      const parsedBody = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ url: u, body: parsedBody });
      if (u.endsWith('/gunny/rooms/g-1/config')) {
        return mockJsonResponse({ error: 'not found' }, 404);
      }
      if (u.endsWith('/gunny/rooms/g-1/loadout')) {
        return mockJsonResponse({
          room: {
            id: 'g-1',
            code: 'GUN111',
            name: 'Phong Ga',
            mode: 'online_pvp',
            status: 'waiting',
            mapId: 'wind_valley',
            maxPlayers: 4,
            botDifficulty: 'hard',
            hasPassword: true,
            players: [],
          },
        });
      }
      return mockJsonResponse({ room: makeMonopolyRoom({ hasPassword: true }) });
    }) as unknown as typeof fetch;

    const readyRoom = await toggleGameRoomReady('monopoly', 'room-mono-1', true, 'jwt-test', null);
    expect(readyRoom.code).toBe('MNP123');

    await kickGameRoomPlayer('monopoly', 'room-mono-1', 'guest:guest-2', 'jwt-test', null, 'guest-2');
    await updateMonopolyRoomConfig(
      'room-mono-1',
      { name: 'Phong VIP', isPrivate: true, clearPassword: true },
      'jwt-test',
      null,
    );
    const gunnyRoom = await updateGunnyRoomConfig(
      'g-1',
      { name: 'Phong Ga', maxPlayers: 4 },
      'jwt-test',
      null,
    );

    expect(calls[0].url).toContain('/monopoly/rooms/room-mono-1/ready');
    expect(calls[0].body).toEqual({ ready: true });
    expect(calls[1].url).toContain('/monopoly/rooms/room-mono-1/kick');
    expect(calls[1].body).toEqual({ actorId: 'guest:guest-2', playerId: 'guest-2' });
    expect(calls[2].url).toContain('/monopoly/rooms/room-mono-1/config');
    expect(calls[2].body).toMatchObject({ name: 'Phong VIP', isPrivate: true, clearPassword: true });
    expect(gunnyRoom.code).toBe('GUN111');
    expect(gunnyRoom.hasPassword).toBe(true);
    expect('password' in gunnyRoom).toBe(false);
    expect(getLobbyErrorKind({ status: 403 })).toBe('wrong_password');
    expect(getLobbyErrorKind({ status: 409 })).toBe('room_full');
  });
});

describe('Unified Mobile Hub Catalog, Quick-Rejoin & Lobby Sheets', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders live open-room badge pills on ArcadeGameCatalog cards and QuickRejoinStrip', () => {
    const summary = {
      updatedAt: '2026-12-30T10:00:00Z',
      totalOpenRooms: 4,
      totalOnlinePlayers: 10,
      games: {
        monopoly: { openRooms: 2, activeRooms: 1, playersOnline: 5 },
        gunny: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        uno: { openRooms: 1, activeRooms: 0, playersOnline: 2 },
        kittens: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        bomber: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        ludo: { openRooms: 1, activeRooms: 0, playersOnline: 3 },
        baucua: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        skygarden: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        chess: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        xiangqi: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        domino: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
        go: { openRooms: 0, activeRooms: 0, playersOnline: 0 },
      },
      myRooms: [
        {
          game: 'monopoly' as const,
          roomId: 'room-mono-1',
          roomCode: 'MNP123',
          name: 'Ban Ca Phe',
          status: 'waiting' as const,
          playerCount: 2,
          maxPlayers: 4,
          isHost: true,
          hasPassword: false,
        },
      ],
    };

    const onSelect = vi.fn();
    const onRejoin = vi.fn();
    const { getByText } = render(
      <view>
        <QuickRejoinStrip
          t={t}
          rooms={summary.myRooms}
          rejoiningRoomId={null}
          onRejoin={onRejoin}
        />
        <ArcadeGameCatalog
          t={t}
          isLoggedIn={true}
          lobbySummary={summary}
          onSelectGame={onSelect}
        />
      </view>,
    );

    expect(getByText('4 phòng đang mở')).toBeInTheDocument();
    expect(getByText('2 phòng mở')).toBeInTheDocument();
    const rejoinBtn = getByText('Quay lại phòng #MNP123');
    expect(rejoinBtn).toBeInTheDocument();
    fireEvent.tap(rejoinBtn);
    expect(onRejoin).toHaveBeenCalledWith(summary.myRooms[0]);

    // Guest view hides restricted games and counts only public open rooms
    const guestView = render(
      <ArcadeGameCatalog t={t} isLoggedIn={false} lobbySummary={summary} onSelectGame={onSelect} />,
    );
    expect(guestView.getByText('1 phòng đang mở')).toBeInTheDocument();
    expect(guestView.getByText('5 GAME ARCADE HD')).toBeInTheDocument();
    expect(guestView.queryByText('Ai Là Tỷ Phú')).toBeNull();
    expect(guestView.queryByText('Bầu Cua 3D')).toBeNull();
  });

  it('supports RoomLobbySheet Join tab Quick-Join, password lock prompt, Waiting Room invite link, Ready toggle, and Host Kick', async () => {
    const lockedRoom = makeMonopolyRoom({
      id: 'room-locked',
      code: 'SEC777',
      name: 'Phong Bi Mat',
      hasPassword: true,
    });
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith('/monopoly/rooms')) {
        return mockJsonResponse({ rooms: [lockedRoom] });
      }
      if (u.endsWith('/monopoly/rooms/room-mono-1/kick')) {
        return mockJsonResponse({
          room: makeMonopolyRoom({ players: [makeMonopolyRoom().players[0]] }),
        });
      }
      if (u.endsWith('/monopoly/rooms/room-mono-1/ready')) {
        const next = makeMonopolyRoom();
        next.players[1].ready = true;
        return mockJsonResponse({ room: next });
      }
      return mockJsonResponse({ room: makeMonopolyRoom() });
    }) as unknown as typeof fetch;

    const onCopyCode = vi.fn(async () => true);

    // 1. Join tab renders Quick Join + password-locked room pill
    const joinView = render(
      <RoomLobbySheet
        open={true}
        initialMode="join"
        t={t}
        authToken="jwt-test"
        guestToken={null}
        selfPlayerId="host-1"
        selectedToken="nonla"
        maxPlayers={4}
        botDifficulty="medium"
        rules={MONOPOLY_RULE_PRESETS.official}
        onCopyCode={onCopyCode}
        onLaunchOnlineRoom={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(joinView.getByText('Vào Nhanh')).toBeInTheDocument();
      expect(joinView.getByText('Phong Bi Mat (#SEC777)')).toBeInTheDocument();
      expect(joinView.getByText('Mật khẩu')).toBeInTheDocument();
    });

    // Tapping join on locked room prompts for password instead of blind request
    const joinLockedBtn = joinView.container.querySelector(
      '[accessibility-label="Vào phòng #SEC777"]',
    );
    expect(joinLockedBtn).not.toBeNull();
    await act(async () => {
      fireEvent.tap(joinLockedBtn!);
    });
    expect(
      joinView.getByText('Phòng này có mật khẩu. Vui lòng nhập mật khẩu!'),
    ).toBeInTheDocument();
    joinView.unmount();

    // 2. Waiting Room as Host: Copy Invite Link + Kick non-host player
    const hostView = render(
      <RoomLobbySheet
        open={true}
        initialMode="join"
        initialRoom={makeMonopolyRoom()}
        t={t}
        authToken="jwt-test"
        guestToken={null}
        selfPlayerId="host-1"
        selectedToken="nonla"
        maxPlayers={4}
        botDifficulty="medium"
        rules={MONOPOLY_RULE_PRESETS.official}
        onCopyCode={onCopyCode}
        onLaunchOnlineRoom={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const copyLinkBtn = hostView.container.querySelector('[accessibility-label="Chép link mời"]');
    expect(copyLinkBtn).not.toBeNull();
    await act(async () => {
      fireEvent.tap(copyLinkBtn!);
    });
    expect(onCopyCode).toHaveBeenCalledWith(
      'https://mini-games.codeandcafe.com/?game=monopoly&room=MNP123',
    );

    const kickBtn = hostView.container.querySelector('[accessibility-label="Mời ra Khach Choi"]');
    expect(kickBtn).not.toBeNull();
    await act(async () => {
      fireEvent.tap(kickBtn!);
    });
    await waitFor(() => {
      expect(hostView.queryByText('Khach Choi')).not.toBeInTheDocument();
    });
    hostView.unmount();

    // 3. Waiting Room as Non-Host: Interactive Ready Toggle
    const guestView = render(
      <RoomLobbySheet
        open={true}
        initialMode="join"
        initialRoom={makeMonopolyRoom()}
        t={t}
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="guest-2"
        selectedToken="xichlo"
        maxPlayers={4}
        botDifficulty="medium"
        rules={MONOPOLY_RULE_PRESETS.official}
        onCopyCode={onCopyCode}
        onLaunchOnlineRoom={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const readyBtn = guestView.container.querySelector('[accessibility-label="Sẵn sàng"]');
    expect(readyBtn).not.toBeNull();
    await act(async () => {
      fireEvent.tap(readyBtn!);
    });
    await waitFor(() => {
      expect(
        guestView.container.querySelector('[accessibility-label="Hủy sẵn sàng"]'),
      ).not.toBeNull();
    });
    guestView.unmount();
  });

  it('localizes Bomber map names in Create tab and never exposes raw cafe_plaza map id', () => {
    const { getByText, queryByText } = render(
      <BomberLobbySheet
        open={true}
        initialMode="create"
        t={t}
        locale="vi"
        authToken="jwt-test"
        guestToken={null}
        selfPlayerId="host-1"
        mapId="cafe_plaza"
        characterId="barista"
        maxPlayers={4}
        aiDifficulty="medium"
        onCopyCode={vi.fn(async () => true)}
        onLaunchOnlineRoom={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const cafeMap = BOMBER_MAP_OPTIONS.find((m) => m.id === 'cafe_plaza');
    expect(cafeMap).toBeDefined();
    expect(getByText(cafeMap!.nameVi)).toBeInTheDocument();
    expect(queryByText('cafe_plaza')).not.toBeInTheDocument();
  });

  it('enforces line-count caps, landscape CSS split, zero blur/amber/em-dash guardrails', () => {
    const miniGameScreenLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src', 'screens', 'MiniGameScreen.tsx'), 'utf8')
      .split(/\r?\n/).length;
    expect(miniGameScreenLines).toBeLessThanOrEqual(850);

    const viLocaleLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src', 'locales', 'vi.json'), 'utf8')
      .split(/\r?\n/).length;
    expect(viLocaleLines).toBeLessThanOrEqual(955);

    const unifiedScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src', 'screens', 'minigame', 'UnifiedLobbySheet.scss'),
      'utf8',
    );
    expect(unifiedScss).toContain('@media (orientation: landscape)');
    expect(unifiedScss.toLowerCase()).not.toContain('backdrop-filter');
    expect(unifiedScss.toLowerCase()).not.toContain('#f59e0b');
    expect(unifiedScss).not.toContain('245, 158, 11');
    expect(unifiedScss).not.toMatch(/[\u2013\u2014]/);

    const filesToCheck = [
      'src/api/minigameLobbyShared.ts',
      'src/screens/minigame/useArcadeLobbySummary.ts',
      'src/screens/minigame/UnifiedLobbyControls.tsx',
      'src/screens/minigame/UnifiedLobbyExtras.tsx',
      'src/screens/minigame/useLobbyRoomPolling.ts',
      'src/screens/minigame/RoomLobbySheet.tsx',
      'src/screens/minigame/GunnyLobbySheet.tsx',
      'src/screens/minigame/UnoLobbySheet.tsx',
      'src/screens/minigame/KittensLobbySheet.tsx',
      'src/screens/minigame/BomberLobbySheet.tsx',
      'src/screens/minigame/LudoLobbySheet.tsx',
      'src/screens/minigame/BaucuaLobbySheet.tsx',
      'src/screens/minigame/SkygardenLobbySheet.tsx',
      'src/locales/vi.json',
    ];
    for (const rel of ['src/screens/minigame/UnifiedLobbyControls.tsx', 'src/screens/minigame/UnifiedLobbyExtras.tsx']) {
      const lines = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8').split(/\r?\n/).length;
      expect(lines, `${rel} (${lines}L) must be <= 900L`).toBeLessThanOrEqual(900);
    }
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
      expect(content, `No em/en-dash in ${rel}`).not.toMatch(/[\u2013\u2014]/);
      expect(content.toLowerCase(), `No amber hex in ${rel}`).not.toContain('#f59e0b');
    }
  });
});
