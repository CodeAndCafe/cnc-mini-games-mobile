import {
  GEM_BY_ID,
  MARKET_INDEX_BY_ID,
  MARKET_ITEM_ORDER,
  PET_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_MACHINES,
  SKYGARDEN_PETS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_PRODUCTS,
  SKYGARDEN_WEATHER_CATALOG,
  xpForNextLevel,
} from './skygardenCatalog';
import {
  achievementProgress,
  activeVisitorAt,
  computeFloorBuffs,
  computeOfflineSummary,
  countCompletedDailyQuests,
  countOwnedDecors,
  defaultDailyQuestsV2,
  defaultFloorDecors,
  emptyPlot,
  globalAirshipDecorBonus,
  hashSky32,
  hydrateGardenState,
  isMarketHotDeal,
  marketHotDealIndices,
  marketHotDealsAt,
  totalCampaignStars,
} from './skygardenHydrate';
import {
  SKYGARDEN_BUG_PENALTY_BPS,
  SKYGARDEN_CROW_PENALTY_BPS,
  SKYGARDEN_FESTIVAL_SCALE,
  SKYGARDEN_MARKET_EPOCH_SEC,
  SKYGARDEN_MARKET_HOT_DEAL_BPS,
  SKYGARDEN_MARKET_MAX_BPS,
  SKYGARDEN_MARKET_MIN_BPS,
  SKYGARDEN_MAX_ACTION_LOG,
  SKYGARDEN_MAX_POT_LEVEL,
  SKYGARDEN_MIN_EFF_SPEED_BPS,
  SKYGARDEN_NUM_TIERS,
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  SKYGARDEN_SCHEMA_VERSION,
  SKYGARDEN_STARTING_DUST,
  SKYGARDEN_STARTING_GEMS,
  SKYGARDEN_STARTING_GOLD,
  SKYGARDEN_TOTAL_PLOTS,
  SKYGARDEN_WATERED_SPEED_BPS,
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type OfflineCatchupSummary,
  type SkygardenAirshipCrate,
  type SkygardenAirshipOrder,
  type SkygardenMachineState,
  type SkygardenMode,
  type SkygardenPetState,
  type SkygardenPlantSpec,
  type SkygardenPlotState,
  type SkygardenState,
  type SkygardenWeatherSpec,
} from './skygardenTypes';

export {
  achievementProgress,
  activeVisitorAt,
  computeFloorBuffs,
  computeOfflineSummary,
  countCompletedDailyQuests,
  countOwnedDecors,
  defaultDailyQuestsV2 as defaultDailyQuests,
  defaultDailyQuestsV2,
  defaultFloorDecors,
  emptyPlot,
  globalAirshipDecorBonus,
  hydrateGardenState,
  isMarketHotDeal,
  marketHotDealIndices,
  marketHotDealsAt,
  totalCampaignStars,
};

export const SKYGARDEN_LOCAL_SAVE_PREFIX = 'cnc_skygarden_state_v1_';

/** Bit-exact 32-bit hash matching Go skygarden.SkyHash32 with zero float drift. */
export function skyHash32(seed: number, salt: number): number {
  return hashSky32(seed, salt);
}

export function floorDivInt(a: number, b: number): number {
  return Math.floor(a / b);
}

export function seedFromString(s: string): number {
  let h = 2166136261 >>> 0;
  const bytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(s)
      : Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);
  for (let i = 0; i < bytes.length; i += 1) {
    h = (h ^ bytes[i]) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 0x5c7a91d3 : h;
}

/** Deterministic 6-weather cycle bit-exact with Go `WeatherAt`. */
export function weatherAt(gardenSeed: number, tsSec: number): SkygardenWeatherSpec {
  const epoch = floorDivInt(tsSec, SKYGARDEN_WEATHER_CYCLE_SEC);
  const salt = Math.imul(epoch | 0, 0x9e3779b1) >>> 0;
  const roll = skyHash32(gardenSeed >>> 0, salt) % 100;
  if (roll < 34) return { ...SKYGARDEN_WEATHER_CATALOG.sunny };
  if (roll < 59) return { ...SKYGARDEN_WEATHER_CATALOG.rainy };
  if (roll < 74) return { ...SKYGARDEN_WEATHER_CATALOG.sakura_breeze };
  if (roll < 86) return { ...SKYGARDEN_WEATHER_CATALOG.crystal_mist };
  if (roll < 94) return { ...SKYGARDEN_WEATHER_CATALOG.meteor_shower };
  return { ...SKYGARDEN_WEATHER_CATALOG.aurora_storm };
}

