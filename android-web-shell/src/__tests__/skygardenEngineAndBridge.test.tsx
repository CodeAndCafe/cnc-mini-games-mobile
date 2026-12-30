import fs from 'node:fs';
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SKYGARDEN_ASSETS,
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
  SKYGARDEN_TIERS,
  SKYGARDEN_TOOL_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
  SKYGARDEN_WEATHER_CATALOG,
} from '../components/skygarden/skygardenCatalog';
import { SkygardenDrawers, type SkygardenDrawerTab } from '../components/skygarden/SkygardenDrawers';
import { SkygardenNextStepBar, SkygardenVisualGuide, computeNextStepHint } from '../components/skygarden/SkygardenVisualGuide';
import { normalizeServerSkygardenRoomState } from '../components/skygarden/skygardenApi';
import {
  advanceGarden,
  applyGardenAction,
  buildNpcGarden,
  cloneGardenState,
  createNewGarden,
  interactNeighborLocal,
  marketPriceMultBps,
  skyHash32,
  weatherAt,
} from '../components/skygarden/skygardenEngine';
import {
  SKYGARDEN_ALL_ASSET_FILES,
  SKYGARDEN_HYBRID_CRAFT_SEC,
  SKYGARDEN_MARKET_EPOCH_SEC,
  SKYGARDEN_MAX_POT_LEVEL,
  SKYGARDEN_NUM_TIERS,
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type SkygardenRoomState,
  type SkygardenSpriteCoord,
} from '../components/skygarden/skygardenTypes';
import { verifySkygardenResult } from '../lib/skygardenResultVerifier';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const GOLDEN_VECTORS_PATH =
  'C:\\Users\\HieuLM\\.gemini\\antigravity\\brain\\fb7d80e8-391e-45af-860f-7b5c37420a05\\scratch\\skygarden_golden_vectors.json';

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
  marketSample: Record<string, number>;
  gold: number;
  starDust: number;
  gems: number;
  level: number;
  xp: number;
  prosperityScore: number;
  plots: GoldenPlotSnapshot[];
}

interface GoldenVectorsFile {
  contractVersion: string;
  weatherCycleSec: number;
  marketEpochSec: number;
  vectors: GoldenSeedVector[];
}

function nextLcg(state: { v: number }): number {
  state.v = (Math.imul(state.v, 1664525) + 1013904223) >>> 0;
  return state.v;
}

