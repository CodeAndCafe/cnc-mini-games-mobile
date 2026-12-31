import { applyGardenActionV2, harvestPlotInternal } from './skygardenActionsV2';
import {
  BOOSTER_BY_ID,
  DECOR_BY_ID,
  GEM_BY_ID,
  HYBRID_RECIPE_BY_AB,
  MACHINE_BY_ID,
  MILESTONE_BY_ID,
  PET_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_NPC_NEIGHBORS,
  SKYGARDEN_TIERS,
  enhancePotCost,
  enhanceSuccessBps,
  mutationValueMultiplierBps,
  xpForNextLevel,
} from './skygardenCatalog';
import {
  activePetBonuses,
  addMasteryPoints,
  addXp,
  advanceGarden,
  bumpQuest,
  computeProsperityScore,
  createNewGarden,
  enforceGardenInvariants,
  floorDivInt,
  generateAirshipOrder,
  getUnlockedPlot,
  globalAirshipDecorBonus,
  marketPriceMultBps,
  plotModifiers,
  recordActionId,
  skyHash32,
  totalCampaignStars,
} from './skygardenCore';
import {
  SKYGARDEN_HYBRID_CRAFT_SEC,
  SKYGARDEN_MAX_PET_STAGE,
  SKYGARDEN_MAX_POT_LEVEL,
  SKYGARDEN_NUM_TIERS,
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  SKYGARDEN_TOTAL_PLOTS,
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type SkygardenActionPayload,
  type SkygardenActionResult,
  type SkygardenMutationTier,
  type SkygardenNeighborInteractPayload,
  type SkygardenNeighborInteractResult,
  type SkygardenNeighborSummary,
  type SkygardenState,
} from './skygardenTypes';

export {
  SKYGARDEN_LOCAL_SAVE_PREFIX,
  achievementProgress,
  activePetBonuses,
  activeVisitorAt,
  advanceGarden,
  cloneGardenState,
  computeFloorBuffs,
  computeOfflineSummary,
  computeProsperityScore,
  countCompletedDailyQuests,
  countOwnedDecors,
  createNewGarden,
  defaultDailyQuests,
  defaultDailyQuestsV2,
  effectiveWeatherAt,
  enforceGardenInvariants,
  floorDivInt,
  generateAirshipOrder,
  globalAirshipDecorBonus,
  hydrateGardenState,
  isMarketHotDeal,
  loadLocalGarden,
  loadLocalGardenWithSummary,
  marketHotDealIndices,
  marketHotDealsAt,
  marketPriceMultBps,
  marketPricesAt,
  plotModifiers,
  saveLocalGarden,
  seedFromString,
  skyHash32,
  totalCampaignStars,
  weatherAt,
} from './skygardenCore';