export function effectiveWeatherAt(s: SkygardenState, tsSec: number): SkygardenWeatherSpec {
  const buffs = s.activeBuffs;
  if (
    buffs?.weatherOverrideId &&
    tsSec < (buffs.weatherOverrideUntilSec ?? 0) &&
    SKYGARDEN_WEATHER_CATALOG[buffs.weatherOverrideId]
  ) {
    return { ...SKYGARDEN_WEATHER_CATALOG[buffs.weatherOverrideId] };
  }
  return weatherAt(s.gardenSeed, tsSec);
}

/** Deterministic market multiplier in [7000..15500] bps or 18000 bps for Hot Deals. */
export function marketPriceMultBps(gardenSeed: number, marketEpoch: number, itemId: string): number {
  const itemIdx = MARKET_INDEX_BY_ID[itemId];
  if (itemIdx === undefined) return 10000;
  const [h1, h2] = marketHotDealIndices(gardenSeed, marketEpoch);
  if (itemIdx === h1 || itemIdx === h2) {
    return SKYGARDEN_MARKET_HOT_DEAL_BPS;
  }
  const salt = ((Math.imul(marketEpoch | 0, 131) >>> 0) + (itemIdx >>> 0)) >>> 0;
  const h = skyHash32(((gardenSeed >>> 0) ^ 0x51a7) >>> 0, salt);
  return SKYGARDEN_MARKET_MIN_BPS + (h % (SKYGARDEN_MARKET_MAX_BPS - SKYGARDEN_MARKET_MIN_BPS + 1));
}

export function marketPricesAt(gardenSeed: number, tsSec: number): Record<string, number> {
  const epoch = floorDivInt(tsSec, SKYGARDEN_MARKET_EPOCH_SEC);
  const out: Record<string, number> = {};
  for (const id of MARKET_ITEM_ORDER) {
    out[id] = marketPriceMultBps(gardenSeed, epoch, id);
  }
  return out;
}

export function activePetBonuses(s: SkygardenState) {
  const empty = {
    speedBps: 0,
    mutBps: 0,
    pestDefBps: 0,
    stealDefBps: 0,
    goldBonusBps: 0,
    xpBonusBps: 0,
    autoWaterPlots: 0,
    pestRewardBps: 0,
    airshipBonusBps: 0,
  };
  if (!s.activePetId) return empty;
  const ps = s.pets[s.activePetId];
  const spec = PET_BY_ID[s.activePetId];
  if (!spec || !ps || !ps.unlocked || ps.stage < 1) return empty;
  const idx = Math.min(2, ps.stage - 1);
  return {
    speedBps: spec.speedBps[idx],
    mutBps: spec.mutBps[idx],
    pestDefBps: spec.pestDefBps[idx],
    stealDefBps: spec.stealDefBps[idx],
    goldBonusBps: spec.goldBonusBps ? spec.goldBonusBps[idx] : 0,
    xpBonusBps: spec.xpBonusBps ? spec.xpBonusBps[idx] : 0,
    autoWaterPlots: spec.autoWaterPlots ? spec.autoWaterPlots[idx] : 0,
    pestRewardBps: spec.pestRewardBps,
    airshipBonusBps: spec.airshipBonusBps,
  };
}

