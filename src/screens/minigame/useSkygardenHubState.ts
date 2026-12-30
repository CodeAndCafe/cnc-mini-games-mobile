import { useCallback, useEffect, useState, type MutableRefObject } from '@lynx-js/react';

import {
  createSkygardenRoom,
  getSkygardenHistory,
  getSkygardenLeaderboard,
  openSkygardenOverlay,
  readLocalSkygardenStats,
  recordLocalSkygardenResult,
  startSkygardenRoom,
  type LocalSkygardenStats,
  type SkygardenAiDifficulty,
  type SkygardenGameMode,
  type SkygardenLeaderboardEntry,
  type SkygardenLeaderboardModeFilter,
  type SkygardenLeaderboardPlayerFilter,
  type SkygardenLeaderboardSort,
  type SkygardenMatchHistoryItem,
  type SkygardenPlayerCount,
  type SkygardenRoomSummary,
} from '../../api/skygardenMinigame';
import {
  ensureGuestSession,
  type MiniGameGuestProfile,
  type MinigameScoreUpdatedEvent,
} from '../../api/minigames';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import type { SkygardenLobbySheetMode } from './SkygardenLobbySheet';

export interface UseSkygardenHubStateParams {
  active: boolean;
  mountedRef: MutableRefObject<boolean>;
  isLoggedIn: boolean;
  authToken: string | null;
  effectiveGuestToken: string | null;
  guestProfile: MiniGameGuestProfile | null;
  setGuestProfile: (profile: MiniGameGuestProfile | null) => void;
  selfDisplayName: string;
  selfPlayerId: string;
  locale: LanguageCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
  t: TranslateFn;
  setStatusNote: (note: { text: string; isError?: boolean } | null) => void;
}

