import {
  normalizeBauCuaRoom,
  type BauCuaRoomSummary,
} from './baucuaMinigame';
import {
  normalizeBoardRoom,
  type BoardRoomSummary,
} from './boardMinigame';
import {
  normalizeSkygardenRoom,
  type SkygardenRoomSummary,
} from './skygardenMinigame';
import {
  normalizeBomberRoom,
  type BomberRoomSummary,
} from './bomberMinigame';
import {
  normalizeGunnyRoom,
  updateGunnyLoadout,
  type GunnyAvatarId,
  type GunnyBossId,
  type GunnyBotDifficulty,
  type GunnyMapId,
  type GunnyPveMode,
  type GunnyPvpFormat,
  type GunnyRoomSummary,
  type GunnyWeaponId,
} from './gunnyMinigame';
import {
  normalizeKittensRoom,
  type KittensRoomSummary,
} from './kittensMinigame';
import {
  normalizeLudoRoom,
  type LudoRoomSummary,
} from './ludoMinigame';
import {
  normalizeRoomSummary,
  readStoredGuestToken,
  type MinigameKind,
  type MonopolyBotDifficulty,
  type MonopolyGameMode,
  type MonopolyRoomSummary,
  type MonopolyRulesConfig,
  type MonopolyTokenId,
} from './minigames';
import { API_ENDPOINTS, ApiError, apiRequest } from './runtime';
import {
  normalizeUnoRoom,
  type UnoRoomSummary,
} from './unoMinigame';

export type ArcadeLobbyGame = MinigameKind;

export const ARCADE_LOBBY_GAMES: readonly ArcadeLobbyGame[] = [
  'monopoly',
  'gunny',
  'uno',
  'kittens',
  'bomber',
  'ludo',
  'baucua',
  'skygarden',
  'chess',
  'xiangqi',
  'domino',
  'go',
];

export interface RoomSummaryByGame {
  monopoly: MonopolyRoomSummary;
  gunny: GunnyRoomSummary;
  uno: UnoRoomSummary;
  kittens: KittensRoomSummary;
  bomber: BomberRoomSummary;
  ludo: LudoRoomSummary;
  baucua: BauCuaRoomSummary;
  skygarden: SkygardenRoomSummary;
  chess: BoardRoomSummary;
  xiangqi: BoardRoomSummary;
  domino: BoardRoomSummary;
  go: BoardRoomSummary;
}

export interface ArcadeLobbyGameSummary {
  openRooms: number;
  activeRooms: number;
  playersOnline: number;
}

export interface ArcadeLobbyMyRoomItem {
  game: ArcadeLobbyGame;
  roomId: string;
  roomCode: string;
  name: string;
  status: 'waiting' | 'playing' | 'finished';
  playerCount: number;
  maxPlayers: number;
  isHost: boolean;
  hasPassword: boolean;
}

export interface ArcadeLobbySummary {
  updatedAt: string;
  totalOpenRooms: number;
  totalOnlinePlayers: number;
  games: Record<ArcadeLobbyGame, ArcadeLobbyGameSummary>;
  myRooms: ArcadeLobbyMyRoomItem[];
}

export interface QuickJoinRoomPayload {
  mode?: string;
  maxPlayers?: number;
  tokenId?: string;
  weaponId?: string;
  avatarId?: string;
  characterId?: string;
  mapId?: string;
  boardTheme?: string;
  tableTheme?: string;
  createIfNone?: boolean;
}

export interface QuickJoinRoomResult<TRoom> {
  room: TRoom;
  joined: boolean;
  created: boolean;
}

export interface UpdateMonopolyRoomConfigPayload {
  name?: string;
  mode?: MonopolyGameMode;
  maxPlayers?: number;
  isPrivate?: boolean;
  password?: string;
  clearPassword?: boolean;
  botDifficulty?: MonopolyBotDifficulty;
  rules?: Partial<MonopolyRulesConfig>;
  tokenId?: MonopolyTokenId;
  ready?: boolean;
}

