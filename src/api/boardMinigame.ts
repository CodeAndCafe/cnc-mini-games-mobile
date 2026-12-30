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

export type BoardGameSlug = 'chess' | 'xiangqi' | 'domino' | 'go';
export type BoardAiDifficulty = 'easy' | 'medium' | 'hard';
export type BoardLeaderboardPlayerFilter = 'all' | 'member' | 'guest';
export type BoardLeaderboardSort = 'elo' | 'wins' | 'matches' | 'best_streak';

export const BOARD_GAME_SLUGS: readonly BoardGameSlug[] = ['chess', 'xiangqi', 'domino', 'go'];

export interface BoardModeOption {
  id: string;
  nameVi: string;
  tagVi: string;
  descVi: string;
  timeControlSec: number;
  incrementSec: number;
  boardSize?: 9 | 13 | 19;
  komi?: number;
  dominoMode?: 'draw' | 'block';
}

export interface BoardThemeOption {
  id: string;
  nameVi: string;
  swatchA: string;
  swatchB: string;
  accent: string;
}

export interface BoardGameConfigMeta {
  slug: BoardGameSlug;
  titleVi: string;
  badgeVi: string;
  taglineVi: string;
  bannerSrc: string;
  accentHex: string;
  defaultMode: string;
  defaultTheme: string;
  minPlayers: number;
  maxPlayers: number;
  modes: readonly BoardModeOption[];
  themes: readonly BoardThemeOption[];
}

