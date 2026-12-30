import type { MutableRefObject } from 'react';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import {
  parseBauCuaOverlayConfig,
  type BauCuaOverlayConfig,
} from '../components/baucua/baucuaTypes';
import {
  parseBoardOverlayConfig,
  type BoardOverlayConfig,
} from '../components/board/boardTypes';
import {
  parseGunnyLaunchConfig,
  type GunnyLaunchConfig,
} from '../components/gunny/gunnyTypes';
import {
  parseLudoOverlayConfig,
  type LudoOverlayConfig,
} from '../components/ludo/ludoTypes';
import {
  parseMonopolyLaunchConfig,
  type MonopolyLaunchConfig,
} from '../components/monopoly/monopolyTypes';
import {
  parseSkygardenOverlayConfig,
  type SkygardenOverlayConfig,
} from '../components/skygarden/skygardenTypes';
import { readLiveNativeSafeAreaInsets } from './bootProps';
import {
  measureHostViewportHeight,
  normalizeMeasuredKeyboardDp,
  readEffectiveKeyboardMetrics,
  readStoredKeyboardHeightDp,
} from './keyboardMetrics';
import type {
  ExtendedAndroidBridge,
  KeyboardMetricsSnapshot,
  LocaleCode,
  ThemeMode,
  ThemePreference,
  ThemePresetId,
} from './shellTypes';
import { appStorageSet, fallbackStorageSet } from './storageAndCache';
import {
  applyDocumentTheme,
  isSafeHttpsUrl,
  normalizeLocale,
  normalizeThemePreference,
  normalizeThemePreset,
  resolveTheme,
} from './themeSurface';
import {
  parseBomberOverlayConfig,
  parseKittensOverlayConfig,
  parseUnoOverlayConfig,
  type BomberOverlayConfig,
  type KittensOverlayConfig,
  type UnoOverlayConfig,
} from './useMinigameOverlayState';

export function applyThemeBridgeAction(params: {
  bridge: ExtendedAndroidBridge | undefined;
  data: Record<string, unknown> | undefined;
  themePreferenceRef: MutableRefObject<ThemePreference>;
  themePresetRef: MutableRefObject<ThemePresetId>;
  systemThemeRef: MutableRefObject<ThemeMode>;
  activeThemeRef?: MutableRefObject<ThemeMode>;
  setActivePreset: (preset: ThemePresetId) => void;
  setActiveTheme: (theme: ThemeMode) => void;
}) {
  const {
    bridge,
    data,
    themePreferenceRef,
    themePresetRef,
    systemThemeRef,
    activeThemeRef,
    setActivePreset,
    setActiveTheme,
  } = params;

  const rawPref = data?.themePreference;
  if (rawPref === 'system' || rawPref === 'light' || rawPref === 'dark') {
    const prefChanged = themePreferenceRef.current !== rawPref;
    themePreferenceRef.current = rawPref;
    if (prefChanged) {
      if (bridge && typeof bridge.setThemePreference === 'function') {
        bridge.setThemePreference(rawPref);
      } else {
        fallbackStorageSet('theme', rawPref);
      }
    }
  }
  if (typeof data?.themePreset === 'string') {
    const nextPreset = normalizeThemePreset(data.themePreset);
    const presetChanged = themePresetRef.current !== nextPreset;
    themePresetRef.current = nextPreset;
    setActivePreset(nextPreset);
    if (presetChanged) {
      if (bridge && typeof bridge.setThemePreset === 'function') {
        bridge.setThemePreset(nextPreset);
      } else {
        fallbackStorageSet('themePreset', nextPreset);
      }
    }
  }
  const nextTheme: ThemeMode =
    data?.theme === 'light' || data?.theme === 'dark'
      ? data.theme
      : resolveTheme(themePreferenceRef.current, systemThemeRef.current);
  const themeChanged = !activeThemeRef || activeThemeRef.current !== nextTheme;
  if (activeThemeRef) {
    activeThemeRef.current = nextTheme;
  }
  setActiveTheme(nextTheme);
  applyDocumentTheme(nextTheme, themePresetRef.current);
  if (themeChanged) {
    if (bridge && typeof bridge.setTheme === 'function') {
      bridge.setTheme(nextTheme);
    } else if (rawPref === undefined && typeof data?.theme === 'string') {
      fallbackStorageSet('theme', normalizeThemePreference(data.theme));
    }
  }
  return { ok: true };
}

