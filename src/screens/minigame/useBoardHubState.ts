import { useCallback, useEffect, useState, type MutableRefObject } from '@lynx-js/react';

import {
  BOARD_GAME_META,
  createBoardRoom,
  getBoardHistory,
  getBoardLeaderboard,
  openBoardOverlay,
  readLocalBoardStats,
  recordLocalBoardResult,
  startBoardRoom,
  type BoardAiDifficulty,
  type BoardGameSlug,
  type BoardLeaderboardEntry,
  type BoardLeaderboardPlayerFilter,
  type BoardLeaderboardSort,
  type BoardMatchHistoryItem,
  type BoardRoomSummary,
  type LocalBoardStats,
} from '../../api/boardMinigame';
import {
  ensureGuestSession,
  type MiniGameGuestProfile,
  type MinigameScoreUpdatedEvent,
} from '../../api/minigames';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../../types/models';
import type { TranslateFn } from '../../utils/time';

export type BoardLobbySheetMode = 'create' | 'join';

export interface UseBoardHubStateParams {
  game: BoardGameSlug;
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

export function useBoardHubState(params: UseBoardHubStateParams) {
  const {
    game,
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

  const meta = BOARD_GAME_META[game];
  const [mode, setMode] = useState<string>(meta.defaultMode);
  const [boardTheme, setBoardTheme] = useState<string>(meta.defaultTheme);
  const [aiDifficulty, setAiDifficulty] = useState<BoardAiDifficulty>('medium');
  const [maxPlayers, setMaxPlayers] = useState<number>(meta.slug === 'domino' ? 4 : 2);
  const [targetScore, setTargetScore] = useState<number>(100);
  const [launching, setLaunching] = useState<boolean>(false);

  const [lbFilter, setLbFilter] = useState<BoardLeaderboardPlayerFilter>('all');
  const [lbMode, setLbMode] = useState<string>('all');
  const [lbSort, setLbSort] = useState<BoardLeaderboardSort>('elo');
  const [lbSearch, setLbSearch] = useState<string>('');
  const [lbEntries, setLbEntries] = useState<BoardLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<BoardLeaderboardEntry | null>(null);
  const [lbTotal, setLbTotal] = useState<number>(0);
  const [lbLoading, setLbLoading] = useState<boolean>(false);
  const [lbLoadingMore, setLbLoadingMore] = useState<boolean>(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [history, setHistory] = useState<BoardMatchHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [localStats, setLocalStats] = useState<LocalBoardStats>(() => readLocalBoardStats(game));

  const [lobbyOpen, setLobbyOpen] = useState<boolean>(false);
  const [lobbyMode, setLobbyMode] = useState<BoardLobbySheetMode>('create');

  const fetchLeaderboardAndHistory = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setHistoryLoading(true);
    setLbError(null);
    try {
      const [lbRes, histRes] = await Promise.all([
        getBoardLeaderboard(game, {
          filter: lbFilter,
          mode: lbMode,
          sort: lbSort,
          search: lbSearch,
          limit: 20,
          offset: 0,
          authToken,
          guestToken: effectiveGuestToken,
        }),
        getBoardHistory(game, {
          limit: 8,
          authToken,
          guestToken: effectiveGuestToken,
        }).catch(() => [] as BoardMatchHistoryItem[]),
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
  }, [game, lbFilter, lbMode, lbSort, lbSearch, authToken, effectiveGuestToken, mountedRef]);

  const loadMoreLeaderboard = useCallback(async () => {
    'background only';
    if (lbLoadingMore || lbEntries.length >= lbTotal) return;
    setLbLoadingMore(true);
    try {
      const lbRes = await getBoardLeaderboard(game, {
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
    game,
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
    setLocalStats(readLocalBoardStats(game));
    void fetchLeaderboardAndHistory();
  }, [game, fetchLeaderboardAndHistory]);

  const handleScoreEvent = useCallback(
    (evt: MinigameScoreUpdatedEvent) => {
      const updated = recordLocalBoardResult(game, {
        won: evt.won,
        isDraw: evt.isDraw,
        eloDelta: evt.eloDelta ?? evt.myEloDelta,
      });
      setLocalStats(updated);
      void fetchLeaderboardAndHistory();
    },
    [game, fetchLeaderboardAndHistory],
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
      const modeSpec = meta.modes.find((m) => m.id === mode) ?? meta.modes[0];
      const effectiveMax = game === 'domino' ? maxPlayers : 2;
      let startedRoom: BoardRoomSummary | null = null;
      try {
        const created = await createBoardRoom(
          game,
          {
            mode: modeSpec.id,
            boardTheme,
            aiDifficulty,
            maxPlayers: effectiveMax,
            isSoloAi: true,
            timeControlSec: modeSpec.timeControlSec,
            incrementSec: modeSpec.incrementSec,
            boardSize: modeSpec.boardSize,
            komi: modeSpec.komi,
            targetScore: game === 'domino' ? targetScore : undefined,
            dominoMode: modeSpec.dominoMode,
          },
          authToken,
          activeGuestToken,
        );
        startedRoom =
          created.status === 'playing' && created.gameState
            ? created
            : await startBoardRoom(game, created.id, authToken, activeGuestToken, true);
      } catch {
        startedRoom = null;
      }

      const launchRes = await openBoardOverlay({
        game,
        mode: modeSpec.id,
        boardTheme,
        aiDifficulty,
        maxPlayers: effectiveMax,
        timeControlSec: modeSpec.timeControlSec,
        incrementSec: modeSpec.incrementSec,
        boardSize: modeSpec.boardSize ?? 9,
        komi: modeSpec.komi ?? 6.5,
        targetScore: game === 'domino' ? targetScore : 100,
        dominoMode: modeSpec.dominoMode ?? 'draw',
        isSoloAi: true,
        playerType: isLoggedIn ? 'user' : 'guest',
        playerId: selfPlayerId,
        playerName: selfDisplayName,
        isGuest: !isLoggedIn,
        accessToken: authToken,
        guestToken: activeGuestToken,
        ...(startedRoom ? { roomId: startedRoom.id, roomCode: startedRoom.code } : {}),
        myPlayerId: startedRoom?.myActorId ?? selfPlayerId,
        initialState: startedRoom?.gameState ?? null,
        locale,
        theme,
        themePreset,
      });
      if (!mountedRef.current) return;
      if (!launchRes.ok) {
        setStatusNote({ text: t('minigame.overlayUnavailable'), isError: true });
      } else if (!startedRoom) {
        setStatusNote({ text: t('minigame.board.offlineNote') });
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
    meta.modes,
    mode,
    game,
    maxPlayers,
    boardTheme,
    aiDifficulty,
    targetScore,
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
    async (room: BoardRoomSummary) => {
      'background only';
      setLobbyOpen(false);
      const launchRes = await openBoardOverlay({
        game,
        mode: room.mode,
        boardTheme: room.boardTheme || boardTheme,
        aiDifficulty: room.aiDifficulty,
        maxPlayers: room.maxPlayers,
        timeControlSec: room.timeControlSec,
        incrementSec: room.incrementSec,
        boardSize: room.boardSize,
        komi: room.komi,
        targetScore: room.targetScore,
        dominoMode: room.dominoMode,
        isSoloAi: false,
        playerType: isLoggedIn ? 'user' : 'guest',
        playerId: selfPlayerId,
        playerName: selfDisplayName,
        isGuest: !isLoggedIn,
        accessToken: authToken,
        guestToken: effectiveGuestToken,
        roomId: room.id,
        roomCode: room.code,
        myPlayerId: room.myActorId ?? selfPlayerId,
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
      game,
      boardTheme,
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
    game,
    mode,
    setMode,
    boardTheme,
    setBoardTheme,
    aiDifficulty,
    setAiDifficulty,
    maxPlayers,
    setMaxPlayers,
    targetScore,
    setTargetScore,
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
