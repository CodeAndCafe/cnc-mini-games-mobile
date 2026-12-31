import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import type { LocaleCode, ThemeMode, ThemePresetId } from '../../shell/shellTypes';
import type {
  AchievementCategory,
  AchievementSpec,
  CampaignRunMetrics,
  CampaignRunState,
  CampaignStageGoal,
  CampaignStageSpec,
  ChapterChestSpec,
  DailyChestSpec,
  GardenActiveBuffs,
  GardenCampaignProgress,
  GardenPassState,
  GardenPassTierSpec,
  GardenStreakState,
  MasteryRankSpec,
  OfflineCatchupSummary,
  PlantRarity,
  SkygardenBoosterSpec,
  SkygardenDecorSpec,
  SkyThemeId,
  StreakRewardSpec,
  VisitorOfferSpec,
  VisitorSpec,
} from './skygardenTypesV2';

export type {
  AchievementCategory,
  AchievementSpec,
  CampaignRunMetrics,
  CampaignRunState,
  CampaignStageGoal,
  CampaignStageSpec,
  ChapterChestSpec,
  DailyChestSpec,
  GardenActiveBuffs,
  GardenCampaignProgress,
  GardenPassState,
  GardenPassTierSpec,
  GardenStreakState,
  MasteryRankSpec,
  OfflineCatchupSummary,
  PlantRarity,
  SkygardenBoosterSpec,
  SkygardenDecorSpec,
  SkyThemeId,
  StreakRewardSpec,
  VisitorOfferSpec,
  VisitorSpec,
};

export const SKYGARDEN_CONTRACT_VERSION = 'skygarden-v2' as const;
export const SKYGARDEN_SCHEMA_VERSION = 2;
export const SKYGARDEN_NUM_TIERS = 10;
export const SKYGARDEN_PLOTS_PER_TIER = 8;
export const SKYGARDEN_TOTAL_PLOTS = SKYGARDEN_NUM_TIERS * SKYGARDEN_PLOTS_PER_TIER;
export const SKYGARDEN_LEGACY_TOTAL_PLOTS = 48;
export const SKYGARDEN_DECORS_PER_TIER = 3;
export const SKYGARDEN_PROGRESS_MAX = 10000;
export const SKYGARDEN_WEATHER_CYCLE_SEC = 180;
export const SKYGARDEN_MARKET_EPOCH_SEC = 300;
export const SKYGARDEN_VISITOR_EPOCH_SEC = 1800;
export const SKYGARDEN_OFFLINE_SUMMARY_MIN_SEC = 600;
export const SKYGARDEN_HYBRID_CRAFT_SEC = 45;
export const SKYGARDEN_MAX_POT_LEVEL = 10;
export const SKYGARDEN_MAX_PET_STAGE = 3;
export const SKYGARDEN_GARDEN_PASS_MAX_TIER = 30;
export const SKYGARDEN_MAX_ACTION_LOG = 64;
export const SKYGARDEN_DEFAULT_MATCH_SEC = 180;
export const SKYGARDEN_FESTIVAL_SCALE = 12;
export const SKYGARDEN_COOP_GOAL_SCORE = 14000;
export const SKYGARDEN_WATERED_SPEED_BPS = 2000;
export const SKYGARDEN_BUG_PENALTY_BPS = 3500;
export const SKYGARDEN_CROW_PENALTY_BPS = 5000;
export const SKYGARDEN_MIN_EFF_SPEED_BPS = 4000;
export const SKYGARDEN_MARKET_MIN_BPS = 7000;
export const SKYGARDEN_MARKET_MAX_BPS = 15500;
export const SKYGARDEN_MARKET_HOT_DEAL_BPS = 18000;
export const SKYGARDEN_STARTING_GOLD = 500;
export const SKYGARDEN_STARTING_DUST = 15;
export const SKYGARDEN_STARTING_GEMS = 20;

