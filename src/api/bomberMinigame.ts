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
import { readStoredGuestToken } from './minigames';
import {
  API_ENDPOINTS,
  apiRequest,
  getApiBaseUrl,
  getNativeModulesRuntime,
} from './runtime';

export type BomberGameMode = 'campaign' | 'survival' | 'ai_battle' | 'online_pvp';
export type BomberMapId =
  | 'cafe_plaza'
  | 'ice_cavern'
  | 'conveyor_factory'
  | 'portal_lab'
  | 'lava_forge'
  | 'neon_cyber'
  | 'server_404';
export type BomberCharacterId =
  | 'classic'
  | 'cyber'
  | 'ninja'
  | 'barista'
  | 'golden'
  | 'glitch';
export type BomberAiDifficulty = 'easy' | 'medium' | 'hard';
export type BomberPlayerCount = 2 | 3 | 4;
export type BomberLeaderboardPlayerFilter = 'all' | 'member' | 'guest';
export type BomberLeaderboardModeFilter =
  | 'all'
  | 'campaign'
  | 'survival'
  | 'ai_battle'
  | 'online_pvp'
  | 'pvp';
export type BomberLeaderboardSort =
  | 'elo'
  | 'wins'
  | 'campaign'
  | 'survival'
  | 'kills'
  | 'boss_kills'
  | 'easter_eggs'
  | 'best_streak';

export interface BomberStageOption {
  stage: number;
  nameVi: string;
  themeVi: string;
  mapId: BomberMapId;
  accent: string;
  hasBoss?: boolean;
  isSecret?: boolean;
}

export interface BomberCharacterOption {
  id: BomberCharacterId;
  nameVi: string;
  perkVi: string;
  accent: string;
  secret?: boolean;
}

export interface BomberMapOption {
  id: BomberMapId;
  nameVi: string;
  tagVi: string;
  accent: string;
}

export interface BomberLeaderboardEntry {
  rank: number;
  playerType: 'user' | 'guest';
  playerId: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  avatarSeed?: string | null;
  eloRating: number;
  peakElo: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  campaignBestStage: number;
  campaignClears: number;
  survivalBestScore: number;
  bestScore: number;
  totalKills: number;
  bossKills: number;
  easterEggsTotal: number;
  currentStreak: number;
  bestStreak: number;
  rankTier: RankTierInfo;
  lastPlayedAt?: string | null;
}

export interface BomberLeaderboardResponse {
  entries: BomberLeaderboardEntry[];
  myEntry: BomberLeaderboardEntry | null;
  total: number;
  filter: BomberLeaderboardPlayerFilter;
  mode: BomberLeaderboardModeFilter;
  sort: BomberLeaderboardSort;
  search: string;
  limit: number;
  offset: number;
}

export interface BomberMatchHistoryItem {
  id: string;
  mode: BomberGameMode;
  mapId: BomberMapId;
  stageReached: number;
  winnerName: string;
  durationSec: number;
  myRank: number;
  score: number;
  kills: number;
  monstersKilled: number;
  bossKilled: boolean;
  easterEggsFound: number;
  myEloDelta: number;
  won: boolean;
  finishedAt: string;
}

