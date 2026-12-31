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
import { useAuth, useNavigation, useThemeLocale } from '../store/AppContext';
import {
  ArcadeGameCatalog,
  ArcadeGameDetailBar,
  isAuthRequiredHubGame,
  type ActiveHubGame,
} from './minigame/ArcadeGameCatalog';
import { MiniGameActiveHubSwitch } from './minigame/MiniGameActiveHubSwitch';
import { MiniGameIdentityBar } from './minigame/MiniGameIdentityBar';
import { MiniGameLobbySheets } from './minigame/MiniGameLobbySheets';
import { QuickRejoinStrip } from './minigame/UnifiedLobbyControls';
import {
  useArcadeLobbySummary,
  useQuickRejoinRoom,
} from './minigame/useArcadeLobbySummary';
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
import './minigame/ArcadeCatalog.scss';
import './minigame/ArcadeLeaderboard.scss';

export function MiniGameScreen() {
  if (__MAIN_THREAD__) return null;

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
  const skygarden = useSkygardenHubState({ ...sharedHubArgs, active: selectedGame === 'skygarden' });
  const chess = useBoardHubState({ ...sharedHubArgs, game: 'chess', active: selectedGame === 'chess' });
  const xiangqi = useBoardHubState({ ...sharedHubArgs, game: 'xiangqi', active: selectedGame === 'xiangqi' });
  const domino = useBoardHubState({ ...sharedHubArgs, game: 'domino', active: selectedGame === 'domino' });
  const go = useBoardHubState({ ...sharedHubArgs, game: 'go', active: selectedGame === 'go' });

  const anyLobbyOpen =
    monopoly.lobbyOpen ||
    gunny.lobbyOpen ||
    uno.lobbyOpen ||
    kittens.lobbyOpen ||
    bomber.lobbyOpen ||
    ludo.lobbyOpen ||
    baucua.lobbyOpen ||
    skygarden.lobbyOpen ||
    chess.lobbyOpen ||
    xiangqi.lobbyOpen ||
    domino.lobbyOpen ||
    go.lobbyOpen;
  const { summary: lobbySummary, refresh: refreshLobbySummary } = useArcadeLobbySummary({
    active: !anyLobbyOpen,
    authToken: auth.token,
    guestToken: effectiveGuestToken,
  });
  const handleSelectGame = useCallback(
    (game: ActiveHubGame) => {
      if (!auth.isLoggedIn && isAuthRequiredHubGame(game)) {
        navigateAuth('login');
        return;
      }
      setSelectedGame(game);
      setStatusNote(null);
    },
    [auth.isLoggedIn, navigateAuth],
  );

  useEffect(() => {
    if (auth.isLoggedIn) return;
    if (selectedGame && isAuthRequiredHubGame(selectedGame)) {
      setSelectedGame(null);
      setStatusNote(null);
    }
    monopoly.setLobbyOpen(false);
    gunny.setLobbyOpen(false);
    uno.setLobbyOpen(false);
    kittens.setLobbyOpen(false);
    bomber.setLobbyOpen(false);
    baucua.setLobbyOpen(false);
    skygarden.setLobbyOpen(false);
  }, [
    auth.isLoggedIn,
    selectedGame,
    monopoly.setLobbyOpen,
    gunny.setLobbyOpen,
    uno.setLobbyOpen,
    kittens.setLobbyOpen,
    bomber.setLobbyOpen,
    baucua.setLobbyOpen,
    skygarden.setLobbyOpen,
  ]);

  const { pendingRejoin, rejoiningRoomId, handleQuickRejoin, clearPendingRejoin } =
    useQuickRejoinRoom({
      mountedRef,
      authToken: auth.token,
      guestToken: effectiveGuestToken,
      notFoundText: t('minigame.lobby.roomNotFound'),
      onSelectGame: handleSelectGame,
      onStatusError: (text) => setStatusNote({ text, isError: true }),
      onRefreshSummary: refreshLobbySummary,
      hubs: { monopoly, gunny, uno, kittens, bomber, ludo, baucua, skygarden, chess, xiangqi, domino, go },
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
        if (payload?.game === 'skygarden') return skygarden.handleClosedEvent();
        if (payload?.game === 'chess') return chess.handleClosedEvent();
        if (payload?.game === 'xiangqi') return xiangqi.handleClosedEvent();
        if (payload?.game === 'domino') return domino.handleClosedEvent();
        if (payload?.game === 'go') return go.handleClosedEvent();
        monopoly.handleClosedEvent();
      },
      onScoreUpdated: (evt) => {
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
    refreshLobbySummary,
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

  useEffect(() => {
    if (!anyLobbyOpen) return;
    return registerBackHandler('minigame-lobby-sheet', 45, () => {
      monopoly.setLobbyOpen(false);
      gunny.setLobbyOpen(false);
      uno.setLobbyOpen(false);
      kittens.setLobbyOpen(false);
      bomber.setLobbyOpen(false);
      ludo.setLobbyOpen(false);
      baucua.setLobbyOpen(false);
      skygarden.setLobbyOpen(false);
      chess.setLobbyOpen(false);
      xiangqi.setLobbyOpen(false);
      domino.setLobbyOpen(false);
      go.setLobbyOpen(false);
      return true;
    });
  }, [
    anyLobbyOpen,
    monopoly.setLobbyOpen,
    gunny.setLobbyOpen,
    uno.setLobbyOpen,
    kittens.setLobbyOpen,
    bomber.setLobbyOpen,
    ludo.setLobbyOpen,
    baucua.setLobbyOpen,
    skygarden.setLobbyOpen,
    chess.setLobbyOpen,
    xiangqi.setLobbyOpen,
    domino.setLobbyOpen,
    go.setLobbyOpen,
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
        } else if (selectedGame === 'skygarden') {
          void skygarden.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'chess') {
          void chess.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'xiangqi') {
          void xiangqi.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'domino') {
          void domino.fetchLeaderboardAndHistory();
        } else if (selectedGame === 'go') {
          void go.fetchLeaderboardAndHistory();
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
    skygarden.fetchLeaderboardAndHistory,
    chess.fetchLeaderboardAndHistory,
    xiangqi.fetchLeaderboardAndHistory,
    domino.fetchLeaderboardAndHistory,
    go.fetchLeaderboardAndHistory,
  ]);

  const visibleMyRooms = lobbySummary.myRooms.filter(
    (room) => auth.isLoggedIn || !isAuthRequiredHubGame(room.game),
  );
  const safeSelectedGame =
    selectedGame && (!auth.isLoggedIn && isAuthRequiredHubGame(selectedGame))
      ? null
      : selectedGame;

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

          {visibleMyRooms.length > 0 && (
            <QuickRejoinStrip
              t={t}
              rooms={visibleMyRooms}
              rejoiningRoomId={rejoiningRoomId}
              onRejoin={(item) => void handleQuickRejoin(item)}
            />
          )}

          {safeSelectedGame === null ? (
            <ArcadeGameCatalog
              t={t}
              lobbySummary={lobbySummary}
              isLoggedIn={auth.isLoggedIn}
              onSelectGame={handleSelectGame}
              onNavigateLogin={() => navigateAuth('login')}
            />
          ) : (
            <>
              <ArcadeGameDetailBar
                t={t}
                selectedGame={safeSelectedGame}
                isLoggedIn={auth.isLoggedIn}
                onBack={handleBackToCatalog}
                onSelectGame={handleSelectGame}
              />

              <MiniGameActiveHubSwitch
                selectedGame={safeSelectedGame}
                t={t}
                locale={locale}
                selfPlayerId={selfPlayerId}
                selfDisplayName={selfDisplayName}
                selfIsGuest={!auth.isLoggedIn}
                monopoly={monopoly}
                gunny={gunny}
                uno={uno}
                kittens={kittens}
                bomber={bomber}
                ludo={ludo}
                baucua={baucua}
                skygarden={skygarden}
                chess={chess}
                xiangqi={xiangqi}
                domino={domino}
                go={go}
              />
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
        skygarden={skygarden}
        chess={chess}
        xiangqi={xiangqi}
        domino={domino}
        go={go}
      />
    </>
  );
}
