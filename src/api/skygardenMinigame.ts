import { getNativeStorageItem, setNativeStorageItem } from '../lib/nativeStorage';
import {
  computeWinRate,
  normalizeLeaderboardRank,
  normalizeRankTier,
  type RankTierInfo,
} from '../lib/rankTier';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../types/models';
import { readStoredGuestToken } from './minigames';
import {
  API_ENDPOINTS,
  apiRequest,
  getApiBaseUrl,
  getNativeModulesRuntime,
} from './runtime';

export const SKYGARDEN_MIN_PLAYERS = 2;
export const SKYGARDEN_MAX_PLAYERS = 4;

export type SkygardenGameMode = 'zen_garden' | 'harvest_festival' | 'coop_beanstalk';
export type SkygardenAiDifficulty = 'easy' | 'medium' | 'hard';
export type SkygardenPlayerCount = 2 | 3 | 4;
export type SkygardenLeaderboardPlayerFilter = 'all' | 'member' | 'guest';
export type SkygardenLeaderboardModeFilter = 'all' | SkygardenGameMode;
export type SkygardenLeaderboardSort =
  | 'elo'
  | 'prosperity'
  | 'harvests'
  | 'airships'
  | 'wins'
  | 'best_streak';

export interface SkygardenModeOption {
  id: SkygardenGameMode;
  nameVi: string;
  tagVi: string;
  descVi: string;
  accent: string;
}

export const SKYGARDEN_MODE_OPTIONS: readonly SkygardenModeOption[] = [
  {
    id: 'zen_garden',
    nameVi: 'Vườn Mây Bất Tận',
    tagVi: '10 Tầng · 18 Ải',
    descVi: 'Chăm 10 tầng mây 80 chậu, 36 loài hoa + 12 giống lai, 18 màn Hành Trình, trang trí & Thương Nhân Khí Cầu.',
    accent: '#0284c7',
  },
  {
    id: 'harvest_festival',
    nameVi: 'Lễ Hội Thu Hoạch',
    tagVi: '3 Phút · Đấu Điểm',
    descVi: '3 phút tranh tài 2-4 người hoặc đấu Bot AI: trồng hoa quý, bắt sâu & giao đơn khinh khí cầu giành top 1.',
    accent: '#059669',
  },
  {
    id: 'coop_beanstalk',
    nameVi: 'Cây Đậu Thần Co-op',
    tagVi: '3 Phút · Hợp Sức',
    descVi: 'Cùng đồng đội tưới nước, thu hoạch & nạp tinh chất nuôi Cây Đậu Thần đạt mốc vinh quang!',
    accent: '#7c3aed',
  },
];

export interface SkygardenLeaderboardEntry {
  rank: number;
  playerType: 'user' | 'guest';
  playerId: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  eloRating: number;
  peakElo: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  prosperityScore: number;
  gardenLevel: number;
  totalHarvests: number;
  rareHarvests: number;
  hybridsBred: number;
  airshipsLaunched: number;
  currentStreak: number;
  bestStreak: number;
  rankTier: RankTierInfo;
  lastPlayedAt?: string | null;
}

export interface SkygardenLeaderboardResponse {
  entries: SkygardenLeaderboardEntry[];
  total: number;
  myEntry: SkygardenLeaderboardEntry | null;
  filter: SkygardenLeaderboardPlayerFilter;
  mode: SkygardenLeaderboardModeFilter;
  sort: SkygardenLeaderboardSort;
  search: string;
  limit: number;
  offset: number;
}

export interface SkygardenMatchHistoryItem {
  id: string;
  roomCode: string;
  mode: SkygardenGameMode;
  winnerName: string;
  durationSec: number;
  myRank: number;
  prosperityScore: number;
  totalHarvests: number;
  rareHarvests: number;
  hybridsBred: number;
  airshipsLaunched: number;
  myEloDelta: number;
  won: boolean;
  finishedAt: string;
}

