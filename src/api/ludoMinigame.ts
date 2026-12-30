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

export type LudoGameMode = 'classic_vn' | 'turbo_arcade';
export type LudoBoardTheme = 'royal_wood' | 'jade_cafe' | 'sakura_festival' | 'neon_arcade';
export type LudoCameraMode = '3d' | '2.5d' | '2d';
export type LudoSeatColor = 'red' | 'yellow' | 'green' | 'blue';
export type LudoAiDifficulty = 'easy' | 'medium' | 'hard';
export type LudoPlayerCount = 2 | 3 | 4;
export type LudoLeaderboardPlayerFilter = 'all' | 'member' | 'guest';
export type LudoLeaderboardModeFilter = 'all' | 'classic_vn' | 'turbo_arcade';
export type LudoLeaderboardSort =
  | 'elo'
  | 'wins'
  | 'captures'
  | 'horses'
  | 'best_score'
  | 'best_streak';

export interface LudoModeOption {
  id: LudoGameMode;
  nameVi: string;
  tagVi: string;
  descVi: string;
  accent: string;
}

export interface LudoThemeOption {
  id: LudoBoardTheme;
  nameVi: string;
  tagVi: string;
  accent: string;
}

export interface LudoLeaderboardEntry {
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
  classicVnWins: number;
  turboArcadeWins: number;
  totalCaptures: number;
  totalHorsesFinished: number;
  bestScore: number;
  currentStreak: number;
  bestStreak: number;
  rankTier: RankTierInfo;
  lastPlayedAt?: string | null;
}

export interface LudoLeaderboardResponse {
  entries: LudoLeaderboardEntry[];
  total: number;
  myEntry: LudoLeaderboardEntry | null;
  filter: LudoLeaderboardPlayerFilter;
  mode: LudoLeaderboardModeFilter;
  sort: LudoLeaderboardSort;
  search: string;
  limit: number;
  offset: number;
}

export interface LudoMatchHistoryItem {
  id: string;
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  winnerName: string;
  totalTurns: number;
  totalCaptures: number;
  durationSec: number;
  myRank: number;
  horsesFinished: number;
  captures: number;
  timesCaptured: number;
  doubleRolls: number;
  score: number;
  myEloDelta: number;
  won: boolean;
  finishedAt: string;
}

