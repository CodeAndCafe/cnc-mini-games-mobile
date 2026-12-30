import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import {
  createFallbackGuestProfile,
  ensureGuestSession,
  getMonopolyLeaderboard,
  hydrateStoredGuestSession,
  readLocalMonopolyStats,
  readStoredGuestProfile,
  readStoredGuestToken,
  recordLocalMonopolyResult,
  subscribeMinigameHostEvents,
  type LocalMonopolyStats,
  type MiniGameGuestProfile,
  type MiniGameLeaderboardEntry,
  type MonopolyLeaderboardFilter,
  type MonopolyLeaderboardRuleFilter,
  type MonopolyLeaderboardSort,
} from '../api/minigames';
import { NavIcon } from '../components/NavIcons';
import { useSuppressSnowfallOnSurface } from '../lib/snowfallSurface';
import { useAuth, useThemeLocale } from '../store/AppContext';
import { BomberLeaderboardSection } from './minigame/BomberLeaderboardSection';
import { GunnyLeaderboardSection } from './minigame/GunnyLeaderboardSection';
import { KittensLeaderboardSection } from './minigame/KittensLeaderboardSection';
import { LeaderboardSection } from './minigame/LeaderboardSection';
import { LudoLeaderboardSection } from './minigame/LudoLeaderboardSection';
import { UnoLeaderboardSection } from './minigame/UnoLeaderboardSection';
import { useBomberHubState } from './minigame/useBomberHubState';
import { useGunnyHubState } from './minigame/useGunnyHubState';
import { useKittensHubState } from './minigame/useKittensHubState';
import { useLudoHubState } from './minigame/useLudoHubState';
import { useUnoHubState } from './minigame/useUnoHubState';
import './minigame/MiniGameScreen.scss';
import './minigame/GunnyHub.scss';
import './minigame/UnoHub.scss';
import './minigame/KittensHub.scss';
import './minigame/BomberHub.scss';
import './minigame/LudoHub.scss';

const LEADERBOARD_TABS = [
  {
    id: 'monopoly' as const,
    labelKey: 'minigame.switchMonopoly',
    icon: 'dice' as const,
    activeTabCls: 'minigame-game-tab minigame-game-tab--active',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--active',
    activeIconColor: 'var(--color-01)',
    filled: false,
  },
  {
    id: 'gunny' as const,
    labelKey: 'minigame.switchGunny',
    icon: 'star' as const,
    activeTabCls: 'minigame-game-tab minigame-game-tab--gunny',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--gunny',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'uno' as const,
    labelKey: 'minigame.switchUno',
    icon: 'crown' as const,
    activeTabCls: 'minigame-game-tab minigame-game-tab--uno',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--uno',
    activeIconColor: '#fde047',
    filled: true,
  },
  {
    id: 'kittens' as const,
    labelKey: 'minigame.switchKittens',
    icon: 'alert-circle' as const,
    activeTabCls: 'minigame-game-tab minigame-game-tab--kittens',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--kittens',
    activeIconColor: '#fef08a',
    filled: false,
  },
  {
    id: 'bomber' as const,
    labelKey: 'minigame.switchBomber',
    icon: 'bomb' as const,
    activeTabCls: 'minigame-game-tab minigame-game-tab--bomber',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--bomber',
    activeIconColor: '#fef08a',
    filled: true,
  },
  {
    id: 'ludo' as const,
    labelKey: 'minigame.switchLudo',
    icon: 'knight' as const,
    activeTabCls: 'minigame-game-tab minigame-game-tab--ludo',
    activeTextCls: 'minigame-game-tab-text minigame-game-tab-text--ludo',
    activeIconColor: '#fef08a',
    filled: true,
  },
];