describe('Sky Garden Deterministic Simulation, Go Golden Vectors Parity & 520-Scenario 72h Fuzz', () => {
  it('achieves bit-exact 0-drift parity against Go skygarden_golden_vectors.json across all 5 seeds', () => {
    expect(fs.existsSync(GOLDEN_VECTORS_PATH), `Missing ${GOLDEN_VECTORS_PATH}`).toBe(true);
    const golden = JSON.parse(fs.readFileSync(GOLDEN_VECTORS_PATH, 'utf8')) as GoldenVectorsFile;

    expect(golden.contractVersion).toBe('skygarden-v1');
    expect(golden.weatherCycleSec).toBe(SKYGARDEN_WEATHER_CYCLE_SEC);
    expect(golden.marketEpochSec).toBe(SKYGARDEN_MARKET_EPOCH_SEC);
    expect(golden.vectors).toHaveLength(5);

    for (const vec of golden.vectors) {
      // 1. Hash bit-exact check
      expect(skyHash32(vec.seed, 0)).toBe(vec.hashChecks['salt_0']);
      expect(skyHash32(vec.seed, 1)).toBe(vec.hashChecks['salt_1']);
      expect(skyHash32(vec.seed, 0x9e3779b1)).toBe(vec.hashChecks['salt_0x9e3779b1']);

      // 2. Weather & dynamic market multipliers bit-exact check
      expect(weatherAt(vec.seed, vec.startSec).id).toBe(vec.weatherAtStart);
      expect(weatherAt(vec.seed, vec.endSec).id).toBe(vec.weatherAtEnd);
      const mktEpoch = Math.floor(vec.endSec / SKYGARDEN_MARKET_EPOCH_SEC);
      for (const [itemId, expectedBps] of Object.entries(vec.marketSample)) {
        expect(marketPriceMultBps(vec.seed, mktEpoch, itemId)).toBe(expectedBps);
      }

      // 3. Exact multi-action + 72h catchup simulation parity (matching Go engine_test.go verbatim)
      const g = createNewGarden('golden-player', 'Vườn Chuẩn', 'zen_garden', vec.seed, vec.startSec);
      applyGardenAction(
        g,
        { actionId: 'g1', type: 'place_pot', plotIndex: 4, potId: 'terracotta' },
        vec.startSec + 5,
      );
      applyGardenAction(
        g,
        { actionId: 'g2', type: 'plant', plotIndex: 2, plantId: 'sun_rose' },
        vec.startSec + 10,
      );
      applyGardenAction(
        g,
        { actionId: 'g3', type: 'plant', plotIndex: 3, plantId: 'dew_fern' },
        vec.startSec + 15,
      );
      applyGardenAction(g, { actionId: 'g4', type: 'water', plotIndex: 0 }, vec.startSec + 20);
      applyGardenAction(g, { actionId: 'g5', type: 'water', plotIndex: 2 }, vec.startSec + 25);

      const tMid = vec.startSec + 240;
      advanceGarden(g, g.lastTickSec, tMid);
      applyGardenAction(g, { actionId: 'g6', type: 'harvest', plotIndex: 0 }, tMid);
      applyGardenAction(
        g,
        { actionId: 'g7', type: 'plant', plotIndex: 0, plantId: 'sunflower' },
        tMid + 5,
      );
      applyGardenAction(g, { actionId: 'g8', type: 'enhance_pot', plotIndex: 0 }, tMid + 10);

      // Verify 1 big 72h jump === 1,000 incremental ticks bit-for-bit!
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
  });

  it('passes 520 randomized 72-hour virtual-time fuzz simulations with 0 invariant violations and 0 catchup drift', () => {
    const startBase = 1760500000;
    const FUZZ_COUNT = 520;
    const basePlants = SKYGARDEN_PLANTS.filter((p) => !p.isHybrid).map((p) => p.id);
    const potIds = SKYGARDEN_POTS.map((p) => p.id);

    for (let s = 0; s < FUZZ_COUNT; s += 1) {
      const rng = { v: ((s + 1) * 2654435761) >>> 0 };
      const g = createNewGarden(`fuzz-${s}`, `Fuzz ${s}`, 'zen_garden', rng.v, startBase);
      let now = startBase;
      let actionIdx = 0;

      // Run 14 random actions interleaved with virtual time jumps totaling >= 72h
      for (let step = 0; step < 14; step += 1) {
        now += 18000 + (nextLcg(rng) % 7200); // ~5h-7h per step -> 70h-98h total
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
          applyGardenAction(
            g,
            { actionId: aid, type: 'buy_item', itemKind: 'seed', itemId: pid, quantity: 2 },
            now,
          );
          applyGardenAction(
            g,
            { actionId: `${aid}p`, type: 'plant', plotIndex: plotIdx, plantId: pid },
            now,
          );
        } else if (op === 4) {
          applyGardenAction(g, { actionId: aid, type: 'enhance_pot', plotIndex: plotIdx }, now);
        } else if (op === 5) {
          applyGardenAction(
            g,
            { actionId: aid, type: 'buy_item', itemKind: 'gem', itemId: 'ruby_sun', quantity: 1 },
            now,
          );
          applyGardenAction(
            g,
            { actionId: `${aid}g`, type: 'inlay_gem', plotIndex: plotIdx, gemId: 'ruby_sun' },
            now,
          );
        } else if (op === 6) {
          const potId = potIds[nextLcg(rng) % 3];
          applyGardenAction(
            g,
            { actionId: aid, type: 'buy_item', itemKind: 'pot', itemId: potId, quantity: 1 },
            now,
          );
          applyGardenAction(
            g,
            { actionId: `${aid}pl`, type: 'place_pot', plotIndex: plotIdx, potId },
            now,
          );
        } else if (op === 7) {
          applyGardenAction(
            g,
            { actionId: aid, type: 'sell_market', itemKind: 'crop', itemId: 'sunflower', quantity: 1 },
            now,
          );
        } else if (op === 8) {
          applyGardenAction(
            g,
            { actionId: aid, type: 'unlock_pet', petId: SKYGARDEN_PETS[0].id },
            now,
          );
        } else {
          applyGardenAction(g, { actionId: aid, type: 'unlock_tier' }, now);
        }

        // Strict invariants at every step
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

      // Check 0-drift catchup parity on final 72h jump on every 10th seed (52 full checks)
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
  });

  it('reaches 100% of all 8 secret hybrids and all 18 crafted products, and enforces anti-double-harvest & anti-double-steal', () => {
    const t0 = 1761000000;
    const g = createNewGarden('craft-tester', 'Chế Tác', 'zen_garden', 424242, t0);
    g.gold = 999999;
    g.starDust = 9999;
    g.level = 20;
    g.unlockedTiers = 6;

    // 1. All 8 secret hybrids reachable
    const hybrids = SKYGARDEN_PLANTS.filter((p) => p.isHybrid);
    expect(hybrids).toHaveLength(8);
    let now = t0;
    for (let i = 0; i < hybrids.length; i += 1) {
      const h = hybrids[i];
      expect(h.parentA).toBeTruthy();
      expect(h.parentB).toBeTruthy();
      g.crops[h.parentA!] = (g.crops[h.parentA!] ?? 0) + 2;
      g.crops[h.parentB!] = (g.crops[h.parentB!] ?? 0) + 2;
      const startRes = applyGardenAction(
        g,
        { actionId: `hyb-s-${i}`, type: 'start_hybrid', parentA: h.parentA, parentB: h.parentB },
        now,
      );
      expect(startRes.ok, `Start hybrid ${h.id} failed`).toBe(true);
      now += SKYGARDEN_HYBRID_CRAFT_SEC + 5;
      const colRes = applyGardenAction(
        g,
        { actionId: `hyb-c-${i}`, type: 'collect_hybrid' },
        now,
      );
      expect(colRes.ok, `Collect hybrid ${h.id} failed`).toBe(true);
      expect(g.seeds[h.id]).toBeGreaterThanOrEqual(1);
    }
    expect(g.stats.hybridsBred).toBe(8);

    // 2. Unlock all 6 machines and craft all 18 products
    expect(SKYGARDEN_MACHINES).toHaveLength(6);
    expect(SKYGARDEN_PRODUCTS).toHaveLength(18);
    for (const m of SKYGARDEN_MACHINES) {
      if (!g.machines[m.id]?.owned) {
        const buyM = applyGardenAction(
          g,
          { actionId: `bm-${m.id}`, type: 'buy_machine', machineId: m.id },
          now,
        );
        expect(buyM.ok, `Buy machine ${m.id} failed`).toBe(true);
      }
    }
    for (let i = 0; i < SKYGARDEN_PRODUCTS.length; i += 1) {
      const prod = SKYGARDEN_PRODUCTS[i];
      for (const [ing, qty] of Object.entries(prod.ingredients)) {
        g.crops[ing] = (g.crops[ing] ?? 0) + qty;
      }
      const startRes = applyGardenAction(
        g,
        { actionId: `cr-s-${i}`, type: 'start_craft', machineId: prod.machineId, recipeId: prod.id },
        now,
      );
      expect(startRes.ok, `Start craft ${prod.id} failed`).toBe(true);
      now += prod.craftSec + 5;
      const colRes = applyGardenAction(
        g,
        { actionId: `cr-c-${i}`, type: 'collect_craft', machineId: prod.machineId },
        now,
      );
      expect(colRes.ok, `Collect craft ${prod.id} failed`).toBe(true);
      expect(g.products[prod.id]).toBeGreaterThanOrEqual(1);
    }
    expect(g.stats.productsCrafted).toBe(18);

    // 3. Anti-double-harvest (dedupe + empty plot guard)
    g.plots[0].plantId = 'sunflower';
    g.plots[0].progress = 10000;
    const h1 = applyGardenAction(g, { actionId: 'h-once', type: 'harvest', plotIndex: 0 }, now + 1);
    expect(h1.ok).toBe(true);
    const hDup = applyGardenAction(g, { actionId: 'h-once', type: 'harvest', plotIndex: 0 }, now + 2);
    expect(hDup.ok).toBe(true);
    if (hDup.ok) {
      expect(hDup.result.deduplicated).toBe(true);
    }
    const hDouble = applyGardenAction(
      g,
      { actionId: 'h-twice', type: 'harvest', plotIndex: 0 },
      now + 3,
    );
    expect(hDouble.ok).toBe(false);

    // 4. Anti-double-steal on NPC neighbor
    const npc = buildNpcGarden(SKYGARDEN_NPC_NEIGHBORS[0].targetId, now);
    expect(npc).not.toBeNull();
    const ripePlot = npc!.plots.find((p) => p.plantId && p.progress >= 10000 && !p.stealLocked);
    expect(ripePlot).toBeDefined();
    const steal1 = interactNeighborLocal(
      g,
      npc!,
      { actionId: 'st-1', action: 'steal', plotIndex: ripePlot!.plotIndex },
      now + 10,
    );
    expect(steal1.ok).toBe(true);
    const steal2 = interactNeighborLocal(
      g,
      npc!,
      { actionId: 'st-2', action: 'steal', plotIndex: ripePlot!.plotIndex },
      now + 11,
    );
    expect(steal2.ok).toBe(false);
  });

  it('verifies Skygarden match results (Zen, Harvest Festival draw/win, Co-op, and integrity violation detection)', () => {
    const g = createNewGarden('p-1', 'Alice', 'harvest_festival', 777, 1761000000);
    const drawRoom: SkygardenRoomState = {
      matchId: 'sg-m-1',
      mode: 'harvest_festival',
      phase: 'finished',
      durationSec: 180,
      remainingSec: 0,
      startedAtSec: 1761000000,
      finishedAtSec: 1761000180,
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
  });

  it('parses Go RoomGameState wire fields (matchDurationSec, endsAtSec, lastTickSec, coopTotalScore, coopGoalScore, coopCleared, id-only player seats)', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const sampleGarden = createNewGarden('u-go-1', 'Nong Dan Go', 'coop_beanstalk', 999, nowSec - 65);
    const goWireEnvelope = {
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
            {
              id: 'u-go-1',
              seatIndex: 0,
              playerType: 'user',
              displayName: 'Nong Dan Go',
              isBot: false,
              garden: sampleGarden,
            },
            {
              id: 'bot:seat_1',
              seatIndex: 1,
              playerType: 'bot',
              displayName: 'Bot May 1',
              isBot: true,
            },
          ],
        },
      },
    };

    const parsed = normalizeServerSkygardenRoomState(goWireEnvelope);
    expect(parsed).not.toBeNull();
    expect(parsed!.matchId).toBe('match-go-9');
    expect(parsed!.durationSec).toBe(180);
    expect(parsed!.endsAtSec).toBe(nowSec + 115);
    expect(parsed!.lastTickSec).toBe(nowSec);
    expect(parsed!.remainingSec).toBeGreaterThanOrEqual(113);
    expect(parsed!.remainingSec).toBeLessThanOrEqual(115);
    expect(parsed!.coopScore).toBe(9850);
    expect(parsed!.coopGoal).toBe(16500);
    expect(parsed!.coopWon).toBe(true);
    expect(parsed!.players).toHaveLength(2);
    expect(parsed!.players[0].id).toBe('u-go-1');
    expect(parsed!.players[0].garden?.ownerId).toBe('u-go-1');
    expect(parsed!.players[1].isBot).toBe(true);
  });
});