export function syncAppReadySafeArea(params: {
  lynxView: LynxViewElement | null;
  data: Record<string, unknown> | undefined;
  safeAreaRef: MutableRefObject<{ safeAreaTop: number; safeAreaBottom: number }>;
  setSafeAreaInsets: (insets: { safeAreaTop: number; safeAreaBottom: number }) => void;
}): boolean {
  const { lynxView, data, safeAreaRef, setSafeAreaInsets } = params;
  const liveSafeArea =
    safeAreaRef.current.safeAreaTop === 0 && safeAreaRef.current.safeAreaBottom === 0
      ? readLiveNativeSafeAreaInsets()
      : null;
  if (
    liveSafeArea &&
    (liveSafeArea.safeAreaTop !== safeAreaRef.current.safeAreaTop ||
      liveSafeArea.safeAreaBottom !== safeAreaRef.current.safeAreaBottom)
  ) {
    safeAreaRef.current = liveSafeArea;
    setSafeAreaInsets(liveSafeArea);
    if (lynxView) {
      lynxView.globalProps = {
        ...(lynxView.globalProps as Record<string, unknown> | undefined),
        ...liveSafeArea,
      };
    }
  }
  const reportedTop =
    typeof data?.safeAreaTop === 'number' && Number.isFinite(data.safeAreaTop)
      ? Math.round(data.safeAreaTop)
      : null;
  const reportedBottom =
    typeof data?.safeAreaBottom === 'number' && Number.isFinite(data.safeAreaBottom)
      ? Math.round(data.safeAreaBottom)
      : null;
  return (
    reportedTop !== safeAreaRef.current.safeAreaTop ||
    reportedBottom !== safeAreaRef.current.safeAreaBottom
  );
}

export function computeImeInsetsPayload(params: {
  el: LynxViewElement;
  lynxView: LynxViewElement | null;
  imeBottomRaw: number;
  imeVisibleRaw: boolean;
  syncGlobalProps: boolean;
  imeInsetsRef: MutableRefObject<{ imeBottom: number; imeVisible: boolean }>;
  lastViewportHeightRef: MutableRefObject<number>;
  liveHeightRaw?: number;
  animatingRaw?: boolean;
  progressRaw?: number;
}) {
  const imeBottom =
    typeof params.imeBottomRaw === 'number' &&
    Number.isFinite(params.imeBottomRaw) &&
    params.imeBottomRaw >= 0
      ? params.imeBottomRaw
      : 0;
  const imeVisible = Boolean(params.imeVisibleRaw) || imeBottom > 0;
  const liveHeightDp =
    typeof params.liveHeightRaw === 'number' &&
    Number.isFinite(params.liveHeightRaw) &&
    params.liveHeightRaw >= 0
      ? Math.round(params.liveHeightRaw)
      : imeVisible
        ? Math.round(imeBottom)
        : 0;
  const animating = Boolean(params.animatingRaw);
  const progress =
    typeof params.progressRaw === 'number' && Number.isFinite(params.progressRaw)
      ? Math.max(0, Math.min(1, params.progressRaw))
      : imeVisible
        ? 1
        : 0;
  const viewportHeight = measureHostViewportHeight(params.el);
  const previousViewportHeight = params.lastViewportHeightRef.current;
  if (viewportHeight > 0) params.lastViewportHeightRef.current = viewportHeight;
  const shrunk =
    previousViewportHeight > 0 &&
    viewportHeight > 0 &&
    viewportHeight < previousViewportHeight - 1;
  const imeChanged =
    params.imeInsetsRef.current.imeBottom !== imeBottom ||
    params.imeInsetsRef.current.imeVisible !== imeVisible;
  params.imeInsetsRef.current = { imeBottom, imeVisible };
  if (params.lynxView && (params.syncGlobalProps || imeChanged)) {
    params.lynxView.globalProps = {
      ...(params.lynxView.globalProps as Record<string, unknown> | undefined),
      imeBottom,
      imeVisible,
    };
  }
  return {
    imeBottom,
    imeVisible,
    liveHeightDp,
    animating,
    progress,
    viewportHeight,
    previousViewportHeight,
    shrunk,
  };
}