export const BOARD_GAME_META: Record<BoardGameSlug, BoardGameConfigMeta> = {
  chess: {
    slug: 'chess',
    titleVi: 'Cờ Vua',
    badgeVi: 'ATELIER 2027',
    taglineVi: 'Cờ Vua chuẩn FIDE 100%: Nhập thành, Bắt tốt qua đường, Phong cấp, đồng hồ chuẩn & Bot AI 3 cấp.',
    bannerSrc: './minigames/chess/hero-banner.webp',
    accentHex: '#8c6a32',
    defaultMode: 'rapid',
    defaultTheme: 'obsidian_marble',
    minPlayers: 2,
    maxPlayers: 2,
    modes: [
      { id: 'blitz', nameVi: 'Siêu Chớp 3+2', tagVi: '3p + 2s', descVi: 'Nhịp đấu nhanh nghẹt thở, mỗi nước cộng 2 giây.', timeControlSec: 180, incrementSec: 2 },
      { id: 'rapid', nameVi: 'Cờ Nhanh 10+5', tagVi: '10p + 5s', descVi: 'Thể thức tiêu chuẩn cân bằng giữa chiến thuật & tốc độ.', timeControlSec: 600, incrementSec: 5 },
      { id: 'classical', nameVi: 'Cổ Điển 15+10', tagVi: '15p + 10s', descVi: 'Đấu trí sâu, tính toán nhiều nước đi chuẩn giải đấu.', timeControlSec: 900, incrementSec: 10 },
      { id: 'unlimited', nameVi: 'Không Giới Hạn', tagVi: 'Thư Giãn', descVi: 'Thoải mái suy ngẫm nước cờ không áp lực thời gian.', timeControlSec: 0, incrementSec: 0 },
    ],
    themes: [
      { id: 'obsidian_marble', nameVi: 'Đá Obsidian', swatchA: '#1c2430', swatchB: '#d8d2c5', accent: '#c8a45e' },
      { id: 'royal_walnut', nameVi: 'Gỗ Óc Chó', swatchA: '#5b3a24', swatchB: '#e9d8bd', accent: '#c8a45e' },
      { id: 'emerald_salon', nameVi: 'Ngọc Lục Bảo', swatchA: '#1b4d3e', swatchB: '#e7e2d3', accent: '#d4b47c' },
    ],
  },
  xiangqi: {
    slug: 'xiangqi',
    titleVi: 'Cờ Tướng',
    badgeVi: 'HOÀNG GIA 2027',
    taglineVi: 'Bàn cờ Sở Hà - Hán Giới chuẩn luật: Cản Mã, Cản Tượng, Lộ Mặt Tướng, Pháo nhảy & đấu Bot AI.',
    bannerSrc: './minigames/xiangqi/hero-banner.webp',
    accentHex: '#9f2a2b',
    defaultMode: 'rapid',
    defaultTheme: 'imperial_rosewood',
    minPlayers: 2,
    maxPlayers: 2,
    modes: [
      { id: 'rapid', nameVi: 'Cờ Nhanh 10+5', tagVi: '10p + 5s', descVi: 'Nhịp đấu chuẩn kỳ đài, cộng 5 giây mỗi nước.', timeControlSec: 600, incrementSec: 5 },
      { id: 'blitz', nameVi: 'Chớp Nhoáng 5+3', tagVi: '5p + 3s', descVi: 'Giao tranh quyết liệt ngay từ khai cuộc.', timeControlSec: 300, incrementSec: 3 },
      { id: 'classical', nameVi: 'Kỳ Đài 15+10', tagVi: '15p + 10s', descVi: 'Đủ thời gian triển khai trung cuộc & tàn cuộc tinh hoa.', timeControlSec: 900, incrementSec: 10 },
      { id: 'unlimited', nameVi: 'Không Giới Hạn', tagVi: 'Luyện Cờ', descVi: 'Không tính giờ, thích hợp luyện thế cờ cùng AI.', timeControlSec: 0, incrementSec: 0 },
    ],
    themes: [
      { id: 'imperial_rosewood', nameVi: 'Gỗ Trắc Hoàng Gia', swatchA: '#6b2d23', swatchB: '#ead5b4', accent: '#c8a45e' },
      { id: 'obsidian_jade', nameVi: 'Hắc Ngọc Phỉ Thúy', swatchA: '#132a27', swatchB: '#d8e4df', accent: '#d4b47c' },
      { id: 'alabaster_gold', nameVi: 'Bạch Ngọc Ánh Kim', swatchA: '#d9cfc0', swatchB: '#f7f3eb', accent: '#8c6a32' },
    ],
  },
  domino: {
    slug: 'domino',
    titleVi: 'Cờ Domino',
    badgeVi: 'MONTE CARLO 2-4P',
    taglineVi: 'Bộ 28 quân Double-6 sang trọng: Đấu 2-4 người Online hoặc Bot AI, chế độ Rút Kho & Chặn Bài.',
    bannerSrc: './minigames/domino/hero-banner.webp',
    accentHex: '#0f766e',
    defaultMode: 'draw',
    defaultTheme: 'monte_carlo_emerald',
    minPlayers: 2,
    maxPlayers: 4,
    modes: [
      { id: 'draw', nameVi: 'Rút Kho (Draw)', tagVi: 'Kinh Điển', descVi: 'Hết nước ghép sẽ rút thêm quân từ kho boneyard cho tới khi đánh được.', timeControlSec: 0, incrementSec: 0, dominoMode: 'draw' },
      { id: 'block', nameVi: 'Chặn Bài (Block)', tagVi: 'Chiến Thuật', descVi: 'Không rút kho; ai hết nước phải bỏ lượt, khóa bàn thắng theo tổng điểm thấp nhất.', timeControlSec: 0, incrementSec: 0, dominoMode: 'block' },
    ],
    themes: [
      { id: 'monte_carlo_emerald', nameVi: 'Thảm Ngọc Monte Carlo', swatchA: '#0d4a3a', swatchB: '#f2ece0', accent: '#d4b47c' },
      { id: 'obsidian_velvet', nameVi: 'Nhung Đen Obsidian', swatchA: '#161b24', swatchB: '#e6dfd3', accent: '#c8a45e' },
      { id: 'ivory_walnut', nameVi: 'Ngà Voi & Óc Chó', swatchA: '#4a3222', swatchB: '#f6f0e4', accent: '#b89451' },
    ],
  },
  go: {
    slug: 'go',
    titleVi: 'Cờ Vây',
    badgeVi: 'KYOTO 9x9-19x19',
    taglineVi: 'Nghệ thuật vây đất Kyoto: Bàn 9x9, 13x13, 19x19, luật Ko/Superko, đếm đất Trung Quốc & bản đồ lãnh thổ.',
    bannerSrc: './minigames/go/hero-banner.webp',
    accentHex: '#4f46e5',
    defaultMode: 'go_9',
    defaultTheme: 'kyoto_hinoki',
    minPlayers: 2,
    maxPlayers: 2,
    modes: [
      { id: 'go_9', nameVi: 'Bàn 9x9 Nhanh', tagVi: 'Komi 6.5', descVi: 'Ván gọn 5-10 phút, lý tưởng làm quen giao tranh & sống chết.', timeControlSec: 600, incrementSec: 5, boardSize: 9, komi: 6.5 },
      { id: 'go_13', nameVi: 'Bàn 13x13 Chiến Thuật', tagVi: 'Komi 6.5', descVi: 'Cân bằng hoàn hảo giữa chiến thuật toàn cục và tốc độ.', timeControlSec: 900, incrementSec: 10, boardSize: 13, komi: 6.5 },
      { id: 'go_19', nameVi: 'Bàn 19x19 Đại Sư', tagVi: 'Komi 7.5', descVi: 'Bàn cờ Vây tiêu chuẩn giải đấu chuyên nghiệp toàn cầu.', timeControlSec: 900, incrementSec: 10, boardSize: 19, komi: 7.5 },
    ],
    themes: [
      { id: 'kyoto_hinoki', nameVi: 'Gỗ Hinoki Kyoto', swatchA: '#cfa262', swatchB: '#262320', accent: '#8c6a32' },
      { id: 'obsidian_zen', nameVi: 'Đá Thiền Obsidian', swatchA: '#1d242e', swatchB: '#e8e6e1', accent: '#c8a45e' },
      { id: 'celadon_mist', nameVi: 'Men Ngọc Celadon', swatchA: '#5f7d76', swatchB: '#f1f5f3', accent: '#d4b47c' },
    ],
  },
};

