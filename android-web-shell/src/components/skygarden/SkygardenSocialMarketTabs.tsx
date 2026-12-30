import { memo } from 'react';
import {
  NPC_BY_ID,
  PLANT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_MILESTONES,
  SKYGARDEN_NPC_NEIGHBORS,
  SKYGARDEN_PETS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_PRODUCTS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_TOOL_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
  getItemSprite,
} from './skygardenCatalog';
import { marketPriceMultBps } from './skygardenEngine';
import { SkygardenSprite } from './SkygardenSprite';
import type {
  SkygardenActionPayload,
  SkygardenNeighborSummary,
  SkygardenPlotState,
  SkygardenState,
} from './skygardenTypes';

const PET_BUFF_VI: Record<string, string> = {
  cloud_puppy: 'Canh giữ vườn, chống hái trộm +30% đến +60%',
  sky_owl: 'Chống sâu mây +28% đến +58%, thưởng bắt sâu +35%',
  jade_fox: 'Tăng tỷ lệ đột biến hoa quý +3% đến +7.5%',
  cloud_dragon: 'Tăng tốc lớn +15% đến +35%, thưởng Khí Cầu +20%',
};

export interface SkygardenAirshipTabProps {
  garden: SkygardenState;
  onAction: (payload: SkygardenActionPayload) => void;
}

