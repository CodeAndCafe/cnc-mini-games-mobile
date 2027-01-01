import type { NativeAndroidBridge } from '../lynx-view';

export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'system' | 'dark' | 'light';
export type ThemePresetId =
  | 'apple-glass'
  | 'espresso-roast'
  | 'cyber-indigo'
  | 'matcha-zen'
  | 'nordic-aurora'
  | 'rose-noir'
  | 'catppuccin'
  | 'tokyo-night'
  | 'dracula'
  | 'gruvbox'
  | 'solarized'
  | 'kanagawa'
  | 'monokai-pro'
  | 'geist-mono';
export type LocaleCode = 'vi';
export type ShellState = 'loading' | 'ready' | 'error';

export interface ExtendedAndroidBridge extends NativeAndroidBridge {
  getStorage?: (key: string) => string | null;
  setThemePreference?: (pref: string) => void;
  setThemePreset?: (preset: string) => void;
  openExternalUrl?: (url: string) => boolean;
  shareText?: (title: string, text: string, url: string) => boolean;
  copyToClipboard?: (text: string) => boolean;
  getKeyboardHeightDp?: () => number;
  getLiveKeyboardHeightDp?: () => number;
  setKeyboardSlotState?: (payloadJson: string) => boolean;
  hideKeyboard?: () => boolean | void;
  hideKeyboardKeepingFocus?: () => boolean | void;
  isKeyboardVisible?: () => boolean;
  isNativeSplashVisible?: () => boolean;
  notifyWebReady?: () => void;
  getSafeAreaInsetsJson?: () => string;
  checkAppUpdate?: () => boolean;
  startAppUpdate?: () => boolean;
  snoozeAppUpdate?: () => boolean;
}

export type InitialPostListCachePayload = {
  persistKey: string;
  savedAt: number;
  data: {
    posts: unknown[];
    totalPosts: number;
    totalPage: number;
    currentPage: number;
  };
};

export type A11yFlags = {
  reduceTransparency: boolean;
  reduceMotion: boolean;
  moreContrast: boolean;
};

export type KeyboardMetricsSnapshot = {
  heightDp: number;
  liveHeightDp: number;
  visible: boolean;
  animating: boolean;
  progress: number;
  measured: boolean;
};

export type AndroidGlobalProps = {
  apiBaseUrl: string;
  token?: string;
  userId?: string;
  theme: ThemeMode;
  themePreference: ThemePreference;
  themePreset: ThemePresetId;
  systemTheme: ThemeMode;
  locale: LocaleCode;
  platform: 'android';
  ssoSupported: boolean;
  safeAreaTop: number;
  safeAreaBottom: number;
  nativeSplash?: boolean;
  reduceTransparency: boolean;
  reduceMotion: boolean;
  moreContrast: boolean;
  snowfallEnabled: boolean;
  keyboardHeightDp: number;
  keyboardVisible: boolean;
};

declare global {
  interface Window {
    __cncSystemThemeChanged?: (theme: ThemeMode) => void;
    __cncSafeAreaInsets?: (top: number, bottom: number) => void;
    __cncImeInsets?: (
      imeBottomDp: number,
      imeVisible: boolean,
      liveHeightDp?: number,
      animating?: boolean,
      progress?: number,
    ) => void;
    __cncAppResumed?: () => void;
    __cncAppUpdate?: (updateJson: string) => void;
    __cncAppForegroundChanged?: (isForeground: boolean) => void;
    __CNC_KEYBOARD_HEIGHT_DP__?: number;
    __CNC_IME_LIVE_HEIGHT_DP__?: number;
    __cncPendingSafeArea?: { safeAreaTop: number; safeAreaBottom: number } | null;
    __cncBootProps?: Record<string, unknown> | null;
    __cncBootNativeSplashVisible?: boolean | null;
  }
}

declare const __CNC_BUNDLE_URL__: string | undefined;

export const DEFAULT_API_BASE_URL = 'https://api-mini-games.codeandcafe.com';
export const MOBILE_PREFIX = '/_mobile/';
export const BUNDLE_URL =
  typeof __CNC_BUNDLE_URL__ === 'string' && __CNC_BUNDLE_URL__.length > 0
    ? __CNC_BUNDLE_URL__
    : '/_mobile/main.web.bundle';
export const STORAGE_PREFIX = 'codeandcafe_mobile_';
export const POST_CACHE_PREFIX = 'cnc_post_cache_v1_';
export const POST_CACHE_MAX_KEYS = 24;
export const POST_CACHE_MAX_CHARS = 120_000;
export const POST_LIST_STALE_MS = 15 * 60_000;
export const POST_LIST_PAGE_SIZE = 6;
export const KEYBOARD_HEIGHT_STORAGE_KEY = 'cnc_mobile_keyboard_height_dp';
export const SNOWFALL_EVENT_NAME = 'cnc-snowfall-changed';
export const KEYBOARD_METRICS_EVENT_NAME = 'cnc-keyboard-metrics';
export const MIN_MEASURED_KEYBOARD_DP = 120;
export const MAX_MEASURED_KEYBOARD_DP = 520;
export const VIEWPORT_WIDTH_RESET_THRESHOLD_PX = 40;

export const ALLOWED_STORAGE_KEYS = new Set([
  'token',
  'userId',
  'theme',
  'themePreset',
  'locale',
  'snowfallEnabled',
]);
