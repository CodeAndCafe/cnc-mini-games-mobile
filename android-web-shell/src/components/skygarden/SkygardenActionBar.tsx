import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { PLANT_BY_ID, SKYGARDEN_TIERS, SKYGARDEN_TOOL_SPRITES } from './skygardenCatalog';
import { totalCampaignStars } from './skygardenEngine';
import { tierJobs, type SkygardenHint } from './skygardenScene';
import { SkygardenSprite } from './SkygardenSprite';
import type { SkygardenActionPayload, SkygardenState } from './skygardenTypes';

export function SkygardenHintBar({
  hint,
  onFollow,
}: {
  hint: SkygardenHint;
  onFollow: (hint: SkygardenHint) => void;
}) {
  return (
    <div className="sg-hint-bar">
      <SkygardenSprite coord={hint.sprite} size={26} />
      <span className="sg-hint-text">{hint.text}</span>
      <button type="button" className="sg-btn sg-btn--sky sg-btn--compact" onClick={() => onFollow(hint)}>
        {hint.ctaLabel}
      </button>
    </div>
  );
}

export interface SkygardenActionBarProps {
  garden: SkygardenState;
  activeTier: number;
  isVisiting: boolean;
  selectedSeedId: string;
  onSelectTier: (tier: number) => void;
  onUnlockTier: (tier: number) => void;
  onAction: (payload: SkygardenActionPayload) => void;
  onPickSeed: () => void;
}

/** Tier menu on the left, everything that can be done on this tier in one press on the right. */
export const SkygardenActionBar = memo(function SkygardenActionBar({
  garden,
  activeTier,
  isVisiting,
  selectedSeedId,
  onSelectTier,
  onUnlockTier,
  onAction,
  onPickSeed,
}: SkygardenActionBarProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tiers = useMemo(
    () => Array.from({ length: garden.unlockedTiers }, (_, t) => tierJobs(garden, t)),
    [garden],
  );
  const jobs = tiers[activeTier] ?? tierJobs(garden, activeTier);
  const elsewhere = tiers.some((j, t) => t !== activeTier && (j.ripe.length > 0 || j.pests.length > 0));

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const seed = PLANT_BY_ID[selectedSeedId] ?? PLANT_BY_ID.sunflower;
  const affordable = (garden.seeds[seed.id] ?? 0) + Math.floor(garden.gold / Math.max(1, seed.seedCost));
  const plantable = jobs.empty.slice(0, affordable);
  const stars = totalCampaignStars(garden);

  const quick = isVisiting
    ? []
    : [
        {
          id: 'pests',
          label: 'Đuổi sâu',
          plots: jobs.pests,
          sprite: SKYGARDEN_TOOL_SPRITES.tool_pest_net,
          tone: 'danger',
          run: () => jobs.pests.forEach((plotIndex) => onAction({ type: 'clear_pest', plotIndex })),
        },
        {
          id: 'harvest',
          label: 'Thu hoạch',
          plots: jobs.ripe,
          sprite: SKYGARDEN_TOOL_SPRITES.tool_harvest,
          tone: 'gold',
          run: () => onAction({ type: 'batch_harvest', plotIndices: jobs.ripe }),
        },
        {
          id: 'water',
          label: 'Tưới',
          plots: jobs.dry,
          sprite: SKYGARDEN_TOOL_SPRITES.tool_water,
          tone: 'sky',
          run: () => onAction({ type: 'batch_water', plotIndices: jobs.dry }),
        },
        {
          id: 'plant',
          label: 'Gieo',
          plots: plantable,
          sprite: seed.sprite,
          tone: 'success',
          run: () => onAction({ type: 'batch_plant', plotIndices: plantable, plantId: seed.id }),
        },
      ].filter((q) => q.plots.length > 0);

  const shown = SKYGARDEN_TIERS.slice(0, garden.unlockedTiers + (isVisiting ? 0 : 1));

  return (
    <div className="sg-action-bar" ref={rootRef}>
      <div className="sg-tier-wrap">
        <button
          type="button"
          className="sg-tier-btn"
          aria-expanded={open}
          aria-label={`Tầng ${activeTier + 1}: ${SKYGARDEN_TIERS[activeTier]?.nameVi ?? ''}. Đổi tầng`}
          onClick={() => setOpen((v) => !v)}
        >
          {`Tầng ${activeTier + 1} ${open ? '▾' : '▴'}`}
          {elsewhere && <span className="sg-tier-dot" />}
        </button>
        {open && (
          <ul className="sg-tier-menu">
            {shown.map((spec, t) => {
              const locked = t >= garden.unlockedTiers;
              const free = garden.level >= spec.unlockLevel || (spec.unlockStars > 0 && stars >= spec.unlockStars);
              const j = tiers[t];
              return (
                <li key={spec.index}>
                  <button
                    type="button"
                    className={t === activeTier ? 'sg-tier-item sg-tier-item--active' : 'sg-tier-item'}
                    disabled={locked && !free && garden.gold < spec.unlockGold}
                    onClick={() => {
                      setOpen(false);
                      if (locked) onUnlockTier(t);
                      else onSelectTier(t);
                    }}
                  >
                    <span className="sg-tier-num">{locked ? '🔒' : t + 1}</span>
                    <span className="sg-tier-copy">
                      <strong>{spec.nameVi}</strong>
                      {locked && (
                        <span className="sg-muted">
                          {free
                            ? 'Mở miễn phí ngay!'
                            : `Mở bằng ${spec.unlockGold.toLocaleString('vi-VN')} vàng, hoặc cấp ${spec.unlockLevel}${spec.unlockStars > 0 ? `, hoặc ${spec.unlockStars} sao` : ''}`}
                        </span>
                      )}
                    </span>
                    {j?.pests.length ? (
                      <span className="sg-tier-tag sg-tier-tag--pest">{`${j.pests.length} sâu`}</span>
                    ) : j?.ripe.length ? (
                      <span className="sg-tier-tag">{`${j.ripe.length} chín`}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="sg-quick-row">
        {quick.map((q) => (
          <button
            key={q.id}
            type="button"
            className={`sg-btn sg-btn--${q.tone} sg-quick-btn`}
            aria-label={`${q.label} ${q.plots.length} ô`}
            onClick={q.run}
          >
            <SkygardenSprite coord={q.sprite} size={22} />
            <span>{q.label}</span>
            <span className="sg-quick-count">{q.plots.length}</span>
          </button>
        ))}
        {!isVisiting && jobs.empty.length > 0 && (
          <button type="button" className="sg-btn sg-btn--muted sg-quick-btn" onClick={onPickSeed}>
            Chọn hạt
          </button>
        )}
      </div>
    </div>
  );
});
