import { memo, useState } from 'react';
import {
  BOOSTER_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_GEMS,
  SKYGARDEN_PLANTS,
  SKYGARDEN_POTS,
  SKYGARDEN_TOOL_SPRITES,
  enhancePotCost,
  enhanceSuccessBps,
} from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import {
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenActionPayload,
  type SkygardenPlotState,
  type SkygardenSpriteCoord,
  type SkygardenState,
} from './skygardenTypes';

export interface SkygardenRadialWheelProps {
  garden: SkygardenState;
  plot: SkygardenPlotState;
  anchorX: number;
  anchorY: number;
  stageWidth: number;
  stageHeight: number;
  onAction: (payload: SkygardenActionPayload) => void;
  onOpenShopSub: (sub: 'seeds' | 'pots' | 'gems' | 'boosters') => void;
  onClose: () => void;
}

interface RadialNode {
  id: string;
  label: string;
  sub?: string;
  sprite: SkygardenSpriteCoord;
  tone: 'emerald' | 'sky' | 'gold' | 'violet' | 'rose';
  onClick: () => void;
}

export const SkygardenRadialWheel = memo(function SkygardenRadialWheel({
  garden,
  plot,
  anchorX,
  anchorY,
  stageWidth,
  stageHeight,
  onAction,
  onOpenShopSub,
  onClose,
}: SkygardenRadialWheelProps) {
  const [subRing, setSubRing] = useState<'main' | 'boosters' | 'info'>('main');

  const radius = stageWidth < 430 || stageHeight < 440 ? 58 : 68;
  const padX = radius + 44;
  const padTop = Math.min(radius + 72, Math.floor(stageHeight * 0.38));
  const padBot = Math.min(radius + 84, Math.floor(stageHeight * 0.38));
  const cx = Math.max(padX, Math.min(Math.max(padX, stageWidth - padX), anchorX));
  const cy = Math.max(padTop, Math.min(Math.max(padTop, stageHeight - padBot), anchorY));

  const potSpec = plot.potId ? POT_BY_ID[plot.potId] : null;
  const plantSpec = plot.plantId ? PLANT_BY_ID[plot.plantId] : null;
  const pct = Math.min(100, Math.floor(plot.progress / 100));

  const nodes: RadialNode[] = [];

  if (!plot.potId) {
    // Empty pedestal -> quick-place top 4 owned or affordable pots + Shop
    const topPots = [...SKYGARDEN_POTS]
      .sort((a, b) => {
        const ownDiff = (garden.sparePots[b.id] ?? 0) - (garden.sparePots[a.id] ?? 0);
        if (ownDiff !== 0) return ownDiff;
        return a.cost - b.cost;
      })
      .slice(0, 4);
    for (const p of topPots) {
      const owned = garden.sparePots[p.id] ?? 0;
      nodes.push({
        id: `pot-${p.id}`,
        label: p.nameVi.replace('Chậu ', ''),
        sub: owned > 0 ? `x${owned}` : `${p.cost}V`,
        sprite: p.sprite,
        tone: 'gold',
        onClick: () => {
          onAction({ type: 'place_pot', plotIndex: plot.plotIndex, potId: p.id });
          onClose();
        },
      });
    }
    nodes.push({
      id: 'open-pots',
      label: 'Kho Chậu',
      sprite: SKYGARDEN_TOOL_SPRITES.tool_enhance,
      tone: 'sky',
      onClick: () => {
        onClose();
        onOpenShopSub('pots');
      },
    });
  } else if (!plot.plantId) {
    // Empty pot -> Radial Seed Fan + Enhance + Swap Pot
    const topSeeds = SKYGARDEN_PLANTS.filter(
      (p) => (garden.seeds[p.id] ?? 0) > 0 || (!p.isHybrid && p.tier < garden.unlockedTiers),
    )
      .sort((a, b) => {
        const ownDiff = (garden.seeds[b.id] ?? 0) - (garden.seeds[a.id] ?? 0);
        if (ownDiff !== 0) return ownDiff;
        return b.baseSell - a.baseSell;
      })
      .slice(0, 4);

    for (const s of topSeeds) {
      const owned = garden.seeds[s.id] ?? 0;
      nodes.push({
        id: `seed-${s.id}`,
        label: s.nameVi.split(' ').slice(0, 2).join(' '),
        sub: owned > 0 ? `x${owned}` : `${s.seedCost}V`,
        sprite: s.sprite,
        tone: 'emerald',
        onClick: () => {
          onAction({ type: 'plant', plotIndex: plot.plotIndex, plantId: s.id });
          onClose();
        },
      });
    }
    if (potSpec && plot.potLevel < 10) {
      nodes.push({
        id: 'enh',
        label: `Nâng +${plot.potLevel + 1}`,
        sprite: SKYGARDEN_TOOL_SPRITES.tool_enhance,
        tone: 'violet',
        onClick: () => onAction({ type: 'enhance_pot', plotIndex: plot.plotIndex }),
      });
    }
  } else if (subRing === 'boosters') {
    const plotBoosters = ['quick_dew', 'golden_fertilizer', 'mutation_serum'] as const;
    for (const bid of plotBoosters) {
      const spec = BOOSTER_BY_ID[bid];
      if (!spec) continue;
      const bag = garden.boostersBag?.[bid] ?? 0;
      nodes.push({
        id: `b-${bid}`,
        label: spec.nameVi.split(' ').slice(0, 2).join(' '),
        sub: bag > 0 ? `x${bag}` : `${spec.costGold}V`,
        sprite: spec.sprite,
        tone: bid === 'mutation_serum' ? 'violet' : bid === 'golden_fertilizer' ? 'gold' : 'sky',
        onClick: () => {
          onAction({ type: 'use_booster', boosterId: bid, plotIndex: plot.plotIndex });
          onClose();
        },
      });
    }
    nodes.push({
      id: 'back-main',
      label: 'Quay lại',
      sprite: SKYGARDEN_TOOL_SPRITES.tool_water,
      tone: 'rose',
      onClick: () => setSubRing('main'),
    });
  } else {
    // Growing or ripe plot
    if (plot.progress >= SKYGARDEN_PROGRESS_MAX) {
      nodes.push({
        id: 'harvest',
        label: 'Thu Hoạch',
        sprite: SKYGARDEN_TOOL_SPRITES.tool_harvest,
        tone: 'emerald',
        onClick: () => {
          onAction({ type: 'harvest', plotIndex: plot.plotIndex });
          onClose();
        },
      });
    } else if (!plot.watered) {
      nodes.push({
        id: 'water',
        label: 'Tưới +20%',
        sprite: SKYGARDEN_TOOL_SPRITES.tool_water,
        tone: 'sky',
        onClick: () => {
          onAction({ type: 'water', plotIndex: plot.plotIndex });
          onClose();
        },
      });
    }
    if (plot.pest !== 'none') {
      nodes.push({
        id: 'pest',
        label: plot.pest === 'crow' ? 'Đuổi Quạ' : 'Bắt Sâu',
        sprite: SKYGARDEN_TOOL_SPRITES.tool_pest_net,
        tone: 'rose',
        onClick: () => {
          onAction({ type: 'clear_pest', plotIndex: plot.plotIndex });
          onClose();
        },
      });
    }
    if (plot.progress < SKYGARDEN_PROGRESS_MAX) {
      nodes.push({
        id: 'boost',
        label: 'Vật Phẩm',
        sprite: BOOSTER_BY_ID.quick_dew.sprite,
        tone: 'gold',
        onClick: () => setSubRing('boosters'),
      });
    }
    if (potSpec && plot.potLevel < 10) {
      const cost = enhancePotCost(potSpec.tier, plot.potLevel);
      const pctOk = Math.round(enhanceSuccessBps(plot.potLevel, plot.potPityBps) / 100);
      nodes.push({
        id: 'enh',
        label: `Nâng +${plot.potLevel + 1}`,
        sub: `${cost.gold}V · ${pctOk}%`,
        sprite: SKYGARDEN_TOOL_SPRITES.tool_enhance,
        tone: 'violet',
        onClick: () => onAction({ type: 'enhance_pot', plotIndex: plot.plotIndex }),
      });
    }
    nodes.push({
      id: 'gem',
      label: 'Khảm Ngọc',
      sprite: SKYGARDEN_GEMS[1]?.sprite ?? SKYGARDEN_GEMS[0].sprite,
      tone: 'sky',
      onClick: () => {
        onClose();
        onOpenShopSub('gems');
      },
    });
    nodes.push({
      id: 'info',
      label: 'Chi Tiết',
      sub: `${pct}%`,
      sprite: plantSpec?.sprite ?? SKYGARDEN_TOOL_SPRITES.tool_harvest,
      tone: 'emerald',
      onClick: () => setSubRing((prev) => (prev === 'info' ? 'main' : 'info')),
    });
  }

  return (
    <div
      className="sg-radial-layer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sg-radial-anchor" style={{ left: `${cx}px`, top: `${cy}px` }}>
        <button
          type="button"
          className="sg-radial-center"
          aria-label="Đóng vòng tròn thao tác"
          onClick={onClose}
        >
          {`#${plot.plotIndex + 1}`}
        </button>

        {nodes.map((node, idx) => {
          const angle = -Math.PI / 2 + (idx / Math.max(1, nodes.length)) * Math.PI * 2;
          const nx = Math.cos(angle) * radius;
          const ny = Math.sin(angle) * radius;
          return (
            <button
              key={node.id}
              type="button"
              className={`sg-radial-node sg-radial-node--${node.tone}`}
              style={{
                transform: `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`,
                animationDelay: `${idx * 35}ms`,
              }}
              onClick={node.onClick}
            >
              <SkygardenSprite coord={node.sprite} size={24} alt={node.label} />
              <span className="sg-radial-lbl">{node.label}</span>
              {node.sub && <span className="sg-radial-sub">{node.sub}</span>}
            </button>
          );
        })}

        {subRing === 'info' && plantSpec && (
          <div className="sg-radial-info-card">
            <strong>{`${plantSpec.nameVi} (${pct}%)`}</strong>
            <span>{`${potSpec?.nameVi ?? 'Chậu'} +${plot.potLevel} · ${plot.watered ? 'Đã tưới (+20%)' : 'Chưa tưới'}`}</span>
            <span>{`Giá gốc: ${plantSpec.baseSell.toLocaleString('en-US')}V · XP: +${plantSpec.xp}`}</span>
          </div>
        )}
      </div>
    </div>
  );
});
