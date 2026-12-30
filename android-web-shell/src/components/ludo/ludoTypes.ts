import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import {
  DEFAULT_API_BASE_URL,
  type LocaleCode,
  type ThemeMode,
  type ThemePresetId,
} from '../../shell/shellTypes';

export type LudoGameMode = 'classic_vn' | 'turbo_arcade';
export type LudoBoardTheme = 'royal_wood' | 'jade_cafe' | 'sakura_festival' | 'neon_arcade';
export type LudoCameraMode = '3d' | '2.5d' | '2d';
export type LudoSeatColor = 'red' | 'yellow' | 'green' | 'blue';
export type LudoAiDifficulty = 'easy' | 'medium' | 'hard';
export type LudoPlayerCount = 2 | 3 | 4;
export type LudoAnimSpeed = 1 | 1.5 | 2;

export type LudoHorseZone = 'stable' | 'track' | 'home';
export type LudoPhase = 'rolling' | 'selecting' | 'animating' | 'finished';
export type LudoMoveActionType = 'deploy' | 'move_die' | 'move_combined';
export type LudoLuckyOutcome = 'bonus_turn' | 'shield' | 'boost2' | 'jackpot';
export type LudoEmoteId = 'nice' | 'gg' | 'kick' | 'lucky' | 'sweat' | 'laugh' | 'oops' | 'crown';

export type LudoAnimEventType =
  | 'dice_roll'
  | 'horse_deploy'
  | 'horse_hop'
  | 'horse_capture'
  | 'tile_boost'
  | 'tile_lucky'
  | 'horse_crown'
  | 'bonus_turn'
  | 'no_moves'
  | 'match_win';

export interface LudoPathPoint {
  zone: LudoHorseZone;
  trackPos?: number;
  homeRank?: number;
  seatColor?: LudoSeatColor;
  slotIndex?: number;
}

export interface LudoHorseState {
  index: number;
  zone: LudoHorseZone;
  /** Steps walked along outer track from seat start (0..55); -1 in stable, 56+ in home */
  steps: number;
  /** Global outer track tile index (0..55); -1 if not on track */
  trackPos: number;
  /** 1..6 when inside home column, 0 otherwise */
  homeRank: number;
  /** True once horse has locked a descending crown slot (6 -> 5 -> 4 -> 3) */
  locked: boolean;
  /** Turbo lucky shield protecting horse from next capture */
  shielded: boolean;
}

export interface LudoPlayerState {
  id: string;
  seatIndex: number;
  seatColor: LudoSeatColor;
  playerType: 'user' | 'guest' | 'bot';
  playerId: string | null;
  displayName: string;
  isBot: boolean;
  horses: LudoHorseState[];
  horsesFinished: number;
  captures: number;
  timesCaptured: number;
  doubleRolls: number;
  bonusTurns: number;
  score: number;
  eloDelta: number;
  rank: number;
  connected: boolean;
}

export interface LudoCaptureTarget {
  trackPos: number;
  seatColor: LudoSeatColor;
  horseIndex: number;
  playerId?: string;
}

export interface LudoLegalMove {
  id: string;
  actionType: LudoMoveActionType;
  horseIndex: number;
  /** 0 or 1 for single die, -1 for combined / deploy pair */
  dieIndex: number;
  dieValue: number;
  path: LudoPathPoint[];
  willCapture: boolean;
  capturedPlayerId?: string | null;
  capturedHorseIndex?: number;
  captureTargets?: LudoCaptureTarget[];
  willCrown: boolean;
  targetTrack: number | null;
  targetHomeRank: number | null;
  willBoost?: boolean;
  willLucky?: boolean;
  labelVi: string;
}

export interface LudoAnimEvent {
  seq: number;
  type: LudoAnimEventType;
  actorId?: string;
  seatColor?: LudoSeatColor;
  horseIndex?: number;
  dice?: number[];
  isDouble?: boolean;
  isOneSix?: boolean;
  isBust?: boolean;
  path?: LudoPathPoint[];
  fromTrack?: number | null;
  toTrack?: number | null;
  toHomeRank?: number | null;
  capturedPlayerId?: string | null;
  capturedSeatColor?: LudoSeatColor | null;
  capturedHorseIndex?: number;
  luckyKind?: LudoLuckyOutcome | null;
  bonusReason?: string | null;
  callout?: string | null;
}

export interface LudoEmoteState {
  seq: number;
  playerId: string;
  displayName: string;
  seatColor?: LudoSeatColor;
  emoteId: LudoEmoteId;
  timestampMs: number;
}

export interface LudoActionLogEntry {
  seq: number;
  turn: number;
  actorId?: string;
  text: string;
}