export const DOMINO_TARGET_SCORES = [1, 50, 100] as const;
export const DOMINO_PLAYER_COUNTS = [2, 3, 4] as const;

export interface BoardRoomPlayerSummary {
  id: string;
  actorId: string;
  playerId: string | null;
  playerType: 'user' | 'guest' | 'bot';
  displayName: string;
  seatIndex: number;
  seatSide: string;
  isAi: boolean;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface BoardRoomSummary {
  game: BoardGameSlug;
  id: string;
  code: string;
  name: string;
  isPrivate: boolean;
  hasPassword: boolean;
  status: 'waiting' | 'playing' | 'finished';
  mode: string;
  boardTheme: string;
  aiDifficulty: BoardAiDifficulty;
  maxPlayers: number;
  timeControlSec: number;
  incrementSec: number;
  boardSize: number;
  komi: number;
  targetScore: number;
  dominoMode: 'draw' | 'block';
  hostPlayerId: string;
  myActorId?: string;
  mySeatIndex?: number;
  players: BoardRoomPlayerSummary[];
  gameState: Record<string, unknown> | null;
  version: number;
}

export interface BoardLeaderboardEntry {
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
  draws: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  rankTier: RankTierInfo;
}

export interface BoardLeaderboardResponse {
  entries: BoardLeaderboardEntry[];
  total: number;
  myEntry: BoardLeaderboardEntry | null;
}

export interface BoardMatchHistoryItem {
  id: string;
  roomCode: string;
  mode: string;
  winnerName: string;
  reason: string;
  durationSec: number;
  myRank: number;
  myEloDelta: number;
  won: boolean;
  isDraw: boolean;
  finishedAt: string;
}

export interface LocalBoardStats {
  eloRating: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
}

export interface CreateBoardRoomPayload {
  name?: string;
  isPrivate?: boolean;
  password?: string;
  mode: string;
  boardTheme: string;
  aiDifficulty: BoardAiDifficulty;
  maxPlayers: number;
  isSoloAi?: boolean;
  timeControlSec?: number;
  incrementSec?: number;
  boardSize?: number;
  komi?: number;
  targetScore?: number;
  dominoMode?: 'draw' | 'block';
}

export interface OpenBoardOverlayPayload {
  game: BoardGameSlug;
  mode: string;
  boardTheme: string;
  aiDifficulty: BoardAiDifficulty;
  maxPlayers: number;
  timeControlSec: number;
  incrementSec: number;
  boardSize?: number;
  komi?: number;
  targetScore?: number;
  dominoMode?: 'draw' | 'block';
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
  playerName: string;
  isGuest: boolean;
  accessToken?: string | null;
  guestToken?: string | null;
  roomId?: string;
  roomCode?: string;
  myPlayerId?: string;
  initialState?: Record<string, unknown> | null;
  locale: LanguageCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export function getBoardLocalStatsKey(game: BoardGameSlug): string {
  return `cnc_minigame_board_${game}_local_stats_v1`;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
}

function asString(v: unknown, fb = ''): string {
  return typeof v === 'string' ? v.trim() : fb;
}

function asNum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

function asBool(v: unknown, fb = false): boolean {
  return typeof v === 'boolean' ? v : fb;
}

export function isBoardGameSlug(raw: unknown): raw is BoardGameSlug {
  return raw === 'chess' || raw === 'xiangqi' || raw === 'domino' || raw === 'go';
}

function buildHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  return effective && effective.trim() ? { 'X-Guest-Token': effective.trim() } : {};
}

export function normalizeBoardRoom(game: BoardGameSlug, raw: unknown): BoardRoomSummary | null {
  const root = asRecord(raw);
  const rec = asRecord(root?.room) ?? root;
  if (!rec) return null;
  const id = asString(rec.id || rec.roomId);
  if (!id) return null;
  const meta = BOARD_GAME_META[game];
  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: BoardRoomPlayerSummary[] = rawPlayers
    .map((row, idx): BoardRoomPlayerSummary | null => {
      const p = asRecord(row);
      if (!p) return null;
      const actorId = asString(p.actorId || p.playerId || p.id, `seat-${idx}`);
      const isAi = asBool(p.isBot, asBool(p.isAi, p.playerType === 'bot'));
      return {
        id: asString(p.id, actorId),
        actorId,
        playerId: asString(p.playerId) || actorId,
        playerType: isAi ? 'bot' : p.playerType === 'user' ? 'user' : 'guest',
        displayName: asString(p.displayName, isAi ? `Bot ${idx + 1}` : `Kỳ Thủ ${idx + 1}`),
        seatIndex: Math.max(0, Math.round(asNum(p.seatIndex, idx))),
        seatSide: asString(p.seatSide),
        isAi,
        isHost: asBool(p.isHost, idx === 0),
        ready: asBool(p.isReady, asBool(p.ready, isAi)),
        connected: asBool(p.connected, true),
      };
    })
    .filter((p): p is BoardRoomPlayerSummary => p !== null);

  const rawStatus = asString(rec.status, 'waiting');
  const status: BoardRoomSummary['status'] =
    rawStatus === 'playing' || rawStatus === 'finished' ? rawStatus : 'waiting';
  const rawState = asRecord(rec.state) ?? asRecord(rec.gameState);
  const fullSnapshot = rawState ? { ...rec, state: rawState } : null;

  return {
    game,
    id,
    code: asString(rec.roomCode || rec.code, id.slice(0, 6)).toUpperCase(),
    name: asString(rec.roomName || rec.name),
    isPrivate: asBool(rec.isPrivate, false),
    hasPassword: asBool(rec.hasPassword, false),
    status,
    mode: asString(rec.mode, meta.defaultMode),
    boardTheme: asString(rec.boardTheme, meta.defaultTheme),
    aiDifficulty:
      rec.aiDifficulty === 'easy' || rec.aiDifficulty === 'hard' ? rec.aiDifficulty : 'medium',
    maxPlayers: Math.max(meta.minPlayers, Math.min(meta.maxPlayers, Math.round(asNum(rec.maxPlayers, meta.maxPlayers)))),
    timeControlSec: Math.max(0, Math.round(asNum(rec.timeControlSec, 600))),
    incrementSec: Math.max(0, Math.round(asNum(rec.incrementSec, 5))),
    boardSize: Math.round(asNum(rec.boardSize, 9)),
    komi: asNum(rec.komi, 6.5),
    targetScore: Math.round(asNum(rec.targetScore, 100)),
    dominoMode: rec.dominoMode === 'block' ? 'block' : 'draw',
    hostPlayerId: asString(rec.hostActorId || rec.hostPlayerId),
    myActorId: asString(rec.myActorId) || undefined,
    mySeatIndex: typeof rec.mySeatIndex === 'number' ? rec.mySeatIndex : undefined,
    players,
    gameState: fullSnapshot,
    version: Math.max(1, Math.round(asNum(rec.version, 1))),
  };
}

export async function listBoardRooms(
  game: BoardGameSlug,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BoardRoomSummary[]> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/${game}/rooms`, {
    method: 'GET',
    token: authToken,
    headers: buildHeaders(guestToken),
    timeoutMs: 8_000,
  });
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.rooms) ? rec.rooms : Array.isArray(raw) ? raw : [];
  return arr
    .map((item) => normalizeBoardRoom(game, item))
    .filter((r): r is BoardRoomSummary => r !== null);
}

export async function createBoardRoom(
  game: BoardGameSlug,
  payload: CreateBoardRoomPayload,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BoardRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/${game}/rooms`, {
    method: 'POST',
    token: authToken,
    headers: buildHeaders(guestToken),
    body: {
      roomName: payload.name,
      name: payload.name,
      isPrivate: Boolean(payload.isPrivate),
      ...(payload.password ? { password: payload.password } : {}),
      mode: payload.mode,
      boardTheme: payload.boardTheme,
      aiDifficulty: payload.aiDifficulty,
      maxPlayers: payload.maxPlayers,
      isSoloAi: Boolean(payload.isSoloAi),
      botFill: true,
      timeControlSec: payload.timeControlSec ?? 600,
      incrementSec: payload.incrementSec ?? 5,
      boardSize: payload.boardSize ?? 9,
      komi: payload.komi ?? 6.5,
      targetScore: payload.targetScore ?? 100,
      dominoMode: payload.dominoMode ?? 'draw',
    },
    timeoutMs: 10_000,
  });
  const room = normalizeBoardRoom(game, raw);
  if (!room) throw new Error(`Failed to create ${game} room`);
  return room;
}

