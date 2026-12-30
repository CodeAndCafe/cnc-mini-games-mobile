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

export interface Projected25dPoint {
  x: number;
  y: number;
  scale: number;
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
  specular: string;
  softBg: string;
  glow: string;
  text: string;
}

export interface LudoThemePalette {
  id: LudoBoardTheme;
  labelVi: string;
  frameOuter: string;
  frameInner: string;
  frameBevel: string;
  frameTrim: string;
  boardBg: string;
  surfaceBg: string;
  surfaceBorder: string;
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
    fill: '#e11d2e',
    dark: '#88111d',
    light: '#fda4af',
    specular: '#ffe4e6',
    softBg: 'rgba(225, 29, 46, 0.14)',
    glow: 'rgba(225, 29, 46, 0.72)',
    text: '#fef2f2',
  },
  blue: {
    color: 'blue',
    nameVi: 'Xanh Dương',
    fill: '#1d74e8',
    dark: '#14418a',
    light: '#93c5fd',
    specular: '#dbeafe',
    softBg: 'rgba(29, 116, 232, 0.14)',
    glow: 'rgba(29, 116, 232, 0.72)',
    text: '#eff6ff',
  },
  yellow: {
    color: 'yellow',
    nameVi: 'Vàng',
    fill: '#eab308',
    dark: '#9a6700',
    light: '#fef08a',
    specular: '#fefce8',
    softBg: 'rgba(234, 179, 8, 0.16)',
    glow: 'rgba(234, 179, 8, 0.74)',
    text: '#fefce8',
  },
  green: {
    color: 'green',
    nameVi: 'Xanh Lá',
    fill: '#0e9f52',
    dark: '#065a2e',
    light: '#6ee7b7',
    specular: '#d1fae5',
    softBg: 'rgba(14, 159, 82, 0.14)',
    glow: 'rgba(14, 159, 82, 0.72)',
    text: '#ecfdf5',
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
    frameOuter: '#2d1508',
    frameInner: '#5b2e16',
    frameBevel: '#3e1d0c',
    frameTrim: '#d99a26',
    boardBg: '#f6eedc',
    surfaceBg: '#fcf8ee',
    surfaceBorder: '#6e3d1e',
    tileBg: '#fffdf7',
    tileAltBg: '#f7efdc',
    tileStroke: '#854d27',
    safeStarBg: '#fef3c7',
    safeStarFill: '#ca8a04',
    boostBg: '#e0f2fe',
    boostAccent: '#0284c7',
    luckyBg: '#f3e8ff',
    luckyAccent: '#7c3aed',
    centerBg: '#3e1c0a',
    centerRing: '#eab308',
    textDark: '#3e1c0a',
    textLight: '#fef3c7',
    paddockFloor: '#fffdf8',
  },
  jade_cafe: {
    id: 'jade_cafe',
    labelVi: 'Ngọc Quán Cà Phê',
    frameOuter: '#05221c',
    frameInner: '#0d473a',
    frameBevel: '#073127',
    frameTrim: '#2dd4bf',
    boardBg: '#e6f7f1',
    surfaceBg: '#f3fcf8',
    surfaceBorder: '#0f766e',
    tileBg: '#f7fefb',
    tileAltBg: '#e3f7ef',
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
    paddockFloor: '#f8fffc',
  },
  sakura_festival: {
    id: 'sakura_festival',
    labelVi: 'Lễ Hội Hoa Anh Đào',
    frameOuter: '#3f0d27',
    frameInner: '#7a1942',
    frameBevel: '#531031',
    frameTrim: '#f472b6',
    boardBg: '#fceef2',
    surfaceBg: '#fff7f9',
    surfaceBorder: '#be185d',
    tileBg: '#fffafb',
    tileAltBg: '#fde8ee',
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
    paddockFloor: '#fffbfc',
  },
  neon_arcade: {
    id: 'neon_arcade',
    labelVi: 'Neon Cyber',
    frameOuter: '#090d1b',
    frameInner: '#1b1744',
    frameBevel: '#121231',
    frameTrim: '#a855f7',
    boardBg: '#0f172a',
    surfaceBg: '#131d35',
    surfaceBorder: '#475569',
    tileBg: '#182440',
    tileAltBg: '#1e2c4d',
    tileStroke: '#475569',
    safeStarBg: '#312e81',
    safeStarFill: '#eab308',
    boostBg: '#083344',
    boostAccent: '#22d3ee',
    luckyBg: '#3b0764',
    luckyAccent: '#c084fc',
    centerBg: '#0b1121',
    centerRing: '#c084fc',
    textDark: '#f8fafc',
    textLight: '#e2e8f0',
    paddockFloor: '#15203b',
  },
};