export const SKYGARDEN_ALL_ASSET_FILES = [
  'poster.webp',
  'backdrop.webp',
  'backdrop-sunset.webp',
  'backdrop-cosmos.webp',
  'backdrop-sakura.webp',
  'backdrop-storm.webp',
  'backdrop-aurora.webp',
  'trophy.webp',
  'plants-sheet-a.webp',
  'plants-sheet-b.webp',
  'plants-sheet-c.webp',
  'pots-pets-sheet.webp',
  'pots-pets-sheet-b.webp',
  'machines-props-sheet.webp',
  'products-sheet.webp',
  'gems-tools-weather-sheet.webp',
  'npcs-modes-sheet.webp',
  'decors-sheet.webp',
  'boosters-weather-sheet.webp',
  'workshop-exp-sheet.webp',
  'campaign-props-sheet.webp',
  'scene-props.webp',
  'shelf.webp',
] as const;

export type SkygardenMode = 'zen_garden' | 'harvest_festival' | 'coop_beanstalk';
export type SkygardenAiDifficulty = 'easy' | 'medium' | 'hard';
export type SkygardenPlayerCount = 2 | 3 | 4;
export type SkygardenWeatherId =
  | 'sunny'
  | 'rainy'
  | 'sakura_breeze'
  | 'crystal_mist'
  | 'meteor_shower'
  | 'aurora_storm';
export type SkygardenMutationTier = 'none' | 'golden' | 'crystal' | 'nebula' | 'prism';
export type SkygardenPestType = 'none' | 'bug' | 'crow';
export type SkygardenPlantFamily =
  | 'sun'
  | 'aqua'
  | 'frost'
  | 'ember'
  | 'wind'
  | 'cosmic'
  | 'storm'
  | 'aurora';

export interface SkygardenWeatherSpec {
  id: SkygardenWeatherId;
  nameVi: string;
  speedBps: number;
  pestBps: number;
  mutBonusBps: number;
  xpBonusBps?: number;
  autoWater: boolean;
  buffHintVi?: string;
  sprite?: SkygardenSpriteCoord;
}

export interface SkygardenTierSpec {
  index: number;
  nameVi: string;
  skyTheme: SkyThemeId;
  unlockLevel: number;
  unlockGold: number;
  unlockStars: number;
  speedBps: number;
  mutBps: number;
  pestDefBps: number;
  goldBonusBps: number;
  xpBonusBps: number;
  bonusDustHarvest: number;
  autoWaterOnStorm: boolean;
  passiveDescVi: string;
  skyTop: string;
  skyBottom: string;
  biome: 'meadow' | 'sunset' | 'sakura' | 'storm' | 'aurora' | 'cosmos';
}

export type SkygardenSpriteSheetKey =
  | 'plants-a'
  | 'plants-b'
  | 'plants-c'
  | 'pots-pets'
  | 'pots-pets-b'
  | 'machines-props'
  | 'products'
  | 'gems-tools-weather'
  | 'npcs-modes'
  | 'decors'
  | 'boosters-weather'
  | 'workshop-exp'
  | 'campaign-props';

export interface SkygardenSpriteCoord {
  sheet: SkygardenSpriteSheetKey;
  col: number;
  row: number;
}

export interface SkygardenPlantSpec {
  id: string;
  nameVi: string;
  family: SkygardenPlantFamily;
  rarity: PlantRarity;
  tier: number;
  seedCost: number;
  baseSell: number;
  growthSec: number;
  xp: number;
  baseMutBps: number;
  isHybrid: boolean;
  parentA?: string;
  parentB?: string;
  sprite: SkygardenSpriteCoord;
}

export interface SkygardenPotSpec {
  id: string;
  nameVi: string;
  tier: number;
  cost: number;
  speedBps: number;
  mutBps: number;
  pestDefBps: number;
  stealDefBps: number;
  goldBonusBps?: number;
  xpBonusBps?: number;
  perkLabelVi?: string;
  sprite: SkygardenSpriteCoord;
}

export interface SkygardenGemSpec {
  id: string;
  nameVi: string;
  costGold: number;
  costGems: number;
  speedBps: number;
  mutBps: number;
  pestDefBps: number;
  stealDefBps: number;
  accentHex: string;
  buffLabelVi: string;
  sprite: SkygardenSpriteCoord;
}

export interface SkygardenMachineSpec {
  id: string;
  nameVi: string;
  cost: number;
  tier: number;
  sprite: SkygardenSpriteCoord;
}

export interface SkygardenProductSpec {
  id: string;
  nameVi: string;
  machineId: string;
  ingredients: Record<string, number>;
  craftSec: number;
  baseSell: number;
  xp: number;
  sprite: SkygardenSpriteCoord;
}

