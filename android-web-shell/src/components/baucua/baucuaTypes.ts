import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import type { LocaleCode, ThemeMode, ThemePresetId } from '../../shell/shellTypes';

export const BAUCUA_FACES = ['bau', 'cua', 'tom', 'ca', 'ga', 'nai'] as const;
export type BauCuaFace = (typeof BAUCUA_FACES)[number];

export type BauCuaMode = 'classic_tet' | 'festival_chaos' | 'dealer_duel';
export type BauCuaCharmId = 'double_kim_bai' | 'lucky_shield' | 'lucky_charm';
export type BauCuaEventId = 'none' | 'red_envelope_rain' | 'golden_die' | 'super_finale';
export type BauCuaAiDifficulty = 'easy' | 'medium' | 'hard';
export type BauCuaPlayerCount = 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type BauCuaPhase = 'betting' | 'shaking' | 'peeking' | 'revealed' | 'finished';

export const BAUCUA_CHIPS = [50, 100, 200, 500] as const;

export const BAUCUA_BOT_NAMES: readonly string[] = [
  'Chú Tư Lắc Bát',
  'Cô Ba Lì Xì',
  'Bé Tí Thần Tài',
  'Ông Năm Múa Lân',
  'Chị Hai Hoa Mai',
  'Anh Bảy Pháo Hoa',
  'Bà Sáu Bánh Chưng',
];

export const BAUCUA_ALL_ASSET_FILES: readonly string[] = [
  'face-bau.webp',
  'face-cua.webp',
  'face-tom.webp',
  'face-ca.webp',
  'face-ga.webp',
  'face-nai.webp',
  'prop-bowl.webp',
  'prop-plate.webp',
  'prop-chip-gold.webp',
  'prop-jackpot-pouch.webp',
  'table-bg.webp',
  'poster.webp',
];

export interface BauCuaFaceMeta {
  id: BauCuaFace;
  labelVi: string;
  accentHex: string;
  imagePath: string;
}

export const BAUCUA_FACE_META: Record<BauCuaFace, BauCuaFaceMeta> = {
  bau: {
    id: 'bau',
    labelVi: 'Bầu',
    accentHex: '#15803d',
    imagePath: './minigames/baucua/face-bau.webp',
  },
  cua: {
    id: 'cua',
    labelVi: 'Cua',
    accentHex: '#dc2626',
    imagePath: './minigames/baucua/face-cua.webp',
  },
  tom: {
    id: 'tom',
    labelVi: 'Tôm',
    accentHex: '#ea580c',
    imagePath: './minigames/baucua/face-tom.webp',
  },
  ca: {
    id: 'ca',
    labelVi: 'Cá',
    accentHex: '#0284c7',
    imagePath: './minigames/baucua/face-ca.webp',
  },
  ga: {
    id: 'ga',
    labelVi: 'Gà',
    accentHex: '#ca8a04',
    imagePath: './minigames/baucua/face-ga.webp',
  },
  nai: {
    id: 'nai',
    labelVi: 'Nai',
    accentHex: '#9333ea',
    imagePath: './minigames/baucua/face-nai.webp',
  },
};

export interface BauCuaModeConfig {
  id: BauCuaMode;
  labelVi: string;
  totalRounds: number;
  startingCoins: number;
  minBet: number;
  maxBetPerRound: number;
  eloMult: number;
  luckyMascot: boolean;
  jackpot: boolean;
  startPot: number;
  charms: boolean;
  rotatingDealer: boolean;
  events: boolean;
}

export const BAUCUA_MODE_CONFIGS: Record<BauCuaMode, BauCuaModeConfig> = {
  classic_tet: {
    id: 'classic_tet',
    labelVi: 'Tết Truyền Thống',
    totalRounds: 8,
    startingCoins: 1000,
    minBet: 50,
    maxBetPerRound: 500,
    eloMult: 1.0,
    luckyMascot: true,
    jackpot: false,
    startPot: 0,
    charms: false,
    rotatingDealer: false,
    events: false,
  },
  festival_chaos: {
    id: 'festival_chaos',
    labelVi: 'Lễ Hội Nổ Hũ',
    totalRounds: 10,
    startingCoins: 1200,
    minBet: 50,
    maxBetPerRound: 600,
    eloMult: 1.15,
    luckyMascot: true,
    jackpot: true,
    startPot: 500,
    charms: true,
    rotatingDealer: false,
    events: true,
  },
  dealer_duel: {
    id: 'dealer_duel',
    labelVi: 'Làm Cái Tranh Tài',
    totalRounds: 6,
    startingCoins: 1500,
    minBet: 50,
    maxBetPerRound: 500,
    eloMult: 1.1,
    luckyMascot: true,
    jackpot: false,
    startPot: 0,
    charms: true,
    rotatingDealer: true,
    events: false,
  },
};

