import { useState } from 'react';
import {
  PLANT_BY_ID,
  POT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_GEMS,
  SKYGARDEN_MACHINES,
  SKYGARDEN_MILESTONES,
  SKYGARDEN_PETS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_POTS,
  SKYGARDEN_PRODUCTS,
  enhancePotCost,
  enhanceSuccessBps,
} from './skygardenCatalog';
import { marketPriceMultBps } from './skygardenEngine';
import type {
  SkygardenActionPayload,
  SkygardenNeighborSummary,
  SkygardenPlotState,
  SkygardenState,
} from './skygardenTypes';

export type SkygardenDrawerTab =
  | 'plot'
  | 'shop'
  | 'hybrid'
  | 'craft'
  | 'airship'
  | 'social'
  | 'almanac';

export interface SkygardenDrawersProps {
  tab: SkygardenDrawerTab;
  garden: SkygardenState;
  selectedPlot: SkygardenPlotState;
  neighbors: SkygardenNeighborSummary[];
  visitingNeighbor: SkygardenState | null;
  onAction: (payload: SkygardenActionPayload) => void;
  onVisitNeighbor: (targetId: string) => void;
  onLeaveNeighbor: () => void;
  onNeighborInteract: (action: 'water' | 'clear_pest' | 'steal', plotIndex: number) => void;
}

