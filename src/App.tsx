import { useEffect, useState } from '@lynx-js/react';

import './styles/app.scss';

import { getLynxRuntime, getNativeModulesRuntime } from './api/client';
import { BottomTabBar } from './components/BottomTabBar';
import { HeaderBar } from './components/HeaderBar';
import { ArcadeLeaderboardScreen } from './screens/ArcadeLeaderboardScreen';
import {
  CreateAccountScreen,
  ForgotPasswordScreen,
  LoginScreen,
  ProfileScreen,
} from './screens/AuthScreens';
import { MiniGameScreen } from './screens/MiniGameScreen';
import { AppProvider, useNavigation, useThemeLocale } from './store/AppContext';

interface MediaQueryListLike {
  matches: boolean;
  addEventListener?: (type: 'change', listener: (event: { matches: boolean }) => void) => void;
  removeEventListener?: (type: 'change', listener: (event: { matches: boolean }) => void) => void;
  addListener?: (listener: (event: { matches: boolean }) => void) => void;
  removeListener?: (listener: (event: { matches: boolean }) => void) => void;
}

interface GlobalEventEmitterLike {
  addListener?: (eventName: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (eventName: string, listener: (...args: unknown[]) => void) => void;
}

interface A11yPreferences {
  reduceTransparency: boolean;
  reduceMotion: boolean;
  moreContrast: boolean;
}

const A11Y_MEDIA_QUERIES: ReadonlyArray<{
  key: keyof A11yPreferences;
  query: string;
}> = [
  { key: 'reduceTransparency', query: '(prefers-reduced-transparency: reduce)' },
  { key: 'reduceMotion', query: '(prefers-reduced-motion: reduce)' },
  { key: 'moreContrast', query: '(prefers-contrast: more)' },
];

function getSafeMatchMedia(query: string): MediaQueryListLike | null {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia(query) as unknown as MediaQueryListLike;
    }
  } catch {
    // Ignore when matchMedia is unavailable
  }
  return null;
}

function extractA11yPatch(raw: unknown): Partial<A11yPreferences> {
  const payload = Array.isArray(raw) ? raw[0] : raw;
  if (!payload || typeof payload !== 'object') return {};
  const obj = payload as Record<string, unknown>;
  const patch: Partial<A11yPreferences> = {};
  if (typeof obj.reduceTransparency === 'boolean') patch.reduceTransparency = obj.reduceTransparency;
  if (typeof obj.reduceMotion === 'boolean') patch.reduceMotion = obj.reduceMotion;
  if (typeof obj.moreContrast === 'boolean') patch.moreContrast = obj.moreContrast;
  return patch;
}

function readGlobalPropsA11y(): Partial<A11yPreferences> {
  try {
    const raw = getLynxRuntime()?.__globalProps as Record<string, unknown> | undefined;
    return extractA11yPatch(raw);
  } catch {
    return {};
  }
}

function readMatchMediaA11y(): A11yPreferences {
  return {
    reduceTransparency: Boolean(getSafeMatchMedia('(prefers-reduced-transparency: reduce)')?.matches),
    reduceMotion: Boolean(getSafeMatchMedia('(prefers-reduced-motion: reduce)')?.matches),
    moreContrast: Boolean(getSafeMatchMedia('(prefers-contrast: more)')?.matches),
  };
}

function readMergedA11yPreferences(): A11yPreferences {
  const fromMedia = readMatchMediaA11y();
  const fromGlobal = readGlobalPropsA11y();
  return {
    reduceTransparency: fromGlobal.reduceTransparency ?? fromMedia.reduceTransparency,
    reduceMotion: fromGlobal.reduceMotion ?? fromMedia.reduceMotion,
    moreContrast: fromGlobal.moreContrast ?? fromMedia.moreContrast,
  };
}

function getA11yEventEmitter(): GlobalEventEmitterLike | null {
  try {
    const lynxRuntime = getLynxRuntime();
    if (!lynxRuntime) return null;
    if (typeof lynxRuntime.getJSModule === 'function') {
      const emitter = lynxRuntime.getJSModule('GlobalEventEmitter') as
        | GlobalEventEmitterLike
        | undefined;
      if (emitter && typeof emitter.addListener === 'function') return emitter;
    }
    const directEmitter = lynxRuntime.GlobalEventEmitter as GlobalEventEmitterLike | undefined;
    if (directEmitter && typeof directEmitter.addListener === 'function') return directEmitter;
  } catch {
    // Ignore
  }
  return null;
}

