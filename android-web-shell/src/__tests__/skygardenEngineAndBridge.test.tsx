import fs from 'node:fs';
import path from 'node:path';
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SKYGARDEN_ASSETS,
  SKYGARDEN_BOOSTERS,
  SKYGARDEN_DECORS,
  SKYGARDEN_GEMS,
  SKYGARDEN_GUIDE_STEPS,
  SKYGARDEN_MACHINES,
  SKYGARDEN_MODE_SPRITES,
  SKYGARDEN_NPC_NEIGHBORS,
  SKYGARDEN_PETS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_POTS,
  SKYGARDEN_PRODUCTS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_SHEET_META,
  SKYGARDEN_SPRITES,
  SKYGARDEN_TIERS,
  SKYGARDEN_TOOL_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
  SKYGARDEN_WEATHER_CATALOG,
} from '../components/skygarden/skygardenCatalog';
import { SkygardenDrawers, type SkygardenDrawerTab } from '../components/skygarden/SkygardenDrawers';
import { SkygardenHintBar } from '../components/skygarden/SkygardenActionBar';
import { computeSkygardenHint } from '../components/skygarden/skygardenScene';
import { SkygardenVisualGuide } from '../components/skygarden/SkygardenVisualGuide';
import { normalizeServerSkygardenRoomState } from '../components/skygarden/skygardenApi';
import {
  applyCampaignStageAction,
  commitCampaignStageCompletion,
  createCampaignStageRun,
  tickCampaignStageRun,
} from '../components/skygarden/skygardenCampaign';
import {
  activeVisitorAt,
  advanceGarden,
  applyGardenAction,
  buildNpcGarden,
  cloneGardenState,
  computeOfflineSummary,
  createNewGarden,
  hydrateGardenState,
  interactNeighborLocal,
  marketHotDealsAt,
  marketPriceMultBps,
  skyHash32,
  weatherAt,
} from '../components/skygarden/skygardenEngine';
import {
  SKYGARDEN_ALL_ASSET_FILES,
  SKYGARDEN_CONTRACT_VERSION,
  SKYGARDEN_HYBRID_CRAFT_SEC,
  SKYGARDEN_MARKET_EPOCH_SEC,
  SKYGARDEN_MAX_POT_LEVEL,
  SKYGARDEN_NUM_TIERS,
  SKYGARDEN_TOTAL_PLOTS,
  SKYGARDEN_VISITOR_EPOCH_SEC,
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type SkygardenRoomState,
  type SkygardenSpriteCoord,
} from '../components/skygarden/skygardenTypes';
import { verifySkygardenResult } from '../lib/skygardenResultVerifier';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// Copy of the file the Go engine tests export, so CI can read it without the API repo.
const GOLDEN_VECTORS_PATH = path.resolve(__dirname, 'testdata/skygarden_golden_vectors.json');
const API_GOLDEN_VECTORS_PATH = path.resolve(
  __dirname,
  '../../../../cnc-mini-games-api/internal/minigame/skygarden/testdata/skygarden_golden_vectors.json',
);

interface GoldenPlotSnapshot {
  plotIndex: number;
  potId?: string;
  potLevel: number;
  plantId?: string;
  plantSeq: number;
  progress: number;
  progressRem: number;
  watered: boolean;
  mutation: string;
  pest: string;
}

interface GoldenSeedVector {
  seed: number;
  startSec: number;
  endSec: number;
  hashChecks: Record<string, number>;
  weatherAtStart: string;
  weatherAtEnd: string;
  hotDealsAtEnd: string[];
  visitorAtEnd: string;
  marketSample: Record<string, number>;
  gold: number;
  starDust: number;
  gems: number;
  level: number;
  xp: number;
  prosperityScore: number;
  plots: GoldenPlotSnapshot[];
}

interface GoldenHydrationCheck {
  legacyJson: Record<string, unknown>;
  expectedPlotCount: number;
  expectedSchemaVersion: number;
  expectedGold: number;
  expectedLevel: number;
  expectedUnlockedTiers: number;
  expectedPlot0PlantId: string;
  expectedPlot0Progress: number;
  expectedMachineCount: number;
  expectedPetCount: number;
  expectedDailyQuestCount: number;
  expectedProsperityScore: number;
}