export interface BomberRoomPlayerSummary {
  id: string;
  actorId?: string | null;
  seatIndex: number;
  playerType: 'user' | 'guest' | 'ai';
  playerId?: string | null;
  displayName: string;
  characterId: BomberCharacterId;
  isAi: boolean;
  aiDifficulty?: BomberAiDifficulty;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface BomberRoomSummary {
  id: string;
  code: string;
  name?: string;
  isPrivate?: boolean;
  hasPassword?: boolean;
  mode: BomberGameMode;
  mapId: BomberMapId;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: BomberPlayerCount;
  aiDifficulty: BomberAiDifficulty;
  hostPlayerId: string;
  players: BomberRoomPlayerSummary[];
  gameState: Record<string, unknown> | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBomberRoomPayload {
  name?: string;
  isPrivate?: boolean;
  password?: string;
  mode?: BomberGameMode;
  mapId: BomberMapId;
  characterId: BomberCharacterId;
  maxPlayers: BomberPlayerCount;
  isSoloAi?: boolean;
  aiCount?: number;
  aiDifficulty: BomberAiDifficulty;
}

export interface OpenBomberOverlayPayload {
  mode: BomberGameMode;
  stage: number;
  mapId: BomberMapId;
  characterId: BomberCharacterId;
  maxPlayers: BomberPlayerCount;
  aiDifficulty: BomberAiDifficulty;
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

export interface BomberScoreUpdatedEvent {
  game: 'bomber';
  mode?: BomberGameMode;
  stage?: number;
  won?: boolean;
  isDraw?: boolean;
  myRank?: number;
  score?: number;
  eloDelta?: number;
  kills?: number;
  monstersKilled?: number;
  cratesBroken?: number;
  powerupsCollected?: number;
  bossKilled?: boolean;
  easterEggsFound?: string[];
  isOfflineLocal?: boolean;
}

export interface LocalBomberStats {
  matchesPlayed: number;
  wins: number;
  campaignBestStage: number;
  campaignClears: number;
  bestScore: number;
  totalKills: number;
  bossKills: number;
  eloRating: number;
  currentStreak: number;
  bestStreak: number;
}

export const MINIGAME_BOMBER_LOCAL_STATS_KEY = 'cnc_minigame_bomber_stats';
export const MINIGAME_BOMBER_EGGS_KEY = 'cnc_minigame_bomber_eggs';
export const BOMBER_TOTAL_EASTER_EGGS = 12;

export const BOMBER_STAGE_OPTIONS: ReadonlyArray<BomberStageOption> = [
  { stage: 1, nameVi: 'Màn 1: Quán Cà Phê Phố Cổ', themeVi: 'Thùng dầu nổ lan 3x3', mapId: 'cafe_plaza', accent: '#ea580c' },
  { stage: 2, nameVi: 'Màn 2: Hang Băng Bắc Cực', themeVi: 'Sàn băng trượt & Bom băng', mapId: 'ice_cavern', accent: '#0284c7' },
  { stage: 3, nameVi: 'Màn 3: Nhà Máy Băng Chuyền', themeVi: 'Băng chuyền & Công tắc laser', mapId: 'conveyor_factory', accent: '#d97706' },
  { stage: 4, nameVi: 'Màn 4: Phòng Cổng Dịch Chuyển', themeVi: 'Cổng Portal & Bóng ma xuyên tường', mapId: 'portal_lab', accent: '#7c3aed' },
  { stage: 5, nameVi: 'Màn 5: Hầm Mỏ Dung Nham', themeVi: 'Mid-Boss Golem Dung Nham', mapId: 'lava_forge', accent: '#dc2626', hasBoss: true },
  { stage: 6, nameVi: 'Màn 6: Rừng Nấm Độc & Cạm Bẫy', themeVi: 'Mìn ẩn, bụi rậm & Quỷ đá bom', mapId: 'cafe_plaza', accent: '#16a34a' },
  { stage: 7, nameVi: 'Màn 7: Lâu Đài Hiệp Sĩ Bóng Đêm', themeVi: 'Khiên sắt & Kích nổ từ xa', mapId: 'portal_lab', accent: '#4f46e5' },
  { stage: 8, nameVi: 'Màn 8: Đấu Trường Điện Từ', themeVi: 'Tia Laser & Bom xuyên gạch', mapId: 'neon_cyber', accent: '#0891b2' },
  { stage: 9, nameVi: 'Màn 9: Thành Phố Neon Cyberpunk', themeVi: 'Đa địa hình & Găng ném bom', mapId: 'neon_cyber', accent: '#db2777' },
  { stage: 10, nameVi: 'Màn 10: Thành Trì Vua Bom CNC', themeVi: 'Boss Cuối Vua Bom CNC 3 Pha', mapId: 'lava_forge', accent: '#e11d48', hasBoss: true },
  { stage: 11, nameVi: 'Màn Bí Mật #11: Server 404', themeVi: 'Fix Bug 3 Giờ Sáng & Boss Thứ 6', mapId: 'server_404', accent: '#10b981', hasBoss: true, isSecret: true },
];

export const BOMBER_MAP_OPTIONS: ReadonlyArray<BomberMapOption> = [
  { id: 'cafe_plaza', nameVi: 'Quán Cà Phê', tagVi: 'Thùng dầu 3x3', accent: '#ea580c' },
  { id: 'ice_cavern', nameVi: 'Hang Băng', tagVi: 'Trượt tốc độ', accent: '#0284c7' },
  { id: 'conveyor_factory', nameVi: 'Băng Chuyền', tagVi: 'Đẩy bom & người', accent: '#d97706' },
  { id: 'portal_lab', nameVi: 'Cổng Portal', tagVi: 'Dịch chuyển bom', accent: '#7c3aed' },
  { id: 'lava_forge', nameVi: 'Lò Dung Nham', tagVi: 'Sàn nứt dung nham', accent: '#dc2626' },
  { id: 'neon_cyber', nameVi: 'Neon Cyber', tagVi: 'Laser & tổng hợp', accent: '#db2777' },
  { id: 'server_404', nameVi: 'Server 404', tagVi: 'Đấu trường bí mật', accent: '#10b981' },
];

export const BOMBER_CHARACTER_OPTIONS: ReadonlyArray<BomberCharacterOption> = [
  { id: 'classic', nameVi: 'Bomber Cổ Điển', perkVi: 'Cân bằng mọi chỉ số', accent: '#ea580c' },
  { id: 'cyber', nameVi: 'Kỹ Sư Cyber', perkVi: 'Sẵn Kích Nổ & Radar', accent: '#0891b2' },
  { id: 'ninja', nameVi: 'Ninja Tốc Biến', perkVi: 'Khởi đầu tốc độ cao', accent: '#6366f1' },
  { id: 'barista', nameVi: 'Barista Phin', perkVi: 'Tăng hỏa lực +1 sớm', accent: '#b45309' },
  { id: 'golden', nameVi: 'Bomber Vàng 9999', perkVi: 'Mở bằng Konami Code', accent: '#eab308', secret: true },
  { id: 'glitch', nameVi: 'Đặc Vụ 404', perkVi: 'Mở bằng Màn Bí Mật', accent: '#10b981', secret: true },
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

export function normalizeBomberMode(raw: unknown): BomberGameMode {
  const s = asString(raw).toLowerCase();
  if (s === 'survival' || s === 'ai_battle' || s === 'online_pvp') return s;
  return 'campaign';
}

export function normalizeBomberMapId(raw: unknown): BomberMapId {
  const s = asString(raw).toLowerCase();
  if (
    s === 'cafe_plaza' ||
    s === 'ice_cavern' ||
    s === 'conveyor_factory' ||
    s === 'portal_lab' ||
    s === 'lava_forge' ||
    s === 'neon_cyber' ||
    s === 'server_404'
  ) {
    return s;
  }
  return 'cafe_plaza';
}

export function normalizeBomberCharacterId(raw: unknown): BomberCharacterId {
  const s = asString(raw).toLowerCase();
  if (
    s === 'classic' ||
    s === 'cyber' ||
    s === 'ninja' ||
    s === 'barista' ||
    s === 'golden' ||
    s === 'glitch'
  ) {
    return s;
  }
  return 'classic';
}

export function normalizeBomberAiDifficulty(raw: unknown): BomberAiDifficulty {
  const s = asString(raw).toLowerCase();
  if (s === 'easy' || s === 'hard') return s;
  return 'medium';
}

export function normalizeBomberMaxPlayers(raw: unknown): BomberPlayerCount {
  const n = Math.round(asNumber(raw, 4));
  if (n <= 2) return 2;
  if (n === 3) return 3;
  return 4;
}

export function normalizeBomberStage(raw: unknown): number {
  const n = Math.round(asNumber(raw, 1));
  return Math.max(1, Math.min(11, n));
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effective && effective.trim().length > 0) {
    headers['X-Guest-Token'] = effective.trim();
  }
  return headers;
}

function defaultLocalBomberStats(): LocalBomberStats {
  return {
    matchesPlayed: 0,
    wins: 0,
    campaignBestStage: 1,
    campaignClears: 0,
    bestScore: 0,
    totalKills: 0,
    bossKills: 0,
    eloRating: 1200,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function readLocalBomberStats(): LocalBomberStats {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_BOMBER_LOCAL_STATS_KEY);
  if (!raw) return defaultLocalBomberStats();
  try {
    const rec = asRecord(JSON.parse(raw));
    return {
      matchesPlayed: asNumber(rec?.matchesPlayed, 0),
      wins: asNumber(rec?.wins, 0),
      campaignBestStage: Math.max(1, asNumber(rec?.campaignBestStage, 1)),
      campaignClears: asNumber(rec?.campaignClears, 0),
      bestScore: asNumber(rec?.bestScore, 0),
      totalKills: asNumber(rec?.totalKills, 0),
      bossKills: asNumber(rec?.bossKills, 0),
      eloRating: asNumber(rec?.eloRating, 1200),
      currentStreak: asNumber(rec?.currentStreak, 0),
      bestStreak: asNumber(rec?.bestStreak, 0),
    };
  } catch {
    return defaultLocalBomberStats();
  }
}

export function readUnlockedBomberEggs(): string[] {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_BOMBER_EGGS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return [...new Set(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))];
    }
    const rec = asRecord(parsed);
    if (rec && Array.isArray(rec.unlocked)) {
      return [...new Set(rec.unlocked.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))];
    }
    return [];
  } catch {
    return [];
  }
}

