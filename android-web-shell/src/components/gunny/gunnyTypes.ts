import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import type { LocaleCode, ThemeMode, ThemePresetId } from '../../shell/shellTypes';

export const GUNNY_WORLD = {
  WIDTH: 1600,
  HEIGHT: 900,
  ABYSS_Y: 885,
  CELL_SIZE: 2,
  GRID_W: 800,
  GRID_H: 450,
  DT: 0.04,
  MAX_SIM_STEPS: 250,
  MAP_WEIGHT: 70.0,
  MAP_DRAG: 1.0,
  STEP_X: 2,
  MAX_CLIMB_Y: 7,
  MAX_DROP_STEP_Y: 12,
  WALK_ENERGY_PER_STEP: 2,
  GUIDE_LOCK_RADIUS: 160,
  GUIDE_LOCK_SPEED: 950,
  MAX_DANDER: 200,
  TURN_DURATION_SEC: 20,
} as const;

export type WeaponId =
  | 'lugach'
  | 'samset'
  | 'phao'
  | 'phitieu'
  | 'luudan'
  | 'tulanh'
  | 'boomerang'
  | 'ronglua';

export type ItemId =
  | 'add_two'
  | 'add_one'
  | 'triple'
  | 'dmg_50'
  | 'dmg_40'
  | 'dmg_30'
  | 'dmg_20'
  | 'dmg_10'
  | 'fly'
  | 'frost'
  | 'heal'
  | 'hide'
  | 'guide'
  | 'pierce'
  | 'no_hole'
  | 'vane';

export type MapId = 'bridge' | 'gulu' | 'antcave' | 'icepeak' | 'volcano';
export type BossId = 'ant_queen' | 'gulu_king' | 'mathias' | 'frost_empress' | 'sky_dragon';
export type AvatarId = 'knight' | 'mage' | 'ranger' | 'cyber';
export type GunnyMode = 'solo_pvp' | 'boss_raid' | 'online_pvp';
export type GunnyPvpFormat = 'teams' | 'ffa';
export type GunnyPveMode =
  | 'campaign'
  | 'boss_rush'
  | 'nightmare'
  | 'timed_raid'
  | 'chaos_mutator';
export type GunnyMutatorId =
  | 'gale_force'
  | 'fragile_earth'
  | 'glass_cannon'
  | 'overcharge_dander'
  | 'meteor_shower';
export type GunnyTeamId = 1 | 2 | 3 | 4;
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type ActorKind = 'player' | 'bot' | 'boss' | 'minion';
export type MinionKind = 'worker_ant' | 'gulu_guard' | 'bombling' | 'ice_golem' | 'flame_imp';

export const GUNNY_TEAM_COLORS: Record<GunnyTeamId, string> = {
  1: '#38bdf8',
  2: '#f43f5e',
  3: '#10b981',
  4: '#a855f7',
};

export function getGunnyTeamColor(team: number): string {
  if (team === 2) return GUNNY_TEAM_COLORS[2];
  if (team === 3) return GUNNY_TEAM_COLORS[3];
  if (team === 4) return GUNNY_TEAM_COLORS[4];
  return GUNNY_TEAM_COLORS[1];
}

export interface WeaponSpec {
  id: WeaponId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  minAngle: number;
  maxAngle: number;
  baseDamage: number;
  atkBonus: number;
  defBonus: number;
  agiBonus: number;
  lukBonus: number;
  delay: number;
  craterRadius: number;
  blastRadius: number;
  weight: number;
  wind: number;
  drag: number;
  mass: number;
  powMultiplier: number;
  powCraterRadius: number;
  powExtraShots: number;
  powCritBonusPct: number;
  powAppliesFrost?: boolean;
  powAppliesBurn?: boolean;
  powNameVi: string;
  powNameEn: string;
  powNameJa: string;
  accentHex: string;
  trailHex: string;
  assetFile: string;
}

export interface ItemSpec {
  id: ItemId;
  row: 1 | 2;
  shortLabel: string;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  energyCost: number;
  delayCost: number;
  cooldownTurns?: number;
  maxCharges?: number;
  accentHex: string;
}

export interface MapSpec {
  id: MapId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  weight: number;
  drag: number;
  windSpread: number;
  skyTopHex: string;
  skyBottomHex: string;
  crustHex: string;
  soilHex: string;
  deepSoilHex: string;
  bedrockHex: string;
  abyssHex: string;
  backdropFile: string;
  team1Spawns: ReadonlyArray<{ x: number; y: number }>;
  team2Spawns: ReadonlyArray<{ x: number; y: number }>;
  ffaSpawns: ReadonlyArray<{ x: number; y: number }>;
  bossSpawn: { x: number; y: number };
}

