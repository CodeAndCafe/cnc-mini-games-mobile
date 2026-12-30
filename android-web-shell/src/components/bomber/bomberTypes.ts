import type {
  BomberAiDifficulty,
  BomberCharacterId,
  BomberMapId,
  BomberOverlayConfig,
  BomberOverlayMode,
  BomberOverlayScoreReport,
} from '../../shell/useMinigameOverlayState';
import type { GameResultEnvelope } from '../../lib/gameResultVerifier';

export type {
  BomberAiDifficulty,
  BomberCharacterId,
  BomberMapId,
  BomberOverlayConfig,
  BomberOverlayMode,
  BomberOverlayScoreReport,
};

export const BOMBER_COLS = 15;
export const BOMBER_ROWS = 11;

export type BomberDirection = 'up' | 'down' | 'left' | 'right';

export type BomberTileKind =
  | 'empty'
  | 'wall'
  | 'brick'
  | 'barrel'
  | 'ice'
  | 'conveyor_u'
  | 'conveyor_d'
  | 'conveyor_l'
  | 'conveyor_r'
  | 'portal_a'
  | 'portal_b'
  | 'cracked'
  | 'lava'
  | 'lava_vent'
  | 'switch'
  | 'gate'
  | 'mine'
  | 'bush'
  | 'oneway_u'
  | 'oneway_d'
  | 'oneway_l'
  | 'oneway_r'
  | 'laser_h'
  | 'laser_v'
  | 'crush';

export type BomberPowerUpKind =
  | 'bomb'
  | 'flame'
  | 'speed'
  | 'shield'
  | 'kick'
  | 'throw'
  | 'remote'
  | 'pierce'
  | 'ice_bomb'
  | 'star'
  | 'skull'
  | 'bug_shard'
  | 'phin_coffee'
  | 'rubber_duck'
  | 'kitten_bomb'
  | 'uno_reverse'
  | 'monopoly_box'
  | 'gunny_chicken';

export type BomberEnemyKind =
  | 'slime'
  | 'frost_slime'
  | 'ghost'
  | 'gremlin'
  | 'knight'
  | 'drone'
  | 'hunter'
  | 'bug_red'
  | 'mem_leak'
  | 'boss_golem'
  | 'boss_king'
  | 'boss_friday';

export type BomberEasterEggId =
  | 'konami_gold'
  | 'dont_press_red'
  | 'phin_coffee_rush'
  | 'rubber_duck'
  | 'exploding_kitten_bomb'
  | 'uno_reverse_panic'
  | 'monopoly_jackpot'
  | 'gunny_chicken_toss'
  | 'domino_oppenheimer'
  | 'portal_trickshot'
  | 'afk_coffee_nap'
  | 'self_deploy_friday';

export type BomberSkullCurse = 'slow' | 'reverse' | 'auto_bomb' | 'no_bomb';

export type BomberBombKind =
  | 'normal'
  | 'remote'
  | 'pierce'
  | 'ice'
  | 'kitten'
  | 'boss';

export type BomberBlastKind =
  | 'fire'
  | 'ice'
  | 'pierce'
  | 'rainbow'
  | 'kitten'
  | 'lava'
  | 'laser';

export type BomberPhase = 'playing' | 'paused' | 'victory' | 'defeat' | 'draw' | 'finished';

export interface BomberCharacterSpec {
  id: BomberCharacterId;
  nameVi: string;
  titleVi: string;
  perkVi: string;
  helmetHex: string;
  bodyHex: string;
  visorHex: string;
  accentHex: string;
  bombTintHex: string;
  secret?: boolean;
}