export interface LudoGameState {
  matchId: string;
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  aiDifficulty: LudoAiDifficulty;
  phase: LudoPhase;
  turnNumber: number;
  currentPlayerIndex: number;
  currentPlayerId: string;
  dice: number[];
  diceUsed: boolean[];
  diceRemaining: number[];
  consecutiveDoubles: number;
  bonusTurnPending: boolean;
  legalMoves: LudoLegalMove[];
  players: LudoPlayerState[];
  winnerId: string | null;
  isDraw: boolean;
  totalCaptures: number;
  eventSeq: number;
  lastEvents: LudoAnimEvent[];
  lastEmote: LudoEmoteState | null;
  actionLog: LudoActionLogEntry[];
  rngState: number;
  startedAt: string;
  finishedAt: string | null;
  version: number;
}

export interface LudoOverlayConfig {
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
  locale: LocaleCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface LudoOverlayScoreReport {
  game: 'ludo';
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  won: boolean;
  isDraw?: boolean;
  myRank?: number;
  score: number;
  eloDelta: number;
  horsesFinished: number;
  captures: number;
  timesCaptured: number;
  doubleRolls: number;
  totalTurns: number;
  isOfflineLocal?: boolean;
  dedupeKey?: string;
  verifiedResult?: GameResultEnvelope;
}

export interface LudoRoomSnapshot {
  id: string;
  roomCode: string;
  status: 'waiting' | 'playing' | 'finished';
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  maxPlayers: LudoPlayerCount;
  aiDifficulty: LudoAiDifficulty;
  hostActorId: string;
  myActorId: string | null;
  version: number;
  rematchRoomId?: string;
  gameState: LudoGameState | null;
  verifiedResult?: GameResultEnvelope | null;
}

export type LudoOnlineActionPayload =
  | { action: 'roll' }
  | { action: 'move'; moveId?: string; horseIndex?: number; dieIndex?: number }
  | { action: 'pass' }
  | { action: 'send_emote'; emoteId: LudoEmoteId };

export interface LudoRematchEvent {
  rematchRoomId: string;
  room: LudoRoomSnapshot | null;
  version: number;
}

export const LUDO_TRACK_LENGTH = 56;
export const LUDO_HOME_ENTRY_STEPS = 55;
export const LUDO_HOME_MAX_RANK = 6;
export const LUDO_HORSES_PER_PLAYER = 4;

export const LUDO_SEAT_ORDER: readonly LudoSeatColor[] = ['red', 'blue', 'yellow', 'green'];

export const LUDO_SEAT_START: Record<LudoSeatColor, number> = {
  red: 0,
  blue: 14,
  yellow: 28,
  green: 42,
};

export const LUDO_HOME_ENTRY: Record<LudoSeatColor, number> = {
  red: 55,
  blue: 13,
  yellow: 27,
  green: 41,
};

export const LUDO_SAFE_STARS: readonly number[] = [6, 20, 34, 48];
export const LUDO_BOOST_TILES: readonly number[] = [4, 18, 32, 46];
export const LUDO_LUCKY_TILES: readonly number[] = [10, 24, 38, 52];

export const LUDO_SAFE_STAR_SET = new Set<number>(LUDO_SAFE_STARS);
export const LUDO_BOOST_TILE_SET = new Set<number>(LUDO_BOOST_TILES);
export const LUDO_LUCKY_TILE_SET = new Set<number>(LUDO_LUCKY_TILES);

export const LUDO_MUTED_STORAGE_KEY = 'cnc_minigame_ludo_muted';
export const LUDO_SPEED_STORAGE_KEY = 'cnc_minigame_ludo_speed';
export const LUDO_CAMERA_MODE_STORAGE_KEY = 'cnc_ludo_camera_mode';

export const LUDO_EMOTE_LIST: ReadonlyArray<{ id: LudoEmoteId; icon: string; labelVi: string }> = [
  { id: 'nice', icon: '👏', labelVi: 'Hay quá!' },
  { id: 'kick', icon: '💥', labelVi: 'Đá bay!' },
  { id: 'lucky', icon: '🍀', labelVi: 'Hên xui!' },
  { id: 'laugh', icon: '😆', labelVi: 'Haha!' },
  { id: 'sweat', icon: '😅', labelVi: 'Hú vía!' },
  { id: 'gg', icon: '🏆', labelVi: 'GG!' },
];

export function getSeatColorsForCount(count: LudoPlayerCount): LudoSeatColor[] {
  if (count === 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'blue', 'yellow'];
  return ['red', 'blue', 'yellow', 'green'];
}

export function isValidLudoCameraMode(v: unknown): v is LudoCameraMode {
  return v === '3d' || v === '2.5d' || v === '2d';
}

export function readPersistedLudoCameraMode(): LudoCameraMode {
  try {
    const raw =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(LUDO_CAMERA_MODE_STORAGE_KEY)
        : null;
    if (isValidLudoCameraMode(raw)) return raw;
  } catch {
    // Ignore storage access restrictions
  }
  return '3d';
}

export function writePersistedLudoCameraMode(mode: LudoCameraMode): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LUDO_CAMERA_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

export function isValidLudoMode(v: unknown): v is LudoGameMode {
  return v === 'classic_vn' || v === 'turbo_arcade';
}

export function isValidLudoTheme(v: unknown): v is LudoBoardTheme {
  return v === 'royal_wood' || v === 'jade_cafe' || v === 'sakura_festival' || v === 'neon_arcade';
}

export function isValidLudoDifficulty(v: unknown): v is LudoAiDifficulty {
  return v === 'easy' || v === 'medium' || v === 'hard';
}

export function isValidLudoSeatColor(v: unknown): v is LudoSeatColor {
  return v === 'red' || v === 'yellow' || v === 'green' || v === 'blue';
}

export function parseLudoOverlayConfig(
  raw: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl?: string;
  },
): LudoOverlayConfig {
  const rec = raw ?? {};
  const mode: LudoGameMode = isValidLudoMode(rec.mode) ? rec.mode : 'classic_vn';
  const boardTheme: LudoBoardTheme = isValidLudoTheme(rec.boardTheme)
    ? rec.boardTheme
    : 'royal_wood';
  const cameraMode: LudoCameraMode | undefined = isValidLudoCameraMode(rec.cameraMode)
    ? rec.cameraMode
    : undefined;
  const rawMax = typeof rec.maxPlayers === 'number' ? Math.round(rec.maxPlayers) : 4;
  const maxPlayers: LudoPlayerCount = rawMax <= 2 ? 2 : rawMax === 3 ? 3 : 4;
  const aiDifficulty: LudoAiDifficulty = isValidLudoDifficulty(rec.aiDifficulty)
    ? rec.aiDifficulty
    : 'medium';
  const playerType: 'user' | 'guest' = rec.playerType === 'user' ? 'user' : 'guest';
  const isGuest = typeof rec.isGuest === 'boolean' ? rec.isGuest : playerType === 'guest';
  const locale: LocaleCode = 'vi';
  const theme: ThemeMode =
    rec.theme === 'light' || rec.theme === 'dark' ? rec.theme : defaults.theme;
  const themePreset: ThemePresetId =
    typeof rec.themePreset === 'string' && rec.themePreset.trim()
      ? (rec.themePreset as ThemePresetId)
      : defaults.themePreset;

  const fallbackApi = defaults.apiBaseUrl?.trim() || DEFAULT_API_BASE_URL;
  const apiBaseUrl =
    typeof rec.apiBaseUrl === 'string' && rec.apiBaseUrl.trim()
      ? rec.apiBaseUrl.trim().replace(/\/+$/, '')
      : fallbackApi;

  const roomId =
    typeof rec.roomId === 'string' && rec.roomId.trim() ? rec.roomId.trim() : undefined;
  const roomCode =
    typeof rec.roomCode === 'string' && rec.roomCode.trim() ? rec.roomCode.trim() : undefined;
  const myPlayerId =
    typeof rec.myPlayerId === 'string' && rec.myPlayerId.trim() ? rec.myPlayerId.trim() : undefined;

  return {
    mode,
    boardTheme,
    ...(cameraMode ? { cameraMode } : {}),
    maxPlayers,
    aiDifficulty,
    isSoloAi: typeof rec.isSoloAi === 'boolean' ? rec.isSoloAi : !roomId,
    playerType,
    playerId:
      typeof rec.playerId === 'string' && rec.playerId.trim()
        ? rec.playerId.trim()
        : 'ludo-self',
    playerName:
      typeof rec.playerName === 'string' && rec.playerName.trim()
        ? rec.playerName.trim()
        : 'Kỳ Thủ Ngựa',
    isGuest,
    accessToken:
      typeof rec.accessToken === 'string' && rec.accessToken.trim()
        ? rec.accessToken.trim()
        : null,
    guestToken:
      typeof rec.guestToken === 'string' && rec.guestToken.trim() ? rec.guestToken.trim() : null,
    apiBaseUrl,
    ...(roomId ? { roomId } : {}),
    ...(roomCode ? { roomCode } : {}),
    ...(myPlayerId ? { myPlayerId } : {}),
    initialState:
      rec.initialState && typeof rec.initialState === 'object'
        ? (rec.initialState as Record<string, unknown>)
        : null,
    locale,
    theme,
    themePreset,
  };
}