export interface BauCuaPlayerState {
  id: string;
  seatIndex: number;
  playerType: 'user' | 'guest' | 'bot';
  playerId: string | null;
  displayName: string;
  isAi: boolean;
  aiDifficulty?: BauCuaAiDifficulty;
  coins: number;
  startingCoins: number;
  bets: Record<BauCuaFace, number>;
  lastBets: Record<BauCuaFace, number>;
  locked: boolean;
  activeCharm: BauCuaCharmId | null;
  charmFace: BauCuaFace | null;
  charmsRemaining: Record<BauCuaCharmId, number>;
  roundStreak: number;
  bestStreak: number;
  roundsWon: number;
  tripleHits: number;
  jackpotsWon: number;
  dealerWins: number;
  rescuesUsed: number;
  lastRoundDelta: number;
  eloDelta?: number;
  rank?: number;
  isHost: boolean;
  connected: boolean;
}

export interface BauCuaPlayerSettlement {
  playerId: string;
  displayName: string;
  betTotal: number;
  payoutTotal: number;
  netDelta: number;
  jackpotShare: number;
  rainBonus: number;
  shieldRefund: number;
  streakBonus: number;
  wasDealer: boolean;
}

export interface BauCuaRoundHistoryEntry {
  round: number;
  dice: [BauCuaFace, BauCuaFace, BauCuaFace];
  luckyMascot: BauCuaFace | null;
  event: BauCuaEventId;
  isTriple: boolean;
  jackpotWonAmount: number;
  settlements: BauCuaPlayerSettlement[];
}

export interface BauCuaStanding {
  playerId: string;
  displayName: string;
  rank: number;
  finalCoins: number;
  netProfit: number;
  tripleHits: number;
  jackpotsWon: number;
  dealerWins: number;
  roundsWon: number;
  rescuesUsed: number;
  eloDelta: number;
  isBot: boolean;
}

export interface BauCuaGameState {
  matchId: string;
  mode: BauCuaMode;
  phase: BauCuaPhase;
  round: number;
  totalRounds: number;
  startingCoins: number;
  minBet: number;
  maxBetPerRound: number;
  roundMaxBet: number;
  dealerSeatIndex: number | null;
  luckyMascot: BauCuaFace | null;
  event: BauCuaEventId;
  jackpotPot: number;
  dice: [BauCuaFace, BauCuaFace, BauCuaFace];
  isTriple: boolean;
  players: BauCuaPlayerState[];
  history: BauCuaRoundHistoryEntry[];
  standings: BauCuaStanding[];
  winnerId: string | null;
  rngState: number;
  startedAt: string;
  finishedAt: string | null;
}

export type BauCuaActionPayload =
  | { type: 'bet'; face: BauCuaFace; amount: number }
  | { type: 'clear_bets' }
  | { type: 'repeat_bets' }
  | { type: 'use_charm'; charm: BauCuaCharmId; face?: BauCuaFace }
  | { type: 'lock_bets' }
  | { type: 'shake_reveal' }
  | { type: 'next_round' };