export const BOMBER_CHARACTERS: Record<BomberCharacterId, BomberCharacterSpec> = {
  classic: {
    id: 'classic',
    nameVi: 'Bomber Cổ Điển',
    titleVi: 'Chiến Binh Phố Cổ',
    perkVi: 'Cân bằng tốc độ và hỏa lực',
    helmetHex: '#f8fafc',
    bodyHex: '#2563eb',
    visorHex: '#facc15',
    accentHex: '#ef4444',
    bombTintHex: '#1e293b',
  },
  cyber: {
    id: 'cyber',
    nameVi: 'Kỹ Sư Cyber',
    titleVi: 'Chuyên Gia Điện Từ',
    perkVi: 'Sẵn kích nổ từ xa từ đầu',
    helmetHex: '#0f172a',
    bodyHex: '#06b6d4',
    visorHex: '#38bdf8',
    accentHex: '#e879f9',
    bombTintHex: '#0e7490',
  },
  ninja: {
    id: 'ninja',
    nameVi: 'Ninja Tốc Biến',
    titleVi: 'Thích Khách Bóng Đêm',
    perkVi: 'Khởi đầu tốc độ cao hơn',
    helmetHex: '#1e1b4b',
    bodyHex: '#4338ca',
    visorHex: '#f43f5e',
    accentHex: '#fb7185',
    bombTintHex: '#312e81',
  },
  barista: {
    id: 'barista',
    nameVi: 'Barista Phin',
    titleVi: 'Nghệ Nhân Code & Cafe',
    perkVi: 'Khởi đầu tầm nổ +1 sớm',
    helmetHex: '#78350f',
    bodyHex: '#ea580c',
    visorHex: '#fef3c7',
    accentHex: '#10b981',
    bombTintHex: '#451a03',
  },
  golden: {
    id: 'golden',
    nameVi: 'Bomber Vàng 9999',
    titleVi: 'Huyền Thoại Konami',
    perkVi: 'Tia nổ cầu vồng & khiên vàng',
    helmetHex: '#fef08a',
    bodyHex: '#eab308',
    visorHex: '#ffffff',
    accentHex: '#f97316',
    bombTintHex: '#ca8a04',
    secret: true,
  },
  glitch: {
    id: 'glitch',
    nameVi: 'Đặc Vụ 404',
    titleVi: 'Pháp Sư Fix Bug 3h Sáng',
    perkVi: 'Hào quang ma trận 404 & đá bom',
    helmetHex: '#052e16',
    bodyHex: '#10b981',
    visorHex: '#4ade80',
    accentHex: '#f43f5e',
    bombTintHex: '#064e3b',
    secret: true,
  },
};

export interface BomberPlayerState {
  id: string;
  playerType: 'user' | 'guest' | 'bot';
  playerId?: string | null;
  displayName: string;
  characterId: BomberCharacterId;
  x: number;
  y: number;
  col: number;
  row: number;
  facing: BomberDirection;
  alive: boolean;
  hp: number;
  maxHp: number;
  isBot: boolean;
  botDifficulty?: BomberAiDifficulty;
  bombsMax: number;
  bombsPlaced: number;
  flameRange: number;
  speed: number;
  hasShield: boolean;
  hasKick: boolean;
  hasThrow: boolean;
  hasRemote: boolean;
  hasPierce: boolean;
  hasIceBomb: boolean;
  invulnTimer: number;
  caffeineTimer: number;
  skullCurse: BomberSkullCurse | null;
  skullTimer: number;
  duckFamiliar: boolean;
  nextBombKitten: boolean;
  nextThrowChicken: boolean;
  afkTimer: number;
  afkNapTriggered: boolean;
  score: number;
  kills: number;
  monstersKilled: number;
  cratesBroken: number;
  powerupsCollected: number;
  selfKills: number;
  eliminatedOrder: number;
  portalCooldown: number;
  slideDir: BomberDirection | null;
  lastTileKey: string;
}

export interface BomberBossTelegraph {
  kind: 'flame_slam' | 'portal_barrage' | 'outage_cross';
  cells: Array<{ col: number; row: number }>;
  remaining: number;
  maxDuration: number;
}

export interface BomberEnemyState {
  id: string;
  kind: BomberEnemyKind;
  nameVi: string;
  x: number;
  y: number;
  col: number;
  row: number;
  facing: BomberDirection;
  hp: number;
  maxHp: number;
  speed: number;
  alive: boolean;
  isBoss: boolean;
  bossPhase: number;
  bossActionTimer: number;
  bossTelegraph: BomberBossTelegraph | null;
  freezeTimer: number;
  panicTimer: number;
  shieldFront: boolean;
  moveDir: BomberDirection;
  aiTimer: number;
  invulnTimer: number;
  scoreValue: number;
  portalCooldown: number;
  splitsRemaining?: number;
}

export interface BomberBombSlide {
  dx: number;
  dy: number;
  speed: number;
  kickedBy: string;
  kickedThroughPortal: boolean;
}

export interface BomberBombThrow {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  duration: number;
  isChicken: boolean;
}

export interface BomberBombState {
  id: string;
  ownerId: string;
  col: number;
  row: number;
  x: number;
  y: number;
  fuse: number;
  maxFuse: number;
  range: number;
  kind: BomberBombKind;
  sliding: BomberBombSlide | null;
  thrown: BomberBombThrow | null;
  portalCooldown: number;
  passableByOwner: boolean;
  kickedThroughPortal?: boolean;
}

export interface BomberBlastCell {
  id: string;
  col: number;
  row: number;
  timer: number;
  maxTimer: number;
  ownerId: string;
  kind: BomberBlastKind;
  isCenter: boolean;
  kickedThroughPortal?: boolean;
  dirDx?: number;
  dirDy?: number;
}

export interface BomberPowerUpItem {
  id: string;
  col: number;
  row: number;
  kind: BomberPowerUpKind;
  ttl: number;
}

