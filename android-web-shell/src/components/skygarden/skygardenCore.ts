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
  SKYGARDEN_BUG_PENALTY_BPS,
  SKYGARDEN_CROW_PENALTY_BPS,
  SKYGARDEN_FESTIVAL_SCALE,
  SKYGARDEN_MARKET_EPOCH_SEC,
  SKYGARDEN_MARKET_MAX_BPS,
  SKYGARDEN_MARKET_MIN_BPS,
  SKYGARDEN_MAX_POT_LEVEL,
  SKYGARDEN_MIN_EFF_SPEED_BPS,
  SKYGARDEN_NUM_TIERS,
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  SKYGARDEN_STARTING_DUST,
  SKYGARDEN_STARTING_GEMS,
  SKYGARDEN_STARTING_GOLD,
  SKYGARDEN_TOTAL_PLOTS,
  SKYGARDEN_WATERED_SPEED_BPS,
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type SkygardenAirshipCrate,
  type SkygardenAirshipOrder,
  type SkygardenDailyQuestState,
  type SkygardenMachineState,
  type SkygardenMode,
  type SkygardenPetState,
  type SkygardenPlotState,
  type SkygardenState,
  type SkygardenWeatherSpec,
} from './skygardenTypes';

export const SKYGARDEN_LOCAL_SAVE_PREFIX = 'cnc_skygarden_state_v1_';

/** Bit-exact 32-bit hash matching Go skygarden.SkyHash32 with zero float drift. */
export function skyHash32(seed: number, salt: number): number {
  let x = ((seed >>> 0) ^ (salt >>> 0)) >>> 0;
  x = Math.imul((x ^ (x >>> 16)) >>> 0, 0x7feb352d) >>> 0;
  x = Math.imul((x ^ (x >>> 15)) >>> 0, 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export function floorDivInt(a: number, b: number): number {
  return Math.floor(a / b);
}

export function seedFromString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h ^ (s.charCodeAt(i) & 0xff)) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 0x5c7a91d3 : h;
}

export function weatherAt(gardenSeed: number, tsSec: number): SkygardenWeatherSpec {
  const epoch = floorDivInt(tsSec, SKYGARDEN_WEATHER_CYCLE_SEC);
  const salt = Math.imul(epoch >>> 0, 0x9e3779b1) >>> 0;
  const roll = skyHash32(gardenSeed >>> 0, salt) % 100;
  if (roll < 45) return { ...SKYGARDEN_WEATHER_CATALOG.sunny };
  if (roll < 75) return { ...SKYGARDEN_WEATHER_CATALOG.rainy };
  if (roll < 92) return { ...SKYGARDEN_WEATHER_CATALOG.crystal_mist };
  return { ...SKYGARDEN_WEATHER_CATALOG.meteor_shower };
}