export interface SkygardenRoomPlayerSummary {
  id: string;
  actorId?: string | null;
  seatIndex: number;
  playerType: 'user' | 'guest' | 'ai';
  playerId: string | null;
  displayName: string;
  isAi: boolean;
  aiDifficulty?: SkygardenAiDifficulty;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface SkygardenRoomSummary {
  id: string;
  code: string;
  name?: string;
  isPrivate?: boolean;
  hasPassword?: boolean;
  mode: SkygardenGameMode;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: SkygardenPlayerCount;
  aiDifficulty: SkygardenAiDifficulty;
  hostPlayerId: string;
  players: SkygardenRoomPlayerSummary[];
  gameState: Record<string, unknown> | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSkygardenRoomPayload {
  name?: string;
  isPrivate?: boolean;
  password?: string;
  mode: SkygardenGameMode;
  maxPlayers: SkygardenPlayerCount;
  isSoloAi?: boolean;
  botFill?: boolean;
  aiCount?: number;
  aiDifficulty: SkygardenAiDifficulty;
}

export interface OpenSkygardenOverlayPayload {
  mode: SkygardenGameMode;
  maxPlayers: SkygardenPlayerCount;
  aiDifficulty: SkygardenAiDifficulty;
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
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

export interface SkygardenScoreUpdatedEvent {
  game: 'skygarden';
  mode?: SkygardenGameMode;
  won?: boolean;
  myRank?: number;
  score?: number;
  prosperityScore?: number;
  totalHarvests?: number;
  rareHarvests?: number;
  hybridsBred?: number;
  airshipsLaunched?: number;
  eloDelta?: number;
  isOfflineLocal?: boolean;
}

export interface LocalSkygardenStats {
  matchesPlayed: number;
  wins: number;
  bestProsperity: number;
  totalHarvests: number;
  rareHarvests: number;
  hybridsBred: number;
  airshipsLaunched: number;
  eloRating: number;
  currentStreak: number;
  bestStreak: number;
}

export const MINIGAME_SKYGARDEN_LOCAL_STATS_KEY = 'minigame_skygarden_local_stats_v1';

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v.trim() : fallback;
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asBoolean(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function normalizeSkygardenMode(raw: unknown): SkygardenGameMode {
  const s = asString(raw).toLowerCase();
  if (s === 'harvest_festival' || s === 'coop_beanstalk') return s;
  return 'zen_garden';
}

export function normalizeSkygardenAiDifficulty(raw: unknown): SkygardenAiDifficulty {
  const s = asString(raw).toLowerCase();
  if (s === 'easy' || s === 'hard') return s;
  return 'medium';
}

export function normalizeSkygardenMaxPlayers(raw: unknown): SkygardenPlayerCount {
  const n = Math.round(asNumber(raw, 4));
  return Math.max(SKYGARDEN_MIN_PLAYERS, Math.min(SKYGARDEN_MAX_PLAYERS, n)) as SkygardenPlayerCount;
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effective && effective.trim().length > 0) {
    headers['X-Guest-Token'] = effective.trim();
  }
  return headers;
}

function defaultLocalSkygardenStats(): LocalSkygardenStats {
  return {
    matchesPlayed: 0,
    wins: 0,
    bestProsperity: 0,
    totalHarvests: 0,
    rareHarvests: 0,
    hybridsBred: 0,
    airshipsLaunched: 0,
    eloRating: 1200,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function readLocalSkygardenStats(): LocalSkygardenStats {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_SKYGARDEN_LOCAL_STATS_KEY);
  if (!raw) return defaultLocalSkygardenStats();
  try {
    const rec = asRecord(JSON.parse(raw));
    return {
      matchesPlayed: asNumber(rec?.matchesPlayed, 0),
      wins: asNumber(rec?.wins, 0),
      bestProsperity: asNumber(rec?.bestProsperity, 0),
      totalHarvests: asNumber(rec?.totalHarvests, 0),
      rareHarvests: asNumber(rec?.rareHarvests, 0),
      hybridsBred: asNumber(rec?.hybridsBred, 0),
      airshipsLaunched: asNumber(rec?.airshipsLaunched, 0),
      eloRating: asNumber(rec?.eloRating, 1200),
      currentStreak: asNumber(rec?.currentStreak, 0),
      bestStreak: asNumber(rec?.bestStreak, 0),
    };
  } catch {
    return defaultLocalSkygardenStats();
  }
}

export function recordLocalSkygardenResult(evt: SkygardenScoreUpdatedEvent): LocalSkygardenStats {
  'background only';
  const prev = readLocalSkygardenStats();
  const won = Boolean(evt.won);
  const delta =
    typeof evt.eloDelta === 'number' && Number.isFinite(evt.eloDelta)
      ? Math.round(evt.eloDelta)
      : won
        ? 18
        : -8;
  const nextStreak = won ? prev.currentStreak + 1 : 0;
  const prosperity = Math.max(0, Math.round(asNumber(evt.prosperityScore ?? evt.score, 0)));
  const next: LocalSkygardenStats = {
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    bestProsperity: Math.max(prev.bestProsperity, prosperity),
    totalHarvests: prev.totalHarvests + Math.max(0, Math.round(asNumber(evt.totalHarvests, 0))),
    rareHarvests: prev.rareHarvests + Math.max(0, Math.round(asNumber(evt.rareHarvests, 0))),
    hybridsBred: prev.hybridsBred + Math.max(0, Math.round(asNumber(evt.hybridsBred, 0))),
    airshipsLaunched:
      prev.airshipsLaunched + Math.max(0, Math.round(asNumber(evt.airshipsLaunched, 0))),
    eloRating: Math.max(100, prev.eloRating + delta),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
  };
  setNativeStorageItem(MINIGAME_SKYGARDEN_LOCAL_STATS_KEY, JSON.stringify(next));
  return next;
}

function normalizeSkygardenLeaderboardEntry(
  raw: unknown,
  fallbackRank: number,
): SkygardenLeaderboardEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const playerType = rec.playerType === 'guest' ? 'guest' : 'user';
  const eloRating = Math.max(100, Math.round(asNumber(rec.eloRating ?? rec.elo, 1200)));
  const matchesPlayed = Math.max(0, asNumber(rec.matchesPlayed ?? rec.gamesPlayed, 0));
  const wins = Math.max(0, asNumber(rec.wins, 0));
  return {
    rank: normalizeLeaderboardRank(rec.rank, fallbackRank),
    playerType,
    playerId: asString(rec.playerId || rec.id, `sg-${fallbackRank}`),
    displayName: asString(rec.displayName || rec.username, 'Nông Dân Mây'),
    username: asString(rec.username) || null,
    avatarUrl: asString(rec.avatarUrl) || null,
    eloRating,
    peakElo: Math.max(eloRating, Math.round(asNumber(rec.peakElo, eloRating))),
    matchesPlayed,
    wins,
    losses: Math.max(0, asNumber(rec.losses, Math.max(0, matchesPlayed - wins))),
    winRate: computeWinRate(wins, matchesPlayed, rec.winRate),
    prosperityScore: Math.max(0, asNumber(rec.prosperityScore ?? rec.bestProsperity ?? rec.score, 0)),
    gardenLevel: Math.max(1, asNumber(rec.gardenLevel ?? rec.level, 1)),
    totalHarvests: Math.max(0, asNumber(rec.totalHarvests, 0)),
    rareHarvests: Math.max(0, asNumber(rec.rareHarvests, 0)),
    hybridsBred: Math.max(0, asNumber(rec.hybridsBred, 0)),
    airshipsLaunched: Math.max(0, asNumber(rec.airshipsLaunched, 0)),
    currentStreak: Math.max(0, asNumber(rec.currentStreak, 0)),
    bestStreak: Math.max(0, asNumber(rec.bestStreak, 0)),
    rankTier: normalizeRankTier(rec.rankTier, eloRating),
    lastPlayedAt: asString(rec.lastPlayedAt) || null,
  };
}

function normalizeSkygardenHistoryItem(raw: unknown): SkygardenMatchHistoryItem | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = asString(rec.id || rec.matchId);
  if (!id) return null;
  const myRank = Math.max(
    1,
    Math.round(asNumber(rec.myPlacement ?? rec.myRank ?? rec.placement, 1)),
  );
  const won = typeof rec.won === 'boolean' ? rec.won : myRank === 1;
  return {
    id,
    roomCode: asString(rec.roomCode, id.slice(0, 6).toUpperCase()),
    mode: normalizeSkygardenMode(rec.mode),
    winnerName: asString(rec.winnerName, 'Nông Dân Mây'),
    durationSec: Math.max(0, asNumber(rec.durationSeconds ?? rec.durationSec, 0)),
    myRank,
    prosperityScore: Math.max(0, asNumber(rec.prosperityScore ?? rec.score, 0)),
    totalHarvests: Math.max(0, asNumber(rec.totalHarvests, 0)),
    rareHarvests: Math.max(0, asNumber(rec.rareHarvests, 0)),
    hybridsBred: Math.max(0, asNumber(rec.hybridsBred, 0)),
    airshipsLaunched: Math.max(0, asNumber(rec.airshipsLaunched, 0)),
    myEloDelta: Math.round(asNumber(rec.myEloDelta ?? rec.eloDelta, 0)),
    won,
    finishedAt: asString(rec.finishedAt || rec.createdAt, new Date().toISOString()),
  };
}

export function normalizeSkygardenRoom(raw: unknown): SkygardenRoomSummary | null {
  const root = asRecord(raw);
  if (!root) return null;
  const rec = asRecord(root.room) ?? root;
  const id = asString(rec.id || rec.roomId);
  const code = asString(rec.code || rec.roomCode);
  if (!id && !code) return null;

  const mode = normalizeSkygardenMode(rec.mode);
  const rawStatus = asString(rec.status);
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
  const maxPlayers = normalizeSkygardenMaxPlayers(rec.maxPlayers);
  const aiDifficulty = normalizeSkygardenAiDifficulty(rec.aiDifficulty ?? rec.botDifficulty);

  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: SkygardenRoomPlayerSummary[] = [];
  for (let i = 0; i < rawPlayers.length; i += 1) {
    const p = asRecord(rawPlayers[i]);
    if (!p) continue;
    const rawType = asString(p.playerType).toLowerCase();
    const isAi = asBoolean(p.isAi ?? p.isBot, rawType === 'ai' || rawType === 'bot');
    const playerType: 'user' | 'guest' | 'ai' = isAi
      ? 'ai'
      : rawType === 'guest'
        ? 'guest'
        : 'user';
    players.push({
      id: asString(p.id, `seat-${i}`),
      actorId: asString(p.actorId || p.playerId || p.id) || null,
      seatIndex: Math.max(0, asNumber(p.seatIndex, i)),
      playerType,
      playerId: asString(p.playerId) || null,
      displayName: asString(p.displayName, `Vườn #${i + 1}`),
      isAi,
      aiDifficulty: isAi ? normalizeSkygardenAiDifficulty(p.aiDifficulty ?? aiDifficulty) : undefined,
      isHost: asBoolean(p.isHost, i === 0),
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
    status,
    maxPlayers,
    aiDifficulty,
    hostPlayerId: asString(rec.hostActorId || rec.hostPlayerId),
    players,
    gameState: asRecord(rec.gameState ?? root.gameState ?? root.state),
    version: asNumber(rec.version, 1),
    createdAt: asString(rec.createdAt, now),
    updatedAt: asString(rec.updatedAt, now),
  };
}

export interface FetchSkygardenLeaderboardParams {
  filter?: SkygardenLeaderboardPlayerFilter;
  mode?: SkygardenLeaderboardModeFilter;
  sort?: SkygardenLeaderboardSort;
  search?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
  guestToken?: string | null;
}

export async function getSkygardenLeaderboard(
  params: FetchSkygardenLeaderboardParams = {},
): Promise<SkygardenLeaderboardResponse> {
  'background only';
  const filter = params.filter ?? 'all';
  const mode = params.mode ?? 'all';
  const sort = params.sort ?? 'elo';
  const search = params.search?.trim().slice(0, 40) ?? '';
  const limit = Math.max(1, Math.min(50, params.limit ?? 20));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));
  const parts = [`limit=${limit}`];
  if (filter !== 'all') parts.push(`filter=${encodeURIComponent(filter)}`);
  if (mode !== 'all') parts.push(`mode=${encodeURIComponent(mode)}`);
  if (sort !== 'elo') parts.push(`sort=${encodeURIComponent(sort)}`);
  if (search) parts.push(`search=${encodeURIComponent(search)}`);
  if (offset > 0) parts.push(`offset=${offset}`);

  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/skygarden/leaderboard?${parts.join('&')}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 10_000,
    },
  );
  const rec = asRecord(raw);
  const rawEntries = Array.isArray(rec?.entries) ? rec.entries : [];
  const entries = rawEntries
    .map((item, idx) => normalizeSkygardenLeaderboardEntry(item, offset + idx + 1))
    .filter((item): item is SkygardenLeaderboardEntry => item !== null);
  const myEntry = rec?.myEntry ? normalizeSkygardenLeaderboardEntry(rec.myEntry, 0) : null;
  return {
    entries,
    total: asNumber(rec?.total, entries.length),
    myEntry,
    filter,
    mode,
    sort,
    search,
    limit,
    offset,
  };
}

