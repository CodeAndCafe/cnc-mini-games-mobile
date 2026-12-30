import {
  getNativeStorageItem,
  setNativeStorageItem,
} from '../lib/nativeStorage';
import {
  computeWinRate,
  normalizeLeaderboardRank,
  normalizeRankTier,
  type RankTierInfo,
} from '../lib/rankTier';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../types/models';
import {
  getGunnyHistory,
  type GunnyMatchHistoryItem,
} from './arcadeLeaderboard';
import {
  GUNNY_AVATAR_OPTIONS,
  GUNNY_BOSS_OPTIONS,
  GUNNY_MAP_OPTIONS,
  GUNNY_PVE_MODE_OPTIONS,
  GUNNY_PVP_FORMAT_OPTIONS,
  GUNNY_TEAM_COLORS,
  GUNNY_WEAPON_OPTIONS,
  type GunnyAvatarId,
  type GunnyAvatarOption,
  type GunnyBossId,
  type GunnyBossOption,
  type GunnyBotDifficulty,
  type GunnyGameMode,
  type GunnyLeaderboardFilter,
  type GunnyLeaderboardModeFilter,
  type GunnyLeaderboardSort,
  type GunnyMapId,
  type GunnyMapOption,
  type GunnyPveMode,
  type GunnyPveModeOption,
  type GunnyPvpFormat,
  type GunnyPvpFormatOption,
  type GunnyWeaponId,
  type GunnyWeaponOption,
} from './gunnyCatalogData';
import { readStoredGuestToken } from './minigames';
import {
  API_ENDPOINTS,
  apiRequest,
  getApiBaseUrl,
  getNativeModulesRuntime,
} from './runtime';

export {
  GUNNY_AVATAR_OPTIONS,
  GUNNY_BOSS_OPTIONS,
  GUNNY_MAP_OPTIONS,
  GUNNY_PVE_MODE_OPTIONS,
  GUNNY_PVP_FORMAT_OPTIONS,
  GUNNY_TEAM_COLORS,
  GUNNY_WEAPON_OPTIONS,
  getGunnyHistory,
  type GunnyAvatarId,
  type GunnyAvatarOption,
  type GunnyBossId,
  type GunnyBossOption,
  type GunnyBotDifficulty,
  type GunnyGameMode,
  type GunnyLeaderboardFilter,
  type GunnyLeaderboardModeFilter,
  type GunnyLeaderboardSort,
  type GunnyMapId,
  type GunnyMapOption,
  type GunnyMatchHistoryItem,
  type GunnyPveMode,
  type GunnyPveModeOption,
  type GunnyPvpFormat,
  type GunnyPvpFormatOption,
  type GunnyWeaponId,
  type GunnyWeaponOption,
};

export interface GunnyLeaderboardEntry {
  rank: number;
  playerType: 'user' | 'guest';
  playerId: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  elo: number;
  peakElo: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  bossClears: number;
  bossRushClears: number;
  pvpWins: number;
  totalKills: number;
  totalDamage: number;
  pitKos: number;
  bestHit: number;
  bestScore: number;
  rankTier: RankTierInfo;
}

export interface GunnyLeaderboardResponse {
  entries: GunnyLeaderboardEntry[];
  myEntry: GunnyLeaderboardEntry | null;
  total: number;
  filter: GunnyLeaderboardFilter;
  mode: GunnyLeaderboardModeFilter;
  sort: GunnyLeaderboardSort;
  search: string;
}