export function marketPriceMultBps(gardenSeed: number, marketEpoch: number, itemId: string): number {
  const itemIdx = MARKET_INDEX_BY_ID[itemId];
  if (itemIdx === undefined) return 10000;
  const salt = (Math.imul(marketEpoch >>> 0, 131) + (itemIdx >>> 0)) >>> 0;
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

export function defaultDailyQuests(): SkygardenDailyQuestState[] {
  return [
    { id: 'harvest_crops', labelVi: 'Thu hoạch 6 cây trên mây', progress: 0, target: 6, rewardGold: 220, rewardStarDust: 6, rewardGems: 2, claimed: false },
    { id: 'water_plots', labelVi: 'Tưới nước 6 lượt', progress: 0, target: 6, rewardGold: 160, rewardStarDust: 5, rewardGems: 1, claimed: false },
    { id: 'craft_products', labelVi: 'Chế biến 2 đặc sản mây', progress: 0, target: 2, rewardGold: 320, rewardStarDust: 8, rewardGems: 3, claimed: false },
    { id: 'airship_crates', labelVi: 'Giao 3 kiện Khinh Khí Cầu', progress: 0, target: 3, rewardGold: 450, rewardStarDust: 12, rewardGems: 4, claimed: false },
  ];
}

export function activePetBonuses(s: SkygardenState) {
  if (!s.activePetId) {
    return { speedBps: 0, mutBps: 0, pestDefBps: 0, stealDefBps: 0, pestRewardBps: 0, airshipBonusBps: 0 };
  }
  const ps = s.pets[s.activePetId];
  const spec = PET_BY_ID[s.activePetId];
  if (!spec || !ps || !ps.unlocked || ps.stage < 1) {
    return { speedBps: 0, mutBps: 0, pestDefBps: 0, stealDefBps: 0, pestRewardBps: 0, airshipBonusBps: 0 };
  }
  const idx = Math.min(2, ps.stage - 1);
  return {
    speedBps: spec.speedBps[idx],
    mutBps: spec.mutBps[idx],
    pestDefBps: spec.pestDefBps[idx],
    stealDefBps: spec.stealDefBps[idx],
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
  const pot = POT_BY_ID[plot.potId];
  if (pot) {
    speedBps += pot.speedBps;
    mutBps += pot.mutBps;
    pestDefBps += pot.pestDefBps;
    stealDefBps += pot.stealDefBps;
  }
  const lvl = Math.max(0, Math.min(SKYGARDEN_MAX_POT_LEVEL, plot.potLevel));
  speedBps += lvl * 500;
  mutBps += lvl * 60;
  goldBonusBps += lvl * 400;
  stealDefBps += lvl * 500;
  const gem = GEM_BY_ID[plot.gemId];
  if (gem) {
    speedBps += gem.speedBps;
    mutBps += gem.mutBps;
    pestDefBps += gem.pestDefBps;
    stealDefBps += gem.stealDefBps;
  }
  return { speedBps, mutBps, pestDefBps, stealDefBps, goldBonusBps };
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
    if (machines[pr.machineId]?.owned) {
      pool.push({ id: pr.id, kind: 'product', baseSell: pr.baseSell });
    }
  }
  if (pool.length === 0) {
    pool.push({ id: 'sunflower', kind: 'crop', baseSell: 36 });
  }
  const crates: SkygardenAirshipCrate[] = [];
  let grandGold = 0;
  for (let i = 0; i < 3; i += 1) {
    const salt = (Math.imul(orderSeq >>> 0, 977) + Math.imul((i + 1) >>> 0, 31)) >>> 0;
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

function sanitizeCountMap(m: Record<string, number>): void {
  for (const key of Object.keys(m)) {
    if (!Number.isFinite(m[key]) || m[key] <= 0) {
      delete m[key];
    } else {
      m[key] = Math.floor(m[key]);
    }
  }
}

export function enforceGardenInvariants(s: SkygardenState): void {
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
  for (const pl of s.plots) {
    pl.potLevel = Math.max(0, Math.min(SKYGARDEN_MAX_POT_LEVEL, Math.floor(pl.potLevel)));
    pl.progress = Math.max(0, Math.min(SKYGARDEN_PROGRESS_MAX, Math.floor(pl.progress)));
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
  const plots: SkygardenPlotState[] = Array.from({ length: SKYGARDEN_TOTAL_PLOTS }, (_, i) => ({
    plotIndex: i,
    potId: i < 4 ? 'terracotta' : '',
    potLevel: 0,
    potPityBps: 0,
    gemId: '',
    plantId: i < 2 ? 'sunflower' : '',
    plantSeq: i < 2 ? i + 1 : 0,
    progress: 0,
    progressRem: 0,
    watered: false,
    mutation: 'none',
    pest: 'none',
    stealLocked: false,
    stolenCount: 0,
  }));
  const machines: Record<string, SkygardenMachineState> = {};
  for (const m of SKYGARDEN_MACHINES) {
    machines[m.id] = { machineId: m.id, owned: false, activeRecipeId: '', remainingSec: 0, readyOutputId: '' };
  }
  const pets: Record<string, SkygardenPetState> = {};
  for (const p of SKYGARDEN_PETS) {
    pets[p.id] = { petId: p.id, unlocked: p.id === 'cloud_puppy', stage: p.id === 'cloud_puppy' ? 1 : 0 };
  }
  const state: SkygardenState = {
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
    dailyQuests: defaultDailyQuests(),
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
  };
  state.prosperityScore = computeProsperityScore(state);
  return state;
}

export function cloneGardenState(s: SkygardenState): SkygardenState {
  return JSON.parse(JSON.stringify(s)) as SkygardenState;
}

function rollPlotMutation(
  seed: number,
  pl: SkygardenPlotState,
  baseMutBps: number,
  weather: SkygardenWeatherSpec,
  bonusMutBps: number,
  epoch: number,
): void {
  if (pl.mutation !== 'none') return;
  const totalMut = Math.max(0, Math.min(8500, baseMutBps + weather.mutBonusBps + bonusMutBps));
  const salt =
    (Math.imul((pl.plotIndex + 1) >>> 0, 1009) ^
      Math.imul(pl.plantSeq >>> 0, 65537) ^
      (epoch >>> 0)) >>>
    0;
  const h = skyHash32(seed >>> 0, salt);
  if (h % 10000 >= totalMut) {
    pl.mutation = 'none';
    return;
  }
  let band = (h >>> 14) % 100;
  if (weather.id === 'crystal_mist' && band < 85) {
    band = Math.min(84, band + 15);
  } else if (weather.id === 'meteor_shower') {
    band = Math.min(99, band + 20);
  }
  pl.mutation = band >= 85 ? 'nebula' : band >= 55 ? 'crystal' : 'golden';
}

export function advanceGarden(s: SkygardenState, fromSec: number, toSec: number): void {
  const endTs = Math.max(fromSec, toSec);
  if (s.timeScale <= 0) s.timeScale = 1;
  const pet = activePetBonuses(s);
  let cur = fromSec;
  while (cur < endTs) {
    const epoch = floorDivInt(cur, SKYGARDEN_WEATHER_CYCLE_SEC);
    const nextBoundary = (epoch + 1) * SKYGARDEN_WEATHER_CYCLE_SEC;
    const crossedBoundary = nextBoundary <= endTs;
    const stepEnd = crossedBoundary ? nextBoundary : endTs;
    const dtEff = (stepEnd - cur) * s.timeScale;
    const weather = weatherAt(s.gardenSeed, cur);
    const unlockedSlots = Math.min(s.plots.length, s.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER);

    for (let i = 0; i < unlockedSlots; i += 1) {
      const pl = s.plots[i];
      if (!pl.plantId) continue;
      const plant = PLANT_BY_ID[pl.plantId];
      if (!plant || plant.growthSec <= 0) continue;
      if (weather.autoWater && pl.progress < SKYGARDEN_PROGRESS_MAX) pl.watered = true;
      if (pl.progress < SKYGARDEN_PROGRESS_MAX) {
        const mods = plotModifiers(pl);
        const waterBonus = pl.watered ? SKYGARDEN_WATERED_SPEED_BPS : 0;
        const pestPenalty =
          pl.pest === 'bug'
            ? SKYGARDEN_BUG_PENALTY_BPS
            : pl.pest === 'crow'
              ? SKYGARDEN_CROW_PENALTY_BPS
              : 0;
        const effSpeed = Math.max(
          SKYGARDEN_MIN_EFF_SPEED_BPS,
          weather.speedBps + mods.speedBps + pet.speedBps + waterBonus - pestPenalty,
        );
        const num = pl.progressRem + dtEff * effSpeed;
        const delta = Math.floor(num / plant.growthSec);
        pl.progressRem = num % plant.growthSec;
        if (delta > 0) {
          const nextProg = pl.progress + delta;
          if (nextProg >= SKYGARDEN_PROGRESS_MAX) {
            pl.progress = SKYGARDEN_PROGRESS_MAX;
            pl.progressRem = 0;
            rollPlotMutation(s.gardenSeed, pl, plant.baseMutBps, weather, mods.mutBps + pet.mutBps, epoch);
          } else {
            pl.progress = nextProg;
          }
        }
      }
      if (crossedBoundary && pl.pest === 'none' && pl.progress >= 2000 && pl.progress < 9500) {
        const mods = plotModifiers(pl);
        const basePest = Math.floor((1400 * weather.pestBps) / 10000);
        const chance = Math.max(0, Math.min(5000, basePest - Math.floor((mods.pestDefBps + pet.pestDefBps) / 2)));
        if (chance > 0) {
          const salt =
            (Math.imul((pl.plotIndex + 1) >>> 0, 3571) ^
              Math.imul(pl.plantSeq >>> 0, 131071) ^
              Math.imul((epoch + 1) >>> 0, 2654435761)) >>>
            0;
          const h = skyHash32(((s.gardenSeed >>> 0) ^ 0x91e1) >>> 0, salt);
          if (h % 10000 < chance) {
            pl.pest = (h >>> 16) % 100 < 65 ? 'bug' : 'crow';
          }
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

  s.lastTickSec = endTs;
  s.weather = weatherAt(s.gardenSeed, endTs);
  s.marketEpoch = floorDivInt(endTs, SKYGARDEN_MARKET_EPOCH_SEC);
  const dayKey = floorDivInt(endTs, 86400);
  if (dayKey > s.dailyDayKey) {
    s.dailyDayKey = dayKey;
    s.dailyQuests = defaultDailyQuests();
  }
  enforceGardenInvariants(s);
  s.prosperityScore = computeProsperityScore(s);
}

export function loadLocalGarden(ownerId: string, ownerName: string, nowSec: number): SkygardenState {
  try {
    const raw = window.localStorage.getItem(`${SKYGARDEN_LOCAL_SAVE_PREFIX}${ownerId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as SkygardenState;
      if (parsed && Array.isArray(parsed.plots) && parsed.plots.length === SKYGARDEN_TOTAL_PLOTS) {
        advanceGarden(parsed, parsed.lastTickSec, nowSec);
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return createNewGarden(ownerId, ownerName, 'zen_garden', seedFromString(ownerId), nowSec);
}

export function saveLocalGarden(ownerId: string, state: SkygardenState): void {
  try {
    window.localStorage.setItem(`${SKYGARDEN_LOCAL_SAVE_PREFIX}${ownerId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
