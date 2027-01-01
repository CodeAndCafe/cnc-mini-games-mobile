import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import {
  ARCADE_GAME_KEYS,
  claimGuestSessionToAccount,
  computeArcadePower,
  computeRankTier,
  createFallbackGuestProfile,
  ensureGuestSession,
  formatWinRate,
  getArcadeProfileRanks,
  hydrateStoredGuestSession,
  logoutAuth,
  readLocalBauCuaStats,
  readLocalBoardStats,
  readLocalBomberStats,
  readLocalGunnyStats,
  readLocalKittensStats,
  readLocalLudoStats,
  readLocalMonopolyStats,
  readLocalSkygardenStats,
  readLocalUnoStats,
  readStoredGuestProfile,
  readStoredGuestToken,
  resolveMediaUrl,
  updateGuestNickname,
  type ArcadeProfileRanksResponse,
  type MiniGameGuestProfile,
  type MinigameKind,
} from '../../api/client';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import { checkAppUpdate } from '../../lib/appUpdate';
import { APP_DISPLAY_NAME, APP_VERSION_LABEL } from '../../lib/appVersion';
import { RANK_TIER_VISUALS } from '../../lib/rankTier';
import { useApp } from '../../store/AppContext';
import { isAuthRequiredHubGame } from '../minigame/ArcadeGameCatalog';
import { RankTierBadge } from '../minigame/LeaderboardPrimitives';
import '../minigame/ArcadeLeaderboard.scss';
import {
  AccountDivider,
  AccountGroupCard,
  AccountListRow,
  AccountRowIcon,
  AccountScrollFrame,
  AccountSection,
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
  const [serverRanks, setServerRanks] = useState<ArcadeProfileRanksResponse | null>(null);
  const [ranksOfflineFallback, setRanksOfflineFallback] = useState(false);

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

  const effectiveGuestToken = auth.isLoggedIn
    ? null
    : guestProfile?.guestToken || readStoredGuestToken();

  const fetchServerRanks = useCallback(async () => {
    'background only';
    try {
      const data = await getArcadeProfileRanks({
        authToken: auth.token,
        guestToken: effectiveGuestToken,
      });
      if (isMountedRef.current) {
        setServerRanks(data);
        setRanksOfflineFallback(false);
      }
    } catch {
      if (isMountedRef.current) {
        setRanksOfflineFallback(true);
      }
    }
  }, [auth.token, effectiveGuestToken]);

  useEffect(() => {
    void fetchServerRanks();
  }, [fetchServerRanks]);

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
        void fetchServerRanks();
      }
    } catch {
      if (isMountedRef.current) {
        setClaimBanner({ text: t('minigame.roomErrorGeneric'), isError: true });
      }
    } finally {
      if (isMountedRef.current) setClaimingGuest(false);
    }
  }, [claimingGuest, auth.token, t, fetchServerRanks]);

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
  const baucuaLocal = readLocalBauCuaStats();
  const skygardenLocal = readLocalSkygardenStats();
  const chessLocal = readLocalBoardStats('chess');
  const xiangqiLocal = readLocalBoardStats('xiangqi');
  const dominoLocal = readLocalBoardStats('domino');
  const goLocal = readLocalBoardStats('go');
  const localGameSummary: Record<MinigameKind, { elo: number; matches: number; wins: number }> = {
    monopoly: { elo: monopolyLocal.elo, matches: monopolyLocal.gamesPlayed, wins: monopolyLocal.wins },
    gunny: { elo: gunnyLocal.elo, matches: gunnyLocal.gamesPlayed, wins: gunnyLocal.wins },
    uno: { elo: unoLocal.eloRating, matches: unoLocal.matchesPlayed, wins: unoLocal.wins },
    kittens: { elo: kittensLocal.eloRating, matches: kittensLocal.matchesPlayed, wins: kittensLocal.wins },
    bomber: { elo: bomberLocal.eloRating, matches: bomberLocal.matchesPlayed, wins: bomberLocal.wins },
    ludo: { elo: ludoLocal.eloRating, matches: ludoLocal.matchesPlayed, wins: ludoLocal.wins },
    baucua: { elo: baucuaLocal.eloRating, matches: baucuaLocal.matchesPlayed, wins: baucuaLocal.wins },
    skygarden: {
      elo: skygardenLocal.eloRating,
      matches: skygardenLocal.matchesPlayed,
      wins: skygardenLocal.wins,
    },
    chess: { elo: chessLocal.eloRating, matches: chessLocal.matchesPlayed, wins: chessLocal.wins },
    xiangqi: { elo: xiangqiLocal.eloRating, matches: xiangqiLocal.matchesPlayed, wins: xiangqiLocal.wins },
    domino: { elo: dominoLocal.eloRating, matches: dominoLocal.matchesPlayed, wins: dominoLocal.wins },
    go: { elo: goLocal.eloRating, matches: goLocal.matchesPlayed, wins: goLocal.wins },
  };
  const visibleGameKeys = ARCADE_GAME_KEYS.filter(
    (k) => auth.isLoggedIn || !isAuthRequiredHubGame(k),
  );
  const totalLocalMatches = visibleGameKeys.reduce(
    (acc, k) => acc + localGameSummary[k].matches,
    0,
  );
  const totalLocalWins = visibleGameKeys.reduce(
    (acc, k) => acc + localGameSummary[k].wins,
    0,
  );
  const localPlayedElos = visibleGameKeys
    .filter((k) => localGameSummary[k].matches > 0)
    .map((k) => localGameSummary[k].elo);
  const localPower = computeArcadePower(localPlayedElos, totalLocalWins).arcadePower;
  const overallServer = serverRanks?.overall ?? null;
  const displayPower = overallServer?.arcadePower ?? localPower;
  const displayTier = overallServer?.rankTier ?? computeRankTier(displayPower);
  const displayRank = overallServer?.rank ?? 0;
  const displayMatches = overallServer?.totalMatches ?? totalLocalMatches;
  const displayWins = overallServer?.totalWins ?? totalLocalWins;
  const displayWinRate = formatWinRate(displayWins, displayMatches, overallServer?.winRate);
  const tierVisual = RANK_TIER_VISUALS[displayTier.id];

  const GAME_NAME_KEY: Record<MinigameKind, string> = {
    monopoly: 'minigame.switchMonopoly',
    gunny: 'minigame.switchGunny',
    uno: 'minigame.switchUno',
    kittens: 'minigame.switchKittens',
    bomber: 'minigame.switchBomber',
    ludo: 'minigame.switchLudo',
    baucua: 'minigame.switchBaucua',
    skygarden: 'minigame.switchSkygarden',
    chess: 'minigame.switchChess',
    xiangqi: 'minigame.switchXiangqi',
    domino: 'minigame.switchDomino',
    go: 'minigame.switchGo',
  };

  const renderArcadeRankCard = () => (
    <view className="card-surface profile-rank-card">
      <view className="profile-rank-head">
        <view className="profile-rank-title-row">
          <NavIcon name="crown" size={16} color="#ca8a04" filled={true} />
          <text className="profile-rank-title">{t('minigame.lb.profileRankTitle')}</text>
        </view>
        <RankTierBadge tier={displayTier} size="sm" />
      </view>

      <view className="profile-rank-summary-row">
        <view className="minigame-self-rank-left">
          <text className="profile-rank-big">
            {displayRank > 0
              ? t('minigame.rankHash', { rank: displayRank })
              : t('minigame.unranked')}
          </text>
          <text className="profile-rank-sub">
            {`${t('minigame.lb.powerVal', { power: displayPower })} | ${t('minigame.winsGames', {
              wins: displayWins,
              games: displayMatches,
            })} (${displayWinRate})`}
          </text>
        </view>
        {serverRanks && serverRanks.totalArcadePlayers > 0 && (
          <view className="lb-total-pill">
            <text className="lb-total-pill-text">
              {t('minigame.lb.totalPlayers', { count: serverRanks.totalArcadePlayers })}
            </text>
          </view>
        )}
      </view>

      <view className="lb-tier-progress-wrap">
        <view className="lb-tier-progress-track">
          <view
            className="lb-tier-progress-fill"
            style={{
              width: `${Math.max(4, Math.min(100, displayTier.progressPct))}%`,
              backgroundColor: tierVisual.accentHex,
            }}
          />
        </view>
      </view>

      <view className="lb-six-game-grid">
        {visibleGameKeys.map((gameKey) => {
          const srv = serverRanks?.games[gameKey];
          const loc = localGameSummary[gameKey];
          const gElo = srv ? srv.elo : loc.elo;
          const gRank = srv && srv.ranked && srv.rank > 0 ? srv.rank : 0;
          const gTier = srv ? srv.rankTier : computeRankTier(gElo);
          return (
            <view key={`pr-${gameKey}`} className="lb-six-game-tile">
              <view className="lb-six-game-tile-head">
                <text className="lb-six-game-name" text-maxline="1">
                  {t(GAME_NAME_KEY[gameKey])}
                </text>
                <text className="lb-six-game-rank">
                  {gRank > 0 ? t('minigame.rankHash', { rank: gRank }) : '--'}
                </text>
              </view>
              <view className="lb-six-game-tile-head">
                <RankTierBadge tier={gTier} size="sm" />
                <text className="lb-six-game-meta">
                  {t('minigame.eloLabel', { elo: gElo })}
                </text>
              </view>
            </view>
          );
        })}
      </view>

      {ranksOfflineFallback && !serverRanks && (
        <text className="profile-rank-offline-note">{t('minigame.lb.profileOfflineNote')}</text>
      )}
    </view>
  );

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

              {renderArcadeRankCard()}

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
                  trailing={
                    <text className="account-row-action-text">{t('pages.profile.checkUpdate')}</text>
                  }
                  onTap={() => {
                    'background only';
                    checkAppUpdate();
                  }}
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

              {renderArcadeRankCard()}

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
                    trailing={
                      <text className="account-row-action-text">{t('pages.profile.checkUpdate')}</text>
                    }
                    onTap={() => {
                      'background only';
                      checkAppUpdate();
                    }}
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
