import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from '@lynx-js/react';

import { getProfile } from '../api/auth';
import {
  clearOnUnauthorized,
  setApiBaseUrl,
  setAuthToken,
  setOnUnauthorized,
} from '../api/runtime';
import { getNextLocale, translate } from '../i18n';
import { isWinterSnowSeason } from '../lib/winterSeason';
import {
  DEFAULT_THEME_PRESET,
  getPresetPaletteColors,
  normalizeThemePreset,
} from '../styles/themePresets';
import type {
  IUserProfile,
  LanguageCode,
  LynxGlobalProps,
  RauthySsoLaunchResult,
  ScreenRoute,
  ThemeMode,
  ThemePreference,
  ThemePresetId,
} from '../types/models';
import {
  callNativeBridge,
  createMainThreadAppContext,
  detectInitialSystemTheme,
  isAuthFlowRoute,
  persistStorageKey,
  readGlobalProps,
  readPersistedLocale,
  readPersistedSnowfallEnabled,
  readPersistedThemePreference,
  readPersistedThemePreset,
  removeStorageKey,
  rootRouteForTab,
  syncSnowfallDomAndStorage,
} from './app/bootHelpers';
import {
  AppContext,
  AuthContext,
  NavigationContext,
  ThemeLocaleContext,
  useApp,
  useAuth,
  useNavigation,
  useOptionalApp,
  useOptionalAuth,
  useOptionalNavigation,
  useOptionalThemeLocale,
  useThemeLocale,
} from './app/contexts';
import {
  launchRauthySso,
  openExternalHttpsUrl,
  performClipboardCopy,
  performNativeShare,
} from './app/nativeBridgeActions';
import type {
  AppContextValue,
  AppProviderProps,
  AuthState,
  BackHandler,
  NavigationContextValue,
  ThemeLocaleContextValue,
} from './app/types';
import { useAppNavigation } from './app/useAppNavigation';
import { useHostEnvironmentSync } from './app/useHostEnvironmentSync';

export type {
  AppContextValue,
  AppProviderProps,
  AuthState,
  BackHandler,
  NavigationContextValue,
  ThemeLocaleContextValue,
};

export {
  useApp,
  useAuth,
  useNavigation,
  useOptionalApp,
  useOptionalAuth,
  useOptionalNavigation,
  useOptionalThemeLocale,
  useThemeLocale,
};