export function ArcadeLeaderboardScreen() {
  if (__MAIN_THREAD__) return null;
  useSuppressSnowfallOnSurface('minigame');

  const { t, locale, theme, themePreset } = useThemeLocale();
  const auth = useAuth();

  const [activeGame, setActiveGame] = useState<'monopoly' | 'gunny' | 'uno' | 'kittens' | 'bomber' | 'ludo'>('monopoly');
  const [guestProfile, setGuestProfile] = useState<MiniGameGuestProfile | null>(() =>
    auth.isLoggedIn ? null : readStoredGuestProfile() ?? createFallbackGuestProfile(),
  );
  const [, setStatusNote] = useState<{ text: string; isError?: boolean } | null>(null);

  const [lbFilter, setLbFilter] = useState<MonopolyLeaderboardFilter>('all');
  const [lbRuleMode, setLbRuleMode] = useState<MonopolyLeaderboardRuleFilter>('official');
  const [lbSort, setLbSort] = useState<MonopolyLeaderboardSort>('elo');
  const [lbEntries, setLbEntries] = useState<MiniGameLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<MiniGameLeaderboardEntry | null>(null);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [localStats, setLocalStats] = useState<LocalMonopolyStats>(() => readLocalMonopolyStats());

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

  const gunny = useGunnyHubState({ ...sharedHubArgs, active: activeGame === 'gunny' });
  const uno = useUnoHubState({ ...sharedHubArgs, active: activeGame === 'uno' });
  const kittens = useKittensHubState({ ...sharedHubArgs, active: activeGame === 'kittens' });
  const bomber = useBomberHubState({ ...sharedHubArgs, active: activeGame === 'bomber' });
  const ludo = useLudoHubState({ ...sharedHubArgs, active: activeGame === 'ludo' });

  const fetchMonopolyLeaderboard = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setLbError(null);
    try {
      const res = await getMonopolyLeaderboard({
        filter: lbFilter,
        ruleMode: lbRuleMode,
        sort: lbSort,
        limit: 25,
        authToken: auth.token,
        guestToken: effectiveGuestToken,
      });
      if (!mountedRef.current) return;
      setLbEntries(res.entries);
      setLbMyEntry(res.myEntry);
    } catch (err) {
      if (!mountedRef.current) return;
      setLbError(err instanceof Error ? err.message : 'leaderboard_error');
    } finally {
      if (mountedRef.current) setLbLoading(false);
    }
  }, [lbFilter, lbRuleMode, lbSort, auth.token, effectiveGuestToken]);

  useEffect(() => {
    if (activeGame !== 'monopoly') return;
    void fetchMonopolyLeaderboard();
  }, [activeGame, fetchMonopolyLeaderboard]);

  useEffect(() => {
    'background only';
    return subscribeMinigameHostEvents({
      onClosed: (payload) => {
        if (payload?.game === 'gunny') {
          gunny.handleClosedEvent();
          return;
        }
        if (payload?.game === 'uno') {
          uno.handleClosedEvent();
          return;
        }
        if (payload?.game === 'kittens') {
          kittens.handleClosedEvent();
          return;
        }
        if (payload?.game === 'bomber') {
          bomber.handleClosedEvent();
          return;
        }
        if (payload?.game === 'ludo') {
          ludo.handleClosedEvent();
          return;
        }
        setLocalStats(readLocalMonopolyStats());
        void fetchMonopolyLeaderboard();
      },
      onScoreUpdated: (evt) => {
        if (evt.game === 'gunny') {
          gunny.handleScoreEvent(evt);
          return;
        }
        if (evt.game === 'uno') {
          uno.handleScoreEvent(evt);
          return;
        }
        if (evt.game === 'kittens') {
          kittens.handleScoreEvent(evt);
          return;
        }
        if (evt.game === 'bomber') {
          bomber.handleScoreEvent(evt);
          return;
        }
        if (evt.game === 'ludo') {
          ludo.handleScoreEvent(evt);
          return;
        }
        setLocalStats(recordLocalMonopolyResult(evt));
        void fetchMonopolyLeaderboard();
      },
    });
  }, [
    fetchMonopolyLeaderboard,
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
  ]);

  const commonLbProps = { t, selfDisplayName, selfIsGuest: !auth.isLoggedIn };

  return (
    <scroll-view className="screen-scroll" scroll-orientation="vertical">
      <view className="screen-container minigame-screen">
        <view className="minigame-game-switcher">
          {LEADERBOARD_TABS.map((tab) => {
            const isSelected = activeGame === tab.id;
            const label = t(tab.labelKey);
            return (
              <view
                key={tab.id}
                className={isSelected ? tab.activeTabCls : 'minigame-game-tab'}
                accessibility-element={true}
                accessibility-label={label}
                accessibility-traits={isSelected ? 'selected' : 'button'}
                bindtap={() => setActiveGame(tab.id)}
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

        {activeGame === 'monopoly' ? (
          <LeaderboardSection
            {...commonLbProps}
            entries={lbEntries}
            myEntry={lbMyEntry}
            localStats={localStats}
            filter={lbFilter}
            onChangeFilter={setLbFilter}
            ruleMode={lbRuleMode}
            onChangeRuleMode={setLbRuleMode}
            sort={lbSort}
            onChangeSort={setLbSort}
            loading={lbLoading}
            error={lbError}
            onRefresh={() => {
              void fetchMonopolyLeaderboard();
            }}
          />
        ) : activeGame === 'gunny' ? (
          <GunnyLeaderboardSection
            {...commonLbProps}
            entries={gunny.lbEntries}
            myEntry={gunny.lbMyEntry}
            localStats={gunny.localStats}
            filter={gunny.lbFilter}
            onChangeFilter={gunny.setLbFilter}
            sort={gunny.lbSort}
            onChangeSort={gunny.setLbSort}
            loading={gunny.lbLoading}
            error={gunny.lbError}
            onRefresh={() => {
              void gunny.fetchLeaderboard();
            }}
          />
        ) : activeGame === 'uno' ? (
          <UnoLeaderboardSection
            {...commonLbProps}
            entries={uno.lbEntries}
            myEntry={uno.lbMyEntry}
            localStats={uno.localStats}
            history={uno.history}
            historyLoading={uno.historyLoading}
            modeFilter={uno.lbMode}
            onChangeModeFilter={uno.setLbMode}
            loading={uno.lbLoading}
            error={uno.lbError}
            onRefresh={() => {
              void uno.fetchLeaderboardAndHistory();
            }}
          />
        ) : activeGame === 'kittens' ? (
          <KittensLeaderboardSection
            {...commonLbProps}
            entries={kittens.lbEntries}
            myEntry={kittens.lbMyEntry}
            localStats={kittens.localStats}
            history={kittens.history}
            historyLoading={kittens.historyLoading}
            modeFilter={kittens.lbMode}
            onChangeModeFilter={kittens.setLbMode}
            loading={kittens.lbLoading}
            error={kittens.lbError}
            onRefresh={() => {
              void kittens.fetchLeaderboardAndHistory();
            }}
          />
        ) : activeGame === 'bomber' ? (
          <BomberLeaderboardSection
            {...commonLbProps}
            entries={bomber.lbEntries}
            myEntry={bomber.lbMyEntry}
            localStats={bomber.localStats}
            history={bomber.history}
            historyLoading={bomber.historyLoading}
            modeFilter={bomber.lbMode}
            onChangeModeFilter={bomber.setLbMode}
            loading={bomber.lbLoading}
            error={bomber.lbError}
            onRefresh={() => {
              void bomber.fetchLeaderboardAndHistory();
            }}
          />
        ) : (
          <LudoLeaderboardSection
            {...commonLbProps}
            entries={ludo.lbEntries}
            myEntry={ludo.lbMyEntry}
            localStats={ludo.localStats}
            history={ludo.history}
            historyLoading={ludo.historyLoading}
            modeFilter={ludo.lbMode}
            onChangeModeFilter={ludo.setLbMode}
            loading={ludo.lbLoading}
            error={ludo.lbError}
            onRefresh={() => {
              void ludo.fetchLeaderboardAndHistory();
            }}
          />
        )}
      </view>
    </scroll-view>
  );
}