function useAccessibilityPreferences(): A11yPreferences {
  const [prefs, setPrefs] = useState<A11yPreferences>(() => readMergedA11yPreferences());

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    const latest = readMergedA11yPreferences();
    setPrefs((prev) =>
      prev.reduceTransparency === latest.reduceTransparency &&
      prev.reduceMotion === latest.reduceMotion &&
      prev.moreContrast === latest.moreContrast
        ? prev
        : latest,
    );

    const emitter = getA11yEventEmitter();
    if (emitter && typeof emitter.addListener === 'function') {
      const handleA11yChanged = (...args: unknown[]) => {
        const patch = extractA11yPatch(args[0]);
        if (
          patch.reduceTransparency !== undefined ||
          patch.reduceMotion !== undefined ||
          patch.moreContrast !== undefined
        ) {
          setPrefs((prev) => ({ ...prev, ...patch }));
        }
      };
      try {
        emitter.addListener('a11yChanged', handleA11yChanged);
        cleanups.push(() => {
          try {
            emitter.removeListener?.('a11yChanged', handleA11yChanged);
          } catch {}
        });
      } catch {}
    }

    for (const { key, query } of A11Y_MEDIA_QUERIES) {
      const mql = getSafeMatchMedia(query);
      if (!mql) continue;
      const handleChange = (event: { matches: boolean }) => {
        const nextVal = Boolean(event?.matches ?? mql.matches);
        setPrefs((prev) => (prev[key] === nextVal ? prev : { ...prev, [key]: nextVal }));
      };
      try {
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', handleChange);
          cleanups.push(() => mql.removeEventListener?.('change', handleChange));
        } else if (typeof mql.addListener === 'function') {
          mql.addListener(handleChange);
          cleanups.push(() => mql.removeListener?.(handleChange));
        }
      } catch {}
    }

    return () => {
      for (const cleanup of cleanups) {
        try {
          cleanup();
        } catch {}
      }
    };
  }, []);

  return prefs;
}

function AppShell() {
  const { theme, themePreset } = useThemeLocale();
  const { route, safeAreaTop, safeAreaBottom } = useNavigation();
  const { reduceTransparency, reduceMotion, moreContrast } = useAccessibilityPreferences();

  useEffect(() => {
    try {
      const nm = getNativeModulesRuntime();
      nm?.bridge?.call?.(
        'app.ready',
        {
          route: route.name,
          theme,
          themePreset,
          safeAreaTop: Math.max(0, Number.isFinite(safeAreaTop) ? safeAreaTop : 0),
          safeAreaBottom: Math.max(0, Number.isFinite(safeAreaBottom) ? safeAreaBottom : 0),
        },
        () => {},
      );
    } catch {
      // Ignore when host bridge is absent
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderScreen = () => {
    switch (route.name) {
      case 'minigame':
        return <MiniGameScreen />;
      case 'leaderboard':
        return <ArcadeLeaderboardScreen />;
      case 'login':
        return <LoginScreen initialUsername={route.prefillUsername} />;
      case 'register':
        return <CreateAccountScreen />;
      case 'forgot-password':
        return <ForgotPasswordScreen />;
      case 'profile':
        return <ProfileScreen />;
    }
  };

  const hideBottomTabBar =
    route.name === 'login' || route.name === 'register' || route.name === 'forgot-password';
  const safeTopPx = Math.max(0, Number.isFinite(safeAreaTop) ? safeAreaTop : 0);
  const safeBottomPx = Math.max(0, Number.isFinite(safeAreaBottom) ? safeAreaBottom : 0);
  const chromeTopExpr = 'calc(64px + max(var(--safe-top, 0px), env(safe-area-inset-top, 0px)))';
  const chromeBottomExpr = hideBottomTabBar
    ? '0px'
    : 'calc(80px + max(var(--safe-bottom, 0px), env(safe-area-inset-bottom, 0px)))';
  const shellStyle = `--safe-top:${safeTopPx}px;--safe-bottom:${safeBottomPx}px;--chrome-top:${chromeTopExpr};--chrome-bottom:${chromeBottomExpr};`;

  const shellClassName = [
    'app-shell',
    theme === 'dark' ? 'theme-dark' : 'theme-light',
    `preset-${themePreset}`,
    reduceTransparency ? 'a11y-reduce-transparency' : '',
    reduceMotion ? 'a11y-reduce-motion' : '',
    moreContrast ? 'a11y-more-contrast' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <view className={shellClassName} style={shellStyle}>
      <HeaderBar />
      <view className="app-main">{renderScreen()}</view>
      {!hideBottomTabBar && <BottomTabBar />}
    </view>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