export function saveUnlockedBomberEggs(eggIds: string[]): string[] {
  'background only';
  const raw = getNativeStorageItem(MINIGAME_BOMBER_EGGS_KEY);
  let existingObj: Record<string, unknown> = {};
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        existingObj = parsed as Record<string, unknown>;
      }
    } catch {
      existingObj = {};
    }
  }
  const merged = [
    ...new Set([
      ...readUnlockedBomberEggs(),
      ...eggIds.filter((e) => typeof e === 'string' && e.trim().length > 0),
    ]),
  ];
  const nextPayload = {
    selfKills: 0,
    bugShards: 0,
    ...existingObj,
    unlocked: merged,
    stage11DirectUnlock:
      Boolean(existingObj.stage11DirectUnlock) || merged.includes('dont_press_red'),
  };
  setNativeStorageItem(MINIGAME_BOMBER_EGGS_KEY, JSON.stringify(nextPayload));
  return merged;
}

export function recordLocalBomberResult(
  evt: Partial<BomberScoreUpdatedEvent>,
): LocalBomberStats {
  'background only';
  const prev = readLocalBomberStats();
  const won = Boolean(evt.won);
  const delta =
    typeof evt.eloDelta === 'number' && Number.isFinite(evt.eloDelta)
      ? Math.round(evt.eloDelta)
      : won
        ? 18
        : -8;
  const stage = typeof evt.stage === 'number' && Number.isFinite(evt.stage) ? Math.round(evt.stage) : 0;
  const score = Math.max(0, Math.round(asNumber(evt.score, 0)));
  const kills = Math.max(0, Math.round(asNumber(evt.kills, 0)) + Math.round(asNumber(evt.monstersKilled, 0)));
  const nextStreak = won ? prev.currentStreak + 1 : 0;
  const nextBestStage =
    evt.mode === 'campaign' && won && stage > 0
      ? Math.min(11, Math.max(prev.campaignBestStage, stage + 1))
      : prev.campaignBestStage;
  const next: LocalBomberStats = {
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    campaignBestStage: nextBestStage,
    campaignClears: prev.campaignClears + (evt.mode === 'campaign' && won && stage >= 10 ? 1 : 0),
    bestScore: Math.max(prev.bestScore, score),
    totalKills: prev.totalKills + kills,
    bossKills: prev.bossKills + (evt.bossKilled ? 1 : 0),
    eloRating: Math.max(100, prev.eloRating + delta),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
  };
  setNativeStorageItem(MINIGAME_BOMBER_LOCAL_STATS_KEY, JSON.stringify(next));
  if (Array.isArray(evt.easterEggsFound) && evt.easterEggsFound.length > 0) {
    saveUnlockedBomberEggs(evt.easterEggsFound);
  }
  return next;
}