export function plotModifiers(plot: SkygardenPlotState) {
  let speedBps = 0;
  let mutBps = 0;
  let pestDefBps = 0;
  let stealDefBps = 0;
  let goldBonusBps = 0;
  let xpBonusBps = 0;
  const pot = plot.potId ? POT_BY_ID[plot.potId] : undefined;
  if (pot) {
    speedBps += pot.speedBps;
    mutBps += pot.mutBps;
    pestDefBps += pot.pestDefBps;
    stealDefBps += pot.stealDefBps;
    goldBonusBps += pot.goldBonusBps ?? 0;
    xpBonusBps += pot.xpBonusBps ?? 0;
  }
  const lvl = Math.max(0, Math.min(SKYGARDEN_MAX_POT_LEVEL, plot.potLevel));
  speedBps += lvl * 500;
  mutBps += lvl * 60;
  goldBonusBps += lvl * 400;
  stealDefBps += lvl * 500;
  const gem = plot.gemId ? GEM_BY_ID[plot.gemId] : undefined;
  if (gem) {
    speedBps += gem.speedBps;
    mutBps += gem.mutBps;
    pestDefBps += gem.pestDefBps;
    stealDefBps += gem.stealDefBps;
  }
  return { speedBps, mutBps, pestDefBps, stealDefBps, goldBonusBps, xpBonusBps };
}

/**
 * Whether everything a product needs can be planted from shop seeds on the unlocked tiers.
 * Hybrids need the breeding bench first, so an airship never asks for goods made of them.
 */
function canGrowIngredients(ingredients: Record<string, number>, maxTier: number): boolean {
  return Object.keys(ingredients).every((id) => {
    const p = PLANT_BY_ID[id];
    return Boolean(p) && !p.isHybrid && p.tier <= maxTier;
  });
}

export function generateAirshipOrder(
  seed: number,
  orderSeq: number,
  unlockedTiers: number,
  machines: Record<string, SkygardenMachineState>,
): SkygardenAirshipOrder {
  const maxTier = Math.max(0, unlockedTiers - 1);
  const pool: Array<{ id: string; kind: 'crop' | 'product'; baseSell: number }> = [];
  for (const p of SKYGARDEN_PLANTS) {
    if (!p.isHybrid && p.tier <= maxTier) {
      pool.push({ id: p.id, kind: 'crop', baseSell: p.baseSell });
    }
  }
  for (const pr of SKYGARDEN_PRODUCTS) {
    if (machines[pr.machineId]?.owned && canGrowIngredients(pr.ingredients, maxTier)) {
      pool.push({ id: pr.id, kind: 'product', baseSell: pr.baseSell });
    }
  }
  if (pool.length === 0) {
    pool.push({ id: 'sunflower', kind: 'crop', baseSell: 36 });
  }
  const crates: SkygardenAirshipCrate[] = [];
  let grandGold = 0;
  for (let i = 0; i < 3; i += 1) {
    const salt = ((Math.imul(orderSeq, 977) >>> 0) + (Math.imul(i + 1, 31) >>> 0)) >>> 0;
    const h = skyHash32(((seed >>> 0) ^ 0x7a1f) >>> 0, salt);
    const pick = pool[h % pool.length];
    const qty = pick.kind === 'product' ? 1 + ((h >>> 8) % 2) : 2 + ((h >>> 8) % 3);
    const rewardGold = Math.max(60, Math.floor((pick.baseSell * qty * 135) / 100));
    crates.push({
      crateIndex: i,
      itemId: pick.id,
      itemKind: pick.kind,
      quantity: qty,
      rewardGold,
      rewardXp: 20 + qty * 8 + maxTier * 6,
      rewardStarDust: 3 + maxTier,
      fulfilled: false,
    });
    grandGold += Math.floor(rewardGold / 2);
  }
  return {
    orderSeq,
    crates,
    grandRewardGold: grandGold + 180 + maxTier * 120,
    grandRewardStarDust: 10 + maxTier * 3,
    grandRewardGems: 3 + Math.floor(maxTier / 2),
    grandRewardXp: 80 + maxTier * 30,
  };
}

