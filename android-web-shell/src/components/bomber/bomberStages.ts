import {
  BOMBER_COLS,
  BOMBER_ROWS,
  tileIndex,
  type BomberEnemyKind,
  type BomberMapId,
  type BomberPowerUpKind,
  type BomberTileKind,
} from './bomberTypes';

export interface BomberMapPalette {
  bgHex: string;
  floorA: string;
  floorB: string;
  wallTop: string;
  wallSide: string;
  brickTop: string;
  brickTrim: string;
  accentHex: string;
  ambientGlow: string;
}

export interface BomberMapSpec {
  id: BomberMapId;
  nameVi: string;
  subtitleVi: string;
  mechanicTagVi: string;
  palette: BomberMapPalette;
  layout: readonly string[];
  crateFillRatio: number;
  hasLavaCycle?: boolean;
  hasLaserCycle?: boolean;
  torchlightRadius?: number;
}

export interface BomberStageEnemySpawn {
  kind: BomberEnemyKind;
  col: number;
  row: number;
}

export interface BomberStageSecretCrate {
  col: number;
  row: number;
  item: BomberPowerUpKind;
}

export interface BomberStageSpec {
  stageNumber: number;
  nameVi: string;
  subtitleVi: string;
  mechanicSummaryVi: string;
  mapId: BomberMapId;
  timeLimitSec: number;
  isSecret?: boolean;
  bossNameVi?: string;
  layout: readonly string[];
  enemies: readonly BomberStageEnemySpawn[];
  secretCrates: readonly BomberStageSecretCrate[];
  guaranteedPowerUps: readonly BomberPowerUpKind[];
  hasLavaCycle?: boolean;
  hasLaserCycle?: boolean;
  torchlightRadius?: number;
  tagServerCrates?: boolean;
}

const CHAR_TO_TILE: Record<string, BomberTileKind> = {
  '#': 'wall',
  '.': 'empty',
  B: 'brick',
  O: 'barrel',
  I: 'ice',
  '^': 'conveyor_u',
  v: 'conveyor_d',
  '<': 'conveyor_l',
  '>': 'conveyor_r',
  A: 'portal_a',
  P: 'portal_b',
  C: 'cracked',
  L: 'lava',
  V: 'lava_vent',
  S: 'switch',
  G: 'gate',
  M: 'mine',
  U: 'bush',
  '1': 'oneway_u',
  '2': 'oneway_d',
  '3': 'oneway_l',
  '4': 'oneway_r',
  H: 'laser_h',
  X: 'laser_v',
};

export function parseBomberLayout(rows: readonly string[]): BomberTileKind[] {
  const grid: BomberTileKind[] = new Array(BOMBER_COLS * BOMBER_ROWS).fill('empty');
  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    const line = rows[r] ?? '';
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      const ch = line[c] ?? '.';
      grid[tileIndex(c, r)] = CHAR_TO_TILE[ch] ?? 'empty';
    }
  }
  return grid;
}

export const ARENA_SPAWN_POINTS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 1, row: 1 },
  { col: BOMBER_COLS - 2, row: BOMBER_ROWS - 2 },
  { col: BOMBER_COLS - 2, row: 1 },
  { col: 1, row: BOMBER_ROWS - 2 },
];

export function isSpawnSafeCell(col: number, row: number): boolean {
  for (const sp of ARENA_SPAWN_POINTS) {
    if (Math.abs(col - sp.col) + Math.abs(row - sp.row) <= 1) return true;
  }
  return false;
}