export async function getSkygardenHistory(
  params: { limit?: number; authToken?: string | null; guestToken?: string | null } = {},
): Promise<SkygardenMatchHistoryItem[]> {
  'background only';
  const limit = Math.max(1, Math.min(30, params.limit ?? 8));
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/skygarden/history?limit=${limit}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 8_000,
    },
  );
  const rec = asRecord(raw);
  const list = Array.isArray(rec?.matches)
    ? rec.matches
    : Array.isArray(rec?.items)
      ? rec.items
      : Array.isArray(rec?.history)
        ? rec.history
        : Array.isArray(raw)
          ? raw
          : [];
  return list
    .map((item) => normalizeSkygardenHistoryItem(item))
    .filter((item): item is SkygardenMatchHistoryItem => item !== null);
}

export async function listSkygardenRooms(
  authToken?: string | null,
  guestToken?: string | null,
): Promise<SkygardenRoomSummary[]> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/skygarden/rooms`, {
    method: 'GET',
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const list = Array.isArray(rec?.rooms) ? rec.rooms : Array.isArray(raw) ? raw : [];
  return list
    .map((item) => normalizeSkygardenRoom(item))
    .filter((item): item is SkygardenRoomSummary => item !== null);
}

async function skygardenRoomRequest(
  suffix: string,
  method: 'GET' | 'POST',
  body: Record<string, unknown> | undefined,
  authToken: string | null | undefined,
  guestToken: string | null | undefined,
  timeoutMs: number,
  errorLabel: string,
): Promise<SkygardenRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/skygarden/rooms${suffix}`, {
    method,
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    ...(body ? { body } : {}),
    timeoutMs,
  });
  const room = normalizeSkygardenRoom(raw);
  if (!room) throw new Error(errorLabel);
  return room;
}

