import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import {
  claimGuestSessionToAccount,
  createFallbackGuestProfile,
  ensureGuestSession,
  hydrateStoredGuestSession,
  logoutAuth,
  readLocalBomberStats,
  readLocalGunnyStats,
  readLocalKittensStats,
  readLocalLudoStats,
  readLocalMonopolyStats,
  readLocalUnoStats,
  readStoredGuestProfile,
  readStoredGuestToken,
  resolveMediaUrl,
  updateGuestNickname,
  type MiniGameGuestProfile,
} from '../../api/client';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import { APP_DISPLAY_NAME, APP_VERSION_LABEL } from '../../lib/appVersion';
import { useApp } from '../../store/AppContext';
import {
  AccountDivider,
  AccountGroupCard,
  AccountListRow,
  AccountRowIcon,
  AccountScrollFrame,
  AccountSection,
  useSuppressSnowfallOnSurface,
} from './AccountPrimitives';
import {
  AccountPaletteSwatch,
  AppearanceLanguageSheet,
  useAppearanceSummary,
} from './AppearanceLanguageSheet';
import {
  RAUTHY_ACCOUNT_PORTAL_URL,
  USER_ID_COPIED_DURATION_MS,
  getInitials,
  localizeAuthError,
} from './authValidation';

export function ProfileScreen() {
  if (__MAIN_THREAD__) return null;
  useSuppressSnowfallOnSurface('account');

  const { t, auth, navigateAuth, openExternalUrl, copyTextToClipboard } = useApp();
  const appearanceSummary = useAppearanceSummary();

  const [guestProfile, setGuestProfile] = useState<MiniGameGuestProfile | null>(() =>
    auth.isLoggedIn ? null : readStoredGuestProfile() ?? createFallbackGuestProfile(),
  );
  const [editingGuestName, setEditingGuestName] = useState(false);
  const [guestNameDraft, setGuestNameDraft] = useState('');
  const [savingGuestName, setSavingGuestName] = useState(false);

  const [hasClaimableGuest, setHasClaimableGuest] = useState<boolean>(() =>
    Boolean(auth.isLoggedIn && readStoredGuestToken()),
  );
  const [claimingGuest, setClaimingGuest] = useState(false);
  const [claimBanner, setClaimBanner] = useState<{ text: string; isError?: boolean } | null>(null);

  const [loggingOut, setLoggingOut] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [ssoBanner, setSsoBanner] = useState<{ text: string; isError?: boolean } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [appearanceSheetOpen, setAppearanceSheetOpen] = useState(false);
  const [userIdCopied, setUserIdCopied] = useState(false);

  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const autoFetchedTokenRef = useRef<string | null>(null);

  const rawAvatarUrl = auth.user?.avatarImageUrl?.trim() || '';
  const profileAvatarUrl = resolveMediaUrl(rawAvatarUrl);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [profileAvatarUrl]);

  useEffect(() => {
    'background only';
    let cancelled = false;
    void (async () => {
      const stored = await hydrateStoredGuestSession();
      if (cancelled) return;
      if (auth.isLoggedIn) {
        setHasClaimableGuest(Boolean(stored.token));
        return;
      }
      setHasClaimableGuest(false);
      if (stored.profile) setGuestProfile(stored.profile);
      const ensured = await ensureGuestSession(stored.profile?.displayName, stored.token);
      if (!cancelled && isMountedRef.current) setGuestProfile(ensured);
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.isLoggedIn]);

  const { refreshProfile } = auth;
  useEffect(() => {
    if (!auth.isLoggedIn || !auth.token) {
      autoFetchedTokenRef.current = null;
      return;
    }
    if (auth.user || autoFetchedTokenRef.current === auth.token) {
      return;
    }
    autoFetchedTokenRef.current = auth.token;
    setLoadError('');
    refreshProfile().catch(() => {
      if (isMountedRef.current) setLoadError(t('pages.profile.loadError'));
    });
  }, [auth.isLoggedIn, auth.token, auth.user, refreshProfile, t]);

  const userIdValue = auth.user?.id || auth.userId || '-';

  const handleCopyUserId = useCallback(async () => {
    'background only';
    const rawId = String(userIdValue ?? '').trim();
    if (!rawId || rawId === '-') return;
    try {
      await copyTextToClipboard(rawId);
    } catch {
      // Non-fatal
    }
    if (!isMountedRef.current) return;
    setUserIdCopied(true);
    if (copyResetTimerRef.current !== null) clearTimeout(copyResetTimerRef.current);
    copyResetTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setUserIdCopied(false);
      copyResetTimerRef.current = null;
    }, USER_ID_COPIED_DURATION_MS);
  }, [copyTextToClipboard, userIdValue]);

  const handleSaveGuestName = useCallback(async () => {
    'background only';
    if (savingGuestName) return;
    const trimmed = guestNameDraft.trim();
    if (!trimmed) {
      setEditingGuestName(false);
      return;
    }
    setSavingGuestName(true);
    try {
      const token = guestProfile?.guestToken || readStoredGuestToken();
      const updated = await updateGuestNickname(trimmed, token);
      if (isMountedRef.current) {
        setGuestProfile(updated);
        setEditingGuestName(false);
      }
    } finally {
      if (isMountedRef.current) setSavingGuestName(false);
    }
  }, [savingGuestName, guestNameDraft, guestProfile?.guestToken]);

  const handleClaimGuestStats = useCallback(async () => {
    'background only';
    if (claimingGuest || !auth.token) return;
    setClaimingGuest(true);
    setClaimBanner(null);
    try {
      const res = await claimGuestSessionToAccount(auth.token, readStoredGuestToken());
      if (isMountedRef.current && res.claimed) {
        setHasClaimableGuest(false);
        setClaimBanner({ text: t('minigame.claimedSuccess') });
      }
    } catch {
      if (isMountedRef.current) {
        setClaimBanner({ text: t('minigame.roomErrorGeneric'), isError: true });
      }
    } finally {
      if (isMountedRef.current) setClaimingGuest(false);
    }
  }, [claimingGuest, auth.token, t]);

  const handleRauthySso = useCallback(async () => {
    'background only';
    if (ssoLoading) return;
    setSsoLoading(true);
    setSsoBanner(null);
    try {
      const result = await auth.openRauthySso();
      if (!result.launched) {
        const suffix = result.fallbackUrl ? `: ${result.fallbackUrl}` : '';
        setSsoBanner({ text: `${t('pages.login.sso_unavailable')}${suffix}` });
      }
    } catch (err) {
      setSsoBanner({
        text: localizeAuthError(err, t, 'pages.login.sso_error', 'login'),
        isError: true,
      });
    } finally {
      if (isMountedRef.current) setSsoLoading(false);
    }
  }, [ssoLoading, auth, t]);

  const handleLogout = useCallback(async () => {
    'background only';
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutAuth().catch(() => {});
    } finally {
      auth.clearSession();
      if (isMountedRef.current) setLoggingOut(false);
    }
  }, [loggingOut, auth]);

  const monopolyLocal = readLocalMonopolyStats();
  const gunnyLocal = readLocalGunnyStats();
  const unoLocal = readLocalUnoStats();
  const kittensLocal = readLocalKittensStats();
  const bomberLocal = readLocalBomberStats();
  const ludoLocal = readLocalLudoStats();
  const totalLocalMatches =
    monopolyLocal.gamesPlayed +
    gunnyLocal.gamesPlayed +
    unoLocal.matchesPlayed +
    kittensLocal.matchesPlayed +
    bomberLocal.matchesPlayed +
    ludoLocal.matchesPlayed;
  const totalLocalWins =
    monopolyLocal.wins +
    gunnyLocal.wins +
    unoLocal.wins +
    kittensLocal.wins +
    bomberLocal.wins +
    ludoLocal.wins;

  const cleanUsername = auth.user?.username?.trim() || '';
  const displayName = auth.isLoggedIn
    ? auth.user?.fullName?.trim() ||
      cleanUsername ||
      (auth.userId !== null ? auth.userId : t('common.anonymous'))
    : guestProfile?.displayName || t('minigame.guestBadge');
  const usernameHandle = cleanUsername ? `@${cleanUsername}` : '';
  const emailValue = auth.user?.email?.trim() || '-';
  const formattedUserId = String(userIdValue);
  const mutedIconColor = 'var(--ink-muted)';

  return (
    <>
      <AccountScrollFrame scrollId="profile-screen-scroll">
        <view className="screen-container auth-screen auth-screen--centered account-screen account-hub profile-screen">
          {!auth.isLoggedIn ? (
            <>
              <view className="card-surface account-hero-card">
                <view className="profile-hero">
                  <view className="auth-avatar-preview-ring account-hero-avatar">
                    <view className="auth-avatar-fallback account-hero-avatar-fallback">
                      <text className="auth-avatar-fallback-text account-hero-avatar-fallback-text">
                        {getInitials(displayName)}
                      </text>
                    </view>
                  </view>

                  <view className="profile-hero-info">
                    <view className="profile-name-row">
                      <text className="profile-name" text-maxline="1">
                        {displayName}
                      </text>
                    </view>
                    <text className="profile-handle" text-maxline="1">
                      {t('minigame.guestBadge')}
                    </text>
                    <text className="profile-email" text-maxline="1">
                      {`${totalLocalMatches} · ${totalLocalWins} W`}
                    </text>
                  </view>
                </view>

                {editingGuestName ? (
                  <view className="auth-action-stack">
                    <LynxInput
                      placeholder={t('minigame.guestNamePlaceholder')}
                      value={guestNameDraft}
                      onChange={setGuestNameDraft}
                      confirmType="done"
                      onConfirm={() => {
                        void handleSaveGuestName();
                      }}
                    />
                    <view className="auth-action-stack">
                      <view
                        className={
                          savingGuestName ? 'btn-primary btn-primary--disabled' : 'btn-primary'
                        }
                        bindtap={() => {
                          void handleSaveGuestName();
                        }}
                      >
                        <text className="btn-primary-text">{t('minigame.saveName')}</text>
                      </view>
                      <view
                        className="btn-outline"
                        bindtap={() => setEditingGuestName(false)}
                      >
                        <text className="btn-outline-text">{t('common.cancel')}</text>
                      </view>
                    </view>
                  </view>
                ) : (
                  <view className="auth-action-stack">
                    <view
                      className="btn-outline"
                      bindtap={() => {
                        setGuestNameDraft(guestProfile?.displayName || '');
                        setEditingGuestName(true);
                      }}
                    >
                      <text className="btn-outline-text">{t('minigame.editName')}</text>
                    </view>
                  </view>
                )}
              </view>

              <view className="card-surface auth-card">
                <view className="auth-brand-header">
                  <text className="auth-card-title">{t('pages.profile.notSignedIn')}</text>
                  <text className="auth-card-subtitle">{t('pages.profile.signInPrompt')}</text>
                </view>

                {ssoBanner && (
                  <view
                    className={
                      ssoBanner.isError
                        ? 'status-banner status-banner--error'
                        : 'status-banner auth-info-banner'
                    }
                  >
                    <text
                      className={
                        ssoBanner.isError
                          ? 'status-banner-text status-banner-text--error'
                          : 'status-banner-text auth-info-banner-text'
                      }
                    >
                      {ssoBanner.text}
                    </text>
                  </view>
                )}

                <view className="auth-action-stack">
                  <view
                    className="btn-primary"
                    accessibility-element={true}
                    accessibility-label={t('common.signIn')}
                    accessibility-traits="button"
                    bindtap={() => {
                      'background only';
                      navigateAuth('login');
                    }}
                  >
                    <text className="btn-primary-text">{t('common.signIn')}</text>
                  </view>
                  <view
                    className={
                      ssoLoading
                        ? 'btn-outline auth-sso-btn btn-primary--disabled'
                        : 'btn-outline auth-sso-btn'
                    }
                    accessibility-element={true}
                    accessibility-label={t('pages.login.sso_login')}
                    accessibility-traits="button"
                    bindtap={() => {
                      'background only';
                      void handleRauthySso();
                    }}
                  >
                    <view className="auth-sso-badge">
                      <text className="auth-sso-badge-text">ID</text>
                    </view>
                    <text className="btn-outline-text">
                      {ssoLoading ? t('pages.login.ssoRedirecting') : t('pages.login.sso_login')}
                    </text>
                  </view>
                  <view className="auth-portal-row">
                    <view
                      className="auth-text-link-hit auth-portal-link"
                      bindtap={() => {
                        'background only';
                        openExternalUrl(RAUTHY_ACCOUNT_PORTAL_URL);
                      }}
                    >
                      <text className="auth-portal-link-text">{t('pages.login.accountPortal')}</text>
                      <NavIcon name="external-link" size={14} color={mutedIconColor} />
                    </view>
                  </view>
                </view>
              </view>

              <AccountGroupCard className="auth-guest-utility-card">
                <AccountListRow
                  className="account-palette-row"
                  leading={<AccountPaletteSwatch />}
                  title={t('pages.profile.sectionPreferences')}
                  subtitle={appearanceSummary.summaryText}
                  trailing={<NavIcon name="chevron-right" size={16} color={mutedIconColor} />}
                  onTap={() => {
                    'background only';
                    setAppearanceSheetOpen(true);
                  }}
                />
                <AccountDivider />
                <AccountListRow
                  leading={<AccountRowIcon name="info" />}
                  title={t('pages.profile.appVersion')}
                  subtitle={`${APP_DISPLAY_NAME} ${APP_VERSION_LABEL}`}
                  staticRow
                />
              </AccountGroupCard>
            </>
          ) : (
            <>
              <view className="card-surface account-hero-card">
                <view className="profile-hero">
                  <view className="auth-avatar-preview-ring account-hero-avatar">
                    {profileAvatarUrl && !avatarLoadError ? (
                      <image
                        className="auth-avatar-preview-img account-hero-avatar-img"
                        src={profileAvatarUrl}
                        mode="aspectFill"
                        binderror={() => {
                          'background only';
                          setAvatarLoadError(true);
                        }}
                      />
                    ) : (
                      <view className="auth-avatar-fallback account-hero-avatar-fallback">
                        <text className="auth-avatar-fallback-text account-hero-avatar-fallback-text">
                          {getInitials(displayName)}
                        </text>
                      </view>
                    )}
                  </view>

                  <view className="profile-hero-info">
                    <view className="profile-name-row">
                      <text className="profile-name" text-maxline="1">
                        {displayName}
                      </text>
                      <view
                        className="profile-session-dot"
                        accessibility-element={true}
                        accessibility-label={t('pages.profile.sessionActiveShort')}
                      />
                    </view>
                    {!!usernameHandle && (
                      <text className="profile-handle" text-maxline="1">
                        {usernameHandle}
                      </text>
                    )}
                    <text className="profile-email" text-maxline="1">
                      {emailValue}
                    </text>
                  </view>
                </view>

                {!!loadError && (
                  <view className="status-banner status-banner--error">
                    <text className="status-banner-text status-banner-text--error">
                      {loadError}
                    </text>
                  </view>
                )}

                {claimBanner && (
                  <view
                    className={
                      claimBanner.isError
                        ? 'status-banner status-banner--error'
                        : 'status-banner status-banner--success'
                    }
                  >
                    <text
                      className={
                        claimBanner.isError
                          ? 'status-banner-text status-banner-text--error'
                          : 'status-banner-text status-banner-text--success'
                      }
                    >
                      {claimBanner.text}
                    </text>
                  </view>
                )}

                {hasClaimableGuest && (
                  <view className="auth-action-stack">
                    <view
                      className={
                        claimingGuest ? 'btn-primary btn-primary--disabled' : 'btn-primary'
                      }
                      bindtap={() => {
                        void handleClaimGuestStats();
                      }}
                    >
                      <text className="btn-primary-text">
                        {claimingGuest ? t('minigame.claimingStats') : t('minigame.claimGuestStats')}
                      </text>
                    </view>
                  </view>
                )}
              </view>

              <AccountSection label={t('pages.profile.sectionSystem')}>
                <AccountGroupCard>
                  <AccountListRow
                    className="account-palette-row"
                    leading={<AccountPaletteSwatch />}
                    title={t('pages.profile.sectionPreferences')}
                    subtitle={appearanceSummary.summaryText}
                    trailing={<NavIcon name="chevron-right" size={16} color={mutedIconColor} />}
                    accessibilityLabel={`${t('pages.profile.sectionPreferences')}: ${appearanceSummary.summaryText}`}
                    onTap={() => {
                      'background only';
                      setAppearanceSheetOpen(true);
                    }}
                  />

                  <AccountDivider />
                  <AccountListRow
                    leading={<AccountRowIcon name="external-link" />}
                    title={t('pages.login.accountPortal')}
                    trailing={<NavIcon name="chevron-right" size={16} color={mutedIconColor} />}
                    accessibilityLabel={t('pages.login.accountPortal')}
                    onTap={() => {
                      'background only';
                      openExternalUrl(RAUTHY_ACCOUNT_PORTAL_URL);
                    }}
                  />

                  <AccountDivider />
                  <AccountListRow
                    className="account-userid-row"
                    leading={<AccountRowIcon hashGlyph />}
                    title={t('pages.profile.userId')}
                    subtitleNode={
                      <text
                        className={
                          userIdCopied
                            ? 'account-userid-value account-userid-value--copied'
                            : 'account-userid-value'
                        }
                        text-maxline="1"
                      >
                        {userIdCopied ? t('pages.profile.userIdCopied') : formattedUserId}
                      </text>
                    }
                    trailing={
                      <NavIcon
                        name={userIdCopied ? 'check' : 'copy'}
                        size={15}
                        color={userIdCopied ? 'var(--success-ink)' : mutedIconColor}
                      />
                    }
                    accessibilityLabel={`${t('pages.profile.userId')}: ${formattedUserId}`}
                    onTap={() => {
                      'background only';
                      void handleCopyUserId();
                    }}
                  />

                  <AccountDivider />
                  <AccountListRow
                    leading={<AccountRowIcon name="info" />}
                    title={t('pages.profile.appVersion')}
                    subtitle={`${APP_DISPLAY_NAME} ${APP_VERSION_LABEL}`}
                    staticRow
                  />
                </AccountGroupCard>
              </AccountSection>

              <view
                className={
                  loggingOut
                    ? 'card-surface account-logout-card account-logout-card--disabled'
                    : 'card-surface account-logout-card'
                }
                accessibility-element={true}
                accessibility-label={
                  loggingOut ? t('pages.profile.loggingOut') : t('pages.profile.logout')
                }
                accessibility-traits="button"
                bindtap={() => {
                  'background only';
                  void handleLogout();
                }}
              >
                <text className="account-logout-text" text-maxline="1">
                  {loggingOut ? t('pages.profile.loggingOut') : t('pages.profile.logout')}
                </text>
              </view>
            </>
          )}
        </view>
      </AccountScrollFrame>

      <AppearanceLanguageSheet
        open={appearanceSheetOpen}
        onClose={() => setAppearanceSheetOpen(false)}
      />
    </>
  );
}