export interface SkygardenPetSpec {
  id: string;
  nameVi: string;
  unlockCost: number;
  evolveCosts: readonly [number, number];
  speedBps: readonly [number, number, number];
  mutBps: readonly [number, number, number];
  pestDefBps: readonly [number, number, number];
  stealDefBps: readonly [number, number, number];
  goldBonusBps?: readonly [number, number, number];
  xpBonusBps?: readonly [number, number, number];
  autoWaterPlots?: readonly [number, number, number];
  pestRewardBps: number;
  airshipBonusBps: number;
  roleVi: string;
  sprite: SkygardenSpriteCoord;
}

export interface SkygardenMilestoneSpec {
  id: string;
  labelVi: string;
  kind: 'plants' | 'hybrids' | 'products' | 'mutations';
  target: number;
  rewardGold: number;
  rewardStarDust: number;
  rewardGems: number;
  rewardXp: number;
}

export interface SkygardenPlotState {
  plotIndex: number;
  potId: string;
  potLevel: number;
  potPityBps: number;
  gemId: string;
  plantId: string;
  plantSeq: number;
  progress: number;
  progressRem: number;
  watered: boolean;
  mutation: SkygardenMutationTier;
  pest: SkygardenPestType;
  stealLocked: boolean;
  stolenCount: number;
  boostFert?: boolean;
  boostMut?: boolean;
}

export interface SkygardenMachineState {
  machineId: string;
  owned: boolean;
  activeRecipeId: string;
  remainingSec: number;
  readyOutputId: string;
}

export interface SkygardenHybridBenchState {
  activeHybridId: string;
  parentA: string;
  parentB: string;
  remainingSec: number;
  readyHybridId: string;
}

export interface SkygardenAirshipCrate {
  crateIndex: number;
  itemId: string;
  itemKind: 'crop' | 'product';
  quantity: number;
  rewardGold: number;
  rewardXp: number;
  rewardStarDust: number;
  fulfilled: boolean;
}

export interface SkygardenAirshipOrder {
  orderSeq: number;
  crates: SkygardenAirshipCrate[];
  grandRewardGold: number;
  grandRewardStarDust: number;
  grandRewardGems: number;
  grandRewardXp: number;
}

export interface SkygardenPetState {
  petId: string;
  unlocked: boolean;
  stage: number;
}

export interface SkygardenDailyQuestState {
  id: string;
  labelVi: string;
  progress: number;
  target: number;
  rewardGold: number;
  rewardStarDust: number;
  rewardGems: number;
  claimed: boolean;
}

export interface SkygardenStats {
  totalHarvests: number;
  rareHarvests: number;
  hybridsBred: number;
  productsCrafted: number;
  airshipsLaunched: number;
  pestsCleared: number;
  neighborsHelped: number;
  stealsSucceeded: number;
  peakPotLevel: number;
  totalGoldEarned: number;
}

export interface SkygardenState {
  schemaVersion?: number;
  ownerId: string;
  ownerName: string;
  mode: SkygardenMode;
  gardenSeed: number;
  timeScale: number;
  lastTickSec: number;
  actionSeq: number;
  plantCounter: number;
  weather: SkygardenWeatherSpec;
  marketEpoch: number;
  gold: number;
  starDust: number;
  gems: number;
  level: number;
  xp: number;
  nextLevelXp: number;
  unlockedTiers: number;
  plots: SkygardenPlotState[];
  seeds: Record<string, number>;
  crops: Record<string, number>;
  rareCrops: Record<string, number>;
  sparePots: Record<string, number>;
  gemsBag: Record<string, number>;
  products: Record<string, number>;
  machines: Record<string, SkygardenMachineState>;
  hybridBench: SkygardenHybridBenchState;
  airship: SkygardenAirshipOrder;
  pets: Record<string, SkygardenPetState>;
  activePetId: string;
  discoveredPlants: Record<string, boolean>;
  discoveredMutations: Record<string, boolean>;
  discoveredProducts: Record<string, boolean>;
  claimedAlmanacMilestones: Record<string, boolean>;
  dailyDayKey: number;
  dailyQuests: SkygardenDailyQuestState[];
  stats: SkygardenStats;
  prosperityScore: number;
  appliedActionIds: string[];
  decorsBag?: Record<string, number>;
  floorDecors?: Record<number, Array<string | null>>;
  boostersBag?: Record<string, number>;
  activeBuffs?: GardenActiveBuffs;
  campaign?: GardenCampaignProgress;
  streak?: GardenStreakState;
  gardenPass?: GardenPassState;
  achievementsClaimed?: Record<string, boolean>;
  dailyChestsClaimed?: Record<string, boolean>;
  visitorClaims?: Record<string, boolean>;
}