function normalizeBomberLeaderboardEntry(
  raw: unknown,
  fallbackRank: number,
): BomberLeaderboardEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const playerType = rec.playerType === 'guest' ? 'guest' : 'user';
  const eloRating = Math.max(100, Math.round(asNumber(rec.eloRating ?? rec.elo, 1200)));
  const matchesPlayed = Math.max(0, asNumber(rec.matchesPlayed ?? rec.gamesPlayed, 0));
  const wins = Math.max(0, asNumber(rec.wins, 0));
  return {
    rank: normalizeLeaderboardRank(rec.rank, fallbackRank),
    playerType,
    playerId: asString(rec.playerId || rec.id),
    displayName: asString(rec.displayName || rec.username, 'Bomber Player'),
    username: asString(rec.username) || null,
    avatarUrl: asString(rec.avatarUrl) || null,
    avatarSeed: asString(rec.avatarSeed) || null,
    eloRating,
    peakElo: Math.max(eloRating, Math.round(asNumber(rec.peakElo ?? rec.eloRating ?? rec.elo, eloRating))),
    matchesPlayed,
    wins,
    losses: Math.max(0, asNumber(rec.losses, Math.max(0, matchesPlayed - wins))),
    winRate: computeWinRate(wins, matchesPlayed, rec.winRate),
    campaignBestStage: Math.max(0, asNumber(rec.campaignBestStage, 0)),
    campaignClears: Math.max(0, asNumber(rec.campaignClears, 0)),
    survivalBestScore: Math.max(0, asNumber(rec.survivalBestScore, 0)),
    bestScore: Math.max(0, asNumber(rec.bestScore, 0)),
    totalKills: Math.max(0, asNumber(rec.totalKills, 0)),
    bossKills: Math.max(0, asNumber(rec.bossKills, 0)),
    easterEggsTotal: Math.max(0, asNumber(rec.easterEggsTotal, 0)),
    currentStreak: Math.max(0, asNumber(rec.currentStreak, 0)),
    bestStreak: Math.max(0, asNumber(rec.bestStreak, 0)),
    rankTier: normalizeRankTier(rec.rankTier, eloRating),
    lastPlayedAt: asString(rec.lastPlayedAt) || null,
  };
}

