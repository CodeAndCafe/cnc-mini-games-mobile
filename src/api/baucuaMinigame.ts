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

export const BAUCUA_MIN_PLAYERS = 2;
export const BAUCUA_MAX_PLAYERS = 8;

export type BauCuaGameMode = 'classic_tet' | 'festival_chaos' | 'dealer_duel';
export type BauCuaAiDifficulty = 'easy' | 'medium' | 'hard';
export type BauCuaPlayerCount = 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type BauCuaLeaderboardPlayerFilter = 'all' | 'member' | 'guest';
export type BauCuaLeaderboardModeFilter = 'all' | BauCuaGameMode;
export type BauCuaLeaderboardSort =
  | 'elo'
  | 'wins'
  | 'best_coins'
  | 'total_profit'
  | 'triple_hits'
  | 'jackpots_won'
  | 'best_streak';

export interface BauCuaModeOption {
  id: BauCuaGameMode;
  nameVi: string;
  tagVi: string;
  descVi: string;
  rounds: number;
  startingCoins: number;
  accent: string;
}

export const BAUCUA_MODE_OPTIONS: readonly BauCuaModeOption[] = [
  {
    id: 'classic_tet',
    nameVi: 'Tết Truyền Thống',
    tagVi: '8 Ván · Chuẩn',
    descVi: '8 ván cổ điển, vốn 1.000 Xu, có Linh Vật May Mắn x2 và thưởng Tam Bảo +2x.',
    rounds: 8,
    startingCoins: 1000,
    accent: '#b91c1c',
  },
  {
    id: 'festival_chaos',
    nameVi: 'Lễ Hội Nổ Hũ',
    tagVi: '10 Ván · Hũ Nổ',
    descVi: '10 ván sôi động: Hũ Nổ Lì Xì, 3 Thẻ Phép Tết, Mưa Lì Xì, Xúc Xắc Vàng & Siêu Chung Kết!',
    rounds: 10,
    startingCoins: 1200,
    accent: '#ca8a04',
  },
  {
    id: 'dealer_duel',
    nameVi: 'Làm Cái Tranh Tài',
    tagVi: '6 Ván · Xoay Cái',
    descVi: '6 ván đấu trí: mỗi vòng xoay lượt Làm Cái thu lời cả bàn, có 3 Thẻ Phép Tết.',
    rounds: 6,
    startingCoins: 1500,
    accent: '#7c3aed',
  },
];

export interface BauCuaLeaderboardEntry {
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
  classicWins: number;
  festivalWins: number;
  dealerDuelWins: number;
  bestCoins: number;
  totalProfit: number;
  tripleHits: number;
  jackpotsWon: number;
  dealerWins: number;
  currentStreak: number;
  bestStreak: number;
  rankTier: RankTierInfo;
  lastPlayedAt?: string | null;
}

export interface BauCuaLeaderboardResponse {
  entries: BauCuaLeaderboardEntry[];
  total: number;
  myEntry: BauCuaLeaderboardEntry | null;
  filter: BauCuaLeaderboardPlayerFilter;
  mode: BauCuaLeaderboardModeFilter;
  sort: BauCuaLeaderboardSort;
  search: string;
  limit: number;
  offset: number;
}

export interface BauCuaMatchHistoryItem {
  id: string;
  roomCode: string;
  mode: BauCuaGameMode;
  winnerName: string;
  roundsPlayed: number;
  durationSec: number;
  myRank: number;
  finalCoins: number;
  netProfit: number;
  tripleHits: number;
  jackpotsWon: number;
  myEloDelta: number;
  won: boolean;
  finishedAt: string;
}

