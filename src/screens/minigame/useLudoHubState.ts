import { useCallback, useEffect, useState, type MutableRefObject } from '@lynx-js/react';

import {
  createLudoRoom,
  getLudoHistory,
  getLudoLeaderboard,
  openLudoOverlay,
  readLocalLudoStats,
  recordLocalLudoResult,
  startLudoRoom,
  type LocalLudoStats,
  type LudoAiDifficulty,
  type LudoBoardTheme,
  type LudoCameraMode,
  type LudoGameMode,
  type LudoLeaderboardEntry,
  type LudoLeaderboardModeFilter,
  type LudoLeaderboardPlayerFilter,
  type LudoLeaderboardSort,
  type LudoMatchHistoryItem,
  type LudoPlayerCount,
  type LudoRoomSummary,
} from '../../api/ludoMinigame';
import {
  ensureGuestSession,
  type MiniGameGuestProfile,
  type MinigameScoreUpdatedEvent,
} from '../../api/minigames';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import type { LudoLobbySheetMode } from './LudoLobbySheet';

export interface UseLudoHubStateParams {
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

export function useLudoHubState(params: UseLudoHubStateParams) {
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

  const [mode, setMode] = useState<LudoGameMode>('classic_vn');
  const [boardTheme, setBoardTheme] = useState<LudoBoardTheme>('royal_wood');
  const [cameraMode, setCameraMode] = useState<LudoCameraMode>('3d');
  const [maxPlayers, setMaxPlayers] = useState<LudoPlayerCount>(4);
  const [aiDifficulty, setAiDifficulty] = useState<LudoAiDifficulty>('medium');
  const [launching, setLaunching] = useState<boolean>(false);

  const [lbFilter, setLbFilter] = useState<LudoLeaderboardPlayerFilter>('all');
  const [lbMode, setLbMode] = useState<LudoLeaderboardModeFilter>('all');
  const [lbSort, setLbSort] = useState<LudoLeaderboardSort>('elo');
  const [lbSearch, setLbSearch] = useState<string>('');
  const [lbEntries, setLbEntries] = useState<LudoLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<LudoLeaderboardEntry | null>(null);
  const [lbTotal, setLbTotal] = useState<number>(0);
  const [lbLoading, setLbLoading] = useState<boolean>(false);
  const [lbLoadingMore, setLbLoadingMore] = useState<boolean>(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [history, setHistory] = useState<LudoMatchHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [localStats, setLocalStats] = useState<LocalLudoStats>(() => readLocalLudoStats());

  const [lobbyOpen, setLobbyOpen] = useState<boolean>(false);
  const [lobbyMode, setLobbyMode] = useState<LudoLobbySheetMode>('create');

  const fetchLeaderboardAndHistory = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setHistoryLoading(true);
    setLbError(null);
    try {
      const [lbRes, histRes] = await Promise.all([
        getLudoLeaderboard({
          filter: lbFilter,
          mode: lbMode,
          sort: lbSort,
          search: lbSearch,
          limit: 20,
          offset: 0,
          authToken,
          guestToken: effectiveGuestToken,
        }),
        getLudoHistory({
          limit: 8,
          authToken,
          guestToken: effectiveGuestToken,
        }).catch(() => [] as LudoMatchHistoryItem[]),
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
      const lbRes = await getLudoLeaderboard({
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
    setLocalStats(readLocalLudoStats());
    void fetchLeaderboardAndHistory();
  }, [fetchLeaderboardAndHistory]);

  const handleScoreEvent = useCallback(
    (evt: MinigameScoreUpdatedEvent) => {
      const ludoMode: LudoGameMode =
        evt.mode === 'turbo_arcade' ? 'turbo_arcade' : 'classic_vn';
      const ludoTheme =
        evt.boardTheme === 'jade_cafe' ||
        evt.boardTheme === 'sakura_festival' ||
        evt.boardTheme === 'neon_arcade' ||
        evt.boardTheme === 'royal_wood'
          ? evt.boardTheme
          : undefined;
      const updated = recordLocalLudoResult({
        game: 'ludo',
        mode: ludoMode,
        boardTheme: ludoTheme,
        won: evt.won,
        isDraw: evt.isDraw,
        myRank: evt.myRank,
        score: evt.score ?? evt.myScore,
        eloDelta: evt.eloDelta ?? evt.myEloDelta,
        horsesFinished: evt.horsesFinished,
        captures: evt.captures,
        timesCaptured: evt.timesCaptured,
        doubleRolls: evt.doubleRolls,
        totalTurns: evt.totalTurns,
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
      let startedRoom: LudoRoomSummary | null = null;
      try {
        const created = await createLudoRoom(
          {
            mode,
            boardTheme,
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
            : await startLudoRoom(created.id, authToken, activeGuestToken, true);
      } catch {
        startedRoom = null;
      }

      const launchRes = await openLudoOverlay({
        mode,
        boardTheme,
        cameraMode,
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
      } else if (!startedRoom) {
        setStatusNote({ text: t('minigame.ludo.offlineNote') });
      }
    } finally {
      if (mountedRef.current) setLaunching(false);
    }
  }, [
    launching,
    guestProfile,
    isLoggedIn,
    mode,
    boardTheme,
    cameraMode,
    maxPlayers,
    aiDifficulty,
    authToken,
    selfPlayerId,
    selfDisplayName,
    locale,
    theme,
    themePreset,
    t,
    mountedRef,
    setGuestProfile,
    setStatusNote,
  ]);

  const handleLaunchOnlineRoom = useCallback(
    async (room: LudoRoomSummary) => {
      'background only';
      setLobbyOpen(false);
      const launchRes = await openLudoOverlay({
        mode: room.mode,
        boardTheme: room.boardTheme,
        cameraMode,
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
      cameraMode,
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
    boardTheme,
    setBoardTheme,
    cameraMode,
    setCameraMode,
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