export async function getBoardRoom(
  game: BoardGameSlug,
  idOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BoardRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(idOrCode.trim())}`,
    {
      method: 'GET',
      token: authToken,
      headers: buildHeaders(guestToken),
      timeoutMs: 8_000,
    },
  );
  const room = normalizeBoardRoom(game, raw);
  if (!room) throw new Error(`Room not found for ${game}`);
  return room;
}

export async function joinBoardRoom(
  game: BoardGameSlug,
  idOrCode: string,
  authToken?: string | null,
  guestToken?: string | null,
  password?: string,
): Promise<BoardRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(idOrCode.trim())}/join`,
    {
      method: 'POST',
      token: authToken,
      headers: buildHeaders(guestToken),
      body: password ? { password } : {},
      timeoutMs: 8_000,
    },
  );
  const room = normalizeBoardRoom(game, raw);
  if (!room) throw new Error(`Failed to join ${game} room`);
  return room;
}

export async function leaveBoardRoom(
  game: BoardGameSlug,
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(roomId.trim())}/leave`,
    {
      method: 'POST',
      token: authToken,
      headers: buildHeaders(guestToken),
      body: {},
      timeoutMs: 6_000,
    },
  ).catch(() => {});
}

export async function deleteBoardRoom(
  game: BoardGameSlug,
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<void> {
  'background only';
  await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(roomId.trim())}`,
    {
      method: 'DELETE',
      token: authToken,
      headers: buildHeaders(guestToken),
      timeoutMs: 8_000,
    },
  );
}

