import { memo } from 'react';
import {
  PLANT_BY_ID,
  POT_BY_ID,
  PRODUCT_BY_ID,
  SKYGARDEN_GUIDE_STEPS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_TIERS,
  SKYGARDEN_TOOL_SPRITES,
  SKYGARDEN_UI_ICON_SPRITES,
  SKYGARDEN_WEATHER_CATALOG,
} from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenPlotState,
  type SkygardenSpriteCoord,
  type SkygardenState,
  type SkygardenWeatherId,
} from './skygardenTypes';

export interface NextStepHint {
  sprite: SkygardenSpriteCoord;
  text: string;
  ctaLabel: string;
  actionKind:
    | 'harvest'
    | 'pest'
    | 'water'
    | 'plant'
    | 'pot'
    | 'airship'
    | 'craft'
    | 'hybrid'
    | 'tier'
    | 'shop'
    | 'neighbor';
  plotIndex?: number;
}

export function computeNextStepHint(
  garden: SkygardenState,
  selectedPlot: SkygardenPlotState,
  visitingNeighbor: SkygardenState | null,
): NextStepHint {
  if (visitingNeighbor) {
    return {
      sprite: SKYGARDEN_TOOL_SPRITES.tool_water,
      text: `Đang thăm ${visitingNeighbor.ownerName}: chạm ô cây rồi chọn Tưới giúp, Bắt sâu hoặc Hái trộm!`,
      ctaLabel: 'Tương tác',
      actionKind: 'neighbor',
    };
  }

  const unlockedSlots = garden.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER;
  const unlockedPlots = garden.plots.slice(0, unlockedSlots);

  const pestPlot = unlockedPlots.find((p) => p.pest !== 'none');
  if (pestPlot) {
    return {
      sprite: SKYGARDEN_TOOL_SPRITES.tool_pest_net,
      text: `Ô #${pestPlot.plotIndex + 1} có sâu mây! Chạm ngay để giữ tốc độ & nhận thưởng Vàng.`,
      ctaLabel: `Bắt sâu #${pestPlot.plotIndex + 1}`,
      actionKind: 'pest',
      plotIndex: pestPlot.plotIndex,
    };
  }

  const ripePlot = unlockedPlots.find((p) => p.plantId && p.progress >= SKYGARDEN_PROGRESS_MAX);
  if (ripePlot) {
    const plantName = PLANT_BY_ID[ripePlot.plantId]?.nameVi ?? 'Hoa';
    return {
      sprite: SKYGARDEN_TOOL_SPRITES.tool_harvest,
      text: `${plantName} tại ô #${ripePlot.plotIndex + 1} đã nở rộ! Vuốt hoặc chạm để thu hoạch.`,
      ctaLabel: `Thu #${ripePlot.plotIndex + 1}`,
      actionKind: 'harvest',
      plotIndex: ripePlot.plotIndex,
    };
  }

  if (garden.hybridBench.readyHybridId) {
    return {
      sprite: SKYGARDEN_PROP_SPRITES.hybrid_bench,
      text: `Giống lai ${PLANT_BY_ID[garden.hybridBench.readyHybridId]?.nameVi ?? ''} đã hoàn tất!`,
      ctaLabel: 'Nhận giống lai',
      actionKind: 'hybrid',
    };
  }

  const readyMachine = Object.values(garden.machines).find((m) => m.owned && m.readyOutputId);
  if (readyMachine) {
    const prodName = PRODUCT_BY_ID[readyMachine.readyOutputId]?.nameVi ?? 'Đặc sản';
    return {
      sprite: PRODUCT_BY_ID[readyMachine.readyOutputId]?.sprite ?? SKYGARDEN_GUIDE_STEPS[2].sprite,
      text: `Xưởng đã chế xong ${prodName}! Mở Xưởng để nhận ngay.`,
      ctaLabel: 'Mở Xưởng',
      actionKind: 'craft',
    };
  }

  const fulfillableCrate = garden.airship.crates.find((c) => {
    if (c.fulfilled) return false;
    const have =
      c.itemKind === 'product' ? garden.products[c.itemId] ?? 0 : garden.crops[c.itemId] ?? 0;
    return have >= c.quantity;
  });
  if (fulfillableCrate) {
    return {
      sprite: SKYGARDEN_PROP_SPRITES.airship,
      text: 'Đủ nông sản giao Khinh Khí Cầu nhận Vàng, Bụi Sao & rương Ngọc lớn!',
      ctaLabel: 'Giao Khí Cầu',
      actionKind: 'airship',
    };
  }

  const dryPlot = unlockedPlots.find(
    (p) => p.plantId && !p.watered && p.progress < SKYGARDEN_PROGRESS_MAX,
  );
  if (dryPlot) {
    return {
      sprite: SKYGARDEN_TOOL_SPRITES.tool_water,
      text: `Tưới nước ô #${dryPlot.plotIndex + 1} để tăng +20% tốc độ lớn ngay!`,
      ctaLabel: `Tưới #${dryPlot.plotIndex + 1}`,
      actionKind: 'water',
      plotIndex: dryPlot.plotIndex,
    };
  }

  const emptyPotPlot = unlockedPlots.find((p) => p.potId && !p.plantId);
  if (emptyPotPlot) {
    return {
      sprite: SKYGARDEN_GUIDE_STEPS[0].sprite,
      text: `Ô #${emptyPotPlot.plotIndex + 1} đã sẵn chậu trống! Chạm chậu mở Vòng Tròn gieo hạt.`,
      ctaLabel: `Gieo ô #${emptyPotPlot.plotIndex + 1}`,
      actionKind: 'plant',
      plotIndex: emptyPotPlot.plotIndex,
    };
  }

  const noPotPlot = unlockedPlots.find((p) => !p.potId);
  if (noPotPlot && ((garden.sparePots.terracotta ?? 0) > 0 || garden.gold >= 80)) {
    return {
      sprite: POT_BY_ID.terracotta.sprite,
      text: `Ô #${noPotPlot.plotIndex + 1} còn trống chậu! Chạm để đặt thêm chậu phép.`,
      ctaLabel: `Đặt chậu #${noPotPlot.plotIndex + 1}`,
      actionKind: 'pot',
      plotIndex: noPotPlot.plotIndex,
    };
  }

  const nextTier = garden.unlockedTiers < SKYGARDEN_TIERS.length ? SKYGARDEN_TIERS[garden.unlockedTiers] : null;
  if (nextTier && (garden.level >= nextTier.unlockLevel || garden.gold >= nextTier.unlockGold)) {
    return {
      sprite: SKYGARDEN_UI_ICON_SPRITES.icon_almanac,
      text: `Đã đủ điều kiện mở ${nextTier.nameVi} (+8 ô trồng & hoa quý mới)!`,
      ctaLabel: 'Mở tầng mới',
      actionKind: 'tier',
    };
  }

  return {
    sprite: SKYGARDEN_TOOL_SPRITES.tool_enhance,
    text: `Ô #${selectedPlot.plotIndex + 1}: cường hóa chậu +10, đặt Trang Trí hoặc chinh phục 18 màn Hành Trình!`,
    ctaLabel: 'Vườn',
    actionKind: 'shop',
  };
}

