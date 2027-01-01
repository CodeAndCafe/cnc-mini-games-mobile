import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import {
  createInputCaretController,
  type InputCaretController,
} from '../input/inputCaretBridge';
import {
  dispatchClipboardWrite,
  dispatchInputDeleteBackwardGrapheme,
  dispatchInputSetCaretMode,
  dispatchInputSyncCaret,
  dispatchKeyboardHide,
  dispatchShareNative,
} from './bridgeHelpers';
import {
  attachSnowfallAndMediaListeners,
  createHostKeyboardAndViewportController,
  detectShadowSnowfallSuppressedSurface,
} from './hostRuntimeHooks';
import {
  isEditableElementFocused,
  syncKeyboardCssAndGlobal,
} from './keyboardMetrics';
import {
  applyFallbackThemeSetAction,
  applyKeyboardGetMetricsAction,
  applyOpenBrowserUrlAction,
  applyOpenSsoAction,
  applyOverlayBridgeAction,
  applyStorageSetBridgeAction,
  applyThemeBridgeAction,
  clearNativeShellWindowCallbacks,
  computeImeInsetsPayload,
  registerSecondaryNativeCallbacks,
} from './nativeBridgeActions';
import {
  KEYBOARD_METRICS_EVENT_NAME,
  SNOWFALL_EVENT_NAME,
  type ExtendedAndroidBridge,
  type KeyboardMetricsSnapshot,
  type LocaleCode,
  type ThemeMode,
  type ThemePreference,
  type ThemePresetId,
} from './shellTypes';
import {
  appStorageGet,
  appStorageRemove,
  fallbackStorageSet,
} from './storageAndCache';
import {
  applyDocumentTheme,
  applySnowfallDomState,
  detectA11yFlags,
  normalizeThemeMode,
  parseSnowfallEnabled,
} from './themeSurface';
import { useMinigameOverlayState } from './useMinigameOverlayState';

export interface LynxHostBridgeBaseProps {
  theme: ThemeMode;
  themePreference: ThemePreference;
  themePreset: ThemePresetId;
  systemTheme: ThemeMode;
  locale: LocaleCode;
  safeAreaTop: number;
  safeAreaBottom: number;
  snowfallEnabled: boolean;
  keyboardHeightDp: number;
  keyboardVisible: boolean;
}

export interface UseLynxHostBridgeOptions<TProps extends LynxHostBridgeBaseProps> {
  reloadKey: number;
  initialProps: TProps;
  preferElementWidth: boolean;
  applyThemeToDocument: boolean;
  syncGlobalPropsOnSnowfallStorage: boolean;
  allowRelativeSsoUrl?: boolean;
  getBridge: () => ExtendedAndroidBridge | undefined;
  resolveResource: (src: string) => string;
  onCanGoBackChange: (canGoBack: boolean) => void;
  onAppReady?: (
    data: Record<string, unknown> | undefined,
    lynxView: LynxViewElement | null,
  ) => void;
  onSafeAreaUpdated?: (
    safeArea: { safeAreaTop: number; safeAreaBottom: number },
    changed: boolean,
  ) => void;
  onAfterSsoSession?: (token: string, userId: string) => void;
}