/** Exact integer prosperity formula identical to Go `ComputeProsperityScore`. */
export function computeProsperityScore(s: SkygardenState): number {
  let totalPotLvls = 0;
  for (const pl of s.plots) {
    if (pl.potId) totalPotLvls += pl.potLevel;
  }
  let machinesOwned = 0;
  for (const ms of Object.values(s.machines)) {
    if (ms?.owned) machinesOwned += 1;
  }
  let petStages = 0;
  for (const ps of Object.values(s.pets)) {
    if (ps?.unlocked) petStages += ps.stage;
  }
  let hybridsFound = 0;
  for (const [id, ok] of Object.entries(s.discoveredPlants)) {
    if (ok && PLANT_BY_ID[id]?.isHybrid) hybridsFound += 1;
  }
  const almanacTotal =
    Object.values(s.discoveredPlants).filter(Boolean).length +
    Object.values(s.discoveredMutations).filter(Boolean).length +
    Object.values(s.discoveredProducts).filter(Boolean).length;
  const score =
    Math.floor(s.gold / 10) +
    s.level * 250 +
    s.unlockedTiers * 400 +
    totalPotLvls * 120 +
    s.stats.totalHarvests * 15 +
    s.stats.rareHarvests * 90 +
    hybridsFound * 350 +
    machinesOwned * 300 +
    s.stats.productsCrafted * 45 +
    s.stats.airshipsLaunched * 500 +
    petStages * 200 +
    almanacTotal * 80;
  return Math.max(0, score);
}

function sanitizeCountMap(m?: Record<string, number>): void {
  if (!m) return;
  for (const key of Object.keys(m)) {
    if (!Number.isFinite(m[key]) || m[key] <= 0) {
      delete m[key];
    } else {
      m[key] = Math.floor(m[key]);
    }
  }
}

export function enforceGardenInvariants(s: SkygardenState): void {
  s.schemaVersion = SKYGARDEN_SCHEMA_VERSION;
  s.gold = Math.max(0, Math.floor(s.gold));
  s.starDust = Math.max(0, Math.floor(s.starDust));
  s.gems = Math.max(0, Math.floor(s.gems));
  s.xp = Math.max(0, Math.floor(s.xp));
  s.level = Math.max(1, Math.floor(s.level));
  s.unlockedTiers = Math.max(1, Math.min(SKYGARDEN_NUM_TIERS, Math.floor(s.unlockedTiers)));
  s.nextLevelXp = xpForNextLevel(s.level);
  sanitizeCountMap(s.seeds);
  sanitizeCountMap(s.crops);
  sanitizeCountMap(s.rareCrops);
  sanitizeCountMap(s.sparePots);
  sanitizeCountMap(s.gemsBag);
  sanitizeCountMap(s.products);
  sanitizeCountMap(s.decorsBag);
  sanitizeCountMap(s.boostersBag);
  for (const pl of s.plots) {
    pl.potLevel = Math.max(0, Math.min(SKYGARDEN_MAX_POT_LEVEL, Math.floor(pl.potLevel)));
    pl.progress = Math.max(0, Math.min(SKYGARDEN_PROGRESS_MAX, Math.floor(pl.progress)));
  }
  if (s.activeBuffs && (s.activeBuffs.luckyEnhanceCharges ?? 0) < 0) {
    s.activeBuffs.luckyEnhanceCharges = 0;
  }
}