export interface LudoRoomPlayerSummary {
  id: string;
  actorId?: string | null;
  seatIndex: number;
  seatColor: LudoSeatColor;
  playerType: 'user' | 'guest' | 'ai';
  playerId: string | null;
  displayName: string;
  isAi: boolean;
  aiDifficulty?: LudoAiDifficulty;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface LudoRoomSummary {
  id: string;
  code: string;
  name?: string;
  isPrivate?: boolean;
  hasPassword?: boolean;
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: LudoPlayerCount;
  aiDifficulty: LudoAiDifficulty;
  hostPlayerId: string;
  players: LudoRoomPlayerSummary[];
  gameState: Record<string, unknown> | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLudoRoomPayload {
  name?: string;
  isPrivate?: boolean;
  password?: string;
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  maxPlayers: LudoPlayerCount;
  isSoloAi?: boolean;
  aiCount?: number;
  aiDifficulty: LudoAiDifficulty;
}

export interface OpenLudoOverlayPayload {
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  cameraMode?: LudoCameraMode;
  maxPlayers: LudoPlayerCount;
  aiDifficulty: LudoAiDifficulty;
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

export interface LudoScoreUpdatedEvent {
  game: 'ludo';
  mode?: LudoGameMode;
  boardTheme?: LudoBoardTheme;
  won?: boolean;
  isDraw?: boolean;
  myRank?: number;
  score?: number;
  eloDelta?: number;
  horsesFinished?: number;
  captures?: number;
  timesCaptured?: number;
  doubleRolls?: number;
  totalTurns?: number;
  isOfflineLocal?: boolean;
}

export interface LocalLudoStats {
  matchesPlayed: number;
  wins: number;
  totalCaptures: number;
  totalHorsesFinished: number;
  bestScore: number;
  eloRating: number;
  currentStreak: number;
  bestStreak: number;
}

export const MINIGAME_LUDO_LOCAL_STATS_KEY = 'cnc_minigame_ludo_stats';

export const LUDO_MODE_OPTIONS: ReadonlyArray<LudoModeOption> = [
  {
    id: 'classic_vn',
    nameVi: 'Truyền Thống VN',
    tagVi: '2 Xúc Xắc',
    descVi: 'Chỉ đổ tiếp khi ra Đôi hoặc 1-6, cản ngựa, đá đúng 1 viên, dừng cửa chuồng & leo bậc từng nấc 6-5-4-3.',
    accent: '#059669',
  },
  {
    id: 'turbo_arcade',
    nameVi: 'Turbo Siêu Tốc',
    tagVi: '1 Xúc Xắc + Ô Đặc Biệt',
    descVi: 'Ra chuồng bằng 1 hoặc 6, thêm ô Tăng Tốc +3 bước & ô Bí Ẩn Khiên / Thưởng Lượt.',
    accent: '#8b5cf6',
  },
];

export const LUDO_THEME_OPTIONS: ReadonlyArray<LudoThemeOption> = [
  { id: 'royal_wood', nameVi: 'Gỗ Hoàng Gia', tagVi: 'Cổ điển', accent: '#b45309' },
  { id: 'jade_cafe', nameVi: 'Ngọc Bích CNC', tagVi: 'Thanh lịch', accent: '#059669' },
  { id: 'sakura_festival', nameVi: 'Lễ Hội Anh Đào', tagVi: 'Rực rỡ', accent: '#db2777' },
  { id: 'neon_arcade', nameVi: 'Neon Đêm Đô Thị', tagVi: 'Cyber HD', accent: '#7c3aed' },
];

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

export function normalizeLudoMode(raw: unknown): LudoGameMode {
  return asString(raw).toLowerCase() === 'turbo_arcade' ? 'turbo_arcade' : 'classic_vn';
}

export function normalizeLudoTheme(raw: unknown): LudoBoardTheme {
  const s = asString(raw).toLowerCase();
  if (s === 'jade_cafe' || s === 'sakura_festival' || s === 'neon_arcade') return s;
  return 'royal_wood';
}

export function normalizeLudoSeatColor(raw: unknown, seatIndex = 0): LudoSeatColor {
  const s = asString(raw).toLowerCase();
  if (s === 'red' || s === 'blue' || s === 'yellow' || s === 'green') return s;
  const defaults: LudoSeatColor[] = ['red', 'blue', 'yellow', 'green'];
  return defaults[Math.abs(seatIndex) % 4];
}

export function normalizeLudoAiDifficulty(raw: unknown): LudoAiDifficulty {
  const s = asString(raw).toLowerCase();
  if (s === 'easy' || s === 'hard') return s;
  return 'medium';
}

export function normalizeLudoMaxPlayers(raw: unknown): LudoPlayerCount {
  const n = Math.round(asNumber(raw, 4));
  if (n <= 2) return 2;
  if (n === 3) return 3;
  return 4;
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effective && effective.trim().length > 0) {
    headers['X-Guest-Token'] = effective.trim();
  }
  return headers;
}

function defaultLocalLudoStats(): LocalLudoStats {
  return {
    matchesPlayed: 0,
    wins: 0,
    totalCaptures: 0,
    totalHorsesFinished: 0,
    bestScore: 0,
    eloRating: 1200,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function readLocalLudoStats(): LocalLudoStats {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_LUDO_LOCAL_STATS_KEY);
  if (!raw) return defaultLocalLudoStats();
  try {
    const rec = asRecord(JSON.parse(raw));
    return {
      matchesPlayed: Math.max(0, asNumber(rec?.matchesPlayed, 0)),
      wins: Math.max(0, asNumber(rec?.wins, 0)),
      totalCaptures: Math.max(0, asNumber(rec?.totalCaptures, 0)),
      totalHorsesFinished: Math.max(0, asNumber(rec?.totalHorsesFinished, 0)),
      bestScore: Math.max(0, asNumber(rec?.bestScore, 0)),
      eloRating: Math.max(100, asNumber(rec?.eloRating, 1200)),
      currentStreak: Math.max(0, asNumber(rec?.currentStreak, 0)),
      bestStreak: Math.max(0, asNumber(rec?.bestStreak, 0)),
    };
  } catch {
    return defaultLocalLudoStats();
  }
}

export function recordLocalLudoResult(evt: Partial<LudoScoreUpdatedEvent>): LocalLudoStats {
  'background only';
  const prev = readLocalLudoStats();
  const won = Boolean(evt.won);
  const delta =
    typeof evt.eloDelta === 'number' && Number.isFinite(evt.eloDelta)
      ? Math.round(evt.eloDelta)
      : won
        ? 18
        : -8;
  const score = Math.max(0, Math.round(asNumber(evt.score, 0)));
  const captures = Math.max(0, Math.round(asNumber(evt.captures, 0)));
  const horsesFinished = Math.max(0, Math.min(4, Math.round(asNumber(evt.horsesFinished, 0))));
  const nextStreak = won ? prev.currentStreak + 1 : 0;
  const next: LocalLudoStats = {
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    totalCaptures: prev.totalCaptures + captures,
    totalHorsesFinished: prev.totalHorsesFinished + horsesFinished,
    bestScore: Math.max(prev.bestScore, score),
    eloRating: Math.max(100, prev.eloRating + delta),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
  };
  setNativeStorageItem(MINIGAME_LUDO_LOCAL_STATS_KEY, JSON.stringify(next));
  return next;
}

function normalizeLudoLeaderboardEntry(
  raw: unknown,
  fallbackRank: number,
): LudoLeaderboardEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const playerType = rec.playerType === 'guest' ? 'guest' : 'user';
  const eloRating = Math.max(100, Math.round(asNumber(rec.eloRating ?? rec.elo, 1200)));
  const matchesPlayed = Math.max(0, asNumber(rec.matchesPlayed ?? rec.gamesPlayed, 0));
  const wins = Math.max(0, asNumber(rec.wins, 0));
  return {
    rank: normalizeLeaderboardRank(rec.rank, fallbackRank),
    playerType,
    playerId: asString(rec.playerId || rec.id, `p-${fallbackRank}`),
    displayName: asString(rec.displayName || rec.username, 'Kỵ Sĩ Cá Ngựa'),
    username: asString(rec.username) || null,
    avatarUrl: asString(rec.avatarUrl) || null,
    eloRating,
    peakElo: Math.max(eloRating, Math.round(asNumber(rec.peakElo, eloRating))),
    matchesPlayed,
    wins,
    losses: Math.max(0, asNumber(rec.losses, Math.max(0, matchesPlayed - wins))),
    winRate: computeWinRate(wins, matchesPlayed, rec.winRate),
    classicVnWins: Math.max(0, asNumber(rec.classicVnWins, 0)),
    turboArcadeWins: Math.max(0, asNumber(rec.turboArcadeWins, 0)),
    totalCaptures: Math.max(0, asNumber(rec.totalCaptures, 0)),
    totalHorsesFinished: Math.max(0, asNumber(rec.totalHorsesFinished, 0)),
    bestScore: Math.max(0, asNumber(rec.bestScore, 0)),
    currentStreak: Math.max(0, asNumber(rec.currentStreak, 0)),
    bestStreak: Math.max(0, asNumber(rec.bestStreak, 0)),
    rankTier: normalizeRankTier(rec.rankTier, eloRating),
    lastPlayedAt: asString(rec.lastPlayedAt) || null,
  };
}

function normalizeLudoHistoryItem(raw: unknown): LudoMatchHistoryItem | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = asString(rec.id || rec.matchId);
  if (!id) return null;
  const myRank = Math.max(1, asNumber(rec.myRank ?? rec.placement, 1));
  const won = typeof rec.won === 'boolean' ? rec.won : myRank === 1;
  return {
    id,
    mode: normalizeLudoMode(rec.mode),
    boardTheme: normalizeLudoTheme(rec.boardTheme),
    winnerName: asString(rec.winnerName, 'Kỵ Sĩ Cá Ngựa'),
    totalTurns: Math.max(0, asNumber(rec.totalTurns, 0)),
    totalCaptures: Math.max(0, asNumber(rec.totalCaptures, 0)),
    durationSec: Math.max(0, asNumber(rec.durationSec, 0)),
    myRank,
    horsesFinished: Math.max(0, Math.min(4, asNumber(rec.horsesFinished, 0))),
    captures: Math.max(0, asNumber(rec.captures, 0)),
    timesCaptured: Math.max(0, asNumber(rec.timesCaptured, 0)),
    doubleRolls: Math.max(0, asNumber(rec.doubleRolls, 0)),
    score: Math.max(0, asNumber(rec.score, 0)),
    myEloDelta: asNumber(rec.myEloDelta ?? rec.eloDelta, 0),
    won,
    finishedAt: asString(rec.finishedAt || rec.createdAt, new Date().toISOString()),
  };
}

export function normalizeLudoRoom(raw: unknown): LudoRoomSummary | null {
  const root = asRecord(raw);
  if (!root) return null;
  const rec = asRecord(root.room) ?? root;
  const id = asString(rec.id || rec.roomId);
  const code = asString(rec.code || rec.roomCode);
  if (!id && !code) return null;

  const mode = normalizeLudoMode(rec.mode);
  const boardTheme = normalizeLudoTheme(rec.boardTheme);
  const rawStatus = asString(rec.status);
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
  const maxPlayers = normalizeLudoMaxPlayers(rec.maxPlayers);
  const aiDifficulty = normalizeLudoAiDifficulty(rec.aiDifficulty ?? rec.botDifficulty);

  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: LudoRoomPlayerSummary[] = [];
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
    const seatIndex = Math.max(0, asNumber(p.seatIndex, i));
    players.push({
      id: asString(p.id, `seat-${i}`),
      actorId: asString(p.actorId || p.playerId || p.id) || null,
      seatIndex,
      seatColor: normalizeLudoSeatColor(p.seatColor, seatIndex),
      playerType,
      playerId: asString(p.playerId) || null,
      displayName: asString(p.displayName, `Ghế ${i + 1}`),
      isAi,
      aiDifficulty: isAi ? normalizeLudoAiDifficulty(p.aiDifficulty ?? aiDifficulty) : undefined,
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
    boardTheme,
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

export interface FetchLudoLeaderboardParams {
  filter?: LudoLeaderboardPlayerFilter;
  mode?: LudoLeaderboardModeFilter;
  sort?: LudoLeaderboardSort;
  search?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
  guestToken?: string | null;
}

export async function getLudoLeaderboard(
  params: FetchLudoLeaderboardParams = {},
): Promise<LudoLeaderboardResponse> {
  'background only';
  const filter = params.filter ?? 'all';
  const mode = params.mode ?? 'all';
  const sort = params.sort ?? 'elo';
  const search = params.search?.trim().slice(0, 40) ?? '';
  const limit = Math.max(1, Math.min(50, params.limit ?? 20));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));
  const queryParts: string[] = [];
  if (filter !== 'all') {
    queryParts.push(`filter=${encodeURIComponent(filter)}`);
  }
  if (mode !== 'all') {
    queryParts.push(`mode=${encodeURIComponent(mode)}`);
  }
  if (sort !== 'elo') {
    queryParts.push(`sort=${encodeURIComponent(sort)}`);
  }
  if (search) {
    queryParts.push(`search=${encodeURIComponent(search)}`);
  }
  queryParts.push(`limit=${limit}`);
  if (offset > 0) {
    queryParts.push(`offset=${offset}`);
  }
  const url = `${API_ENDPOINTS.MINIGAMES}/ludo/leaderboard?${queryParts.join('&')}`;
  const raw = await apiRequest<unknown>(url, {
    method: 'GET',
    token: params.authToken,
    headers: buildIdentityHeaders(params.guestToken),
    timeoutMs: 10_000,
  });
  const rec = asRecord(raw);
  const rawEntries = Array.isArray(rec?.entries) ? rec.entries : [];
  const entries = rawEntries
    .map((item, idx) => normalizeLudoLeaderboardEntry(item, offset + idx + 1))
    .filter((item): item is LudoLeaderboardEntry => item !== null);
  const myEntry = rec?.myEntry ? normalizeLudoLeaderboardEntry(rec.myEntry, 0) : null;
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

export async function getLudoHistory(
  params: {
    limit?: number;
    authToken?: string | null;
    guestToken?: string | null;
  } = {},
): Promise<LudoMatchHistoryItem[]> {
  'background only';
  const limit = Math.max(1, Math.min(30, params.limit ?? 8));
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/ludo/history?limit=${limit}`, {
    method: 'GET',
    token: params.authToken,
    headers: buildIdentityHeaders(params.guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const list = Array.isArray(rec?.matches)
    ? rec.matches
    : Array.isArray(rec?.history)
      ? rec.history
      : Array.isArray(raw)
        ? raw
        : [];
  return list
    .map((item) => normalizeLudoHistoryItem(item))
    .filter((item): item is LudoMatchHistoryItem => item !== null);
}

export async function listLudoRooms(
  authToken?: string | null,
  guestToken?: string | null,
): Promise<LudoRoomSummary[]> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/ludo/rooms`, {
    method: 'GET',
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const list = Array.isArray(rec?.rooms) ? rec.rooms : Array.isArray(raw) ? raw : [];
  return list
    .map((item) => normalizeLudoRoom(item))
    .filter((item): item is LudoRoomSummary => item !== null);
}

async function ludoRoomRequest(
  suffix: string,
  method: 'GET' | 'POST',
  body: Record<string, unknown> | undefined,
  authToken: string | null | undefined,
  guestToken: string | null | undefined,
  timeoutMs: number,
  errorLabel: string,
): Promise<LudoRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/ludo/rooms${suffix}`, {
    method,
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    ...(body ? { body } : {}),
    timeoutMs,
  });
  const room = normalizeLudoRoom(raw);
  if (!room) throw new Error(errorLabel);
  return room;
}

export async function createLudoRoom(
  payload: CreateLudoRoomPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<LudoRoomSummary> {
  return ludoRoomRequest(
    '',
    'POST',
    {
      ...(payload.name?.trim() ? { name: payload.name.trim() } : {}),
      ...(payload.isPrivate !== undefined ? { isPrivate: payload.isPrivate } : {}),
      ...(payload.password?.trim() ? { password: payload.password.trim() } : {}),
      mode: payload.mode,
      boardTheme: payload.boardTheme,
      maxPlayers: payload.maxPlayers,
      isSoloAi: Boolean(payload.isSoloAi),
      aiCount: payload.aiCount ?? 0,
      aiDifficulty: payload.aiDifficulty,
    },
    authToken,
    guestToken,
    10_000,
    'Failed to create Ludo room',
  );
}

export async function getLudoRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<LudoRoomSummary> {
  return ludoRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}`,
    'GET',
    undefined,
    authToken,
    guestToken,
    8_000,
    'Ludo room not found',
  );
}

export async function joinLudoRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
  password?: string,
): Promise<LudoRoomSummary> {
  const trimmedPass = password?.trim();
  return ludoRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/join`,
    'POST',
    trimmedPass ? { password: trimmedPass } : {},
    authToken,
    guestToken,
    10_000,
    'Failed to join Ludo room',
  );
}

export async function updateLudoRoomConfig(
  roomId: string,
  payload: {
    name?: string;
    isPrivate?: boolean;
    password?: string;
    clearPassword?: boolean;
    maxPlayers?: LudoPlayerCount;
    mode?: LudoGameMode;
    boardTheme?: LudoBoardTheme;
    aiDifficulty?: LudoAiDifficulty;
    ready?: boolean;
  },
  authToken?: string | null,
  guestToken?: string | null,
): Promise<LudoRoomSummary> {
  return ludoRoomRequest(
    `/${encodeURIComponent(roomId.trim())}/config`,
    'POST',
    payload,
    authToken,
    guestToken,
    8_000,
    'Failed to update Ludo room config',
  );
}

export async function startLudoRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
  fillWithBots = true,
): Promise<LudoRoomSummary> {
  return ludoRoomRequest(
    `/${encodeURIComponent(roomId.trim())}/start`,
    'POST',
    { fillWithBots },
    authToken,
    guestToken,
    10_000,
    'Failed to start Ludo room',
  );
}

export async function leaveLudoRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/ludo/rooms/${encodeURIComponent(roomId.trim())}/leave`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: {},
      timeoutMs: 6_000,
    },
  );
}

export async function deleteLudoRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/ludo/rooms/${encodeURIComponent(roomId.trim())}`,
    {
      method: 'DELETE',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      timeoutMs: 6_000,
    },
  );
}

export function openLudoOverlay(
  payload: Omit<OpenLudoOverlayPayload, 'apiBaseUrl'> & { apiBaseUrl?: string },
): Promise<{ ok: boolean; error?: string }> {
  'background only';
  return new Promise((resolve) => {
    try {
      const bridge = getNativeModulesRuntime()?.bridge;
      if (!bridge || typeof bridge.call !== 'function') {
        resolve({ ok: false, error: 'bridge_unavailable' });
        return;
      }
      const fullPayload: OpenLudoOverlayPayload = {
        ...payload,
        apiBaseUrl: payload.apiBaseUrl ?? getApiBaseUrl(),
      };
      bridge.call(
        'minigame.openLudo',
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