export async function createSkygardenRoom(
  payload: CreateSkygardenRoomPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<SkygardenRoomSummary> {
  const reqAi = payload.aiCount ?? 0;
  return skygardenRoomRequest(
    '',
    'POST',
    {
      ...(payload.name?.trim() ? { name: payload.name.trim() } : {}),
      ...(payload.isPrivate !== undefined ? { isPrivate: payload.isPrivate } : {}),
      ...(payload.password?.trim() ? { password: payload.password.trim() } : {}),
      mode: payload.mode,
      maxPlayers: payload.maxPlayers,
      isSoloAi: Boolean(payload.isSoloAi),
      botFill: payload.botFill ?? true,
      requestedAi: reqAi,
      aiCount: reqAi,
      aiDifficulty: payload.aiDifficulty,
    },
    authToken,
    guestToken,
    10_000,
    'Failed to create Skygarden room',
  );
}

export async function getSkygardenRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<SkygardenRoomSummary> {
  return skygardenRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}`,
    'GET',
    undefined,
    authToken,
    guestToken,
    8_000,
    'Skygarden room not found',
  );
}

export async function joinSkygardenRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
  password?: string,
): Promise<SkygardenRoomSummary> {
  const trimmedPass = password?.trim();
  return skygardenRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/join`,
    'POST',
    trimmedPass ? { password: trimmedPass } : {},
    authToken,
    guestToken,
    8_000,
    'Failed to join Skygarden room',
  );
}