export function createNewGarden(
  ownerId: string,
  ownerName: string,
  mode: SkygardenMode,
  seed: number,
  nowSec: number,
): SkygardenState {
  const effectiveSeed = (seed >>> 0) || seedFromString(`${ownerId}:${mode}`);
  const timeScale = mode === 'harvest_festival' || mode === 'coop_beanstalk' ? SKYGARDEN_FESTIVAL_SCALE : 1;
  const plots: SkygardenPlotState[] = Array.from({ length: SKYGARDEN_TOTAL_PLOTS }, (_, i) => {
    const pl = emptyPlot(i);
    if (i < 4) pl.potId = 'terracotta';
    if (i < 2) {
      pl.plantId = 'sunflower';
      pl.plantSeq = i + 1;
    }
    return pl;
  });
  const machines: Record<string, SkygardenMachineState> = {};
  for (const m of SKYGARDEN_MACHINES) {
    machines[m.id] = { machineId: m.id, owned: false, activeRecipeId: '', remainingSec: 0, readyOutputId: '' };
  }
  const pets: Record<string, SkygardenPetState> = {};
  for (const p of SKYGARDEN_PETS) {
    pets[p.id] = { petId: p.id, unlocked: p.id === 'cloud_puppy', stage: p.id === 'cloud_puppy' ? 1 : 0 };
  }
  const state: SkygardenState = {
    schemaVersion: SKYGARDEN_SCHEMA_VERSION,
    ownerId,
    ownerName,
    mode,
    gardenSeed: effectiveSeed,
    timeScale,
    lastTickSec: nowSec,
    actionSeq: 0,
    plantCounter: 2,
    weather: weatherAt(effectiveSeed, nowSec),
    marketEpoch: floorDivInt(nowSec, SKYGARDEN_MARKET_EPOCH_SEC),
    gold: SKYGARDEN_STARTING_GOLD,
    starDust: SKYGARDEN_STARTING_DUST,
    gems: SKYGARDEN_STARTING_GEMS,
    level: 1,
    xp: 0,
    nextLevelXp: xpForNextLevel(1),
    unlockedTiers: 1,
    plots,
    seeds: { sunflower: 6, sun_rose: 3, dew_fern: 2 },
    crops: {},
    rareCrops: {},
    sparePots: { terracotta: 2 },
    gemsBag: {},
    products: {},
    machines,
    hybridBench: { activeHybridId: '', parentA: '', parentB: '', remainingSec: 0, readyHybridId: '' },
    airship: generateAirshipOrder(effectiveSeed, 1, 1, machines),
    pets,
    activePetId: 'cloud_puppy',
    discoveredPlants: { sunflower: true },
    discoveredMutations: {},
    discoveredProducts: {},
    claimedAlmanacMilestones: {},
    dailyDayKey: floorDivInt(nowSec, 86400),
    dailyQuests: defaultDailyQuestsV2(),
    stats: {
      totalHarvests: 0,
      rareHarvests: 0,
      hybridsBred: 0,
      productsCrafted: 0,
      airshipsLaunched: 0,
      pestsCleared: 0,
      neighborsHelped: 0,
      stealsSucceeded: 0,
      peakPotLevel: 0,
      totalGoldEarned: 0,
    },
    prosperityScore: 0,
    appliedActionIds: [],
    decorsBag: {},
    floorDecors: defaultFloorDecors(),
    boostersBag: {},
    activeBuffs: {},
    campaign: { starsByStage: {}, bestScoreByStage: {}, claimedChapterChests: {} },
    streak: { day: 0, lastClaimDayKey: 0 },
    gardenPass: { points: 0, claimedTiers: {} },
    achievementsClaimed: {},
    dailyChestsClaimed: {},
    visitorClaims: {},
  };
  state.prosperityScore = computeProsperityScore(state);
  return state;
}

export function cloneGardenState(s: SkygardenState): SkygardenState {
  const floorDecors: Record<number, Array<string | null>> = {};
  for (const [k, arr] of Object.entries(s.floorDecors ?? defaultFloorDecors())) {
    floorDecors[Number(k)] = [...arr];
  }
  return {
    ...s,
    weather: { ...s.weather },
    plots: s.plots.map((pl) => ({ ...pl })),
    seeds: { ...s.seeds },
    crops: { ...s.crops },
    rareCrops: { ...s.rareCrops },
    sparePots: { ...s.sparePots },
    gemsBag: { ...s.gemsBag },
    products: { ...s.products },
    machines: Object.fromEntries(Object.entries(s.machines).map(([k, v]) => [k, { ...v }])),
    hybridBench: { ...s.hybridBench },
    airship: { ...s.airship, crates: s.airship.crates.map((c) => ({ ...c })) },
    pets: Object.fromEntries(Object.entries(s.pets).map(([k, v]) => [k, { ...v }])),
    discoveredPlants: { ...s.discoveredPlants },
    discoveredMutations: { ...s.discoveredMutations },
    discoveredProducts: { ...s.discoveredProducts },
    claimedAlmanacMilestones: { ...s.claimedAlmanacMilestones },
    dailyQuests: s.dailyQuests.map((q) => ({ ...q })),
    stats: { ...s.stats },
    appliedActionIds: [...s.appliedActionIds],
    decorsBag: { ...(s.decorsBag ?? {}) },
    floorDecors,
    boostersBag: { ...(s.boostersBag ?? {}) },
    activeBuffs: { ...(s.activeBuffs ?? {}) },
    campaign: {
      starsByStage: { ...(s.campaign?.starsByStage ?? {}) },
      bestScoreByStage: { ...(s.campaign?.bestScoreByStage ?? {}) },
      claimedChapterChests: { ...(s.campaign?.claimedChapterChests ?? {}) },
    },
    streak: { day: s.streak?.day ?? 0, lastClaimDayKey: s.streak?.lastClaimDayKey ?? 0 },
    gardenPass: {
      points: s.gardenPass?.points ?? 0,
      claimedTiers: { ...(s.gardenPass?.claimedTiers ?? {}) },
    },
    achievementsClaimed: { ...(s.achievementsClaimed ?? {}) },
    dailyChestsClaimed: { ...(s.dailyChestsClaimed ?? {}) },
    visitorClaims: { ...(s.visitorClaims ?? {}) },
  };
}