export function SkygardenDrawers({
  tab,
  garden,
  selectedPlot,
  neighbors,
  visitingNeighbor,
  onAction,
  onVisitNeighbor,
  onLeaveNeighbor,
  onNeighborInteract,
}: SkygardenDrawersProps) {
  const [shopSub, setShopSub] = useState<'seeds' | 'pots' | 'gems'>('seeds');
  const [parentA, setParentA] = useState<string>('sunflower');
  const [parentB, setParentB] = useState<string>('sun_rose');

  if (tab === 'plot') {
    const potSpec = selectedPlot.potId ? POT_BY_ID[selectedPlot.potId] : null;
    const plantSpec = selectedPlot.plantId ? PLANT_BY_ID[selectedPlot.plantId] : null;
    const cost = potSpec ? enhancePotCost(potSpec.tier, selectedPlot.potLevel) : null;
    const chancePct = Math.round(enhanceSuccessBps(selectedPlot.potLevel, selectedPlot.potPityBps) / 100);
    const availableSeeds = SKYGARDEN_PLANTS.filter(
      (p) => (garden.seeds[p.id] ?? 0) > 0 || (!p.isHybrid && p.tier < garden.unlockedTiers),
    ).slice(0, 12);

    return (
      <div className="sg-drawer-body">
        <div className="sg-drawer-head">
          <strong>{`Ô #${selectedPlot.plotIndex + 1} (Tầng ${Math.floor(selectedPlot.plotIndex / 8) + 1})`}</strong>
          <span className="sg-muted">
            {potSpec ? `${potSpec.nameVi} +${selectedPlot.potLevel}` : 'Chưa có chậu'}
          </span>
        </div>

        <div className="sg-action-grid">
          {!selectedPlot.potId && (
            <button
              type="button"
              className="sg-btn sg-btn--primary"
              onClick={() => onAction({ type: 'place_pot', plotIndex: selectedPlot.plotIndex, potId: 'terracotta' })}
            >
              Đặt Chậu Đất Nung (80V)
            </button>
          )}
          {selectedPlot.plantId && selectedPlot.progress >= 10000 && (
            <button
              type="button"
              className="sg-btn sg-btn--success"
              onClick={() => onAction({ type: 'harvest', plotIndex: selectedPlot.plotIndex })}
            >
              {`Thu hoạch ${plantSpec?.nameVi ?? ''}`}
            </button>
          )}
          {selectedPlot.plantId && !selectedPlot.watered && selectedPlot.progress < 10000 && (
            <button
              type="button"
              className="sg-btn sg-btn--sky"
              onClick={() => onAction({ type: 'water', plotIndex: selectedPlot.plotIndex })}
            >
              Tưới nước (+20% tốc độ)
            </button>
          )}
          {selectedPlot.pest !== 'none' && (
            <button
              type="button"
              className="sg-btn sg-btn--danger"
              onClick={() => onAction({ type: 'clear_pest', plotIndex: selectedPlot.plotIndex })}
            >
              {selectedPlot.pest === 'crow' ? 'Đuổi Quạ (+40V)' : 'Bắt Sâu (+25V)'}
            </button>
          )}
          {potSpec && selectedPlot.potLevel < 10 && cost && (
            <button
              type="button"
              className="sg-btn sg-btn--accent"
              onClick={() => onAction({ type: 'enhance_pot', plotIndex: selectedPlot.plotIndex })}
            >
              {`Cường hóa +${selectedPlot.potLevel + 1} (${cost.gold}V, ${cost.starDust} Bụi · ${chancePct}%)`}
            </button>
          )}
        </div>

        {selectedPlot.potId && !selectedPlot.plantId && (
          <div className="sg-sub-section">
            <div className="sg-sub-title">Gieo hạt ngay vào ô này</div>
            <div className="sg-chip-wrap">
              {availableSeeds.map((p) => {
                const owned = garden.seeds[p.id] ?? 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="sg-mini-chip"
                    onClick={() => onAction({ type: 'plant', plotIndex: selectedPlot.plotIndex, plantId: p.id })}
                  >
                    <span>{p.nameVi}</span>
                    <small>{owned > 0 ? `Kho: ${owned}` : `${p.seedCost}V`}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selectedPlot.potId && (
          <div className="sg-sub-section">
            <div className="sg-sub-title">Khảm Ngọc nguyên tố</div>
            <div className="sg-chip-wrap">
              {SKYGARDEN_GEMS.map((gem) => (
                <button
                  key={gem.id}
                  type="button"
                  className={selectedPlot.gemId === gem.id ? 'sg-mini-chip sg-mini-chip--active' : 'sg-mini-chip'}
                  onClick={() => onAction({ type: 'inlay_gem', plotIndex: selectedPlot.plotIndex, gemId: gem.id })}
                >
                  <span>{gem.nameVi}</span>
                  <small>{`${gem.costGold}V`}</small>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (tab === 'shop') {
    return (
      <div className="sg-drawer-body">
        <div className="sg-sub-tabs">
          <button type="button" className={shopSub === 'seeds' ? 'sg-pill sg-pill--active' : 'sg-pill'} onClick={() => setShopSub('seeds')}>
            Hạt giống (24)
          </button>
          <button type="button" className={shopSub === 'pots' ? 'sg-pill sg-pill--active' : 'sg-pill'} onClick={() => setShopSub('pots')}>
            Chậu phép (12)
          </button>
          <button type="button" className={shopSub === 'gems' ? 'sg-pill sg-pill--active' : 'sg-pill'} onClick={() => setShopSub('gems')}>
            Ngọc (4)
          </button>
        </div>

        <div className="sg-list">
          {shopSub === 'seeds' &&
            SKYGARDEN_PLANTS.map((p) => {
              const locked = p.isHybrid ? !garden.discoveredPlants[p.id] : p.tier >= garden.unlockedTiers;
              return (
                <div key={p.id} className="sg-list-row">
                  <div className="sg-list-main">
                    <strong>{`${p.nameVi}${p.isHybrid ? ' (Lai)' : ''}`}</strong>
                    <span className="sg-muted">{`Tầng ${p.tier + 1} · ${p.growthSec}s · Bán ${p.baseSell}V · Kho hạt: ${garden.seeds[p.id] ?? 0}`}</span>
                  </div>
                  <button
                    type="button"
                    disabled={locked}
                    className="sg-btn sg-btn--primary"
                    onClick={() => onAction({ type: 'buy_item', itemKind: 'seed', itemId: p.id, quantity: 1 })}
                  >
                    {locked ? 'Khóa' : `${p.seedCost}V`}
                  </button>
                </div>
              );
            })}

          {shopSub === 'pots' &&
            SKYGARDEN_POTS.map((pot) => (
              <div key={pot.id} className="sg-list-row">
                <div className="sg-list-main">
                  <strong>{`${pot.nameVi} (Bậc ${pot.tier})`}</strong>
                  <span className="sg-muted">{`Tốc +${pot.speedBps / 100}% · Đột biến +${pot.mutBps / 100}% · Kho: ${garden.sparePots[pot.id] ?? 0}`}</span>
                </div>
                <div className="sg-row-btns">
                  <button
                    type="button"
                    className="sg-btn sg-btn--sky"
                    onClick={() => onAction({ type: 'place_pot', plotIndex: selectedPlot.plotIndex, potId: pot.id })}
                  >
                    Đặt ô #{selectedPlot.plotIndex + 1}
                  </button>
                  <button
                    type="button"
                    className="sg-btn sg-btn--primary"
                    onClick={() => onAction({ type: 'buy_item', itemKind: 'pot', itemId: pot.id, quantity: 1 })}
                  >
                    {`${pot.cost}V`}
                  </button>
                </div>
              </div>
            ))}

          {shopSub === 'gems' &&
            SKYGARDEN_GEMS.map((gem) => (
              <div key={gem.id} className="sg-list-row">
                <div className="sg-list-main">
                  <strong>{gem.nameVi}</strong>
                  <span className="sg-muted">{`Kho: ${garden.gemsBag[gem.id] ?? 0} · ${gem.costGold}V hoặc ${gem.costGems} Ngọc`}</span>
                </div>
                <button
                  type="button"
                  className="sg-btn sg-btn--accent"
                  onClick={() => onAction({ type: 'buy_item', itemKind: 'gem', itemId: gem.id, quantity: 1 })}
                >
                  Mua
                </button>
              </div>
            ))}
        </div>
      </div>
    );
  }

  if (tab === 'hybrid') {
    const hybrids = SKYGARDEN_PLANTS.filter((p) => p.isHybrid);
    const bench = garden.hybridBench;
    return (
      <div className="sg-drawer-body">
        <div className="sg-drawer-head">
          <strong>Bàn Lai Tạo 8 Giống Bí Mật</strong>
          <span className="sg-muted">
            {bench.readyHybridId
              ? `Sẵn sàng: ${PLANT_BY_ID[bench.readyHybridId]?.nameVi}`
              : bench.activeHybridId
                ? `Đang lai (${bench.remainingSec}s)...`
                : 'Chọn công thức bên dưới'}
          </span>
        </div>

        {bench.readyHybridId && (
          <button type="button" className="sg-btn sg-btn--success" onClick={() => onAction({ type: 'collect_hybrid' })}>
            {`Nhận 2x hạt ${PLANT_BY_ID[bench.readyHybridId]?.nameVi}`}
          </button>
        )}

        <div className="sg-list">
          {hybrids.map((h) => {
            const a = h.parentA ?? '';
            const b = h.parentB ?? '';
            const haveA = garden.crops[a] ?? 0;
            const haveB = garden.crops[b] ?? 0;
            const ready = haveA >= 1 && haveB >= 1 && !bench.activeHybridId && !bench.readyHybridId;
            return (
              <div key={h.id} className="sg-list-row">
                <div className="sg-list-main">
                  <strong>{h.nameVi}</strong>
                  <span className="sg-muted">
                    {`${PLANT_BY_ID[a]?.nameVi} (${haveA}/1) + ${PLANT_BY_ID[b]?.nameVi} (${haveB}/1)`}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!ready}
                  className="sg-btn sg-btn--primary"
                  onClick={() => {
                    setParentA(a);
                    setParentB(b);
                    onAction({ type: 'start_hybrid', parentA: a, parentB: b });
                  }}
                >
                  Lai tạo
                </button>
              </div>
            );
          })}
        </div>
        <div className="sg-muted">{`Cặp gần nhất: ${PLANT_BY_ID[parentA]?.nameVi ?? parentA} + ${PLANT_BY_ID[parentB]?.nameVi ?? parentB}`}</div>
      </div>
    );
  }

  if (tab === 'craft') {
    return (
      <div className="sg-drawer-body">
        <div className="sg-drawer-head">
          <strong>Xưởng Chế Biến (6 Máy · 18 Đặc Sản)</strong>
        </div>
        <div className="sg-list">
          {SKYGARDEN_MACHINES.map((m) => {
            const ms = garden.machines[m.id];
            const recipes = SKYGARDEN_PRODUCTS.filter((pr) => pr.machineId === m.id);
            return (
              <div key={m.id} className="sg-card-block">
                <div className="sg-list-row">
                  <div className="sg-list-main">
                    <strong>{m.nameVi}</strong>
                    <span className="sg-muted">
                      {!ms?.owned
                        ? `Chưa mở · ${m.cost}V`
                        : ms.readyOutputId
                          ? `Xong: ${PRODUCT_BY_ID[ms.readyOutputId]?.nameVi}`
                          : ms.activeRecipeId
                            ? `Đang chế (${ms.remainingSec}s)...`
                            : 'Sẵn sàng chế biến'}
                    </span>
                  </div>
                  {!ms?.owned ? (
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary"
                      onClick={() => onAction({ type: 'buy_machine', machineId: m.id })}
                    >
                      {`Mua ${m.cost}V`}
                    </button>
                  ) : ms.readyOutputId ? (
                    <button
                      type="button"
                      className="sg-btn sg-btn--success"
                      onClick={() => onAction({ type: 'collect_craft', machineId: m.id })}
                    >
                      Nhận
                    </button>
                  ) : null}
                </div>
                {ms?.owned && (
                  <div className="sg-chip-wrap">
                    {recipes.map((pr) => {
                      const canCraft =
                        !ms.activeRecipeId &&
                        !ms.readyOutputId &&
                        Object.entries(pr.ingredients).every(([cid, qty]) => (garden.crops[cid] ?? 0) >= qty);
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          disabled={!canCraft}
                          className="sg-mini-chip"
                          onClick={() => onAction({ type: 'start_craft', recipeId: pr.id })}
                        >
                          <span>{pr.nameVi}</span>
                          <small>{`${pr.baseSell}V · Kho ${garden.products[pr.id] ?? 0}`}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (tab === 'airship') {
    const sellableCrops = Object.entries(garden.crops).filter(([, qty]) => qty > 0);
    const sellableProducts = Object.entries(garden.products).filter(([, qty]) => qty > 0);
    const sellableRares = Object.entries(garden.rareCrops).filter(([, qty]) => qty > 0);
    return (
      <div className="sg-drawer-body">
        <div className="sg-drawer-head">
          <strong>{`Khinh Khí Cầu #${garden.airship.orderSeq}`}</strong>
          <span className="sg-muted">{`Rương lớn: +${garden.airship.grandRewardGold}V +${garden.airship.grandRewardGems} Ngọc`}</span>
        </div>
        <div className="sg-list">
          {garden.airship.crates.map((crate) => {
            const name =
              crate.itemKind === 'product'
                ? PRODUCT_BY_ID[crate.itemId]?.nameVi ?? crate.itemId
                : PLANT_BY_ID[crate.itemId]?.nameVi ?? crate.itemId;
            const have =
              crate.itemKind === 'product'
                ? garden.products[crate.itemId] ?? 0
                : garden.crops[crate.itemId] ?? 0;
            return (
              <div key={crate.crateIndex} className="sg-list-row">
                <div className="sg-list-main">
                  <strong>{`${name} (${have}/${crate.quantity})`}</strong>
                  <span className="sg-muted">{`Thưởng +${crate.rewardGold}V, +${crate.rewardStarDust} Bụi`}</span>
                </div>
                <button
                  type="button"
                  disabled={crate.fulfilled || have < crate.quantity}
                  className={crate.fulfilled ? 'sg-btn sg-btn--muted' : 'sg-btn sg-btn--success'}
                  onClick={() => onAction({ type: 'fulfill_airship', crateIndex: crate.crateIndex })}
                >
                  {crate.fulfilled ? 'Đã giao' : 'Giao kiện'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="sg-sub-section">
          <div className="sg-sub-title">Chợ Trời Động (giá thay đổi mỗi 5 phút)</div>
          {sellableCrops.length === 0 && sellableProducts.length === 0 && sellableRares.length === 0 ? (
            <div className="sg-muted">Kho nông sản & đặc sản đang trống. Hãy thu hoạch để bán!</div>
          ) : (
            <div className="sg-list">
              {sellableRares.map(([key, qty]) => {
                const [plantId, mut] = key.split(':');
                const mult = Math.round(marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, plantId) / 100);
                return (
                  <div key={key} className="sg-list-row">
                    <div className="sg-list-main">
                      <strong>{`${PLANT_BY_ID[plantId]?.nameVi ?? plantId} (${mut}) x${qty}`}</strong>
                      <span className="sg-muted">{`Tỷ giá chợ: ${mult}%`}</span>
                    </div>
                    <button
                      type="button"
                      className="sg-btn sg-btn--accent"
                      onClick={() => onAction({ type: 'sell_market', itemKind: 'rare_crop', itemId: key, quantity: 1 })}
                    >
                      Bán 1
                    </button>
                  </div>
                );
              })}
              {sellableCrops.map(([id, qty]) => {
                const spec = PLANT_BY_ID[id];
                const mult = marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, id);
                const price = spec ? Math.max(1, Math.floor((spec.baseSell * mult) / 10000)) : 10;
                return (
                  <div key={id} className="sg-list-row">
                    <div className="sg-list-main">
                      <strong>{`${spec?.nameVi ?? id} x${qty}`}</strong>
                      <span className="sg-muted">{`Giá: ${price}V (${Math.round(mult / 100)}%)`}</span>
                    </div>
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary"
                      onClick={() => onAction({ type: 'sell_market', itemKind: 'crop', itemId: id, quantity: qty })}
                    >
                      {`Bán hết (+${price * qty}V)`}
                    </button>
                  </div>
                );
              })}
              {sellableProducts.map(([id, qty]) => {
                const spec = PRODUCT_BY_ID[id];
                const mult = marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, id);
                const price = spec ? Math.max(1, Math.floor((spec.baseSell * mult) / 10000)) : 50;
                return (
                  <div key={id} className="sg-list-row">
                    <div className="sg-list-main">
                      <strong>{`${spec?.nameVi ?? id} x${qty}`}</strong>
                      <span className="sg-muted">{`Giá: ${price}V (${Math.round(mult / 100)}%)`}</span>
                    </div>
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary"
                      onClick={() => onAction({ type: 'sell_market', itemKind: 'product', itemId: id, quantity: qty })}
                    >
                      {`Bán hết (+${price * qty}V)`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'social') {
    return (
      <div className="sg-drawer-body">
        {visitingNeighbor ? (
          <div className="sg-sub-section">
            <div className="sg-drawer-head">
              <strong>{`Đang thăm: ${visitingNeighbor.ownerName}`}</strong>
              <button type="button" className="sg-btn sg-btn--muted" onClick={onLeaveNeighbor}>
                Về vườn mình
              </button>
            </div>
            <div className="sg-action-grid">
              <button
                type="button"
                className="sg-btn sg-btn--sky"
                onClick={() => onNeighborInteract('water', selectedPlot.plotIndex)}
              >
                Tưới giúp ô #{selectedPlot.plotIndex + 1} (+25V)
              </button>
              <button
                type="button"
                className="sg-btn sg-btn--success"
                onClick={() => onNeighborInteract('clear_pest', selectedPlot.plotIndex)}
              >
                Bắt sâu ô #{selectedPlot.plotIndex + 1} (+45V)
              </button>
              <button
                type="button"
                className="sg-btn sg-btn--danger"
                onClick={() => onNeighborInteract('steal', selectedPlot.plotIndex)}
              >
                Hái trộm ô #{selectedPlot.plotIndex + 1}
              </button>
            </div>
          </div>
        ) : (
          <div className="sg-sub-section">
            <div className="sg-sub-title">Hàng Xóm Tầng Mây</div>
            <div className="sg-list">
              {neighbors.map((nb) => (
                <div key={nb.targetId} className="sg-list-row">
                  <div className="sg-list-main">
                    <strong>{`${nb.displayName}${nb.isNpc ? ' (NPC)' : ''}`}</strong>
                    <span className="sg-muted">{`Lv.${nb.level} · Chín: ${nb.ripePlots} · Sâu: ${nb.pestPlots} · Khô: ${nb.unwateredPlots}`}</span>
                  </div>
                  <button type="button" className="sg-btn sg-btn--sky" onClick={() => onVisitNeighbor(nb.targetId)}>
                    Ghé thăm
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="sg-sub-section">
          <div className="sg-sub-title">4 Linh Thú Canh Vườn</div>
          <div className="sg-list">
            {SKYGARDEN_PETS.map((pet) => {
              const ps = garden.pets[pet.id];
              const equipped = garden.activePetId === pet.id;
              return (
                <div key={pet.id} className="sg-list-row">
                  <div className="sg-list-main">
                    <strong>{`${pet.nameVi}${ps?.unlocked ? ` (Cấp ${ps.stage})` : ''}`}</strong>
                    <span className="sg-muted">{equipped ? 'Đang canh giữ vườn' : ps?.unlocked ? 'Đã sở hữu' : `Mở khóa: ${pet.unlockCost}V`}</span>
                  </div>
                  <div className="sg-row-btns">
                    {!ps?.unlocked ? (
                      <button type="button" className="sg-btn sg-btn--primary" onClick={() => onAction({ type: 'unlock_pet', petId: pet.id })}>
                        {`${pet.unlockCost}V`}
                      </button>
                    ) : (
                      <>
                        {!equipped && (
                          <button type="button" className="sg-btn sg-btn--sky" onClick={() => onAction({ type: 'equip_pet', petId: pet.id })}>
                            Chọn
                          </button>
                        )}
                        {ps.stage < 3 && (
                          <button type="button" className="sg-btn sg-btn--accent" onClick={() => onAction({ type: 'evolve_pet', petId: pet.id })}>
                            {`Tiến hóa (${pet.evolveCosts[ps.stage - 1]}V)`}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Almanac & Daily Quests
  return (
    <div className="sg-drawer-body">
      <div className="sg-sub-section">
        <div className="sg-sub-title">Nhiệm Vụ Hằng Ngày</div>
        <div className="sg-list">
          {garden.dailyQuests.map((q) => (
            <div key={q.id} className="sg-list-row">
              <div className="sg-list-main">
                <strong>{q.labelVi}</strong>
                <span className="sg-muted">{`${q.progress}/${q.target} · +${q.rewardGold}V +${q.rewardStarDust} Bụi`}</span>
              </div>
              <button
                type="button"
                disabled={q.claimed || q.progress < q.target}
                className={q.claimed ? 'sg-btn sg-btn--muted' : 'sg-btn sg-btn--success'}
                onClick={() => onAction({ type: 'claim_quest', questId: q.id })}
              >
                {q.claimed ? 'Đã nhận' : 'Nhận'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="sg-sub-section">
        <div className="sg-sub-title">Mốc Sổ Tay Bách Khoa</div>
        <div className="sg-list">
          {SKYGARDEN_MILESTONES.map((ms) => {
            const claimed = Boolean(garden.claimedAlmanacMilestones[ms.id]);
            return (
              <div key={ms.id} className="sg-list-row">
                <div className="sg-list-main">
                  <strong>{ms.labelVi}</strong>
                  <span className="sg-muted">{`+${ms.rewardGold}V · +${ms.rewardGems} Ngọc`}</span>
                </div>
                <button
                  type="button"
                  disabled={claimed}
                  className={claimed ? 'sg-btn sg-btn--muted' : 'sg-btn sg-btn--accent'}
                  onClick={() => onAction({ type: 'claim_almanac', milestoneId: ms.id })}
                >
                  {claimed ? 'Đã nhận' : 'Nhận mốc'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