export type SkygardenActionType =
  | 'unlock_tier'
  | 'place_pot'
  | 'buy_item'
  | 'plant'
  | 'water'
  | 'clear_pest'
  | 'harvest'
  | 'enhance_pot'
  | 'inlay_gem'
  | 'start_hybrid'
  | 'collect_hybrid'
  | 'buy_machine'
  | 'start_craft'
  | 'collect_craft'
  | 'fulfill_airship'
  | 'sell_market'
  | 'unlock_pet'
  | 'evolve_pet'
  | 'equip_pet'
  | 'claim_quest'
  | 'claim_almanac'
  | 'buy_decor'
  | 'place_decor'
  | 'remove_decor'
  | 'buy_booster'
  | 'use_booster'
  | 'batch_harvest'
  | 'batch_water'
  | 'batch_plant'
  | 'claim_streak'
  | 'claim_garden_pass'
  | 'claim_chapter_chest'
  | 'claim_achievement'
  | 'claim_daily_chest'
  | 'trade_visitor'
  | 'complete_campaign_stage'
  | 'finish_stage';

export interface SkygardenActionPayload {
  actionId?: string;
  /** When it was done on the device, for actions sent later. */
  atSec?: number;
  type: SkygardenActionType;
  plotIndex?: number;
  plotIndices?: number[];
  tierIndex?: number;
  itemId?: string;
  itemKind?: string;
  quantity?: number;
  potId?: string;
  gemId?: string;
  plantId?: string;
  parentA?: string;
  parentB?: string;
  machineId?: string;
  recipeId?: string;
  crateIndex?: number;
  petId?: string;
  questId?: string;
  milestoneId?: string;
  mutation?: string;
  decorId?: string;
  decorSlot?: number;
  boosterId?: string;
  stageId?: string;
  stars?: number;
  score?: number;
  passTier?: number;
  chapter?: number;
  chapterId?: string;
  achievementId?: string;
  chestId?: string;
  chestIndex?: number;
  offerIndex?: number;
}

export interface SkygardenActionResult {
  deduplicated?: boolean;
  actionType: string;
  messageVi: string;
  goldDelta?: number;
  starDustDelta?: number;
  gemsDelta?: number;
  xpDelta?: number;
  affectedPlots?: number[];
  success: boolean;
}

export interface SkygardenNeighborSummary {
  targetId: string;
  displayName: string;
  isNpc: boolean;
  avatarSeed?: string;
  level: number;
  unlockedTiers: number;
  prosperityScore: number;
  ripePlots: number;
  pestPlots: number;
  unwateredPlots: number;
  activePetId?: string;
}

export interface SkygardenNeighborInteractPayload {
  actionId?: string;
  action: 'water' | 'clear_pest' | 'steal';
  plotIndex: number;
}

export interface SkygardenNeighborInteractResult {
  deduplicated?: boolean;
  action: string;
  plotIndex: number;
  success: boolean;
  caught?: boolean;
  stolenItemId?: string;
  goldEarned?: number;
  starDustEarned?: number;
  xpEarned?: number;
  messageVi: string;
}

export interface SkygardenRoomStanding {
  playerId: string;
  displayName: string;
  placement: number;
  prosperityScore: number;
  totalHarvests: number;
  rareHarvests: number;
  airshipsLaunched: number;
  eloDelta: number;
  isBot: boolean;
}

export interface SkygardenRoomPlayerState {
  id: string;
  seatIndex: number;
  playerType: 'user' | 'guest' | 'bot';
  playerId: string | null;
  displayName: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
  prosperityScore: number;
  garden?: SkygardenState;
}