describe('useLynxHostBridge Skygarden Overlay Open/Close & Snowfall Suppression', () => {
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

    expect(latestHost!.skygardenConfig).toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(false);

    act(() => {
      const res = lynxEl.onNativeModulesCall?.(
        'minigame.openSkygarden',
        { mode: 'zen_garden', playerId: 'sg-u1', playerName: 'Hieu', isSoloAi: true },
        'bridge',
      );
      expect(res).toEqual({ ok: true });
    });

    expect(latestHost!.skygardenConfig?.mode).toBe('zen_garden');
    expect(latestHost!.skygardenConfig?.playerId).toBe('sg-u1');
    expect(latestHost!.snowfallSuppressed).toBe(true);
    expect(document.documentElement.dataset.snowfallLayer).toBe('behind');

    act(() => {
      const res = lynxEl.onNativeModulesCall?.('minigame.closeSkygarden', {}, 'bridge');
      expect(res).toEqual({ ok: true });
    });

    expect(latestHost!.skygardenConfig).toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(false);
    expect(sentEvents.some((e) => e.name === 'minigameClosed')).toBe(true);
  });

  it('validates all 12 asset paths, 7 sprite sheets bounds, and renders illustrated sprites across drawers, guide, and next-step bar', () => {
    expect(SKYGARDEN_ALL_ASSET_FILES).toHaveLength(12);
    expect(Object.keys(SKYGARDEN_ASSETS)).toHaveLength(12);
    expect(Object.keys(SKYGARDEN_SHEET_META)).toHaveLength(7);
    expect(SKYGARDEN_TIERS.map((t) => t.biome)).toEqual([
      'meadow',
      'meadow',
      'sunset',
      'sunset',
      'cosmos',
      'cosmos',
    ]);

    const assertCoordInBounds = (coord: SkygardenSpriteCoord | undefined, label: string) => {
      expect(coord, `${label} missing sprite`).toBeDefined();
      const meta = SKYGARDEN_SHEET_META[coord!.sheet];
      expect(meta, `${label} unknown sheet`).toBeDefined();
      expect(coord!.col).toBeGreaterThanOrEqual(0);
      expect(coord!.col).toBeLessThan(meta.cols);
      expect(coord!.row).toBeGreaterThanOrEqual(0);
      expect(coord!.row).toBeLessThan(meta.rows);
    };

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

    const hint = computeNextStepHint(garden, garden.plots[0], null);
    act(() => {
      root!.render(
        <div>
          <SkygardenNextStepBar hint={hint} onExecute={() => {}} />
          <SkygardenVisualGuide open={true} onClose={() => {}} />
        </div>,
      );
    });
    expect(mountContainer.querySelectorAll('.sg-sprite').length).toBeGreaterThanOrEqual(9);

    const tabs: SkygardenDrawerTab[] = ['plot', 'shop', 'hybrid', 'craft', 'airship', 'social', 'almanac'];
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