/**
 * LOCKED Canonical Vietnamese Counter-Clockwise (CCW) 56-tile outer track (15x15 grid).
 * 4 Corners: Blue Top-Left, Red Top-Right, Yellow Bottom-Left, Green Bottom-Right.
 * Spawns (bold rings, steps=0): red=0 (col 14, row 6), blue=14 (col 6, row 0),
 *   yellow=28 (col 0, row 8), green=42 (col 8, row 14).
 * Home entry gates (steps=55): red=55 (col 14, row 7), blue=13 (col 7, row 0),
 *   yellow=27 (col 0, row 7), green=41 (col 7, row 14).
 * Safe stars: [6, 20, 34, 48] on the 4 inner cross elbows (8,6), (6,6), (6,8), (8,8).
 */
export const LUDO_TRACK_COORDS: readonly GridCoord[] = [
  // 0..13: Red arm (col 14,row 6) -> LEFT -> UP -> Blue gate (col 7,row 0)
  { col: 14, row: 6 },
  { col: 13, row: 6 },
  { col: 12, row: 6 },
  { col: 11, row: 6 },
  { col: 10, row: 6 },
  { col: 9, row: 6 },
  { col: 8, row: 6 },
  { col: 8, row: 5 },
  { col: 8, row: 4 },
  { col: 8, row: 3 },
  { col: 8, row: 2 },
  { col: 8, row: 1 },
  { col: 8, row: 0 },
  { col: 7, row: 0 },
  // 14..27: Blue arm (col 6,row 0) -> DOWN -> LEFT -> Yellow gate (col 0,row 7)
  { col: 6, row: 0 },
  { col: 6, row: 1 },
  { col: 6, row: 2 },
  { col: 6, row: 3 },
  { col: 6, row: 4 },
  { col: 6, row: 5 },
  { col: 6, row: 6 },
  { col: 5, row: 6 },
  { col: 4, row: 6 },
  { col: 3, row: 6 },
  { col: 2, row: 6 },
  { col: 1, row: 6 },
  { col: 0, row: 6 },
  { col: 0, row: 7 },
  // 28..41: Yellow arm (col 0,row 8) -> RIGHT -> DOWN -> Green gate (col 7,row 14)
  { col: 0, row: 8 },
  { col: 1, row: 8 },
  { col: 2, row: 8 },
  { col: 3, row: 8 },
  { col: 4, row: 8 },
  { col: 5, row: 8 },
  { col: 6, row: 8 },
  { col: 6, row: 9 },
  { col: 6, row: 10 },
  { col: 6, row: 11 },
  { col: 6, row: 12 },
  { col: 6, row: 13 },
  { col: 6, row: 14 },
  { col: 7, row: 14 },
  // 42..55: Green arm (col 8,row 14) -> UP -> RIGHT -> Red gate (col 14,row 7)
  { col: 8, row: 14 },
  { col: 8, row: 13 },
  { col: 8, row: 12 },
  { col: 8, row: 11 },
  { col: 8, row: 10 },
  { col: 8, row: 9 },
  { col: 8, row: 8 },
  { col: 9, row: 8 },
  { col: 10, row: 8 },
  { col: 11, row: 8 },
  { col: 12, row: 8 },
  { col: 13, row: 8 },
  { col: 14, row: 8 },
  { col: 14, row: 7 },
];

