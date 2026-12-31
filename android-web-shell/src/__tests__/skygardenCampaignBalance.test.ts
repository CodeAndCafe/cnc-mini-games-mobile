import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_STAGES,
  PLANT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_PLANTS,
  SKYGARDEN_PRODUCTS,
} from '../components/skygarden/skygardenCatalog';
import {
  applyCampaignStageAction,
  createCampaignStageRun,
  tickCampaignStageRun,
} from '../components/skygarden/skygardenCampaign';
import { createNewGarden } from '../components/skygarden/skygardenEngine';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type CampaignRunState,
  type SkygardenActionPayload,
} from '../components/skygarden/skygardenTypes';

const T0 = 1_762_000_000;

/** What a sensible player would try next, best first. The first action the rules accept is played. */
function* ideas(run: CampaignRunState): Generator<SkygardenActionPayload> {
  const g = run.garden;
  const goal = run.stage.star3Goal;
  const plots = g.plots.slice(0, g.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER);
  for (const p of plots) if (p.pest !== 'none') yield { type: 'clear_pest', plotIndex: p.plotIndex };
  if (goal.peakPotLevel) {
    if ((g.boostersBag?.lucky_clover_talisman ?? 0) > 0 && !g.activeBuffs?.luckyEnhanceCharges) {
      yield { type: 'use_booster', boosterId: 'lucky_clover_talisman' };
    }
    const top = plots.reduce((a, b) => (b.potLevel > a.potLevel ? b : a));
    if (top.potLevel < goal.peakPotLevel) yield { type: 'enhance_pot', plotIndex: top.plotIndex };
  }
  for (const c of g.airship.crates) if (!c.fulfilled) yield { type: 'fulfill_airship', crateIndex: c.crateIndex };
  if (g.hybridBench.readyHybridId) yield { type: 'collect_hybrid' };
  for (const [machineId, m] of Object.entries(g.machines)) if (m.readyOutputId) yield { type: 'collect_craft', machineId };

  const need: Record<string, number> = {};
  const want = (id: string, n: number) => {
    need[id] = (need[id] ?? 0) + n;
  };
  for (const c of g.airship.crates) {
    if (c.fulfilled) continue;
    if (c.itemKind === 'crop') want(c.itemId, c.quantity);
    else {
      for (const [id, n] of Object.entries(PRODUCT_BY_ID[c.itemId].ingredients)) want(id, n * c.quantity);
      if ((g.products[c.itemId] ?? 0) < c.quantity) yield { type: 'start_craft', recipeId: c.itemId };
    }
  }
  if (goal.hybridsBred) {
    for (const h of SKYGARDEN_PLANTS.filter((p) => p.isHybrid && !g.discoveredPlants[p.id])) {
      yield { type: 'start_hybrid', parentA: h.parentA, parentB: h.parentB };
      if ([h.parentA, h.parentB].every((id) => PLANT_BY_ID[id!].tier < g.unlockedTiers)) {
        want(h.parentA!, 1);
        want(h.parentB!, 1);
      }
    }
  }
  for (const p of [...SKYGARDEN_PRODUCTS].sort((a, b) => a.craftSec - b.craftSec)) {
    yield { type: 'start_craft', recipeId: p.id };
    if (goal.productsCrafted) for (const [id, n] of Object.entries(p.ingredients)) want(id, n);
  }

  const ripe = plots.filter((p) => p.plantId && p.progress >= SKYGARDEN_PROGRESS_MAX).map((p) => p.plotIndex);
  if (ripe.length) yield { type: 'batch_harvest', plotIndices: ripe };
  if ((goal.prismHarvests || goal.rareHarvests) && (g.boostersBag?.mutation_serum ?? 0) > 0) {
    for (const p of plots) if (p.plantId && !p.boostMut) yield { type: 'use_booster', boosterId: 'mutation_serum', plotIndex: p.plotIndex };
  }
  const dry = plots.filter((p) => p.plantId && !p.watered && p.progress < SKYGARDEN_PROGRESS_MAX).map((p) => p.plotIndex);
  if (dry.length) yield { type: 'batch_water', plotIndices: dry };

  const empty = plots.filter((p) => p.potId && !p.plantId).map((p) => p.plotIndex);
  if (empty.length) {
    const left = (run.endsAtSec - run.lastTickSec) * run.stage.timeScale;
    const open = SKYGARDEN_PLANTS.filter((p) => p.tier < g.unlockedTiers && !p.isHybrid && p.growthSec < left);
    const missing = open.find((p) => {
      const growing = plots.filter((x) => x.plantId === p.id).length;
      return (need[p.id] ?? 0) > (g.crops[p.id] ?? 0) + growing;
    });
    const quick = goal.harvests || goal.pestsCleared || goal.rareHarvests;
    const best = [...open].sort((a, b) =>
      quick ? a.growthSec - b.growthSec : b.baseSell / (b.growthSec + 60) - a.baseSell / (a.growthSec + 60),
    )[0];
    if (missing) yield { type: 'batch_plant', plotIndices: empty.slice(0, 2), plantId: missing.id };
    if (best) yield { type: 'batch_plant', plotIndices: empty, plantId: best.id };
  }
  const bare = plots.find((p) => !p.potId);
  if (bare && g.gold > 500) yield { type: 'place_pot', plotIndex: bare.plotIndex, potId: 'terracotta' };
  if (goal.goldEarned || goal.prosperityScore || g.gold < 300) {
    for (const [id, n] of Object.entries(g.crops)) {
      const spare = n - (need[id] ?? 0);
      if (spare > 0) yield { type: 'sell_market', itemKind: 'crop', itemId: id, quantity: spare };
    }
    if (!goal.airshipsLaunched) {
      for (const [id, n] of Object.entries(g.products)) if (n > 0) yield { type: 'sell_market', itemKind: 'product', itemId: id, quantity: n };
    }
  }
  if (goal.prosperityScore) {
    const low = plots.filter((p) => p.potId).sort((a, b) => a.potLevel - b.potLevel)[0];
    if (low && low.potLevel < 5) yield { type: 'enhance_pot', plotIndex: low.plotIndex };
  }
}