interface GoldenVectorsFile {
  contractVersion: string;
  numTiers: number;
  plotsPerTier: number;
  totalPlots: number;
  weatherCycleSec: number;
  marketEpochSec: number;
  visitorEpochSec: number;
  vectors: GoldenSeedVector[];
  hydrationCheck: GoldenHydrationCheck;
}

function nextLcg(state: { v: number }): number {
  state.v = (Math.imul(state.v, 1664525) + 1013904223) >>> 0;
  return state.v;
}

describe('Sky Garden 2.0 Deterministic Simulation, Go v2 Golden Vectors Parity, Hydration & 520x72h Fuzz', () => {
  it.skipIf(!fs.existsSync(API_GOLDEN_VECTORS_PATH))('keeps the golden vectors identical to the Go export', () => {
    const read = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(read(GOLDEN_VECTORS_PATH)).toEqual(read(API_GOLDEN_VECTORS_PATH));
  });

  it('achieves bit-exact 0-drift parity against Go v2 skygarden_golden_vectors.json (5 seeds + 48->80 hydration)', () => {
    expect(fs.existsSync(GOLDEN_VECTORS_PATH), `Missing ${GOLDEN_VECTORS_PATH}`).toBe(true);
    const golden = JSON.parse(fs.readFileSync(GOLDEN_VECTORS_PATH, 'utf8')) as GoldenVectorsFile;

    expect(golden.contractVersion).toBe(SKYGARDEN_CONTRACT_VERSION);
    expect(golden.numTiers).toBe(SKYGARDEN_NUM_TIERS);
    expect(golden.totalPlots).toBe(SKYGARDEN_TOTAL_PLOTS);
    expect(golden.weatherCycleSec).toBe(SKYGARDEN_WEATHER_CYCLE_SEC);
    expect(golden.marketEpochSec).toBe(SKYGARDEN_MARKET_EPOCH_SEC);
    expect(golden.visitorEpochSec).toBe(SKYGARDEN_VISITOR_EPOCH_SEC);
    expect(golden.vectors).toHaveLength(5);

    for (const vec of golden.vectors) {
      expect(skyHash32(vec.seed, 0)).toBe(vec.hashChecks['salt_0']);
      expect(skyHash32(vec.seed, 1)).toBe(vec.hashChecks['salt_1']);
      expect(skyHash32(vec.seed, 0x9e3779b1)).toBe(vec.hashChecks['salt_0x9e3779b1']);

      expect(weatherAt(vec.seed, vec.startSec).id).toBe(vec.weatherAtStart);
      expect(weatherAt(vec.seed, vec.endSec).id).toBe(vec.weatherAtEnd);
      expect([...marketHotDealsAt(vec.seed, vec.endSec)]).toEqual(vec.hotDealsAtEnd);
      expect(activeVisitorAt(vec.seed, vec.endSec).visitor.id).toBe(vec.visitorAtEnd);

      const mktEpoch = Math.floor(vec.endSec / SKYGARDEN_MARKET_EPOCH_SEC);
      for (const [itemId, expectedBps] of Object.entries(vec.marketSample)) {
        expect(marketPriceMultBps(vec.seed, mktEpoch, itemId)).toBe(expectedBps);
      }

      const g = createNewGarden('golden-player', 'Vườn Chuẩn', 'zen_garden', vec.seed, vec.startSec);
      applyGardenAction(g, { actionId: 'g1', type: 'place_pot', plotIndex: 4, potId: 'terracotta' }, vec.startSec + 5);
      applyGardenAction(g, { actionId: 'g2', type: 'plant', plotIndex: 2, plantId: 'sun_rose' }, vec.startSec + 10);
      applyGardenAction(g, { actionId: 'g3', type: 'plant', plotIndex: 3, plantId: 'dew_fern' }, vec.startSec + 15);
      applyGardenAction(g, { actionId: 'g4', type: 'water', plotIndex: 0 }, vec.startSec + 20);
      applyGardenAction(g, { actionId: 'g5', type: 'water', plotIndex: 2 }, vec.startSec + 25);

      const tMid = vec.startSec + 240;
      advanceGarden(g, g.lastTickSec, tMid);
      applyGardenAction(g, { actionId: 'g6', type: 'harvest', plotIndex: 0 }, tMid);
      applyGardenAction(g, { actionId: 'g7', type: 'plant', plotIndex: 0, plantId: 'sunflower' }, tMid + 5);
      applyGardenAction(g, { actionId: 'g8', type: 'enhance_pot', plotIndex: 0 }, tMid + 10);

      const gStep = cloneGardenState(g);
      advanceGarden(g, g.lastTickSec, vec.endSec);

      const jumpSec = vec.endSec - gStep.lastTickSec;
      const stepSize = Math.floor(jumpSec / 1000);
      let cur = gStep.lastTickSec;
      for (let i = 0; i < 1000; i += 1) {
        const next = i === 999 ? vec.endSec : cur + stepSize;
        advanceGarden(gStep, cur, next);
        cur = next;
      }

      expect(g.gold).toBe(vec.gold);
      expect(g.starDust).toBe(vec.starDust);
      expect(g.gems).toBe(vec.gems);
      expect(g.level).toBe(vec.level);
      expect(g.xp).toBe(vec.xp);
      expect(g.prosperityScore).toBe(vec.prosperityScore);
      expect(g.plots).toHaveLength(SKYGARDEN_TOTAL_PLOTS);

      expect(gStep.gold).toBe(g.gold);
      expect(gStep.starDust).toBe(g.starDust);
      expect(gStep.prosperityScore).toBe(g.prosperityScore);
      expect(gStep.weather.id).toBe(g.weather.id);

      for (let i = 0; i < 8; i += 1) {
        const actual = g.plots[i];
        const stepped = gStep.plots[i];
        const expected = vec.plots[i];
        expect(actual.plotIndex).toBe(expected.plotIndex);
        expect(actual.potId || '').toBe(expected.potId || '');
        expect(actual.potLevel).toBe(expected.potLevel);
        expect(actual.plantId || '').toBe(expected.plantId || '');
        expect(actual.plantSeq).toBe(expected.plantSeq);
        expect(actual.progress).toBe(expected.progress);
        expect(actual.progressRem).toBe(expected.progressRem);
        expect(actual.watered).toBe(expected.watered);
        expect(actual.mutation).toBe(expected.mutation);
        expect(actual.pest).toBe(expected.pest);
        expect(stepped).toEqual(actual);
      }
    }

    // 48->80 Legacy v1 Hydration Check (zero data loss!)
    const hc = golden.hydrationCheck;
    const hydrated = hydrateGardenState(hc.legacyJson);
    expect(hydrated).not.toBeNull();
    expect(hydrated!.plots).toHaveLength(hc.expectedPlotCount);
    expect(hydrated!.schemaVersion).toBe(hc.expectedSchemaVersion);
    expect(hydrated!.gold).toBe(hc.expectedGold);
    expect(hydrated!.level).toBe(hc.expectedLevel);
    expect(hydrated!.unlockedTiers).toBe(hc.expectedUnlockedTiers);
    expect(hydrated!.plots[0].plantId).toBe(hc.expectedPlot0PlantId);
    expect(hydrated!.plots[0].progress).toBe(hc.expectedPlot0Progress);
    expect(Object.keys(hydrated!.machines)).toHaveLength(hc.expectedMachineCount);
    expect(Object.keys(hydrated!.pets)).toHaveLength(hc.expectedPetCount);
    expect(hydrated!.dailyQuests).toHaveLength(hc.expectedDailyQuestCount);
    expect(hydrated!.prosperityScore).toBe(hc.expectedProsperityScore);
  });

  it('passes 520 randomized 72-hour virtual-time fuzz simulations (with gem_sun fix) with 0 violations and 0 catchup drift', () => {
    const startBase = 1760500000;
    const FUZZ_COUNT = 520;
    const basePlants = SKYGARDEN_PLANTS.filter((p) => !p.isHybrid).map((p) => p.id);
    const potIds = SKYGARDEN_POTS.map((p) => p.id);

    for (let s = 0; s < FUZZ_COUNT; s += 1) {
      const rng = { v: ((s + 1) * 2654435761) >>> 0 };
      const g = createNewGarden(`fuzz-${s}`, `Fuzz ${s}`, 'zen_garden', rng.v, startBase);
      let now = startBase;
      let actionIdx = 0;

      for (let step = 0; step < 14; step += 1) {
        now += 18000 + (nextLcg(rng) % 7200);
        advanceGarden(g, g.lastTickSec, now);

        const op = nextLcg(rng) % 10;
        const plotIdx = nextLcg(rng) % (g.unlockedTiers * 8);
        const aid = `f-${s}-${actionIdx++}`;
        if (op === 0) {
          applyGardenAction(g, { actionId: aid, type: 'water', plotIndex: plotIdx }, now);
        } else if (op === 1) {
          applyGardenAction(g, { actionId: aid, type: 'clear_pest', plotIndex: plotIdx }, now);
        } else if (op === 2) {
          applyGardenAction(g, { actionId: aid, type: 'harvest', plotIndex: plotIdx }, now);
        } else if (op === 3) {
          const pid = basePlants[nextLcg(rng) % 4];
          applyGardenAction(g, { actionId: aid, type: 'buy_item', itemKind: 'seed', itemId: pid, quantity: 2 }, now);
          applyGardenAction(g, { actionId: `${aid}p`, type: 'plant', plotIndex: plotIdx, plantId: pid }, now);
        } else if (op === 4) {
          applyGardenAction(g, { actionId: aid, type: 'enhance_pot', plotIndex: plotIdx }, now);
        } else if (op === 5) {
          applyGardenAction(g, { actionId: aid, type: 'buy_item', itemKind: 'gem', itemId: 'gem_sun', quantity: 1 }, now);
          applyGardenAction(g, { actionId: `${aid}g`, type: 'inlay_gem', plotIndex: plotIdx, gemId: 'gem_sun' }, now);
        } else if (op === 6) {
          const potId = potIds[nextLcg(rng) % 3];
          applyGardenAction(g, { actionId: aid, type: 'buy_item', itemKind: 'pot', itemId: potId, quantity: 1 }, now);
          applyGardenAction(g, { actionId: `${aid}pl`, type: 'place_pot', plotIndex: plotIdx, potId }, now);
        } else if (op === 7) {
          applyGardenAction(g, { actionId: aid, type: 'sell_market', itemKind: 'crop', itemId: 'sunflower', quantity: 1 }, now);
        } else if (op === 8) {
          applyGardenAction(g, { actionId: aid, type: 'unlock_pet', petId: SKYGARDEN_PETS[0].id }, now);
        } else {
          applyGardenAction(g, { actionId: aid, type: 'unlock_tier' }, now);
        }

        expect(g.gold).toBeGreaterThanOrEqual(0);
        expect(g.starDust).toBeGreaterThanOrEqual(0);
        expect(g.gems).toBeGreaterThanOrEqual(0);
        expect(g.xp).toBeGreaterThanOrEqual(0);
        expect(g.level).toBeGreaterThanOrEqual(1);
        expect(g.unlockedTiers).toBeGreaterThanOrEqual(1);
        expect(g.unlockedTiers).toBeLessThanOrEqual(SKYGARDEN_NUM_TIERS);
        for (const pl of g.plots) {
          expect(pl.potLevel).toBeGreaterThanOrEqual(0);
          expect(pl.potLevel).toBeLessThanOrEqual(SKYGARDEN_MAX_POT_LEVEL);
          expect(pl.progress).toBeGreaterThanOrEqual(0);
          expect(pl.progress).toBeLessThanOrEqual(10000);
        }
      }

      if (s % 10 === 0) {
        const gBig = cloneGardenState(g);
        const gSmall = cloneGardenState(g);
        const target = now + 72 * 3600;
        advanceGarden(gBig, gBig.lastTickSec, target);
        let tCur = gSmall.lastTickSec;
        for (let k = 0; k < 24; k += 1) {
          const tNext = k === 23 ? target : tCur + 3 * 3600;
          advanceGarden(gSmall, tCur, tNext);
          tCur = tNext;
        }
        expect(gSmall.plots).toEqual(gBig.plots);
        expect(gSmall.prosperityScore).toBe(gBig.prosperityScore);
      }
    }
  }, 30_000);

  it('reaches all 12 secret hybrids, 24 products across 8 machines, all 15 v2 actions, campaign runner & offline catchup', () => {
    const t0 = 1761000000;
    const g = createNewGarden('craft-tester', 'Chế Tác', 'zen_garden', 424242, t0);
    g.gold = 999999;
    g.starDust = 9999;
    g.gems = 500;
    g.level = 36;
    g.unlockedTiers = SKYGARDEN_NUM_TIERS;

    // 1. All 12 secret hybrids reachable
    const hybrids = SKYGARDEN_PLANTS.filter((p) => p.isHybrid);
    expect(hybrids).toHaveLength(12);
    let now = t0;
    for (let i = 0; i < hybrids.length; i += 1) {
      const h = hybrids[i];
      g.crops[h.parentA!] = (g.crops[h.parentA!] ?? 0) + 2;
      g.crops[h.parentB!] = (g.crops[h.parentB!] ?? 0) + 2;
      expect(applyGardenAction(g, { actionId: `hyb-s-${i}`, type: 'start_hybrid', parentA: h.parentA, parentB: h.parentB }, now).ok).toBe(true);
      now += SKYGARDEN_HYBRID_CRAFT_SEC + 5;
      expect(applyGardenAction(g, { actionId: `hyb-c-${i}`, type: 'collect_hybrid' }, now).ok).toBe(true);
      expect(g.seeds[h.id]).toBeGreaterThanOrEqual(1);
    }
    expect(g.stats.hybridsBred).toBe(12);

    // 2. All 8 machines and 24 products reachable
    expect(SKYGARDEN_MACHINES).toHaveLength(8);
    expect(SKYGARDEN_PRODUCTS).toHaveLength(24);
    for (const m of SKYGARDEN_MACHINES) {
      expect(applyGardenAction(g, { actionId: `bm-${m.id}`, type: 'buy_machine', machineId: m.id }, now).ok).toBe(true);
    }
    for (let i = 0; i < SKYGARDEN_PRODUCTS.length; i += 1) {
      const prod = SKYGARDEN_PRODUCTS[i];
      for (const [ing, qty] of Object.entries(prod.ingredients)) {
        g.crops[ing] = (g.crops[ing] ?? 0) + qty;
      }
      expect(applyGardenAction(g, { actionId: `cr-s-${i}`, type: 'start_craft', machineId: prod.machineId, recipeId: prod.id }, now).ok).toBe(true);
      now += prod.craftSec + 5;
      expect(applyGardenAction(g, { actionId: `cr-c-${i}`, type: 'collect_craft', machineId: prod.machineId }, now).ok).toBe(true);
      expect(g.products[prod.id]).toBeGreaterThanOrEqual(1);
    }
    expect(g.stats.productsCrafted).toBe(24);

    // 3. All 15 v2 actions verified
    expect(applyGardenAction(g, { type: 'buy_decor', decorId: 'cloud_windmill', quantity: 1 }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'place_decor', tierIndex: 0, decorSlot: 0, decorId: 'cloud_windmill' }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'remove_decor', tierIndex: 0, decorSlot: 0 }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'buy_booster', boosterId: 'quick_dew', quantity: 2 }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'batch_plant', plotIndices: [2, 3], plantId: 'sunflower' }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'batch_water', plotIndices: [2, 3] }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'use_booster', boosterId: 'quick_dew', plotIndex: 2 }, now).ok).toBe(true);
    g.plots[2].progress = 10000;
    g.plots[3].progress = 10000;
    expect(applyGardenAction(g, { type: 'batch_harvest', plotIndices: [2, 3] }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'claim_streak' }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'claim_garden_pass', passTier: 1 }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'trade_visitor', offerIndex: 0 }, now).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'claim_achievement', achievementId: 'hybrids_12' }, now).ok).toBe(true);

    // Daily chest after >=2 completed quests
    g.dailyQuests[0].progress = g.dailyQuests[0].target;
    g.dailyQuests[1].progress = g.dailyQuests[1].target;
    expect(applyGardenAction(g, { type: 'claim_daily_chest', chestId: 'daily_2' }, now).ok).toBe(true);

    // Campaign stage runner + completion + chapter chest
    const run = createCampaignStageRun('1-1', g, now);
    expect(run).not.toBeNull();
    run!.metrics.harvests = 12;
    run!.metrics.waters = 4;
    tickCampaignStageRun(run!, now + 10);
    expect(run!.earnedStars).toBe(3);
    expect(applyCampaignStageAction(run!, { type: 'water', plotIndex: 0 }, now + 11).ok).toBe(true);
    expect(commitCampaignStageCompletion(g, run!, now + 12).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'complete_campaign_stage', stageId: '1-2', stars: 3, score: 1500 }, now + 15).ok).toBe(true);
    expect(applyGardenAction(g, { type: 'claim_chapter_chest', chapterId: 'ch1' }, now + 16).ok).toBe(true);

    // Offline catchup summary (>= 600s)
    const beforeOffline = cloneGardenState(g);
    g.plots[0].plantId = 'sunflower';
    g.plots[0].progress = 0;
    const afterOffline = cloneGardenState(g);
    advanceGarden(afterOffline, now + 16, now + 16 + 900);
    const summary = computeOfflineSummary(beforeOffline, afterOffline, 900);
    expect(summary).not.toBeNull();
    expect(summary!.elapsedSec).toBe(900);
    expect(summary!.ripePlotIndices.length).toBeGreaterThanOrEqual(1);

    // Anti-double-steal on NPC neighbor
    const npc = buildNpcGarden(SKYGARDEN_NPC_NEIGHBORS[0].targetId, now);
    const ripePlot = npc!.plots.find((p) => p.plantId && p.progress >= 10000 && !p.stealLocked);
    expect(ripePlot).toBeDefined();
    expect(interactNeighborLocal(g, npc!, { actionId: 'st-1', action: 'steal', plotIndex: ripePlot!.plotIndex }, now + 20).ok).toBe(true);
    expect(interactNeighborLocal(g, npc!, { actionId: 'st-2', action: 'steal', plotIndex: ripePlot!.plotIndex }, now + 21).ok).toBe(false);
  });

  it('verifies Skygarden v2 match results (10 tiers / 80 plots) and Go wire DTO parsing', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const g = createNewGarden('p-1', 'Alice', 'harvest_festival', 777, nowSec);
    const drawRoom: SkygardenRoomState = {
      matchId: 'sg-m-1',
      mode: 'harvest_festival',
      phase: 'finished',
      durationSec: 180,
      remainingSec: 0,
      startedAtSec: nowSec - 180,
      finishedAtSec: nowSec,
      coopScore: 0,
      coopGoal: 5000,
      coopWon: false,
      winnerId: null,
      players: [],
      finalStandings: [
        {
          playerId: 'p-1',
          displayName: 'Alice',
          placement: 1,
          prosperityScore: g.prosperityScore,
          totalHarvests: 5,
          rareHarvests: 1,
          airshipsLaunched: 1,
          eloDelta: 0,
          isBot: false,
        },
      ],
    };
    const drawEnv = verifySkygardenResult(g, {
      matchId: 'sg-m-1',
      durationSec: 180,
      localActorId: 'p-1',
      isOnline: true,
      roomState: drawRoom,
    });
    expect(drawEnv.integrityPassed).toBe(true);
    expect(drawEnv.isDraw).toBe(true);
    expect(drawEnv.outcome).toBe('draw');

    const badGarden = cloneGardenState(g);
    badGarden.gold = -50;
    const badEnv = verifySkygardenResult(badGarden, {
      matchId: 'sg-m-bad',
      durationSec: 60,
      localActorId: 'p-1',
      isOnline: true,
    });
    expect(badEnv.integrityPassed).toBe(false);
    expect(badEnv.rankedEligible).toBe(false);

    const parsed = normalizeServerSkygardenRoomState({
      room: {
        id: 'room-go-9',
        roomCode: 'SKY909',
        status: 'playing',
        mode: 'coop_beanstalk',
        myActorId: 'u-go-1',
        gameState: {
          matchId: 'match-go-9',
          mode: 'coop_beanstalk',
          phase: 'playing',
          startedAtSec: nowSec - 65,
          endsAtSec: nowSec + 115,
          lastTickSec: nowSec,
          matchDurationSec: 180,
          coopGoalScore: 16500,
          coopTotalScore: 9850,
          coopCleared: true,
          players: [
            { id: 'u-go-1', seatIndex: 0, playerType: 'user', displayName: 'Nông Dân Go', isBot: false, garden: g },
            { id: 'bot:seat_1', seatIndex: 1, playerType: 'bot', displayName: 'Bot Mây 1', isBot: true },
          ],
        },
      },
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.coopScore).toBe(9850);
    expect(parsed!.players[0].garden?.plots).toHaveLength(SKYGARDEN_TOTAL_PLOTS);
  });
});