function normalizeBomberHistoryItem(raw: unknown): BomberMatchHistoryItem | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = asString(rec.id || rec.matchId);
  if (!id) return null;
  const myRank = Math.max(1, asNumber(rec.myRank ?? rec.placement, 1));
  const won = typeof rec.won === 'boolean' ? rec.won : myRank === 1;
  return {
    id,
    mode: normalizeBomberMode(rec.mode),
    mapId: normalizeBomberMapId(rec.mapId),
    stageReached: Math.max(0, asNumber(rec.stageReached ?? rec.stage, 0)),
    winnerName: asString(rec.winnerName, 'Bomber'),
    durationSec: Math.max(0, asNumber(rec.durationSec, 0)),
    myRank,
    score: Math.max(0, asNumber(rec.score, 0)),
    kills: Math.max(0, asNumber(rec.kills, 0)),
    monstersKilled: Math.max(0, asNumber(rec.monstersKilled, 0)),
    bossKilled: asBoolean(rec.bossKilled, false),
    easterEggsFound: Math.max(0, asNumber(rec.easterEggsFound, 0)),
    myEloDelta: asNumber(rec.myEloDelta ?? rec.eloDelta, 0),
    won,
    finishedAt: asString(rec.finishedAt || rec.createdAt, new Date().toISOString()),
  };
}