export function AppProvider(props: AppProviderProps) {
  if (__MAIN_THREAD__) {
    const mtsCtx = createMainThreadAppContext(props);
    return (
      <ThemeLocaleContext.Provider value={mtsCtx}>
        <AuthContext.Provider value={mtsCtx.auth}>
          <NavigationContext.Provider value={mtsCtx}>
            <AppContext.Provider value={mtsCtx}>{props.children}</AppContext.Provider>
          </NavigationContext.Provider>
        </AuthContext.Provider>
      </ThemeLocaleContext.Provider>
    );
  }

  const {
    children,
    initialTheme,
    initialThemePreference,
    initialThemePreset,
    initialWinterSeason,
    initialSnowfallEnabled,
    initialLocale,
    initialRoute,
  } = props;

  const [bootProps] = useState<LynxGlobalProps>(() => {
    const bp = readGlobalProps();
    if (bp.apiBaseUrl) {
      setApiBaseUrl(bp.apiBaseUrl);
    }
    if (bp.token) {
      setAuthToken(bp.token);
    }
    return bp;
  });

  const [resolvedInitialRoute] = useState<ScreenRoute>(
    () => initialRoute ?? { name: 'minigame' },
  );

  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(
    () =>
      initialTheme ??
      initialThemePreference ??
      bootProps.themePreference ??
      bootProps.theme ??
      readPersistedThemePreference() ??
      'system',
  );
  const themePreferenceRef = useRef<ThemePreference>(themePreference);
  themePreferenceRef.current = themePreference;

  const [systemTheme, setSystemTheme] = useState<ThemeMode>(() =>
    detectInitialSystemTheme(bootProps.systemTheme),
  );
  const systemThemeRef = useRef<ThemeMode>(systemTheme);
  systemThemeRef.current = systemTheme;

  const theme: ThemeMode = themePreference === 'system' ? systemTheme : themePreference;
  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;

  const [themePreset, setThemePresetState] = useState<ThemePresetId>(
    () =>
      initialThemePreset ??
      bootProps.themePreset ??
      readPersistedThemePreset() ??
      DEFAULT_THEME_PRESET,
  );
  const themePresetRef = useRef<ThemePresetId>(themePreset);
  themePresetRef.current = themePreset;

  const [isWinterSeason, setIsWinterSeason] = useState<boolean>(
    () => initialWinterSeason ?? isWinterSnowSeason(),
  );
  const isWinterSeasonRef = useRef<boolean>(isWinterSeason);
  isWinterSeasonRef.current = isWinterSeason;

  const [snowfallEnabled, setSnowfallEnabledState] = useState<boolean>(
    () =>
      initialSnowfallEnabled ??
      bootProps.snowfallEnabled ??
      readPersistedSnowfallEnabled() ??
      true,
  );
  const snowfallEnabledRef = useRef<boolean>(snowfallEnabled);
  snowfallEnabledRef.current = snowfallEnabled;

  const [locale, setLocaleState] = useState<LanguageCode>(
    () => initialLocale ?? bootProps.locale ?? readPersistedLocale() ?? 'vi',
  );

  const [token, setToken] = useState<string | null>(() => bootProps.token ?? null);
  const [userId, setUserId] = useState<string | null>(() => bootProps.userId ?? null);
  const [user, setUser] = useState<IUserProfile | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const [safeAreaTop, setSafeAreaTop] = useState<number>(() => bootProps.safeAreaTop ?? 0);
  const [safeAreaBottom, setSafeAreaBottom] = useState<number>(() => bootProps.safeAreaBottom ?? 0);

  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;
  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;
  const userRef = useRef<IUserProfile | null>(user);
  userRef.current = user;
  const isLoggedIn = Boolean(token);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translate(locale, key, params),
    [locale],
  );

  const navRef = useRef<{
    activeTabRef: { current: string };
    setTabStacks: (updater: (prev: Record<string, ScreenRoute[]>) => Record<string, ScreenRoute[]>) => void;
    navigateReplace: (target: 'login' | 'profile') => void;
  } | null>(null);

  const setSession = useCallback(
    (nextToken: string, nextUserId: string, nextUser: IUserProfile | null = null) => {
      setAuthToken(nextToken);
      tokenRef.current = nextToken;
      userIdRef.current = nextUserId;
      userRef.current = nextUser;
      setToken(nextToken);
      setUserId(nextUserId);
      setUser(nextUser);
      setSessionExpired(false);
      persistStorageKey('token', nextToken);
      if (nextUserId) {
        persistStorageKey('userId', nextUserId);
      }
      if (navRef.current && navRef.current.activeTabRef.current !== 'account') {
        navRef.current.setTabStacks((prev) => {
          const accountStack = prev.account;
          const top = accountStack[accountStack.length - 1];
          if (accountStack.length === 1 && isAuthFlowRoute(top?.name)) {
            return { ...prev, account: [{ name: 'profile' }] };
          }
          return prev;
        });
      }
    },
    [],
  );

  const clearSession = useCallback(() => {
    setAuthToken(null);
    tokenRef.current = null;
    userIdRef.current = null;
    userRef.current = null;
    setToken(null);
    setUserId(null);
    setUser(null);
    removeStorageKey('token');
    removeStorageKey('userId');
  }, []);

  const refreshProfileInternal = useCallback(
    async (overrideToken?: string): Promise<IUserProfile | null> => {
      const activeToken = overrideToken ?? tokenRef.current;
      if (!activeToken) {
        return null;
      }
      const profile = await getProfile(activeToken);
      const existing = userRef.current;
      const enriched: IUserProfile = {
        ...profile,
        fullName: profile.fullName?.trim() || existing?.fullName?.trim() || '',
        avatarImageUrl:
          profile.avatarImageUrl?.trim() || existing?.avatarImageUrl?.trim() || undefined,
      };
      if (tokenRef.current !== activeToken) {
        return null;
      }
      userRef.current = enriched;
      setUser(enriched);
      if (typeof enriched.id === 'string' && enriched.id) {
        userIdRef.current = enriched.id;
        setUserId(enriched.id);
        persistStorageKey('userId', enriched.id);
      }
      return enriched;
    },
    [],
  );

  const nav = useAppNavigation({
    resolvedInitialRoute,
    setSession,
    refreshProfileInternal,
  });

  navRef.current = {
    activeTabRef: nav.activeTabRef,
    setTabStacks: nav.setTabStacks as unknown as (
      updater: (prev: Record<string, ScreenRoute[]>) => Record<string, ScreenRoute[]>,
    ) => void,
    navigateReplace: nav.navigateReplace,
  };

  const currentStack = nav.tabStacks[nav.activeTab] ?? [rootRouteForTab(nav.activeTab)];
  const route = currentStack[currentStack.length - 1] ?? rootRouteForTab(nav.activeTab);
  const canGoBack = currentStack.length > 1;
  const canHandleBack = nav.backHandlerCount > 0 || canGoBack || nav.activeTab !== 'minigame';

  useHostEnvironmentSync({
    theme,
    themePreference,
    themePreset,
    isWinterSeason,
    snowfallEnabled,
    canHandleBack,
    initialWinterSeason,
    systemThemeRef,
    isWinterSeasonRef,
    setSystemTheme,
    setSafeAreaTop,
    setSafeAreaBottom,
    setIsWinterSeason,
  });

  useEffect(() => {
    const handleUnauthorized = () => {
      if (!tokenRef.current) return;
      clearSession();
      setSessionExpired(true);
      nav.navigateReplace('login');
    };
    setOnUnauthorized(handleUnauthorized);
    return () => {
      clearOnUnauthorized(handleUnauthorized);
    };
  }, [clearSession, nav.navigateReplace]);

  useEffect(() => {
    if (!bootProps.token) return;
    void refreshProfileInternal(bootProps.token).catch(() => {});
  }, [bootProps.token, refreshProfileInternal]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(pref);
    themePreferenceRef.current = pref;
    persistStorageKey('theme', pref);
    const resolved: ThemeMode = pref === 'system' ? systemThemeRef.current : pref;
    themeRef.current = resolved;
    const palette = getPresetPaletteColors(themePresetRef.current, resolved);
    callNativeBridge('theme.set', {
      theme: resolved,
      themePreference: pref,
      themePreset: themePresetRef.current,
      canvasBg: palette.canvasBg,
    });
  }, []);

  const setThemePreset = useCallback((nextPreset: ThemePresetId) => {
    const normalized = normalizeThemePreset(nextPreset);
    setThemePresetState(normalized);
    themePresetRef.current = normalized;
    persistStorageKey('themePreset', normalized);
    const palette = getPresetPaletteColors(normalized, themeRef.current);
    callNativeBridge('theme.set', {
      theme: themeRef.current,
      themePreference: themePreferenceRef.current,
      themePreset: normalized,
      canvasBg: palette.canvasBg,
    });
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => setThemePreference(mode), [setThemePreference]);
  const toggleTheme = useCallback(
    () => setThemePreference(themeRef.current === 'dark' ? 'light' : 'dark'),
    [setThemePreference],
  );

  const setSnowfallEnabled = useCallback((enabled: boolean) => {
    const next = Boolean(enabled);
    setSnowfallEnabledState(next);
    snowfallEnabledRef.current = next;
    persistStorageKey('snowfallEnabled', next ? 'true' : 'false');
    callNativeBridge('snowfall.set', { enabled: next });
    syncSnowfallDomAndStorage(next, isWinterSeasonRef.current);
  }, []);

  const toggleSnowfall = useCallback(
    () => setSnowfallEnabled(!snowfallEnabledRef.current),
    [setSnowfallEnabled],
  );

  const setLocale = useCallback((lang: LanguageCode) => {
    setLocaleState(lang);
    persistStorageKey('locale', lang);
  }, []);

  const cycleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next = getNextLocale(prev);
      persistStorageKey('locale', next);
      return next;
    });
  }, []);

  const dismissSessionExpired = useCallback(() => setSessionExpired(false), []);
  const refreshProfile = useCallback(() => refreshProfileInternal(), [refreshProfileInternal]);

  const openRauthySso = useCallback(
    (): Promise<RauthySsoLaunchResult> => launchRauthySso(bootProps.ssoSupported),
    [bootProps.ssoSupported],
  );
  const openExternalUrl = useCallback((url: string): boolean => openExternalHttpsUrl(url), []);
  const shareNative = useCallback(
    (payload: { title: string; text?: string; url: string }): Promise<boolean> =>
      performNativeShare(payload),
    [],
  );
  const copyTextToClipboard = useCallback(
    (rawText: string): Promise<boolean> => performClipboardCopy(rawText),
    [],
  );

  const themeLocaleValue = useMemo<ThemeLocaleContextValue>(
    () => ({
      theme,
      themePreference,
      themePreset,
      setThemePreference,
      setThemePreset,
      setTheme,
      toggleTheme,
      isWinterSeason,
      snowfallEnabled,
      setSnowfallEnabled,
      toggleSnowfall,
      locale,
      setLocale,
      cycleLocale,
      t,
    }),
    [
      theme,
      themePreference,
      themePreset,
      setThemePreference,
      setThemePreset,
      setTheme,
      toggleTheme,
      isWinterSeason,
      snowfallEnabled,
      setSnowfallEnabled,
      toggleSnowfall,
      locale,
      setLocale,
      cycleLocale,
      t,
    ],
  );

  const auth = useMemo<AuthState>(
    () => ({
      token,
      userId,
      user,
      isLoggedIn,
      sessionExpired,
      dismissSessionExpired,
      openRauthySso,
      setSession,
      clearSession,
      refreshProfile,
    }),
    [
      token,
      userId,
      user,
      isLoggedIn,
      sessionExpired,
      dismissSessionExpired,
      openRauthySso,
      setSession,
      clearSession,
      refreshProfile,
    ],
  );

  const navigationValue = useMemo<NavigationContextValue>(
    () => ({
      activeTab: nav.activeTab,
      route,
      canGoBack,
      canHandleBack,
      safeAreaTop,
      safeAreaBottom,
      navigateTab: nav.navigateTab,
      navigateReplace: nav.navigateReplace,
      registerBackHandler: nav.registerBackHandler,
      navigateAuth: nav.navigateAuth,
      goBack: nav.goBack,
      openExternalUrl,
      shareNative,
      copyTextToClipboard,
    }),
    [
      nav,
      route,
      canGoBack,
      canHandleBack,
      safeAreaTop,
      safeAreaBottom,
      openExternalUrl,
      shareNative,
      copyTextToClipboard,
    ],
  );

  const appValue = useMemo<AppContextValue>(
    () => ({
      ...themeLocaleValue,
      auth,
      ...navigationValue,
    }),
    [themeLocaleValue, auth, navigationValue],
  );

  return (
    <ThemeLocaleContext.Provider value={themeLocaleValue}>
      <AuthContext.Provider value={auth}>
        <NavigationContext.Provider value={navigationValue}>
          <AppContext.Provider value={appValue}>{children}</AppContext.Provider>
        </NavigationContext.Provider>
      </AuthContext.Provider>
    </ThemeLocaleContext.Provider>
  );
}
