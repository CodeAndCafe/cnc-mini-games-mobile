import { memo } from 'react';
import {
  GEM_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_SHEET_META,
  growthStage,
} from './skygardenCatalog';
import type {
  SkygardenMutationTier,
  SkygardenPestType,
  SkygardenSpriteCoord,
} from './skygardenTypes';

export interface SkygardenSpriteProps {
  coord: SkygardenSpriteCoord;
  size?: number;
  alt?: string;
  dimmed?: boolean;
  silhouette?: boolean;
  className?: string;
}

export const SkygardenSprite = memo(function SkygardenSprite({
  coord,
  size = 44,
  alt = '',
  dimmed = false,
  silhouette = false,
  className = '',
}: SkygardenSpriteProps) {
  const meta = SKYGARDEN_SHEET_META[coord.sheet];
  const posX = meta.cols > 1 ? (coord.col / (meta.cols - 1)) * 100 : 0;
  const posY = meta.rows > 1 ? (coord.row / (meta.rows - 1)) * 100 : 0;
  const classes = [
    'sg-sprite',
    dimmed ? 'sg-sprite--dim' : '',
    silhouette ? 'sg-sprite--silhouette' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={classes}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundImage: `url(${meta.url})`,
        backgroundSize: `${meta.cols * 100}% ${meta.rows * 100}%`,
        backgroundPosition: `${posX}% ${posY}%`,
      }}
    />
  );
});

export interface SkygardenPlotBadgeProps {
  potId: string;
  potLevel: number;
  plantId: string;
  progress: number;
  mutation: SkygardenMutationTier;
  gemId: string;
  pest: SkygardenPestType;
  size?: number;
}

export const SkygardenPlotBadge = memo(function SkygardenPlotBadge({
  potId,
  potLevel,
  plantId,
  progress,
  mutation,
  gemId,
  pest,
  size = 66,
}: SkygardenPlotBadgeProps) {
  const pot = potId ? POT_BY_ID[potId] : null;
  const plant = plantId ? PLANT_BY_ID[plantId] : null;
  const gem = gemId ? GEM_BY_ID[gemId] : null;
  const stg = growthStage(progress);
  const plantSize = Math.round(size * (stg === 0 ? 0.44 : stg === 1 ? 0.56 : stg === 2 ? 0.68 : 0.78));
  const potSize = Math.round(size * 0.7);

  return (
    <div
      className={
        mutation !== 'none'
          ? `sg-plot-badge sg-plot-badge--${mutation}`
          : 'sg-plot-badge'
      }
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      {pot ? (
        <div className="sg-plot-badge-pot">
          <SkygardenSprite coord={pot.sprite} size={potSize} alt={pot.nameVi} />
        </div>
      ) : (
        <span className="sg-plot-badge-empty">+</span>
      )}

      {plant && (
        <div className="sg-plot-badge-plant">
          <SkygardenSprite coord={plant.sprite} size={plantSize} alt={plant.nameVi} />
        </div>
      )}

      {pot && potLevel > 0 && <span className="sg-plot-badge-lvl">{`+${potLevel}`}</span>}

      {gem && (
        <span className="sg-plot-badge-gem" title={gem.nameVi}>
          <SkygardenSprite coord={gem.sprite} size={20} alt={gem.nameVi} />
        </span>
      )}

      {pest !== 'none' && (
        <span className="sg-plot-badge-pest">{pest === 'crow' ? 'Quạ' : 'Sâu'}</span>
      )}
    </div>
  );
});
