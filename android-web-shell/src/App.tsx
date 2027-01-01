import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { MinigameOverlayHost } from './components/MinigameOverlayHost';
import { NewYearCelebrationOverlay } from './new-year/NewYearCelebrationOverlay';
import {
  dismissBootSplashElement,
  getAndroidBridge,
  readInitialGlobalProps,
  resolveMobileResource,
} from './shell/bootProps';
import { useWinterSeasonSync } from './shell/hostRuntimeHooks';
import { syncAppReadySafeArea } from './shell/nativeBridgeActions';
import { ShellSplashAndErrorOverlays } from './shell/ShellOverlays';
import { BUNDLE_URL, type ShellState } from './shell/shellTypes';
import { PRESET_CANVAS } from './shell/themeSurface';
import { useAndroidBootLifecycle } from './shell/useAndroidBootLifecycle';
import { useLynxHostBridge } from './shell/useLynxHostBridge';
import {
  clearAppUpdateNotice,
  installAppUpdateBridge,
  useAppUpdateNotice,
} from './update/appUpdateNotice';
import { isWinterSnowSeason } from './winter/winterSeason';

installAppUpdateBridge();

const AppUpdateOverlay = lazy(() => import('./update/AppUpdateOverlay'));
const WinterSnowfallOverlay = lazy(() => import('./winter/WinterSnowfallOverlay'));

