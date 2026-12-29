export type LanguageCode = 'en' | 'vi' | 'ja';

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

export type TabKey = 'minigame' | 'leaderboard' | 'account';

export type AuthScreenName = 'login' | 'register' | 'forgot-password' | 'profile';

export type HostPlatform = 'android' | 'web-preview' | 'lynx';

export type PersistedStorageKey =
  | 'token'
  | 'userId'
  | 'theme'
  | 'themePreset'
  | 'locale'
  | 'snowfallEnabled';

export interface LynxGlobalProps {
  apiBaseUrl?: string;
  token?: string;
  userId?: string;
  theme?: ThemeMode;
  themePreference?: ThemePreference;
  themePreset?: ThemePresetId;
  systemTheme?: ThemeMode;
  locale?: LanguageCode;
  platform?: HostPlatform;
  ssoSupported?: boolean;
  safeAreaTop?: number;
  safeAreaBottom?: number;
  imeBottom?: number;
  imeVisible?: boolean;
  keyboardHeightDp?: number;
  keyboardVisible?: boolean;
  snowfallEnabled?: boolean;
  nativeSplash?: boolean;
}

export type InitialGlobalProps = LynxGlobalProps;

export interface SsoSessionEventPayload {
  token: string;
  userId: string;
}

export interface RauthySsoLaunchResult {
  launched: boolean;
  fallbackUrl?: string;
}

export interface ILoginPayload {
  username: string;
  password: string;
}

export interface ILoginResponse {
  token: string;
  userId: string;
  userRole?: string;
}

export interface ICreateAccountPayload {
  username: string;
  password: string;
  confirmPassword: string;
  fullName: string;
  email: string;
  dateOfBirth: string;
  avatarImageUrl: string;
  locale?: LanguageCode;
}

export interface IRegisterResponse {
  message: string;
  requiresVerification: boolean;
  email?: string;
  verificationSent?: boolean;
  expiresInHours?: number;
}

export interface IVerifyEmailResponse {
  message: string;
  verified: boolean;
  username?: string;
  email?: string;
}

export interface IResendVerificationPayload {
  email?: string;
  username?: string;
  identifier?: string;
  locale?: LanguageCode | string;
}

export interface IResendVerificationResponse {
  message: string;
  sent: boolean;
}

export interface ILogoutResponse {
  message: string;
}

export interface IUserProfile {
  id: string;
  username: string;
  email: string;
  fullName?: string;
  avatarImageUrl?: string;
  dateOfBirth?: string;
  userRole?: string;
}

export interface IHealthResponse {
  status: string;
  uptime: number;
}

export type ScreenRoute =
  | { name: 'minigame' }
  | { name: 'leaderboard' }
  | { name: 'login'; prefillUsername?: string }
  | { name: 'register' }
  | { name: 'forgot-password' }
  | { name: 'profile' };

export type ReplaceableRoute = ScreenRoute | ScreenRoute['name'];
