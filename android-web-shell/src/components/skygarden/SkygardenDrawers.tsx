import { useState } from 'react';
import {
  GEM_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_GEMS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_POTS,
  SKYGARDEN_TOOL_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
  enhancePotCost,
  enhanceSuccessBps,
} from './skygardenCatalog';
import { SkygardenPlotBadge, SkygardenSprite } from './SkygardenSprite';
import {
  SkygardenAirshipTab,
  SkygardenAlmanacTab,
  SkygardenSocialTab,
} from './SkygardenSocialMarketTabs';
import { SkygardenCraftTab, SkygardenHybridTab } from './SkygardenWorkshopHybridTabs';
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
  const [activeParentSlot, setActiveParentSlot] = useState<'A' | 'B'>('A');

  if (tab === 'plot') {
    const potSpec = selectedPlot.potId ? POT_BY_ID[selectedPlot.potId] : null;
    const plantSpec = selectedPlot.plantId ? PLANT_BY_ID[selectedPlot.plantId] : null;
    const gemSpec = selectedPlot.gemId ? GEM_BY_ID[selectedPlot.gemId] : null;
    const cost = potSpec ? enhancePotCost(potSpec.tier, selectedPlot.potLevel) : null;
    const chancePct = Math.round(
      enhanceSuccessBps(selectedPlot.potLevel, selectedPlot.potPityBps) / 100,
    );
    const pct = Math.min(100, Math.floor(selectedPlot.progress / 100));
    const availableSeeds = SKYGARDEN_PLANTS.filter(
      (p) => (garden.seeds[p.id] ?? 0) > 0 || (!p.isHybrid && p.tier < garden.unlockedTiers),
    ).slice(0, 12);

    return (
      <div className="sg-drawer-body">
        <div className="sg-inspector-card">
          <SkygardenPlotBadge
            potId={selectedPlot.potId}
            potLevel={selectedPlot.potLevel}
            plantId={selectedPlot.plantId}
            progress={selectedPlot.progress}
            mutation={selectedPlot.mutation}
            gemId={selectedPlot.gemId}
            pest={selectedPlot.pest}
            size={68}
          />
          <div className="sg-inspector-info">
            <strong>
              {`Ô #${selectedPlot.plotIndex + 1} · Tầng ${Math.floor(selectedPlot.plotIndex / 8) + 1}`}
            </strong>
            <span className="sg-muted">
              {potSpec ? `${potSpec.nameVi} +${selectedPlot.potLevel}` : 'Chưa đặt chậu phép'}
            </span>
            {plantSpec ? (
              <div className="sg-inspector-status">
                <span>{`${plantSpec.nameVi} (${pct}%)`}</span>
                {selectedPlot.mutation !== 'none' && (
                  <span className="sg-mut-pill">{selectedPlot.mutation}</span>
                )}
              </div>
            ) : (
              <span className="sg-muted">
                {potSpec ? 'Chậu trống - chọn hạt giống bên dưới để gieo!' : 'Đặt chậu để bắt đầu trồng hoa.'}
              </span>
            )}
            {gemSpec && (
              <span className="sg-muted">{`Đang khảm: ${gemSpec.nameVi} (${gemSpec.buffLabelVi})`}</span>
            )}
          </div>
        </div>

        <div className="sg-action-grid">
          {!selectedPlot.potId && (
            <button
              type="button"
              className="sg-btn sg-btn--primary sg-icon-btn"
              onClick={() =>
                onAction({ type: 'place_pot', plotIndex: selectedPlot.plotIndex, potId: 'terracotta' })
              }
            >
              <SkygardenSprite coord={POT_BY_ID.terracotta.sprite} size={22} alt="Chậu Đất Nung" />
              <span>Đặt Chậu Đất Nung (80V)</span>
            </button>
          )}
          {selectedPlot.plantId && selectedPlot.progress >= 10000 && (
            <button
              type="button"
              className="sg-btn sg-btn--success sg-icon-btn"
              onClick={() => onAction({ type: 'harvest', plotIndex: selectedPlot.plotIndex })}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_harvest} size={22} alt="Thu hoạch" />
              <span>{`Thu hoạch ${plantSpec?.nameVi ?? ''}`}</span>
            </button>
          )}
          {selectedPlot.plantId && !selectedPlot.watered && selectedPlot.progress < 10000 && (
            <button
              type="button"
              className="sg-btn sg-btn--sky sg-icon-btn"
              onClick={() => onAction({ type: 'water', plotIndex: selectedPlot.plotIndex })}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_water} size={22} alt="Tưới nước" />
              <span>Tưới nước (+20% tốc)</span>
            </button>
          )}
          {selectedPlot.pest !== 'none' && (
            <button
              type="button"
              className="sg-btn sg-btn--danger sg-icon-btn"
              onClick={() => onAction({ type: 'clear_pest', plotIndex: selectedPlot.plotIndex })}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_pest_net} size={22} alt="Bắt sâu" />
              <span>{selectedPlot.pest === 'crow' ? 'Đuổi Quạ (+40V)' : 'Bắt Sâu (+25V)'}</span>
            </button>
          )}
          {potSpec && selectedPlot.potLevel < 10 && cost && (
            <button
              type="button"
              className="sg-btn sg-btn--accent sg-icon-btn"
              onClick={() => onAction({ type: 'enhance_pot', plotIndex: selectedPlot.plotIndex })}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_enhance} size={22} alt="Cường hóa" />
              <span>{`Cường hóa +${selectedPlot.potLevel + 1} (${cost.gold}V · ${chancePct}%)`}</span>
            </button>
          )}
        </div>

        {selectedPlot.potId && !selectedPlot.plantId && (
          <div className="sg-sub-section">
            <div className="sg-sub-title">Gieo hạt ngay vào ô này</div>
            <div className="sg-seed-quick-grid">
              {availableSeeds.map((p) => {
                const owned = garden.seeds[p.id] ?? 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="sg-seed-quick-card"
                    onClick={() =>
                      onAction({ type: 'plant', plotIndex: selectedPlot.plotIndex, plantId: p.id })
                    }
                  >
                    <SkygardenSprite coord={p.sprite} size={42} alt={p.nameVi} />
                    <span className="sg-seed-quick-name">{p.nameVi}</span>
                    <small className="sg-seed-quick-meta">
                      {owned > 0 ? `Kho: ${owned}` : `${p.seedCost}V`}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selectedPlot.potId && (
          <div className="sg-sub-section">
            <div className="sg-sub-title">Khảm Ngọc Nguyên Tố</div>
            <div className="sg-gem-grid">
              {SKYGARDEN_GEMS.map((gem) => {
                const active = selectedPlot.gemId === gem.id;
                const bagCount = garden.gemsBag[gem.id] ?? 0;
                return (
                  <button
                    key={gem.id}
                    type="button"
                    className={active ? 'sg-gem-card sg-gem-card--active' : 'sg-gem-card'}
                    onClick={() =>
                      onAction({ type: 'inlay_gem', plotIndex: selectedPlot.plotIndex, gemId: gem.id })
                    }
                  >
                    <SkygardenSprite coord={gem.sprite} size={38} alt={gem.nameVi} />
                    <div className="sg-item-card-info">
                      <strong className="sg-item-title">{gem.nameVi}</strong>
                      <span className="sg-muted">{gem.buffLabelVi}</span>
                      <small className="sg-gem-cost">
                        {active ? 'Đang khảm' : bagCount > 0 ? `Túi: ${bagCount}` : `${gem.costGold}V`}
                      </small>
                    </div>
                  </button>
                );
              })}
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
          <button
            type="button"
            className={shopSub === 'seeds' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setShopSub('seeds')}
          >
            <SkygardenSprite coord={PLANT_BY_ID.sunflower.sprite} size={18} />
            <span>Hạt giống (24)</span>
          </button>
          <button
            type="button"
            className={shopSub === 'pots' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setShopSub('pots')}
          >
            <SkygardenSprite coord={POT_BY_ID.terracotta.sprite} size={18} />
            <span>Chậu phép (12)</span>
          </button>
          <button
            type="button"
            className={shopSub === 'gems' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setShopSub('gems')}
          >
            <SkygardenSprite coord={SKYGARDEN_GEMS[0].sprite} size={18} />
            <span>Ngọc (4)</span>
          </button>
        </div>

        {shopSub === 'seeds' && (
          <div className="sg-visual-grid">
            {SKYGARDEN_PLANTS.map((p) => {
              const locked = p.isHybrid
                ? !garden.discoveredPlants[p.id]
                : p.tier >= garden.unlockedTiers;
              const ownedSeeds = garden.seeds[p.id] ?? 0;
              return (
                <div key={p.id} className={locked ? 'sg-item-card sg-item-card--locked' : 'sg-item-card'}>
                  <div className="sg-item-card-top">
                    <SkygardenSprite coord={p.sprite} size={48} alt={p.nameVi} dimmed={locked} />
                    <div className="sg-item-card-info">
                      <strong className="sg-item-title">
                        {`${p.nameVi}${p.isHybrid ? ' (Lai)' : ''}`}
                      </strong>
                      <span className="sg-muted">{`T${p.tier + 1} · ${p.growthSec}s · Bán ${p.baseSell}V`}</span>
                      <span className="sg-muted">{`Kho hạt: ${ownedSeeds}`}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={locked}
                    className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                    onClick={() =>
                      onAction({ type: 'buy_item', itemKind: 'seed', itemId: p.id, quantity: 1 })
                    }
                  >
                    {!locked && <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={15} />}
                    <span>{locked ? (p.isHybrid ? 'Cần Lai Tạo' : `Mở Tầng ${p.tier + 1}`) : `${p.seedCost}V`}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {shopSub === 'pots' && (
          <div className="sg-visual-grid">
            {SKYGARDEN_POTS.map((pot) => (
              <div key={pot.id} className="sg-item-card">
                <div className="sg-item-card-top">
                  <SkygardenSprite coord={pot.sprite} size={48} alt={pot.nameVi} />
                  <div className="sg-item-card-info">
                    <strong className="sg-item-title">{`${pot.nameVi} (${'★'.repeat(pot.tier)})`}</strong>
                    <span className="sg-muted">{`Tốc +${pot.speedBps / 100}% · ĐB +${pot.mutBps / 100}%`}</span>
                    <span className="sg-muted">{`Kho dự phòng: ${garden.sparePots[pot.id] ?? 0}`}</span>
                  </div>
                </div>
                <div className="sg-row-btns">
                  <button
                    type="button"
                    className="sg-btn sg-btn--sky sg-btn--compact"
                    onClick={() =>
                      onAction({ type: 'place_pot', plotIndex: selectedPlot.plotIndex, potId: pot.id })
                    }
                  >
                    {`Đặt #${selectedPlot.plotIndex + 1}`}
                  </button>
                  <button
                    type="button"
                    className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                    onClick={() =>
                      onAction({ type: 'buy_item', itemKind: 'pot', itemId: pot.id, quantity: 1 })
                    }
                  >
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={14} />
                    <span>{`${pot.cost}V`}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {shopSub === 'gems' && (
          <div className="sg-gem-grid">
            {SKYGARDEN_GEMS.map((gem) => (
              <div key={gem.id} className="sg-item-card">
                <div className="sg-item-card-top">
                  <SkygardenSprite coord={gem.sprite} size={48} alt={gem.nameVi} />
                  <div className="sg-item-card-info">
                    <strong className="sg-item-title">{gem.nameVi}</strong>
                    <span className="sg-muted">{gem.buffLabelVi}</span>
                    <span className="sg-muted">{`Túi: ${garden.gemsBag[gem.id] ?? 0}`}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="sg-btn sg-btn--accent sg-btn--compact sg-icon-btn"
                  onClick={() =>
                    onAction({ type: 'buy_item', itemKind: 'gem', itemId: gem.id, quantity: 1 })
                  }
                >
                  <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={15} />
                  <span>{`${gem.costGold}V / ${gem.costGems} Ngọc`}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (tab === 'hybrid') {
    return (
      <SkygardenHybridTab
        garden={garden}
        parentA={parentA}
        parentB={parentB}
        activeParentSlot={activeParentSlot}
        onSelectParentSlot={setActiveParentSlot}
        onSelectParentCrop={(plantId) => {
          if (activeParentSlot === 'A') {
            setParentA(plantId);
            setActiveParentSlot('B');
          } else {
            setParentB(plantId);
            setActiveParentSlot('A');
          }
        }}
        onSelectRecipePair={(a, b) => {
          setParentA(a);
          setParentB(b);
        }}
        onAction={onAction}
      />
    );
  }

  if (tab === 'craft') {
    return <SkygardenCraftTab garden={garden} onAction={onAction} />;
  }

  if (tab === 'airship') {
    return <SkygardenAirshipTab garden={garden} onAction={onAction} />;
  }

  if (tab === 'social') {
    return (
      <SkygardenSocialTab
        garden={garden}
        selectedPlot={selectedPlot}
        neighbors={neighbors}
        visitingNeighbor={visitingNeighbor}
        onAction={onAction}
        onVisitNeighbor={onVisitNeighbor}
        onLeaveNeighbor={onLeaveNeighbor}
        onNeighborInteract={onNeighborInteract}
      />
    );
  }

  return <SkygardenAlmanacTab garden={garden} onAction={onAction} />;
}