export function normalizeBomberRoom(raw: unknown): BomberRoomSummary | null {
  const root = asRecord(raw);
  if (!root) return null;
  const rec = asRecord(root.room) ?? root;
  const id = asString(rec.id || rec.roomId);
  const code = asString(rec.code || rec.roomCode);
  if (!id && !code) return null;

  const mode = normalizeBomberMode(rec.mode ?? 'online_pvp');
  const mapId = normalizeBomberMapId(rec.mapId);
  const rawStatus = asString(rec.status);
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
  const maxPlayers = normalizeBomberMaxPlayers(rec.maxPlayers);
  const aiDifficulty = normalizeBomberAiDifficulty(rec.aiDifficulty ?? rec.botDifficulty);

  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: BomberRoomPlayerSummary[] = [];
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
      displayName: asString(p.displayName, `Seat ${i + 1}`),
      characterId: normalizeBomberCharacterId(p.characterId),
      isAi,
      aiDifficulty: isAi ? normalizeBomberAiDifficulty(p.aiDifficulty ?? aiDifficulty) : undefined,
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
    mapId,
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

export interface FetchBomberLeaderboardParams {
  filter?: BomberLeaderboardPlayerFilter;
  mode?: BomberLeaderboardModeFilter;
  sort?: BomberLeaderboardSort;
  search?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
  guestToken?: string | null;
}

export async function getBomberLeaderboard(
  params: FetchBomberLeaderboardParams = {},
): Promise<BomberLeaderboardResponse> {
  'background only';
  const filter = params.filter ?? 'all';
  const mode = params.mode ?? 'all';
  const sort = params.sort ?? 'elo';
  const search = params.search?.trim().slice(0, 40) ?? '';
  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;
  const parts = [`limit=${limit}`, `offset=${offset}`];
  if (filter !== 'all') parts.push(`filter=${encodeURIComponent(filter)}`);
  if (mode !== 'all') parts.push(`mode=${encodeURIComponent(mode)}`);
  if (sort !== 'elo') parts.push(`sort=${encodeURIComponent(sort)}`);
  if (search) parts.push(`search=${encodeURIComponent(search)}`);

  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/bomber/leaderboard?${parts.join('&')}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 10_000,
    },
  );
  const rec = asRecord(raw);
  const rawEntries = Array.isArray(rec?.entries)
    ? rec.entries
    : Array.isArray(rec?.leaderboard)
      ? rec.leaderboard
      : [];
  const entries: BomberLeaderboardEntry[] = [];
  for (let i = 0; i < rawEntries.length; i += 1) {
    const entry = normalizeBomberLeaderboardEntry(rawEntries[i], offset + i + 1);
    if (entry) entries.push(entry);
  }
  const myEntry = normalizeBomberLeaderboardEntry(rec?.myEntry ?? rec?.self ?? null, 0);
  return {
    entries,
    myEntry,
    total: asNumber(rec?.total, entries.length),
    filter,
    mode,
    sort,
    search,
    limit,
    offset,
  };
}

export async function getBomberHistory(
  params: { limit?: number; authToken?: string | null; guestToken?: string | null } = {},
): Promise<BomberMatchHistoryItem[]> {
  'background only';
  const limit = params.limit ?? 10;
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/bomber/history?limit=${limit}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 8_000,
    },
  );
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.matches)
    ? rec.matches
    : Array.isArray(rec?.history)
      ? rec.history
      : Array.isArray(raw)
        ? raw
        : [];
  const items: BomberMatchHistoryItem[] = [];
  for (const item of arr) {
    const normalized = normalizeBomberHistoryItem(item);
    if (normalized) items.push(normalized);
  }
  return items;
}

