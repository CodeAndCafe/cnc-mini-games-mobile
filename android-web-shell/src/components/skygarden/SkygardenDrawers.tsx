import { useEffect, useState } from 'react';
import {
  DECOR_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_BOOSTERS,
  SKYGARDEN_DECORS,
  SKYGARDEN_GEMS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_POTS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_TIERS,
  SKYGARDEN_UI_ICON_SPRITES,
} from './skygardenCatalog';
import { SkygardenCampaignSheet } from './SkygardenCampaignSheet';
import { SkygardenSprite } from './SkygardenSprite';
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
  | 'garden'
  | 'journey'
  | 'workshop'
  | 'airship'
  | 'community'
  | 'plot'
  | 'shop'
  | 'hybrid'
  | 'craft'
  | 'social'
  | 'almanac';

export type SkygardenGardenSubTab = 'seeds' | 'pots' | 'gems' | 'decors' | 'boosters';

export interface SkygardenDrawersProps {
  tab: SkygardenDrawerTab;
  garden: SkygardenState;
  selectedPlot: SkygardenPlotState;
  activeTier?: number;
  initialGardenSub?: SkygardenGardenSubTab;
  initialAirshipSub?: 'cargo' | 'market' | 'visitor';
  initialDecorSlot?: number;
  neighbors: SkygardenNeighborSummary[];
  visitingNeighbor: SkygardenState | null;
  submittingScore?: boolean;
  onAction: (payload: SkygardenActionPayload) => void;
  onVisitNeighbor: (targetId: string) => void;
  onLeaveNeighbor: () => void;
  onNeighborInteract: (action: 'water' | 'clear_pest' | 'steal', plotIndex: number) => void;
  onStartCampaignStage?: (stageId: string) => void;
  onSaveLeaderboard?: () => void;
}

const RARITY_VI: Record<string, string> = {
  common: 'Thường',
  uncommon: 'Tốt',
  rare: 'Hiếm',
  epic: 'Sử Thi',
  legendary: 'Huyền Thoại',
  mythic: 'Thần Thoại',
};