export function rollPlotMutation(
  seed: number,
  pl: SkygardenPlotState,
  plant: SkygardenPlantSpec,
  weather: SkygardenWeatherSpec,
  bonusMutBps: number,
  epoch: number,
  activePetId: string,
): void {
  if (pl.mutation !== 'none') return;
  const totalMut = Math.max(
    0,
    Math.min(9500, plant.baseMutBps + weather.mutBonusBps + bonusMutBps + (pl.boostMut ? 3500 : 0)),
  );
  const salt =
    (Math.imul(pl.plotIndex + 1, 1009) ^ Math.imul(pl.plantSeq, 65537) ^ (epoch | 0)) >>> 0;
  const h = skyHash32(seed >>> 0, salt);
  if (h % 10000 >= totalMut) {
    pl.mutation = 'none';
    return;
  }
  let band = (h >>> 14) % 100;
  if (weather.id === 'crystal_mist' && band < 85) {
    band = Math.min(84, band + 15);
  } else if (weather.id === 'meteor_shower' || weather.id === 'aurora_storm') {
    band = Math.min(99, band + 20);
  }
  const tierIdx = Math.floor(pl.plotIndex / SKYGARDEN_PLOTS_PER_TIER);
  const prismEligible =
    tierIdx >= 7 ||
    weather.id === 'aurora_storm' ||
    Boolean(pl.boostMut) ||
    activePetId === 'star_phoenix';

  if (prismEligible && band >= 92) {
    pl.mutation = 'prism';
  } else if (band >= 85) {
    pl.mutation = 'nebula';
  } else if (band >= 55) {
    pl.mutation = 'crystal';
  } else {
    pl.mutation = 'golden';
  }
}