export async function listBomberRooms(
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BomberRoomSummary[]> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/bomber/rooms`, {
    method: 'GET',
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.rooms) ? rec.rooms : Array.isArray(raw) ? raw : [];
  const rooms: BomberRoomSummary[] = [];
  for (const item of arr) {
    const room = normalizeBomberRoom(item);
    if (room) rooms.push(room);
  }
  return rooms;
}

async function bomberRoomRequest(
  suffix: string,
  method: 'GET' | 'POST',
  body: Record<string, unknown> | undefined,
  authToken: string | null | undefined,
  guestToken: string | null | undefined,
  timeoutMs: number,
  errorMsg: string,
): Promise<BomberRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/bomber/rooms${suffix}`, {
    method,
    token: authToken,
    headers: buildIdentityHeaders(guestToken),
    ...(body !== undefined ? { body } : {}),
    timeoutMs,
  });
  const room = normalizeBomberRoom(raw);
  if (!room) throw new Error(errorMsg);
  return room;
}

export async function createBomberRoom(
  payload: CreateBomberRoomPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BomberRoomSummary> {
  return bomberRoomRequest(
    '',
    'POST',
    payload as unknown as Record<string, unknown>,
    authToken,
    guestToken,
    10_000,
    'Invalid Bomber room response',
  );
}

export async function getBomberRoom(
  roomIdOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BomberRoomSummary> {
  return bomberRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}`,
    'GET',
    undefined,
    authToken,
    guestToken,
    8_000,
    'Bomber room not found',
  );
}

export async function joinBomberRoom(
  roomIdOrCode: string,
  payload: { characterId?: BomberCharacterId; password?: string } = {},
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BomberRoomSummary> {
  return bomberRoomRequest(
    `/${encodeURIComponent(roomIdOrCode.trim())}/join`,
    'POST',
    payload,
    authToken,
    guestToken,
    10_000,
    'Failed to join Bomber room',
  );
}

export async function updateBomberRoomConfig(
  roomId: string,
  payload: {
    name?: string;
    isPrivate?: boolean;
    password?: string;
    clearPassword?: boolean;
    maxPlayers?: BomberPlayerCount;
    mapId?: BomberMapId;
    characterId?: BomberCharacterId;
    aiDifficulty?: BomberAiDifficulty;
    ready?: boolean;
  },
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BomberRoomSummary> {
  return bomberRoomRequest(
    `/${encodeURIComponent(roomId.trim())}/config`,
    'POST',
    payload,
    authToken,
    guestToken,
    8_000,
    'Failed to update Bomber room config',
  );
}

export async function startBomberRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
  fillWithBots = true,
): Promise<BomberRoomSummary> {
  return bomberRoomRequest(
    `/${encodeURIComponent(roomId.trim())}/start`,
    'POST',
    { fillWithBots },
    authToken,
    guestToken,
    10_000,
    'Failed to start Bomber room',
  );
}

export async function leaveBomberRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/bomber/rooms/${encodeURIComponent(roomId.trim())}/leave`,
    {
      method: 'POST',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      body: {},
      timeoutMs: 6_000,
    },
  );
}

export async function deleteBomberRoom(
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/bomber/rooms/${encodeURIComponent(roomId.trim())}`,
    {
      method: 'DELETE',
      token: authToken,
      headers: buildIdentityHeaders(guestToken),
      timeoutMs: 6_000,
    },
  );
}

export function openBomberOverlay(
  payload: Omit<OpenBomberOverlayPayload, 'apiBaseUrl'> & { apiBaseUrl?: string },
): Promise<{ ok: boolean; error?: string }> {
  'background only';
  return new Promise((resolve) => {
    try {
      const bridge = getNativeModulesRuntime()?.bridge;
      if (!bridge || typeof bridge.call !== 'function') {
        resolve({ ok: false, error: 'bridge_unavailable' });
        return;
      }
      const fullPayload: OpenBomberOverlayPayload = {
        ...payload,
        apiBaseUrl: payload.apiBaseUrl ?? getApiBaseUrl(),
      };
      bridge.call(
        'minigame.openBomber',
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