export type BomberFxEventType =
  | 'plant'
  | 'boom'
  | 'chain'
  | 'barrel'
  | 'kick'
  | 'throw'
  | 'portal'
  | 'ice'
  | 'egg'
  | 'boss_warn'
  | 'boss_hit'
  | 'pickup'
  | 'shield_break'
  | 'duck_save'
  | 'kitten_meow'
  | 'uno_panic'
  | 'monopoly_jackpot'
  | 'chicken_toss'
  | 'afk_nap'
  | 'self_deploy'
  | 'switch'
  | 'laser'
  | 'sudden_death'
  | 'shard'
  | 'victory'
  | 'defeat';

export interface BomberFxEvent {
  seq: number;
  type: BomberFxEventType;
  x?: number;
  y?: number;
  text?: string;
  color?: string;
  eggId?: BomberEasterEggId;
  chainCount?: number;
}

export interface BomberInputState {
  moveDir: BomberDirection | null;
  plantBomb: boolean;
  detonateRemote: boolean;
  throwBomb: boolean;
}

export interface BomberGameState {
  matchId: string;
  mode: BomberOverlayMode;
  mapId: BomberMapId;
  stageNumber: number;
  stageNameVi: string;
  difficulty: BomberAiDifficulty;
  phase: BomberPhase;
  tick: number;
  elapsedSec: number;
  timeLimitSec: number;
  survivalWave: number;
  cols: number;
  rows: number;
  grid: BomberTileKind[];
  crateTags: Record<string, string>;
  hiddenItems: Record<string, BomberPowerUpKind>;
  visibleItems: BomberPowerUpItem[];
  players: BomberPlayerState[];
  enemies: BomberEnemyState[];
  bombs: BomberBombState[];
  blasts: BomberBlastCell[];
  gatesOpen: boolean;
  hasLavaCycle: boolean;
  lavaCycleTimer: number;
  lavaTelegraph: boolean;
  lavaActive: boolean;
  hasLaserCycle: boolean;
  laserCycleTimer: number;
  laserTelegraph: boolean;
  laserActive: boolean;
  torchlightRadius: number;
  suddenDeathStarted: boolean;
  suddenDeathStep: number;
  suddenDeathTimer: number;
  maxChainThisMatch: number;
  starsEarned: number;
  winnerId: string | null;
  isDraw: boolean;
  bossKilled: boolean;
  easterEggsTriggered: BomberEasterEggId[];
  bugShardsFound: number;
  rainbowTrail: boolean;
  eventSeq: number;
  events: BomberFxEvent[];
  rngState: number;
  startedAt: string;
  finishedAt: string | null;
  nextEntityId: number;
  version: number;
}

export interface BomberRoomSnapshot {
  id: string;
  roomCode: string;
  status: 'waiting' | 'playing' | 'finished';
  mode: BomberOverlayMode;
  mapId: BomberMapId;
  maxPlayers: 2 | 3 | 4;
  aiDifficulty: BomberAiDifficulty;
  hostActorId: string;
  myActorId?: string | null;
  version: number;
  rematchRoomId?: string | null;
  gameState: BomberGameState | null;
  verifiedResult?: GameResultEnvelope | null;
}

export interface BomberOnlineActionPayload {
  action: 'move' | 'place_bomb' | 'detonate' | 'kick' | 'throw' | 'forfeit';
  direction?: BomberDirection;
}

export interface BomberRunStartResponse {
  runId: string;
  seed: number;
  mode: 'campaign' | 'survival';
  stage: number;
  startedAt: string;
  expiresAt?: string;
}

export interface BomberRunCompletePayload {
  victory: boolean;
  won?: boolean;
  stageReached: number;
  stageCleared: number;
  monstersKilled: number;
  cratesBroken: number;
  powerupsCollected: number;
  bossKilled: boolean;
  easterEggsFound: number;
  easterEggIds?: string[];
  comboMax: number;
  survivalTimeSec: number;
  durationSec: number;
  clientScore?: number;
}

export interface BomberRunCompleteResponse {
  matchId: string;
  score: number;
  eloDelta: number;
  verifiedResult: GameResultEnvelope | null;
}

export function tileIndex(col: number, row: number): number {
  return row * BOMBER_COLS + col;
}

export function tileKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function inBounds(col: number, row: number): boolean {
  return col >= 0 && col < BOMBER_COLS && row >= 0 && row < BOMBER_ROWS;
}

export function directionDelta(dir: BomberDirection): { dx: number; dy: number } {
  switch (dir) {
    case 'up':
      return { dx: 0, dy: -1 };
    case 'down':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'right':
      return { dx: 1, dy: 0 };
  }
}

export function oppositeDirection(dir: BomberDirection): BomberDirection {
  switch (dir) {
    case 'up':
      return 'down';
    case 'down':
      return 'up';
    case 'left':
      return 'right';
    case 'right':
      return 'left';
  }
}