export interface BossSpec {
  id: BossId;
  stage: 1 | 2 | 3 | 4 | 5;
  mapId: MapId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  subtitleVi: string;
  maxHp: number;
  baseDamage: number;
  attack: number;
  defence: number;
  agility: number;
  lucky: number;
  baseGuard: number;
  delay: number;
  maxPhases: 2 | 3;
  phaseThresholds: readonly number[];
  baseShieldHp: number;
  baseRageThreshold: number;
  minionKind: MinionKind;
  minionHp: number;
  hitboxHalfW: number;
  hitboxHeight: number;
  accentHex: string;
  assetFile: string;
}

export interface AvatarSpec {
  id: AvatarId;
  nameVi: string;
  nameEn: string;
  nameJa: string;
  accentHex: string;
  assetFile: string;
}

export interface CraterRecord {
  x: number;
  y: number;
  radius: number;
}

export interface GunnyCrystalWall {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
}

export interface GunnyHazardZone {
  id: string;
  kind: 'meteor' | 'laser' | 'flame_sweep' | 'frost_nova';
  x: number;
  y: number;
  radius: number;
  width?: number;
  turnsLeft: number;
  damage: number;
  ownerId: string;
  label: string;
}

export interface GunnyActorStatus {
  frozenTurns: number;
  stealthTurns: number;
  noHoleTurns: number;
  burnTurns: number;
  burnDamage: number;
  sealTurns: number;
  fatigueTurns: number;
}

export interface GunnyActor {
  id: string;
  name: string;
  kind: ActorKind;
  team: GunnyTeamId;
  alive: boolean;
  koReason?: 'damage' | 'abyss' | null;
  x: number;
  y: number;
  facing: -1 | 1;
  angle: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  dander: number;
  delay: number;
  grade: number;
  baseDamage: number;
  baseGuard: number;
  attack: number;
  defence: number;
  agility: number;
  lucky: number;
  weaponId: WeaponId;
  avatarId: AvatarId;
  bossId?: BossId;
  minionKind?: MinionKind;
  bossCycleIndex?: number;
  bossPhase?: number;
  bossMaxPhases?: number;
  bossPhaseThresholds?: number[];
  bossShieldHp?: number;
  bossShieldMaxHp?: number;
  bossRageThreshold?: number;
  bossEnraged?: boolean;
  vulnerableTurns?: number;
  rageState?: 'idle' | 'charging' | 'stunned';
  rageDamageTaken?: number;
  sweepSide?: -1 | 1;
  hitboxHalfW: number;
  hitboxHeight: number;
  status: GunnyActorStatus;
  flyCooldown: number;
  itemCharges: Partial<Record<ItemId, number>>;
  turnItemsUsed: ItemId[];
  turnShootCount: number;
  turnBallCount: number;
  turnDamagePlus: number;
  turnShootMinus: number;
  turnControlBall: boolean;
  turnIgnoreArmor: boolean;
  turnPowActive: boolean;
  turnSpecialBall: 'normal' | 'fly' | 'frost';
  damageDealt: number;
  kills: number;
  pitKos: number;
  bestHit: number;
  lastHitReason?: string | null;
  botDifficulty?: BotDifficulty;
}

export interface GunnyStatusTickEvent {
  kind: 'burn' | 'frozen_skip' | 'abyss_walk';
  actorId: string;
  actorName: string;
  x: number;
  y: number;
  damage: number;
  newHp: number;
  labelVi: string;
}

export interface GunnyProjectileHit {
  targetId: string;
  damage: number;
  isCrit: boolean;
  shieldAbsorbed?: number;
  shieldBroken?: boolean;
  weakPointHit?: boolean;
  staggerAdded?: number;
  rageInterrupted?: boolean;
  reason?: string;
  sourceLabelVi?: string;
  thawed?: boolean;
  froze?: boolean;
  burned?: boolean;
  sealed?: boolean;
  killed?: boolean;
  abyssKo?: boolean;
  newHp: number;
  newX: number;
  newY: number;
}

export interface GunnyReplayProjectile {
  index: number;
  delayMs: number;
  ballStyle: 'normal' | 'pow' | 'fly' | 'frost' | 'acid' | 'boss_cannon' | 'cryo' | 'dragon_fire' | 'meteor';
  guidedLock?: boolean;
  points: Array<{ x: number; y: number; t: number }>;
  impact: {
    x: number;
    y: number;
    hitType: 'terrain' | 'entity' | 'out_of_bounds' | 'wall';
    craterRadius: number;
    dug: boolean;
    hits: GunnyProjectileHit[];
  };
}