function play(stageId: string, player: number, secPerMove: number): CampaignRunState {
  const home = createNewGarden(`player-${player}`, 'P', 'zen_garden', player, T0);
  const run = createCampaignStageRun(stageId, home, T0)!;
  for (let t = 1; run.phase === 'playing'; t += 1) {
    tickCampaignStageRun(run, T0 + t);
    if (t % secPerMove !== 0 || run.phase !== 'playing') continue;
    for (const a of ideas(run)) if (applyCampaignStageAction(run, a, T0 + t).ok) break;
  }
  return run;
}

describe('campaign balance', () => {
  const PLAYERS = [1, 2, 3, 4, 5];

  it('every stage can be cleared at a relaxed pace and gives three stars to a quick player', () => {
    for (const st of CAMPAIGN_STAGES) {
      const relaxed = PLAYERS.map((p) => play(st.id, p, 3).earnedStars);
      const quick = PLAYERS.map((p) => play(st.id, p, 1).earnedStars);
      if (process.env.SHOW_BALANCE) console.log(st.id, 'relaxed', relaxed.join(''), 'quick', quick.join(''));
      expect(relaxed.filter((s) => s >= 1).length, `${st.id} relaxed ${relaxed}`).toBeGreaterThanOrEqual(4);
      expect(Math.max(...quick), `${st.id} quick ${quick}`).toBe(3);
    }
  }, 60_000);

  it('airships only ask for goods that can be grown from shop seeds', () => {
    for (const st of CAMPAIGN_STAGES) {
      for (const p of PLAYERS) {
        const g = play(st.id, p, 2).garden;
        for (const c of g.airship.crates) {
          const parts = c.itemKind === 'crop' ? [c.itemId] : Object.keys(PRODUCT_BY_ID[c.itemId].ingredients);
          for (const id of parts) {
            expect(PLANT_BY_ID[id].isHybrid, `${st.id} asks for ${c.itemId}`).toBe(false);
            expect(PLANT_BY_ID[id].tier).toBeLessThan(g.unlockedTiers);
          }
        }
      }
    }
  }, 60_000);
});