/** Pure-integer weather-boundary catchup, bit-exact with Go `AdvanceGarden`. */
export function advanceGarden(s: SkygardenState, fromSec: number, toSecInput: number): void {
  const endTs = Math.max(fromSec, Math.floor(toSecInput));
  if (s.timeScale <= 0) s.timeScale = 1;

  const pet = activePetBonuses(s);
  const tierBuffs = Array.from({ length: SKYGARDEN_NUM_TIERS }, (_, t) => computeFloorBuffs(s, t));

  let cur = Math.floor(fromSec);
  while (cur < endTs) {
    const epoch = floorDivInt(cur, SKYGARDEN_WEATHER_CYCLE_SEC);
    const nextBoundary = (epoch + 1) * SKYGARDEN_WEATHER_CYCLE_SEC;
    let stepEnd = endTs;
    let crossedBoundary = false;
    if (nextBoundary <= stepEnd) {
      stepEnd = nextBoundary;
      crossedBoundary = true;
    }
    if (s.activeBuffs?.weatherOverrideId) {
      const ovEnd = s.activeBuffs.weatherOverrideUntilSec ?? 0;
      if (ovEnd > cur && ovEnd < stepEnd) {
        stepEnd = ovEnd;
        crossedBoundary = false;
      }
    }

    const dtEff = (stepEnd - cur) * s.timeScale;
    const weather = effectiveWeatherAt(s, cur);
    const pestWarded = stepEnd <= (s.activeBuffs?.pestWardUntilSec ?? 0);
    const isStormOrRain = weather.id === 'rainy' || weather.id === 'aurora_storm';
    const unlockedSlots = Math.min(s.plots.length, s.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER);

    for (let i = 0; i < unlockedSlots; i += 1) {
      const pl = s.plots[i];
      if (!pl.plantId) continue;
      const plant = PLANT_BY_ID[pl.plantId];
      if (!plant || plant.growthSec <= 0) continue;

      const tierIdx = Math.min(SKYGARDEN_NUM_TIERS - 1, Math.floor(i / SKYGARDEN_PLOTS_PER_TIER));
      const fBuff = tierBuffs[tierIdx];

      if (
        pl.progress < SKYGARDEN_PROGRESS_MAX &&
        (weather.autoWater ||
          (isStormOrRain && (fBuff.autoWaterOnStorm || pl.potId === 'thunder_gold')))
      ) {
        pl.watered = true;
      }

      if (pl.progress < SKYGARDEN_PROGRESS_MAX) {
        const mods = plotModifiers(pl);
        const waterBonus = pl.watered ? SKYGARDEN_WATERED_SPEED_BPS + fBuff.waterBonusBps : 0;
        const pestPenalty =
          pl.pest === 'bug'
            ? SKYGARDEN_BUG_PENALTY_BPS
            : pl.pest === 'crow'
              ? SKYGARDEN_CROW_PENALTY_BPS
              : 0;
        const effSpeed = Math.max(
          SKYGARDEN_MIN_EFF_SPEED_BPS,
          weather.speedBps + mods.speedBps + pet.speedBps + fBuff.speedBps + waterBonus - pestPenalty,
        );
        const num = pl.progressRem + dtEff * effSpeed;
        const delta = Math.floor(num / plant.growthSec);
        pl.progressRem = num % plant.growthSec;
        if (delta > 0) {
          const nextProg = pl.progress + delta;
          if (nextProg >= SKYGARDEN_PROGRESS_MAX) {
            pl.progress = SKYGARDEN_PROGRESS_MAX;
            pl.progressRem = 0;
            rollPlotMutation(
              s.gardenSeed,
              pl,
              plant,
              weather,
              mods.mutBps + pet.mutBps + fBuff.mutBps,
              epoch,
              s.activePetId,
            );
          } else {
            pl.progress = nextProg;
          }
        }
      }

      if (
        crossedBoundary &&
        !pestWarded &&
        pl.pest === 'none' &&
        pl.progress >= 2000 &&
        pl.progress < 9500
      ) {
        const mods = plotModifiers(pl);
        const basePest = Math.floor((1400 * weather.pestBps) / 10000);
        const totalPestDef = mods.pestDefBps + pet.pestDefBps + fBuff.pestDefBps;
        const chance = Math.max(0, Math.min(5000, basePest - Math.floor(totalPestDef / 2)));
        if (chance > 0) {
          const salt =
            (Math.imul(pl.plotIndex + 1, 3571) ^
              Math.imul(pl.plantSeq, 131071) ^
              Math.imul((epoch + 1) | 0, 2654435761)) >>>
            0;
          const h = skyHash32(((s.gardenSeed >>> 0) ^ 0x91e1) >>> 0, salt);
          if (h % 10000 < chance) {
            pl.pest = (h >>> 16) % 100 < 65 ? 'bug' : 'crow';
          }
        }
      }
    }

    if (crossedBoundary && pet.autoWaterPlots > 0) {
      let rem = pet.autoWaterPlots;
      for (let i = 0; i < unlockedSlots && rem > 0; i += 1) {
        const pl = s.plots[i];
        if (pl.plantId && !pl.watered && pl.progress < SKYGARDEN_PROGRESS_MAX) {
          pl.watered = true;
          rem -= 1;
        }
      }
    }

    for (const mSpec of SKYGARDEN_MACHINES) {
      const ms = s.machines[mSpec.id];
      if (!ms || !ms.owned || !ms.activeRecipeId) continue;
      ms.remainingSec -= dtEff;
      if (ms.remainingSec <= 0) {
        ms.remainingSec = 0;
        ms.readyOutputId = ms.activeRecipeId;
        ms.activeRecipeId = '';
      }
    }
    if (s.hybridBench.activeHybridId) {
      s.hybridBench.remainingSec -= dtEff;
      if (s.hybridBench.remainingSec <= 0) {
        s.hybridBench.remainingSec = 0;
        s.hybridBench.readyHybridId = s.hybridBench.activeHybridId;
        s.hybridBench.activeHybridId = '';
      }
    }
    cur = stepEnd;
  }

  if (s.activeBuffs) {
    if (
      s.activeBuffs.weatherOverrideId &&
      endTs >= (s.activeBuffs.weatherOverrideUntilSec ?? 0)
    ) {
      s.activeBuffs.weatherOverrideId = undefined;
      s.activeBuffs.weatherOverrideUntilSec = undefined;
    }
    if (
      (s.activeBuffs.pestWardUntilSec ?? 0) > 0 &&
      endTs >= (s.activeBuffs.pestWardUntilSec ?? 0)
    ) {
      s.activeBuffs.pestWardUntilSec = undefined;
    }
  }

  s.lastTickSec = endTs;
  s.weather = effectiveWeatherAt(s, endTs);
  s.marketEpoch = floorDivInt(endTs, SKYGARDEN_MARKET_EPOCH_SEC);
  const dayKey = floorDivInt(endTs, 86400);
  if (dayKey > s.dailyDayKey) {
    s.dailyDayKey = dayKey;
    s.dailyQuests = defaultDailyQuestsV2();
    s.dailyChestsClaimed = {};
  }
  enforceGardenInvariants(s);
  s.prosperityScore = computeProsperityScore(s);
}