export function applyGardenAction(
  s: SkygardenState,
  payload: SkygardenActionPayload,
  nowSec: number,
): { ok: true; result: SkygardenActionResult } | { ok: false; error: string } {
  const ts = Math.max(s.lastTickSec, Math.floor(nowSec));
  advanceGarden(s, s.lastTickSec, ts);

  const actId = (payload.actionId ?? '').trim();
  if (actId && s.appliedActionIds.includes(actId)) {
    return {
      ok: true,
      result: { deduplicated: true, actionType: payload.type, messageVi: 'Hành động đã được xử lý trước đó', success: true },
    };
  }

  const goldBefore = s.gold;
  const dustBefore = s.starDust;
  const gemsBefore = s.gems;
  const actType = (payload.type ?? '').trim().toLowerCase();
  let success = true;
  let xpDelta = 0;
  let messageVi = '';
  let affectedPlots: number[] | undefined;

  const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

  const v2Outcome = applyGardenActionV2(s, actType, payload, ts);
  if (v2Outcome !== null) {
    if (!v2Outcome.ok) return v2Outcome;
    messageVi = v2Outcome.messageVi;
    xpDelta = v2Outcome.xpDelta;
    affectedPlots = v2Outcome.affectedPlots;
    success = v2Outcome.success ?? true;
  } else {
    switch (actType) {
      case 'unlock_tier': {
        if (s.unlockedTiers >= SKYGARDEN_NUM_TIERS) return fail(`Đã mở tối đa ${SKYGARDEN_NUM_TIERS} tầng mây`);
        const target = s.unlockedTiers;
        if (payload.tierIndex !== undefined && payload.tierIndex !== target) {
          return fail('Cần mở khóa tầng mây theo thứ tự');
        }
        const spec = SKYGARDEN_TIERS[target];
        const freeByLevelOrStars =
          s.level >= spec.unlockLevel ||
          (spec.unlockStars > 0 && totalCampaignStars(s) >= spec.unlockStars);
        const cost = freeByLevelOrStars ? 0 : spec.unlockGold;
        if (s.gold < cost) return fail('Không đủ Vàng để mở tầng mây');
        s.gold -= cost;
        s.unlockedTiers += 1;
        xpDelta = 40 + target * 20;
        addXp(s, xpDelta);
        messageVi = `Mở khóa thành công ${spec.nameVi}!`;
        break;
      }
      case 'place_pot': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl) return fail('Ô trồng không hợp lệ hoặc tầng chưa mở');
        const potId = (payload.potId || payload.itemId || '').trim();
        const spec = POT_BY_ID[potId];
        if (!spec) return fail('Chậu không hợp lệ');
        if (pl.plantId) return fail('Ô này đã có cây đang trồng');
        if ((s.sparePots[potId] ?? 0) <= 0) {
          if (s.gold < spec.cost) return fail('Không đủ Vàng để mua chậu');
          s.gold -= spec.cost;
        } else {
          s.sparePots[potId] -= 1;
        }
        if (pl.potId) s.sparePots[pl.potId] = (s.sparePots[pl.potId] ?? 0) + 1;
        pl.potId = potId;
        pl.potLevel = 0;
        pl.potPityBps = 0;
        pl.gemId = '';
        messageVi = `Đã đặt ${spec.nameVi} tại ô #${pl.plotIndex + 1}`;
        break;
      }
      case 'buy_item': {
        const qty = Math.max(1, Math.min(99, Math.floor(payload.quantity ?? 1)));
        const itemId = (payload.itemId ?? '').trim();
        const kind = (payload.itemKind ?? '').trim().toLowerCase();
        if (kind === 'decor' || (!kind && DECOR_BY_ID[itemId])) {
          const decRes = applyGardenActionV2(s, 'buy_decor', { ...payload, decorId: itemId, quantity: qty }, ts);
          if (!decRes || !decRes.ok) return fail(decRes ? decRes.error : 'Trang trí không hợp lệ');
          messageVi = decRes.messageVi;
        } else if (kind === 'booster' || (!kind && BOOSTER_BY_ID[itemId])) {
          const bRes = applyGardenActionV2(s, 'buy_booster', { ...payload, boosterId: itemId, quantity: qty }, ts);
          if (!bRes || !bRes.ok) return fail(bRes ? bRes.error : 'Vật phẩm không hợp lệ');
          messageVi = bRes.messageVi;
        } else if (kind === 'pot' || (!kind && POT_BY_ID[itemId])) {
          const spec = POT_BY_ID[itemId];
          if (!spec) return fail('Vật phẩm không hợp lệ');
          if (s.gold < spec.cost * qty) return fail('Không đủ Vàng');
          s.gold -= spec.cost * qty;
          s.sparePots[itemId] = (s.sparePots[itemId] ?? 0) + qty;
          messageVi = `Đã mua ${qty}x ${spec.nameVi}`;
        } else if (kind === 'gem' || (!kind && GEM_BY_ID[itemId])) {
          const spec = GEM_BY_ID[itemId];
          if (!spec) return fail('Ngọc không hợp lệ');
          if (s.gold >= spec.costGold * qty) s.gold -= spec.costGold * qty;
          else if (s.gems >= spec.costGems * qty) s.gems -= spec.costGems * qty;
          else return fail('Không đủ Vàng hoặc Ngọc');
          s.gemsBag[itemId] = (s.gemsBag[itemId] ?? 0) + qty;
          messageVi = `Đã mua ${qty}x ${spec.nameVi}`;
        } else {
          const spec = PLANT_BY_ID[itemId];
          if (!spec) return fail('Hạt giống không hợp lệ');
          if (spec.isHybrid && !s.discoveredPlants[itemId]) return fail('Cần lai tạo giống này trước');
          if (!spec.isHybrid && spec.tier >= s.unlockedTiers) return fail('Cần mở tầng mây tương ứng');
          if (s.gold < spec.seedCost * qty) return fail('Không đủ Vàng mua hạt');
          s.gold -= spec.seedCost * qty;
          s.seeds[itemId] = (s.seeds[itemId] ?? 0) + qty;
          messageVi = `Đã mua ${qty}x hạt ${spec.nameVi}`;
        }
        break;
      }
      case 'plant': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl) return fail('Ô trồng không hợp lệ');
        if (!pl.potId) return fail('Cần đặt chậu trước khi trồng cây');
        if (pl.plantId) return fail('Ô này đã có cây đang trồng');
        const plantId = (payload.plantId || payload.itemId || '').trim();
        const spec = PLANT_BY_ID[plantId];
        if (!spec) return fail('Giống cây không hợp lệ');
        if ((s.seeds[plantId] ?? 0) <= 0) {
          if (spec.isHybrid && !s.discoveredPlants[plantId]) return fail('Chưa có hạt giống lai');
          if (!spec.isHybrid && spec.tier >= s.unlockedTiers) return fail('Tầng mây chưa mở khóa');
          if (s.gold < spec.seedCost) return fail('Không đủ Vàng mua hạt');
          s.gold -= spec.seedCost;
        } else {
          s.seeds[plantId] -= 1;
        }
        const tierIdx = Math.min(SKYGARDEN_NUM_TIERS - 1, Math.floor(pl.plotIndex / SKYGARDEN_PLOTS_PER_TIER));
        const isStormOrRain = s.weather.id === 'rainy' || s.weather.id === 'aurora_storm';
        const autoWater =
          s.weather.autoWater ||
          (isStormOrRain && (SKYGARDEN_TIERS[tierIdx].autoWaterOnStorm || pl.potId === 'thunder_gold'));
        s.plantCounter += 1;
        pl.plantId = plantId;
        pl.plantSeq = s.plantCounter;
        pl.progress = 0;
        pl.progressRem = 0;
        pl.watered = autoWater;
        pl.mutation = 'none';
        pl.pest = 'none';
        pl.stealLocked = false;
        pl.stolenCount = 0;
        pl.boostFert = undefined;
        pl.boostMut = undefined;
        s.discoveredPlants[plantId] = true;
        messageVi = `Đã gieo ${spec.nameVi} tại ô #${pl.plotIndex + 1}`;
        break;
      }
      case 'water': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl) return fail('Ô trồng không hợp lệ');
        if (!pl.plantId) return fail('Ô này chưa có cây');
        if (pl.watered) return fail('Ô này đã được tưới nước');
        pl.watered = true;
        xpDelta = 4;
        addXp(s, xpDelta);
        bumpQuest(s, 'water_plots', 1);
        messageVi = `Đã tưới nước ô #${pl.plotIndex + 1} (+20% tốc độ lớn)`;
        break;
      }
      case 'clear_pest': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl) return fail('Ô trồng không hợp lệ');
        if (pl.pest === 'none') return fail('Ô này không có sâu hại');
        const pet = activePetBonuses(s);
        let rewardGold = pl.pest === 'crow' ? 40 : 25;
        if (pet.pestRewardBps > 0) rewardGold = Math.floor((rewardGold * (10000 + pet.pestRewardBps)) / 10000);
        pl.pest = 'none';
        s.gold += rewardGold;
        s.starDust += 2;
        xpDelta = 12;
        addXp(s, xpDelta);
        s.stats.pestsCleared += 1;
        bumpQuest(s, 'help_or_pest', 1);
        messageVi = `Đã dọn sâu hại ô #${pl.plotIndex + 1} (+${rewardGold} Vàng, +2 Bụi Sao)`;
        break;
      }
      case 'harvest': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl) return fail('Ô trồng không hợp lệ');
        if (!pl.plantId) return fail('Ô này chưa có cây');
        if (pl.progress < SKYGARDEN_PROGRESS_MAX) return fail('Cây chưa chín để thu hoạch');
        const h = harvestPlotInternal(s, pl);
        xpDelta = h.xpDelta;
        messageVi =
          h.mutation !== 'none'
            ? `Thu hoạch đột biến ${h.mutation} ${h.plantName} (+${h.xpDelta} XP)`
            : `Thu hoạch ${h.yieldCount}x ${h.plantName} (+${h.xpDelta} XP)`;
        break;
      }
      case 'enhance_pot': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl || !pl.potId) return fail('Cần có chậu để cường hóa');
        if (pl.potLevel >= SKYGARDEN_MAX_POT_LEVEL) return fail('Chậu đã đạt +10 tối đa');
        const potSpec = POT_BY_ID[pl.potId];
        const cost = enhancePotCost(potSpec.tier, pl.potLevel);
        if (s.gold < cost.gold || s.starDust < cost.starDust) return fail('Không đủ Vàng hoặc Bụi Sao');
        s.gold -= cost.gold;
        s.starDust -= cost.starDust;
        let chance = enhanceSuccessBps(pl.potLevel, pl.potPityBps);
        if (s.activeBuffs && (s.activeBuffs.luckyEnhanceCharges ?? 0) > 0) {
          s.activeBuffs.luckyEnhanceCharges = (s.activeBuffs.luckyEnhanceCharges ?? 1) - 1;
          chance = Math.min(10000, chance + 2500);
        }
        const salt =
          (Math.imul(pl.plotIndex + 1, 7919) ^
            Math.imul(s.actionSeq + 1, 104729) ^
            Math.imul(pl.potLevel + 1, 31)) >>>
          0;
        const roll = skyHash32(((s.gardenSeed >>> 0) ^ 0x3b2a) >>> 0, salt) % 10000;
        if (roll < chance) {
          pl.potLevel += 1;
          pl.potPityBps = 0;
          if (pl.potLevel > s.stats.peakPotLevel) s.stats.peakPotLevel = pl.potLevel;
          xpDelta = 20 + pl.potLevel * 5;
          addXp(s, xpDelta);
          messageVi = `Cường hóa ${potSpec.nameVi} lên +${pl.potLevel} thành công!`;
        } else {
          success = false;
          pl.potPityBps = Math.min(10000, pl.potPityBps + 2000);
          messageVi = `Cường hóa chưa thành công (giữ +${pl.potLevel}, bảo hiểm +20%)`;
        }
        break;
      }
      case 'inlay_gem': {
        const pl = getUnlockedPlot(s, payload.plotIndex);
        if (!pl || !pl.potId) return fail('Cần có chậu để khảm ngọc');
        const gemId = (payload.gemId || payload.itemId || '').trim();
        const spec = GEM_BY_ID[gemId];
        if (!spec) return fail('Ngọc không hợp lệ');
        if ((s.gemsBag[gemId] ?? 0) <= 0) {
          if (s.gold >= spec.costGold) s.gold -= spec.costGold;
          else if (s.gems >= spec.costGems) s.gems -= spec.costGems;
          else return fail('Không đủ Vàng hoặc Ngọc');
        } else {
          s.gemsBag[gemId] -= 1;
        }
        if (pl.gemId) s.gemsBag[pl.gemId] = (s.gemsBag[pl.gemId] ?? 0) + 1;
        pl.gemId = gemId;
        messageVi = `Đã khảm ${spec.nameVi} vào ô #${pl.plotIndex + 1}`;
        break;
      }
      case 'start_hybrid': {
        if (s.hybridBench.activeHybridId || s.hybridBench.readyHybridId) return fail('Bàn lai tạo đang bận');
        const a = (payload.parentA ?? '').trim();
        const b = (payload.parentB ?? '').trim();
        const hybrid = HYBRID_RECIPE_BY_AB[`${a}+${b}`];
        if (!hybrid) return fail('Cặp cây không tạo ra giống lai');
        if ((s.crops[a] ?? 0) < 1 || (s.crops[b] ?? 0) < 1 || (a === b && (s.crops[a] ?? 0) < 2)) {
          return fail('Không đủ cây thu hoạch trong kho');
        }
        s.crops[a] -= 1;
        s.crops[b] -= 1;
        s.hybridBench = { activeHybridId: hybrid.id, parentA: a, parentB: b, remainingSec: SKYGARDEN_HYBRID_CRAFT_SEC, readyHybridId: '' };
        messageVi = `Bắt đầu lai tạo ${hybrid.nameVi} (${SKYGARDEN_HYBRID_CRAFT_SEC}s)`;
        break;
      }
      case 'collect_hybrid': {
        const hid = s.hybridBench.readyHybridId;
        if (!hid) return fail('Chưa có giống lai hoàn tất');
        const spec = PLANT_BY_ID[hid];
        s.hybridBench = { activeHybridId: '', parentA: '', parentB: '', remainingSec: 0, readyHybridId: '' };
        s.seeds[hid] = (s.seeds[hid] ?? 0) + 2;
        s.discoveredPlants[hid] = true;
        s.stats.hybridsBred += 1;
        s.starDust += 6;
        xpDelta = spec.xp;
        addXp(s, xpDelta);
        addMasteryPoints(s, 45);
        messageVi = `Lai tạo thành công 2x hạt ${spec.nameVi}!`;
        break;
      }
      case 'buy_machine': {
        const mid = (payload.machineId || payload.itemId || '').trim();
        const spec = MACHINE_BY_ID[mid];
        if (!spec) return fail('Máy không hợp lệ');
        if (!s.machines[mid]) s.machines[mid] = { machineId: mid, owned: false, activeRecipeId: '', remainingSec: 0, readyOutputId: '' };
        if (s.machines[mid].owned) return fail('Đã sở hữu máy này');
        if (s.gold < spec.cost) return fail('Không đủ Vàng mua máy');
        s.gold -= spec.cost;
        s.machines[mid].owned = true;
        xpDelta = 35;
        addXp(s, xpDelta);
        messageVi = `Đã mở khóa ${spec.nameVi}!`;
        break;
      }
      case 'start_craft': {
        const rid = (payload.recipeId || payload.itemId || '').trim();
        const pr = PRODUCT_BY_ID[rid];
        if (!pr) return fail('Công thức không hợp lệ');
        const ms = s.machines[pr.machineId];
        if (!ms || !ms.owned) return fail('Chưa sở hữu máy chế biến');
        if (ms.activeRecipeId || ms.readyOutputId) return fail('Máy đang bận');
        for (const [cid, need] of Object.entries(pr.ingredients)) {
          if ((s.crops[cid] ?? 0) < need) return fail('Không đủ nguyên liệu');
        }
        for (const [cid, need] of Object.entries(pr.ingredients)) {
          s.crops[cid] -= need;
        }
        ms.activeRecipeId = pr.id;
        ms.remainingSec = pr.craftSec;
        messageVi = `Đang chế biến ${pr.nameVi} (${pr.craftSec}s)`;
        break;
      }
      case 'collect_craft': {
        const mid = (payload.machineId || payload.itemId || '').trim();
        const ms = s.machines[mid];
        if (!ms || !ms.owned) return fail('Chưa sở hữu máy');
        if (!ms.readyOutputId) return fail('Chưa có thành phẩm');
        const pr = PRODUCT_BY_ID[ms.readyOutputId];
        ms.readyOutputId = '';
        s.products[pr.id] = (s.products[pr.id] ?? 0) + 1;
        s.discoveredProducts[pr.id] = true;
        s.stats.productsCrafted += 1;
        s.starDust += 2;
        xpDelta = pr.xp;
        addXp(s, xpDelta);
        addMasteryPoints(s, 20);
        bumpQuest(s, 'craft_products', 1);
        messageVi = `Đã nhận ${pr.nameVi} (+${pr.xp} XP)`;
        break;
      }
      case 'fulfill_airship': {
        const cIdx = payload.crateIndex;
        if (cIdx === undefined || cIdx < 0 || cIdx >= s.airship.crates.length) return fail('Kiện hàng không hợp lệ');
        const crate = s.airship.crates[cIdx];
        if (crate.fulfilled) return fail('Kiện hàng đã giao');
        if (crate.itemKind === 'product') {
          if ((s.products[crate.itemId] ?? 0) < crate.quantity) return fail('Không đủ đặc sản');
          s.products[crate.itemId] -= crate.quantity;
        } else {
          if ((s.crops[crate.itemId] ?? 0) < crate.quantity) return fail('Không đủ nông sản');
          s.crops[crate.itemId] -= crate.quantity;
        }
        const totalAirshipBps = activePetBonuses(s).airshipBonusBps + globalAirshipDecorBonus(s);
        const goldReward = Math.floor((crate.rewardGold * (10000 + totalAirshipBps)) / 10000);
        crate.fulfilled = true;
        s.gold += goldReward;
        s.starDust += crate.rewardStarDust;
        addXp(s, crate.rewardXp);
        addMasteryPoints(s, 15);
        xpDelta = crate.rewardXp;
        bumpQuest(s, 'airship_crates', 1);
        messageVi = `Đã giao kiện #${cIdx + 1} (+${goldReward} Vàng)`;
        if (s.airship.crates.every((c) => c.fulfilled)) {
          const grandGold = Math.floor((s.airship.grandRewardGold * (10000 + totalAirshipBps)) / 10000);
          s.gold += grandGold;
          s.starDust += s.airship.grandRewardStarDust;
          s.gems += s.airship.grandRewardGems;
          addXp(s, s.airship.grandRewardXp);
          addMasteryPoints(s, 60);
          xpDelta += s.airship.grandRewardXp;
          s.stats.airshipsLaunched += 1;
          const nextSeq = s.airship.orderSeq + 1;
          s.airship = generateAirshipOrder(s.gardenSeed, nextSeq, s.unlockedTiers, s.machines);
          messageVi = `Khinh Khí Cầu cất cánh! Rương Lớn +${grandGold} Vàng!`;
        }
        break;
      }
      case 'sell_market': {
        const qty = Math.max(1, Math.floor(payload.quantity ?? 1));
        const itemId = (payload.itemId ?? '').trim();
        const kind = (payload.itemKind ?? '').trim().toLowerCase();
        if (kind === 'rare_crop' || itemId.includes(':') || payload.mutation) {
          let plantId = itemId;
          let mut = (payload.mutation ?? '').trim().toLowerCase() as SkygardenMutationTier;
          if (itemId.includes(':')) {
            const idx = itemId.indexOf(':');
            plantId = itemId.slice(0, idx);
            mut = itemId.slice(idx + 1) as SkygardenMutationTier;
          }
          const rareKey = `${plantId}:${mut}`;
          const spec = PLANT_BY_ID[plantId];
          if (!spec || (s.rareCrops[rareKey] ?? 0) < qty) return fail('Không đủ cây đột biến');
          const multBps = marketPriceMultBps(s.gardenSeed, s.marketEpoch, plantId);
          const unit = Math.max(1, Math.floor((Math.floor((spec.baseSell * mutationValueMultiplierBps(mut)) / 10000) * multBps) / 10000));
          s.rareCrops[rareKey] -= qty;
          s.gold += unit * qty;
          messageVi = `Bán ${qty}x ${spec.nameVi} đột biến (+${unit * qty} Vàng)`;
        } else if (kind === 'product' || (!kind && PRODUCT_BY_ID[itemId])) {
          const pr = PRODUCT_BY_ID[itemId];
          if (!pr || (s.products[itemId] ?? 0) < qty) return fail('Không đủ đặc sản');
          const multBps = marketPriceMultBps(s.gardenSeed, s.marketEpoch, itemId);
          const unit = Math.max(1, Math.floor((pr.baseSell * multBps) / 10000));
          s.products[itemId] -= qty;
          s.gold += unit * qty;
          messageVi = `Bán ${qty}x ${pr.nameVi} (+${unit * qty} Vàng)`;
        } else {
          const spec = PLANT_BY_ID[itemId];
          if (!spec || (s.crops[itemId] ?? 0) < qty) return fail('Không đủ nông sản');
          const multBps = marketPriceMultBps(s.gardenSeed, s.marketEpoch, itemId);
          const unit = Math.max(1, Math.floor((spec.baseSell * multBps) / 10000));
          s.crops[itemId] -= qty;
          s.gold += unit * qty;
          messageVi = `Bán ${qty}x ${spec.nameVi} (+${unit * qty} Vàng)`;
        }
        break;
      }
      case 'unlock_pet': {
        const pid = (payload.petId ?? '').trim();
        const spec = PET_BY_ID[pid];
        if (!spec) return fail('Linh thú không hợp lệ');
        const ps = s.pets[pid] ?? { petId: pid, unlocked: false, stage: 0 };
        if (ps.unlocked) return fail('Đã sở hữu linh thú này');
        if (s.gold < spec.unlockCost) return fail('Không đủ Vàng');
        s.gold -= spec.unlockCost;
        ps.unlocked = true;
        ps.stage = 1;
        s.pets[pid] = ps;
        s.activePetId = pid;
        xpDelta = 50;
        addXp(s, xpDelta);
        messageVi = `Đã nhận nuôi ${spec.nameVi}!`;
        break;
      }
      case 'evolve_pet': {
        const pid = (payload.petId ?? '').trim();
        const spec = PET_BY_ID[pid];
        const ps = s.pets[pid];
        if (!spec || !ps || !ps.unlocked) return fail('Chưa sở hữu linh thú');
        if (ps.stage >= SKYGARDEN_MAX_PET_STAGE) return fail('Đã tiến hóa tối đa');
        const cost = spec.evolveCosts[ps.stage - 1];
        if (s.gold < cost) return fail('Không đủ Vàng tiến hóa');
        s.gold -= cost;
        ps.stage += 1;
        xpDelta = 75 * ps.stage;
        addXp(s, xpDelta);
        messageVi = `${spec.nameVi} tiến hóa lên Cấp ${ps.stage}!`;
        break;
      }
      case 'equip_pet': {
        const pid = (payload.petId ?? '').trim();
        const spec = PET_BY_ID[pid];
        const ps = s.pets[pid];
        if (!spec || !ps || !ps.unlocked) return fail('Chưa sở hữu linh thú');
        s.activePetId = pid;
        messageVi = `Đã chọn ${spec.nameVi} canh giữ vườn`;
        break;
      }
      case 'claim_quest': {
        const q = s.dailyQuests.find((item) => item.id === (payload.questId ?? '').trim());
        if (!q) return fail('Nhiệm vụ không tồn tại');
        if (q.claimed) return fail('Đã nhận thưởng');
        if (q.progress < q.target) return fail('Chưa hoàn thành nhiệm vụ');
        q.claimed = true;
        s.gold += q.rewardGold;
        s.starDust += q.rewardStarDust;
        s.gems += q.rewardGems;
        xpDelta = 40;
        addXp(s, xpDelta);
        addMasteryPoints(s, 40);
        messageVi = `Nhận thưởng: ${q.labelVi}`;
        break;
      }
      case 'claim_almanac': {
        const mid = (payload.milestoneId ?? '').trim();
        const spec = MILESTONE_BY_ID[mid];
        if (!spec) return fail('Mốc sổ tay không tồn tại');
        if (s.claimedAlmanacMilestones[mid] || s.achievementsClaimed?.[mid]) return fail('Đã nhận mốc này');
        let count = 0;
        if (spec.kind === 'plants') count = Object.values(s.discoveredPlants).filter(Boolean).length;
        else if (spec.kind === 'hybrids') {
          count = Object.entries(s.discoveredPlants).filter(([id, ok]) => ok && PLANT_BY_ID[id]?.isHybrid).length;
        } else if (spec.kind === 'products') count = Object.values(s.discoveredProducts).filter(Boolean).length;
        else count = Object.values(s.discoveredMutations).filter(Boolean).length;
        if (count < spec.target) return fail('Chưa đủ số lượng khám phá');
        s.claimedAlmanacMilestones[mid] = true;
        if (!s.achievementsClaimed) s.achievementsClaimed = {};
        s.achievementsClaimed[mid] = true;
        s.gold += spec.rewardGold;
        s.starDust += spec.rewardStarDust;
        s.gems += spec.rewardGems;
        xpDelta = spec.rewardXp;
        addXp(s, xpDelta);
        addMasteryPoints(s, 50);
        messageVi = `Hoàn thành mốc Sổ Tay: ${spec.labelVi}!`;
        break;
      }
      default:
        return fail('Hành động không hợp lệ');
    }
  }

  s.actionSeq += 1;
  recordActionId(s, actId);
  enforceGardenInvariants(s);
  s.prosperityScore = computeProsperityScore(s);
  const goldDelta = s.gold - goldBefore;
  if (goldDelta > 0) s.stats.totalGoldEarned += goldDelta;
  return {
    ok: true,
    result: {
      actionType: actType,
      messageVi,
      goldDelta,
      starDustDelta: s.starDust - dustBefore,
      gemsDelta: s.gems - gemsBefore,
      xpDelta,
      ...(affectedPlots ? { affectedPlots } : {}),
      success,
    },
  };
}