export interface UpdateGunnyRoomConfigPayload {
  name?: string;
  isPrivate?: boolean;
  password?: string;
  clearPassword?: boolean;
  mapId?: GunnyMapId;
  bossId?: GunnyBossId;
  pvpFormat?: GunnyPvpFormat;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  maxPlayers?: number;
  botDifficulty?: GunnyBotDifficulty;
  weaponId?: GunnyWeaponId;
  avatarId?: GunnyAvatarId;
  team?: number;
  ready?: boolean;
}

export type LobbyErrorKind =
  | 'wrong_password'
  | 'room_full'
  | 'no_open_room'
  | 'not_found'
  | 'generic';

export class LobbyApiError extends Error {
  readonly code: LobbyErrorKind;
  readonly status: number;

  constructor(code: LobbyErrorKind, status = 0, message?: string) {
    super(message || code);
    this.name = 'LobbyApiError';
    this.code = code;
    this.status = status;
  }
}

const PUBLIC_WEB_ARCADE_ORIGIN = 'https://mini-games.codeandcafe.com';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function asNonNegativeInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function parseLobbyGame(value: unknown): ArcadeLobbyGame | null {
  const s = asString(value).toLowerCase();
  if (
    s === 'monopoly' ||
    s === 'gunny' ||
    s === 'uno' ||
    s === 'kittens' ||
    s === 'bomber' ||
    s === 'ludo' ||
    s === 'baucua' ||
    s === 'skygarden' ||
    s === 'chess' ||
    s === 'xiangqi' ||
    s === 'domino' ||
    s === 'go'
  ) {
    return s;
  }
  return null;
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effectiveGuest = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effectiveGuest && effectiveGuest.trim().length > 0) {
    headers['X-Guest-Token'] = effectiveGuest.trim();
  }
  return headers;
}

