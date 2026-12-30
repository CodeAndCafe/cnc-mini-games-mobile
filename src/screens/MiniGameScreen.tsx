import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import {
  claimGuestSessionToAccount,
  createFallbackGuestProfile,
  ensureGuestSession,
  hydrateStoredGuestSession,
  readStoredGuestProfile,
  readStoredGuestToken,
  subscribeMinigameHostEvents,
  updateGuestNickname,
  type MiniGameGuestProfile,
} from '../api/minigames';
import { useSuppressSnowfallOnSurface } from '../lib/snowfallSurface';
import { useAuth, useNavigation, useThemeLocale } from '../store/AppContext';
import {
  ArcadeGameCatalog,
  ArcadeGameDetailBar,
  type ActiveHubGame,
} from './minigame/ArcadeGameCatalog';
import { BaucuaHubCard } from './minigame/BaucuaHubCard';
import { BaucuaLeaderboardSection } from './minigame/BaucuaLeaderboardSection';
import { BomberHubCard } from './minigame/BomberHubCard';
import { BomberLeaderboardSection } from './minigame/BomberLeaderboardSection';
import { GunnyHubCard } from './minigame/GunnyHubCard';
import { GunnyLeaderboardSection } from './minigame/GunnyLeaderboardSection';
import { KittensHubCard } from './minigame/KittensHubCard';
import { KittensLeaderboardSection } from './minigame/KittensLeaderboardSection';
import { LeaderboardSection } from './minigame/LeaderboardSection';
import { LudoHubCard } from './minigame/LudoHubCard';
import { LudoLeaderboardSection } from './minigame/LudoLeaderboardSection';
import { MiniGameHubCard } from './minigame/MiniGameHubCard';
import { MiniGameIdentityBar } from './minigame/MiniGameIdentityBar';
import { MiniGameLobbySheets } from './minigame/MiniGameLobbySheets';
import { QuickRejoinStrip } from './minigame/UnifiedLobbyControls';
import { UnoHubCard } from './minigame/UnoHubCard';
import { UnoLeaderboardSection } from './minigame/UnoLeaderboardSection';
import {
  useArcadeLobbySummary,
  useQuickRejoinRoom,
} from './minigame/useArcadeLobbySummary';
import { useBaucuaHubState } from './minigame/useBaucuaHubState';
import { useBomberHubState } from './minigame/useBomberHubState';
import { useGunnyHubState } from './minigame/useGunnyHubState';
import { useKittensHubState } from './minigame/useKittensHubState';
import { useLudoHubState } from './minigame/useLudoHubState';
import { useMonopolyHubState } from './minigame/useMonopolyHubState';
import { useUnoHubState } from './minigame/useUnoHubState';
import './minigame/MiniGameScreen.scss';
import './minigame/GunnyHub.scss';
import './minigame/UnoHub.scss';
import './minigame/KittensHub.scss';
import './minigame/BomberHub.scss';
import './minigame/LudoHub.scss';
import './minigame/BaucuaHub.scss';
import './minigame/ArcadeCatalog.scss';
import './minigame/ArcadeLeaderboard.scss';

