import type { ReactNode } from '@lynx-js/react';

import type {
  AuthScreenName,
  IUserProfile,
  LanguageCode,
  RauthySsoLaunchResult,
  ReplaceableRoute,
  ScreenRoute,
  TabKey,
  ThemeMode,
  ThemePreference,
  ThemePresetId,
} from '../../types/models';

export type BackHandler = () => boolean;

export interface AuthState {
  token: string | null;
  userId: string | null;
  user: IUserProfile | null;
  isLoggedIn: boolean;
  sessionExpired: boolean;
  dismissSessionExpired: () => void;
  openRauthySso: () => Promise<RauthySsoLaunchResult>;
  setSession: (token: string, userId: string, user?: IUserProfile | null) => void;
  clearSession: () => void;
  refreshProfile: () => Promise<IUserProfile | null>;
}

export interface AppContextValue {
  theme: ThemeMode;
  themePreference: ThemePreference;
  themePreset: ThemePresetId;
  setThemePreference: (pref: ThemePreference) => void;
  setThemePreset: (preset: ThemePresetId) => void;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  isWinterSeason: boolean;
  snowfallEnabled: boolean;
  setSnowfallEnabled: (enabled: boolean) => void;
  toggleSnowfall: () => void;
  locale: LanguageCode;
  setLocale: (lang: LanguageCode) => void;
  cycleLocale: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  auth: AuthState;
  activeTab: TabKey;
  route: ScreenRoute;
  canGoBack: boolean;
  canHandleBack: boolean;
  safeAreaTop: number;
  safeAreaBottom: number;
  navigateTab: (tab: TabKey) => void;
  navigateReplace: (route: ReplaceableRoute) => void;
  registerBackHandler: (id: string, priority: number, handler: BackHandler) => () => void;
  navigateAuth: (screen: AuthScreenName) => void;
  goBack: () => void;
  shareNative: (payload: { title: string; text?: string; url: string }) => Promise<boolean>;
  copyTextToClipboard: (text: string) => Promise<boolean>;
  openExternalUrl: (url: string) => boolean;
}

export interface AppProviderProps {
  children: ReactNode;
  initialTheme?: ThemeMode;
  initialThemePreference?: ThemePreference;
  initialThemePreset?: ThemePresetId;
  initialWinterSeason?: boolean;
  initialSnowfallEnabled?: boolean;
  initialLocale?: LanguageCode;
  initialRoute?: ScreenRoute;
  deferColdStartup?: boolean;
}

export interface NativeBridgeLike {
  call?: (
    name: string,
    data: Record<string, unknown>,
    callback?: (...args: unknown[]) => void,
  ) => void;
}

export interface GlobalEventEmitterLike {
  addListener?: (eventName: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (eventName: string, listener: (...args: unknown[]) => void) => void;
}

export interface RegisteredBackHandler {
  id: string;
  priority: number;
  handler: BackHandler;
}

export interface SystemThemeWindowLike {
  __cncSystemThemeChanged?: (theme: ThemeMode) => void;
  __cncSafeAreaInsets?: (top: number, bottom: number) => void;
  __cncAppForegroundChanged?: (isForeground: boolean) => void;
  matchMedia?: (query: string) => {
    matches: boolean;
    addEventListener?: (type: string, listener: (evt: { matches: boolean }) => void) => void;
    removeEventListener?: (type: string, listener: (evt: { matches: boolean }) => void) => void;
    addListener?: (listener: (evt: { matches: boolean }) => void) => void;
    removeListener?: (listener: (evt: { matches: boolean }) => void) => void;
  };
  localStorage?: Storage;
  open?: (url?: string | URL, target?: string, features?: string) => Window | null;
  location?: Location;
}

export const FALLBACK_STORAGE_PREFIX = 'codeandcafe_mobile_';

export type ThemeLocaleContextValue = Pick<
  AppContextValue,
  | 'theme'
  | 'themePreference'
  | 'themePreset'
  | 'setThemePreference'
  | 'setThemePreset'
  | 'setTheme'
  | 'toggleTheme'
  | 'isWinterSeason'
  | 'snowfallEnabled'
  | 'setSnowfallEnabled'
  | 'toggleSnowfall'
  | 'locale'
  | 'setLocale'
  | 'cycleLocale'
  | 't'
>;

export type NavigationContextValue = Pick<
  AppContextValue,
  | 'activeTab'
  | 'route'
  | 'canGoBack'
  | 'canHandleBack'
  | 'safeAreaTop'
  | 'safeAreaBottom'
  | 'navigateTab'
  | 'navigateReplace'
  | 'registerBackHandler'
  | 'navigateAuth'
  | 'goBack'
  | 'openExternalUrl'
  | 'shareNative'
  | 'copyTextToClipboard'
>;
