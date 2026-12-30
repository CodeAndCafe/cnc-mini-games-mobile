import type { GameResultEnvelope } from '../../lib/gameResultCore';
import type { LocaleCode, ThemeMode, ThemePresetId } from '../../shell/shellTypes';

export type BoardGameSlug = 'chess' | 'xiangqi' | 'domino' | 'go';
export type BoardAiDifficulty = 'easy' | 'medium' | 'hard';
export type BoardAIDifficulty = BoardAiDifficulty;
export type BoardSoundEvent = 'move' | 'capture' | 'check' | 'pass' | 'draw' | 'win' | 'lose' | 'illegal';

// --- Chess Snapshot Contract ---

export type ChessSide = 'white' | 'black';

export interface ChessLegalMove {
  from: string;
  to: string;
  san: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  isCapture: boolean;
  isCastle?: boolean;
  isEnPassant?: boolean;
}

export interface ChessLastMove {
  from: string;
  to: string;
  san: string;
  piece: string;
  captured?: string;
}

export interface ChessMoveRecord {
  ply: number;
  color: ChessSide;
  san: string;
  from: string;
  to: string;
}

export interface ChessSnapshot {
  board: string[][];
  turn: ChessSide;
  castling: { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean };
  enPassant: string;
  halfMoveClock: number;
  fullMoveNumber: number;
  inCheck: boolean;
  checkSquare: string;
  legalMoves: ChessLegalMove[];
  lastMove: ChessLastMove | null;
  capturedByWhite: string[];
  capturedByBlack: string[];
  materialDiff: number;
  moves: ChessMoveRecord[];
  drawOfferBy: '' | ChessSide;
  timeLeftMs: { white: number; black: number };
  outcome: BoardMatchOutcome | null;
}

// --- Xiangqi Snapshot Contract ---

export type XiangqiSide = 'red' | 'black';

export interface XiangqiCoord {
  row: number;
  col: number;
}

export interface XiangqiLegalMove {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  notation: string;
  isCapture: boolean;
  screenPos?: XiangqiCoord;
}

export interface XiangqiLastMove {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  piece: string;
  captured?: string;
  notation: string;
}

export interface XiangqiMoveRecord {
  ply: number;
  side: XiangqiSide;
  notation: string;
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
}

export interface XiangqiSnapshot {
  board: string[][];
  turn: XiangqiSide;
  inCheck: boolean;
  checkPos: XiangqiCoord | null;
  legalMoves: XiangqiLegalMove[];
  lastMove: XiangqiLastMove | null;
  capturedByRed: string[];
  capturedByBlack: string[];
  materialDiff: number;
  moves: XiangqiMoveRecord[];
  drawOfferBy: '' | XiangqiSide;
  timeLeftMs: { red: number; black: number };
  outcome: BoardMatchOutcome | null;
}

export interface BoardMatchOutcome {
  finished: boolean;
  winnerSeat: number;
  winnerSide: string;
  reason: string;
  scores: number[];
  summaryText: string;
}

export interface BoardSeatPlayer {
  actorId: string;
  displayName: string;
  avatarUrl?: string;
  playerType: 'user' | 'guest' | 'bot';
  isHost: boolean;
  isBot: boolean;
  isReady: boolean;
  seatIndex: number;
  seatSide: string;
  timeLeftMs: number;
  score: number;
  connected: boolean;
}

export interface BoardRoomSnapshotDTO {
  game: BoardGameSlug;
  id: string;
  roomCode?: string;
  roomName: string;
  status: 'waiting' | 'playing' | 'finished';
  hostActorId: string;
  myActorId?: string;
  mySeatIndex?: number;
  hasPassword: boolean;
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
  version: number;
  players: BoardSeatPlayer[];
  state: Record<string, unknown> | null;
  outcome: BoardMatchOutcome | null;
  updatedAt?: string;
}

export interface BoardActionDispatch {
  type: string;
  payload?: Record<string, unknown>;
}

export interface BoardCanvasProps<TSnapshot = unknown> {
  snapshot: TSnapshot;
  mySeatIndex: number;
  themeSkin: string;
  polarity: ThemeMode;
  flipped?: boolean;
  disabled?: boolean;
  onAction: (action: BoardActionDispatch) => void;
  onPlaySound?: (sound: BoardSoundEvent) => void;
}