export type GunnyBossEventKind =
  | 'phase_transition'
  | 'telegraph'
  | 'meteor_impact'
  | 'laser_beam'
  | 'flame_sweep'
  | 'frost_nova'
  | 'magma_shield'
  | 'cryo_shield'
  | 'dragon_shield'
  | 'shield_break'
  | 'seal_curse'
  | 'rage_charge'
  | 'rage_interrupt'
  | 'rage_wipe'
  | 'quake'
  | 'crystal_wall'
  | 'shatter'
  | 'summon'
  | 'heal'
  | 'proximity_slam'
  | 'minion_melee'
  | 'bombling_explode'
  | 'bombling_march'
  | 'boss_wave_spawn'
  | 'mutator_trigger';

export interface GunnyBossEvent {
  kind: GunnyBossEventKind;
  label: string;
  hazardKind?: GunnyHazardZone['kind'];
  reason?: string;
  sourceLabelVi?: string;
  mechanicSummaryVi?: string;
  targetHits?: GunnyProjectileHit[];
  x?: number;
  y?: number;
  damage?: number;
  targetIds?: string[];
  phase?: number;
  targetX?: number;
  targetY?: number;
  radius?: number;
  width?: number;
  intensity?: 'normal' | 'heavy' | 'ultimate';
  sfxCue?: string;
}

export interface GunnyShotReplay {
  seq: number;
  shooterId: string;
  shooterName: string;
  weaponId: WeaponId;
  usedItems: ItemId[];
  isPow: boolean;
  isFly: boolean;
  isFrost: boolean;
  angle: number;
  power: number;
  facing: -1 | 1;
  windBefore: number;
  projectiles: GunnyReplayProjectile[];
  bossEvents?: GunnyBossEvent[];
  statusTicks?: GunnyStatusTickEvent[];
}

export interface GunnyGameState {
  matchId: string;
  mode: GunnyMode;
  pvpFormat?: GunnyPvpFormat;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  activeMutators?: GunnyMutatorId[];
  hazardZones?: GunnyHazardZone[];
  bossWaveIndex?: number;
  bossWaveTotal?: number;
  raidTurnLimit?: number;
  raidTurnsUsed?: number;
  mapId: MapId;
  bossId?: BossId | null;
  terrainSeed: number;
  phase: 'playing' | 'finished';
  turnNumber: number;
  activeActorId: string;
  windTenths: number;
  nextWindTenths?: number;
  actors: GunnyActor[];
  craters: CraterRecord[];
  crystalWalls: GunnyCrystalWall[];
  lastShotReplay: GunnyShotReplay | null;
  statusTicks?: GunnyStatusTickEvent[];
  lastBossMechanic?: string | null;
  telegraphBanner: string | null;
  winnerTeam: number | null;
  bossCleared: boolean;
  version: number;
  rngState?: number;
}

export type GunnyAction =
  | { type: 'move'; direction: -1 | 1; steps: number }
  | { type: 'use_item'; itemId: ItemId }
  | { type: 'toggle_pow' }
  | { type: 'fire'; angle: number; power: number; facing?: -1 | 1; turnSecondsUsed?: number }
  | { type: 'skip' };

