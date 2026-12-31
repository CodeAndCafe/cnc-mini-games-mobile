import { memo } from 'react';
import {
  HYBRID_RECIPE_BY_AB,
  PLANT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_MACHINES,
  SKYGARDEN_PLANTS,
  SKYGARDEN_PRODUCTS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
} from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import type { SkygardenActionPayload, SkygardenState } from './skygardenTypes';

export interface SkygardenHybridTabProps {
  garden: SkygardenState;
  parentA: string;
  parentB: string;
  activeParentSlot: 'A' | 'B';
  onSelectParentSlot: (slot: 'A' | 'B') => void;
  onSelectParentCrop: (plantId: string) => void;
  onSelectRecipePair: (a: string, b: string) => void;
  onAction: (payload: SkygardenActionPayload) => void;
}

const HYBRID_PARENT_POOL = SKYGARDEN_PLANTS.filter((p) => {
  if (!p.isHybrid) return true;
  return SKYGARDEN_PLANTS.some((h) => h.isHybrid && (h.parentA === p.id || h.parentB === p.id));
});
const HYBRID_PLANTS = SKYGARDEN_PLANTS.filter((p) => p.isHybrid);

export const SkygardenHybridTab = memo(function SkygardenHybridTab({
  garden,
  parentA,
  parentB,
  activeParentSlot,
  onSelectParentSlot,
  onSelectParentCrop,
  onSelectRecipePair,
  onAction,
}: SkygardenHybridTabProps) {
  const bench = garden.hybridBench;
  const specA = PLANT_BY_ID[parentA];
  const specB = PLANT_BY_ID[parentB];
  const haveA = garden.crops[parentA] ?? 0;
  const haveB = garden.crops[parentB] ?? 0;
  const matchedHybrid = HYBRID_RECIPE_BY_AB[`${parentA}+${parentB}`] ?? null;
  const matchedDiscovered = matchedHybrid ? Boolean(garden.discoveredPlants[matchedHybrid.id]) : false;
  const canStartSelected =
    Boolean(matchedHybrid) &&
    haveA >= 1 &&
    haveB >= 1 &&
    !bench.activeHybridId &&
    !bench.readyHybridId;

  const readySpec = bench.readyHybridId ? PLANT_BY_ID[bench.readyHybridId] : null;
  const activeSpec = bench.activeHybridId ? PLANT_BY_ID[bench.activeHybridId] : null;

  return (
    <div className="sg-drawer-body">
      <div className="sg-banner-card">
        <SkygardenSprite coord={SKYGARDEN_PROP_SPRITES.hybrid_bench} size={50} alt="Bàn Lai Tạo" />
        <div className="sg-banner-copy">
          <strong>Bàn Lai Tạo 12 Giống Bí Mật</strong>
          <span className="sg-muted">
            {readySpec
              ? `Hoàn tất: ${readySpec.nameVi}! Nhận ngay 2 hạt giống.`
              : activeSpec
                ? `Đang ủ giống ${activeSpec.nameVi} (${bench.remainingSec}s)...`
                : 'Chọn 2 loài hoa thu hoạch để ghép giống quý hiếm.'}
          </span>
        </div>
        {readySpec && (
          <button
            type="button"
            className="sg-btn sg-btn--success sg-icon-btn"
            onClick={() => onAction({ type: 'collect_hybrid' })}
          >
            <SkygardenSprite coord={readySpec.sprite} size={20} alt={readySpec.nameVi} />
            <span>Nhận x2</span>
          </button>
        )}
      </div>

      <div className="sg-hybrid-formula">
        <button
          type="button"
          className={
            activeParentSlot === 'A'
              ? 'sg-formula-slot sg-formula-slot--active'
              : 'sg-formula-slot'
          }
          onClick={() => onSelectParentSlot('A')}
        >
          {specA && <SkygardenSprite coord={specA.sprite} size={36} alt={specA.nameVi} />}
          <span className="sg-formula-name">{specA?.nameVi ?? 'Cây A'}</span>
          <small className={haveA >= 1 ? 'sg-ok-tag' : 'sg-muted'}>{`Kho: ${haveA}`}</small>
        </button>

        <span className="sg-formula-op">+</span>

        <button
          type="button"
          className={
            activeParentSlot === 'B'
              ? 'sg-formula-slot sg-formula-slot--active'
              : 'sg-formula-slot'
          }
          onClick={() => onSelectParentSlot('B')}
        >
          {specB && <SkygardenSprite coord={specB.sprite} size={36} alt={specB.nameVi} />}
          <span className="sg-formula-name">{specB?.nameVi ?? 'Cây B'}</span>
          <small className={haveB >= 1 ? 'sg-ok-tag' : 'sg-muted'}>{`Kho: ${haveB}`}</small>
        </button>

        <span className="sg-formula-op">=</span>

        <div className="sg-formula-result">
          {matchedHybrid ? (
            <>
              <SkygardenSprite
                coord={matchedHybrid.sprite}
                size={38}
                alt={matchedDiscovered ? matchedHybrid.nameVi : 'Giống lai bí ẩn'}
                silhouette={!matchedDiscovered}
              />
              <span className="sg-formula-name">
                {matchedDiscovered ? matchedHybrid.nameVi : 'Giống Bí Ẩn'}
              </span>
            </>
          ) : (
            <>
              <span className="sg-formula-unknown">?</span>
              <span className="sg-formula-name">Chưa khớp</span>
            </>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={!canStartSelected}
        className="sg-btn sg-btn--primary"
        onClick={() => onAction({ type: 'start_hybrid', parentA, parentB })}
      >
        {canStartSelected
          ? `Bắt đầu lai ${specA?.nameVi ?? ''} + ${specB?.nameVi ?? ''}`
          : matchedHybrid
            ? 'Cần ít nhất 1 nông sản mỗi loài để lai'
            : 'Chọn cặp cây khớp công thức bên dưới'}
      </button>

      <div className="sg-sub-section">
        <div className="sg-sub-title">{`Chọn cây cho Ô ${activeParentSlot} (chạm vào hình)`}</div>
        <div className="sg-crop-picker-grid">
          {HYBRID_PARENT_POOL.map((p) => {
            const count = garden.crops[p.id] ?? 0;
            const selected = (activeParentSlot === 'A' ? parentA : parentB) === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={selected ? 'sg-crop-tile sg-crop-tile--active' : 'sg-crop-tile'}
                onClick={() => onSelectParentCrop(p.id)}
              >
                <SkygardenSprite coord={p.sprite} size={32} alt={p.nameVi} dimmed={count < 1} />
                <span className="sg-crop-tile-name">{p.nameVi}</span>
                <span className={count >= 1 ? 'sg-crop-tile-qty sg-ok-tag' : 'sg-crop-tile-qty'}>
                  {`x${count}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="sg-sub-section">
        <div className="sg-sub-title">Sổ Công Thức 12 Giống Lai</div>
        <div className="sg-visual-grid">
          {HYBRID_PLANTS.map((h) => {
            const a = h.parentA ?? '';
            const b = h.parentB ?? '';
            const pA = PLANT_BY_ID[a];
            const pB = PLANT_BY_ID[b];
            const countA = garden.crops[a] ?? 0;
            const countB = garden.crops[b] ?? 0;
            const discovered = Boolean(garden.discoveredPlants[h.id]);
            const ready = countA >= 1 && countB >= 1 && !bench.activeHybridId && !bench.readyHybridId;
            return (
              <div key={h.id} className={`sg-item-card sg-rarity-${h.rarity}`}>
                <div className="sg-item-card-top">
                  <SkygardenSprite
                    coord={h.sprite}
                    size={44}
                    alt={h.nameVi}
                    silhouette={!discovered}
                  />
                  <div className="sg-item-card-info">
                    <strong className="sg-item-title">{h.nameVi}</strong>
                    <span className="sg-muted">{`Bán ${h.baseSell.toLocaleString('en-US')}V · T${h.tier + 1}`}</span>
                  </div>
                </div>
                <div className="sg-ing-row">
                  {pA && (
                    <span className={countA >= 1 ? 'sg-ing-chip sg-ing-chip--ok' : 'sg-ing-chip'}>
                      <SkygardenSprite coord={pA.sprite} size={18} alt={pA.nameVi} />
                      <span>{`${countA}/1`}</span>
                    </span>
                  )}
                  <span className="sg-muted">+</span>
                  {pB && (
                    <span className={countB >= 1 ? 'sg-ing-chip sg-ing-chip--ok' : 'sg-ing-chip'}>
                      <SkygardenSprite coord={pB.sprite} size={18} alt={pB.nameVi} />
                      <span>{`${countB}/1`}</span>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!ready}
                  className="sg-btn sg-btn--primary sg-btn--compact"
                  onClick={() => {
                    onSelectRecipePair(a, b);
                    onAction({ type: 'start_hybrid', parentA: a, parentB: b });
                  }}
                >
                  {ready ? 'Lai tạo ngay' : 'Thiếu nguyên liệu'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

export interface SkygardenCraftTabProps {
  garden: SkygardenState;
  onAction: (payload: SkygardenActionPayload) => void;
}

export const SkygardenCraftTab = memo(function SkygardenCraftTab({
  garden,
  onAction,
}: SkygardenCraftTabProps) {
  return (
    <div className="sg-drawer-body">
      <div className="sg-drawer-head">
        <strong>Xưởng Chế Biến (8 Máy · 24 Đặc Sản)</strong>
        <span className="sg-muted">Chế nông sản thành đặc sản thượng hạng</span>
      </div>

      <div className="sg-list">
        {SKYGARDEN_MACHINES.map((m) => {
          const ms = garden.machines[m.id];
          const recipes = SKYGARDEN_PRODUCTS.filter((pr) => pr.machineId === m.id);
          const readyProd = ms?.readyOutputId ? PRODUCT_BY_ID[ms.readyOutputId] : null;
          const activeProd = ms?.activeRecipeId ? PRODUCT_BY_ID[ms.activeRecipeId] : null;

          return (
            <div key={m.id} className="sg-card-block">
              <div className="sg-machine-head">
                <SkygardenSprite coord={m.sprite} size={50} alt={m.nameVi} dimmed={!ms?.owned} />
                <div className="sg-list-main">
                  <strong>{m.nameVi}</strong>
                  <span className="sg-muted">
                    {!ms?.owned
                      ? `Mở máy từ Tầng ${m.tier + 1} · Giá ${m.cost.toLocaleString('en-US')}V`
                      : readyProd
                        ? `Xong: ${readyProd.nameVi}!`
                        : activeProd
                          ? `Đang chế ${activeProd.nameVi} (${ms.remainingSec}s)...`
                          : 'Sẵn sàng chế biến'}
                  </span>
                </div>
                {!ms?.owned ? (
                  <button
                    type="button"
                    className="sg-btn sg-btn--primary sg-btn--compact sg-icon-btn"
                    onClick={() => onAction({ type: 'buy_machine', machineId: m.id })}
                  >
                    <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={16} />
                    <span>{`${m.cost.toLocaleString('en-US')}V`}</span>
                  </button>
                ) : readyProd ? (
                  <button
                    type="button"
                    className="sg-btn sg-btn--success sg-btn--compact sg-icon-btn"
                    onClick={() => onAction({ type: 'collect_craft', machineId: m.id })}
                  >
                    <SkygardenSprite coord={readyProd.sprite} size={20} alt={readyProd.nameVi} />
                    <span>Nhận</span>
                  </button>
                ) : activeProd ? (
                  <span className="sg-busy-pill">
                    <SkygardenSprite coord={activeProd.sprite} size={20} alt={activeProd.nameVi} />
                    <span>{`${ms.remainingSec}s`}</span>
                  </span>
                ) : null}
              </div>

              <div className="sg-product-grid">
                {recipes.map((pr) => {
                  const entries = Object.entries(pr.ingredients);
                  const hasIngredients = entries.every(
                    ([cid, qty]) => (garden.crops[cid] ?? 0) >= qty,
                  );
                  const canCraft =
                    Boolean(ms?.owned) && !ms.activeRecipeId && !ms.readyOutputId && hasIngredients;
                  const ownedProd = garden.products[pr.id] ?? 0;

                  return (
                    <div
                      key={pr.id}
                      className={ms?.owned ? 'sg-product-card' : 'sg-product-card sg-product-card--locked'}
                    >
                      <div className="sg-product-card-head">
                        <SkygardenSprite
                          coord={pr.sprite}
                          size={40}
                          alt={pr.nameVi}
                          dimmed={!ms?.owned}
                        />
                        <div className="sg-item-card-info">
                          <strong className="sg-item-title">{pr.nameVi}</strong>
                          <span className="sg-price-inline">
                            <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={13} />
                            <span>{`${pr.baseSell.toLocaleString('en-US')}V · ${pr.craftSec}s`}</span>
                          </span>
                          <span className="sg-muted">{`Kho: ${ownedProd}`}</span>
                        </div>
                      </div>

                      <div className="sg-ing-row">
                        {entries.map(([cid, qty]) => {
                          const plant = PLANT_BY_ID[cid];
                          const have = garden.crops[cid] ?? 0;
                          return (
                            <span
                              key={cid}
                              className={have >= qty ? 'sg-ing-chip sg-ing-chip--ok' : 'sg-ing-chip'}
                              title={plant?.nameVi ?? cid}
                            >
                              {plant && <SkygardenSprite coord={plant.sprite} size={18} alt={plant.nameVi} />}
                              <span>{`${have}/${qty}`}</span>
                            </span>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        disabled={!canCraft}
                        className="sg-btn sg-btn--sky sg-btn--compact"
                        onClick={() => onAction({ type: 'start_craft', recipeId: pr.id })}
                      >
                        {!ms?.owned ? 'Chưa mở máy' : canCraft ? 'Chế ngay' : 'Thiếu nguyên liệu'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