export function App() {
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [shellState, setShellState] = useState<ShellState>('loading');
  const [overlayMounted, setOverlayMounted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [inWinterSeason, setInWinterSeason] = useState<boolean>(() => isWinterSnowSeason());

  const btsReadyRef = useRef<boolean>(false);
  const checkReadyRef = useRef<(() => void) | null>(null);
  const onSafeAreaUpdatedDuringBootRef = useRef<(() => void) | null>(null);
  const nativeReadyNotifiedRef = useRef<boolean>(false);
  const lastCanGoBackSentRef = useRef<boolean>(false);

  const initialProps = useMemo(() => readInitialGlobalProps(), [reloadKey]);

  useLayoutEffect(() => {
    lastCanGoBackSentRef.current = false;
  }, [initialProps]);

  const handleCanGoBackChange = useCallback((canGoBack: boolean) => {
    if (lastCanGoBackSentRef.current === canGoBack) return;
    lastCanGoBackSentRef.current = canGoBack;
    const bridge = getAndroidBridge();
    if (bridge && typeof bridge.setCanGoBack === 'function') {
      bridge.setCanGoBack(canGoBack);
    }
  }, []);

  const resolveResource = useCallback(
    (src: string) => resolveMobileResource(src, initialProps.apiBaseUrl),
    [initialProps.apiBaseUrl],
  );

  const hostSafeAreaRef = useRef<{ safeAreaTop: number; safeAreaBottom: number }>({
    safeAreaTop: initialProps.safeAreaTop,
    safeAreaBottom: initialProps.safeAreaBottom,
  });
  const setHostSafeAreaRef = useRef<
    ((insets: { safeAreaTop: number; safeAreaBottom: number }) => void) | null
  >(null);

  const handleAppReady = useCallback(
    (data: Record<string, unknown> | undefined, lynxView: LynxViewElement | null) => {
      btsReadyRef.current = true;
      const needsEmit = syncAppReadySafeArea({
        lynxView,
        data,
        safeAreaRef: hostSafeAreaRef,
        setSafeAreaInsets: (next) => setHostSafeAreaRef.current?.(next),
      });
      if (needsEmit) {
        lynxView?.sendGlobalEvent('safeAreaInsetsChanged', [hostSafeAreaRef.current]);
      }
      checkReadyRef.current?.();
    },
    [],
  );

  const handleSafeAreaUpdated = useCallback(
    (next: { safeAreaTop: number; safeAreaBottom: number }, changed: boolean) => {
      hostSafeAreaRef.current = next;
      if (changed) onSafeAreaUpdatedDuringBootRef.current?.();
    },
    [],
  );

  const host = useLynxHostBridge({
    reloadKey,
    initialProps,
    preferElementWidth: false,
    applyThemeToDocument: true,
    syncGlobalPropsOnSnowfallStorage: true,
    getBridge: getAndroidBridge,
    resolveResource,
    onCanGoBackChange: handleCanGoBackChange,
    onAppReady: handleAppReady,
    onSafeAreaUpdated: handleSafeAreaUpdated,
  });

  hostSafeAreaRef.current = host.safeAreaRef.current;
  setHostSafeAreaRef.current = host.setSafeAreaInsets;

  useWinterSeasonSync(host.snowfallEnabledRef, setInWinterSeason);

  const bootQueues = useMemo(
    () => ({
      pendingForegroundStateRef: host.pendingForegroundStateRef,
    }),
    [host.pendingForegroundStateRef],
  );

  const hasShadowCompiledStyles = useCallback((sr: ShadowRoot): boolean => {
    return (
      (Array.isArray(sr.adoptedStyleSheets) && sr.adoptedStyleSheets.length > 0) ||
      Array.from(sr.querySelectorAll('style')).some(
        (styleEl) => (styleEl.textContent?.length ?? 0) > 100,
      )
    );
  }, []);

  const notifyNativeHostReady = useCallback(() => {
    if (nativeReadyNotifiedRef.current) return;
    nativeReadyNotifiedRef.current = true;
    try {
      getAndroidBridge()?.notifyWebReady?.();
    } catch {
      // Ignore bridge notification errors.
    }
  }, []);

  const handleReload = useCallback(() => {
    nativeReadyNotifiedRef.current = false;
    setErrorMessage('');
    setShellState('loading');
    setOverlayMounted(true);
    setReloadKey((prev) => prev + 1);
  }, []);

  useLayoutEffect(() => {
    if (shellState === 'error') {
      dismissBootSplashElement(true);
      notifyNativeHostReady();
    }
  }, [notifyNativeHostReady, shellState]);

  useAndroidBootLifecycle({
    reloadKey,
    nativeSplash: Boolean(initialProps.nativeSplash),
    lynxViewRef: host.lynxViewRef,
    lynxReadyRef: host.lynxReadyRef,
    btsReadyRef,
    checkReadyRef,
    onSafeAreaUpdatedDuringBootRef,
    safeAreaRef: host.safeAreaRef,
    keyboardMetricsRef: host.keyboardMetricsRef,
    imeInsetsRef: host.imeInsetsRef,
    maxViewportHeightRef: host.maxViewportHeightRef,
    lastViewportHeightRef: host.lastViewportHeightRef,
    lastViewportWidthRef: host.lastViewportWidthRef,
    queues: bootQueues,
    setSafeAreaInsets: host.setSafeAreaInsets,
    setShellState,
    setOverlayMounted,
    setErrorMessage,
    hasShadowCompiledStyles,
    notifyNativeHostReady,
  });

  const activeCanvas = PRESET_CANVAS[host.activePreset] ?? PRESET_CANVAS['apple-glass'];
  const activeSurfaceStyle = {
    backgroundColor: host.activeTheme === 'light' ? activeCanvas.light : activeCanvas.dark,
    color: host.activeTheme === 'light' ? activeCanvas.fgLight : activeCanvas.fgDark,
  };
  const shouldMountSnowfall =
    host.snowfallEnabled && shellState === 'ready' && inWinterSeason && !host.snowfallSuppressed;

  const gameOpen = Boolean(
    host.monopolyConfig ||
      host.gunnyConfig ||
      host.unoConfig ||
      host.kittensConfig ||
      host.bomberConfig ||
      host.ludoConfig ||
      host.baucuaConfig ||
      host.skygardenConfig ||
      host.boardConfig,
  );
  const updateNotice = useAppUpdateNotice();
  const handleStartUpdate = useCallback(() => {
    getAndroidBridge()?.startAppUpdate?.();
  }, []);
  const handleSnoozeUpdate = useCallback(() => {
    getAndroidBridge()?.snoozeAppUpdate?.();
    clearAppUpdateNotice();
  }, []);

  return (
    <div
      className={
        host.activeTheme === 'light' ? 'shell-root shell-root--light' : 'shell-root shell-root--dark'
      }
      style={activeSurfaceStyle}
    >
      <lynx-view
        key={reloadKey}
        ref={host.lynxViewRef}
        url={BUNDLE_URL}
        transform-vw=""
        transform-vh=""
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          minWidth: '100%',
          height: '100%',
          display: 'flex',
        }}
      />

      {shouldMountSnowfall && (
        <Suspense fallback={null}>
          <WinterSnowfallOverlay
            enabled={host.snowfallEnabled && shellState === 'ready'}
            theme={host.activeTheme}
            containerMode="viewport"
            suppressed={host.snowfallSuppressed}
          />
        </Suspense>
      )}

      <ShellSplashAndErrorOverlays
        shellState={shellState}
        overlayMounted={overlayMounted}
        activeTheme={host.activeTheme}
        activeSurfaceStyle={activeSurfaceStyle}
        errorMessage={errorMessage}
        onReload={handleReload}
      />

      <MinigameOverlayHost
        containerMode="viewport"
        safeAreaTop={host.safeAreaInsets.safeAreaTop}
        safeAreaBottom={host.safeAreaInsets.safeAreaBottom}
        monopolyConfig={host.monopolyConfig}
        monopolyBackHandlerRef={host.monopolyBackHandlerRef}
        onMonopolyScoreUpdated={host.handleMonopolyScoreUpdated}
        onCloseMonopoly={host.handleCloseMonopoly}
        gunnyConfig={host.gunnyConfig}
        gunnyBackHandlerRef={host.gunnyBackHandlerRef}
        onGunnyScoreUpdated={host.handleGunnyScoreUpdated}
        onCloseGunny={host.handleCloseGunny}
        unoConfig={host.unoConfig}
        unoBackHandlerRef={host.unoBackHandlerRef}
        onUnoScoreUpdated={host.handleUnoScoreUpdated}
        onCloseUno={host.handleCloseUno}
        kittensConfig={host.kittensConfig}
        kittensBackHandlerRef={host.kittensBackHandlerRef}
        onKittensScoreUpdated={host.handleKittensScoreUpdated}
        onCloseKittens={host.handleCloseKittens}
        bomberConfig={host.bomberConfig}
        bomberBackHandlerRef={host.bomberBackHandlerRef}
        onBomberScoreUpdated={host.handleBomberScoreUpdated}
        onCloseBomber={host.handleCloseBomber}
        ludoConfig={host.ludoConfig}
        ludoBackHandlerRef={host.ludoBackHandlerRef}
        onLudoScoreUpdated={host.handleLudoScoreUpdated}
        onCloseLudo={host.handleCloseLudo}
        baucuaConfig={host.baucuaConfig}
        baucuaBackHandlerRef={host.baucuaBackHandlerRef}
        onBaucuaScoreUpdated={host.handleBaucuaScoreUpdated}
        onCloseBaucua={host.handleCloseBaucua}
        skygardenConfig={host.skygardenConfig}
        skygardenBackHandlerRef={host.skygardenBackHandlerRef}
        onSkygardenScoreUpdated={host.handleSkygardenScoreUpdated}
        onCloseSkygarden={host.handleCloseSkygarden}
        boardConfig={host.boardConfig}
        boardBackHandlerRef={host.boardBackHandlerRef}
        onBoardScoreUpdated={host.handleBoardScoreUpdated}
        onCloseBoard={host.handleCloseBoard}
      />

      {/* Never over a running game: the card waits for the player to come back to the lobby. */}
      {updateNotice && shellState === 'ready' && !gameOpen && (
        <Suspense fallback={null}>
          <AppUpdateOverlay
            notice={updateNotice}
            locale="vi"
            theme={host.activeTheme}
            safeAreaBottom={host.safeAreaInsets.safeAreaBottom}
            onUpdate={handleStartUpdate}
            onLater={handleSnoozeUpdate}
            onClose={clearAppUpdateNotice}
          />
        </Suspense>
      )}

      <NewYearCelebrationOverlay
        ready={shellState === 'ready'}
        theme={host.activeTheme}
        containerMode="viewport"
        safeAreaTop={host.safeAreaInsets.safeAreaTop}
        safeAreaBottom={host.safeAreaInsets.safeAreaBottom}
        bridge={getAndroidBridge()}
      />
    </div>
  );
}

export default App;