export const LUDO_HOME_COORDS: Record<LudoSeatColor, readonly GridCoord[]> = {
  red: [
    { col: 13, row: 7 },
    { col: 12, row: 7 },
    { col: 11, row: 7 },
    { col: 10, row: 7 },
    { col: 9, row: 7 },
    { col: 8, row: 7 },
  ],
  blue: [
    { col: 7, row: 1 },
    { col: 7, row: 2 },
    { col: 7, row: 3 },
    { col: 7, row: 4 },
    { col: 7, row: 5 },
    { col: 7, row: 6 },
  ],
  yellow: [
    { col: 1, row: 7 },
    { col: 2, row: 7 },
    { col: 3, row: 7 },
    { col: 4, row: 7 },
    { col: 5, row: 7 },
    { col: 6, row: 7 },
  ],
  green: [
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
  blue: { col: 0, row: 0, cols: 6, rows: 6 },
  red: { col: 9, row: 0, cols: 6, rows: 6 },
  yellow: { col: 0, row: 9, cols: 6, rows: 6 },
  green: { col: 9, row: 9, cols: 6, rows: 6 },
};

export const LUDO_STABLE_SLOTS: Record<LudoSeatColor, readonly GridCoord[]> = {
  blue: [
    { col: 2.05, row: 2.15 },
    { col: 3.95, row: 2.15 },
    { col: 2.05, row: 3.95 },
    { col: 3.95, row: 3.95 },
  ],
  red: [
    { col: 11.05, row: 2.15 },
    { col: 12.95, row: 2.15 },
    { col: 11.05, row: 3.95 },
    { col: 12.95, row: 3.95 },
  ],
  yellow: [
    { col: 2.05, row: 11.15 },
    { col: 3.95, row: 11.15 },
    { col: 2.05, row: 12.95 },
    { col: 3.95, row: 12.95 },
  ],
  green: [
    { col: 11.05, row: 11.15 },
    { col: 12.95, row: 11.15 },
    { col: 11.05, row: 12.95 },
    { col: 12.95, row: 12.95 },
  ],
};

/** Exact quadrant pip coloring (14 circles per color matching the canonical Vietnamese board). */
export function getTrackPipColor(trackPos: number): LudoSeatColor {
  const idx = ((Math.floor(trackPos) % 56) + 56) % 56;
  if (idx === 55 || idx <= 12) return 'red';
  if (idx <= 26) return 'blue';
  if (idx <= 40) return 'yellow';
  return 'green';
}

/** Returns CCW world facing angle (radians, 0 = +X right, PI/2 = +Z down) for 3D sculpted horses. */
export function getHorseFacingYaw(horse: LudoHorseState, seatColor: LudoSeatColor): number {
  if (horse.zone === 'home') {
    if (seatColor === 'red') return Math.PI;
    if (seatColor === 'blue') return -Math.PI * 0.5;
    if (seatColor === 'yellow') return 0;
    return Math.PI * 0.5;
  }
  if (horse.zone === 'track' && horse.trackPos >= 0) {
    const a = getTrackCellCoord(horse.trackPos);
    const b = getTrackCellCoord(horse.trackPos + 1);
    const dx = b.col - a.col;
    const dz = b.row - a.row;
    return Math.atan2(-dz, dx);
  }
  // Stable facing inward toward center courtyard
  if (seatColor === 'blue') return -Math.PI * 0.25;
  if (seatColor === 'red') return -Math.PI * 0.75;
  if (seatColor === 'yellow') return Math.PI * 0.25;
  return Math.PI * 0.75;
}

export function computeBoardMetrics(canvasWidth: number, canvasHeight: number): LudoBoardMetrics {
  const size = Math.max(120, Math.min(canvasWidth, canvasHeight));
  const pad = Math.round(size * 0.032);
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

const PERSP_25D_K = 0.16;
const PERSP_25D_TILT_Y = 0.76;
const PERSP_25D_SCALE = 0.83;
const PERSP_25D_Y_SHIFT = 0.035;

/** Invertible planar pinhole perspective transform for Studio 2.5D board rendering. */
export function project25dPoint(
  x: number,
  y: number,
  liftZ: number,
  metrics: LudoBoardMetrics,
): Projected25dPoint {
  const half = metrics.boardSize * 0.5;
  const nx = (x - metrics.centerX) / half;
  const ny = (y - metrics.centerY) / half;
  const denom = Math.max(0.35, 1 - PERSP_25D_K * ny);
  const scale = PERSP_25D_SCALE / denom;
  return {
    x: metrics.centerX + nx * half * scale,
    y:
      metrics.centerY +
      metrics.boardSize * PERSP_25D_Y_SHIFT +
      ny * half * PERSP_25D_TILT_Y * scale -
      liftZ * scale,
    scale,
  };
}

/** Exact analytical inverse of project25dPoint on the liftZ = 0 board plane for 2.5D hit-testing. */
export function unproject25dPoint(
  screenX: number,
  screenY: number,
  metrics: LudoBoardMetrics,
): CanvasPoint {
  const half = metrics.boardSize * 0.5;
  const dy = (screenY - (metrics.centerY + metrics.boardSize * PERSP_25D_Y_SHIFT)) / half;
  const ny = dy / (PERSP_25D_TILT_Y * PERSP_25D_SCALE + dy * PERSP_25D_K);
  const denom = Math.max(0.35, 1 - PERSP_25D_K * ny);
  const scale = PERSP_25D_SCALE / denom;
  const nx = (screenX - metrics.centerX) / (half * scale);
  return {
    x: metrics.centerX + nx * half,
    y: metrics.centerY + ny * half,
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

  const sortedMoves = [...state.legalMoves].sort((a, b) =>
    a.id === selectedMoveId ? -1 : b.id === selectedMoveId ? 1 : 0,
  );
  for (const mv of sortedMoves) {
    const dest = mv.path[mv.path.length - 1];
    if (!dest) continue;
    const pt = resolvePathPointCanvas(dest, metrics, me.seatColor, mv.horseIndex);
    if (Math.hypot(canvasX - pt.x, canvasY - pt.y) <= metrics.cellSize * 0.65) {
      return { kind: 'move_target', moveId: mv.id };
    }
  }

  const movableSet = new Set(state.legalMoves.map((m) => m.horseIndex));
  let bestHorse: number | null = null;
  let bestDist = metrics.cellSize * 0.82;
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
