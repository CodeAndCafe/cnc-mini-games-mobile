import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import {
  getArcadeLeaderboard,
  getArcadeProfileRanks,
  type ArcadeLeaderboardEntry,
  type ArcadeLeaderboardFilter,
  type ArcadeLeaderboardGameFilter,
  type ArcadeLeaderboardSort,
  type ArcadeProfileRanksResponse,
} from '../api/arcadeLeaderboard';
import {
  createFallbackGuestProfile,
  ensureGuestSession,
  hydrateStoredGuestSession,
  readStoredGuestProfile,
  readStoredGuestToken,
  subscribeMinigameHostEvents,
  type MiniGameGuestProfile,
  type MinigameKind,
} from '../api/minigames';
import { NavIcon } from '../components/NavIcons';
import { useAuth, useThemeLocale } from '../store/AppContext';
import { isAuthRequiredHubGame } from './minigame/ArcadeGameCatalog';
import { BaucuaLeaderboardSection } from './minigame/BaucuaLeaderboardSection';
import { BoardGameLeaderboardSection } from './minigame/BoardGameLeaderboardSection';
import { BomberLeaderboardSection } from './minigame/BomberLeaderboardSection';
import { GlobalLeaderboardSection } from './minigame/GlobalLeaderboardSection';
import { GunnyLeaderboardSection } from './minigame/GunnyLeaderboardSection';
import { KittensLeaderboardSection } from './minigame/KittensLeaderboardSection';
import { LeaderboardSection } from './minigame/LeaderboardSection';
import { LudoLeaderboardSection } from './minigame/LudoLeaderboardSection';
import { SkygardenLeaderboardSection } from './minigame/SkygardenLeaderboardSection';
import { UnoLeaderboardSection } from './minigame/UnoLeaderboardSection';
import { useBaucuaHubState } from './minigame/useBaucuaHubState';
import { useBoardHubState } from './minigame/useBoardHubState';
import { useBomberHubState } from './minigame/useBomberHubState';
import { useGunnyHubState } from './minigame/useGunnyHubState';
import { useKittensHubState } from './minigame/useKittensHubState';
import { useLudoHubState } from './minigame/useLudoHubState';
import { useMonopolyHubState } from './minigame/useMonopolyHubState';
import { useSkygardenHubState } from './minigame/useSkygardenHubState';
import { useUnoHubState } from './minigame/useUnoHubState';
import './minigame/MiniGameScreen.scss';
import './minigame/GunnyHub.scss';
import './minigame/UnoHub.scss';
import './minigame/KittensHub.scss';
import './minigame/BomberHub.scss';
import './minigame/LudoHub.scss';
import './minigame/BaucuaHub.scss';
import './minigame/SkygardenHub.scss';
import './minigame/BoardHub.scss';
import './minigame/ArcadeLeaderboard.scss';

type LeaderboardTabId = 'overall' | MinigameKind;

const GAME_LEADERBOARD_TABS = [
  {
    id: 'monopoly' as const,
    labelKey: 'minigame.switchMonopoly',
    icon: 'dice' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--active',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--active',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'gunny' as const,
    labelKey: 'minigame.switchGunny',
    icon: 'star' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--gunny',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--gunny',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'uno' as const,
    labelKey: 'minigame.switchUno',
    icon: 'crown' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--uno',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--uno',
    activeIconColor: '#fde047',
    filled: true,
  },
  {
    id: 'kittens' as const,
    labelKey: 'minigame.switchKittens',
    icon: 'alert-circle' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--kittens',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--kittens',
    activeIconColor: '#fef08a',
    filled: false,
  },
  {
    id: 'bomber' as const,
    labelKey: 'minigame.switchBomber',
    icon: 'bomb' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--bomber',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--bomber',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'ludo' as const,
    labelKey: 'minigame.switchLudo',
    icon: 'knight' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--ludo',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--ludo',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'baucua' as const,
    labelKey: 'minigame.switchBaucua',
    icon: 'gourd' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--baucua',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--baucua',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'skygarden' as const,
    labelKey: 'minigame.switchSkygarden',
    icon: 'sprout' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--skygarden',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--skygarden',
    activeIconColor: '#dcfce7',
    filled: true,
  },
  {
    id: 'chess' as const,
    labelKey: 'minigame.switchChess',
    icon: 'chess' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--chess',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--chess',
    activeIconColor: '#f5e6c8',
    filled: true,
  },
  {
    id: 'xiangqi' as const,
    labelKey: 'minigame.switchXiangqi',
    icon: 'xiangqi' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--xiangqi',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--xiangqi',
    activeIconColor: '#f5e6c8',
    filled: true,
  },
  {
    id: 'domino' as const,
    labelKey: 'minigame.switchDomino',
    icon: 'domino' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--domino',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--domino',
    activeIconColor: '#d1fae5',
    filled: true,
  },
  {
    id: 'go' as const,
    labelKey: 'minigame.switchGo',
    icon: 'weiqi' as const,
    activeTabCls: 'minigame-game-tab lb-rail-tab minigame-game-tab--go',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--go',
    activeIconColor: '#e0e7ff',
    filled: true,
  },
];