export interface GunnyLaunchConfig {
  mode: GunnyMode;
  mapId: MapId;
  bossId?: BossId;
  pvpFormat?: GunnyPvpFormat;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  maxPlayers?: 1 | 2 | 3 | 4;
  allyBotCount?: 0 | 1 | 2 | 3;
  includeAllyBot?: boolean;
  weaponId: WeaponId;
  avatarId: AvatarId;
  teamSize: 1 | 2;
  botDifficulty: BotDifficulty;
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

export interface GunnyScoreReport {
  game: 'gunny';
  won: boolean;
  isDraw?: boolean;
  score: number;
  damageDealt: number;
  pitKos: number;
  bossCleared: boolean;
  mode: GunnyMode;
  pveMode?: GunnyPveMode;
  pvpFormat?: GunnyPvpFormat;
  eloDelta: number;
  verifiedResult?: GameResultEnvelope;
  dedupeKey?: string;
}

export function normalizeGunnyTeamId(raw: unknown): GunnyTeamId {
  if (raw === 2) return 2;
  if (raw === 3) return 3;
  if (raw === 4) return 4;
  return 1;
}

export function parseGunnyBossId(raw: unknown): BossId | undefined {
  if (
    raw === 'ant_queen' ||
    raw === 'gulu_king' ||
    raw === 'mathias' ||
    raw === 'frost_empress' ||
    raw === 'sky_dragon'
  ) {
    return raw;
  }
  return undefined;
}

export function parseGunnyPveMode(raw: unknown): GunnyPveMode {
  if (
    raw === 'boss_rush' ||
    raw === 'nightmare' ||
    raw === 'timed_raid' ||
    raw === 'chaos_mutator'
  ) {
    return raw;
  }
  return 'campaign';
}

export function parseGunnyPvpFormat(raw: unknown, maxPlayers = 2): GunnyPvpFormat {
  if (raw === 'ffa') return 'ffa';
  if (raw === 'teams') return maxPlayers === 3 ? 'ffa' : 'teams';
  return maxPlayers === 3 ? 'ffa' : 'teams';
}

export function parseGunnyLaunchConfig(
  data: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): GunnyLaunchConfig {
  const rec = data ?? {};
  const rawMode = typeof rec.mode === 'string' ? rec.mode : 'solo_pvp';
  const mode: GunnyMode =
    rawMode === 'boss_raid' || rawMode === 'online_pvp' ? rawMode : 'solo_pvp';
  const rawMap = typeof rec.mapId === 'string' ? rec.mapId : 'bridge';
  const mapId: MapId =
    rawMap === 'gulu' || rawMap === 'antcave' || rawMap === 'icepeak' || rawMap === 'volcano'
      ? rawMap
      : 'bridge';
  const parsedBoss = parseGunnyBossId(rec.bossId);
  const bossId: BossId | undefined = parsedBoss ?? (mode === 'boss_raid' ? 'ant_queen' : undefined);
  const rawWeapon = typeof rec.weaponId === 'string' ? rec.weaponId : 'lugach';
  const weaponId: WeaponId =
    rawWeapon === 'samset' ||
    rawWeapon === 'phao' ||
    rawWeapon === 'phitieu' ||
    rawWeapon === 'luudan' ||
    rawWeapon === 'tulanh' ||
    rawWeapon === 'boomerang' ||
    rawWeapon === 'ronglua'
      ? rawWeapon
      : 'lugach';
  const rawAvatar = typeof rec.avatarId === 'string' ? rec.avatarId : 'knight';
  const avatarId: AvatarId =
    rawAvatar === 'mage' || rawAvatar === 'ranger' || rawAvatar === 'cyber'
      ? rawAvatar
      : 'knight';
  const rawDiff = typeof rec.botDifficulty === 'string' ? rec.botDifficulty : 'medium';
  const botDifficulty: BotDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';
  const teamSize: 1 | 2 = rec.teamSize === 2 ? 2 : 1;
  const rawMax = typeof rec.maxPlayers === 'number' && Number.isFinite(rec.maxPlayers)
    ? Math.round(rec.maxPlayers)
    : mode === 'boss_raid'
      ? teamSize
      : teamSize === 2
        ? 4
        : 2;
  const minP = mode === 'boss_raid' ? 1 : 2;
  const maxPlayers = Math.max(minP, Math.min(4, rawMax)) as 1 | 2 | 3 | 4;
  const pvpFormat: GunnyPvpFormat =
    mode === 'boss_raid' ? 'teams' : parseGunnyPvpFormat(rec.pvpFormat, maxPlayers);
  const pveMode: GunnyPveMode = parseGunnyPveMode(rec.pveMode);
  const bossRushCount: 3 | 5 = rec.bossRushCount === 5 ? 5 : 3;
  const rawAllyCount =
    typeof rec.allyBotCount === 'number' && Number.isFinite(rec.allyBotCount)
      ? Math.max(0, Math.min(3, Math.round(rec.allyBotCount)))
      : rec.includeAllyBot
        ? 1
        : mode === 'boss_raid'
          ? Math.max(0, maxPlayers - 1)
          : teamSize === 2 && pvpFormat === 'teams'
            ? 1
            : 0;
  const allyBotCount = rawAllyCount as 0 | 1 | 2 | 3;

  const locale: LocaleCode = 'vi';
  const theme: ThemeMode =
    rec.theme === 'light' || rec.theme === 'dark' ? rec.theme : defaults.theme;
  const themePreset: ThemePresetId =
    typeof rec.themePreset === 'string' && rec.themePreset.trim()
      ? (rec.themePreset as ThemePresetId)
      : defaults.themePreset;

  return {
    mode,
    mapId,
    ...(bossId ? { bossId } : {}),
    pvpFormat,
    pveMode,
    bossRushCount,
    maxPlayers,
    allyBotCount,
    weaponId,
    avatarId,
    teamSize,
    botDifficulty,
    playerName:
      typeof rec.playerName === 'string' && rec.playerName.trim()
        ? rec.playerName.trim()
        : 'Xạ Thủ Gà',
    isGuest: Boolean(rec.isGuest),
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
    locale,
    theme,
    themePreset,
  };
}