export interface BoardOverlayConfig {
  game: BoardGameSlug;
  mode: string;
  boardTheme: string;
  aiDifficulty: BoardAiDifficulty;
  maxPlayers: number;
  timeControlSec: number;
  incrementSec: number;
  boardSize: 9 | 13 | 19;
  komi: number;
  targetScore: number;
  dominoMode: 'draw' | 'block';
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
  playerName: string;
  isGuest: boolean;
  accessToken: string | null;
  guestToken: string | null;
  roomId: string | null;
  roomCode: string | null;
  myPlayerId: string | null;
  initialState: Record<string, unknown> | null;
  apiBaseUrl: string;
  locale: LocaleCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface BoardOverlayScoreReport {
  game: BoardGameSlug;
  mode: string;
  boardTheme: string;
  won: boolean;
  isDraw: boolean;
  myRank: number;
  score: number;
  eloDelta: number;
  isOfflineLocal: boolean;
  dedupeKey: string;
  verifiedResult: GameResultEnvelope;
}

const DEFAULT_MODE_BY_GAME: Record<BoardGameSlug, string> = {
  chess: 'rapid',
  xiangqi: 'rapid',
  domino: 'draw',
  go: 'go_9',
};

const DEFAULT_THEME_BY_GAME: Record<BoardGameSlug, string> = {
  chess: 'obsidian_marble',
  xiangqi: 'imperial_rosewood',
  domino: 'monte_carlo_emerald',
  go: 'kyoto_hinoki',
};

export function isBoardGameSlug(raw: unknown): raw is BoardGameSlug {
  return raw === 'chess' || raw === 'xiangqi' || raw === 'domino' || raw === 'go';
}

export function parseBoardOverlayConfig(
  raw: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): BoardOverlayConfig {
  const data = raw ?? {};
  const game: BoardGameSlug = isBoardGameSlug(data.game) ? data.game : 'chess';
  const rawMode = typeof data.mode === 'string' && data.mode.trim() ? data.mode.trim() : DEFAULT_MODE_BY_GAME[game];
  const rawTheme =
    typeof data.boardTheme === 'string' && data.boardTheme.trim()
      ? data.boardTheme.trim()
      : DEFAULT_THEME_BY_GAME[game];
  const aiDifficulty: BoardAiDifficulty =
    data.aiDifficulty === 'easy' || data.aiDifficulty === 'hard' ? data.aiDifficulty : 'medium';
  const rawBoardSize = typeof data.boardSize === 'number' ? Math.round(data.boardSize) : rawMode === 'go_19' ? 19 : rawMode === 'go_13' ? 13 : 9;
  const boardSize: 9 | 13 | 19 = rawBoardSize === 19 ? 19 : rawBoardSize === 13 ? 13 : 9;
  const komi = typeof data.komi === 'number' && Number.isFinite(data.komi) ? data.komi : boardSize === 19 ? 7.5 : 6.5;
  const maxPlayers =
    game === 'domino' && typeof data.maxPlayers === 'number'
      ? Math.max(2, Math.min(4, Math.round(data.maxPlayers)))
      : 2;
  const timeControlSec =
    typeof data.timeControlSec === 'number' && Number.isFinite(data.timeControlSec)
      ? Math.max(0, Math.round(data.timeControlSec))
      : game === 'domino'
        ? 0
        : 600;
  const incrementSec =
    typeof data.incrementSec === 'number' && Number.isFinite(data.incrementSec)
      ? Math.max(0, Math.round(data.incrementSec))
      : game === 'domino'
        ? 0
        : 5;
  const targetScore =
    typeof data.targetScore === 'number' && [1, 50, 100].includes(Math.round(data.targetScore))
      ? Math.round(data.targetScore)
      : 100;
  const dominoMode: 'draw' | 'block' =
    data.dominoMode === 'block' || rawMode === 'block' ? 'block' : 'draw';
  const playerType: 'user' | 'guest' = data.playerType === 'user' ? 'user' : 'guest';
  const playerId =
    typeof data.playerId === 'string' && data.playerId.trim() ? data.playerId.trim() : 'guest-board';
  const playerName =
    typeof data.playerName === 'string' && data.playerName.trim() ? data.playerName.trim() : 'Kỳ Thủ';

  return {
    game,
    mode: rawMode,
    boardTheme: rawTheme,
    aiDifficulty,
    maxPlayers,
    timeControlSec,
    incrementSec,
    boardSize,
    komi,
    targetScore,
    dominoMode,
    isSoloAi: typeof data.isSoloAi === 'boolean' ? data.isSoloAi : !data.roomId,
    playerType,
    playerId,
    playerName,
    isGuest: typeof data.isGuest === 'boolean' ? data.isGuest : playerType === 'guest',
    accessToken: typeof data.accessToken === 'string' && data.accessToken.trim() ? data.accessToken.trim() : null,
    guestToken: typeof data.guestToken === 'string' && data.guestToken.trim() ? data.guestToken.trim() : null,
    roomId: typeof data.roomId === 'string' && data.roomId.trim() ? data.roomId.trim() : null,
    roomCode: typeof data.roomCode === 'string' && data.roomCode.trim() ? data.roomCode.trim().toUpperCase() : null,
    myPlayerId: typeof data.myPlayerId === 'string' && data.myPlayerId.trim() ? data.myPlayerId.trim() : playerId,
    initialState: data.initialState && typeof data.initialState === 'object' ? (data.initialState as Record<string, unknown>) : null,
    apiBaseUrl: typeof data.apiBaseUrl === 'string' && data.apiBaseUrl.trim() ? data.apiBaseUrl.trim() : defaults.apiBaseUrl,
    locale: data.locale === 'vi' ? 'vi' : defaults.locale,
    theme: data.theme === 'light' || data.theme === 'dark' ? data.theme : defaults.theme,
    themePreset: typeof data.themePreset === 'string' && data.themePreset.trim() ? (data.themePreset.trim() as ThemePresetId) : defaults.themePreset,
  };
}