export async function leaveSkygardenRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  try {
    await apiRequest<unknown>(
      `${API_ENDPOINTS.MINIGAMES}/skygarden/rooms/${encodeURIComponent(roomIdOrCode.trim())}/leave`,
      {
        method: 'POST',
        token: authToken,
        headers: buildIdentityHeaders(guestToken),
        body: {},
        timeoutMs: 6_000,
      },
    );
  } catch {
    // Non-fatal leave cleanup
  }
}

export async function updateSkygardenRoomConfig(
  roomIdOrCode: string,
  payload: {
    name?: string;
    isPrivate?: boolean;
    password?: string;
    clearPassword?: boolean;
    mode?: SkygardenGameMode;
    maxPlayers?: SkygardenPlayerCount;
    aiDifficulty?: SkygardenAiDifficulty;
    ready?: boolean;
  },
  authToken?: string | null,
  guestToken?: string | null,
): Promise<SkygardenRoomSummary> {
  return skygardenRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/config`,
    'POST',
    payload as Record<string, unknown>,
    authToken,
    guestToken,
    8_000,
    'Failed to update Skygarden room config',
  );
}

export async function startSkygardenRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
  fillWithAi = true,
): Promise<SkygardenRoomSummary> {
  return skygardenRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/start`,
    'POST',
    { fillBots: fillWithAi, fillWithAi, fillWithBots: fillWithAi, botFill: fillWithAi },
    authToken,
    guestToken,
    10_000,
    'Failed to start Skygarden room',
  );
}

export async function deleteSkygardenRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/skygarden/rooms/${encodeURIComponent(roomIdOrCode.trim())}`,
    {
      method: 'DELETE',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      timeoutMs: 8_000,
    },
  );
}

export function openSkygardenOverlay(
  payload: Omit<OpenSkygardenOverlayPayload, 'apiBaseUrl'> & { apiBaseUrl?: string },
): Promise<{ ok: boolean; error?: string }> {
  'background only';
  return new Promise((resolve) => {
    try {
      const nm = getNativeModulesRuntime();
      if (!nm?.bridge?.call) {
        resolve({ ok: false, error: 'overlay_unavailable' });
        return;
      }
      const fullPayload: OpenSkygardenOverlayPayload = {
        ...payload,
        apiBaseUrl: payload.apiBaseUrl || getApiBaseUrl(),
      };
      nm.bridge.call(
        'minigame.openSkygarden',
        fullPayload as unknown as Record<string, unknown>,
        (res?: unknown) => {
          const rec = asRecord(res);
          resolve({
            ok: rec?.ok !== false,
            error: typeof rec?.error === 'string' ? rec.error : undefined,
          });
        },
      );
    } catch {
      resolve({ ok: false, error: 'overlay_call_failed' });
    }
  });
}
