import { memo } from 'react';
import { CAMPAIGN_PROP_SPRITES, SKYGARDEN_TIERS } from './skygardenCatalog';
import { totalCampaignStars } from './skygardenCore';
import { SkygardenSprite } from './SkygardenSprite';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenState,
} from './skygardenTypes';

export interface SkygardenBeanstalkRailProps {
  garden: SkygardenState;
  activeTier: number;
  isVisitingNeighbor: boolean;
  sheetState?: 'closed' | 'open' | 'expanded';
  onSelectTier: (tierIndex: number) => void;
  onUnlockNextTier: (tierIndex: number) => void;
}

export const SkygardenBeanstalkRail = memo(function SkygardenBeanstalkRail({
  garden,
  activeTier,
  isVisitingNeighbor,
  sheetState = 'closed',
  onSelectTier,
  onUnlockNextTier,
}: SkygardenBeanstalkRailProps) {
  const nextTier =
    !isVisitingNeighbor && garden.unlockedTiers < SKYGARDEN_TIERS.length
      ? SKYGARDEN_TIERS[garden.unlockedTiers]
      : null;
  const stars = totalCampaignStars(garden);
  const canUnlockNext = Boolean(
    nextTier &&
      (garden.level >= nextTier.unlockLevel ||
        garden.gold >= nextTier.unlockGold ||
        (nextTier.unlockStars > 0 && stars >= nextTier.unlockStars)),
  );

  // Render unlocked floors plus the next 1 locked floor (top-down) so compact landscape never clips T1..T3
  const maxVisible = Math.min(
    SKYGARDEN_TIERS.length,
    isVisitingNeighbor ? garden.unlockedTiers : garden.unlockedTiers + 1,
  );
  const orderedTiers = SKYGARDEN_TIERS.slice(0, maxVisible).reverse();

  return (
    <nav
      className="sg-beanstalk-rail"
      data-sheet-state={sheetState}
      aria-label="Thang mây 10 tầng"
    >
      {nextTier && (
        <button
          type="button"
          className={
            canUnlockNext
              ? 'sg-beanstalk-unlock sg-beanstalk-unlock--ready'
              : 'sg-beanstalk-unlock'
          }
          title={`Mở ${nextTier.nameVi} (Lv.${nextTier.unlockLevel} / ${nextTier.unlockStars} Sao / ${nextTier.unlockGold.toLocaleString('en-US')}V)`}
          onClick={() => onUnlockNextTier(nextTier.index)}
        >
          <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.beanstalk_node} size={20} alt="Mở tầng mới" />
          <span className="sg-beanstalk-unlock-lbl">{`+T${nextTier.index + 1}`}</span>
        </button>
      )}

      <div className="sg-beanstalk-list">
        {orderedTiers.map((tier) => {
          const unlocked = tier.index < garden.unlockedTiers;
          const active = activeTier === tier.index;
          const start = tier.index * SKYGARDEN_PLOTS_PER_TIER;
          const plots = garden.plots.slice(start, start + SKYGARDEN_PLOTS_PER_TIER);
          const hasRipe = unlocked && plots.some((p) => p.plantId && p.progress >= SKYGARDEN_PROGRESS_MAX);
          const hasPest = unlocked && plots.some((p) => p.pest !== 'none');

          return (
            <button
              key={tier.index}
              type="button"
              className={[
                'sg-floor-node',
                `sg-floor-node--${tier.skyTheme}`,
                active ? 'sg-floor-node--active' : '',
                !unlocked ? 'sg-floor-node--locked' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={tier.nameVi}
              onClick={() => {
                if (unlocked) onSelectTier(tier.index);
                else if (!isVisitingNeighbor && tier.index === garden.unlockedTiers) {
                  onUnlockNextTier(tier.index);
                }
              }}
            >
              <span>{unlocked ? `T${tier.index + 1}` : `🔒${tier.index + 1}`}</span>
              {hasRipe && <i className="sg-floor-pip sg-floor-pip--ripe" />}
              {hasPest && <i className="sg-floor-pip sg-floor-pip--pest" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
});