export function SkygardenDrawers({
  tab,
  garden,
  selectedPlot,
  activeTier = 0,
  initialGardenSub = 'seeds',
  initialAirshipSub = 'cargo',
  initialDecorSlot = 0,
  neighbors,
  visitingNeighbor,
  submittingScore = false,
  onAction,
  onVisitNeighbor,
  onLeaveNeighbor,
  onNeighborInteract,
  onStartCampaignStage,
  onSaveLeaderboard,
}: SkygardenDrawersProps) {
  const [gardenSub, setGardenSub] = useState<SkygardenGardenSubTab>(initialGardenSub);
  const [decorSlot, setDecorSlot] = useState<number>(initialDecorSlot);
  const [workshopSub, setWorkshopSub] = useState<'craft' | 'hybrid'>('craft');
  const [communitySub, setCommunitySub] = useState<'social' | 'almanac'>('social');
  const [parentA, setParentA] = useState<string>('sunflower');
  const [parentB, setParentB] = useState<string>('sun_rose');
  const [potToConfirm, setPotToConfirm] = useState<string | null>(null);
  const [activeParentSlot, setActiveParentSlot] = useState<'A' | 'B'>('A');

  useEffect(() => {
    setGardenSub(initialGardenSub);
  }, [initialGardenSub]);

  useEffect(() => {
    setDecorSlot(initialDecorSlot);
  }, [initialDecorSlot]);

  useEffect(() => {
    setPotToConfirm(null);
  }, [gardenSub, selectedPlot.plotIndex]);

  // Replacing a pot throws away its upgrades and its gem.
  const potLosses = selectedPlot.potId
    ? [selectedPlot.potLevel > 0 ? `cấp +${selectedPlot.potLevel}` : '', selectedPlot.gemId ? 'ngọc' : ''].filter(Boolean)
    : [];

  if (tab === 'garden' || tab === 'shop' || tab === 'plot') {
    const floorPads = garden.floorDecors?.[activeTier] ?? [null, null, null];
    const tierName = SKYGARDEN_TIERS[activeTier]?.nameVi ?? `Tầng ${activeTier + 1}`;

    return (
      <div className="sg-drawer-body">
        <div className="sg-sub-tabs">
          <button
            type="button"
            className={gardenSub === 'seeds' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setGardenSub('seeds')}
          >
            <SkygardenSprite coord={PLANT_BY_ID.sunflower.sprite} size={16} />
            <span>Hạt (36)</span>
          </button>
          <button
            type="button"
            className={gardenSub === 'pots' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setGardenSub('pots')}
          >
            <SkygardenSprite coord={POT_BY_ID.terracotta.sprite} size={16} />
            <span>Chậu (16)</span>
          </button>
          <button
            type="button"
            className={gardenSub === 'decors' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setGardenSub('decors')}
          >
            <SkygardenSprite coord={SKYGARDEN_DECORS[0].sprite} size={16} />
            <span>Trang Trí (8)</span>
          </button>
          <button
            type="button"
            className={gardenSub === 'boosters' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setGardenSub('boosters')}
          >
            <SkygardenSprite coord={SKYGARDEN_BOOSTERS[0].sprite} size={16} />
            <span>Vật Phẩm (8)</span>
          </button>
          <button
            type="button"
            className={gardenSub === 'gems' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setGardenSub('gems')}
          >
            <SkygardenSprite coord={SKYGARDEN_GEMS[0].sprite} size={16} />
            <span>Ngọc (4)</span>
          </button>
        </div>

        {gardenSub === 'seeds' && (
          <div className="sg-visual-grid">
            {SKYGARDEN_PLANTS.map((p) => {
              const locked = p.isHybrid
                ? !garden.discoveredPlants[p.id]
                : p.tier >= garden.unlockedTiers;
              const ownedSeeds = garden.seeds[p.id] ?? 0;
              return (
                <div
                  key={p.id}
                  className={
                    locked
                      ? `sg-item-card sg-item-card--locked sg-rarity-${p.rarity}`
                      : `sg-item-card sg-rarity-${p.rarity}`
                  }
                >
                  <div className="sg-item-card-top">
                    <SkygardenSprite coord={p.sprite} size={44} alt={p.nameVi} dimmed={locked} />
                    <div className="sg-item-card-info">
                      <strong className="sg-item-title">{p.nameVi}</strong>
                      <span className={`sg-rarity-tag sg-rarity-tag--${p.rarity}`}>
                        {`${RARITY_VI[p.rarity] ?? p.rarity} · T${p.tier + 1}`}
                      </span>
                      <span className="sg-muted">{`Bán ${p.baseSell.toLocaleString('en-US')}V · Kho: ${ownedSeeds}`}</span>
                    </div>
                  </div>
                  <div className="sg-row-btns">
                    {!locked && selectedPlot.potId && !selectedPlot.plantId && (
                      <button
                        type="button"
                        className="sg-btn sg-btn--success sg-btn--compact"
                        onClick={() =>
                          onAction({ type: 'plant', plotIndex: selectedPlot.plotIndex, plantId: p.id })
                        }
                      >
                        {`Gieo #${selectedPlot.plotIndex + 1}`}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={locked}
                      className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                      onClick={() =>
                        onAction({ type: 'buy_item', itemKind: 'seed', itemId: p.id, quantity: 1 })
                      }
                    >
                      {!locked && <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={13} />}
                      <span>{locked ? (p.isHybrid ? 'Lai Tạo' : `Mở T${p.tier + 1}`) : `${p.seedCost}V`}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {gardenSub === 'pots' && (
          <div className="sg-visual-grid">
            {SKYGARDEN_POTS.map((pot) => {
              const inUse = selectedPlot.potId === pot.id;
              const asking = potToConfirm === pot.id;
              return (
              <div key={pot.id} className="sg-item-card">
                <div className="sg-item-card-top">
                  <SkygardenSprite coord={pot.sprite} size={44} alt={pot.nameVi} />
                  <div className="sg-item-card-info">
                    <strong className="sg-item-title">{`${pot.nameVi} (${'★'.repeat(Math.min(6, pot.tier))})`}</strong>
                    <span className="sg-muted">{`Tốc +${pot.speedBps / 100}% · ĐB +${pot.mutBps / 100}%`}</span>
                    <span className="sg-muted">{`Kho dự phòng: ${garden.sparePots[pot.id] ?? 0}`}</span>
                  </div>
                </div>
                <div className="sg-row-btns">
                  <button
                    type="button"
                    disabled={inUse || Boolean(selectedPlot.plantId)}
                    className={`sg-btn ${asking ? 'sg-btn--danger' : 'sg-btn--sky'} sg-btn--compact`}
                    onClick={() => {
                      if (potLosses.length > 0 && !asking) {
                        setPotToConfirm(pot.id);
                        return;
                      }
                      setPotToConfirm(null);
                      onAction({ type: 'place_pot', plotIndex: selectedPlot.plotIndex, potId: pot.id });
                    }}
                  >
                    {inUse
                      ? 'Đang dùng'
                      : asking
                        ? `Mất ${potLosses.join(' và ')}. Vẫn thay?`
                        : `Đặt #${selectedPlot.plotIndex + 1}`}
                  </button>
                  <button
                    type="button"
                    className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                    onClick={() =>
                      onAction({ type: 'buy_item', itemKind: 'pot', itemId: pot.id, quantity: 1 })
                    }
                  >
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={13} />
                    <span>{`${pot.cost.toLocaleString('en-US')}V`}</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}

        {gardenSub === 'decors' && (
          <div className="sg-sub-section">
            <div className="sg-sub-title">{`3 Ô Trang Trí · ${tierName}`}</div>
            <div className="sg-decor-pad-row">
              {[0, 1, 2].map((slot) => {
                const placedId = floorPads[slot];
                const spec = placedId ? DECOR_BY_ID[placedId] : null;
                return (
                  <div
                    key={slot}
                    className={
                      decorSlot === slot
                        ? 'sg-decor-slot-card sg-decor-slot-card--active'
                        : 'sg-decor-slot-card'
                    }
                    onClick={() => setDecorSlot(slot)}
                  >
                    {spec ? (
                      <SkygardenSprite coord={spec.sprite} size={34} alt={spec.nameVi} />
                    ) : (
                      <span className="sg-formula-unknown">+</span>
                    )}
                    <strong>{`Ô #${slot + 1}`}</strong>
                    <small>{spec ? spec.nameVi : 'Trống'}</small>
                    {spec && (
                      <button
                        type="button"
                        className="sg-btn sg-btn--muted sg-btn--compact"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAction({ type: 'remove_decor', tierIndex: activeTier, decorSlot: slot });
                        }}
                      >
                        Cất
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="sg-visual-grid">
              {SKYGARDEN_DECORS.map((dec) => {
                const owned = garden.decorsBag?.[dec.id] ?? 0;
                return (
                  <div key={dec.id} className="sg-item-card">
                    <div className="sg-item-card-top">
                      <SkygardenSprite coord={dec.sprite} size={44} alt={dec.nameVi} />
                      <div className="sg-item-card-info">
                        <strong className="sg-item-title">{dec.nameVi}</strong>
                        <span className="sg-muted">{dec.effectLabelVi}</span>
                        <span className="sg-muted">{`Kho: ${owned}`}</span>
                      </div>
                    </div>
                    <div className="sg-row-btns">
                      <button
                        type="button"
                        className="sg-btn sg-btn--success sg-btn--compact"
                        onClick={() =>
                          onAction({
                            type: 'place_decor',
                            tierIndex: activeTier,
                            decorSlot,
                            decorId: dec.id,
                          })
                        }
                      >
                        {`Đặt Ô #${decorSlot + 1}`}
                      </button>
                      <button
                        type="button"
                        className="sg-btn sg-btn--primary sg-btn--compact"
                        onClick={() => onAction({ type: 'buy_decor', decorId: dec.id, quantity: 1 })}
                      >
                        {`${dec.cost.toLocaleString('en-US')}V`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {gardenSub === 'boosters' && (
          <div className="sg-visual-grid">
            {SKYGARDEN_BOOSTERS.map((b) => {
              const bag = garden.boostersBag?.[b.id] ?? 0;
              return (
                <div key={b.id} className="sg-item-card">
                  <div className="sg-item-card-top">
                    <SkygardenSprite coord={b.sprite} size={44} alt={b.nameVi} />
                    <div className="sg-item-card-info">
                      <strong className="sg-item-title">{b.nameVi}</strong>
                      <span className="sg-muted">{b.descVi}</span>
                      <span className="sg-muted">{`Túi: ${bag}`}</span>
                    </div>
                  </div>
                  <div className="sg-row-btns">
                    <button
                      type="button"
                      className="sg-btn sg-btn--accent sg-btn--compact"
                      onClick={() =>
                        onAction({
                          type: 'use_booster',
                          boosterId: b.id,
                          ...(b.targetKind === 'plot' ? { plotIndex: selectedPlot.plotIndex } : {}),
                        })
                      }
                    >
                      {b.targetKind === 'plot' ? `Dùng #${selectedPlot.plotIndex + 1}` : 'Dùng ngay'}
                    </button>
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary sg-btn--compact"
                      onClick={() => onAction({ type: 'buy_booster', boosterId: b.id, quantity: 1 })}
                    >
                      {`${b.costGold}V`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {gardenSub === 'gems' && (
          <div className="sg-gem-grid">
            {SKYGARDEN_GEMS.map((gem) => {
              const active = selectedPlot.gemId === gem.id;
              const bagCount = garden.gemsBag[gem.id] ?? 0;
              return (
                <div key={gem.id} className={active ? 'sg-item-card sg-item-card--active' : 'sg-item-card'}>
                  <div className="sg-item-card-top">
                    <SkygardenSprite coord={gem.sprite} size={44} alt={gem.nameVi} />
                    <div className="sg-item-card-info">
                      <strong className="sg-item-title">{gem.nameVi}</strong>
                      <span className="sg-muted">{gem.buffLabelVi}</span>
                      <span className="sg-muted">{`Túi: ${bagCount}`}</span>
                    </div>
                  </div>
                  <div className="sg-row-btns">
                    {selectedPlot.potId && (
                      <button
                        type="button"
                        className="sg-btn sg-btn--sky sg-btn--compact"
                        onClick={() =>
                          onAction({ type: 'inlay_gem', plotIndex: selectedPlot.plotIndex, gemId: gem.id })
                        }
                      >
                        {active ? 'Đang khảm' : `Khảm #${selectedPlot.plotIndex + 1}`}
                      </button>
                    )}
                    <button
                      type="button"
                      className="sg-btn sg-btn--accent sg-btn--compact"
                      onClick={() => onAction({ type: 'buy_item', itemKind: 'gem', itemId: gem.id, quantity: 1 })}
                    >
                      {`${gem.costGold}V`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (tab === 'journey') {
    return (
      <SkygardenCampaignSheet
        garden={garden}
        onAction={onAction}
        onStartStage={onStartCampaignStage}
      />
    );
  }

  if (tab === 'workshop') {
    return (
      <div className="sg-drawer-stack">
        <div className="sg-sub-tabs sg-sub-tabs--pad">
          <button
            type="button"
            className={workshopSub === 'craft' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setWorkshopSub('craft')}
          >
            <SkygardenSprite coord={SKYGARDEN_PROP_SPRITES.cloud_platform} size={16} />
            <span>8 Xưởng Máy (24)</span>
          </button>
          <button
            type="button"
            className={workshopSub === 'hybrid' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
            onClick={() => setWorkshopSub('hybrid')}
          >
            <SkygardenSprite coord={SKYGARDEN_PROP_SPRITES.hybrid_bench} size={16} />
            <span>Lai Tạo (12)</span>
          </button>
        </div>
        {workshopSub === 'craft' ? (
          <SkygardenCraftTab garden={garden} onAction={onAction} />
        ) : (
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
    return (
      <SkygardenAirshipTab
        garden={garden}
        initialSub={initialAirshipSub}
        onAction={onAction}
      />
    );
  }

  if (tab === 'community') {
    return (
      <div className="sg-drawer-stack">
        <div className="sg-sub-tabs sg-sub-tabs--pad">
          <button
            type="button"
            className={communitySub === 'social' ? 'sg-pill sg-pill--active' : 'sg-pill'}
            onClick={() => setCommunitySub('social')}
          >
            Linh Thú (8) & Hàng Xóm
          </button>
          <button
            type="button"
            className={communitySub === 'almanac' ? 'sg-pill sg-pill--active' : 'sg-pill'}
            onClick={() => setCommunitySub('almanac')}
          >
            24 Thành Tựu & Bách Khoa
          </button>
        </div>
        {communitySub === 'social' ? (
          <SkygardenSocialTab
            garden={garden}
            selectedPlot={selectedPlot}
            neighbors={neighbors}
            visitingNeighbor={visitingNeighbor}
            onAction={onAction}
            onVisitNeighbor={onVisitNeighbor}
            onLeaveNeighbor={onLeaveNeighbor}
            onNeighborInteract={onNeighborInteract}
            onSaveLeaderboard={onSaveLeaderboard}
            submittingScore={submittingScore}
          />
        ) : (
          <SkygardenAlmanacTab garden={garden} onAction={onAction} />
        )}
      </div>
    );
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
        onSaveLeaderboard={onSaveLeaderboard}
        submittingScore={submittingScore}
      />
    );
  }

  return <SkygardenAlmanacTab garden={garden} onAction={onAction} />;
}