export const SkygardenAirshipTab = memo(function SkygardenAirshipTab({
  garden,
  onAction,
}: SkygardenAirshipTabProps) {
  const sellableCrops = Object.entries(garden.crops).filter(([, qty]) => qty > 0);
  const sellableProducts = Object.entries(garden.products).filter(([, qty]) => qty > 0);
  const sellableRares = Object.entries(garden.rareCrops).filter(([, qty]) => qty > 0);

  return (
    <div className="sg-drawer-body">
      <div className="sg-banner-card">
        <SkygardenSprite coord={SKYGARDEN_PROP_SPRITES.airship} size={56} alt="Khinh Khí Cầu" />
        <div className="sg-banner-copy">
          <strong>{`Khinh Khí Cầu #${garden.airship.orderSeq}`}</strong>
          <div className="sg-reward-strip">
            <span className="sg-reward-chip">
              <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={16} />
              <span>{`+${garden.airship.grandRewardGold}V`}</span>
            </span>
            <span className="sg-reward-chip">
              <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={16} />
              <span>{`+${garden.airship.grandRewardGems} Ngọc`}</span>
            </span>
          </div>
        </div>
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
          const itemSprite = getItemSprite(crate.itemId);
          return (
            <div key={crate.crateIndex} className="sg-list-row">
              <div className="sg-crate-thumb">
                <SkygardenSprite coord={itemSprite} size={42} alt={name} dimmed={crate.fulfilled} />
                <span className="sg-crate-badge">
                  <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_crate} size={16} />
                </span>
              </div>
              <div className="sg-list-main">
                <strong>{`${name} (${have}/${crate.quantity})`}</strong>
                <div className="sg-reward-strip">
                  <span className="sg-reward-chip">
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={14} />
                    <span>{`+${crate.rewardGold}V`}</span>
                  </span>
                  <span className="sg-reward-chip">
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_stardust} size={14} />
                    <span>{`+${crate.rewardStarDust}`}</span>
                  </span>
                </div>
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
          <div className="sg-empty-card">
            <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_crate} size={36} dimmed />
            <span className="sg-muted">Kho nông sản & đặc sản đang trống. Thu hoạch hoa để bán!</span>
          </div>
        ) : (
          <div className="sg-list">
            {sellableRares.map(([key, qty]) => {
              const [plantId, mut] = key.split(':');
              const multPct = Math.round(marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, plantId) / 100);
              const plant = PLANT_BY_ID[plantId];
              return (
                <div key={key} className="sg-list-row">
                  <SkygardenSprite coord={getItemSprite(plantId)} size={40} alt={plant?.nameVi ?? plantId} />
                  <div className="sg-list-main">
                    <strong>{`${plant?.nameVi ?? plantId} (${mut}) x${qty}`}</strong>
                    <span className={multPct >= 110 ? 'sg-trend-up' : multPct <= 90 ? 'sg-trend-down' : 'sg-muted'}>
                      {`Tỷ giá chợ: ${multPct}%`}
                    </span>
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
              const multPct = Math.round(mult / 100);
              const price = spec ? Math.max(1, Math.floor((spec.baseSell * mult) / 10000)) : 10;
              return (
                <div key={id} className="sg-list-row">
                  <SkygardenSprite coord={getItemSprite(id)} size={40} alt={spec?.nameVi ?? id} />
                  <div className="sg-list-main">
                    <strong>{`${spec?.nameVi ?? id} x${qty}`}</strong>
                    <span className={multPct >= 110 ? 'sg-trend-up' : multPct <= 90 ? 'sg-trend-down' : 'sg-muted'}>
                      {`${price}V/cái (${multPct}%)`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="sg-btn sg-btn--primary"
                    onClick={() => onAction({ type: 'sell_market', itemKind: 'crop', itemId: id, quantity: qty })}
                  >
                    {`+${price * qty}V`}
                  </button>
                </div>
              );
            })}
            {sellableProducts.map(([id, qty]) => {
              const spec = PRODUCT_BY_ID[id];
              const mult = marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, id);
              const multPct = Math.round(mult / 100);
              const price = spec ? Math.max(1, Math.floor((spec.baseSell * mult) / 10000)) : 50;
              return (
                <div key={id} className="sg-list-row">
                  <SkygardenSprite coord={getItemSprite(id)} size={40} alt={spec?.nameVi ?? id} />
                  <div className="sg-list-main">
                    <strong>{`${spec?.nameVi ?? id} x${qty}`}</strong>
                    <span className={multPct >= 110 ? 'sg-trend-up' : multPct <= 90 ? 'sg-trend-down' : 'sg-muted'}>
                      {`${price}V/món (${multPct}%)`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="sg-btn sg-btn--primary"
                    onClick={() => onAction({ type: 'sell_market', itemKind: 'product', itemId: id, quantity: qty })}
                  >
                    {`+${price * qty}V`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

export interface SkygardenSocialTabProps {
  garden: SkygardenState;
  selectedPlot: SkygardenPlotState;
  neighbors: SkygardenNeighborSummary[];
  visitingNeighbor: SkygardenState | null;
  onAction: (payload: SkygardenActionPayload) => void;
  onVisitNeighbor: (targetId: string) => void;
  onLeaveNeighbor: () => void;
  onNeighborInteract: (action: 'water' | 'clear_pest' | 'steal', plotIndex: number) => void;
}

export const SkygardenSocialTab = memo(function SkygardenSocialTab({
  garden,
  selectedPlot,
  neighbors,
  visitingNeighbor,
  onAction,
  onVisitNeighbor,
  onLeaveNeighbor,
  onNeighborInteract,
}: SkygardenSocialTabProps) {
  const visitSprite = visitingNeighbor
    ? NPC_BY_ID[visitingNeighbor.ownerId]?.sprite ?? SKYGARDEN_NPC_NEIGHBORS[0].sprite
    : SKYGARDEN_NPC_NEIGHBORS[0].sprite;

  return (
    <div className="sg-drawer-body">
      {visitingNeighbor ? (
        <div className="sg-sub-section">
          <div className="sg-banner-card">
            <SkygardenSprite coord={visitSprite} size={50} alt={visitingNeighbor.ownerName} />
            <div className="sg-banner-copy">
              <strong>{`Đang thăm: ${visitingNeighbor.ownerName}`}</strong>
              <span className="sg-muted">{`Chạm ô cây trên mây (Ô #${selectedPlot.plotIndex + 1}) để tương tác`}</span>
            </div>
            <button type="button" className="sg-btn sg-btn--muted" onClick={onLeaveNeighbor}>
              Về nhà
            </button>
          </div>
          <div className="sg-action-grid">
            <button
              type="button"
              className="sg-btn sg-btn--sky sg-icon-btn"
              onClick={() => onNeighborInteract('water', selectedPlot.plotIndex)}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_water} size={22} />
              <span>{`Tưới giúp #${selectedPlot.plotIndex + 1} (+25V)`}</span>
            </button>
            <button
              type="button"
              className="sg-btn sg-btn--success sg-icon-btn"
              onClick={() => onNeighborInteract('clear_pest', selectedPlot.plotIndex)}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_pest_net} size={22} />
              <span>{`Bắt sâu #${selectedPlot.plotIndex + 1} (+45V)`}</span>
            </button>
            <button
              type="button"
              className="sg-btn sg-btn--danger sg-icon-btn"
              onClick={() => onNeighborInteract('steal', selectedPlot.plotIndex)}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_harvest} size={22} />
              <span>{`Hái trộm #${selectedPlot.plotIndex + 1}`}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="sg-sub-section">
          <div className="sg-sub-title">Hàng Xóm Tầng Mây</div>
          <div className="sg-list">
            {neighbors.map((nb, idx) => {
              const sprite =
                NPC_BY_ID[nb.targetId]?.sprite ??
                SKYGARDEN_NPC_NEIGHBORS[idx % SKYGARDEN_NPC_NEIGHBORS.length].sprite;
              return (
                <div key={nb.targetId} className="sg-list-row">
                  <SkygardenSprite coord={sprite} size={48} alt={nb.displayName} />
                  <div className="sg-list-main">
                    <strong>{`${nb.displayName}${nb.isNpc ? ' (NPC)' : ''}`}</strong>
                    <span className="sg-muted">{`Lv.${nb.level} · Chín: ${nb.ripePlots} · Sâu: ${nb.pestPlots} · Khô: ${nb.unwateredPlots}`}</span>
                  </div>
                  <button
                    type="button"
                    className="sg-btn sg-btn--sky"
                    onClick={() => onVisitNeighbor(nb.targetId)}
                  >
                    Ghé thăm
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="sg-sub-section">
        <div className="sg-sub-title">4 Linh Thú Canh Vườn</div>
        <div className="sg-visual-grid">
          {SKYGARDEN_PETS.map((pet) => {
            const ps = garden.pets[pet.id];
            const equipped = garden.activePetId === pet.id;
            const stars = ps?.unlocked ? '★'.repeat(ps.stage) : '';
            return (
              <div key={pet.id} className={equipped ? 'sg-item-card sg-item-card--active' : 'sg-item-card'}>
                <div className="sg-item-card-top">
                  <SkygardenSprite
                    coord={pet.sprite}
                    size={54}
                    alt={pet.nameVi}
                    dimmed={!ps?.unlocked}
                  />
                  <div className="sg-item-card-info">
                    <strong className="sg-item-title">{`${pet.nameVi} ${stars}`.trim()}</strong>
                    <span className="sg-muted">{PET_BUFF_VI[pet.id] ?? ''}</span>
                  </div>
                </div>
                <div className="sg-row-btns">
                  {!ps?.unlocked ? (
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                      onClick={() => onAction({ type: 'unlock_pet', petId: pet.id })}
                    >
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={16} />
                      <span>{`${pet.unlockCost}V`}</span>
                    </button>
                  ) : (
                    <>
                      {equipped ? (
                        <span className="sg-active-pill">Đang canh vườn</span>
                      ) : (
                        <button
                          type="button"
                          className="sg-btn sg-btn--sky sg-btn--compact"
                          onClick={() => onAction({ type: 'equip_pet', petId: pet.id })}
                        >
                          Chọn
                        </button>
                      )}
                      {ps.stage < 3 && (
                        <button
                          type="button"
                          className="sg-btn sg-btn--accent sg-btn--compact"
                          onClick={() => onAction({ type: 'evolve_pet', petId: pet.id })}
                        >
                          {`Tiến hóa ${pet.evolveCosts[ps.stage - 1]}V`}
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
});

export interface SkygardenAlmanacTabProps {
  garden: SkygardenState;
  onAction: (payload: SkygardenActionPayload) => void;
}

export const SkygardenAlmanacTab = memo(function SkygardenAlmanacTab({
  garden,
  onAction,
}: SkygardenAlmanacTabProps) {
  const discoveredPlantCount = SKYGARDEN_PLANTS.filter((p) => garden.discoveredPlants[p.id]).length;
  const discoveredProdCount = SKYGARDEN_PRODUCTS.filter((p) => garden.discoveredProducts[p.id]).length;

  return (
    <div className="sg-drawer-body">
      <div className="sg-sub-section">
        <div className="sg-sub-title">Nhiệm Vụ Hằng Ngày</div>
        <div className="sg-list">
          {garden.dailyQuests.map((q) => (
            <div key={q.id} className="sg-list-row">
              <div className="sg-list-main">
                <strong>{q.labelVi}</strong>
                <div className="sg-reward-strip">
                  <span className="sg-muted">{`${q.progress}/${q.target}`}</span>
                  <span className="sg-reward-chip">
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={14} />
                    <span>{`+${q.rewardGold}V`}</span>
                  </span>
                  <span className="sg-reward-chip">
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_stardust} size={14} />
                    <span>{`+${q.rewardStarDust}`}</span>
                  </span>
                </div>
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
        <div className="sg-sub-title">{`Bộ Sưu Tập 24 Loài Hoa (${discoveredPlantCount}/24)`}</div>
        <div className="sg-almanac-grid">
          {SKYGARDEN_PLANTS.map((p) => {
            const seen = Boolean(garden.discoveredPlants[p.id]);
            return (
              <div key={p.id} className={seen ? 'sg-almanac-tile sg-almanac-tile--seen' : 'sg-almanac-tile'}>
                <SkygardenSprite
                  coord={p.sprite}
                  size={40}
                  alt={seen ? p.nameVi : 'Chưa khám phá'}
                  silhouette={!seen}
                />
                <span className="sg-almanac-label">{seen ? p.nameVi : '???'}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="sg-sub-section">
        <div className="sg-sub-title">{`Bộ Sưu Tập 18 Đặc Sản (${discoveredProdCount}/18)`}</div>
        <div className="sg-almanac-grid">
          {SKYGARDEN_PRODUCTS.map((pr) => {
            const seen = Boolean(garden.discoveredProducts[pr.id]);
            return (
              <div key={pr.id} className={seen ? 'sg-almanac-tile sg-almanac-tile--seen' : 'sg-almanac-tile'}>
                <SkygardenSprite
                  coord={pr.sprite}
                  size={38}
                  alt={seen ? pr.nameVi : 'Chưa chế biến'}
                  silhouette={!seen}
                />
                <span className="sg-almanac-label">{seen ? pr.nameVi : '???'}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="sg-sub-section">
        <div className="sg-sub-title">Mốc Thưởng Bách Khoa</div>
        <div className="sg-list">
          {SKYGARDEN_MILESTONES.map((ms) => {
            const claimed = Boolean(garden.claimedAlmanacMilestones[ms.id]);
            return (
              <div key={ms.id} className="sg-list-row">
                <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_almanac} size={34} dimmed={claimed} />
                <div className="sg-list-main">
                  <strong>{ms.labelVi}</strong>
                  <div className="sg-reward-strip">
                    <span className="sg-reward-chip">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={14} />
                      <span>{`+${ms.rewardGold}V`}</span>
                    </span>
                    <span className="sg-reward-chip">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={14} />
                      <span>{`+${ms.rewardGems} Ngọc`}</span>
                    </span>
                  </div>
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
});
