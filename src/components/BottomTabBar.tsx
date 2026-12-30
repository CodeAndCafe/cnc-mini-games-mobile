import { memo } from '@lynx-js/react';

import { useNavigation, useThemeLocale } from '../store/AppContext';
import type { TabKey } from '../types/models';
import { NavIcon, type NavIconName } from './NavIcons';
import './BottomTabBar.scss';

interface TabItemConfig {
  key: TabKey;
  labelKey: string;
  icon: NavIconName;
}

const TAB_ITEMS: readonly TabItemConfig[] = [
  { key: 'minigame', labelKey: 'tabs.minigame', icon: 'minigame' },
  { key: 'leaderboard', labelKey: 'tabs.leaderboard', icon: 'trophy' },
  { key: 'account', labelKey: 'tabs.account', icon: 'account' },
];

export const BottomTabBar = memo(function BottomTabBar() {
  const { t } = useThemeLocale();
  const { activeTab, navigateTab } = useNavigation();

  const activeColor = 'var(--accent-ink)';
  const inactiveColor = 'var(--ink-muted)';

  return (
    <view className="bottom-tab-wrapper">
      <view className="bottom-tab-scroll-fade" />
      <view className="bottom-tab-bar" accessibility-traits="tabbar">
        {TAB_ITEMS.map((item) => {
          const isActive = activeTab === item.key;
          const label = t(item.labelKey);

          return (
            <view
              key={item.key}
              className={isActive ? 'bottom-tab-item bottom-tab-item--active' : 'bottom-tab-item'}
              accessibility-element={true}
              accessibility-label={label}
              accessibility-traits={isActive ? 'selected' : 'button'}
              bindtap={() => navigateTab(item.key)}
            >
              <view className="bottom-tab-icon-wrap">
                <NavIcon
                  name={item.icon}
                  size={21}
                  filled={isActive}
                  color={isActive ? activeColor : inactiveColor}
                />
              </view>
              <text
                className={
                  isActive ? 'bottom-tab-label bottom-tab-label--active' : 'bottom-tab-label'
                }
                text-maxline="1"
              >
                {label}
              </text>
            </view>
          );
        })}
      </view>
    </view>
  );
});