export interface SkygardenNextStepBarProps {
  hint: NextStepHint;
  onExecute: (hint: NextStepHint) => void;
}

export const SkygardenNextStepBar = memo(function SkygardenNextStepBar({
  hint,
  onExecute,
}: SkygardenNextStepBarProps) {
  return (
    <div className="sg-next-step-bar">
      <SkygardenSprite coord={hint.sprite} size={30} alt={hint.ctaLabel} className="sg-next-step-icon" />
      <span className="sg-next-step-text">{hint.text}</span>
      <button
        type="button"
        className="sg-btn sg-btn--sky sg-next-step-cta"
        onClick={() => onExecute(hint)}
      >
        {hint.ctaLabel}
      </button>
    </div>
  );
});

export interface SkygardenVisualGuideProps {
  open: boolean;
  onClose: () => void;
}

const WEATHER_ORDER: readonly SkygardenWeatherId[] = [
  'sunny',
  'rainy',
  'sakura_breeze',
  'crystal_mist',
  'meteor_shower',
  'aurora_storm',
];

export const SkygardenVisualGuide = memo(function SkygardenVisualGuide({
  open,
  onClose,
}: SkygardenVisualGuideProps) {
  if (!open) return null;

  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Hướng dẫn nhanh Vườn Mây">
      <div className="sg-modal-card sg-cozy-modal sg-guide-modal">
        <div className="sg-drawer-head">
          <h3 className="sg-modal-title">Hướng Dẫn Nhanh Vườn Mây 2.0</h3>
          <button type="button" className="sg-btn sg-btn--muted sg-btn--compact" onClick={onClose}>
            Đóng
          </button>
        </div>

        <div className="sg-guide-grid">
          {SKYGARDEN_GUIDE_STEPS.map((step) => (
            <div key={step.id} className="sg-guide-card">
              <SkygardenSprite coord={step.sprite} size={44} alt={step.titleVi} />
              <div className="sg-guide-copy">
                <strong>{step.titleVi}</strong>
                <span className="sg-muted">{step.descVi}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="sg-sub-section">
          <div className="sg-sub-title">6 Thời Tiết Động (Đổi mỗi 3 phút)</div>
          <div className="sg-weather-legend-grid">
            {WEATHER_ORDER.map((wid) => {
              const w = SKYGARDEN_WEATHER_CATALOG[wid];
              return (
                <div key={wid} className="sg-weather-legend-item">
                  {w.sprite && <SkygardenSprite coord={w.sprite} size={30} alt={w.nameVi} />}
                  <div className="sg-guide-copy">
                    <strong>{w.nameVi}</strong>
                    <span className="sg-muted">{w.buffHintVi ?? ''}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button type="button" className="sg-btn sg-btn--primary" onClick={onClose}>
          Bắt Đầu Làm Vườn!
        </button>
      </div>
    </div>
  );
});
