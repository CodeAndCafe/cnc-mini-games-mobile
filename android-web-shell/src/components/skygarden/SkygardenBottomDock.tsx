import { memo } from 'react';
import {
  CAMPAIGN_PROP_SPRITES,
  MACHINE_BY_ID,
  PET_BY_ID,
  SKYGARDEN_GUIDE_STEPS,
  SKYGARDEN_PROP_SPRITES,
} from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import type { SkygardenSpriteCoord } from './skygardenTypes';

export type SkygardenDockId = 'garden' | 'journey' | 'workshop' | 'airship' | 'community';

export interface SkygardenBottomDockProps {
  activeDock: SkygardenDockId | null;
  badges: Partial<Record<SkygardenDockId, number>>;
  onToggleDock: (dock: SkygardenDockId) => void;
}

const DOCK_ITEMS: readonly {
  id: SkygardenDockId;
  label: string;
  sprite: SkygardenSpriteCoord;
  tone: string;
}[] = [
  { id: 'garden', label: 'Vườn', sprite: SKYGARDEN_GUIDE_STEPS[0].sprite, tone: 'emerald' },
  { id: 'journey', label: 'Hành Trình', sprite: CAMPAIGN_PROP_SPRITES.campaign_flag, tone: 'gold' },
  { id: 'workshop', label: 'Xưởng', sprite: MACHINE_BY_ID.juice_press.sprite, tone: 'sky' },
  { id: 'airship', label: 'Khí Cầu', sprite: SKYGARDEN_PROP_SPRITES.airship, tone: 'coral' },
  { id: 'community', label: 'Cộng Đồng', sprite: PET_BY_ID.cloud_puppy.sprite, tone: 'violet' },
];

export const SkygardenBottomDock = memo(function SkygardenBottomDock({
  activeDock,
  badges,
  onToggleDock,
}: SkygardenBottomDockProps) {
  return (
    <nav className="sg-bottom-dock" aria-label="Thanh điều hướng Vườn Mây">
      {DOCK_ITEMS.map((item) => {
        const active = activeDock === item.id;
        const count = badges[item.id] ?? 0;
        return (
          <button
            key={item.id}
            type="button"
            className={[
              'sg-dock-btn',
              `sg-dock-btn--${item.tone}`,
              active ? 'sg-dock-btn--active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-pressed={active}
            onClick={() => onToggleDock(item.id)}
          >
            <span className="sg-dock-icon-wrap">
              <SkygardenSprite coord={item.sprite} size={26} alt={item.label} />
              {count > 0 && <span className="sg-dock-pip">{count > 9 ? '9+' : count}</span>}
            </span>
            <span className="sg-dock-lbl">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
});