export function ArcadeLeaderboardScreen() {
  if (__MAIN_THREAD__) return null;

  const { t, locale, theme, themePreset } = useThemeLocale();
  const auth = useAuth();

  const [activeTab, setActiveTab] = useState<LeaderboardTabId>('overall');
  const [guestProfile, setGuestProfile] = useState<MiniGameGuestProfile | null>(() =>
    auth.isLoggedIn ? null : readStoredGuestProfile() ?? createFallbackGuestProfile(),
  );
  const [, setStatusNote] = useState<{ text: string; isError?: boolean } | null>(null);

  // Global Hall of Fame state
  const [gFilter, setGFilter] = useState<ArcadeLeaderboardFilter>('all');
  const [gGame, setGGame] = useState<ArcadeLeaderboardGameFilter>('all');
  const [gSort, setGSort] = useState<ArcadeLeaderboardSort>('arcade_power');
  const [gSearch, setGSearch] = useState<string>('');
  const [gEntries, setGEntries] = useState<ArcadeLeaderboardEntry[]>([]);
  const [gMyEntry, setGMyEntry] = useState<ArcadeLeaderboardEntry | null>(null);
  const [gProfileRanks, setGProfileRanks] = useState<ArcadeProfileRanksResponse | null>(null);
  const [gTotal, setGTotal] = useState<number>(0);
  const [gLoading, setGLoading] = useState<boolean>(false);
  const [gLoadingMore, setGLoadingMore] = useState<boolean>(false);
  const [gError, setGError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.isLoggedIn) return;
    if (activeTab !== 'overall' && isAuthRequiredHubGame(activeTab)) {
      setActiveTab('overall');
    }
    if (gGame !== 'all' && isAuthRequiredHubGame(gGame)) {
      setGGame('all');
    }
  }, [auth.isLoggedIn, activeTab, gGame]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    'background only';
    let cancelled = false;
    void (async () => {
      const stored = await hydrateStoredGuestSession();
      if (cancelled || auth.isLoggedIn) return;
      if (stored.profile) setGuestProfile(stored.profile);
      const ensured = await ensureGuestSession(stored.profile?.displayName, stored.token);
      if (!cancelled && mountedRef.current) setGuestProfile(ensured);
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.isLoggedIn]);

  const effectiveGuestToken = auth.isLoggedIn
    ? null
    : guestProfile?.guestToken || readStoredGuestToken();

  const selfDisplayName = auth.isLoggedIn
    ? auth.user?.fullName?.trim() || auth.user?.username?.trim() || t('minigame.memberBadge')
    : guestProfile?.displayName || t('minigame.guestBadge');

  const selfPlayerId = auth.isLoggedIn
    ? auth.userId || auth.user?.id || 'member-self'
    : guestProfile?.id || 'guest-self';

  const sharedHubArgs = {
    mountedRef,
    isLoggedIn: auth.isLoggedIn,
    authToken: auth.token,
    effectiveGuestToken,
    guestProfile,
    setGuestProfile,
    selfDisplayName,
    selfPlayerId,
    locale,
    theme,
    themePreset,
    t,
    setStatusNote,
  };

  const monopoly = useMonopolyHubState({
    ...sharedHubArgs,
    avatarImageUrl: auth.user?.avatarImageUrl,
    active: activeTab === 'monopoly',
  });
  const gunny = useGunnyHubState({ ...sharedHubArgs, active: activeTab === 'gunny' });
  const uno = useUnoHubState({ ...sharedHubArgs, active: activeTab === 'uno' });
  const kittens = useKittensHubState({ ...sharedHubArgs, active: activeTab === 'kittens' });
  const bomber = useBomberHubState({ ...sharedHubArgs, active: activeTab === 'bomber' });
  const ludo = useLudoHubState({ ...sharedHubArgs, active: activeTab === 'ludo' });
  const baucua = useBaucuaHubState({ ...sharedHubArgs, active: activeTab === 'baucua' });
  const skygarden = useSkygardenHubState({ ...sharedHubArgs, active: activeTab === 'skygarden' });
  const chess = useBoardHubState({ ...sharedHubArgs, game: 'chess', active: activeTab === 'chess' });
  const xiangqi = useBoardHubState({ ...sharedHubArgs, game: 'xiangqi', active: activeTab === 'xiangqi' });
  const domino = useBoardHubState({ ...sharedHubArgs, game: 'domino', active: activeTab === 'domino' });
  const go = useBoardHubState({ ...sharedHubArgs, game: 'go', active: activeTab === 'go' });

  const fetchGlobalLeaderboard = useCallback(async () => {
    'background only';
    setGLoading(true);
    setGError(null);
    try {
      const [lbRes, ranksRes] = await Promise.all([
        getArcadeLeaderboard({
          filter: gFilter,
          game: gGame,
          sort: gSort,
          search: gSearch,
          limit: 25,
          offset: 0,
          authToken: auth.token,
          guestToken: effectiveGuestToken,
        }),
        getArcadeProfileRanks({
          authToken: auth.token,
          guestToken: effectiveGuestToken,
        }).catch(() => null),
      ]);
      if (!mountedRef.current) return;
      setGEntries(lbRes.entries);
      setGMyEntry(lbRes.myEntry);
      setGTotal(lbRes.total);
      setGProfileRanks(ranksRes);
    } catch (err) {
      if (!mountedRef.current) return;
      setGError(err instanceof Error ? err.message : 'leaderboard_error');
    } finally {
      if (mountedRef.current) setGLoading(false);
    }
  }, [gFilter, gGame, gSort, gSearch, auth.token, effectiveGuestToken]);

  const loadMoreGlobal = useCallback(async () => {
    'background only';
    if (gLoadingMore || gEntries.length >= gTotal) return;
    setGLoadingMore(true);
    try {
      const lbRes = await getArcadeLeaderboard({
        filter: gFilter,
        game: gGame,
        sort: gSort,
        search: gSearch,
        limit: 25,
        offset: gEntries.length,
        authToken: auth.token,
        guestToken: effectiveGuestToken,
      });
      if (!mountedRef.current) return;
      setGEntries((prev) => {
        const seen = new Set(prev.map((e) => `${e.playerType}:${e.playerId}`));
        return [...prev, ...lbRes.entries.filter((e) => !seen.has(`${e.playerType}:${e.playerId}`))];
      });
      setGTotal(lbRes.total);
      if (lbRes.myEntry) setGMyEntry(lbRes.myEntry);
    } catch {
      // Non-fatal pagination error
    } finally {
      if (mountedRef.current) setGLoadingMore(false);
    }
  }, [gLoadingMore, gEntries.length, gTotal, gFilter, gGame, gSort, gSearch, auth.token, effectiveGuestToken]);

  useEffect(() => {
    if (activeTab === 'overall') {
      void fetchGlobalLeaderboard();
    }
  }, [activeTab, fetchGlobalLeaderboard]);

  useEffect(() => {
    'background only';
    return subscribeMinigameHostEvents({
      onClosed: (payload) => {
        if (activeTab === 'overall') void fetchGlobalLeaderboard();
        if (payload?.game === 'gunny') return gunny.handleClosedEvent();
        if (payload?.game === 'uno') return uno.handleClosedEvent();
        if (payload?.game === 'kittens') return kittens.handleClosedEvent();
        if (payload?.game === 'bomber') return bomber.handleClosedEvent();
        if (payload?.game === 'ludo') return ludo.handleClosedEvent();
        if (payload?.game === 'baucua') return baucua.handleClosedEvent();
        if (payload?.game === 'skygarden') return skygarden.handleClosedEvent();
        if (payload?.game === 'chess') return chess.handleClosedEvent();
        if (payload?.game === 'xiangqi') return xiangqi.handleClosedEvent();
        if (payload?.game === 'domino') return domino.handleClosedEvent();
        if (payload?.game === 'go') return go.handleClosedEvent();
        monopoly.handleClosedEvent();
      },
      onScoreUpdated: (evt) => {
        if (activeTab === 'overall') void fetchGlobalLeaderboard();
        if (evt.game === 'gunny') return gunny.handleScoreEvent(evt);
        if (evt.game === 'uno') return uno.handleScoreEvent(evt);
        if (evt.game === 'kittens') return kittens.handleScoreEvent(evt);
        if (evt.game === 'bomber') return bomber.handleScoreEvent(evt);
        if (evt.game === 'ludo') return ludo.handleScoreEvent(evt);
        if (evt.game === 'baucua') return baucua.handleScoreEvent(evt);
        if (evt.game === 'skygarden') return skygarden.handleScoreEvent(evt);
        if (evt.game === 'chess') return chess.handleScoreEvent(evt);
        if (evt.game === 'xiangqi') return xiangqi.handleScoreEvent(evt);
        if (evt.game === 'domino') return domino.handleScoreEvent(evt);
        if (evt.game === 'go') return go.handleScoreEvent(evt);
        monopoly.handleScoreEvent(evt);
      },
    });
  }, [
    activeTab,
    fetchGlobalLeaderboard,
    monopoly.handleClosedEvent,
    monopoly.handleScoreEvent,
    gunny.handleClosedEvent,
    gunny.handleScoreEvent,
    uno.handleClosedEvent,
    uno.handleScoreEvent,
    kittens.handleClosedEvent,
    kittens.handleScoreEvent,
    bomber.handleClosedEvent,
    bomber.handleScoreEvent,
    ludo.handleClosedEvent,
    ludo.handleScoreEvent,
    baucua.handleClosedEvent,
    baucua.handleScoreEvent,
    skygarden.handleClosedEvent,
    skygarden.handleScoreEvent,
    chess.handleClosedEvent,
    chess.handleScoreEvent,
    xiangqi.handleClosedEvent,
    xiangqi.handleScoreEvent,
    domino.handleClosedEvent,
    domino.handleScoreEvent,
    go.handleClosedEvent,
    go.handleScoreEvent,
  ]);

  const visibleGameTabs = GAME_LEADERBOARD_TABS.filter(
    (tab) => auth.isLoggedIn || !isAuthRequiredHubGame(tab.id),
  );
  const safeActiveTab: LeaderboardTabId =
    activeTab !== 'overall' && !auth.isLoggedIn && isAuthRequiredHubGame(activeTab)
      ? 'overall'
      : activeTab;
  const commonLbProps = { t, selfPlayerId, selfDisplayName, selfIsGuest: !auth.isLoggedIn };
  const overallSelected = safeActiveTab === 'overall';

  return (
    <scroll-view className="screen-scroll" scroll-orientation="vertical">
      <view className="screen-container minigame-screen lb-screen-shell">
        <scroll-view className="lb-game-rail-scroll" scroll-orientation="horizontal">
          <view className="lb-game-rail">
            <view
              className={
                overallSelected
                  ? 'minigame-game-tab lb-rail-tab lb-global-tab--active'
                  : 'minigame-game-tab lb-rail-tab'
              }
              accessibility-element={true}
              accessibility-label={t('minigame.lb.tabGlobal')}
              accessibility-traits={overallSelected ? 'selected' : 'button'}
              bindtap={() => setActiveTab('overall')}
            >
              <NavIcon
                name="crown"
                size={15}
                color={overallSelected ? '#fef08a' : '#ca8a04'}
                filled={overallSelected}
              />
              <text
                className={
                  overallSelected
                    ? 'minigame-game-tab-text lb-global-tab-text--active'
                    : 'minigame-game-tab-text'
                }
                text-maxline="1"
              >
                {t('minigame.lb.tabGlobal')}
              </text>
            </view>

            {visibleGameTabs.map((tab) => {
              const isSelected = safeActiveTab === tab.id;
              const label = t(tab.labelKey);
              return (
                <view
                  key={tab.id}
                  className={isSelected ? tab.activeTabCls : 'minigame-game-tab lb-rail-tab'}
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={isSelected ? 'selected' : 'button'}
                  bindtap={() => setActiveTab(tab.id)}
                >
                  <NavIcon
                    name={tab.icon}
                    size={15}
                    color={isSelected ? tab.activeIconColor : 'var(--color-05)'}
                    filled={isSelected && tab.filled}
                  />
                  <text
                    className={isSelected ? tab.activeTextCls : 'minigame-game-tab-text'}
                    text-maxline="1"
                  >
                    {label}
                  </text>
                </view>
              );
            })}
          </view>
        </scroll-view>

        {safeActiveTab === 'overall' ? (
          <GlobalLeaderboardSection
            {...commonLbProps}
            isLoggedIn={auth.isLoggedIn}
            entries={gEntries}
            myEntry={gMyEntry}
            profileRanks={gProfileRanks}
            total={gTotal}
            filter={gFilter}
            onChangeFilter={setGFilter}
            gameFilter={gGame}
            onChangeGameFilter={setGGame}
            sort={gSort}
            onChangeSort={setGSort}
            searchQuery={gSearch}
            onSubmitSearch={setGSearch}
            loading={gLoading}
            loadingMore={gLoadingMore}
            error={gError}
            onRefresh={() => {
              void fetchGlobalLeaderboard();
            }}
            onLoadMore={() => {
              void loadMoreGlobal();
            }}
            onJumpToGame={(game) => {
              if (auth.isLoggedIn || !isAuthRequiredHubGame(game)) {
                setActiveTab(game);
              }
            }}
          />
        ) : safeActiveTab === 'monopoly' ? (
          <LeaderboardSection
            {...commonLbProps}
            entries={monopoly.lbEntries}
            myEntry={monopoly.lbMyEntry}
            localStats={monopoly.localStats}
            total={monopoly.lbTotal}
            filter={monopoly.lbFilter}
            onChangeFilter={monopoly.setLbFilter}
            modeFilter={monopoly.lbMode}
            onChangeModeFilter={monopoly.setLbMode}
            ruleMode={monopoly.lbRuleMode}
            onChangeRuleMode={monopoly.setLbRuleMode}
            sort={monopoly.lbSort}
            onChangeSort={monopoly.setLbSort}
            searchQuery={monopoly.lbSearch}
            onSubmitSearch={monopoly.setLbSearch}
            history={monopoly.history}
            historyLoading={monopoly.historyLoading}
            loading={monopoly.lbLoading}
            loadingMore={monopoly.lbLoadingMore}
            error={monopoly.lbError}
            onRefresh={() => {
              void monopoly.fetchLeaderboard();
            }}
            onLoadMore={() => {
              void monopoly.loadMoreLeaderboard();
            }}
          />
        ) : safeActiveTab === 'gunny' ? (
          <GunnyLeaderboardSection
            {...commonLbProps}
            entries={gunny.lbEntries}
            myEntry={gunny.lbMyEntry}
            localStats={gunny.localStats}
            total={gunny.lbTotal}
            filter={gunny.lbFilter}
            onChangeFilter={gunny.setLbFilter}
            modeFilter={gunny.lbMode}
            onChangeModeFilter={gunny.setLbMode}
            sort={gunny.lbSort}
            onChangeSort={gunny.setLbSort}
            searchQuery={gunny.lbSearch}
            onSubmitSearch={gunny.setLbSearch}
            history={gunny.history}
            historyLoading={gunny.historyLoading}
            loading={gunny.lbLoading}
            loadingMore={gunny.lbLoadingMore}
            error={gunny.lbError}
            onRefresh={() => {
              void gunny.fetchLeaderboard();
            }}
            onLoadMore={() => {
              void gunny.loadMoreLeaderboard();
            }}
          />
        ) : safeActiveTab === 'uno' ? (
          <UnoLeaderboardSection
            {...commonLbProps}
            entries={uno.lbEntries}
            myEntry={uno.lbMyEntry}
            localStats={uno.localStats}
            total={uno.lbTotal}
            history={uno.history}
            historyLoading={uno.historyLoading}
            playerFilter={uno.lbFilter}
            onChangePlayerFilter={uno.setLbFilter}
            modeFilter={uno.lbMode}
            onChangeModeFilter={uno.setLbMode}
            sort={uno.lbSort}
            onChangeSort={uno.setLbSort}
            searchQuery={uno.lbSearch}
            onSubmitSearch={uno.setLbSearch}
            loading={uno.lbLoading}
            loadingMore={uno.lbLoadingMore}
            error={uno.lbError}
            onRefresh={() => {
              void uno.fetchLeaderboardAndHistory();
            }}
            onLoadMore={() => {
              void uno.loadMoreLeaderboard();
            }}
          />
        ) : safeActiveTab === 'kittens' ? (
          <KittensLeaderboardSection
            {...commonLbProps}
            entries={kittens.lbEntries}
            myEntry={kittens.lbMyEntry}
            localStats={kittens.localStats}
            total={kittens.lbTotal}
            history={kittens.history}
            historyLoading={kittens.historyLoading}
            playerFilter={kittens.lbFilter}
            onChangePlayerFilter={kittens.setLbFilter}
            modeFilter={kittens.lbMode}
            onChangeModeFilter={kittens.setLbMode}
            sort={kittens.lbSort}
            onChangeSort={kittens.setLbSort}
            searchQuery={kittens.lbSearch}
            onSubmitSearch={kittens.setLbSearch}
            loading={kittens.lbLoading}
            loadingMore={kittens.lbLoadingMore}
            error={kittens.lbError}
            onRefresh={() => {
              void kittens.fetchLeaderboardAndHistory();
            }}
            onLoadMore={() => {
              void kittens.loadMoreLeaderboard();
            }}
          />
        ) : safeActiveTab === 'bomber' ? (
          <BomberLeaderboardSection
            {...commonLbProps}
            entries={bomber.lbEntries}
            myEntry={bomber.lbMyEntry}
            localStats={bomber.localStats}
            total={bomber.lbTotal}
            history={bomber.history}
            historyLoading={bomber.historyLoading}
            playerFilter={bomber.lbFilter}
            onChangePlayerFilter={bomber.setLbFilter}
            modeFilter={bomber.lbMode}
            onChangeModeFilter={bomber.setLbMode}
            sort={bomber.lbSort}
            onChangeSort={bomber.setLbSort}
            searchQuery={bomber.lbSearch}
            onSubmitSearch={bomber.setLbSearch}
            loading={bomber.lbLoading}
            loadingMore={bomber.lbLoadingMore}
            error={bomber.lbError}
            onRefresh={() => {
              void bomber.fetchLeaderboardAndHistory();
            }}
            onLoadMore={() => {
              void bomber.loadMoreLeaderboard();
            }}
          />
        ) : safeActiveTab === 'ludo' ? (
          <LudoLeaderboardSection
            {...commonLbProps}
            entries={ludo.lbEntries}
            myEntry={ludo.lbMyEntry}
            localStats={ludo.localStats}
            total={ludo.lbTotal}
            history={ludo.history}
            historyLoading={ludo.historyLoading}
            playerFilter={ludo.lbFilter}
            onChangePlayerFilter={ludo.setLbFilter}
            modeFilter={ludo.lbMode}
            onChangeModeFilter={ludo.setLbMode}
            sort={ludo.lbSort}
            onChangeSort={ludo.setLbSort}
            searchQuery={ludo.lbSearch}
            onSubmitSearch={ludo.setLbSearch}
            loading={ludo.lbLoading}
            loadingMore={ludo.lbLoadingMore}
            error={ludo.lbError}
            onRefresh={() => void ludo.fetchLeaderboardAndHistory()}
            onLoadMore={() => void ludo.loadMoreLeaderboard()}
          />
        ) : safeActiveTab === 'baucua' ? (
          <BaucuaLeaderboardSection
            {...commonLbProps}
            entries={baucua.lbEntries}
            myEntry={baucua.lbMyEntry}
            localStats={baucua.localStats}
            total={baucua.lbTotal}
            history={baucua.history}
            historyLoading={baucua.historyLoading}
            playerFilter={baucua.lbFilter}
            onChangePlayerFilter={baucua.setLbFilter}
            modeFilter={baucua.lbMode}
            onChangeModeFilter={baucua.setLbMode}
            sort={baucua.lbSort}
            onChangeSort={baucua.setLbSort}
            searchQuery={baucua.lbSearch}
            onSubmitSearch={baucua.setLbSearch}
            loading={baucua.lbLoading}
            loadingMore={baucua.lbLoadingMore}
            error={baucua.lbError}
            onRefresh={() => void baucua.fetchLeaderboardAndHistory()}
            onLoadMore={() => void baucua.loadMoreLeaderboard()}
          />
        ) : safeActiveTab === 'skygarden' ? (
          <SkygardenLeaderboardSection
            {...commonLbProps}
            entries={skygarden.lbEntries}
            myEntry={skygarden.lbMyEntry}
            localStats={skygarden.localStats}
            total={skygarden.lbTotal}
            history={skygarden.history}
            historyLoading={skygarden.historyLoading}
            playerFilter={skygarden.lbFilter}
            onChangePlayerFilter={skygarden.setLbFilter}
            modeFilter={skygarden.lbMode}
            onChangeModeFilter={skygarden.setLbMode}
            sort={skygarden.lbSort}
            onChangeSort={skygarden.setLbSort}
            searchQuery={skygarden.lbSearch}
            onSubmitSearch={skygarden.setLbSearch}
            loading={skygarden.lbLoading}
            loadingMore={skygarden.lbLoadingMore}
            error={skygarden.lbError}
            onRefresh={() => void skygarden.fetchLeaderboardAndHistory()}
            onLoadMore={() => void skygarden.loadMoreLeaderboard()}
          />
        ) : (
          (() => {
            const bd =
              safeActiveTab === 'chess'
                ? chess
                : safeActiveTab === 'xiangqi'
                  ? xiangqi
                  : safeActiveTab === 'domino'
                    ? domino
                    : go;
            return (
              <BoardGameLeaderboardSection
                {...commonLbProps}
                game={bd.game}
                entries={bd.lbEntries}
                myEntry={bd.lbMyEntry}
                localStats={bd.localStats}
                total={bd.lbTotal}
                history={bd.history}
                historyLoading={bd.historyLoading}
                playerFilter={bd.lbFilter}
                onChangePlayerFilter={bd.setLbFilter}
                modeFilter={bd.lbMode}
                onChangeModeFilter={bd.setLbMode}
                sort={bd.lbSort}
                onChangeSort={bd.setLbSort}
                searchQuery={bd.lbSearch}
                onSubmitSearch={bd.setLbSearch}
                loading={bd.lbLoading}
                loadingMore={bd.lbLoadingMore}
                error={bd.lbError}
                onRefresh={() => void bd.fetchLeaderboardAndHistory()}
                onLoadMore={() => void bd.loadMoreLeaderboard()}
              />
            );
          })()
        )}
      </view>
    </scroll-view>
  );
}