export const BOMBER_MAPS: Record<BomberMapId, BomberMapSpec> = {
  cafe_plaza: {
    id: 'cafe_plaza',
    nameVi: 'Quán Cà Phê Phố Cổ',
    subtitleVi: 'Thùng dầu nổ lan 3x3 & gạch cổ điển',
    mechanicTagVi: 'Thùng Dầu 3x3',
    palette: {
      bgHex: '#1c1917',
      floorA: '#3f352c',
      floorB: '#352c24',
      wallTop: '#78716c',
      wallSide: '#44403c',
      brickTop: '#b45309',
      brickTrim: '#78350f',
      accentHex: '#ea580c',
      ambientGlow: 'rgba(234, 88, 12, 0.16)',
    },
    crateFillRatio: 0.48,
    layout: [
      '###############',
      '#..B..O.O..B..#',
      '#.#B#.#.#.#B#.#',
      '#BB..B...B..BB#',
      '#.#.#.O.O.#.#.#',
      '#..B..B.B..B..#',
      '#.#.#.O.O.#.#.#',
      '#BB..B...B..BB#',
      '#.#B#.#.#.#B#.#',
      '#..B..O.O..B..#',
      '###############',
    ],
  },
  ice_cavern: {
    id: 'ice_cavern',
    nameVi: 'Hang Băng Bắc Cực',
    subtitleVi: 'Sàn băng trơn trượt & bom trượt cực nhanh',
    mechanicTagVi: 'Sàn Băng Trơn',
    palette: {
      bgHex: '#0c192c',
      floorA: '#1e3a5f',
      floorB: '#172e4c',
      wallTop: '#93c5fd',
      wallSide: '#3b82f6',
      brickTop: '#38bdf8',
      brickTrim: '#0369a1',
      accentHex: '#38bdf8',
      ambientGlow: 'rgba(56, 189, 248, 0.18)',
    },
    crateFillRatio: 0.44,
    layout: [
      '###############',
      '#..I.IBBBI.I..#',
      '#.#I#I#I#I#I#.#',
      '#..IIIIIIIII..#',
      '#.#I#B#I#B#I#.#',
      '#BIII..O..IIIB#',
      '#.#I#B#I#B#I#.#',
      '#..IIIIIIIII..#',
      '#.#I#I#I#I#I#.#',
      '#..I.IBBBI.I..#',
      '###############',
    ],
  },
  conveyor_factory: {
    id: 'conveyor_factory',
    nameVi: 'Nhà Máy Băng Chuyền',
    subtitleVi: 'Băng chuyền đẩy bom & công tắc mở cổng laser',
    mechanicTagVi: 'Băng Chuyền',
    palette: {
      bgHex: '#18181b',
      floorA: '#27272a',
      floorB: '#1f1f23',
      wallTop: '#71717a',
      wallSide: '#3f3f46',
      brickTop: '#ca8a04',
      brickTrim: '#854d0e',
      accentHex: '#eab308',
      ambientGlow: 'rgba(234, 179, 8, 0.16)',
    },
    crateFillRatio: 0.42,
    layout: [
      '###############',
      '#..B>>>>>>>B..#',
      '#.#^#B#.#B#v#.#',
      '#..^..S.G..v..#',
      '#.#^#.#O#.#v#.#',
      '#..^..B.B..v..#',
      '#.#^#.#O#.#v#.#',
      '#..^..G.S..v..#',
      '#.#^#B#.#B#v#.#',
      '#..B<<<<<<<B..#',
      '###############',
    ],
  },
  portal_lab: {
    id: 'portal_lab',
    nameVi: 'Phòng Thí Nghiệm Cổng Dịch Chuyển',
    subtitleVi: 'Cổng A <-> B dịch chuyển người chơi & bom đá',
    mechanicTagVi: 'Cổng Dịch Chuyển',
    palette: {
      bgHex: '#130f26',
      floorA: '#251e45',
      floorB: '#1d1738',
      wallTop: '#a78bfa',
      wallSide: '#5b21b6',
      brickTop: '#8b5cf6',
      brickTrim: '#4c1d95',
      accentHex: '#c084fc',
      ambientGlow: 'rgba(168, 85, 247, 0.18)',
    },
    crateFillRatio: 0.44,
    layout: [
      '###############',
      '#..B..A.B..B..#',
      '#.#B#.#.#.#B#.#',
      '#..B..B.B..B..#',
      '#.#.#B#O#B#.#.#',
      '#..A..B.B..P..#',
      '#.#.#B#O#B#.#.#',
      '#..B..B.B..B..#',
      '#.#B#.#.#.#B#.#',
      '#..B..B.P..B..#',
      '###############',
    ],
  },
  lava_forge: {
    id: 'lava_forge',
    nameVi: 'Hầm Mỏ Dung Nham',
    subtitleVi: 'Sàn nứt sập thành dung nham & mạch phun định kỳ',
    mechanicTagVi: 'Dung Nham',
    palette: {
      bgHex: '#1c0a0a',
      floorA: '#3b1c1a',
      floorB: '#2d1413',
      wallTop: '#991b1b',
      wallSide: '#450a0a',
      brickTop: '#ea580c',
      brickTrim: '#7c2d12',
      accentHex: '#f97316',
      ambientGlow: 'rgba(249, 115, 22, 0.2)',
    },
    crateFillRatio: 0.4,
    hasLavaCycle: true,
    layout: [
      '###############',
      '#..B.C.V.C.B..#',
      '#.#C#.#.#.#C#.#',
      '#..C.B.O.B.C..#',
      '#.#.#C#L#C#.#.#',
      '#..V.B.C.B.V..#',
      '#.#.#C#L#C#.#.#',
      '#..C.B.O.B.C..#',
      '#.#C#.#.#.#C#.#',
      '#..B.C.V.C.B..#',
      '###############',
    ],
  },
  neon_cyber: {
    id: 'neon_cyber',
    nameVi: 'Thành Phố Neon Cyberpunk',
    subtitleVi: 'Tổng hợp Cổng, Băng Chuyền, Băng & Tia Laser',
    mechanicTagVi: 'Đa Cơ Chế',
    palette: {
      bgHex: '#090d1a',
      floorA: '#131b31',
      floorB: '#0f1629',
      wallTop: '#06b6d4',
      wallSide: '#164e63',
      brickTop: '#ec4899',
      brickTrim: '#831843',
      accentHex: '#22d3ee',
      ambientGlow: 'rgba(34, 211, 238, 0.2)',
    },
    crateFillRatio: 0.4,
    hasLaserCycle: true,
    layout: [
      '###############',
      '#..I.A.B.P.I..#',
      '#.#>#.#.#.#<#.#',
      '#..B.O.H.O.B..#',
      '#.#I#.#B#.#I#.#',
      '#..B.S.B.S.B..#',
      '#.#I#.#B#.#I#.#',
      '#..B.O.H.O.B..#',
      '#.#>#.#.#.#<#.#',
      '#..I.P.B.A.I..#',
      '###############',
    ],
  },
  server_404: {
    id: 'server_404',
    nameVi: 'Phòng Server 404',
    subtitleVi: 'Đấu trường bí mật "Fix Bug 3 Giờ Sáng"',
    mechanicTagVi: 'Bí Mật 404',
    palette: {
      bgHex: '#030f0a',
      floorA: '#082016',
      floorB: '#061811',
      wallTop: '#10b981',
      wallSide: '#064e3b',
      brickTop: '#059669',
      brickTrim: '#022c22',
      accentHex: '#34d399',
      ambientGlow: 'rgba(52, 211, 153, 0.22)',
    },
    crateFillRatio: 0.44,
    hasLaserCycle: true,
    layout: [
      '###############',
      '#..B.A.O.P.B..#',
      '#.#B#.#H#.#B#.#',
      '#..B..B.B..B..#',
      '#.#>#B#O#B#<#.#',
      '#..B..B.B..B..#',
      '#.#>#B#O#B#<#.#',
      '#..B..B.B..B..#',
      '#.#B#.#H#.#B#.#',
      '#..B.P.O.A.B..#',
      '###############',
    ],
  },
};