export function useSkygardenHubState(params: UseSkygardenHubStateParams) {
  const {
    active,
    mountedRef,
    isLoggedIn,
    authToken,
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
  } = params;

  const [mode, setMode] = useState<SkygardenGameMode>('zen_garden');
  const [maxPlayers, setMaxPlayers] = useState<SkygardenPlayerCount>(4);
  const [aiDifficulty, setAiDifficulty] = useState<SkygardenAiDifficulty>('medium');
  const [launching, setLaunching] = useState<boolean>(false);

  const [lbFilter, setLbFilter] = useState<SkygardenLeaderboardPlayerFilter>('all');
  const [lbMode, setLbMode] = useState<SkygardenLeaderboardModeFilter>('all');
  const [lbSort, setLbSort] = useState<SkygardenLeaderboardSort>('elo');
  const [lbSearch, setLbSearch] = useState<string>('');
  const [lbEntries, setLbEntries] = useState<SkygardenLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<SkygardenLeaderboardEntry | null>(null);
  const [lbTotal, setLbTotal] = useState<number>(0);
  const [lbLoading, setLbLoading] = useState<boolean>(false);
  const [lbLoadingMore, setLbLoadingMore] = useState<boolean>(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [history, setHistory] = useState<SkygardenMatchHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [localStats, setLocalStats] = useState<LocalSkygardenStats>(() =>
    readLocalSkygardenStats(),
  );

  const [lobbyOpen, setLobbyOpen] = useState<boolean>(false);
  const [lobbyMode, setLobbyMode] = useState<SkygardenLobbySheetMode>('create');

  const fetchLeaderboardAndHistory = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setHistoryLoading(true);
    setLbError(null);
    try {
      const [lbRes, histRes] = await Promise.all([
        getSkygardenLeaderboard({
          filter: lbFilter,
          mode: lbMode,
          sort: lbSort,
          search: lbSearch,
          limit: 20,
          offset: 0,
          authToken,
          guestToken: effectiveGuestToken,
        }),
        getSkygardenHistory({
          limit: 8,
          authToken,
          guestToken: effectiveGuestToken,
        }).catch(() => [] as SkygardenMatchHistoryItem[]),
      ]);
      if (!mountedRef.current) return;
      setLbEntries(lbRes.entries);
      setLbMyEntry(lbRes.myEntry);
      setLbTotal(lbRes.total);
      setHistory(histRes);
    } catch (err) {
      if (!mountedRef.current) return;
      setLbError(err instanceof Error ? err.message : 'leaderboard_error');
    } finally {
      if (mountedRef.current) {
        setLbLoading(false);
        setHistoryLoading(false);
      }
    }
  }, [lbFilter, lbMode, lbSort, lbSearch, authToken, effectiveGuestToken, mountedRef]);

  const loadMoreLeaderboard = useCallback(async () => {
    'background only';
    if (lbLoadingMore || lbEntries.length >= lbTotal) return;
    setLbLoadingMore(true);
    try {
      const lbRes = await getSkygardenLeaderboard({
        filter: lbFilter,
        mode: lbMode,
        sort: lbSort,
        search: lbSearch,
        limit: 20,
        offset: lbEntries.length,
        authToken,
        guestToken: effectiveGuestToken,
      });
      if (!mountedRef.current) return;
      setLbEntries((prev) => {
        const seen = new Set(prev.map((e) => `${e.playerType}:${e.playerId}`));
        return [...prev, ...lbRes.entries.filter((e) => !seen.has(`${e.playerType}:${e.playerId}`))];
      });
      setLbTotal(lbRes.total);
      if (lbRes.myEntry) setLbMyEntry(lbRes.myEntry);
    } catch {
      // Non-fatal pagination error
    } finally {
      if (mountedRef.current) setLbLoadingMore(false);
    }
  }, [
    lbLoadingMore,
    lbEntries.length,
    lbTotal,
    lbFilter,
    lbMode,
    lbSort,
    lbSearch,
    authToken,
    effectiveGuestToken,
    mountedRef,
  ]);

  useEffect(() => {
    if (active) {
      void fetchLeaderboardAndHistory();
    }
  }, [active, fetchLeaderboardAndHistory]);

  const handleClosedEvent = useCallback(() => {
    setLocalStats(readLocalSkygardenStats());
    void fetchLeaderboardAndHistory();
  }, [fetchLeaderboardAndHistory]);

  const handleScoreEvent = useCallback(
    (evt: MinigameScoreUpdatedEvent) => {
      const sgMode: SkygardenGameMode =
        evt.mode === 'harvest_festival' || evt.mode === 'coop_beanstalk'
          ? evt.mode
          : 'zen_garden';
      const updated = recordLocalSkygardenResult({
        game: 'skygarden',
        mode: sgMode,
        won: evt.won,
        myRank: evt.myRank,
        score: evt.score,
        prosperityScore: evt.prosperityScore ?? evt.score,
        totalHarvests: evt.totalHarvests,
        rareHarvests: evt.rareHarvests,
        hybridsBred: evt.hybridsBred,
        airshipsLaunched: evt.airshipsLaunched,
        eloDelta: evt.eloDelta ?? evt.myEloDelta,
        isOfflineLocal: evt.isOfflineLocal,
      });
      setLocalStats(updated);
      void fetchLeaderboardAndHistory();
    },
    [fetchLeaderboardAndHistory],
  );

  const handlePlaySoloAi = useCallback(async () => {
    'background only';
    if (launching) return;
    setLaunching(true);
    setStatusNote(null);
    try {
      let currentGuest = guestProfile;
      if (!isLoggedIn && !currentGuest) {
        currentGuest = await ensureGuestSession();
        if (mountedRef.current) setGuestProfile(currentGuest);
      }
      const activeGuestToken = isLoggedIn ? null : currentGuest?.guestToken || null;
      let startedRoom: SkygardenRoomSummary | null = null;
      if (mode !== 'zen_garden') {
        try {
          const created = await createSkygardenRoom(
            {
              mode,
              maxPlayers,
              isSoloAi: true,
              aiCount: Math.max(1, maxPlayers - 1),
              aiDifficulty,
            },
            authToken,
            activeGuestToken,
          );
          startedRoom =
            created.status === 'playing' && created.gameState
              ? created
              : await startSkygardenRoom(created.id, authToken, activeGuestToken, true);
        } catch {
          startedRoom = null;
        }
      }

      const launchRes = await openSkygardenOverlay({
        mode,
        maxPlayers,
        aiDifficulty,
        isSoloAi: true,
        playerType: isLoggedIn ? 'user' : 'guest',
        playerId: selfPlayerId,
        playerName: selfDisplayName,
        isGuest: !isLoggedIn,
        accessToken: authToken,
        guestToken: activeGuestToken,
        ...(startedRoom ? { roomId: startedRoom.id, roomCode: startedRoom.code } : {}),
        myPlayerId: selfPlayerId,
        initialState: startedRoom?.gameState ?? null,
        locale,
        theme,
        themePreset,
      });
      if (!mountedRef.current) return;
      if (!launchRes.ok) {
        setStatusNote({ text: t('minigame.overlayUnavailable'), isError: true });
      } else if (mode !== 'zen_garden' && !startedRoom) {
        setStatusNote({ text: t('minigame.skygarden.offlineNote') });
      }
    } finally {
      if (mountedRef.current) setLaunching(false);
    }
  }, [
    launching,
    guestProfile,
    isLoggedIn,
    mountedRef,
    setGuestProfile,
    mode,
    maxPlayers,
    aiDifficulty,
    authToken,
    selfPlayerId,
    selfDisplayName,
    locale,
    theme,
    themePreset,
    setStatusNote,
    t,
  ]);

  const handleLaunchOnlineRoom = useCallback(
    async (room: SkygardenRoomSummary) => {
      'background only';
      setLobbyOpen(false);
      const launchRes = await openSkygardenOverlay({
        mode: room.mode,
        maxPlayers: room.maxPlayers,
        aiDifficulty: room.aiDifficulty,
        isSoloAi: false,
        playerType: isLoggedIn ? 'user' : 'guest',
        playerId: selfPlayerId,
        playerName: selfDisplayName,
        isGuest: !isLoggedIn,
        accessToken: authToken,
        guestToken: effectiveGuestToken,
        roomId: room.id,
        roomCode: room.code,
        myPlayerId: selfPlayerId,
        initialState: room.gameState,
        locale,
        theme,
        themePreset,
      });
      if (!launchRes.ok && mountedRef.current) {
        setStatusNote({ text: t('minigame.overlayUnavailable'), isError: true });
      }
    },
    [
      isLoggedIn,
      selfPlayerId,
      selfDisplayName,
      authToken,
      effectiveGuestToken,
      locale,
      theme,
      themePreset,
      t,
      mountedRef,
      setStatusNote,
    ],
  );

  return {
    mode,
    setMode,
    maxPlayers,
    setMaxPlayers,
    aiDifficulty,
    setAiDifficulty,
    launching,
    lbFilter,
    setLbFilter,
    lbMode,
    setLbMode,
    lbSort,
    setLbSort,
    lbSearch,
    setLbSearch,
    lbEntries,
    lbMyEntry,
    lbTotal,
    lbLoading,
    lbLoadingMore,
    lbError,
    history,
    historyLoading,
    localStats,
    lobbyOpen,
    setLobbyOpen,
    lobbyMode,
    setLobbyMode,
    fetchLeaderboardAndHistory,
    loadMoreLeaderboard,
    handleClosedEvent,
    handleScoreEvent,
    handlePlaySoloAi,
    handleLaunchOnlineRoom,
  };
}