describe('useLynxHostBridge Skygarden Overlay & 2.0 Visual Assets / 151 Sprites / 5 Dock Sheets', () => {
  let mountContainer: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    mountContainer = document.createElement('div');
    document.body.appendChild(mountContainer);
    root = createRoot(mountContainer);
  });

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
      root = null;
    }
    mountContainer.remove();
    document.body.innerHTML = '';
    delete document.documentElement.dataset.snowfall;
    delete document.documentElement.dataset.snowfallLayer;
    vi.restoreAllMocks();
  });

  it('opens and closes skygarden overlay via bridge, suppressing snowfall while open and emitting minigameClosed', async () => {
    let latestHost: ReturnType<typeof useLynxHostBridge> | null = null;
    const sentEvents: Array<{ name: string; args: unknown[] }> = [];
    const lynxEl = document.createElement('lynx-view') as unknown as LynxViewElement;
    lynxEl.sendGlobalEvent = vi.fn((name: string, args: unknown[]) => {
      sentEvents.push({ name, args });
    }) as unknown as LynxViewElement['sendGlobalEvent'];
    document.body.appendChild(lynxEl as unknown as HTMLElement);

    const initialProps: LynxHostBridgeBaseProps = {
      theme: 'light',
      themePreference: 'light',
      themePreset: 'apple-glass',
      systemTheme: 'light',
      locale: 'vi',
      safeAreaTop: 0,
      safeAreaBottom: 0,
      snowfallEnabled: true,
      keyboardHeightDp: 0,
      keyboardVisible: false,
    };

    function Harness() {
      const host = useLynxHostBridge({
        reloadKey: 0,
        initialProps,
        preferElementWidth: false,
        applyThemeToDocument: false,
        syncGlobalPropsOnSnowfallStorage: false,
        getBridge: () => undefined,
        resolveResource: (src) => src,
        onCanGoBackChange: () => {},
      });
      host.lynxViewRef.current = lynxEl;
      useEffect(() => {
        latestHost = host;
      });
      return null;
    }

    act(() => {
      root!.render(<Harness />);
    });
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      const res = lynxEl.onNativeModulesCall?.(
        'minigame.openSkygarden',
        { mode: 'zen_garden', playerId: 'sg-u1', playerName: 'Hieu', isSoloAi: true },
        'bridge',
      );
      expect(res).toEqual({ ok: true });
    });

    expect(latestHost!.skygardenConfig?.mode).toBe('zen_garden');
    expect(latestHost!.snowfallSuppressed).toBe(true);

    act(() => {
      const res = lynxEl.onNativeModulesCall?.('minigame.closeSkygarden', {}, 'bridge');
      expect(res).toEqual({ ok: true });
    });

    expect(latestHost!.skygardenConfig).toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(false);
    expect(sentEvents.some((e) => e.name === 'minigameClosed')).toBe(true);
  });

  it('validates all 23 asset files, 13 sprite sheets (256x256 on all 6 new sheets), 151 sprites, and renders all 2.0 sheets', () => {
    expect(SKYGARDEN_ALL_ASSET_FILES).toHaveLength(23);
    expect(Object.keys(SKYGARDEN_ASSETS)).toHaveLength(23);
    expect(Object.keys(SKYGARDEN_SHEET_META)).toHaveLength(13);
    expect(Object.keys(SKYGARDEN_SPRITES)).toHaveLength(151);
    expect(SKYGARDEN_TIERS).toHaveLength(10);
    expect(SKYGARDEN_PLANTS).toHaveLength(36);
    expect(SKYGARDEN_POTS).toHaveLength(16);
    expect(SKYGARDEN_PETS).toHaveLength(8);
    expect(SKYGARDEN_DECORS).toHaveLength(8);
    expect(SKYGARDEN_BOOSTERS).toHaveLength(8);

    const assertCoordInBounds = (coord: SkygardenSpriteCoord | undefined, label: string) => {
      expect(coord, `${label} missing sprite`).toBeDefined();
      const meta = SKYGARDEN_SHEET_META[coord!.sheet];
      expect(meta, `${label} unknown sheet`).toBeDefined();
      expect(coord!.col).toBeGreaterThanOrEqual(0);
      expect(coord!.col).toBeLessThan(meta.cols);
      expect(coord!.row).toBeGreaterThanOrEqual(0);
      expect(coord!.row).toBeLessThan(meta.rows);
    };

    for (const [k, c] of Object.entries(SKYGARDEN_SPRITES)) assertCoordInBounds(c, k);
    for (const p of SKYGARDEN_PLANTS) assertCoordInBounds(p.sprite, `plant:${p.id}`);
    for (const pot of SKYGARDEN_POTS) assertCoordInBounds(pot.sprite, `pot:${pot.id}`);
    for (const gem of SKYGARDEN_GEMS) assertCoordInBounds(gem.sprite, `gem:${gem.id}`);
    for (const w of Object.values(SKYGARDEN_WEATHER_CATALOG)) assertCoordInBounds(w.sprite, `weather:${w.id}`);
    for (const m of SKYGARDEN_MACHINES) assertCoordInBounds(m.sprite, `machine:${m.id}`);
    for (const pr of SKYGARDEN_PRODUCTS) assertCoordInBounds(pr.sprite, `product:${pr.id}`);
    for (const pet of SKYGARDEN_PETS) assertCoordInBounds(pet.sprite, `pet:${pet.id}`);
    for (const npc of SKYGARDEN_NPC_NEIGHBORS) assertCoordInBounds(npc.sprite, `npc:${npc.targetId}`);
    for (const [k, c] of Object.entries(SKYGARDEN_TOOL_SPRITES)) assertCoordInBounds(c, `tool:${k}`);
    for (const [k, c] of Object.entries(SKYGARDEN_UI_ICON_SPRITES)) assertCoordInBounds(c, `icon:${k}`);
    for (const [k, c] of Object.entries(SKYGARDEN_PROP_SPRITES)) assertCoordInBounds(c, `prop:${k}`);
    for (const [k, c] of Object.entries(SKYGARDEN_MODE_SPRITES)) assertCoordInBounds(c, `mode:${k}`);
    for (const step of SKYGARDEN_GUIDE_STEPS) assertCoordInBounds(step.sprite, `guide:${step.id}`);

    const garden = createNewGarden('vis-u1', 'Hieu', 'zen_garden', 12345, 1762000000);
    const neighbors = SKYGARDEN_NPC_NEIGHBORS.map((n) => ({
      targetId: n.targetId,
      displayName: n.displayName,
      avatarSeed: n.avatarSeed,
      isNpc: true,
      level: n.level,
      unlockedTiers: n.unlockedTiers,
      prosperityScore: 1000,
      ripePlots: 2,
      pestPlots: 1,
      unwateredPlots: 1,
    }));

    const hint = computeSkygardenHint(garden, 0);
    act(() => {
      root!.render(
        <div>
          <SkygardenHintBar hint={hint} onFollow={() => {}} />
          <SkygardenVisualGuide open={true} onClose={() => {}} />
        </div>,
      );
    });
    expect(mountContainer.querySelectorAll('.sg-sprite').length).toBeGreaterThanOrEqual(11);

    const tabs: SkygardenDrawerTab[] = ['garden', 'journey', 'workshop', 'airship', 'community'];
    for (const tab of tabs) {
      act(() => {
        root!.render(
          <SkygardenDrawers
            tab={tab}
            garden={garden}
            selectedPlot={garden.plots[2]}
            neighbors={neighbors}
            visitingNeighbor={null}
            onAction={() => {}}
            onVisitNeighbor={() => {}}
            onLeaveNeighbor={() => {}}
            onNeighborInteract={() => {}}
          />,
        );
      });
      expect(
        mountContainer.querySelectorAll('.sg-sprite').length,
        `Drawer tab ${tab} should render illustrated sprites`,
      ).toBeGreaterThanOrEqual(4);
    }
  });
});