export async function updateBoardRoomConfig(
  game: BoardGameSlug,
  roomId: string,
  payload: Record<string, unknown>,
  authToken?: string | null,
  guestToken?: string | null,
): Promise<BoardRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(roomId.trim())}/config`,
    {
      method: 'POST',
      token: authToken,
      headers: buildHeaders(guestToken),
      body: payload,
      timeoutMs: 8_000,
    },
  );
  const room = normalizeBoardRoom(game, raw);
  if (!room) throw new Error(`Failed to update ${game} room config`);
  return room;
}

export async function startBoardRoom(
  game: BoardGameSlug,
  roomId: string,
  authToken?: string | null,
  guestToken?: string | null,
  fillBots = true,
): Promise<BoardRoomSummary> {
  'background only';
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/rooms/${encodeURIComponent(roomId.trim())}/start`,
    {
      method: 'POST',
      token: authToken,
      headers: buildHeaders(guestToken),
      body: { fillBots, fillWithAi: fillBots },
      timeoutMs: 10_000,
    },
  );
  const room = normalizeBoardRoom(game, raw);
  if (!room) throw new Error(`Failed to start ${game} room`);
  return room;
}

export async function getBoardLeaderboard(
  game: BoardGameSlug,
  params: {
    filter?: BoardLeaderboardPlayerFilter;
    mode?: string;
    sort?: BoardLeaderboardSort;
    search?: string;
    limit?: number;
    offset?: number;
    authToken?: string | null;
    guestToken?: string | null;
  } = {},
): Promise<BoardLeaderboardResponse> {
  'background only';
  const qs = [
    `filter=${encodeURIComponent(params.filter ?? 'all')}`,
    `sort=${encodeURIComponent(params.sort ?? 'elo')}`,
    `limit=${Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)))}`,
    `offset=${Math.max(0, Math.floor(params.offset ?? 0))}`,
  ];
  if (params.mode && params.mode !== 'all') qs.push(`mode=${encodeURIComponent(params.mode)}`);
  if (params.search?.trim()) qs.push(`search=${encodeURIComponent(params.search.trim().slice(0, 40))}`);
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/leaderboard?${qs.join('&')}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildHeaders(params.guestToken),
      timeoutMs: 9_000,
    },
  );
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.entries) ? rec.entries : [];
  const norm = (row: unknown, fallbackRank: number): BoardLeaderboardEntry | null => {
    const r = asRecord(row);
    if (!r) return null;
    const eloRating = Math.max(100, Math.round(asNum(r.eloRating ?? r.elo, 1200)));
    const matchesPlayed = Math.max(0, Math.round(asNum(r.matchesPlayed ?? r.matches, 0)));
    const wins = Math.max(0, Math.round(asNum(r.wins, 0)));
    const draws = Math.max(0, Math.round(asNum(r.draws, 0)));
    const losses = Math.max(0, Math.round(asNum(r.losses, Math.max(0, matchesPlayed - wins - draws))));
    return {
      rank: normalizeLeaderboardRank(r.rank, fallbackRank),
      playerType: r.playerType === 'guest' ? 'guest' : 'user',
      playerId: asString(r.playerId || r.id),
      displayName: asString(r.displayName || r.username, 'Kỳ Thủ'),
      username: asString(r.username) || null,
      avatarUrl: asString(r.avatarUrl) || null,
      eloRating,
      peakElo: Math.max(eloRating, Math.round(asNum(r.peakElo, eloRating))),
      matchesPlayed,
      wins,
      losses,
      draws,
      winRate: computeWinRate(wins, matchesPlayed, r.winRate),
      currentStreak: Math.max(0, Math.round(asNum(r.currentStreak, 0))),
      bestStreak: Math.max(0, Math.round(asNum(r.bestStreak, 0))),
      rankTier: normalizeRankTier(r.rankTier, eloRating),
    };
  };
  const offset = Math.max(0, Math.floor(params.offset ?? 0));
  const entries = arr
    .map((item, i) => norm(item, offset + i + 1))
    .filter((e): e is BoardLeaderboardEntry => e !== null);
  return {
    entries,
    total: Math.max(entries.length, Math.round(asNum(rec?.total, entries.length))),
    myEntry: norm(rec?.myEntry ?? rec?.self ?? null, 0),
  };
}

