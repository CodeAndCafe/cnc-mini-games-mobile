import {
  LUDO_SEAT_ORDER,
  type LudoBoardTheme,
  type LudoGameState,
  type LudoHorseState,
  type LudoPathPoint,
  type LudoSeatColor,
} from './ludoTypes';

export interface GridCoord {
  col: number;
  row: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface LudoBoardMetrics {
  size: number;
  pad: number;
  boardSize: number;
  cellSize: number;
  centerX: number;
  centerY: number;
}

export interface LudoSeatVisual {
  color: LudoSeatColor;
  nameVi: string;
  fill: string;
  dark: string;
  light: string;
  softBg: string;
  glow: string;
  text: string;
}

export interface LudoThemePalette {
  id: LudoBoardTheme;
  labelVi: string;
  frameOuter: string;
  frameInner: string;
  frameTrim: string;
  boardBg: string;
  tileBg: string;
  tileAltBg: string;
  tileStroke: string;
  safeStarBg: string;
  safeStarFill: string;
  boostBg: string;
  boostAccent: string;
  luckyBg: string;
  luckyAccent: string;
  centerBg: string;
  centerRing: string;
  textDark: string;
  textLight: string;
  paddockFloor: string;
}

export const LUDO_GRID_DIM = 15;

export const LUDO_SEAT_VISUALS: Record<LudoSeatColor, LudoSeatVisual> = {
  red: {
    color: 'red',
    nameVi: 'Đỏ',
    fill: '#ef4444',
    dark: '#991b1b',
    light: '#fca5a5',
    softBg: 'rgba(239, 68, 68, 0.22)',
    glow: 'rgba(239, 68, 68, 0.72)',
    text: '#fef2f2',
  },
  yellow: {
    color: 'yellow',
    nameVi: 'Vàng',
    fill: '#eab308',
    dark: '#a16207',
    light: '#fef08a',
    softBg: 'rgba(234, 179, 8, 0.22)',
    glow: 'rgba(234, 179, 8, 0.72)',
    text: '#fefce8',
  },
  green: {
    color: 'green',
    nameVi: 'Xanh Lá',
    fill: '#10b981',
    dark: '#065f46',
    light: '#6ee7b7',
    softBg: 'rgba(16, 185, 129, 0.22)',
    glow: 'rgba(16, 185, 129, 0.72)',
    text: '#ecfdf5',
  },
  blue: {
    color: 'blue',
    nameVi: 'Xanh Dương',
    fill: '#3b82f6',
    dark: '#1d4ed8',
    light: '#93c5fd',
    softBg: 'rgba(59, 130, 246, 0.22)',
    glow: 'rgba(59, 130, 246, 0.72)',
    text: '#eff6ff',
  },
};

export const LUDO_THEME_ORDER: readonly LudoBoardTheme[] = [
  'royal_wood',
  'jade_cafe',
  'sakura_festival',
  'neon_arcade',
];

export const LUDO_BOARD_THEMES: Record<LudoBoardTheme, LudoThemePalette> = {
  royal_wood: {
    id: 'royal_wood',
    labelVi: 'Gỗ Hoàng Gia',
    frameOuter: '#3b1f0f',
    frameInner: '#5c3118',
    frameTrim: '#d97706',
    boardBg: '#26140a',
    tileBg: '#fef3c7',
    tileAltBg: '#fde68a',
    tileStroke: '#92400e',
    safeStarBg: '#fef08a',
    safeStarFill: '#d97706',
    boostBg: '#cffafe',
    boostAccent: '#0284c7',
    luckyBg: '#f3e8ff',
    luckyAccent: '#7c3aed',
    centerBg: '#451a03',
    centerRing: '#eab308',
    textDark: '#451a03',
    textLight: '#fef3c7',
    paddockFloor: '#341a0d',
  },
  jade_cafe: {
    id: 'jade_cafe',
    labelVi: 'Ngọc Quán Cà Phê',
    frameOuter: '#062c24',
    frameInner: '#0d4a3c',
    frameTrim: '#14b8a6',
    boardBg: '#041f19',
    tileBg: '#ecfdf5',
    tileAltBg: '#d1fae5',
    tileStroke: '#0f766e',
    safeStarBg: '#fef9c3',
    safeStarFill: '#ca8a04',
    boostBg: '#e0f2fe',
    boostAccent: '#0284c7',
    luckyBg: '#ede9fe',
    luckyAccent: '#7c3aed',
    centerBg: '#064e3b',
    centerRing: '#2dd4bf',
    textDark: '#064e3b',
    textLight: '#ecfdf5',
    paddockFloor: '#08332a',
  },
  sakura_festival: {
    id: 'sakura_festival',
    labelVi: 'Lễ Hội Hoa Anh Đào',
    frameOuter: '#4c1130',
    frameInner: '#831843',
    frameTrim: '#f472b6',
    boardBg: '#2e0b1f',
    tileBg: '#fff1f2',
    tileAltBg: '#ffe4e6',
    tileStroke: '#be185d',
    safeStarBg: '#fef08a',
    safeStarFill: '#ea580c',
    boostBg: '#e0f2fe',
    boostAccent: '#0284c7',
    luckyBg: '#f3e8ff',
    luckyAccent: '#9333ea',
    centerBg: '#500724',
    centerRing: '#f9a8d4',
    textDark: '#500724',
    textLight: '#fff1f2',
    paddockFloor: '#3f0e28',
  },
  neon_arcade: {
    id: 'neon_arcade',
    labelVi: 'Neon Cyber',
    frameOuter: '#0f172a',
    frameInner: '#1e1b4b',
    frameTrim: '#8b5cf6',
    boardBg: '#090d1f',
    tileBg: '#1e293b',
    tileAltBg: '#273549',
    tileStroke: '#475569',
    safeStarBg: '#312e81',
    safeStarFill: '#eab308',
    boostBg: '#083344',
    boostAccent: '#22d3ee',
    luckyBg: '#3b0764',
    luckyAccent: '#c084fc',
    centerBg: '#111827',
    centerRing: '#a855f7',
    textDark: '#f8fafc',
    textLight: '#e2e8f0',
    paddockFloor: '#111936',
  },
};

/**
 * Exact 56-tile clockwise outer track on a 15x15 Vietnamese Co Ca Ngua board.
 * Quadrant starts: red=0 (0,6), yellow=14 (8,0), green=28 (14,8), blue=42 (6,14).
 * Safe stars: [6, 20, 34, 48] sit on the 4 inner cross elbows (6,6), (8,6), (8,8), (6,8).
 * Home entry gates: red=55 (0,7), yellow=13 (7,0), green=27 (14,7), blue=41 (7,14).
 */
export const LUDO_TRACK_COORDS: readonly GridCoord[] = [
  // Red quadrant 0..13
  { col: 0, row: 6 },
  { col: 1, row: 6 },
  { col: 2, row: 6 },
  { col: 3, row: 6 },
  { col: 4, row: 6 },
  { col: 5, row: 6 },
  { col: 6, row: 6 },
  { col: 6, row: 5 },
  { col: 6, row: 4 },
  { col: 6, row: 3 },
  { col: 6, row: 2 },
  { col: 6, row: 1 },
  { col: 6, row: 0 },
  { col: 7, row: 0 },
  // Yellow quadrant 14..27
  { col: 8, row: 0 },
  { col: 8, row: 1 },
  { col: 8, row: 2 },
  { col: 8, row: 3 },
  { col: 8, row: 4 },
  { col: 8, row: 5 },
  { col: 8, row: 6 },
  { col: 9, row: 6 },
  { col: 10, row: 6 },
  { col: 11, row: 6 },
  { col: 12, row: 6 },
  { col: 13, row: 6 },
  { col: 14, row: 6 },
  { col: 14, row: 7 },
  // Green quadrant 28..41
  { col: 14, row: 8 },
  { col: 13, row: 8 },
  { col: 12, row: 8 },
  { col: 11, row: 8 },
  { col: 10, row: 8 },
  { col: 9, row: 8 },
  { col: 8, row: 8 },
  { col: 8, row: 9 },
  { col: 8, row: 10 },
  { col: 8, row: 11 },
  { col: 8, row: 12 },
  { col: 8, row: 13 },
  { col: 8, row: 14 },
  { col: 7, row: 14 },
  // Blue quadrant 42..55
  { col: 6, row: 14 },
  { col: 6, row: 13 },
  { col: 6, row: 12 },
  { col: 6, row: 11 },
  { col: 6, row: 10 },
  { col: 6, row: 9 },
  { col: 6, row: 8 },
  { col: 5, row: 8 },
  { col: 4, row: 8 },
  { col: 3, row: 8 },
  { col: 2, row: 8 },
  { col: 1, row: 8 },
  { col: 0, row: 8 },
  { col: 0, row: 7 },
];

export const LUDO_HOME_COORDS: Record<LudoSeatColor, readonly GridCoord[]> = {
  red: [
    { col: 1, row: 7 },
    { col: 2, row: 7 },
    { col: 3, row: 7 },
    { col: 4, row: 7 },
    { col: 5, row: 7 },
    { col: 6, row: 7 },
  ],
  yellow: [
    { col: 7, row: 1 },
    { col: 7, row: 2 },
    { col: 7, row: 3 },
    { col: 7, row: 4 },
    { col: 7, row: 5 },
    { col: 7, row: 6 },
  ],
  green: [
    { col: 13, row: 7 },
    { col: 12, row: 7 },
    { col: 11, row: 7 },
    { col: 10, row: 7 },
    { col: 9, row: 7 },
    { col: 8, row: 7 },
  ],
  blue: [
    { col: 7, row: 13 },
    { col: 7, row: 12 },
    { col: 7, row: 11 },
    { col: 7, row: 10 },
    { col: 7, row: 9 },
    { col: 7, row: 8 },
  ],
};

export const LUDO_PADDOCK_RECTS: Record<
  LudoSeatColor,
  { col: number; row: number; cols: number; rows: number }
> = {
  red: { col: 0, row: 0, cols: 6, rows: 6 },
  yellow: { col: 9, row: 0, cols: 6, rows: 6 },
  green: { col: 9, row: 9, cols: 6, rows: 6 },
  blue: { col: 0, row: 9, cols: 6, rows: 6 },
};

export const LUDO_STABLE_SLOTS: Record<LudoSeatColor, readonly GridCoord[]> = {
  red: [
    { col: 1.85, row: 2.05 },
    { col: 4.15, row: 2.05 },
    { col: 1.85, row: 4.15 },
    { col: 4.15, row: 4.15 },
  ],
  yellow: [
    { col: 10.85, row: 2.05 },
    { col: 13.15, row: 2.05 },
    { col: 10.85, row: 4.15 },
    { col: 13.15, row: 4.15 },
  ],
  green: [
    { col: 10.85, row: 11.05 },
    { col: 13.15, row: 11.05 },
    { col: 10.85, row: 13.15 },
    { col: 13.15, row: 13.15 },
  ],
  blue: [
    { col: 1.85, row: 11.05 },
    { col: 4.15, row: 11.05 },
    { col: 1.85, row: 13.15 },
    { col: 4.15, row: 13.15 },
  ],
};

export function computeBoardMetrics(canvasWidth: number, canvasHeight: number): LudoBoardMetrics {
  const size = Math.max(120, Math.min(canvasWidth, canvasHeight));
  const pad = Math.round(size * 0.025);
  const boardSize = size - pad * 2;
  const cellSize = boardSize / LUDO_GRID_DIM;
  return {
    size,
    pad,
    boardSize,
    cellSize,
    centerX: pad + 7.5 * cellSize,
    centerY: pad + 7.5 * cellSize,
  };
}

export function gridCenterToCanvas(
  col: number,
  row: number,
  metrics: LudoBoardMetrics,
): CanvasPoint {
  return {
    x: metrics.pad + (col + 0.5) * metrics.cellSize,
    y: metrics.pad + (row + 0.5) * metrics.cellSize,
  };
}

export function getTrackCellCoord(trackPos: number): GridCoord {
  const idx = ((Math.floor(trackPos) % 56) + 56) % 56;
  return LUDO_TRACK_COORDS[idx];
}

export function getHomeCellCoord(seatColor: LudoSeatColor, homeRank: number): GridCoord {
  const clamped = Math.max(1, Math.min(6, Math.floor(homeRank)));
  return LUDO_HOME_COORDS[seatColor][clamped - 1];
}

export function getStableSlotCoord(seatColor: LudoSeatColor, horseIndex: number): GridCoord {
  const idx = Math.max(0, Math.min(3, Math.floor(horseIndex)));
  return LUDO_STABLE_SLOTS[seatColor][idx];
}

export function resolvePathPointCanvas(
  pt: LudoPathPoint,
  metrics: LudoBoardMetrics,
  fallbackSeat: LudoSeatColor = 'red',
  fallbackSlot = 0,
): CanvasPoint {
  if (pt.zone === 'track' && typeof pt.trackPos === 'number' && pt.trackPos >= 0) {
    const c = getTrackCellCoord(pt.trackPos);
    return gridCenterToCanvas(c.col, c.row, metrics);
  }
  if (pt.zone === 'home' && typeof pt.homeRank === 'number' && pt.homeRank >= 1) {
    const c = getHomeCellCoord(pt.seatColor ?? fallbackSeat, pt.homeRank);
    return gridCenterToCanvas(c.col, c.row, metrics);
  }
  const slot = getStableSlotCoord(pt.seatColor ?? fallbackSeat, pt.slotIndex ?? fallbackSlot);
  return {
    x: metrics.pad + slot.col * metrics.cellSize,
    y: metrics.pad + slot.row * metrics.cellSize,
  };
}

export function resolveHorseCanvasPoint(
  horse: LudoHorseState,
  seatColor: LudoSeatColor,
  metrics: LudoBoardMetrics,
  stackIndex = 0,
  stackCount = 1,
): CanvasPoint {
  let base: CanvasPoint;
  if (horse.zone === 'stable') {
    const s = getStableSlotCoord(seatColor, horse.index);
    base = {
      x: metrics.pad + s.col * metrics.cellSize,
      y: metrics.pad + s.row * metrics.cellSize,
    };
  } else if (horse.zone === 'track') {
    const c = getTrackCellCoord(horse.trackPos);
    base = gridCenterToCanvas(c.col, c.row, metrics);
  } else {
    const c = getHomeCellCoord(seatColor, horse.homeRank);
    base = gridCenterToCanvas(c.col, c.row, metrics);
  }

  if (stackCount <= 1) return base;
  const spread = metrics.cellSize * 0.22;
  const angle = (stackIndex / stackCount) * Math.PI * 2 - Math.PI / 4;
  return {
    x: base.x + Math.cos(angle) * spread,
    y: base.y + Math.sin(angle) * spread,
  };
}

export type LudoCanvasHit =
  | { kind: 'dice' }
  | { kind: 'move_target'; moveId: string }
  | { kind: 'horse'; horseIndex: number }
  | null;

export function hitTestLudoBoard(
  canvasX: number,
  canvasY: number,
  state: LudoGameState,
  localActorId: string,
  selectedMoveId: string | null,
  metrics: LudoBoardMetrics,
): LudoCanvasHit {
  const distToCenter = Math.hypot(canvasX - metrics.centerX, canvasY - metrics.centerY);
  if (
    state.phase === 'rolling' &&
    state.currentPlayerId === localActorId &&
    distToCenter <= metrics.cellSize * 1.45
  ) {
    return { kind: 'dice' };
  }

  if (state.phase !== 'selecting' || state.currentPlayerId !== localActorId) {
    return null;
  }

  const me = state.players.find((p) => p.id === localActorId);
  if (!me) return null;

  // 1. Check destination beacons first (especially for currently selected move/horse)
  const sortedMoves = [...state.legalMoves].sort((a, b) =>
    a.id === selectedMoveId ? -1 : b.id === selectedMoveId ? 1 : 0,
  );
  for (const mv of sortedMoves) {
    const dest = mv.path[mv.path.length - 1];
    if (!dest) continue;
    const pt = resolvePathPointCanvas(dest, metrics, me.seatColor, mv.horseIndex);
    if (Math.hypot(canvasX - pt.x, canvasY - pt.y) <= metrics.cellSize * 0.62) {
      return { kind: 'move_target', moveId: mv.id };
    }
  }

  // 2. Check movable horses owned by local player
  const movableSet = new Set(state.legalMoves.map((m) => m.horseIndex));
  let bestHorse: number | null = null;
  let bestDist = metrics.cellSize * 0.78;
  for (const h of me.horses) {
    if (!movableSet.has(h.index)) continue;
    const pt = resolveHorseCanvasPoint(h, me.seatColor, metrics);
    const d = Math.hypot(canvasX - pt.x, canvasY - pt.y);
    if (d < bestDist) {
      bestDist = d;
      bestHorse = h.index;
    }
  }
  if (bestHorse !== null) {
    return { kind: 'horse', horseIndex: bestHorse };
  }

  return null;
}

export function getNextBoardTheme(current: LudoBoardTheme): LudoBoardTheme {
  const idx = LUDO_THEME_ORDER.indexOf(current);
  return LUDO_THEME_ORDER[(idx + 1) % LUDO_THEME_ORDER.length];
}

export function getSeatLabelVi(color: LudoSeatColor): string {
  return LUDO_SEAT_VISUALS[color]?.nameVi ?? LUDO_SEAT_ORDER[0];
}