export interface BauCuaOverlayConfig {
  mode: BauCuaMode;
  maxPlayers: BauCuaPlayerCount;
  aiDifficulty: BauCuaAiDifficulty;
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
  playerName: string;
  isGuest: boolean;
  accessToken: string | null;
  guestToken: string | null;
  apiBaseUrl: string;
  roomId?: string;
  roomCode?: string;
  myPlayerId?: string;
  initialState?: Record<string, unknown> | null;
  locale: LocaleCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface BauCuaOverlayScoreReport {
  game: 'baucua';
  mode: BauCuaMode;
  won: boolean;
  myRank: number;
  coins: number;
  netProfit: number;
  tripleHits: number;
  jackpotsWon: number;
  dealerWins: number;
  roundsWon: number;
  eloDelta: number;
  isOfflineLocal: boolean;
  dedupeKey?: string;
  verifiedResult?: GameResultEnvelope;
}

export interface BauCuaRoomSnapshot {
  id: string;
  roomCode: string;
  status: 'waiting' | 'playing' | 'finished';
  mode: BauCuaMode;
  maxPlayers: BauCuaPlayerCount;
  aiDifficulty: BauCuaAiDifficulty;
  hostActorId: string;
  myActorId: string | null;
  gameState: BauCuaGameState | null;
  version: number;
  rematchRoomId?: string | null;
  verifiedResult?: unknown;
}

export function isValidBauCuaFace(raw: unknown): raw is BauCuaFace {
  return (
    raw === 'bau' ||
    raw === 'cua' ||
    raw === 'tom' ||
    raw === 'ca' ||
    raw === 'ga' ||
    raw === 'nai'
  );
}

export function isValidBauCuaMode(raw: unknown): raw is BauCuaMode {
  return raw === 'classic_tet' || raw === 'festival_chaos' || raw === 'dealer_duel';
}

export function isValidBauCuaCharm(raw: unknown): raw is BauCuaCharmId {
  return raw === 'double_kim_bai' || raw === 'lucky_shield' || raw === 'lucky_charm';
}

export function clampBauCuaPlayerCount(raw: unknown): BauCuaPlayerCount {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 4;
  return Math.max(2, Math.min(8, n)) as BauCuaPlayerCount;
}

export function createEmptyBets(): Record<BauCuaFace, number> {
  return { bau: 0, cua: 0, tom: 0, ca: 0, ga: 0, nai: 0 };
}

export function createInitialCharms(enabled: boolean): Record<BauCuaCharmId, number> {
  const count = enabled ? 1 : 0;
  return { double_kim_bai: count, lucky_shield: count, lucky_charm: count };
}

export function parseBauCuaOverlayConfig(
  data: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): BauCuaOverlayConfig {
  const rec = data ?? {};
  const mode: BauCuaMode = isValidBauCuaMode(rec.mode) ? rec.mode : 'festival_chaos';
  const maxPlayers = clampBauCuaPlayerCount(rec.maxPlayers);
  const rawDiff = typeof rec.aiDifficulty === 'string' ? rec.aiDifficulty : 'medium';
  const aiDifficulty: BauCuaAiDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';
  const theme: ThemeMode =
    rec.theme === 'light' || rec.theme === 'dark' ? rec.theme : defaults.theme;
  const themePreset: ThemePresetId =
    typeof rec.themePreset === 'string' && rec.themePreset.trim()
      ? (rec.themePreset as ThemePresetId)
      : defaults.themePreset;
  const playerType: 'user' | 'guest' = rec.playerType === 'user' ? 'user' : 'guest';
  const isGuest = typeof rec.isGuest === 'boolean' ? rec.isGuest : playerType === 'guest';

  return {
    mode,
    maxPlayers,
    aiDifficulty,
    isSoloAi: typeof rec.isSoloAi === 'boolean' ? rec.isSoloAi : !rec.roomId,
    playerType,
    playerId:
      typeof rec.playerId === 'string' && rec.playerId.trim()
        ? rec.playerId.trim()
        : 'baucua-self',
    playerName:
      typeof rec.playerName === 'string' && rec.playerName.trim()
        ? rec.playerName.trim()
        : 'Khách Chơi Tết',
    isGuest,
    accessToken:
      typeof rec.accessToken === 'string' && rec.accessToken.trim()
        ? rec.accessToken.trim()
        : null,
    guestToken:
      typeof rec.guestToken === 'string' && rec.guestToken.trim() ? rec.guestToken.trim() : null,
    apiBaseUrl:
      typeof rec.apiBaseUrl === 'string' && rec.apiBaseUrl.trim()
        ? rec.apiBaseUrl.trim().replace(/\/+$/, '')
        : defaults.apiBaseUrl,
    ...(typeof rec.roomId === 'string' && rec.roomId.trim() ? { roomId: rec.roomId.trim() } : {}),
    ...(typeof rec.roomCode === 'string' && rec.roomCode.trim()
      ? { roomCode: rec.roomCode.trim() }
      : {}),
    ...(typeof rec.myPlayerId === 'string' && rec.myPlayerId.trim()
      ? { myPlayerId: rec.myPlayerId.trim() }
      : {}),
    initialState:
      rec.initialState && typeof rec.initialState === 'object'
        ? (rec.initialState as Record<string, unknown>)
        : null,
    locale: 'vi',
    theme,
    themePreset,
  };
}