export interface GunnyRoomPlayerSummary {
  id: string;
  actorId?: string | null;
  playerType: 'user' | 'guest' | 'bot';
  playerId?: string | null;
  displayName: string;
  team: number;
  weaponId: GunnyWeaponId;
  avatarId: GunnyAvatarId;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface GunnyRoomSummary {
  id: string;
  code: string;
  name?: string;
  isPrivate?: boolean;
  hasPassword?: boolean;
  mode: GunnyGameMode;
  pvpFormat?: GunnyPvpFormat;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  status: 'waiting' | 'playing' | 'finished';
  mapId: GunnyMapId;
  bossId?: GunnyBossId | null;
  maxPlayers: number;
  botDifficulty: GunnyBotDifficulty;
  hostPlayerId: string;
  players: GunnyRoomPlayerSummary[];
  gameState: Record<string, unknown> | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGunnyRoomPayload {
  name?: string;
  mode: GunnyGameMode;
  mapId: GunnyMapId;
  bossId?: GunnyBossId;
  pvpFormat?: GunnyPvpFormat;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  allyBotCount?: 0 | 1 | 2 | 3;
  maxPlayers: number;
  botDifficulty?: GunnyBotDifficulty;
  weaponId: GunnyWeaponId;
  avatarId: GunnyAvatarId;
  isPrivate?: boolean;
  password?: string;
}

export interface OpenGunnyOverlayPayload {
  mode: GunnyGameMode;
  mapId: GunnyMapId;
  bossId?: GunnyBossId;
  pvpFormat?: GunnyPvpFormat;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  maxPlayers?: 1 | 2 | 3 | 4;
  allyBotCount?: 0 | 1 | 2 | 3;
  weaponId: GunnyWeaponId;
  avatarId: GunnyAvatarId;
  teamSize: 1 | 2;
  botDifficulty: GunnyBotDifficulty;
  playerName: string;
  isGuest: boolean;
  accessToken?: string | null;
  guestToken?: string | null;
  apiBaseUrl: string;
  roomId?: string;
  roomCode?: string;
  myPlayerId?: string;
  initialState?: Record<string, unknown> | null;
  locale: LanguageCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface GunnyScoreUpdatedEvent {
  game: 'gunny';
  won?: boolean;
  score?: number;
  damageDealt?: number;
  pitKos?: number;
  bossCleared?: boolean;
  mode?: GunnyGameMode;
  pveMode?: GunnyPveMode;
  pvpFormat?: GunnyPvpFormat;
  eloDelta?: number;
}

export interface LocalGunnyStats {
  gamesPlayed: number;
  wins: number;
  bossClears: number;
  pitKos: number;
  totalDamage: number;
  bestScore: number;
  elo: number;
}

export const MINIGAME_GUNNY_LOCAL_STATS_KEY = 'cnc_minigame_gunny_stats';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizeGunnyWeaponId(raw: unknown): GunnyWeaponId {
  const s = asString(raw).toLowerCase();
  if (
    s === 'lugach' ||
    s === 'samset' ||
    s === 'phao' ||
    s === 'phitieu' ||
    s === 'luudan' ||
    s === 'tulanh' ||
    s === 'boomerang' ||
    s === 'ronglua'
  ) {
    return s;
  }
  return 'lugach';
}

export function normalizeGunnyAvatarId(raw: unknown): GunnyAvatarId {
  const s = asString(raw).toLowerCase();
  if (s === 'knight' || s === 'mage' || s === 'ranger' || s === 'cyber') {
    return s;
  }
  return 'knight';
}

export function normalizeGunnyMapId(raw: unknown): GunnyMapId {
  const s = asString(raw).toLowerCase();
  if (s === 'bridge' || s === 'gulu' || s === 'antcave' || s === 'icepeak' || s === 'volcano') {
    return s;
  }
  return 'bridge';
}

export function normalizeGunnyBossId(raw: unknown): GunnyBossId | undefined {
  const s = asString(raw).toLowerCase();
  if (
    s === 'ant_queen' ||
    s === 'gulu_king' ||
    s === 'mathias' ||
    s === 'frost_empress' ||
    s === 'sky_dragon'
  ) {
    return s;
  }
  return undefined;
}

export function normalizeGunnyPvpFormat(raw: unknown, maxPlayers = 2): GunnyPvpFormat {
  const s = asString(raw).toLowerCase();
  if (s === 'ffa') return 'ffa';
  if (s === 'teams') return maxPlayers === 3 ? 'ffa' : 'teams';
  return maxPlayers === 3 ? 'ffa' : 'teams';
}

export function normalizeGunnyPveMode(raw: unknown): GunnyPveMode {
  const s = asString(raw).toLowerCase();
  if (
    s === 'boss_rush' ||
    s === 'nightmare' ||
    s === 'timed_raid' ||
    s === 'chaos_mutator'
  ) {
    return s;
  }
  return 'campaign';
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effective && effective.trim().length > 0) {
    headers['X-Guest-Token'] = effective.trim();
  }
  return headers;
}

function normalizeLeaderboardEntry(
  raw: unknown,
  fallbackRank: number,
): GunnyLeaderboardEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const playerType = rec.playerType === 'guest' ? 'guest' : 'user';
  const elo = Math.max(100, Math.round(asNumber(rec.elo ?? rec.eloRating, 1200)));
  const peakElo = Math.max(elo, Math.round(asNumber(rec.peakElo, elo)));
  const gamesPlayed = Math.max(0, Math.round(asNumber(rec.gamesPlayed ?? rec.matchesPlayed, 0)));
  const wins = Math.max(0, Math.round(asNumber(rec.wins, 0)));
  const losses = Math.max(0, Math.round(asNumber(rec.losses, Math.max(0, gamesPlayed - wins))));
  return {
    rank: normalizeLeaderboardRank(rec.rank, fallbackRank),
    playerType,
    playerId: asString(rec.playerId || rec.id),
    displayName: asString(rec.displayName || rec.username, 'Xạ Thủ Gà'),
    username: asString(rec.username) || null,
    avatarUrl: asString(rec.avatarUrl) || null,
    elo,
    peakElo,
    gamesPlayed,
    wins,
    losses,
    winRate: computeWinRate(wins, gamesPlayed, rec.winRate),
    currentStreak: Math.max(0, Math.round(asNumber(rec.currentStreak, 0))),
    bestStreak: Math.max(0, Math.round(asNumber(rec.bestStreak, 0))),
    bossClears: Math.max(0, asNumber(rec.bossClears, 0)),
    bossRushClears: Math.max(0, asNumber(rec.bossRushClears, 0)),
    pvpWins: Math.max(0, asNumber(rec.pvpWins, 0)),
    totalKills: Math.max(0, asNumber(rec.totalKills, 0)),
    totalDamage: Math.max(0, asNumber(rec.totalDamage, 0)),
    pitKos: Math.max(0, asNumber(rec.pitKos, 0)),
    bestHit: Math.max(0, asNumber(rec.bestHit, 0)),
    bestScore: Math.max(0, asNumber(rec.bestScore, 0)),
    rankTier: normalizeRankTier(rec.rankTier, elo),
  };
}

export function normalizeGunnyRoom(raw: unknown): GunnyRoomSummary | null {
  const root = asRecord(raw);
  if (!root) return null;
  const rec = asRecord(root.room) ?? root;
  const id = asString(rec.id || rec.roomId);
  const code = asString(rec.code || rec.roomCode);
  if (!id && !code) return null;

  const rawMode = asString(rec.mode);
  const mode: GunnyGameMode =
    rawMode === 'boss_raid' || rawMode === 'online_pvp' ? rawMode : 'solo_pvp';
  const rawStatus = asString(rec.status);
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
  const rawDiff = asString(rec.botDifficulty);
  const botDifficulty: GunnyBotDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';

  const minPlayers = mode === 'boss_raid' ? 1 : 2;
  const maxPlayers = Math.max(minPlayers, Math.min(4, asNumber(rec.maxPlayers, 2)));
  const pvpFormat = mode === 'boss_raid' ? 'teams' : normalizeGunnyPvpFormat(rec.pvpFormat, maxPlayers);
  const pveMode = normalizeGunnyPveMode(rec.pveMode);
  const bossRushCount: 3 | 5 = rec.bossRushCount === 5 ? 5 : 3;

  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: GunnyRoomPlayerSummary[] = [];
  for (const item of rawPlayers) {
    const p = asRecord(item);
    if (!p) continue;
    const pType = p.playerType === 'user' || p.playerType === 'guest' ? p.playerType : 'bot';
    players.push({
      id: asString(p.id),
      actorId: asString(p.actorId || p.playerId || p.id) || null,
      playerType: pType,
      playerId: asString(p.playerId) || null,
      displayName: asString(p.displayName, 'Gunner'),
      team: Math.max(1, Math.min(4, asNumber(p.team, 1))),
      weaponId: normalizeGunnyWeaponId(p.weaponId),
      avatarId: normalizeGunnyAvatarId(p.avatarId),
      isHost: asBoolean(p.isHost, false),
      ready: asBoolean(p.ready, true),
      connected: asBoolean(p.connected, true),
    });
  }

  const now = new Date().toISOString();
  return {
    id: id || code,
    code: code || id.slice(0, 6).toUpperCase(),
    name: asString(rec.name) || undefined,
    isPrivate: asBoolean(rec.isPrivate, false),
    hasPassword: asBoolean(rec.hasPassword, false),
    mode,
    pvpFormat,
    pveMode,
    bossRushCount,
    status,
    mapId: normalizeGunnyMapId(rec.mapId),
    bossId: normalizeGunnyBossId(rec.bossId) ?? null,
    maxPlayers,
    botDifficulty,
    hostPlayerId: asString(rec.hostActorId || rec.hostPlayerId),
    players,
    gameState: asRecord(rec.gameState),
    version: asNumber(rec.version, 1),
    createdAt: asString(rec.createdAt, now),
    updatedAt: asString(rec.updatedAt, now),
  };
}

export function readLocalGunnyStats(): LocalGunnyStats {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_GUNNY_LOCAL_STATS_KEY);
  if (!raw) {
    return {
      gamesPlayed: 0,
      wins: 0,
      bossClears: 0,
      pitKos: 0,
      totalDamage: 0,
      bestScore: 0,
      elo: 1200,
    };
  }
  try {
    const rec = asRecord(JSON.parse(raw));
    return {
      gamesPlayed: asNumber(rec?.gamesPlayed, 0),
      wins: asNumber(rec?.wins, 0),
      bossClears: asNumber(rec?.bossClears, 0),
      pitKos: asNumber(rec?.pitKos, 0),
      totalDamage: asNumber(rec?.totalDamage, 0),
      bestScore: asNumber(rec?.bestScore, 0),
      elo: asNumber(rec?.elo, 1200),
    };
  } catch {
    return {
      gamesPlayed: 0,
      wins: 0,
      bossClears: 0,
      pitKos: 0,
      totalDamage: 0,
      bestScore: 0,
      elo: 1200,
    };
  }
}

