import { memo, useCallback } from '@lynx-js/react';

import { useAuth, useNavigation, useThemeLocale } from '../store/AppContext';
import type { ScreenRoute } from '../types/models';
import type { TranslateFn } from '../utils/time';
import { BrandLogo } from './BrandLogo';
import { NavIcon } from './NavIcons';
import './HeaderBar.scss';

function getChildHeaderTitle(routeName: ScreenRoute['name'], t: TranslateFn): string | null {
  switch (routeName) {
    case 'login':
      return t('pages.login.title');
    case 'register':
      return t('pages.register.title');
    case 'forgot-password':
      return t('pages.forgotPassword.title');
    default:
      return null;
  }
}

function getSectionHeaderTitle(routeName: ScreenRoute['name'], t: TranslateFn): string | null {
  switch (routeName) {
    case 'leaderboard':
      return t('tabs.leaderboard');
    case 'profile':
      return t('tabs.account');
    default:
      return null;
  }
}

export const HeaderBar = memo(function HeaderBar() {
  const { t, theme, toggleTheme } = useThemeLocale();
  const auth = useAuth();
  const { route, canGoBack, goBack, navigateTab, navigateAuth } = useNavigation();

  const handleBrandTap = useCallback(() => {
    navigateTab('minigame');
  }, [navigateTab]);

  const handleBack = useCallback(() => {
    if (canGoBack) {
      goBack();
      return;
    }
    if (route.name === 'register' || route.name === 'forgot-password') {
      navigateAuth('login');
      return;
    }
    navigateTab('minigame');
  }, [canGoBack, goBack, route.name, navigateAuth, navigateTab]);

  const handleOpenLogin = useCallback(() => {
    navigateAuth('login');
  }, [navigateAuth]);

  const childTitle = getChildHeaderTitle(route.name, t);
  const sectionTitle = childTitle === null ? getSectionHeaderTitle(route.name, t) : null;
  const showGuestSignIn =
    !auth.isLoggedIn &&
    route.name !== 'login' &&
    route.name !== 'register' &&
    route.name !== 'forgot-password';

  const primaryIconColor = 'var(--color-01)';

  return (
    <view className="header-wrapper">
      <view className="header-scroll-fade" />
      <view className="header-bar">
        {childTitle !== null ? (
          <view className="header-child-left">
            <view
              className="header-back-btn"
              accessibility-element={true}
              accessibility-label={t('header.back')}
              accessibility-traits="button"
              bindtap={handleBack}
            >
              <NavIcon name="back" size={20} color={primaryIconColor} />
            </view>
            <view className="header-child-title-pill header-glass-pill">
              <text className="header-child-title" text-maxline="1">
                {childTitle}
              </text>
            </view>
          </view>
        ) : sectionTitle !== null ? (
          <view className="header-section-left header-glass-pill">
            <text className="header-section-title" text-maxline="1">
              {sectionTitle}
            </text>
          </view>
        ) : (
          <view
            className="header-brand header-glass-pill"
            accessibility-element={true}
            accessibility-label={t('header.brand')}
            accessibility-traits="button"
            bindtap={handleBrandTap}
          >
            <BrandLogo variant="header" />
          </view>
        )}

        <view className="header-actions">
          <view
            className="header-notif-btn"
            accessibility-element={true}
            accessibility-label={
              theme === 'dark' ? t('pages.profile.themeLight') : t('pages.profile.themeDark')
            }
            accessibility-traits="button"
            bindtap={toggleTheme}
          >
            <NavIcon
              name={theme === 'dark' ? 'sun' : 'moon'}
              size={18}
              color={primaryIconColor}
            />
          </view>

          {showGuestSignIn && (
            <view
              className="header-auth"
              accessibility-element={true}
              accessibility-label={t('pages.login.submitBtn')}
              accessibility-traits="button"
              bindtap={handleOpenLogin}
            >
              <text className="header-auth-text" text-maxline="1">
                {t('pages.login.submitBtn')}
              </text>
            </view>
          )}
        </view>
      </view>
    </view>
  );
});