export function registerSecondaryNativeCallbacks(params: {
  lynxViewRef: MutableRefObject<LynxViewElement | null>;
  lynxReadyRef: MutableRefObject<boolean>;
  pendingForegroundStateRef: MutableRefObject<boolean | null>;
  dispatchSystemTheme: (theme: ThemeMode) => void;
  emitAppResumed: () => void;
}): () => void {
  const {
    lynxViewRef,
    lynxReadyRef,
    pendingForegroundStateRef,
    dispatchSystemTheme,
    emitAppResumed,
  } = params;

  window.__cncSsoSession = (token: string, userId: string) => {
    lynxViewRef.current?.sendGlobalEvent('ssoSession', [{ token, userId }]);
  };
  window.__cncSystemThemeChanged = (nextSystemTheme: ThemeMode) => {
    dispatchSystemTheme(nextSystemTheme);
  };

  const emitAppForegroundChanged = (isForeground: boolean) => {
    const flag = Boolean(isForeground);
    if (lynxReadyRef.current && lynxViewRef.current) {
      lynxViewRef.current.sendGlobalEvent('appForegroundChanged', [{ isForeground: flag }]);
    } else {
      pendingForegroundStateRef.current = flag;
    }
  };
  window.__cncAppForegroundChanged = (isForeground: boolean) => {
    emitAppForegroundChanged(Boolean(isForeground));
  };
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      emitAppResumed();
      emitAppForegroundChanged(true);
    } else {
      emitAppForegroundChanged(false);
    }
  };
  const handlePageHide = () => emitAppForegroundChanged(false);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', emitAppResumed);
  window.addEventListener('online', emitAppResumed);
  window.addEventListener('pagehide', handlePageHide);

  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', emitAppResumed);
    window.removeEventListener('online', emitAppResumed);
    window.removeEventListener('pagehide', handlePageHide);
  };
}

export function applyStorageSetBridgeAction(params: {
  bridge: ExtendedAndroidBridge | undefined;
  data: Record<string, unknown> | undefined;
  applyThemeToDocument: boolean;
  themePreferenceRef: MutableRefObject<ThemePreference>;
  themePresetRef: MutableRefObject<ThemePresetId>;
  systemThemeRef: MutableRefObject<ThemeMode>;
  activeLocaleRef: MutableRefObject<LocaleCode>;
  setActiveTheme: (theme: ThemeMode) => void;
  setActivePreset: (preset: ThemePresetId) => void;
  applySnowfallUpdate: (raw: unknown) => boolean;
}): { ok: boolean } {
  const key = typeof params.data?.key === 'string' ? params.data.key : '';
  const value =
    typeof params.data?.value === 'string' ? params.data.value : String(params.data?.value ?? '');
  if (!key) return { ok: false };
  if (key === 'theme') {
    const pref = normalizeThemePreference(value);
    const changed = params.themePreferenceRef.current !== pref;
    params.themePreferenceRef.current = pref;
    const resolved = resolveTheme(pref, params.systemThemeRef.current);
    params.setActiveTheme(resolved);
    if (params.applyThemeToDocument) applyDocumentTheme(resolved, params.themePresetRef.current);
    if (!changed) return { ok: true };
  } else if (key === 'themePreset') {
    const preset = normalizeThemePreset(value);
    const changed = params.themePresetRef.current !== preset;
    params.themePresetRef.current = preset;
    params.setActivePreset(preset);
    if (params.applyThemeToDocument) {
      applyDocumentTheme(
        resolveTheme(params.themePreferenceRef.current, params.systemThemeRef.current),
        preset,
      );
    }
    if (!changed) return { ok: true };
  } else if (key === 'locale') {
    const nextLocale = normalizeLocale(value);
    const changed = params.activeLocaleRef.current !== nextLocale;
    params.activeLocaleRef.current = nextLocale;
    if (!changed) return { ok: true };
  } else if (key === 'snowfallEnabled') {
    params.applySnowfallUpdate(value);
    return { ok: true };
  }
  return { ok: appStorageSet(params.bridge, key, value) };
}