export function recordLocalGunnyResult(evt: Partial<GunnyScoreUpdatedEvent>): LocalGunnyStats {
  'background only';
  const prev = readLocalGunnyStats();
  const won = Boolean(evt.won);
  const delta =
    typeof evt.eloDelta === 'number' && Number.isFinite(evt.eloDelta)
      ? Math.round(evt.eloDelta)
      : won
        ? 26
        : -12;
  const next: LocalGunnyStats = {
    gamesPlayed: prev.gamesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    bossClears: prev.bossClears + (evt.bossCleared ? 1 : 0),
    pitKos: prev.pitKos + Math.max(0, Math.round(asNumber(evt.pitKos, 0))),
    totalDamage: prev.totalDamage + Math.max(0, Math.round(asNumber(evt.damageDealt, 0))),
    bestScore: Math.max(prev.bestScore, Math.round(asNumber(evt.score, 0))),
    elo: Math.max(800, prev.elo + delta),
  };
  setNativeStorageItem(MINIGAME_GUNNY_LOCAL_STATS_KEY, JSON.stringify(next));
  return next;
}

export interface FetchGunnyLeaderboardParams {
  filter?: GunnyLeaderboardFilter;
  mode?: GunnyLeaderboardModeFilter;
  sort?: GunnyLeaderboardSort;
  search?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
  guestToken?: string | null;
}