export async function getBoardHistory(
  game: BoardGameSlug,
  params: { limit?: number; authToken?: string | null; guestToken?: string | null } = {},
): Promise<BoardMatchHistoryItem[]> {
  'background only';
  const limit = Math.max(1, Math.min(30, Math.floor(params.limit ?? 8)));
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/${game}/history?limit=${limit}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildHeaders(params.guestToken),
      timeoutMs: 8_000,
    },
  );
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.matches)
    ? rec.matches
    : Array.isArray(rec?.items)
      ? rec.items
      : Array.isArray(raw)
        ? raw
        : [];
  const out: BoardMatchHistoryItem[] = [];
  for (const row of arr) {
    const r = asRecord(row);
    if (!r) continue;
    const id = asString(r.id || r.matchId);
    if (!id) continue;
    const myRank = Math.max(1, Math.round(asNum(r.myPlacement ?? r.myRank, 1)));
    const isDraw = asBool(r.isDraw, false);
    out.push({
      id,
      roomCode: asString(r.roomCode, id.slice(0, 6)).toUpperCase(),
      mode: asString(r.mode, BOARD_GAME_META[game].defaultMode),
      winnerName: asString(r.winnerName, 'Kỳ Thủ'),
      reason: asString(r.reason),
      durationSec: Math.max(0, Math.round(asNum(r.durationSeconds ?? r.durationSec, 0))),
      myRank,
      myEloDelta: Math.round(asNum(r.myEloDelta ?? r.eloDelta, 0)),
      won: typeof r.won === 'boolean' ? r.won : !isDraw && myRank === 1,
      isDraw,
      finishedAt: asString(r.finishedAt || r.createdAt, new Date().toISOString()),
    });
  }
  return out;
}

