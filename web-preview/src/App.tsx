import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MinigameOverlayHost } from '../../android-web-shell/src/components/MinigameOverlayHost';
import { NewYearCelebrationOverlay } from '../../android-web-shell/src/new-year/NewYearCelebrationOverlay';
import { fallbackStorageSet } from '../../android-web-shell/src/shell/storageAndCache';
import { PRESET_CANVAS } from '../../android-web-shell/src/shell/themeSurface';
import { useLynxHostBridge } from '../../android-web-shell/src/shell/useLynxHostBridge';
import { isWinterSnowSeason } from '../../android-web-shell/src/winter/winterSeason';
import {
  BUNDLE_PATH,
  dismissPreviewBootCurtain,
  readPreviewInitialGlobalProps,
  resolvePreviewResource,
  type BundleStatus,
  type ViewportMode,
} from './preview/previewBoot';
import { PreviewBootCurtain } from './preview/PreviewBootCurtain';
import { PreviewHeader } from './preview/PreviewHeader';
import { usePreviewBoot } from './preview/usePreviewBoot';

const WinterSnowfallOverlay = lazy(
  () => import('../../android-web-shell/src/winter/WinterSnowfallOverlay'),
);

const NO_NATIVE_BRIDGE = () => undefined;

export function App() {
  const [mode, setMode] = useState<ViewportMode>('mobile');
  const [status, setStatus] = useState<BundleStatus>('loading');
  const [statusDetail, setStatusDetail] = useState<string>('Mounting main.web.bundle...');
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [canGoBack, setCanGoBack] = useState<boolean>(false);
  const [viewportReady, setViewportReady] = useState<boolean>(false);
  const [curtainMounted, setCurtainMounted] = useState<boolean>(true);

  const btsReadyRef = useRef<boolean>(false);
  const checkReadyRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    dismissPreviewBootCurtain();
  }, []);

  const initialProps = useMemo(() => readPreviewInitialGlobalProps(), [reloadKey]);

  const handleAfterSsoSession = useCallback((token: string, userId: string) => {
    fallbackStorageSet('token', token);
    if (userId) fallbackStorageSet('userId', userId);
  }, []);

  const handleAppReady = useCallback(() => {
    btsReadyRef.current = true;
    checkReadyRef.current?.();
  }, []);

  const handleReload = useCallback(() => {
    btsReadyRef.current = false;
    setViewportReady(false);
    setCurtainMounted(true);
    setStatus('loading');
    setStatusDetail('Reloading /main.web.bundle...');
    setReloadKey((k) => k + 1);
  }, []);

  const host = useLynxHostBridge({
    reloadKey,
    initialProps,
    preferElementWidth: true,
    applyThemeToDocument: true,
    syncGlobalPropsOnSnowfallStorage: false,
    allowRelativeSsoUrl: true,
    getBridge: NO_NATIVE_BRIDGE,
    resolveResource: resolvePreviewResource,
    onCanGoBackChange: setCanGoBack,
    onAppReady: handleAppReady,
    onAfterSsoSession: handleAfterSsoSession,
  });

  const bootQueues = useMemo(
    () => ({
      pendingForegroundStateRef: host.pendingForegroundStateRef,
    }),
    [host.pendingForegroundStateRef],
  );

  usePreviewBoot({
    reloadKey,
    lynxViewRef: host.lynxViewRef,
    lynxReadyRef: host.lynxReadyRef,
    btsReadyRef,
    checkReadyRef,
    keyboardMetricsRef: host.keyboardMetricsRef,
    maxViewportHeightRef: host.maxViewportHeightRef,
    lastViewportHeightRef: host.lastViewportHeightRef,
    lastViewportWidthRef: host.lastViewportWidthRef,
    queues: bootQueues,
    setStatus,
    setStatusDetail,
    setViewportReady,
    setCurtainMounted,
  });

  const activeCanvas = PRESET_CANVAS[host.activePreset] ?? PRESET_CANVAS['apple-glass'];
  const activeSurfaceStyle = {
    backgroundColor: host.activeTheme === 'light' ? activeCanvas.light : activeCanvas.dark,
    color: host.activeTheme === 'light' ? activeCanvas.fgLight : activeCanvas.fgDark,
  };
  const shouldMountSnowfall =
    host.snowfallEnabled && viewportReady && isWinterSnowSeason() && !host.snowfallSuppressed;

  return (
    <div className={`preview-root preview-root--${host.activeTheme}`} style={activeSurfaceStyle}>
      <PreviewHeader
        status={status}
        statusDetail={statusDetail}
        canGoBack={canGoBack}
        mode={mode}
        onSimulateBack={() => window.__cncAndroidBack?.()}
        onReload={handleReload}
        onToggleMode={() => setMode((prev) => (prev === 'mobile' ? 'fullscreen' : 'mobile'))}
      />

      <main className={`preview-stage preview-stage--${mode}`}>
        <div className={mode === 'mobile' ? 'phone-bezel' : 'fullscreen-frame'}>
          {mode === 'mobile' && (
            <div className="phone-notch-bar" aria-hidden="true">
              <div className="phone-notch-pill" />
            </div>
          )}

          <div
            className="lynx-viewport"
            style={{
              position: 'relative',
              ...activeSurfaceStyle,
            }}
          >
            <lynx-view
              key={reloadKey}
              ref={host.lynxViewRef}
              url={BUNDLE_PATH}
              transform-vh=""
              transform-vw=""
              style={{
                position: 'relative',
                zIndex: 1,
                width: '100%',
                minWidth: '100%',
                height: '100%',
                display: 'flex',
              }}
            />

            <PreviewBootCurtain
              status={status}
              curtainMounted={curtainMounted}
              viewportReady={viewportReady}
              activeTheme={host.activeTheme}
              surfaceStyle={activeSurfaceStyle}
              statusDetail={statusDetail}
              onReload={handleReload}
            />

            {shouldMountSnowfall && (
              <Suspense fallback={null}>
                <WinterSnowfallOverlay
                  enabled={host.snowfallEnabled}
                  theme={host.activeTheme}
                  containerMode="contained"
                  suppressed={host.snowfallSuppressed}
                />
              </Suspense>
            )}

            <MinigameOverlayHost
              containerMode="contained"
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

            <NewYearCelebrationOverlay
              ready={viewportReady}
              theme={host.activeTheme}
              containerMode="contained"
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