export interface SkygardenRoomState {
  matchId: string;
  mode: SkygardenMode;
  phase: 'playing' | 'finished';
  durationSec: number;
  remainingSec: number;
  startedAtSec: number;
  endsAtSec?: number;
  lastTickSec?: number;
  finishedAtSec: number;
  coopScore: number;
  coopGoal: number;
  coopWon: boolean;
  winnerId: string | null;
  players: SkygardenRoomPlayerState[];
  finalStandings: SkygardenRoomStanding[];
}

export interface SkygardenOverlayConfig {
  mode: SkygardenMode;
  maxPlayers: SkygardenPlayerCount;
  aiDifficulty: SkygardenAiDifficulty;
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

export interface SkygardenOverlayScoreReport {
  game?: 'skygarden';
  mode?: SkygardenMode;
  won: boolean;
  isDraw?: boolean;
  myRank?: number;
  score: number;
  prosperityScore?: number;
  totalHarvests?: number;
  rareHarvests?: number;
  hybridsBred?: number;
  airshipsLaunched?: number;
  eloDelta: number;
  isOfflineLocal?: boolean;
  dedupeKey?: string;
  verifiedResult?: GameResultEnvelope;
}

export interface SkygardenRoomLobby {
  names: string[];
  maxPlayers: number;
  iAmHost: boolean;
}

export interface SkygardenRoomSnapshot {
  /** Set only while the room waits to start. */
  lobby?: SkygardenRoomLobby | null;
  roomId: string;
  roomCode: string;
  status: 'waiting' | 'playing' | 'finished';
  version: number;
  myActorId?: string | null;
  roomState: SkygardenRoomState | null;
  verifiedResult?: unknown;
}

export function isValidSkygardenMode(v: unknown): v is SkygardenMode {
  return v === 'zen_garden' || v === 'harvest_festival' || v === 'coop_beanstalk';
}

export function clampSkygardenPlayerCount(raw: unknown): SkygardenPlayerCount {
  const n = Math.round(typeof raw === 'number' ? raw : Number(raw));
  if (!Number.isFinite(n) || n < 2) return 2;
  if (n > 4) return 4;
  return n as SkygardenPlayerCount;
}

export function parseSkygardenOverlayConfig(
  data: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): SkygardenOverlayConfig {
  const d = data ?? {};
  const mode: SkygardenMode = isValidSkygardenMode(d.mode) ? d.mode : 'zen_garden';
  const aiDiff: SkygardenAiDifficulty =
    d.aiDifficulty === 'easy' || d.aiDifficulty === 'hard' ? d.aiDifficulty : 'medium';
  const playerType = d.playerType === 'user' ? 'user' : 'guest';
  const isGuest = typeof d.isGuest === 'boolean' ? d.isGuest : playerType !== 'user';
  const theme: ThemeMode = d.theme === 'light' || d.theme === 'dark' ? d.theme : defaults.theme;
  return {
    mode,
    maxPlayers: clampSkygardenPlayerCount(d.maxPlayers ?? 4),
    aiDifficulty: aiDiff,
    isSoloAi: typeof d.isSoloAi === 'boolean' ? d.isSoloAi : !d.roomId,
    playerType,
    playerId:
      typeof d.playerId === 'string' && d.playerId.trim() ? d.playerId.trim() : 'guest-local',
    playerName:
      typeof d.playerName === 'string' && d.playerName.trim() ? d.playerName.trim() : 'Thợ Vườn',
    isGuest,
    accessToken: typeof d.accessToken === 'string' ? d.accessToken : null,
    guestToken: typeof d.guestToken === 'string' ? d.guestToken : null,
    apiBaseUrl:
      typeof d.apiBaseUrl === 'string' && d.apiBaseUrl.trim()
        ? d.apiBaseUrl.trim()
        : defaults.apiBaseUrl,
    ...(typeof d.roomId === 'string' && d.roomId.trim() ? { roomId: d.roomId.trim() } : {}),
    ...(typeof d.roomCode === 'string' && d.roomCode.trim() ? { roomCode: d.roomCode.trim() } : {}),
    ...(typeof d.myPlayerId === 'string' && d.myPlayerId.trim()
      ? { myPlayerId: d.myPlayerId.trim() }
      : {}),
    initialState:
      d.initialState && typeof d.initialState === 'object'
        ? (d.initialState as Record<string, unknown>)
        : null,
    locale: defaults.locale,
    theme,
    themePreset: defaults.themePreset,
  };
}
