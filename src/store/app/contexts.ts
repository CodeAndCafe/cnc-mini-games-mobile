import { createContext, useContext, type Context } from '@lynx-js/react';

import type {
  AppContextValue,
  AuthState,
  NavigationContextValue,
  ThemeLocaleContextValue,
} from './types';

export const AppContext = createContext<AppContextValue | null>(null);
export const ThemeLocaleContext = createContext<ThemeLocaleContextValue | null>(null);
export const AuthContext = createContext<AuthState | null>(null);
export const NavigationContext = createContext<NavigationContextValue | null>(null);

function requireCtx<T>(ctx: Context<T | null>, hookName: string): T {
  const val = useContext(ctx);
  if (!val) {
    throw new Error(`${hookName} must be used within an AppProvider`);
  }
  return val;
}

export const useOptionalApp = (): AppContextValue | null => useContext(AppContext);
export const useApp = (): AppContextValue => requireCtx(AppContext, 'useApp');

export const useOptionalThemeLocale = (): ThemeLocaleContextValue | null =>
  useContext(ThemeLocaleContext);
export const useThemeLocale = (): ThemeLocaleContextValue =>
  requireCtx(ThemeLocaleContext, 'useThemeLocale');

export const useOptionalAuth = (): AuthState | null => useContext(AuthContext);
export const useAuth = (): AuthState => requireCtx(AuthContext, 'useAuth');

export const useOptionalNavigation = (): NavigationContextValue | null =>
  useContext(NavigationContext);
export const useNavigation = (): NavigationContextValue =>
  requireCtx(NavigationContext, 'useNavigation');