export interface BauCuaRoomPlayerSummary {
  id: string;
  actorId?: string | null;
  seatIndex: number;
  playerType: 'user' | 'guest' | 'ai';
  playerId: string | null;
  displayName: string;
  isAi: boolean;
  aiDifficulty?: BauCuaAiDifficulty;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface BauCuaRoomSummary {
  id: string;
  code: string;
  name?: string;
  isPrivate?: boolean;
  hasPassword?: boolean;
  mode: BauCuaGameMode;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: BauCuaPlayerCount;
  aiDifficulty: BauCuaAiDifficulty;
  hostPlayerId: string;
  players: BauCuaRoomPlayerSummary[];
  gameState: Record<string, unknown> | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBauCuaRoomPayload {
  name?: string;
  isPrivate?: boolean;
  password?: string;
  mode: BauCuaGameMode;
  maxPlayers: BauCuaPlayerCount;
  isSoloAi?: boolean;
  botFill?: boolean;
  aiCount?: number;
  aiDifficulty: BauCuaAiDifficulty;
}

export interface OpenBauCuaOverlayPayload {
  mode: BauCuaGameMode;
  maxPlayers: BauCuaPlayerCount;
  aiDifficulty: BauCuaAiDifficulty;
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

export interface BauCuaScoreUpdatedEvent {
  game: 'baucua';
  mode?: BauCuaGameMode;
  won?: boolean;
  myRank?: number;
  coins?: number;
  netProfit?: number;
  tripleHits?: number;
  jackpotsWon?: number;
  dealerWins?: number;
  eloDelta?: number;
  isOfflineLocal?: boolean;
}

export interface LocalBauCuaStats {
  matchesPlayed: number;
  wins: number;
  bestCoins: number;
  totalProfit: number;
  tripleHits: number;
  jackpotsWon: number;
  dealerWins: number;
  eloRating: number;
  currentStreak: number;
  bestStreak: number;
}

export const MINIGAME_BAUCUA_LOCAL_STATS_KEY = 'minigame_baucua_local_stats_v1';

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

export function normalizeBauCuaMode(raw: unknown): BauCuaGameMode {
  const s = asString(raw).toLowerCase();
  if (s === 'classic_tet' || s === 'dealer_duel') return s;
  return 'festival_chaos';
}

export function normalizeBauCuaAiDifficulty(raw: unknown): BauCuaAiDifficulty {
  const s = asString(raw).toLowerCase();
  if (s === 'easy' || s === 'hard') return s;
  return 'medium';
}

export function normalizeBauCuaMaxPlayers(raw: unknown): BauCuaPlayerCount {
  const n = Math.round(asNumber(raw, 4));
  return Math.max(BAUCUA_MIN_PLAYERS, Math.min(BAUCUA_MAX_PLAYERS, n)) as BauCuaPlayerCount;
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effective && effective.trim().length > 0) {
    headers['X-Guest-Token'] = effective.trim();
  }
  return headers;
}

function defaultLocalBauCuaStats(): LocalBauCuaStats {
  return {
    matchesPlayed: 0,
    wins: 0,
    bestCoins: 0,
    totalProfit: 0,
    tripleHits: 0,
    jackpotsWon: 0,
    dealerWins: 0,
    eloRating: 1200,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function readLocalBauCuaStats(): LocalBauCuaStats {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_BAUCUA_LOCAL_STATS_KEY);
  if (!raw) return defaultLocalBauCuaStats();
  try {
    const rec = asRecord(JSON.parse(raw));
    return {
      matchesPlayed: asNumber(rec?.matchesPlayed, 0),
      wins: asNumber(rec?.wins, 0),
      bestCoins: asNumber(rec?.bestCoins, 0),
      totalProfit: asNumber(rec?.totalProfit, 0),
      tripleHits: asNumber(rec?.tripleHits, 0),
      jackpotsWon: asNumber(rec?.jackpotsWon, 0),
      dealerWins: asNumber(rec?.dealerWins, 0),
      eloRating: asNumber(rec?.eloRating, 1200),
      currentStreak: asNumber(rec?.currentStreak, 0),
      bestStreak: asNumber(rec?.bestStreak, 0),
    };
  } catch {
    return defaultLocalBauCuaStats();
  }
}

export function recordLocalBauCuaResult(evt: BauCuaScoreUpdatedEvent): LocalBauCuaStats {
  'background only';
  const prev = readLocalBauCuaStats();
  const won = Boolean(evt.won);
  const delta =
    typeof evt.eloDelta === 'number' && Number.isFinite(evt.eloDelta)
      ? Math.round(evt.eloDelta)
      : won
        ? 22
        : -12;
  const nextStreak = won ? prev.currentStreak + 1 : 0;
  const coins = Math.max(0, Math.round(asNumber(evt.coins, 0)));
  const netProfit = Math.round(asNumber(evt.netProfit, 0));
  const next: LocalBauCuaStats = {
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    bestCoins: Math.max(prev.bestCoins, coins),
    totalProfit: prev.totalProfit + netProfit,
    tripleHits: prev.tripleHits + Math.max(0, Math.round(asNumber(evt.tripleHits, 0))),
    jackpotsWon: prev.jackpotsWon + Math.max(0, Math.round(asNumber(evt.jackpotsWon, 0))),
    dealerWins: prev.dealerWins + Math.max(0, Math.round(asNumber(evt.dealerWins, 0))),
    eloRating: Math.max(100, prev.eloRating + delta),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
  };
  setNativeStorageItem(MINIGAME_BAUCUA_LOCAL_STATS_KEY, JSON.stringify(next));
  return next;
}

function normalizeBauCuaLeaderboardEntry(
  raw: unknown,
  fallbackRank: number,
): BauCuaLeaderboardEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const playerType = rec.playerType === 'guest' ? 'guest' : 'user';
  const eloRating = Math.max(100, Math.round(asNumber(rec.eloRating ?? rec.elo, 1200)));
  const matchesPlayed = Math.max(0, asNumber(rec.matchesPlayed ?? rec.gamesPlayed, 0));
  const wins = Math.max(0, asNumber(rec.wins, 0));
  return {
    rank: normalizeLeaderboardRank(rec.rank, fallbackRank),
    playerType,
    playerId: asString(rec.playerId || rec.id, `bc-${fallbackRank}`),
    displayName: asString(rec.displayName || rec.username, 'Cao Thủ Bầu Cua'),
    username: asString(rec.username) || null,
    avatarUrl: asString(rec.avatarUrl) || null,
    eloRating,
    peakElo: Math.max(eloRating, Math.round(asNumber(rec.peakElo, eloRating))),
    matchesPlayed,
    wins,
    losses: Math.max(0, asNumber(rec.losses, Math.max(0, matchesPlayed - wins))),
    winRate: computeWinRate(wins, matchesPlayed, rec.winRate),
    classicWins: Math.max(0, asNumber(rec.classicWins, 0)),
    festivalWins: Math.max(0, asNumber(rec.festivalWins, 0)),
    dealerDuelWins: Math.max(0, asNumber(rec.dealerDuelWins, 0)),
    bestCoins: Math.max(0, asNumber(rec.bestCoins, 0)),
    totalProfit: Math.round(asNumber(rec.totalProfit, 0)),
    tripleHits: Math.max(0, asNumber(rec.tripleHits, 0)),
    jackpotsWon: Math.max(0, asNumber(rec.jackpotsWon, 0)),
    dealerWins: Math.max(0, asNumber(rec.dealerWins, 0)),
    currentStreak: Math.max(0, asNumber(rec.currentStreak, 0)),
    bestStreak: Math.max(0, asNumber(rec.bestStreak, 0)),
    rankTier: normalizeRankTier(rec.rankTier, eloRating),
    lastPlayedAt: asString(rec.lastPlayedAt) || null,
  };
}

function normalizeBauCuaHistoryItem(raw: unknown): BauCuaMatchHistoryItem | null {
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
    mode: normalizeBauCuaMode(rec.mode),
    winnerName: asString(rec.winnerName, 'Cao Thủ Bầu Cua'),
    roundsPlayed: Math.max(1, asNumber(rec.roundsPlayed ?? rec.totalRounds, 8)),
    durationSec: Math.max(0, asNumber(rec.durationSeconds ?? rec.durationSec, 0)),
    myRank,
    finalCoins: Math.max(0, asNumber(rec.finalCoins ?? rec.coins, 0)),
    netProfit: Math.round(asNumber(rec.netProfit, 0)),
    tripleHits: Math.max(0, asNumber(rec.tripleHits, 0)),
    jackpotsWon: Math.max(0, asNumber(rec.jackpotsWon, 0)),
    myEloDelta: Math.round(asNumber(rec.myEloDelta ?? rec.eloDelta, 0)),
    won,
    finishedAt: asString(rec.finishedAt || rec.createdAt, new Date().toISOString()),
  };
}

export function normalizeBauCuaRoom(raw: unknown): BauCuaRoomSummary | null {
  const root = asRecord(raw);
  if (!root) return null;
  const rec = asRecord(root.room) ?? root;
  const id = asString(rec.id || rec.roomId);
  const code = asString(rec.code || rec.roomCode);
  if (!id && !code) return null;

  const mode = normalizeBauCuaMode(rec.mode);
  const rawStatus = asString(rec.status);
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
  const maxPlayers = normalizeBauCuaMaxPlayers(rec.maxPlayers);
  const aiDifficulty = normalizeBauCuaAiDifficulty(rec.aiDifficulty ?? rec.botDifficulty);

  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: BauCuaRoomPlayerSummary[] = [];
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
      displayName: asString(p.displayName, `Ghế ${i + 1}`),
      isAi,
      aiDifficulty: isAi ? normalizeBauCuaAiDifficulty(p.aiDifficulty ?? aiDifficulty) : undefined,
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

export interface FetchBauCuaLeaderboardParams {
  filter?: BauCuaLeaderboardPlayerFilter;
  mode?: BauCuaLeaderboardModeFilter;
  sort?: BauCuaLeaderboardSort;
  search?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
  guestToken?: string | null;
}

export async function getBauCuaLeaderboard(
  params: FetchBauCuaLeaderboardParams = {},
): Promise<BauCuaLeaderboardResponse> {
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
    `${API_ENDPOINTS.MINIGAMES}/baucua/leaderboard?${parts.join('&')}`,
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
    .map((item, idx) => normalizeBauCuaLeaderboardEntry(item, offset + idx + 1))
    .filter((item): item is BauCuaLeaderboardEntry => item !== null);
  const myEntry = rec?.myEntry ? normalizeBauCuaLeaderboardEntry(rec.myEntry, 0) : null;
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

export async function getBauCuaHistory(
  params: { limit?: number; authToken?: string | null; guestToken?: string | null } = {},
): Promise<BauCuaMatchHistoryItem[]> {
  'background only';
  const limit = Math.max(1, Math.min(30, params.limit ?? 8));
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/baucua/history?limit=${limit}`,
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
    .map((item) => normalizeBauCuaHistoryItem(item))
    .filter((item): item is BauCuaMatchHistoryItem => item !== null);
}

export async function listBauCuaRooms(
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BauCuaRoomSummary[]> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/baucua/rooms`, {
    method: 'GET',
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const list = Array.isArray(rec?.rooms) ? rec.rooms : Array.isArray(raw) ? raw : [];
  return list
    .map((item) => normalizeBauCuaRoom(item))
    .filter((item): item is BauCuaRoomSummary => item !== null);
}

async function baucuaRoomRequest(
  suffix: string,
  method: 'GET' | 'POST',
  body: Record<string, unknown> | undefined,
  authToken: string | null | undefined,
  guestToken: string | null | undefined,
  timeoutMs: number,
  errorLabel: string,
): Promise<BauCuaRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/baucua/rooms${suffix}`, {
    method,
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    ...(body ? { body } : {}),
    timeoutMs,
  });
  const room = normalizeBauCuaRoom(raw);
  if (!room) throw new Error(errorLabel);
  return room;
}

export async function createBauCuaRoom(
  payload: CreateBauCuaRoomPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BauCuaRoomSummary> {
  const reqAi = payload.aiCount ?? 0;
  return baucuaRoomRequest(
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
    'Failed to create Bau Cua room',
  );
}

export async function getBauCuaRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BauCuaRoomSummary> {
  return baucuaRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}`,
    'GET',
    undefined,
    authToken,
    guestToken,
    8_000,
    'Bau Cua room not found',
  );
}

export async function joinBauCuaRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
  password?: string,
): Promise<BauCuaRoomSummary> {
  const trimmedPass = password?.trim();
  return baucuaRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/join`,
    'POST',
    trimmedPass ? { password: trimmedPass } : {},
    authToken,
    guestToken,
    8_000,
    'Failed to join Bau Cua room',
  );
}

export async function leaveBauCuaRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  try {
    await apiRequest<unknown>(
      `${API_ENDPOINTS.MINIGAMES}/baucua/rooms/${encodeURIComponent(roomIdOrCode.trim())}/leave`,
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

export async function updateBauCuaRoomConfig(
  roomIdOrCode: string,
  payload: {
    name?: string;
    isPrivate?: boolean;
    password?: string;
    clearPassword?: boolean;
    mode?: BauCuaGameMode;
    maxPlayers?: BauCuaPlayerCount;
    aiDifficulty?: BauCuaAiDifficulty;
    ready?: boolean;
  },
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BauCuaRoomSummary> {
  return baucuaRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/config`,
    'POST',
    payload as Record<string, unknown>,
    authToken,
    guestToken,
    8_000,
    'Failed to update Bau Cua room config',
  );
}

export async function startBauCuaRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
  fillWithAi = true,
): Promise<BauCuaRoomSummary> {
  return baucuaRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/start`,
    'POST',
    { fillWithAi, fillWithBots: fillWithAi, botFill: fillWithAi },
    authToken,
    guestToken,
    10_000,
    'Failed to start Bau Cua room',
  );
}

export async function deleteBauCuaRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/baucua/rooms/${encodeURIComponent(roomIdOrCode.trim())}`,
    {
      method: 'DELETE',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      timeoutMs: 8_000,
    },
  );
}

export function openBauCuaOverlay(
  payload: Omit<OpenBauCuaOverlayPayload, 'apiBaseUrl'> & { apiBaseUrl?: string },
): Promise<{ ok: boolean; error?: string }> {
  'background only';
  return new Promise((resolve) => {
    try {
      const nm = getNativeModulesRuntime();
      if (!nm?.bridge?.call) {
        resolve({ ok: false, error: 'overlay_unavailable' });
        return;
      }
      const fullPayload: OpenBauCuaOverlayPayload = {
        ...payload,
        apiBaseUrl: payload.apiBaseUrl || getApiBaseUrl(),
      };
      nm.bridge.call(
        'minigame.openBauCua',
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