export function applyKeyboardGetMetricsAction(params: {
  bridge: ExtendedAndroidBridge | undefined;
  keyboardMetricsRef: MutableRefObject<KeyboardMetricsSnapshot>;
  imeInsetsRef: MutableRefObject<{ imeBottom: number; imeVisible: boolean }>;
  maxViewportHeightRef: MutableRefObject<number>;
  lastViewportHeightRef: MutableRefObject<number>;
  lastViewportWidthRef: MutableRefObject<number>;
}) {
  const {
    bridge,
    keyboardMetricsRef,
    imeInsetsRef,
    maxViewportHeightRef,
    lastViewportHeightRef,
    lastViewportWidthRef,
  } = params;
  const live = readEffectiveKeyboardMetrics(bridge);
  const bridgeDp =
    bridge && typeof bridge.getKeyboardHeightDp === 'function'
      ? normalizeMeasuredKeyboardDp(bridge.getKeyboardHeightDp())
      : 0;
  const effectiveHeight =
    bridgeDp || live.heightDp || keyboardMetricsRef.current.heightDp || readStoredKeyboardHeightDp();
  const visible = live.visible || imeInsetsRef.current.imeVisible;
  const liveHeightDp = visible
    ? live.liveHeightDp || keyboardMetricsRef.current.liveHeightDp || effectiveHeight
    : 0;
  return {
    heightDp: effectiveHeight,
    liveHeightDp,
    visible,
    animating: keyboardMetricsRef.current.animating,
    progress: keyboardMetricsRef.current.progress,
    measured: effectiveHeight > 0,
    viewportHeight:
      maxViewportHeightRef.current ||
      lastViewportHeightRef.current ||
      (typeof window.innerHeight === 'number' ? Math.round(window.innerHeight) : 0),
    viewportWidth:
      lastViewportWidthRef.current ||
      (typeof window.innerWidth === 'number' ? Math.round(window.innerWidth) : 0),
  };
}

export function applyOpenSsoAction(
  bridge: ExtendedAndroidBridge | undefined,
  data: Record<string, unknown> | undefined,
  allowRelativeSsoUrl: boolean,
) {
  const url = typeof data?.url === 'string' ? data.url.trim() : '';
  if (!url) return { launched: false };
  if (bridge && typeof bridge.openRauthySso === 'function') {
    bridge.openRauthySso(url);
    return { launched: true };
  }
  if (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    (allowRelativeSsoUrl && url.startsWith('/auth/'))
  ) {
    window.location.assign(url);
    return { launched: true };
  }
  return { launched: false };
}

