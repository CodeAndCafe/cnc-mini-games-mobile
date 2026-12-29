import {
  normalizeMeasuredKeyboardDp,
  readStoredKeyboardHeightDp,
} from '../../../android-web-shell/src/shell/keyboardMetrics';
import {
  DEFAULT_API_BASE_URL,
  type LocaleCode,
  type ThemeMode,
  type ThemePreference,
  type ThemePresetId,
} from '../../../android-web-shell/src/shell/shellTypes';
import {
  fallbackStorageGet,
  fallbackStorageSet,
} from '../../../android-web-shell/src/shell/storageAndCache';
import {
  detectA11yFlags,
  detectSystemTheme,
  normalizeLocale,
  normalizeThemePreference,
  normalizeThemePreset,
  parseSnowfallEnabled,
  resolveTheme,
} from '../../../android-web-shell/src/shell/themeSurface';

export type ViewportMode = 'mobile' | 'fullscreen';
export type BundleStatus = 'loading' | 'ready' | 'error';

export type HostGlobalProps = {
  apiBaseUrl?: string;
  token?: string;
  userId?: string;
  theme: ThemeMode;
  themePreference: ThemePreference;
  themePreset: ThemePresetId;
  systemTheme: ThemeMode;
  locale: LocaleCode;
  platform: 'web-preview';
  ssoSupported: boolean;
  safeAreaTop: number;
  safeAreaBottom: number;
  reduceTransparency: boolean;
  reduceMotion: boolean;
  moreContrast: boolean;
  snowfallEnabled: boolean;
  keyboardHeightDp: number;
  keyboardVisible: boolean;
};

export const BUNDLE_PATH = '/main.web.bundle';

export function consumeSsoQueryParams(): { token?: string; userId?: string } {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token')?.trim();
    const userId = params.get('userId')?.trim();
    if (token) {
      fallbackStorageSet('token', token);
      if (userId) {
        fallbackStorageSet('userId', userId);
      }
      params.delete('token');
      params.delete('userId');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
      return { token, userId: userId || undefined };
    }
  } catch {
    // Ignore URL parsing errors.
  }
  return {};
}

export function readPreviewInitialGlobalProps(): HostGlobalProps {
  const sso = consumeSsoQueryParams();
  const token = sso.token ?? fallbackStorageGet('token');
  const userId = sso.userId ?? fallbackStorageGet('userId');
  const systemTheme = detectSystemTheme();
  const themePreference = normalizeThemePreference(fallbackStorageGet('theme'));
  const themePreset = normalizeThemePreset(fallbackStorageGet('themePreset'));
  const theme = resolveTheme(themePreference, systemTheme);
  const locale = normalizeLocale(fallbackStorageGet('locale'));
  const host = window.location.hostname;
  const isLocalDev = host === 'localhost' || host === '127.0.0.1';

  const savedSnowfallRaw = fallbackStorageGet('snowfallEnabled');
  const snowfallEnabled =
    savedSnowfallRaw !== undefined ? parseSnowfallEnabled(savedSnowfallRaw) : true;
  const keyboardHeightDp =
    normalizeMeasuredKeyboardDp(window.__CNC_KEYBOARD_HEIGHT_DP__) ||
    readStoredKeyboardHeightDp();

  return {
    ...(isLocalDev ? {} : { apiBaseUrl: DEFAULT_API_BASE_URL }),
    ...(token ? { token } : {}),
    ...(userId ? { userId } : {}),
    theme,
    themePreference,
    themePreset,
    systemTheme,
    locale,
    platform: 'web-preview',
    ssoSupported: true,
    safeAreaTop: 0,
    safeAreaBottom: 0,
    ...detectA11yFlags(),
    snowfallEnabled,
    keyboardHeightDp,
    keyboardVisible: false,
  };
}

export function extractPreviewErrorMessage(evt: Event): string {
  const detail = (evt as CustomEvent<{ message?: string; error?: unknown }>).detail;
  if (typeof detail?.message === 'string' && detail.message.trim()) {
    return detail.message.trim();
  }
  if (detail?.error instanceof Error && detail.error.message) {
    return detail.error.message;
  }
  if (typeof detail?.error === 'string' && detail.error.trim()) {
    return detail.error.trim();
  }
  return 'Failed to load /main.web.bundle. Run `npm run build` first.';
}

export function dismissPreviewBootCurtain(): void {
  try {
    const curtainEl = document.getElementById('cnc-preview-boot-curtain');
    if (curtainEl) {
      curtainEl.remove();
    }
  } catch {
    // Ignore DOM cleanup errors.
  }
}

export function resolvePreviewResource(src: string): string {
  const trimmed = typeof src === 'string' ? src.trim() : '';
  if (!trimmed) return trimmed;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('./')) {
    return `/${trimmed.slice(2)}`;
  }
  return trimmed;
}