function extractHttpStatus(err: unknown): number {
  if (err instanceof ApiError || err instanceof LobbyApiError) {
    return err.status;
  }
  if (err && typeof err === 'object' && 'status' in err) {
    const n = Number((err as { status?: unknown }).status);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function getLobbyErrorKind(err: unknown): LobbyErrorKind {
  if (err instanceof LobbyApiError) return err.code;
  const status = extractHttpStatus(err);
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (status === 403 || msg.includes('password') || msg.includes('mật khẩu')) {
    return 'wrong_password';
  }
  if (status === 409 || msg.includes('full') || msg.includes('đầy')) {
    return 'room_full';
  }
  if (msg.includes('no_open_room') || msg.includes('no open room')) {
    return 'no_open_room';
  }
  if (status === 404 || status === 410) {
    return 'not_found';
  }
  return 'generic';
}

export function createEmptyArcadeLobbySummary(): ArcadeLobbySummary {
  const games = {} as Record<ArcadeLobbyGame, ArcadeLobbyGameSummary>;
  for (const g of ARCADE_LOBBY_GAMES) {
    games[g] = { openRooms: 0, activeRooms: 0, playersOnline: 0 };
  }
  return {
    updatedAt: '',
    totalOpenRooms: 0,
    totalOnlinePlayers: 0,
    games,
    myRooms: [],
  };
}

export function normalizeArcadeLobbySummary(raw: unknown): ArcadeLobbySummary {
  const fallback = createEmptyArcadeLobbySummary();
  const root = asRecord(raw);
  if (!root) return fallback;

  const rawGames = asRecord(root.games);
  let computedOpen = 0;
  let computedPlayers = 0;
  for (const game of ARCADE_LOBBY_GAMES) {
    const gRec = asRecord(rawGames?.[game]);
    const openRooms = asNonNegativeInt(gRec?.openRooms, 0);
    const activeRooms = asNonNegativeInt(gRec?.activeRooms, 0);
    const playersOnline = asNonNegativeInt(gRec?.playersOnline, 0);
    fallback.games[game] = { openRooms, activeRooms, playersOnline };
    computedOpen += openRooms;
    computedPlayers += playersOnline;
  }

  const rawMyRooms = Array.isArray(root.myRooms) ? root.myRooms : [];
  const myRooms: ArcadeLobbyMyRoomItem[] = [];
  for (const item of rawMyRooms) {
    const r = asRecord(item);
    if (!r) continue;
    const game = parseLobbyGame(r.game);
    const roomId = asString(r.roomId || r.id);
    const roomCode = asString(r.roomCode || r.code).toUpperCase();
    if (!game || (!roomId && !roomCode)) continue;
    const rawStatus = asString(r.status);
    const status: 'waiting' | 'playing' | 'finished' =
      rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
    if (status === 'finished') continue;
    myRooms.push({
      game,
      roomId: roomId || roomCode,
      roomCode: roomCode || roomId.slice(0, 6).toUpperCase(),
      name: asString(r.name),
      status,
      playerCount: Math.max(1, asNonNegativeInt(r.playerCount, 1)),
      maxPlayers: Math.max(2, asNonNegativeInt(r.maxPlayers, 4)),
      isHost: asBoolean(r.isHost, false),
      hasPassword: asBoolean(r.hasPassword, false),
    });
  }

  return {
    updatedAt: asString(root.updatedAt, new Date().toISOString()),
    totalOpenRooms: asNonNegativeInt(root.totalOpenRooms, computedOpen),
    totalOnlinePlayers: asNonNegativeInt(root.totalOnlinePlayers, computedPlayers),
    games: fallback.games,
    myRooms,
  };
}

export function normalizeRoomByGame<G extends ArcadeLobbyGame>(
  game: G,
  raw: unknown,
): RoomSummaryByGame[G] | null {
  switch (game) {
    case 'monopoly':
      return normalizeRoomSummary(raw) as RoomSummaryByGame[G] | null;
    case 'gunny':
      return normalizeGunnyRoom(raw) as RoomSummaryByGame[G] | null;
    case 'uno':
      return normalizeUnoRoom(raw) as RoomSummaryByGame[G] | null;
    case 'kittens':
      return normalizeKittensRoom(raw) as RoomSummaryByGame[G] | null;
    case 'bomber':
      return normalizeBomberRoom(raw) as RoomSummaryByGame[G] | null;
    case 'ludo':
      return normalizeLudoRoom(raw) as RoomSummaryByGame[G] | null;
    case 'baucua':
      return normalizeBauCuaRoom(raw) as RoomSummaryByGame[G] | null;
    case 'skygarden':
      return normalizeSkygardenRoom(raw) as RoomSummaryByGame[G] | null;
    case 'chess':
    case 'xiangqi':
    case 'domino':
    case 'go':
      return normalizeBoardRoom(game, raw) as RoomSummaryByGame[G] | null;
  }
}

export function buildMobileInviteUrl(game: ArcadeLobbyGame, roomCode: string): string {
  const cleanCode = roomCode.trim().toUpperCase();
  return `${PUBLIC_WEB_ARCADE_ORIGIN}/?game=${encodeURIComponent(game)}&room=${encodeURIComponent(cleanCode)}`;
}

export async function fetchArcadeLobbySummary(
  authToken?: string | null,
  guestToken?: string | null,
): Promise<ArcadeLobbySummary> {
  'background only';
  try {
    const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/lobby`, {
      method: 'GET',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      timeoutMs: 6_000,
    });
    return normalizeArcadeLobbySummary(raw);
  } catch {
    return createEmptyArcadeLobbySummary();
  }
}

export interface QuickJoinFallbackHooks<TRoom> {
  listRooms: () => Promise<TRoom[]>;
  joinRoom: (code: string) => Promise<TRoom>;
}

export async function quickJoinGameRoom<G extends ArcadeLobbyGame>(
  game: G,
  payload: QuickJoinRoomPayload = {},
  authToken?: string | null,
  guestToken?: string | null,
  fallback?: QuickJoinFallbackHooks<RoomSummaryByGame[G]>,
): Promise<QuickJoinRoomResult<RoomSummaryByGame[G]>> {
  'background only';
  try {
    const raw = await apiRequest<unknown>(
      `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/quick-join`,
      {
        method: 'POST',
        token: authToken,
        headers: buildIdentityHeaders(guestToken),
        body: payload,
        timeoutMs: 10_000,
      },
    );
    const rec = asRecord(raw);
    const room = normalizeRoomByGame(game, rec?.room ?? raw);
    if (!room) {
      throw new LobbyApiError('no_open_room', 404);
    }
    return {
      room,
      joined: asBoolean(rec?.joined, true),
      created: asBoolean(rec?.created, false),
    };
  } catch (err) {
    const status = extractHttpStatus(err);
    if (status === 404 && fallback) {
      const rooms = await fallback.listRooms().catch(() => [] as RoomSummaryByGame[G][]);
      const candidate = rooms.find(
        (r) =>
          r.status === 'waiting' &&
          !r.isPrivate &&
          !r.hasPassword &&
          r.players.length < r.maxPlayers,
      );
      if (candidate) {
        const joinedRoom = await fallback.joinRoom(candidate.code);
        return { room: joinedRoom, joined: true, created: false };
      }
      throw new LobbyApiError('no_open_room', 404);
    }
    if (status === 404) {
      throw new LobbyApiError('no_open_room', 404);
    }
    throw err;
  }
}

export async function toggleGameRoomReady<G extends ArcadeLobbyGame>(
  game: G,
  roomId: string,
  ready: boolean,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<RoomSummaryByGame[G]> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(roomId.trim())}/ready`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: { ready },
      timeoutMs: 8_000,
    },
  );
  const room = normalizeRoomByGame(game, raw);
  if (!room) throw new Error(`Failed to update ready state for ${game}`);
  return room;
}

export async function kickGameRoomPlayer<G extends ArcadeLobbyGame>(
  game: G,
  roomId: string,
  actorId: string,
  authToken?: string | null,
  guestToken?: string | null,
  playerId?: string | null,
): Promise<RoomSummaryByGame[G]> {
  'background only';
  const cleanActor = actorId.trim();
  const cleanPlayer = playerId?.trim();
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(roomId.trim())}/kick`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: cleanPlayer
        ? { actorId: cleanActor, playerId: cleanPlayer }
        : { actorId: cleanActor },
      timeoutMs: 8_000,
    },
  );
  const room = normalizeRoomByGame(game, raw);
  if (!room) throw new Error(`Failed to kick player from ${game} room`);
  return room;
}

export async function updateMonopolyRoomConfig(
  roomId: string,
  payload: UpdateMonopolyRoomConfigPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<MonopolyRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/monopoly/rooms/${encodeURIComponent(roomId.trim())}/config`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: payload,
      timeoutMs: 8_000,
    },
  );
  const room = normalizeRoomSummary(raw);
  if (!room) throw new Error('Failed to update Monopoly room config');
  return room;
}

export async function updateGunnyRoomConfig(
  roomId: string,
  payload: UpdateGunnyRoomConfigPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<GunnyRoomSummary> {
  'background only';
  try {
    const raw = await apiRequest<unknown>(
      `${API_ENDPOINTS.MINIGAMES}/gunny/rooms/${encodeURIComponent(roomId.trim())}/config`,
      {
        method: 'POST',
        token: authToken,
        headers: buildIdentityHeaders(guestToken),
        body: payload,
        timeoutMs: 8_000,
      },
    );
    const room = normalizeGunnyRoom(raw);
    if (!room) throw new Error('Failed to update Gunny room config');
    return room;
  } catch (err) {
    if (extractHttpStatus(err) === 404) {
      return updateGunnyLoadout(roomId, payload, authToken, guestToken);
    }
    throw err;
  }
}