export async function getGunnyLeaderboard(
  params: FetchGunnyLeaderboardParams = {},
): Promise<GunnyLeaderboardResponse> {
  'background only';
  const filter = params.filter ?? 'all';
  const mode = params.mode ?? 'all';
  const sort = params.sort ?? 'elo';
  const search = params.search?.trim().slice(0, 40) ?? '';
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  const parts = [
    `filter=${encodeURIComponent(filter)}`,
    `sort=${encodeURIComponent(sort)}`,
    `limit=${limit}`,
    `offset=${offset}`,
  ];
  if (mode !== 'all') parts.push(`mode=${encodeURIComponent(mode)}`);
  if (search) parts.push(`search=${encodeURIComponent(search)}`);
  const qs = parts.join('&');
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/leaderboard?${qs}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 10_000,
    },
  );
  const rec = asRecord(raw);
  const rawEntries = Array.isArray(rec?.entries) ? rec.entries : [];
  const entries: GunnyLeaderboardEntry[] = [];
  for (let i = 0; i < rawEntries.length; i += 1) {
    const entry = normalizeLeaderboardEntry(rawEntries[i], offset + i + 1);
    if (entry) entries.push(entry);
  }
  const myEntry = normalizeLeaderboardEntry(rec?.myEntry ?? rec?.self ?? null, 0);
  return {
    entries,
    myEntry,
    total: asNumber(rec?.total, entries.length),
    filter,
    mode,
    sort,
    search,
  };
}