export function buildNpcGarden(targetId: string, nowSec: number): SkygardenState | null {
  const spec = SKYGARDEN_NPC_NEIGHBORS.find((n) => n.targetId === targetId);
  if (!spec) return null;
  const g = createNewGarden(spec.targetId, spec.displayName, 'zen_garden', spec.seed, nowSec);
  g.level = spec.level;
  g.nextLevelXp = xpForNextLevel(spec.level);
  g.unlockedTiers = spec.unlockedTiers;
  g.gold = 1200 * spec.level;
  if (g.pets[spec.activePetId]) {
    g.pets[spec.activePetId].unlocked = true;
    g.pets[spec.activePetId].stage = spec.petStage;
    g.activePetId = spec.activePetId;
  }
  const epoch = floorDivInt(nowSec, SKYGARDEN_WEATHER_CYCLE_SEC);
  const slots = Math.min(SKYGARDEN_TOTAL_PLOTS, spec.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER);
  for (let i = 0; i < slots; i += 1) {
    const salt = (Math.imul((i + 1) >>> 0, 2027) ^ Math.imul(epoch >>> 0, 97)) >>> 0;
    const h = skyHash32(spec.seed >>> 0, salt);
    const pl = g.plots[i];
    pl.potId = spec.potId;
    pl.potLevel = spec.potLevel;
    const plantId = spec.plants[h % spec.plants.length];
    pl.plantId = plantId;
    pl.plantSeq = i + 1;
    g.discoveredPlants[plantId] = true;
    const stateRoll = (h >>> 8) % 100;
    if (stateRoll < 38) {
      pl.progress = SKYGARDEN_PROGRESS_MAX;
      pl.watered = true;
      if ((h >>> 16) % 100 < 22) pl.mutation = 'golden';
    } else if (stateRoll < 65) {
      pl.progress = 4500 + ((h >>> 12) % 3500);
      pl.watered = false;
      if ((h >>> 20) % 100 < 40) pl.pest = 'bug';
    } else {
      pl.progress = 6500 + ((h >>> 12) % 2500);
      pl.watered = true;
      if ((h >>> 20) % 100 < 20) pl.pest = 'crow';
    }
  }
  g.prosperityScore = computeProsperityScore(g);
  return g;
}