export function useLynxHostBridge<TProps extends LynxHostBridgeBaseProps>(
  options: UseLynxHostBridgeOptions<TProps>,
) {
  const {
    reloadKey,
    initialProps,
    preferElementWidth,
    applyThemeToDocument,
    syncGlobalPropsOnSnowfallStorage,
    allowRelativeSsoUrl = false,
    getBridge,
    resolveResource,
    onCanGoBackChange,
    onAppReady,
    onSafeAreaUpdated,
    onAfterSsoSession,
  } = options;

  const lynxViewRef = useRef<LynxViewElement | null>(null);
  const inputCaretControllerRef = useRef<InputCaretController | null>(null);

  const [activeTheme, setActiveTheme] = useState<ThemeMode>(initialProps.theme);
  const [activePreset, setActivePreset] = useState<ThemePresetId>(initialProps.themePreset);
  const [snowfallEnabled, setSnowfallEnabled] = useState<boolean>(initialProps.snowfallEnabled);
  const [explicitSurfaceSuppressed, setExplicitSurfaceSuppressed] = useState<boolean>(false);
  const [shadowSuppressedSurfaceActive, setShadowSuppressedSurfaceActive] =
    useState<boolean>(false);
  const [safeAreaInsets, setSafeAreaInsets] = useState({
    safeAreaTop: initialProps.safeAreaTop,
    safeAreaBottom: initialProps.safeAreaBottom,
  });
  const syncCanGoBackRef = useRef<() => void>(() => {});
  const minigame = useMinigameOverlayState({ lynxViewRef, syncCanGoBackRef });

  const activeThemeRef = useRef<ThemeMode>(activeTheme);
  activeThemeRef.current = activeTheme;
  const themePreferenceRef = useRef<ThemePreference>(initialProps.themePreference);
  const themePresetRef = useRef<ThemePresetId>(initialProps.themePreset);
  themePresetRef.current = activePreset;
  const systemThemeRef = useRef<ThemeMode>(initialProps.systemTheme);
  const activeLocaleRef = useRef<LocaleCode>(initialProps.locale);
  const snowfallEnabledRef = useRef<boolean>(snowfallEnabled);
  snowfallEnabledRef.current = snowfallEnabled;
  const safeAreaRef = useRef({
    safeAreaTop: initialProps.safeAreaTop,
    safeAreaBottom: initialProps.safeAreaBottom,
  });
  const keyboardMetricsRef = useRef<KeyboardMetricsSnapshot>({
    heightDp: initialProps.keyboardHeightDp,
    liveHeightDp: initialProps.keyboardVisible ? initialProps.keyboardHeightDp : 0,
    visible: initialProps.keyboardVisible,
    animating: false,
    progress: initialProps.keyboardVisible ? 1 : 0,
    measured: initialProps.keyboardHeightDp > 0,
  });
  const imeInsetsRef = useRef({ imeBottom: 0, imeVisible: false });
  const maxViewportHeightRef = useRef<number>(0);
  const lastViewportHeightRef = useRef<number>(0);
  const lastViewportWidthRef = useRef<number>(0);
  const lynxReadyRef = useRef<boolean>(false);
  const lastAppResumedEmitRef = useRef<number>(0);
  const pendingForegroundStateRef = useRef<boolean | null>(null);
  const lynxCanGoBackRef = useRef<boolean>(false);
  const explicitSurfaceBridgeSeenRef = useRef<boolean>(false);

  const syncCanGoBack = useCallback(() => {
    onCanGoBackChange(lynxCanGoBackRef.current || minigame.isAnyOverlayActive());
  }, [minigame.isAnyOverlayActive, onCanGoBackChange]);
  syncCanGoBackRef.current = syncCanGoBack;

  useEffect(() => {
    syncCanGoBack();
  }, [minigame.hasActiveOverlay, syncCanGoBack]);

  useLayoutEffect(() => {
    themePreferenceRef.current = initialProps.themePreference;
    themePresetRef.current = initialProps.themePreset;
    systemThemeRef.current = initialProps.systemTheme;
    activeLocaleRef.current = initialProps.locale;
    safeAreaRef.current = {
      safeAreaTop: initialProps.safeAreaTop,
      safeAreaBottom: initialProps.safeAreaBottom,
    };
    setSafeAreaInsets({
      safeAreaTop: initialProps.safeAreaTop,
      safeAreaBottom: initialProps.safeAreaBottom,
    });
    setActiveTheme(initialProps.theme);
    setActivePreset(initialProps.themePreset);
    setSnowfallEnabled(initialProps.snowfallEnabled);
    setExplicitSurfaceSuppressed(false);
    setShadowSuppressedSurfaceActive(false);
    explicitSurfaceBridgeSeenRef.current = false;
    applySnowfallDomState(initialProps.snowfallEnabled, false);
    if (initialProps.keyboardHeightDp > 0) {
      syncKeyboardCssAndGlobal(
        initialProps.keyboardHeightDp,
        initialProps.keyboardVisible ? initialProps.keyboardHeightDp : 0,
      );
    }
    if (applyThemeToDocument) {
      applyDocumentTheme(initialProps.theme, initialProps.themePreset);
    }
  }, [
    applyThemeToDocument,
    initialProps.keyboardHeightDp,
    initialProps.keyboardVisible,
    initialProps.locale,
    initialProps.safeAreaBottom,
    initialProps.safeAreaTop,
    initialProps.snowfallEnabled,
    initialProps.systemTheme,
    initialProps.theme,
    initialProps.themePreference,
    initialProps.themePreset,
  ]);

  const applySnowfallUpdate = useCallback((raw: unknown) => {
    const nextEnabled = parseSnowfallEnabled(raw);
    fallbackStorageSet('snowfallEnabled', nextEnabled ? 'true' : 'false');
    snowfallEnabledRef.current = nextEnabled;
    setSnowfallEnabled(nextEnabled);
    applySnowfallDomState(nextEnabled);
    if (lynxViewRef.current) {
      lynxViewRef.current.globalProps = {
        ...(lynxViewRef.current.globalProps as Record<string, unknown> | undefined),
        snowfallEnabled: nextEnabled,
      };
    }
    window.dispatchEvent(
      new CustomEvent(SNOWFALL_EVENT_NAME, { detail: { enabled: nextEnabled } }),
    );
    return nextEnabled;
  }, []);

  const handleNativeModulesCall = useCallback(
    (name: string, data: Record<string, unknown> | undefined, moduleName: string) => {
      if (moduleName !== 'bridge') return undefined;
      const bridge = getBridge();

      switch (name) {
        case 'storage.get':
        case 'storageGet': {
          const key = typeof data?.key === 'string' ? data.key : '';
          return appStorageGet(bridge, key);
        }
        case 'storage.set':
        case 'storageSet':
          return applyStorageSetBridgeAction({
            bridge,
            data,
            applyThemeToDocument,
            themePreferenceRef,
            themePresetRef,
            systemThemeRef,
            activeLocaleRef,
            setActiveTheme,
            setActivePreset,
            applySnowfallUpdate,
          });
        case 'storage.remove':
        case 'storageRemove': {
          const key = typeof data?.key === 'string' ? data.key : '';
          if (!key) return { ok: false };
          return { ok: appStorageRemove(bridge, key) };
        }
        case 'snowfall.set':
          return { ok: true, enabled: applySnowfallUpdate(data?.enabled) };
        case 'surface.setSnowfallSuppressed': {
          const suppressed = Boolean(data?.suppressed);
          explicitSurfaceBridgeSeenRef.current = true;
          setShadowSuppressedSurfaceActive(false);
          setExplicitSurfaceSuppressed(suppressed);
          return { ok: true, suppressed };
        }
        case 'keyboard.hide':
          return dispatchKeyboardHide(
            bridge,
            lynxViewRef.current,
            inputCaretControllerRef.current,
            data,
          );
        case 'keyboard.setSlotState': {
          try {
            if (bridge && typeof bridge.setKeyboardSlotState === 'function') {
              bridge.setKeyboardSlotState(JSON.stringify(data ?? {}));
            }
          } catch {
            // Ignore native slot hint errors.
          }
          return { ok: true };
        }
        case 'keyboard.getMetrics':
          return applyKeyboardGetMetricsAction({
            bridge,
            keyboardMetricsRef,
            imeInsetsRef,
            maxViewportHeightRef,
            lastViewportHeightRef,
            lastViewportWidthRef,
          });
        case 'input.setCaretMode':
          return dispatchInputSetCaretMode(bridge, inputCaretControllerRef.current, data);
        case 'input.syncCaret':
          return dispatchInputSyncCaret(inputCaretControllerRef.current, data);
        case 'input.deleteBackwardGrapheme':
        case 'input.deleteBackward':
          return dispatchInputDeleteBackwardGrapheme(inputCaretControllerRef.current, data);
        case 'auth.openSso':
          return applyOpenSsoAction(bridge, data, allowRelativeSsoUrl);
        case 'browser.openUrl':
          return applyOpenBrowserUrlAction(bridge, data);
        case 'share.native':
          return dispatchShareNative(bridge, data);
        case 'clipboard.write':
          return dispatchClipboardWrite(bridge, data);
        case 'nav.canGoBack':
          lynxCanGoBackRef.current = Boolean(data?.canGoBack);
          syncCanGoBack();
          return { ok: true };
        case 'theme.set':
          return applyThemeToDocument
            ? applyThemeBridgeAction({
                bridge,
                data,
                themePreferenceRef,
                themePresetRef,
                systemThemeRef,
                activeThemeRef,
                setActivePreset,
                setActiveTheme,
              })
            : applyFallbackThemeSetAction({
                data,
                themePreferenceRef,
                systemThemeRef,
                setActivePreset,
                setActiveTheme,
              });
        case 'app.ready':
          if (!explicitSurfaceBridgeSeenRef.current) {
            const initialSuppressed = detectShadowSnowfallSuppressedSurface(lynxViewRef.current);
            setShadowSuppressedSurfaceActive((prev) =>
              prev === initialSuppressed ? prev : initialSuppressed,
            );
          }
          onAppReady?.(data, lynxViewRef.current);
          return { ok: true };
        case 'app.checkUpdate':
          return { started: Boolean(bridge?.checkAppUpdate?.()) };
        case 'minigame.openMonopoly':
        case 'minigame.closeMonopoly':
        case 'minigame.openGunny':
        case 'minigame.closeGunny':
        case 'minigame.openUno':
        case 'minigame.closeUno':
        case 'minigame.openKittens':
        case 'minigame.closeKittens':
        case 'minigame.openBomber':
        case 'minigame.closeBomber':
        case 'minigame.openLudo':
        case 'minigame.closeLudo':
        case 'minigame.openBauCua':
        case 'minigame.closeBauCua':
        case 'minigame.openSkygarden':
        case 'minigame.closeSkygarden':
        case 'minigame.openBoard':
        case 'minigame.closeBoard':
          return applyOverlayBridgeAction({
            name,
            data,
            activeLocaleRef,
            activeThemeRef,
            themePresetRef,
            apiBaseUrl:
              typeof (initialProps as { apiBaseUrl?: unknown }).apiBaseUrl === 'string'
                ? ((initialProps as { apiBaseUrl?: string }).apiBaseUrl ?? '')
                : '',
            lynxView: lynxViewRef.current,
            minigame,
            syncCanGoBack,
          });
        default:
          return undefined;
      }
    },
    [
      allowRelativeSsoUrl,
      applySnowfallUpdate,
      applyThemeToDocument,
      getBridge,
      initialProps,
      minigame,
      onAppReady,
      syncCanGoBack,
    ],
  );

  useLayoutEffect(() => {
    const el = lynxViewRef.current;
    if (!el) return;

    el.globalProps = { ...initialProps } as unknown as typeof el.globalProps;
    el.onNativeModulesCall = handleNativeModulesCall;
    el.resolveResource = resolveResource;

    const inputCaretController = createInputCaretController({
      getRoot: () => lynxViewRef.current?.shadowRoot ?? document,
      getShadowHost: () => lynxViewRef.current,
      initialActive: false,
      onSelectionChanged: (payload) => {
        lynxViewRef.current?.sendGlobalEvent('inputSelectionChanged', [payload]);
      },
      onUserRequestKeyboard: (payload) => {
        lynxViewRef.current?.sendGlobalEvent('composerInputRestoreKeyboard', [payload]);
      },
    });
    inputCaretControllerRef.current = inputCaretController;
    inputCaretController.attach();

    const dispatchSystemTheme = (resolvedSystemTheme: ThemeMode) => {
      const normalized = normalizeThemeMode(resolvedSystemTheme);
      systemThemeRef.current = normalized;
      if (themePreferenceRef.current === 'system') {
        setActiveTheme(normalized);
        if (applyThemeToDocument) applyDocumentTheme(normalized, themePresetRef.current);
      }
      lynxViewRef.current?.sendGlobalEvent('systemThemeChanged', [{ theme: normalized }]);
    };

    window.__cncAndroidBack = () => {
      if (minigame.handleMinigameBack()) return;
      lynxViewRef.current?.sendGlobalEvent('androidBack', []);
    };
    window.__cncSafeAreaInsets = (top: number, bottom: number) => {
      const safeAreaTop = typeof top === 'number' && Number.isFinite(top) && top >= 0 ? top : 0;
      const safeAreaBottom =
        typeof bottom === 'number' && Number.isFinite(bottom) && bottom >= 0 ? bottom : 0;
      const changed =
        safeAreaRef.current.safeAreaTop !== safeAreaTop ||
        safeAreaRef.current.safeAreaBottom !== safeAreaBottom;
      safeAreaRef.current = { safeAreaTop, safeAreaBottom };
      setSafeAreaInsets({ safeAreaTop, safeAreaBottom });
      if (lynxViewRef.current) {
        lynxViewRef.current.globalProps = {
          ...(lynxViewRef.current.globalProps as Record<string, unknown> | undefined),
          safeAreaTop,
          safeAreaBottom,
        };
        lynxViewRef.current.sendGlobalEvent('safeAreaInsetsChanged', [
          { safeAreaTop, safeAreaBottom },
        ]);
      }
      onSafeAreaUpdated?.({ safeAreaTop, safeAreaBottom }, changed);
    };

    const emitImeInsets = (
      imeBottomRaw: number,
      imeVisibleRaw: boolean,
      syncGlobalProps: boolean,
      liveHeightRaw?: number,
      animatingRaw?: boolean,
      progressRaw?: number,
    ) => {
      const payload = computeImeInsetsPayload({
        el,
        lynxView: lynxViewRef.current,
        imeBottomRaw,
        imeVisibleRaw,
        syncGlobalProps,
        imeInsetsRef,
        lastViewportHeightRef,
        liveHeightRaw,
        animatingRaw,
        progressRaw,
      });
      lynxViewRef.current?.sendGlobalEvent('imeInsetsChanged', [payload]);
    };

    window.__cncImeInsets = (imeBottomDp, imeVisible, liveHeightDp, animating, progress) => {
      emitImeInsets(imeBottomDp, imeVisible, true, liveHeightDp, animating, progress);
    };

    const viewportCtrl = createHostKeyboardAndViewportController({
      el,
      lynxViewRef,
      keyboardMetricsRef,
      imeInsetsRef,
      maxViewportHeightRef,
      lastViewportHeightRef,
      lastViewportWidthRef,
      preferElementWidth,
      getBridge,
      isEditableFocused: isEditableElementFocused,
      emitImeInsets,
    });
    window.addEventListener(KEYBOARD_METRICS_EVENT_NAME, viewportCtrl.handleNativeKeyboardMetrics);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener?.('resize', viewportCtrl.handleHostViewportResize);
    window.addEventListener('resize', viewportCtrl.handleHostViewportResize);

    let hostResizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      try {
        hostResizeObserver = new ResizeObserver(() => viewportCtrl.handleHostViewportResize());
        hostResizeObserver.observe(el);
      } catch {
        hostResizeObserver = null;
      }
    }

    const detachSnowAndMedia = attachSnowfallAndMediaListeners({
      lynxViewRef,
      snowfallEnabledRef,
      setSnowfallEnabled,
      syncGlobalPropsOnStorage: syncGlobalPropsOnSnowfallStorage,
      onSystemThemeChange: dispatchSystemTheme,
      onA11yChange: () => {
        const nextFlags = detectA11yFlags();
        if (lynxViewRef.current) {
          lynxViewRef.current.globalProps = {
            ...(lynxViewRef.current.globalProps as Record<string, unknown> | undefined),
            ...nextFlags,
          };
          lynxViewRef.current.sendGlobalEvent('a11yChanged', [nextFlags]);
        }
      },
    });

    const emitAppResumed = () => {
      const now = Date.now();
      if (now - lastAppResumedEmitRef.current < 1000) return;
      lastAppResumedEmitRef.current = now;
      if (lynxReadyRef.current && lynxViewRef.current) {
        lynxViewRef.current.sendGlobalEvent('appResumed', [{ ts: now }]);
      }
    };
    const detachSecondaryCallbacks = registerSecondaryNativeCallbacks({
      lynxViewRef,
      lynxReadyRef,
      pendingForegroundStateRef,
      dispatchSystemTheme,
      emitAppResumed,
    });

    if (onAfterSsoSession) {
      const prevSso = window.__cncSsoSession;
      window.__cncSsoSession = (token: string, userId: string) => {
        onAfterSsoSession(token, userId);
        prevSso?.(token, userId);
      };
    }

    window.__cncAppResumed = () => {
      emitAppResumed();
    };

    if (!explicitSurfaceBridgeSeenRef.current) {
      const initialSuppressed = detectShadowSnowfallSuppressedSurface(lynxViewRef.current);
      setShadowSuppressedSurfaceActive((prev) =>
        prev === initialSuppressed ? prev : initialSuppressed,
      );
    }

    return () => {
      inputCaretController.detach();
      if (inputCaretControllerRef.current === inputCaretController) {
        inputCaretControllerRef.current = null;
      }
      clearNativeShellWindowCallbacks();
      detachSecondaryCallbacks();
      window.removeEventListener(
        KEYBOARD_METRICS_EVENT_NAME,
        viewportCtrl.handleNativeKeyboardMetrics,
      );
      visualViewport?.removeEventListener?.('resize', viewportCtrl.handleHostViewportResize);
      window.removeEventListener('resize', viewportCtrl.handleHostViewportResize);
      hostResizeObserver?.disconnect();
      detachSnowAndMedia();
    };
  }, [
    applyThemeToDocument,
    getBridge,
    handleNativeModulesCall,
    initialProps,
    minigame,
    onAfterSsoSession,
    onSafeAreaUpdated,
    preferElementWidth,
    reloadKey,
    resolveResource,
    syncGlobalPropsOnSnowfallStorage,
  ]);

  const snowfallSuppressed =
    explicitSurfaceSuppressed || shadowSuppressedSurfaceActive || minigame.hasActiveOverlay;

  useEffect(() => {
    applySnowfallDomState(snowfallEnabled, snowfallSuppressed);
  }, [snowfallEnabled, snowfallSuppressed]);

  return {
    lynxViewRef,
    lynxReadyRef,
    activeTheme,
    activePreset,
    snowfallEnabled,
    snowfallEnabledRef,
    snowfallSuppressed,
    safeAreaInsets,
    safeAreaRef,
    setSafeAreaInsets,
    keyboardMetricsRef,
    imeInsetsRef,
    maxViewportHeightRef,
    lastViewportHeightRef,
    lastViewportWidthRef,
    pendingForegroundStateRef,
    monopolyConfig: minigame.monopolyConfig,
    monopolyBackHandlerRef: minigame.monopolyBackHandlerRef,
    handleCloseMonopoly: minigame.handleCloseMonopoly,
    handleMonopolyScoreUpdated: minigame.handleMonopolyScoreUpdated,
    gunnyConfig: minigame.gunnyConfig,
    gunnyBackHandlerRef: minigame.gunnyBackHandlerRef,
    handleCloseGunny: minigame.handleCloseGunny,
    handleGunnyScoreUpdated: minigame.handleGunnyScoreUpdated,
    unoConfig: minigame.unoConfig,
    unoBackHandlerRef: minigame.unoBackHandlerRef,
    handleCloseUno: minigame.handleCloseUno,
    handleUnoScoreUpdated: minigame.handleUnoScoreUpdated,
    kittensConfig: minigame.kittensConfig,
    kittensBackHandlerRef: minigame.kittensBackHandlerRef,
    handleCloseKittens: minigame.handleCloseKittens,
    handleKittensScoreUpdated: minigame.handleKittensScoreUpdated,
    bomberConfig: minigame.bomberConfig,
    bomberBackHandlerRef: minigame.bomberBackHandlerRef,
    handleCloseBomber: minigame.handleCloseBomber,
    handleBomberScoreUpdated: minigame.handleBomberScoreUpdated,
    ludoConfig: minigame.ludoConfig,
    ludoBackHandlerRef: minigame.ludoBackHandlerRef,
    handleCloseLudo: minigame.handleCloseLudo,
    handleLudoScoreUpdated: minigame.handleLudoScoreUpdated,
    baucuaConfig: minigame.baucuaConfig,
    baucuaBackHandlerRef: minigame.baucuaBackHandlerRef,
    handleCloseBaucua: minigame.handleCloseBaucua,
    handleBaucuaScoreUpdated: minigame.handleBaucuaScoreUpdated,
    skygardenConfig: minigame.skygardenConfig,
    skygardenBackHandlerRef: minigame.skygardenBackHandlerRef,
    handleCloseSkygarden: minigame.handleCloseSkygarden,
    handleSkygardenScoreUpdated: minigame.handleSkygardenScoreUpdated,
    boardConfig: minigame.boardConfig,
    boardBackHandlerRef: minigame.boardBackHandlerRef,
    handleCloseBoard: minigame.handleCloseBoard,
    handleBoardScoreUpdated: minigame.handleBoardScoreUpdated,
  };
}