export async function listGunnyRooms(
  authToken?: string | null,
  guestToken?: string | null,
): Promise<GunnyRoomSummary[]> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/gunny/rooms`, {
    method: 'GET',
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.rooms) ? rec.rooms : Array.isArray(raw) ? raw : [];
  const rooms: GunnyRoomSummary[] = [];
  for (const item of arr) {
    const room = normalizeGunnyRoom(item);
    if (room) rooms.push(room);
  }
  return rooms;
}

export async function createGunnyRoom(
  payload: CreateGunnyRoomPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<GunnyRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/gunny/rooms`, {
    method: 'POST',
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    body: payload,
    timeoutMs: 10_000,
  });
  const room = normalizeGunnyRoom(raw);
  if (!room) throw new Error('Invalid Gunny room response');
  return room;
}

export async function getGunnyRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<GunnyRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/rooms/${encodeURIComponent(roomIdOrCode.trim())}`,
    {
      method: 'GET',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      timeoutMs: 8_000,
    },
  );
  const room = normalizeGunnyRoom(raw);
  if (!room) throw new Error('Gunny room not found');
  return room;
}

export async function joinGunnyRoom(
  roomIdOrCode: string,
  payload: { weaponId: GunnyWeaponId; avatarId: GunnyAvatarId; team?: number; password?: string },
  authToken?: string | null,
  guestToken?: string | null,
): Promise<GunnyRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/rooms/${encodeURIComponent(roomIdOrCode.trim())}/join`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: payload,
      timeoutMs: 10_000,
    },
  );
  const room = normalizeGunnyRoom(raw);
  if (!room) throw new Error('Failed to join Gunny room');
  return room;
}

export async function updateGunnyLoadout(
  roomId: string,
  payload: {
    name?: string;
    isPrivate?: boolean;
    password?: string;
    clearPassword?: boolean;
    weaponId?: GunnyWeaponId;
    avatarId?: GunnyAvatarId;
    mapId?: GunnyMapId;
    bossId?: GunnyBossId;
    pvpFormat?: GunnyPvpFormat;
    pveMode?: GunnyPveMode;
    bossRushCount?: 3 | 5;
    botDifficulty?: GunnyBotDifficulty;
    maxPlayers?: number;
    team?: number;
    ready?: boolean;
  },
  authToken?: string | null,
  guestToken?: string | null,
): Promise<GunnyRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/rooms/${encodeURIComponent(roomId.trim())}/loadout`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: payload,
      timeoutMs: 8_000,
    },
  );
  const room = normalizeGunnyRoom(raw);
  if (!room) throw new Error('Failed to update Gunny loadout');
  return room;
}

export async function startGunnyRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
  options?: { fillBots?: boolean },
): Promise<GunnyRoomSummary> {
  'background only';
  const body = options && typeof options.fillBots === 'boolean'
    ? { fillBots: options.fillBots }
    : { fillBots: true };
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/rooms/${encodeURIComponent(roomId.trim())}/start`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body,
      timeoutMs: 10_000,
    },
  );
  const room = normalizeGunnyRoom(raw);
  if (!room) throw new Error('Failed to start Gunny room');
  return room;
}

export async function leaveGunnyRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/rooms/${encodeURIComponent(roomId.trim())}/leave`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: {},
      timeoutMs: 6_000,
    },
  );
}

export function openGunnyOverlay(
  payload: Omit<OpenGunnyOverlayPayload, 'apiBaseUrl'> & { apiBaseUrl?: string },
): Promise<{ ok: boolean; error?: string }> {
  'background only';
  return new Promise((resolve) => {
    try {
      const bridge = getNativeModulesRuntime()?.bridge;
      if (!bridge || typeof bridge.call !== 'function') {
        resolve({ ok: false, error: 'bridge_unavailable' });
        return;
      }
      const fullPayload: OpenGunnyOverlayPayload = {
        ...payload,
        apiBaseUrl: payload.apiBaseUrl ?? getApiBaseUrl(),
      };
      bridge.call(
        'minigame.openGunny',
        fullPayload as unknown as Record<string, unknown>,
        (raw: unknown) => {
          const first = Array.isArray(raw) ? raw[0] : raw;
          const rec = asRecord(first);
          if (rec && rec.ok === false) {
            resolve({ ok: false, error: asString(rec.error, 'open_failed') });
            return;
          }
          resolve({ ok: true });
        },
      );
    } catch {
      resolve({ ok: false, error: 'bridge_error' });
    }
  });
}