export function readLocalBoardStats(game: BoardGameSlug): LocalBoardStats {
  const fallback: LocalBoardStats = {
    eloRating: 1200,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    currentStreak: 0,
    bestStreak: 0,
  };
  try {
    const raw = getNativeStorageItem(getBoardLocalStatsKey(game));
    if (!raw) return fallback;
    const parsed = asRecord(JSON.parse(raw));
    if (!parsed) return fallback;
    return {
      eloRating: Math.max(100, Math.round(asNum(parsed.eloRating, 1200))),
      matchesPlayed: Math.max(0, Math.round(asNum(parsed.matchesPlayed, 0))),
      wins: Math.max(0, Math.round(asNum(parsed.wins, 0))),
      losses: Math.max(0, Math.round(asNum(parsed.losses, 0))),
      draws: Math.max(0, Math.round(asNum(parsed.draws, 0))),
      currentStreak: Math.max(0, Math.round(asNum(parsed.currentStreak, 0))),
      bestStreak: Math.max(0, Math.round(asNum(parsed.bestStreak, 0))),
    };
  } catch {
    return fallback;
  }
}

export function recordLocalBoardResult(
  game: BoardGameSlug,
  res: { won?: boolean; isDraw?: boolean; eloDelta?: number },
): LocalBoardStats {
  const prev = readLocalBoardStats(game);
  const won = Boolean(res.won);
  const isDraw = Boolean(res.isDraw);
  const delta = Number.isFinite(res.eloDelta) ? Math.round(res.eloDelta ?? 0) : won ? 16 : isDraw ? 0 : -12;
  const nextStreak = won ? prev.currentStreak + 1 : 0;
  const next: LocalBoardStats = {
    eloRating: Math.max(100, prev.eloRating + delta),
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (won ? 1 : 0),
    losses: prev.losses + (!won && !isDraw ? 1 : 0),
    draws: prev.draws + (isDraw ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
  };
  try {
    setNativeStorageItem(getBoardLocalStatsKey(game), JSON.stringify(next));
  } catch {
    // Non-fatal local storage write error
  }
  return next;
}

export async function openBoardOverlay(
  payload: OpenBoardOverlayPayload,
): Promise<{ ok: boolean }> {
  'background only';
  const bridge = getNativeModulesRuntime()?.bridge;
  if (!bridge || typeof bridge.call !== 'function') {
    return { ok: false };
  }
  return new Promise((resolve) => {
    try {
      bridge.call?.(
        'minigame.openBoard',
        { ...payload, apiBaseUrl: getApiBaseUrl() },
        (res?: unknown) => {
          const rec = asRecord(res);
          resolve({ ok: rec ? Boolean(rec.ok ?? true) : true });
        },
      );
    } catch {
      resolve({ ok: false });
    }
  });
}
