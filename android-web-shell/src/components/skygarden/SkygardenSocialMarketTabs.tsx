import { memo, useState } from 'react';
import {
  ACHIEVEMENT_CATALOG,
  NPC_BY_ID,
  PLANT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_NPC_NEIGHBORS,
  SKYGARDEN_PETS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_PRODUCTS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_TOOL_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
  SPECIAL_ICON_SPRITES,
  getItemSprite,
} from './skygardenCatalog';
import {
  achievementProgress,
  activeVisitorAt,
  isMarketHotDeal,
  marketHotDealsAt,
  marketPriceMultBps,
} from './skygardenEngine';
import { SkygardenSprite } from './SkygardenSprite';
import type {
  AchievementCategory,
  SkygardenActionPayload,
  SkygardenNeighborSummary,
  SkygardenPlotState,
  SkygardenState,
} from './skygardenTypes';

export interface SkygardenAirshipTabProps {
  garden: SkygardenState;
  initialSub?: 'cargo' | 'market' | 'visitor';
  onAction: (payload: SkygardenActionPayload) => void;
}

export const SkygardenAirshipTab = memo(function SkygardenAirshipTab({
  garden,
  initialSub = 'cargo',
  onAction,
}: SkygardenAirshipTabProps) {
  const [sub, setSub] = useState<'cargo' | 'market' | 'visitor'>(initialSub);
  const nowSec = Math.floor(Date.now() / 1000);
  const activeVis = activeVisitorAt(garden.gardenSeed, nowSec);
  const [hot1, hot2] = marketHotDealsAt(garden.gardenSeed, nowSec);
  const sellableCrops = Object.entries(garden.crops).filter(([, qty]) => qty > 0);
  const sellableProducts = Object.entries(garden.products).filter(([, qty]) => qty > 0);
  const sellableRares = Object.entries(garden.rareCrops).filter(([, qty]) => qty > 0);

  return (
    <div className="sg-drawer-body">
      <div className="sg-sub-tabs">
        <button
          type="button"
          className={sub === 'cargo' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('cargo')}
        >
          <SkygardenSprite coord={SKYGARDEN_PROP_SPRITES.airship} size={17} />
          <span>Khí Cầu</span>
        </button>
        <button
          type="button"
          className={sub === 'market' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('market')}
        >
          <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={16} />
          <span>Chợ 180%</span>
        </button>
        <button
          type="button"
          className={sub === 'visitor' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('visitor')}
        >
          <SkygardenSprite coord={SPECIAL_ICON_SPRITES.icon_visitor_balloon} size={17} />
          <span>Thương Nhân</span>
        </button>
      </div>

      {sub === 'cargo' && (
        <>
          <div className="sg-banner-card">
            <SkygardenSprite coord={SKYGARDEN_PROP_SPRITES.airship} size={52} alt="Khinh Khí Cầu" />
            <div className="sg-banner-copy">
              <strong>{`Khinh Khí Cầu #${garden.airship.orderSeq}`}</strong>
              <div className="sg-reward-strip">
                <span className="sg-reward-chip">
                  <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={15} />
                  <span>{`+${garden.airship.grandRewardGold}V`}</span>
                </span>
                <span className="sg-reward-chip">
                  <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={15} />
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
                    <SkygardenSprite coord={itemSprite} size={40} alt={name} dimmed={crate.fulfilled} />
                    <span className="sg-crate-badge">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_crate} size={15} />
                    </span>
                  </div>
                  <div className="sg-list-main">
                    <strong>{`${name} (${have}/${crate.quantity})`}</strong>
                    <div className="sg-reward-strip">
                      <span className="sg-reward-chip">
                        <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={13} />
                        <span>{`+${crate.rewardGold}V`}</span>
                      </span>
                      <span className="sg-reward-chip">
                        <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_stardust} size={13} />
                        <span>{`+${crate.rewardStarDust}`}</span>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={crate.fulfilled || have < crate.quantity}
                    className={
                      crate.fulfilled
                        ? 'sg-btn sg-btn--muted sg-btn--compact'
                        : 'sg-btn sg-btn--success sg-btn--compact'
                    }
                    onClick={() => onAction({ type: 'fulfill_airship', crateIndex: crate.crateIndex })}
                  >
                    {crate.fulfilled ? 'Đã giao' : 'Giao kiện'}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {sub === 'market' && (
        <div className="sg-sub-section">
          <div className="sg-hot-deal-banner">
            <span className="sg-hot-badge">HOT DEAL 180%</span>
            <div className="sg-hot-pair">
              {[hot1, hot2].map((hid) => (
                <span key={hid} className="sg-reward-chip">
                  <SkygardenSprite coord={getItemSprite(hid)} size={18} />
                  <span>{PLANT_BY_ID[hid]?.nameVi ?? PRODUCT_BY_ID[hid]?.nameVi ?? hid}</span>
                </span>
              ))}
            </div>
          </div>

          {sellableCrops.length === 0 && sellableProducts.length === 0 && sellableRares.length === 0 ? (
            <div className="sg-empty-card">
              <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_crate} size={34} dimmed />
              <span className="sg-muted">Kho nông sản & đặc sản đang trống. Thu hoạch hoa để bán giá Hot Deal 180%!</span>
            </div>
          ) : (
            <div className="sg-list">
              {sellableRares.map(([key, qty]) => {
                const [plantId, mut] = key.split(':');
                const multPct = Math.round(marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, plantId) / 100);
                const hot = isMarketHotDeal(garden.gardenSeed, garden.marketEpoch, plantId);
                const plant = PLANT_BY_ID[plantId];
                return (
                  <div key={key} className="sg-list-row">
                    <SkygardenSprite coord={getItemSprite(plantId)} size={38} alt={plant?.nameVi ?? plantId} />
                    <div className="sg-list-main">
                      <strong>{`${plant?.nameVi ?? plantId} (${mut}) x${qty}`}</strong>
                      <span className={hot ? 'sg-hot-text' : multPct >= 110 ? 'sg-trend-up' : 'sg-muted'}>
                        {hot ? 'HOT DEAL 180%!' : `Tỷ giá chợ: ${multPct}%`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="sg-btn sg-btn--accent sg-btn--compact"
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
                const hot = isMarketHotDeal(garden.gardenSeed, garden.marketEpoch, id);
                const price = spec ? Math.max(1, Math.floor((spec.baseSell * mult) / 10000)) : 10;
                return (
                  <div key={id} className="sg-list-row">
                    <SkygardenSprite coord={getItemSprite(id)} size={38} alt={spec?.nameVi ?? id} />
                    <div className="sg-list-main">
                      <strong>{`${spec?.nameVi ?? id} x${qty}`}</strong>
                      <span className={hot ? 'sg-hot-text' : multPct >= 110 ? 'sg-trend-up' : multPct <= 90 ? 'sg-trend-down' : 'sg-muted'}>
                        {hot ? `HOT DEAL ${price}V (180%)!` : `${price}V/cái (${multPct}%)`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary sg-btn--compact"
                      onClick={() => onAction({ type: 'sell_market', itemKind: 'crop', itemId: id, quantity: qty })}
                    >
                      {`+${(price * qty).toLocaleString('en-US')}V`}
                    </button>
                  </div>
                );
              })}
              {sellableProducts.map(([id, qty]) => {
                const spec = PRODUCT_BY_ID[id];
                const mult = marketPriceMultBps(garden.gardenSeed, garden.marketEpoch, id);
                const multPct = Math.round(mult / 100);
                const hot = isMarketHotDeal(garden.gardenSeed, garden.marketEpoch, id);
                const price = spec ? Math.max(1, Math.floor((spec.baseSell * mult) / 10000)) : 50;
                return (
                  <div key={id} className="sg-list-row">
                    <SkygardenSprite coord={getItemSprite(id)} size={38} alt={spec?.nameVi ?? id} />
                    <div className="sg-list-main">
                      <strong>{`${spec?.nameVi ?? id} x${qty}`}</strong>
                      <span className={hot ? 'sg-hot-text' : multPct >= 110 ? 'sg-trend-up' : multPct <= 90 ? 'sg-trend-down' : 'sg-muted'}>
                        {hot ? `HOT DEAL ${price}V (180%)!` : `${price}V/món (${multPct}%)`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary sg-btn--compact"
                      onClick={() => onAction({ type: 'sell_market', itemKind: 'product', itemId: id, quantity: qty })}
                    >
                      {`+${(price * qty).toLocaleString('en-US')}V`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sub === 'visitor' && (
        <div className="sg-sub-section">
          <div className="sg-banner-card">
            <SkygardenSprite coord={activeVis.visitor.sprite} size={50} alt={activeVis.visitor.nameVi} />
            <div className="sg-banner-copy">
              <strong>{`${activeVis.visitor.nameVi} · ${activeVis.visitor.titleVi}`}</strong>
              <span className="sg-muted">{activeVis.visitor.greetingVi}</span>
              <span className="sg-ok-tag">
                {`Rời bến sau: ${Math.max(1, Math.ceil((activeVis.endsAtSec - nowSec) / 60))} phút`}
              </span>
            </div>
          </div>

          <div className="sg-list">
            {activeVis.visitor.offers.map((offer) => {
              const claimKey = `${activeVis.epoch}:${offer.offerIndex}`;
              const claimed = Boolean(garden.visitorClaims?.[claimKey]);
              const costText =
                offer.costKind === 'gold'
                  ? `${offer.costAmount}V`
                  : offer.costKind === 'dust'
                    ? `${offer.costAmount} Bụi`
                    : `${offer.costAmount} Ngọc`;
              return (
                <div key={offer.offerIndex} className="sg-list-row">
                  <SkygardenSprite
                    coord={offer.rewardId ? getItemSprite(offer.rewardId) : SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem}
                    size={38}
                    dimmed={claimed}
                  />
                  <div className="sg-list-main">
                    <strong>{offer.labelVi}</strong>
                    <span className="sg-muted">{`Giá đổi: ${costText}`}</span>
                  </div>
                  <button
                    type="button"
                    disabled={claimed}
                    className={
                      claimed
                        ? 'sg-btn sg-btn--muted sg-btn--compact'
                        : 'sg-btn sg-btn--success sg-btn--compact'
                    }
                    onClick={() => onAction({ type: 'trade_visitor', offerIndex: offer.offerIndex })}
                  >
                    {claimed ? 'Đã đổi' : 'Đổi ngay'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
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
  onSaveLeaderboard?: () => void;
  submittingScore?: boolean;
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
  onSaveLeaderboard,
  submittingScore = false,
}: SkygardenSocialTabProps) {
  const visitSprite = visitingNeighbor
    ? NPC_BY_ID[visitingNeighbor.ownerId]?.sprite ?? SKYGARDEN_NPC_NEIGHBORS[0].sprite
    : SKYGARDEN_NPC_NEIGHBORS[0].sprite;

  return (
    <div className="sg-drawer-body">
      {onSaveLeaderboard && (
        <div className="sg-banner-card">
          <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_almanac} size={40} alt="BXH" />
          <div className="sg-banner-copy">
            <strong>{`Thịnh Vượng: ${garden.prosperityScore.toLocaleString('en-US')}`}</strong>
            <span className="sg-muted">{`Thu ${garden.stats.totalHarvests} · Đột biến ${garden.stats.rareHarvests} · Khí cầu ${garden.stats.airshipsLaunched}`}</span>
          </div>
          <button
            type="button"
            disabled={submittingScore}
            className="sg-btn sg-btn--success sg-btn--compact"
            onClick={onSaveLeaderboard}
          >
            {submittingScore ? '...' : 'Lưu BXH'}
          </button>
        </div>
      )}

      {visitingNeighbor ? (
        <div className="sg-sub-section">
          <div className="sg-banner-card">
            <SkygardenSprite coord={visitSprite} size={46} alt={visitingNeighbor.ownerName} />
            <div className="sg-banner-copy">
              <strong>{`Đang thăm: ${visitingNeighbor.ownerName}`}</strong>
              <span className="sg-muted">{`Chọn ô #${selectedPlot.plotIndex + 1} để tương tác`}</span>
            </div>
            <button type="button" className="sg-btn sg-btn--muted sg-btn--compact" onClick={onLeaveNeighbor}>
              Về nhà
            </button>
          </div>
          <div className="sg-action-grid">
            <button
              type="button"
              className="sg-btn sg-btn--sky sg-btn--compact sg-icon-btn"
              onClick={() => onNeighborInteract('water', selectedPlot.plotIndex)}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_water} size={18} />
              <span>{`Tưới #${selectedPlot.plotIndex + 1} (+25V)`}</span>
            </button>
            <button
              type="button"
              className="sg-btn sg-btn--success sg-btn--compact sg-icon-btn"
              onClick={() => onNeighborInteract('clear_pest', selectedPlot.plotIndex)}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_pest_net} size={18} />
              <span>{`Bắt sâu #${selectedPlot.plotIndex + 1} (+45V)`}</span>
            </button>
            <button
              type="button"
              className="sg-btn sg-btn--danger sg-btn--compact sg-icon-btn"
              onClick={() => onNeighborInteract('steal', selectedPlot.plotIndex)}
            >
              <SkygardenSprite coord={SKYGARDEN_TOOL_SPRITES.tool_harvest} size={18} />
              <span>{`Hái trộm #${selectedPlot.plotIndex + 1}`}</span>
            </button>
          </div>
        </div>
      ) : neighbors.length > 0 ? (
        <div className="sg-sub-section">
          <div className="sg-sub-title">Hàng Xóm Tầng Mây</div>
          <div className="sg-list">
            {neighbors.map((nb, idx) => {
              const sprite =
                NPC_BY_ID[nb.targetId]?.sprite ??
                SKYGARDEN_NPC_NEIGHBORS[idx % SKYGARDEN_NPC_NEIGHBORS.length].sprite;
              return (
                <div key={nb.targetId} className="sg-list-row">
                  <SkygardenSprite coord={sprite} size={44} alt={nb.displayName} />
                  <div className="sg-list-main">
                    <strong>{`${nb.displayName}${nb.isNpc ? ' (NPC)' : ''}`}</strong>
                    <span className="sg-muted">{`Lv.${nb.level} · Chín: ${nb.ripePlots} · Sâu: ${nb.pestPlots} · Khô: ${nb.unwateredPlots}`}</span>
                  </div>
                  <button
                    type="button"
                    className="sg-btn sg-btn--sky sg-btn--compact"
                    onClick={() => onVisitNeighbor(nb.targetId)}
                  >
                    Ghé thăm
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="sg-sub-section">
        <div className="sg-sub-title">8 Linh Thú Canh Vườn Sống Động</div>
        <div className="sg-visual-grid">
          {SKYGARDEN_PETS.map((pet) => {
            const ps = garden.pets[pet.id];
            const equipped = garden.activePetId === pet.id;
            const stars = ps?.unlocked ? '★'.repeat(ps.stage) : '';
            return (
              <div key={pet.id} className={equipped ? 'sg-item-card sg-item-card--active' : 'sg-item-card'}>
                <div className="sg-item-card-top">
                  <SkygardenSprite coord={pet.sprite} size={48} alt={pet.nameVi} dimmed={!ps?.unlocked} />
                  <div className="sg-item-card-info">
                    <strong className="sg-item-title">{`${pet.nameVi} ${stars}`.trim()}</strong>
                    <span className="sg-muted">{pet.roleVi}</span>
                  </div>
                </div>
                <div className="sg-row-btns">
                  {!ps?.unlocked ? (
                    <button
                      type="button"
                      className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                      onClick={() => onAction({ type: 'unlock_pet', petId: pet.id })}
                    >
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={14} />
                      <span>{`${pet.unlockCost.toLocaleString('en-US')}V`}</span>
                    </button>
                  ) : (
                    <>
                      {equipped ? (
                        <span className="sg-active-pill">Đang canh</span>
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
                          {`Lên ★${ps.stage + 1} (${pet.evolveCosts[ps.stage - 1].toLocaleString('en-US')}V)`}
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

const ACH_CATS: readonly { id: AchievementCategory; label: string }[] = [
  { id: 'collection', label: 'Bộ Sưu Tập' },
  { id: 'farm', label: 'Nông Trại' },
  { id: 'campaign', label: 'Hành Trình' },
  { id: 'social', label: 'Cộng Đồng' },
];

export const SkygardenAlmanacTab = memo(function SkygardenAlmanacTab({
  garden,
  onAction,
}: SkygardenAlmanacTabProps) {
  const [achCat, setAchCat] = useState<AchievementCategory>('collection');
  const discoveredPlantCount = SKYGARDEN_PLANTS.filter((p) => garden.discoveredPlants[p.id]).length;
  const discoveredProdCount = SKYGARDEN_PRODUCTS.filter((p) => garden.discoveredProducts[p.id]).length;

  return (
    <div className="sg-drawer-body">
      <div className="sg-sub-section">
        <div className="sg-sub-title">24 Thành Tựu & Mốc Bách Khoa</div>
        <div className="sg-sub-tabs">
          {ACH_CATS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={achCat === c.id ? 'sg-pill sg-pill--active' : 'sg-pill'}
              onClick={() => setAchCat(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="sg-list">
          {ACHIEVEMENT_CATALOG.filter((a) => a.category === achCat).map((ach) => {
            const cur = achievementProgress(garden, ach);
            const claimed = Boolean(
              garden.achievementsClaimed?.[ach.id] || garden.claimedAlmanacMilestones[ach.id],
            );
            const ready = !claimed && cur >= ach.target;
            return (
              <div key={ach.id} className="sg-list-row">
                <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_almanac} size={32} dimmed={claimed} />
                <div className="sg-list-main">
                  <strong>{ach.labelVi}</strong>
                  <div className="sg-reward-strip">
                    <span className="sg-muted">{`${Math.min(cur, ach.target)}/${ach.target}`}</span>
                    <span className="sg-reward-chip">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={13} />
                      <span>{`+${ach.rewardGold}V`}</span>
                    </span>
                    <span className="sg-reward-chip">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={13} />
                      <span>{`+${ach.rewardGems}`}</span>
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!ready}
                  className={
                    claimed
                      ? 'sg-btn sg-btn--muted sg-btn--compact'
                      : 'sg-btn sg-btn--accent sg-btn--compact'
                  }
                  onClick={() => onAction({ type: 'claim_achievement', achievementId: ach.id })}
                >
                  {claimed ? 'Đã nhận' : ready ? 'Nhận' : 'Chưa đủ'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="sg-sub-section">
        <div className="sg-sub-title">{`Bộ Sưu Tập 36 Loài Hoa (${discoveredPlantCount}/36)`}</div>
        <div className="sg-almanac-grid">
          {SKYGARDEN_PLANTS.map((p) => {
            const seen = Boolean(garden.discoveredPlants[p.id]);
            return (
              <div key={p.id} className={seen ? 'sg-almanac-tile sg-almanac-tile--seen' : 'sg-almanac-tile'}>
                <SkygardenSprite
                  coord={p.sprite}
                  size={36}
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
        <div className="sg-sub-title">{`Bộ Sưu Tập 24 Đặc Sản (${discoveredProdCount}/24)`}</div>
        <div className="sg-almanac-grid">
          {SKYGARDEN_PRODUCTS.map((pr) => {
            const seen = Boolean(garden.discoveredProducts[pr.id]);
            return (
              <div key={pr.id} className={seen ? 'sg-almanac-tile sg-almanac-tile--seen' : 'sg-almanac-tile'}>
                <SkygardenSprite
                  coord={pr.sprite}
                  size={34}
                  alt={seen ? pr.nameVi : 'Chưa chế biến'}
                  silhouette={!seen}
                />
                <span className="sg-almanac-label">{seen ? pr.nameVi : '???'}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