export const BOMBER_MAP_LIST: readonly BomberMapSpec[] = [
  BOMBER_MAPS.cafe_plaza,
  BOMBER_MAPS.ice_cavern,
  BOMBER_MAPS.conveyor_factory,
  BOMBER_MAPS.portal_lab,
  BOMBER_MAPS.lava_forge,
  BOMBER_MAPS.neon_cyber,
  BOMBER_MAPS.server_404,
];

export const BOMBER_STAGES: readonly BomberStageSpec[] = [
  {
    stageNumber: 1,
    nameVi: 'Màn 1 - Quán Cà Phê Phố Cổ',
    subtitleVi: 'Thùng dầu nổ lan 3x3 & rương Phin Cà Phê bí mật',
    mechanicSummaryVi: 'Thùng Dầu 3x3 | Slime | Phin Cà Phê',
    mapId: 'cafe_plaza',
    timeLimitSec: 180,
    layout: [
      '###############',
      '#...B..O..B...#',
      '#.#B#.#.#.#B#.#',
      '#..B..B.B..B..#',
      '#.#.#O#B#O#.#.#',
      '#B..B..B..B..B#',
      '#.#.#O#B#O#.#.#',
      '#..B..B.B..B..#',
      '#.#B#.#.#.#B#.#',
      '#...B..O..B...#',
      '###############',
    ],
    enemies: [
      { kind: 'slime', col: 13, row: 1 },
      { kind: 'slime', col: 13, row: 9 },
      { kind: 'slime', col: 7, row: 5 },
      { kind: 'slime', col: 3, row: 9 },
    ],
    secretCrates: [
      { col: 4, row: 1, item: 'phin_coffee' },
      { col: 10, row: 9, item: 'monopoly_box' },
      { col: 10, row: 1, item: 'bug_shard' },
    ],
    guaranteedPowerUps: ['bomb', 'flame', 'speed', 'kick'],
  },
  {
    stageNumber: 2,
    nameVi: 'Màn 2 - Hang Băng Bắc Cực',
    subtitleVi: 'Sàn băng trượt tốc độ & Bom Băng đóng băng quái',
    mechanicSummaryVi: 'Sàn Băng | Bom Băng | Frost Slime',
    mapId: 'ice_cavern',
    timeLimitSec: 180,
    layout: [
      '###############',
      '#..IBB.I.BBI..#',
      '#.#I#I#.#I#I#.#',
      '#..IIIIBIIII..#',
      '#.#I#.#O#.#I#.#',
      '#B.II.BIB.II.B#',
      '#.#I#.#O#.#I#.#',
      '#..IIIIBIIII..#',
      '#.#I#I#.#I#I#.#',
      '#..IBB.I.BBI..#',
      '###############',
    ],
    enemies: [
      { kind: 'frost_slime', col: 13, row: 1 },
      { kind: 'frost_slime', col: 13, row: 9 },
      { kind: 'frost_slime', col: 7, row: 5 },
      { kind: 'slime', col: 5, row: 9 },
      { kind: 'frost_slime', col: 11, row: 5 },
    ],
    secretCrates: [{ col: 4, row: 1, item: 'rubber_duck' }],
    guaranteedPowerUps: ['ice_bomb', 'kick', 'bomb', 'flame', 'speed'],
  },
  {
    stageNumber: 3,
    nameVi: 'Màn 3 - Nhà Máy Băng Chuyền',
    subtitleVi: 'Băng chuyền đẩy bom tự động, Công Tắc & Cổng Laser',
    mechanicSummaryVi: 'Băng Chuyền | Công Tắc | Cổng Laser',
    mapId: 'conveyor_factory',
    timeLimitSec: 190,
    layout: [
      '###############',
      '#..B>>>>>>>B..#',
      '#.#^#B#.#B#v#.#',
      '#..^..S.G..v..#',
      '#.#^#.#O#.#v#.#',
      '#..^.B.B.B.v..#',
      '#.#^#.#O#.#v#.#',
      '#..^..G.S..v..#',
      '#.#^#B#.#B#v#.#',
      '#..B<<<<<<<B..#',
      '###############',
    ],
    enemies: [
      { kind: 'slime', col: 13, row: 1 },
      { kind: 'gremlin', col: 13, row: 9 },
      { kind: 'slime', col: 7, row: 3 },
      { kind: 'gremlin', col: 7, row: 7 },
      { kind: 'frost_slime', col: 3, row: 9 },
    ],
    secretCrates: [{ col: 3, row: 1, item: 'uno_reverse' }],
    guaranteedPowerUps: ['bomb', 'flame', 'kick', 'shield', 'speed'],
  },
  {
    stageNumber: 4,
    nameVi: 'Màn 4 - Phòng Thí Nghiệm Cổng Dịch Chuyển',
    subtitleVi: 'Cổng A <-> B dịch chuyển người & bom đá trước Bóng Ma xuyên tường',
    mechanicSummaryVi: 'Cổng A <-> B | Bóng Ma | Đá Bom',
    mapId: 'portal_lab',
    timeLimitSec: 190,
    layout: [
      '###############',
      '#..B..A.B..B..#',
      '#.#B#.#.#.#B#.#',
      '#..B.B...B.B..#',
      '#.#.#B#O#B#.#.#',
      '#..A..B.B..P..#',
      '#.#.#B#O#B#.#.#',
      '#..B.B...B.B..#',
      '#.#B#.#.#.#B#.#',
      '#..B..B.P..B..#',
      '###############',
    ],
    enemies: [
      { kind: 'ghost', col: 13, row: 1 },
      { kind: 'ghost', col: 13, row: 9 },
      { kind: 'slime', col: 9, row: 5 },
      { kind: 'ghost', col: 5, row: 9 },
      { kind: 'gremlin', col: 11, row: 3 },
    ],
    secretCrates: [
      { col: 3, row: 1, item: 'rubber_duck' },
      { col: 11, row: 9, item: 'bug_shard' },
    ],
    guaranteedPowerUps: ['kick', 'bomb', 'flame', 'speed', 'shield'],
  },
  {
    stageNumber: 5,
    nameVi: 'Màn 5 - Hầm Mỏ Dung Nham',
    subtitleVi: 'MID-BOSS: Golem Dung Nham (6 HP) | Sàn nứt & Mạch phun lửa',
    mechanicSummaryVi: 'MID-BOSS 6 HP | Sàn Nứt | Mạch Dung Nham',
    mapId: 'lava_forge',
    timeLimitSec: 210,
    bossNameVi: 'Golem Dung Nham',
    hasLavaCycle: true,
    layout: [
      '###############',
      '#..B.C.V.C.B..#',
      '#.#C#.#.#.#C#.#',
      '#..C.B.O.B.C..#',
      '#.#.#C...C#.#.#',
      '#..V...C...V..#',
      '#.#.#C...C#.#.#',
      '#..C.B.O.B.C..#',
      '#.#C#.#.#.#C#.#',
      '#..B.C.V.C.B..#',
      '###############',
    ],
    enemies: [
      { kind: 'boss_golem', col: 9, row: 5 },
      { kind: 'slime', col: 13, row: 1 },
      { kind: 'slime', col: 13, row: 9 },
    ],
    secretCrates: [{ col: 3, row: 1, item: 'monopoly_box' }],
    guaranteedPowerUps: ['bomb', 'flame', 'shield', 'speed', 'kick'],
  },
  {
    stageNumber: 6,
    nameVi: 'Màn 6 - Rừng Nấm Độc & Cạm Bẫy',
    subtitleVi: 'Bẫy mìn ẩn, Bụi rậm ẩn thân & Quỷ Đá Bom phản đòn',
    mechanicSummaryVi: 'Bẫy Mìn | Bụi Rậm | Quỷ Đá Bom',
    mapId: 'cafe_plaza',
    timeLimitSec: 200,
    layout: [
      '###############',
      '#..B.U.M.U.B..#',
      '#.#U#B#.#B#U#.#',
      '#..M.B.O.B.M..#',
      '#.#B#U#B#U#B#.#',
      '#..U.B.M.B.U..#',
      '#.#B#U#B#U#B#.#',
      '#..M.B.O.B.M..#',
      '#.#U#B#.#B#U#.#',
      '#..B.U.M.U.B..#',
      '###############',
    ],
    enemies: [
      { kind: 'gremlin', col: 13, row: 1 },
      { kind: 'gremlin', col: 13, row: 9 },
      { kind: 'gremlin', col: 7, row: 3 },
      { kind: 'ghost', col: 7, row: 7 },
      { kind: 'slime', col: 3, row: 9 },
    ],
    secretCrates: [{ col: 3, row: 1, item: 'kitten_bomb' }],
    guaranteedPowerUps: ['shield', 'bomb', 'flame', 'kick', 'remote'],
  },
  {
    stageNumber: 7,
    nameVi: 'Màn 7 - Lâu Đài Hiệp Sĩ Bóng Đêm',
    subtitleVi: 'Cửa một chiều, Hiệp Sĩ Khiên Sắt & Kích Nổ Từ Xa',
    mechanicSummaryVi: 'Hiệp Sĩ Khiên | Kích Nổ E | Đuốc Tối',
    mapId: 'portal_lab',
    timeLimitSec: 210,
    torchlightRadius: 4.8,
    layout: [
      '###############',
      '#..B..4.4..B..#',
      '#.#B#.#.#.#B#.#',
      '#..2.B.O.B.1..#',
      '#.#B#.#B#.#B#.#',
      '#..B..B.B..B..#',
      '#.#B#.#B#.#B#.#',
      '#..2.B.O.B.1..#',
      '#.#B#.#.#.#B#.#',
      '#..B..3.3..B..#',
      '###############',
    ],
    enemies: [
      { kind: 'knight', col: 13, row: 1 },
      { kind: 'knight', col: 13, row: 9 },
      { kind: 'knight', col: 9, row: 5 },
      { kind: 'ghost', col: 5, row: 9 },
      { kind: 'gremlin', col: 11, row: 5 },
    ],
    secretCrates: [
      { col: 3, row: 1, item: 'rubber_duck' },
      { col: 11, row: 9, item: 'bug_shard' },
    ],
    guaranteedPowerUps: ['remote', 'pierce', 'bomb', 'flame', 'shield'],
  },
  {
    stageNumber: 8,
    nameVi: 'Màn 8 - Đấu Trường Điện Từ & Laser',
    subtitleVi: 'Tia Laser quét theo chu kỳ, Công Tắc & Bom Xuyên Gạch',
    mechanicSummaryVi: 'Tia Laser | Bom Xuyên Gạch | Drone',
    mapId: 'neon_cyber',
    timeLimitSec: 210,
    hasLaserCycle: true,
    layout: [
      '###############',
      '#..B..H.H..B..#',
      '#.#B#.#.#.#B#.#',
      '#..X.B.S.B.X..#',
      '#.#.#B#G#B#.#.#',
      '#..B.O.B.O.B..#',
      '#.#.#B#G#B#.#.#',
      '#..X.B.S.B.X..#',
      '#.#B#.#.#.#B#.#',
      '#..B..H.H..B..#',
      '###############',
    ],
    enemies: [
      { kind: 'drone', col: 13, row: 1 },
      { kind: 'drone', col: 13, row: 9 },
      { kind: 'knight', col: 7, row: 5 },
      { kind: 'drone', col: 3, row: 9 },
      { kind: 'gremlin', col: 11, row: 5 },
    ],
    secretCrates: [{ col: 3, row: 1, item: 'uno_reverse' }],
    guaranteedPowerUps: ['pierce', 'bomb', 'flame', 'speed', 'shield'],
  },
  {
    stageNumber: 9,
    nameVi: 'Màn 9 - Thành Phố Neon Cyberpunk',
    subtitleVi: 'Tổng hợp Cổng, Băng Chuyền, Băng, Drone & Thợ Săn + Găng Ném',
    mechanicSummaryVi: 'Găng Ném F | Cổng + Băng | Hunter AI',
    mapId: 'neon_cyber',
    timeLimitSec: 220,
    hasLaserCycle: true,
    layout: [
      '###############',
      '#..I.A.B.P.I..#',
      '#.#>#B#.#B#<#.#',
      '#..B.O.H.O.B..#',
      '#.#I#.#B#.#I#.#',
      '#..B.S.B.S.B..#',
      '#.#I#.#B#.#I#.#',
      '#..B.O.H.O.B..#',
      '#.#>#B#.#B#<#.#',
      '#..I.P.B.A.I..#',
      '###############',
    ],
    enemies: [
      { kind: 'hunter', col: 13, row: 1 },
      { kind: 'hunter', col: 13, row: 9 },
      { kind: 'drone', col: 7, row: 5 },
      { kind: 'knight', col: 3, row: 9 },
      { kind: 'gremlin', col: 11, row: 5 },
    ],
    secretCrates: [
      { col: 7, row: 1, item: 'gunny_chicken' },
      { col: 7, row: 9, item: 'monopoly_box' },
    ],
    guaranteedPowerUps: ['throw', 'kick', 'pierce', 'bomb', 'flame', 'shield'],
  },
  {
    stageNumber: 10,
    nameVi: 'Màn 10 - Thành Trì Vua Bom CNC',
    subtitleVi: 'FINAL BOSS: Vua Bom CNC (10 HP) với 3 pha chiến đấu nghẹt thở',
    mechanicSummaryVi: 'FINAL BOSS 10 HP | 3 Pha | Cổng & Co Vòng',
    mapId: 'lava_forge',
    timeLimitSec: 240,
    bossNameVi: 'Vua Bom CNC',
    hasLavaCycle: true,
    layout: [
      '###############',
      '#..B.A.O.P.B..#',
      '#.#B#.#.#.#B#.#',
      '#..B..C.C..B..#',
      '#.#.#O...O#.#.#',
      '#..V.......V..#',
      '#.#.#O...O#.#.#',
      '#..B..C.C..B..#',
      '#.#B#.#.#.#B#.#',
      '#..B.P.O.A.B..#',
      '###############',
    ],
    enemies: [
      { kind: 'boss_king', col: 11, row: 5 },
      { kind: 'knight', col: 13, row: 1 },
      { kind: 'drone', col: 13, row: 9 },
    ],
    secretCrates: [{ col: 3, row: 1, item: 'star' }],
    guaranteedPowerUps: ['bomb', 'flame', 'speed', 'shield', 'kick', 'throw', 'pierce'],
  },
  {
    stageNumber: 11,
    nameVi: 'Màn Bí Mật #11 - Phòng Server 404',
    subtitleVi: 'Fix Bug 3 Giờ Sáng | Boss: Deploy Thứ 6 (Production Outage)',
    mechanicSummaryVi: 'SECRET BOSS | Red Bugs | Memory Leaks',
    mapId: 'server_404',
    timeLimitSec: 240,
    isSecret: true,
    bossNameVi: 'Deploy Thứ 6 (Production Outage)',
    hasLaserCycle: true,
    tagServerCrates: true,
    layout: [
      '###############',
      '#..B.A.O.P.B..#',
      '#.#B#.#H#.#B#.#',
      '#..B.B...B.B..#',
      '#.#>#B...B#<#.#',
      '#..B...O...B..#',
      '#.#>#B...B#<#.#',
      '#..B.B...B.B..#',
      '#.#B#.#H#.#B#.#',
      '#..B.P.O.A.B..#',
      '###############',
    ],
    enemies: [
      { kind: 'boss_friday', col: 11, row: 5 },
      { kind: 'bug_red', col: 13, row: 1 },
      { kind: 'mem_leak', col: 13, row: 9 },
      { kind: 'bug_red', col: 5, row: 9 },
    ],
    secretCrates: [
      { col: 3, row: 1, item: 'rubber_duck' },
      { col: 11, row: 1, item: 'phin_coffee' },
    ],
    guaranteedPowerUps: ['bomb', 'flame', 'speed', 'shield', 'kick', 'throw', 'remote', 'pierce'],
  },
];

export function getBomberStage(stageNumber: number): BomberStageSpec {
  const found = BOMBER_STAGES.find((s) => s.stageNumber === stageNumber);
  return found ?? BOMBER_STAGES[0];
}

export function getBomberMapSpec(mapId: BomberMapId): BomberMapSpec {
  return BOMBER_MAPS[mapId] ?? BOMBER_MAPS.cafe_plaza;
}