export function MiniGameScreen() {
  if (__MAIN_THREAD__) return null;
  useSuppressSnowfallOnSurface('minigame');

  const { t, locale, theme, themePreset } = useThemeLocale();
  const auth = useAuth();
  const { navigateAuth, registerBackHandler, copyTextToClipboard } = useNavigation();

  const [guestProfile, setGuestProfile] = useState<MiniGameGuestProfile | null>(() =>
    auth.isLoggedIn ? null : readStoredGuestProfile() ?? createFallbackGuestProfile(),
  );
  const [hasClaimableGuest, setHasClaimableGuest] = useState<boolean>(() =>
    Boolean(auth.isLoggedIn && readStoredGuestToken()),
  );
  const [editingGuestName, setEditingGuestName] = useState(false);
  const [guestNameDraft, setGuestNameDraft] = useState('');
  const [savingGuestName, setSavingGuestName] = useState(false);
  const [claimingGuest, setClaimingGuest] = useState(false);
  const [statusNote, setStatusNote] = useState<{ text: string; isError?: boolean } | null>(null);
  const [selectedGame, setSelectedGame] = useState<ActiveHubGame | null>(null);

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
      if (cancelled) return;
      if (auth.isLoggedIn) {
        setHasClaimableGuest(Boolean(stored.token));
        return;
      }
      setHasClaimableGuest(false);
      if (stored.profile) {
        setGuestProfile(stored.profile);
      }
      const ensured = await ensureGuestSession(stored.profile?.displayName, stored.token);
      if (!cancelled && mountedRef.current) {
        setGuestProfile(ensured);
      }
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
    active: selectedGame === 'monopoly',
  });
  const gunny = useGunnyHubState({ ...sharedHubArgs, active: selectedGame === 'gunny' });
  const uno = useUnoHubState({ ...sharedHubArgs, active: selectedGame === 'uno' });
  const kittens = useKittensHubState({ ...sharedHubArgs, active: selectedGame === 'kittens' });
  const bomber = useBomberHubState({ ...sharedHubArgs, active: selectedGame === 'bomber' });
  const ludo = useLudoHubState({ ...sharedHubArgs, active: selectedGame === 'ludo' });
  const baucua = useBaucuaHubState({ ...sharedHubArgs, active: selectedGame === 'baucua' });

  const anyLobbyOpen =
    monopoly.lobbyOpen || gunny.lobbyOpen || uno.lobbyOpen || kittens.lobbyOpen ||
    bomber.lobbyOpen || ludo.lobbyOpen || baucua.lobbyOpen;
  const { summary: lobbySummary, refresh: refreshLobbySummary } = useArcadeLobbySummary({
    active: !anyLobbyOpen,
    authToken: auth.token,
    guestToken: effectiveGuestToken,
  });
  const { pendingRejoin, rejoiningRoomId, handleQuickRejoin, clearPendingRejoin } = useQuickRejoinRoom({
    mountedRef,
    authToken: auth.token,
    guestToken: effectiveGuestToken,
    notFoundText: t('minigame.lobby.roomNotFound'),
    onSelectGame: setSelectedGame,
    onStatusError: (text) => setStatusNote({ text, isError: true }),
    onRefreshSummary: refreshLobbySummary,
    hubs: { monopoly, gunny, uno, kittens, bomber, ludo, baucua },
  });

  useEffect(() => {
    'background only';
    return subscribeMinigameHostEvents({
      onClosed: (payload) => {
        void refreshLobbySummary();
        if (payload?.game === 'gunny') return gunny.handleClosedEvent();
        if (payload?.game === 'uno') return uno.handleClosedEvent();
        if (payload?.game === 'kittens') return kittens.handleClosedEvent();
        if (payload?.game === 'bomber') return bomber.handleClosedEvent();
        if (payload?.game === 'ludo') return ludo.handleClosedEvent();
        if (payload?.game === 'baucua') return baucua.handleClosedEvent();
        monopoly.handleClosedEvent();
      },
      onScoreUpdated: (evt) => {
        if (evt.game === 'gunny') return gunny.handleScoreEvent(evt);
        if (evt.game === 'uno') return uno.handleScoreEvent(evt);
        if (evt.game === 'kittens') return kittens.handleScoreEvent(evt);
        if (evt.game === 'bomber') return bomber.handleScoreEvent(evt);
        if (evt.game === 'ludo') return ludo.handleScoreEvent(evt);
        if (evt.game === 'baucua') return baucua.handleScoreEvent(evt);
        monopoly.handleScoreEvent(evt);
      },
    });
  }, [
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
  ]);

  useEffect(() => {
    if (
      !monopoly.lobbyOpen &&
      !gunny.lobbyOpen &&
      !uno.lobbyOpen &&
      !kittens.lobbyOpen &&
      !bomber.lobbyOpen &&
      !ludo.lobbyOpen &&
      !baucua.lobbyOpen
    ) {
      return;
    }
    return registerBackHandler('minigame-lobby-sheet', 45, () => {
      monopoly.setLobbyOpen(false);
      gunny.setLobbyOpen(false);
      uno.setLobbyOpen(false);
      kittens.setLobbyOpen(false);
      bomber.setLobbyOpen(false);
      ludo.setLobbyOpen(false);
      baucua.setLobbyOpen(false);
      return true;
    });
  }, [
    monopoly.lobbyOpen,
    monopoly.setLobbyOpen,
    gunny.lobbyOpen,
    gunny.setLobbyOpen,
    uno.lobbyOpen,
    uno.setLobbyOpen,
    kittens.lobbyOpen,
    kittens.setLobbyOpen,
    bomber.lobbyOpen,
    bomber.setLobbyOpen,
    ludo.lobbyOpen,
    ludo.setLobbyOpen,
    baucua.lobbyOpen,
    baucua.setLobbyOpen,
    registerBackHandler,
  ]);

  useEffect(() => {
    if (!selectedGame) return;
    return registerBackHandler('minigame-selected-game', 30, () => {
      setSelectedGame(null);
      setStatusNote(null);
      return true;
    });
  }, [selectedGame, registerBackHandler]);

  const handleSelectGame = useCallback((game: ActiveHubGame) => {
    setSelectedGame(game);
    setStatusNote(null);
  }, []);

  const handleBackToCatalog = useCallback(() => {
    setSelectedGame(null);
    setStatusNote(null);
  }, []);

  const handleStartEditGuestName = useCallback(() => {
    setGuestNameDraft(guestProfile?.displayName || '');
    setEditingGuestName(true);
  }, [guestProfile?.displayName]);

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
      const updated = await updateGuestNickname(trimmed, effectiveGuestToken);
      if (mountedRef.current) {
        setGuestProfile(updated);
        setEditingGuestName(false);
      }
    } finally {
      if (mountedRef.current) setSavingGuestName(false);
    }
  }, [savingGuestName, guestNameDraft, effectiveGuestToken]);

  const handleClaimGuestStats = useCallback(async () => {
    'background only';
    if (claimingGuest || !auth.token) return;
    setClaimingGuest(true);
    setStatusNote(null);
    try {
      const res = await claimGuestSessionToAccount(auth.token, readStoredGuestToken());
      if (mountedRef.current && res.claimed) {
        setHasClaimableGuest(false);
        setStatusNote({ text: t('minigame.claimedSuccess') });
        if (selectedGame === 'monopoly') {
          void monopoly.fetchLeaderboard();
        } else if (selectedGame === 'gunny') {
          void gunny.fetchLeaderboard();
        } else if (selectedGame === 'uno') {
          void uno.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'kittens') {
          void kittens.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'bomber') {
          void bomber.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'ludo') {
          void ludo.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'baucua') {
          void baucua.fetchLeaderboardAndHistory();
        }
      }
    } catch {
      if (mountedRef.current) {
        setStatusNote({ text: t('minigame.roomErrorGeneric'), isError: true });
      }
    } finally {
      if (mountedRef.current) setClaimingGuest(false);
    }
  }, [
    claimingGuest,
    auth.token,
    t,
    selectedGame,
    monopoly.fetchLeaderboard,
    gunny.fetchLeaderboard,
    uno.fetchLeaderboardAndHistory,
    kittens.fetchLeaderboardAndHistory,
    bomber.fetchLeaderboardAndHistory,
    ludo.fetchLeaderboardAndHistory,
    baucua.fetchLeaderboardAndHistory,
  ]);

  const commonLbProps = { t, selfPlayerId, selfDisplayName, selfIsGuest: !auth.isLoggedIn };

  return (
    <>
      <scroll-view className="screen-scroll" scroll-orientation="vertical">
        <view className="screen-container minigame-screen">
          <MiniGameIdentityBar
            t={t}
            isLoggedIn={auth.isLoggedIn}
            avatarImageUrl={auth.user?.avatarImageUrl}
            username={auth.user?.username}
            selfDisplayName={selfDisplayName}
            editingGuestName={editingGuestName}
            guestNameDraft={guestNameDraft}
            savingGuestName={savingGuestName}
            hasClaimableGuest={hasClaimableGuest}
            claimingGuest={claimingGuest}
            onChangeGuestNameDraft={setGuestNameDraft}
            onStartEditGuestName={handleStartEditGuestName}
            onCancelEditGuestName={() => setEditingGuestName(false)}
            onSaveGuestName={() => {
              void handleSaveGuestName();
            }}
            onNavigateLogin={() => navigateAuth('login')}
            onClaimGuestStats={() => {
              void handleClaimGuestStats();
            }}
          />

          {statusNote && (
            <view
              className={
                statusNote.isError
                  ? 'status-banner status-banner--error'
                  : 'status-banner status-banner--success'
              }
            >
              <text
                className={
                  statusNote.isError
                    ? 'status-banner-text status-banner-text--error'
                    : 'status-banner-text status-banner-text--success'
                }
              >
                {statusNote.text}
              </text>
            </view>
          )}

          {lobbySummary.myRooms.length > 0 && (
            <QuickRejoinStrip
              t={t}
              rooms={lobbySummary.myRooms}
              rejoiningRoomId={rejoiningRoomId}
              onRejoin={(item) => void handleQuickRejoin(item)}
            />
          )}

          {selectedGame === null ? (
            <ArcadeGameCatalog
              t={t}
              lobbySummary={lobbySummary}
              onSelectGame={handleSelectGame}
            />
          ) : (
            <>
              <ArcadeGameDetailBar
                t={t}
                selectedGame={selectedGame}
                onBack={handleBackToCatalog}
                onSelectGame={handleSelectGame}
              />

              {selectedGame === 'monopoly' ? (
            <>
              <MiniGameHubCard
                t={t}
                locale={locale}
                selectedToken={monopoly.selectedToken}
                onSelectToken={monopoly.setSelectedToken}
                playerCount={monopoly.playerCount}
                onSelectPlayerCount={monopoly.setPlayerCount}
                botDifficulty={monopoly.botDifficulty}
                onSelectDifficulty={monopoly.setBotDifficulty}
                ruleMode={monopoly.ruleMode}
                onSelectRuleMode={monopoly.setRuleMode}
                rules={monopoly.activeRules}
                onApplyPreset={monopoly.handleApplyRulePreset}
                onToggleRuleFlag={monopoly.handleToggleRuleFlag}
                onSelectTurnLimit={monopoly.handleSelectTurnLimit}
                launching={monopoly.launching}
                onPlaySoloAi={() => {
                  void monopoly.handlePlaySoloAi();
                }}
                onOpenCreateRoom={() => {
                  monopoly.setLobbyMode('create');
                  monopoly.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  monopoly.setLobbyMode('join');
                  monopoly.setLobbyOpen(true);
                }}
              />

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
                onRefresh={() => void monopoly.fetchLeaderboard()}
                onLoadMore={() => void monopoly.loadMoreLeaderboard()}
              />
            </>
          ) : selectedGame === 'gunny' ? (
            <>
              <GunnyHubCard
                t={t}
                locale={locale}
                mode={gunny.mode}
                onSelectMode={gunny.setMode}
                weaponId={gunny.weaponId}
                onSelectWeapon={gunny.setWeaponId}
                avatarId={gunny.avatarId}
                onSelectAvatar={gunny.setAvatarId}
                mapId={gunny.mapId}
                onSelectMap={gunny.setMapId}
                bossId={gunny.bossId}
                onSelectBoss={gunny.setBossId}
                teamSize={gunny.teamSize}
                onSelectTeamSize={gunny.setTeamSize}
                pvpFormat={gunny.pvpFormat}
                pvpMaxPlayers={gunny.pvpMaxPlayers}
                onSelectPvpPreset={gunny.selectPvpPreset}
                pveSquadSize={gunny.pveSquadSize}
                onSelectPveSquadSize={gunny.setPveSquadSize}
                pveMode={gunny.pveMode}
                onSelectPveMode={gunny.setPveMode}
                bossRushCount={gunny.bossRushCount}
                onSelectBossRushCount={gunny.setBossRushCount}
                botDifficulty={gunny.botDifficulty}
                onSelectDifficulty={gunny.setBotDifficulty}
                launching={gunny.launching}
                onLaunchBattle={() => {
                  void gunny.handleLaunchBattle();
                }}
                onOpenCreateRoom={() => {
                  gunny.setLobbyMode('create');
                  gunny.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  gunny.setLobbyMode('join');
                  gunny.setLobbyOpen(true);
                }}
              />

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
                onRefresh={() => void gunny.fetchLeaderboard()}
                onLoadMore={() => void gunny.loadMoreLeaderboard()}
              />
            </>
          ) : selectedGame === 'uno' ? (
            <>
              <UnoHubCard
                t={t}
                locale={locale}
                mode={uno.mode}
                onSelectMode={uno.setMode}
                rules={uno.rules}
                onTogglePartyRule={uno.togglePartyRule}
                maxPlayers={uno.maxPlayers}
                onSelectMaxPlayers={uno.setMaxPlayers}
                targetScore={uno.targetScore}
                onSelectTargetScore={uno.setTargetScore}
                aiDifficulty={uno.aiDifficulty}
                onSelectDifficulty={uno.setAiDifficulty}
                avatarId={uno.avatarId}
                onSelectAvatar={uno.setAvatarId}
                tableTheme={uno.tableTheme}
                onSelectTableTheme={uno.setTableTheme}
                launching={uno.launching}
                onPlaySoloAi={() => {
                  void uno.handlePlaySoloAi();
                }}
                onOpenCreateRoom={() => {
                  uno.setLobbyMode('create');
                  uno.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  uno.setLobbyMode('join');
                  uno.setLobbyOpen(true);
                }}
              />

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
                onRefresh={() => void uno.fetchLeaderboardAndHistory()}
                onLoadMore={() => void uno.loadMoreLeaderboard()}
              />
            </>
          ) : selectedGame === 'kittens' ? (
            <>
              <KittensHubCard
                t={t}
                locale={locale}
                mode={kittens.mode}
                onSelectMode={kittens.setMode}
                maxPlayers={kittens.maxPlayers}
                onSelectMaxPlayers={kittens.setMaxPlayers}
                turnTimeoutSec={kittens.turnTimeoutSec}
                onSelectTurnTimeout={kittens.setTurnTimeoutSec}
                aiDifficulty={kittens.aiDifficulty}
                onSelectDifficulty={kittens.setAiDifficulty}
                avatarId={kittens.avatarId}
                onSelectAvatar={kittens.setAvatarId}
                tableTheme={kittens.tableTheme}
                onSelectTableTheme={kittens.setTableTheme}
                launching={kittens.launching}
                onPlaySoloAi={() => {
                  void kittens.handlePlaySoloAi();
                }}
                onOpenCreateRoom={() => {
                  kittens.setLobbyMode('create');
                  kittens.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  kittens.setLobbyMode('join');
                  kittens.setLobbyOpen(true);
                }}
              />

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
                onRefresh={() => void kittens.fetchLeaderboardAndHistory()}
                onLoadMore={() => void kittens.loadMoreLeaderboard()}
              />
            </>
          ) : selectedGame === 'bomber' ? (
            <>
              <BomberHubCard
                t={t}
                locale={locale}
                mode={bomber.mode}
                onSelectMode={bomber.setMode}
                stage={bomber.stage}
                onSelectStage={bomber.setStage}
                campaignBestStage={bomber.localStats.campaignBestStage}
                freeStageMode={bomber.freeStageMode}
                onToggleFreeStageMode={() => bomber.setFreeStageMode((prev) => !prev)}
                secretStageUnlocked={bomber.secretStageUnlocked}
                onTapHeroBadge={bomber.handleTapHeroBadge}
                mapId={bomber.mapId}
                onSelectMap={bomber.setMapId}
                characterId={bomber.characterId}
                onSelectCharacter={bomber.setCharacterId}
                maxPlayers={bomber.maxPlayers}
                onSelectMaxPlayers={bomber.setMaxPlayers}
                aiDifficulty={bomber.aiDifficulty}
                onSelectDifficulty={bomber.setAiDifficulty}
                unlockedEggs={bomber.unlockedEggs}
                launching={bomber.launching}
                onLaunchGame={() => {
                  void bomber.handleLaunchGame();
                }}
                onOpenCreateRoom={() => {
                  bomber.setLobbyMode('create');
                  bomber.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  bomber.setLobbyMode('join');
                  bomber.setLobbyOpen(true);
                }}
              />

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
                onRefresh={() => void bomber.fetchLeaderboardAndHistory()}
                onLoadMore={() => void bomber.loadMoreLeaderboard()}
              />
            </>
          ) : selectedGame === 'ludo' ? (
            <>
              <LudoHubCard
                t={t}
                locale={locale}
                mode={ludo.mode}
                onSelectMode={ludo.setMode}
                boardTheme={ludo.boardTheme}
                onSelectBoardTheme={ludo.setBoardTheme}
                cameraMode={ludo.cameraMode}
                onSelectCameraMode={ludo.setCameraMode}
                maxPlayers={ludo.maxPlayers}
                onSelectMaxPlayers={ludo.setMaxPlayers}
                aiDifficulty={ludo.aiDifficulty}
                onSelectDifficulty={ludo.setAiDifficulty}
                launching={ludo.launching}
                onPlaySoloAi={() => void ludo.handlePlaySoloAi()}
                onOpenCreateRoom={() => {
                  ludo.setLobbyMode('create');
                  ludo.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  ludo.setLobbyMode('join');
                  ludo.setLobbyOpen(true);
                }}
              />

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
            </>
          ) : (
            <>
              <BaucuaHubCard
                t={t}
                locale={locale}
                mode={baucua.mode}
                onSelectMode={baucua.setMode}
                maxPlayers={baucua.maxPlayers}
                onSelectMaxPlayers={baucua.setMaxPlayers}
                aiDifficulty={baucua.aiDifficulty}
                onSelectDifficulty={baucua.setAiDifficulty}
                launching={baucua.launching}
                onPlaySoloAi={() => void baucua.handlePlaySoloAi()}
                onOpenCreateRoom={() => {
                  baucua.setLobbyMode('create');
                  baucua.setLobbyOpen(true);
                }}
                onOpenJoinRoom={() => {
                  baucua.setLobbyMode('join');
                  baucua.setLobbyOpen(true);
                }}
              />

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
            </>
          )}
            </>
          )}
        </view>
      </scroll-view>

      <MiniGameLobbySheets
        t={t}
        locale={locale}
        authToken={auth.token}
        guestToken={effectiveGuestToken}
        selfPlayerId={selfPlayerId}
        onCopyCode={copyTextToClipboard}
        pendingRejoin={pendingRejoin}
        onClearPendingRejoin={clearPendingRejoin}
        monopoly={monopoly}
        gunny={gunny}
        uno={uno}
        kittens={kittens}
        bomber={bomber}
        ludo={ludo}
        baucua={baucua}
      />
    </>
  );
}
