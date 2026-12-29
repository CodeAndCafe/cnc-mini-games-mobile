import type {
  ICreateAccountPayload,
  ILoginPayload,
  ILoginResponse,
  ILogoutResponse,
  IRegisterResponse,
  IResendVerificationPayload,
  IResendVerificationResponse,
  IUserProfile,
  IVerifyEmailResponse,
  LanguageCode,
} from '../types/models';
import {
  API_ENDPOINTS,
  DEFAULT_PRODUCTION_API_URL,
  apiRequest,
  getApiBaseUrl,
  resolveMediaUrl,
} from './runtime';

export function normalizeProfile(raw: Partial<IUserProfile> | null | undefined): IUserProfile {
  const id = typeof raw?.id === 'string' ? raw.id.trim() : '';
  const username = typeof raw?.username === 'string' ? raw.username.trim() : '';
  const email = typeof raw?.email === 'string' ? raw.email.trim() : '';
  const fullName = typeof raw?.fullName === 'string' ? raw.fullName.trim() : undefined;
  const avatarImageUrl = resolveMediaUrl(raw?.avatarImageUrl) || undefined;
  const dateOfBirth = typeof raw?.dateOfBirth === 'string' ? raw.dateOfBirth.trim() : undefined;
  const userRole = typeof raw?.userRole === 'string' ? raw.userRole.trim() : undefined;
  return {
    id,
    username,
    email,
    ...(fullName ? { fullName } : {}),
    ...(avatarImageUrl ? { avatarImageUrl } : {}),
    ...(dateOfBirth ? { dateOfBirth } : {}),
    ...(userRole ? { userRole } : {}),
  };
}

export async function registerUser(payload: ICreateAccountPayload): Promise<IRegisterResponse> {
  'background only';
  const raw = await apiRequest<Partial<IRegisterResponse>>(API_ENDPOINTS.CREATE_USER, {
    method: 'POST',
    body: payload,
  });
  return {
    message: typeof raw?.message === 'string' ? raw.message : '',
    requiresVerification: Boolean(raw?.requiresVerification),
    ...(typeof raw?.email === 'string' && raw.email.trim().length > 0
      ? { email: raw.email.trim() }
      : {}),
    ...(typeof raw?.verificationSent === 'boolean'
      ? { verificationSent: raw.verificationSent }
      : {}),
    ...(typeof raw?.expiresInHours === 'number' && Number.isFinite(raw.expiresInHours)
      ? { expiresInHours: raw.expiresInHours }
      : {}),
  };
}

export async function verifyEmailToken(
  token: string,
  locale?: LanguageCode | string,
): Promise<IVerifyEmailResponse> {
  'background only';
  const normalizedLocale =
    typeof locale === 'string' && locale.trim().length > 0 ? locale.trim() : 'vi';
  return apiRequest<IVerifyEmailResponse>(API_ENDPOINTS.VERIFY_EMAIL, {
    method: 'POST',
    body: {
      token: token.trim(),
      locale: normalizedLocale,
    },
    token: null,
  });
}

export async function resendVerificationEmail(
  payload: IResendVerificationPayload,
): Promise<IResendVerificationResponse> {
  'background only';
  const body: Record<string, string> = {
    locale:
      typeof payload.locale === 'string' && payload.locale.trim().length > 0
        ? payload.locale.trim()
        : 'vi',
  };
  if (typeof payload.email === 'string' && payload.email.trim().length > 0) {
    body.email = payload.email.trim();
  }
  if (typeof payload.username === 'string' && payload.username.trim().length > 0) {
    body.username = payload.username.trim();
  }
  if (typeof payload.identifier === 'string' && payload.identifier.trim().length > 0) {
    body.identifier = payload.identifier.trim();
  }
  return apiRequest<IResendVerificationResponse>(API_ENDPOINTS.RESEND_VERIFICATION, {
    method: 'POST',
    body,
    token: null,
  });
}

export async function loginUser(payload: ILoginPayload): Promise<ILoginResponse> {
  'background only';
  return apiRequest<ILoginResponse>(API_ENDPOINTS.LOGIN, {
    method: 'POST',
    body: payload,
  });
}

export async function requestPasswordReset(
  email: string,
  locale?: LanguageCode,
): Promise<{ message: string; sent: boolean }> {
  'background only';
  return apiRequest<{ message: string; sent: boolean }>(API_ENDPOINTS.FORGOT_PASSWORD, {
    method: 'POST',
    body: {
      email: email.trim(),
      locale: locale || 'vi',
    },
  });
}

export async function getProfile(token?: string): Promise<IUserProfile> {
  'background only';
  const raw = await apiRequest<Partial<IUserProfile>>(API_ENDPOINTS.PROFILE, {
    method: 'GET',
    token,
  });
  return normalizeProfile(raw);
}

export async function logoutAuth(): Promise<ILogoutResponse> {
  'background only';
  return apiRequest<ILogoutResponse>(API_ENDPOINTS.AUTH_LOGOUT, {
    method: 'GET',
  });
}

export function getRauthySsoUrl(): string {
  const base = getApiBaseUrl() || DEFAULT_PRODUCTION_API_URL;
  return `${base}${API_ENDPOINTS.AUTH_RAUTHY}`;
}
