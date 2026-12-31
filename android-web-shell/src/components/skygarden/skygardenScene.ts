import {
  CAMPAIGN_PROP_SPRITES,
  DECOR_BY_ID,
  GEM_BY_ID,
  PET_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_ASSETS,
  SKYGARDEN_GUIDE_STEPS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_SHEET_META,
  SKYGARDEN_TIERS,
  SKYGARDEN_TOOL_SPRITES,
  SPECIAL_ICON_SPRITES,
  getTierSkyTheme,
  growthStage,
  mutationLabelVi,
} from './skygardenCatalog';
import { totalCampaignStars } from './skygardenEngine';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenActionPayload,
  type SkygardenSpriteCoord,
  type SkygardenState,
} from './skygardenTypes';
import type { SceneCell, SceneModel, SceneTheme } from './skyLayout';
import type { StageAssets } from './skyStage';

export function cell(coord: SkygardenSpriteCoord): SceneCell;
export function cell(coord: SkygardenSpriteCoord | undefined): SceneCell | null;
export function cell(coord: SkygardenSpriteCoord | undefined): SceneCell | null {
  if (!coord) return null;
  const { cols, rows } = SKYGARDEN_SHEET_META[coord.sheet];
  return { sheet: coord.sheet, col: coord.col, row: coord.row, cols, rows };
}

export const SKY_STAGE_ASSETS: StageAssets = {
  sheets: Object.fromEntries(Object.entries(SKYGARDEN_SHEET_META).map(([k, m]) => [k, m.url])),
  backdrops: {
    daylight: SKYGARDEN_ASSETS.backdrop,
    sunset: SKYGARDEN_ASSETS.backdropSunset,
    sakura: SKYGARDEN_ASSETS.backdropSakura,
    storm: SKYGARDEN_ASSETS.backdropStorm,
    aurora: SKYGARDEN_ASSETS.backdropAurora,
    starlight: SKYGARDEN_ASSETS.backdropCosmos,
  },
  props: SKYGARDEN_ASSETS.sceneProps,
  shelf: SKYGARDEN_ASSETS.shelf,
  wateringCan: cell(SKYGARDEN_TOOL_SPRITES.tool_water),
};

export function resolveSkyTheme(garden: SkygardenState, tier: number): SceneTheme {
  if (garden.weather.id === 'aurora_storm') return 'aurora';
  if (garden.weather.id === 'sakura_breeze') return 'sakura';
  if (garden.weather.id === 'meteor_shower') return 'starlight';
  return getTierSkyTheme(tier);
}

/** Crates the player can hand over right now. */
export function countReadyCrates(garden: SkygardenState): number {
  return garden.airship.crates.filter((c) => {
    if (c.fulfilled) return false;
    const have =
      c.itemKind === 'product' ? (garden.products[c.itemId] ?? 0) : (garden.crops[c.itemId] ?? 0);
    return have >= c.quantity;
  }).length;
}