export function applyOpenBrowserUrlAction(
  bridge: ExtendedAndroidBridge | undefined,
  data: Record<string, unknown> | undefined,
) {
  const url = typeof data?.url === 'string' ? data.url.trim() : '';
  if (!url || !isSafeHttpsUrl(url)) return { opened: false };
  if (bridge && typeof bridge.openExternalUrl === 'function') {
    return { opened: Boolean(bridge.openExternalUrl(url)) };
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return { opened: true };
}

export function applyFallbackThemeSetAction(params: {
  data: Record<string, unknown> | undefined;
  themePreferenceRef: MutableRefObject<ThemePreference>;
  systemThemeRef: MutableRefObject<ThemeMode>;
  setActivePreset: (preset: ThemePresetId) => void;
  setActiveTheme: (theme: ThemeMode) => void;
}) {
  const { data, themePreferenceRef, systemThemeRef, setActivePreset, setActiveTheme } = params;
  const rawPref = data?.themePreference;
  if (rawPref === 'system' || rawPref === 'light' || rawPref === 'dark') {
    themePreferenceRef.current = rawPref;
    fallbackStorageSet('theme', rawPref);
  }
  if (typeof data?.themePreset === 'string') {
    const nextPreset = normalizeThemePreset(data.themePreset);
    fallbackStorageSet('themePreset', nextPreset);
    setActivePreset(nextPreset);
  }
  const nextTheme: ThemeMode =
    data?.theme === 'light' || data?.theme === 'dark'
      ? data.theme
      : resolveTheme(themePreferenceRef.current, systemThemeRef.current);
  setActiveTheme(nextTheme);
  return { ok: true };
}

export function applyOverlayBridgeAction(params: {
  name:
    | 'minigame.openMonopoly'
    | 'minigame.closeMonopoly'
    | 'minigame.openGunny'
    | 'minigame.closeGunny'
    | 'minigame.openUno'
    | 'minigame.closeUno'
    | 'minigame.openKittens'
    | 'minigame.closeKittens'
    | 'minigame.openBomber'
    | 'minigame.closeBomber'
    | 'minigame.openLudo'
    | 'minigame.closeLudo'
    | 'minigame.openBauCua'
    | 'minigame.closeBauCua'
    | 'minigame.openSkygarden'
    | 'minigame.closeSkygarden'
    | 'minigame.openBoard'
    | 'minigame.closeBoard';
  data: Record<string, unknown> | undefined;
  activeLocaleRef: MutableRefObject<LocaleCode>;
  activeThemeRef: MutableRefObject<ThemeMode>;
  themePresetRef: MutableRefObject<ThemePresetId>;
  apiBaseUrl: string;
  lynxView: LynxViewElement | null;
  minigame: {
    monopolyConfigRef: MutableRefObject<MonopolyLaunchConfig | null>;
    setMonopolyConfig: (cfg: MonopolyLaunchConfig | null) => void;
    gunnyConfigRef: MutableRefObject<GunnyLaunchConfig | null>;
    setGunnyConfig: (cfg: GunnyLaunchConfig | null) => void;
    unoConfigRef: MutableRefObject<UnoOverlayConfig | null>;
    setUnoConfig: (cfg: UnoOverlayConfig | null) => void;
    kittensConfigRef: MutableRefObject<KittensOverlayConfig | null>;
    setKittensConfig: (cfg: KittensOverlayConfig | null) => void;
    bomberConfigRef: MutableRefObject<BomberOverlayConfig | null>;
    setBomberConfig: (cfg: BomberOverlayConfig | null) => void;
    ludoConfigRef: MutableRefObject<LudoOverlayConfig | null>;
    setLudoConfig: (cfg: LudoOverlayConfig | null) => void;
    baucuaConfigRef: MutableRefObject<BauCuaOverlayConfig | null>;
    setBaucuaConfig: (cfg: BauCuaOverlayConfig | null) => void;
    skygardenConfigRef: MutableRefObject<SkygardenOverlayConfig | null>;
    setSkygardenConfig: (cfg: SkygardenOverlayConfig | null) => void;
    boardConfigRef: MutableRefObject<BoardOverlayConfig | null>;
    setBoardConfig: (cfg: BoardOverlayConfig | null) => void;
  };
  syncCanGoBack: () => void;
}) {
  const defaults = {
    locale: params.activeLocaleRef.current,
    theme: params.activeThemeRef.current,
    themePreset: params.themePresetRef.current,
    apiBaseUrl: params.apiBaseUrl,
  };
  if (params.name === 'minigame.openMonopoly') {
    const parsed = parseMonopolyLaunchConfig(params.data, defaults);
    params.minigame.monopolyConfigRef.current = parsed;
    params.minigame.setMonopolyConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeMonopoly') {
    params.minigame.monopolyConfigRef.current = null;
    params.minigame.setMonopolyConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'monopoly' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openGunny') {
    const parsed = parseGunnyLaunchConfig(params.data, defaults);
    params.minigame.gunnyConfigRef.current = parsed;
    params.minigame.setGunnyConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeGunny') {
    params.minigame.gunnyConfigRef.current = null;
    params.minigame.setGunnyConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'gunny' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openUno') {
    const parsed = parseUnoOverlayConfig(params.data, defaults);
    params.minigame.unoConfigRef.current = parsed;
    params.minigame.setUnoConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeUno') {
    params.minigame.unoConfigRef.current = null;
    params.minigame.setUnoConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'uno' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openKittens') {
    const parsed = parseKittensOverlayConfig(params.data, defaults);
    params.minigame.kittensConfigRef.current = parsed;
    params.minigame.setKittensConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeKittens') {
    params.minigame.kittensConfigRef.current = null;
    params.minigame.setKittensConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'kittens' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openBomber') {
    const parsed = parseBomberOverlayConfig(params.data, defaults);
    params.minigame.bomberConfigRef.current = parsed;
    params.minigame.setBomberConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeBomber') {
    params.minigame.bomberConfigRef.current = null;
    params.minigame.setBomberConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'bomber' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openLudo') {
    const parsed = parseLudoOverlayConfig(params.data, defaults);
    params.minigame.ludoConfigRef.current = parsed;
    params.minigame.setLudoConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeLudo') {
    params.minigame.ludoConfigRef.current = null;
    params.minigame.setLudoConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'ludo' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openBauCua') {
    const parsed = parseBauCuaOverlayConfig(params.data, defaults);
    params.minigame.baucuaConfigRef.current = parsed;
    params.minigame.setBaucuaConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeBauCua') {
    params.minigame.baucuaConfigRef.current = null;
    params.minigame.setBaucuaConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'baucua' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openSkygarden') {
    const parsed = parseSkygardenOverlayConfig(params.data, defaults);
    params.minigame.skygardenConfigRef.current = parsed;
    params.minigame.setSkygardenConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  if (params.name === 'minigame.closeSkygarden') {
    params.minigame.skygardenConfigRef.current = null;
    params.minigame.setSkygardenConfig(null);
    params.syncCanGoBack();
    params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: 'skygarden' }]);
    return { ok: true };
  }
  if (params.name === 'minigame.openBoard') {
    const parsed = parseBoardOverlayConfig(params.data, defaults);
    params.minigame.boardConfigRef.current = parsed;
    params.minigame.setBoardConfig(parsed);
    params.syncCanGoBack();
    return { ok: true };
  }
  const closingBoard = params.minigame.boardConfigRef.current?.game ?? 'chess';
  params.minigame.boardConfigRef.current = null;
  params.minigame.setBoardConfig(null);
  params.syncCanGoBack();
  params.lynxView?.sendGlobalEvent('minigameClosed', [{ game: closingBoard }]);
  return { ok: true };
}

export function clearNativeShellWindowCallbacks(): void {
  delete window.__cncAndroidBack;
  delete window.__cncAppResumed;
  delete window.__cncAppForegroundChanged;
  delete window.__cncSsoSession;
  delete window.__cncSystemThemeChanged;
  delete window.__cncSafeAreaInsets;
  delete window.__cncImeInsets;
}