export function summarizeNeighbor(g: SkygardenState, isNpc: boolean, avatarSeed = ''): SkygardenNeighborSummary {
  let ripePlots = 0;
  let pestPlots = 0;
  let unwateredPlots = 0;
  const limit = Math.min(g.plots.length, g.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER);
  for (let i = 0; i < limit; i += 1) {
    const pl = g.plots[i];
    if (!pl.plantId) continue;
    if (pl.progress >= SKYGARDEN_PROGRESS_MAX && !pl.stealLocked) ripePlots += 1;
    if (pl.pest !== 'none') pestPlots += 1;
    if (!pl.watered && pl.progress < SKYGARDEN_PROGRESS_MAX) unwateredPlots += 1;
  }
  return {
    targetId: g.ownerId,
    displayName: g.ownerName,
    isNpc,
    avatarSeed,
    level: g.level,
    unlockedTiers: g.unlockedTiers,
    prosperityScore: g.prosperityScore,
    ripePlots,
    pestPlots,
    unwateredPlots,
    activePetId: g.activePetId,
  };
}

export function interactNeighborLocal(
  visitor: SkygardenState,
  target: SkygardenState,
  payload: SkygardenNeighborInteractPayload,
  nowSec: number,
): { ok: true; result: SkygardenNeighborInteractResult } | { ok: false; error: string } {
  if (visitor.ownerId === target.ownerId) return { ok: false, error: 'Không thể tự tương tác vườn mình' };
  advanceGarden(visitor, visitor.lastTickSec, nowSec);
  advanceGarden(target, target.lastTickSec, nowSec);
  const actId = (payload.actionId ?? '').trim();
  if (actId && visitor.appliedActionIds.includes(actId)) {
    return {
      ok: true,
      result: { deduplicated: true, action: payload.action, plotIndex: payload.plotIndex, success: true, messageVi: 'Đã ghi nhận trước đó' },
    };
  }
  const pl = getUnlockedPlot(target, payload.plotIndex);
  if (!pl || !pl.plantId) return { ok: false, error: 'Ô này chưa có cây' };

  const res: SkygardenNeighborInteractResult = { action: payload.action, plotIndex: payload.plotIndex, success: false, messageVi: '' };
  if (payload.action === 'water') {
    if (pl.watered || pl.progress >= SKYGARDEN_PROGRESS_MAX) return { ok: false, error: 'Ô đã được tưới' };
    pl.watered = true;
    visitor.gold += 25;
    visitor.starDust += 1;
    addXp(visitor, 10);
    visitor.stats.neighborsHelped += 1;
    bumpQuest(visitor, 'water_plots', 1);
    bumpQuest(visitor, 'help_or_pest', 1);
    res.success = true;
    res.goldEarned = 25;
    res.starDustEarned = 1;
    res.xpEarned = 10;
    res.messageVi = `Đã tưới nước giúp ${target.ownerName} (+25 Vàng, +1 Bụi Sao)`;
  } else if (payload.action === 'clear_pest') {
    if (pl.pest === 'none') return { ok: false, error: 'Ô không có sâu hại' };
    const pet = activePetBonuses(visitor);
    const gold = pet.pestRewardBps > 0 ? Math.floor((45 * (10000 + pet.pestRewardBps)) / 10000) : 45;
    pl.pest = 'none';
    visitor.gold += gold;
    visitor.starDust += 2;
    addXp(visitor, 15);
    visitor.stats.neighborsHelped += 1;
    visitor.stats.pestsCleared += 1;
    bumpQuest(visitor, 'help_or_pest', 1);
    res.success = true;
    res.goldEarned = gold;
    res.starDustEarned = 2;
    res.xpEarned = 15;
    res.messageVi = `Đã bắt sâu giúp ${target.ownerName} (+${gold} Vàng, +2 Bụi Sao)`;
  } else {
    if (pl.progress < SKYGARDEN_PROGRESS_MAX) return { ok: false, error: 'Cây chưa chín' };
    if (pl.stealLocked) return { ok: false, error: 'Ô này đã bị khóa chống trộm lượt này' };
    pl.stealLocked = true;
    const potMods = plotModifiers(pl);
    const targetPet = activePetBonuses(target);
    const totalDef = Math.min(8500, potMods.stealDefBps + targetPet.stealDefBps);
    const salt =
      (Math.imul((payload.plotIndex + 1) >>> 0, 4099) ^
        Math.imul(pl.plantSeq >>> 0, 131) ^
        Math.imul((visitor.actionSeq + 1) >>> 0, 8191)) >>>
      0;
    const roll = skyHash32(((target.gardenSeed >>> 0) ^ (visitor.gardenSeed >>> 0)) >>> 0, salt) % 10000;
    if (roll < totalDef) {
      res.caught = true;
      res.messageVi = `Linh thú nhà ${target.ownerName} đã chặn pha hái trộm!`;
    } else {
      const spec = PLANT_BY_ID[pl.plantId];
      pl.stolenCount += 1;
      visitor.crops[spec.id] = (visitor.crops[spec.id] ?? 0) + 1;
      visitor.discoveredPlants[spec.id] = true;
      const goldBonus = Math.floor(spec.baseSell / 3);
      visitor.gold += goldBonus;
      addXp(visitor, 12);
      visitor.stats.stealsSucceeded += 1;
      res.success = true;
      res.stolenItemId = spec.id;
      res.goldEarned = goldBonus;
      res.xpEarned = 12;
      res.messageVi = `Hái trộm thành công 1x ${spec.nameVi} (+${goldBonus} Vàng)!`;
    }
  }
  visitor.actionSeq += 1;
  recordActionId(visitor, actId);
  enforceGardenInvariants(visitor);
  enforceGardenInvariants(target);
  visitor.prosperityScore = computeProsperityScore(visitor);
  target.prosperityScore = computeProsperityScore(target);
  return { ok: true, result: res };
}