export function buildSceneModel(
  garden: SkygardenState,
  tier: number,
  visitorName: string | null,
): SceneModel {
  const base = tier * SKYGARDEN_PLOTS_PER_TIER;
  const petCell = cell(PET_BY_ID[garden.activePetId]?.sprite);
  const crates = garden.airship.crates;
  const readyCrates = countReadyCrates(garden);
  return {
    tier,
    theme: resolveSkyTheme(garden, tier),
    weatherId: garden.weather.id,
    plots: garden.plots.slice(base, base + SKYGARDEN_PLOTS_PER_TIER).map((p) => {
      const plant = p.plantId ? PLANT_BY_ID[p.plantId] : undefined;
      return {
        pot: cell(POT_BY_ID[p.potId]?.sprite),
        potLevel: p.potLevel,
        gemColor: GEM_BY_ID[p.gemId]?.accentHex ?? null,
        plant: cell(plant?.sprite),
        stage: growthStage(p.progress),
        growth: Math.min(1, p.progress / SKYGARDEN_PROGRESS_MAX),
        ripe: Boolean(plant) && p.progress >= SKYGARDEN_PROGRESS_MAX,
        watered: p.watered,
        boosted: p.boostMut ? 'mut' : p.boostFert ? 'fert' : 'none',
        mutation: p.mutation,
        mutationLabel: p.mutation === 'none' ? '' : mutationLabelVi(p.mutation).replace(/\s*\(.*$/, ''),
        pest: p.pest,
      };
    }),
    decors: (garden.floorDecors?.[tier] ?? [null, null, null]).map(
      (id) => cell(id ? DECOR_BY_ID[id]?.sprite : undefined),
    ),
    pet: petCell ? { sprite: petCell, flies: garden.activePetId === 'cloud_dragon' || garden.activePetId === 'sky_owl' } : null,
    airship: visitorName
      ? {
          sprite: cell(SKYGARDEN_PROP_SPRITES.airship),
          label: readyCrates > 0 ? 'Giao hàng!' : `${crates.filter((c) => c.fulfilled).length}/${crates.length} kiện`,
          ready: readyCrates > 0,
        }
      : null,
    visitor: visitorName ? { sprite: cell(SPECIAL_ICON_SPRITES.icon_visitor_balloon), label: visitorName } : null,
  };
}

export interface TierJobs {
  ripe: number[];
  dry: number[];
  pests: number[];
  empty: number[];
}

/** Everything that can be done on one tier with a single press. */
export function tierJobs(garden: SkygardenState, tier: number): TierJobs {
  const jobs: TierJobs = { ripe: [], dry: [], pests: [], empty: [] };
  const base = tier * SKYGARDEN_PLOTS_PER_TIER;
  for (let i = base; i < base + SKYGARDEN_PLOTS_PER_TIER; i += 1) {
    const p = garden.plots[i];
    if (!p?.potId) continue;
    if (!p.plantId) jobs.empty.push(i);
    else if (p.pest !== 'none') jobs.pests.push(i);
    else if (p.progress >= SKYGARDEN_PROGRESS_MAX) jobs.ripe.push(i);
    else if (!p.watered) jobs.dry.push(i);
  }
  return jobs;
}

export interface SkygardenHint {
  id: string;
  sprite: SkygardenSpriteCoord;
  text: string;
  ctaLabel: string;
  /** Done at once when the button is pressed. */
  action?: SkygardenActionPayload;
  targetTier?: number;
  targetTab?: 'journey';
}

/** Picks the single most useful thing to do next, other tiers included. */
export function computeSkygardenHint(
  garden: SkygardenState,
  activeTier: number,
): SkygardenHint {
  const others = Array.from({ length: garden.unlockedTiers }, (_, t) => t).filter((t) => t !== activeTier);
  const plotsOn = (tier: number) => garden.plots.slice(tier * SKYGARDEN_PLOTS_PER_TIER, (tier + 1) * SKYGARDEN_PLOTS_PER_TIER);

  const busyTier = others.find((t) =>
    plotsOn(t).some((p) => p.plantId && (p.pest !== 'none' || p.progress >= SKYGARDEN_PROGRESS_MAX)),
  );
  if (busyTier !== undefined) {
    const pest = plotsOn(busyTier).some((p) => p.pest !== 'none');
    return {
      id: `tier-${busyTier}`,
      sprite: pest ? SKYGARDEN_TOOL_SPRITES.tool_pest_net : SKYGARDEN_TOOL_SPRITES.tool_harvest,
      text: pest ? `Tầng ${busyTier + 1} đang bị sâu phá` : `Tầng ${busyTier + 1} có cây chín`,
      ctaLabel: 'Tới đó',
      targetTier: busyTier,
    };
  }

  const crate = garden.airship.crates.find((c) => {
    if (c.fulfilled) return false;
    const have = c.itemKind === 'product' ? garden.products[c.itemId] : garden.crops[c.itemId];
    return (have ?? 0) >= c.quantity;
  });
  if (crate) {
    return {
      id: 'airship',
      sprite: SKYGARDEN_PROP_SPRITES.airship,
      text: 'Đủ hàng cho một kiện trên khí cầu',
      ctaLabel: 'Giao ngay',
      action: { type: 'fulfill_airship', crateIndex: crate.crateIndex },
    };
  }

  const quest = garden.dailyQuests.find((q) => !q.claimed && q.progress >= q.target);
  if (quest) {
    return {
      id: `quest-${quest.id}`,
      sprite: SKYGARDEN_GUIDE_STEPS[1].sprite,
      text: 'Nhiệm vụ hôm nay đã xong',
      ctaLabel: 'Nhận quà',
      action: { type: 'claim_quest', questId: quest.id },
    };
  }

  if (garden.hybridBench.readyHybridId) {
    return {
      id: 'hybrid',
      sprite: SKYGARDEN_PROP_SPRITES.hybrid_bench,
      text: 'Giống lai mới đã nảy mầm',
      ctaLabel: 'Nhận giống',
      action: { type: 'collect_hybrid' },
    };
  }

  const machine = Object.entries(garden.machines).find(([, m]) => m.owned && m.readyOutputId);
  if (machine) {
    return {
      id: `machine-${machine[0]}`,
      sprite: SKYGARDEN_PROP_SPRITES.hybrid_bench,
      text: 'Xưởng đã làm xong một món',
      ctaLabel: 'Lấy hàng',
      action: { type: 'collect_craft', machineId: machine[0] },
    };
  }

  const next = garden.unlockedTiers < SKYGARDEN_TIERS.length ? SKYGARDEN_TIERS[garden.unlockedTiers] : null;
  if (next) {
    const stars = totalCampaignStars(garden);
    const free = garden.level >= next.unlockLevel || (next.unlockStars > 0 && stars >= next.unlockStars);
    if (free) {
      return {
        id: `unlock-${next.index}`,
        sprite: CAMPAIGN_PROP_SPRITES.beanstalk_node,
        text: `Mở miễn phí tầng ${next.index + 1}: ${next.nameVi}`,
        ctaLabel: 'Mở tầng',
        action: { type: 'unlock_tier', tierIndex: next.index },
        targetTier: next.index,
      };
    }
  }

  const bare = plotsOn(activeTier).find((p) => !p.potId);
  if (bare && (garden.gold >= POT_BY_ID.terracotta.cost || (garden.sparePots.terracotta ?? 0) > 0)) {
    return {
      id: `pot-${bare.plotIndex}`,
      sprite: POT_BY_ID.terracotta.sprite,
      text: 'Đặt thêm chậu để trồng nhiều hơn',
      ctaLabel: 'Đặt chậu',
      action: { type: 'place_pot', plotIndex: bare.plotIndex, potId: 'terracotta' },
    };
  }

  return {
    id: 'journey',
    sprite: CAMPAIGN_PROP_SPRITES.campaign_flag,
    text: next
      ? `Lên cấp ${next.unlockLevel} để mở ${next.nameVi} (đang cấp ${garden.level})`
      : 'Thử một ải Hành Trình trong lúc chờ cây lớn',
    ctaLabel: 'Hành trình',
    targetTab: 'journey',
  };
}