export function addXp(s: SkygardenState, delta: number): void {
  if (delta <= 0) return;
  s.xp += delta;
  let need = xpForNextLevel(s.level);
  while (s.xp >= need) {
    s.xp -= need;
    s.level += 1;
    s.gold += 80 + s.level * 35;
    s.starDust += 4 + Math.floor(s.level / 2);
    s.gems += 2;
    need = xpForNextLevel(s.level);
  }
  s.nextLevelXp = need;
}

export function addMasteryPoints(s: SkygardenState, delta: number): void {
  if (delta <= 0) return;
  if (!s.gardenPass) {
    s.gardenPass = { points: 0, claimedTiers: {} };
  }
  s.gardenPass.points += Math.floor(delta);
}

export function bumpQuest(s: SkygardenState, id: string, delta: number): void {
  if (delta <= 0) return;
  for (const q of s.dailyQuests) {
    if (q.id === id && !q.claimed) {
      q.progress = Math.min(q.target, q.progress + delta);
      return;
    }
  }
}

export function recordActionId(s: SkygardenState, actId: string): void {
  if (!actId) return;
  s.appliedActionIds.push(actId);
  if (s.appliedActionIds.length > SKYGARDEN_MAX_ACTION_LOG) {
    s.appliedActionIds = s.appliedActionIds.slice(-SKYGARDEN_MAX_ACTION_LOG);
  }
}

export function getUnlockedPlot(s: SkygardenState, plotIndex?: number): SkygardenPlotState | null {
  if (plotIndex === undefined || !Number.isInteger(plotIndex)) return null;
  if (
    plotIndex < 0 ||
    plotIndex >= SKYGARDEN_TOTAL_PLOTS ||
    plotIndex >= s.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER
  ) {
    return null;
  }
  return s.plots[plotIndex] ?? null;
}

export function loadLocalGardenWithSummary(
  ownerId: string,
  ownerName: string,
  nowSec: number,
): { garden: SkygardenState; offlineSummary: OfflineCatchupSummary | null } {
  try {
    const raw = window.localStorage.getItem(`${SKYGARDEN_LOCAL_SAVE_PREFIX}${ownerId}`);
    if (raw) {
      const hydrated = hydrateGardenState(JSON.parse(raw));
      if (hydrated) {
        const before = cloneGardenState(hydrated);
        const elapsedSec = Math.max(0, nowSec - hydrated.lastTickSec);
        advanceGarden(hydrated, hydrated.lastTickSec, nowSec);
        const offlineSummary = computeOfflineSummary(before, hydrated, elapsedSec);
        return { garden: hydrated, offlineSummary };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    garden: createNewGarden(ownerId, ownerName, 'zen_garden', seedFromString(ownerId), nowSec),
    offlineSummary: null,
  };
}

export function loadLocalGarden(ownerId: string, ownerName: string, nowSec: number): SkygardenState {
  return loadLocalGardenWithSummary(ownerId, ownerName, nowSec).garden;
}

export function saveLocalGarden(ownerId: string, state: SkygardenState): void {
  try {
    window.localStorage.setItem(`${SKYGARDEN_LOCAL_SAVE_PREFIX}${ownerId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
