import { useCallback, useEffect, useRef, useState, type MutableRefObject } from '@lynx-js/react';

import {
  BOMBER_STAGE_OPTIONS,
  createBomberRoom,
  getBomberHistory,
  getBomberLeaderboard,
  openBomberOverlay,
  readLocalBomberStats,
  readUnlockedBomberEggs,
  recordLocalBomberResult,
  saveUnlockedBomberEggs,
  startBomberRoom,
  type BomberAiDifficulty,
  type BomberCharacterId,
  type BomberGameMode,
  type BomberLeaderboardEntry,
  type BomberLeaderboardModeFilter,
  type BomberLeaderboardPlayerFilter,
  type BomberLeaderboardSort,
  type BomberMapId,
  type BomberMatchHistoryItem,
  type BomberPlayerCount,
  type BomberRoomSummary,
  type LocalBomberStats,
} from '../../api/bomberMinigame';
import {
  ensureGuestSession,
  type MiniGameGuestProfile,
  type MinigameScoreUpdatedEvent,
} from '../../api/minigames';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import type { BomberLobbySheetMode } from './BomberLobbySheet';

export interface UseBomberHubStateParams {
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

export function useBomberHubState(params: UseBomberHubStateParams) {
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

  const [mode, setMode] = useState<BomberGameMode>('campaign');
  const [stage, setStageState] = useState<number>(1);
  const [freeStageMode, setFreeStageMode] = useState<boolean>(false);
  const [badgeTapCount, setBadgeTapCount] = useState<number>(0);
  const badgeTapCountRef = useRef<number>(0);
  const [mapId, setMapId] = useState<BomberMapId>('cafe_plaza');
  const [characterId, setCharacterId] = useState<BomberCharacterId>('classic');
  const [maxPlayers, setMaxPlayers] = useState<BomberPlayerCount>(4);
  const [aiDifficulty, setAiDifficulty] = useState<BomberAiDifficulty>('medium');
  const [launching, setLaunching] = useState<boolean>(false);

  const [lbFilter, setLbFilter] = useState<BomberLeaderboardPlayerFilter>('all');
  const [lbMode, setLbMode] = useState<BomberLeaderboardModeFilter>('all');
  const [lbSort, setLbSort] = useState<BomberLeaderboardSort>('elo');
  const [lbSearch, setLbSearch] = useState<string>('');
  const [lbEntries, setLbEntries] = useState<BomberLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<BomberLeaderboardEntry | null>(null);
  const [lbTotal, setLbTotal] = useState<number>(0);
  const [lbLoading, setLbLoading] = useState<boolean>(false);
  const [lbLoadingMore, setLbLoadingMore] = useState<boolean>(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [history, setHistory] = useState<BomberMatchHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [localStats, setLocalStats] = useState<LocalBomberStats>(() => readLocalBomberStats());
  const [unlockedEggs, setUnlockedEggs] = useState<string[]>(() => readUnlockedBomberEggs());

  const [lobbyOpen, setLobbyOpen] = useState<boolean>(false);
  const [lobbyMode, setLobbyMode] = useState<BomberLobbySheetMode>('create');

  const setStage = useCallback((nextStage: number) => {
    const clamped = Math.max(1, Math.min(11, Math.round(nextStage)));
    setStageState(clamped);
    const meta = BOMBER_STAGE_OPTIONS.find((s) => s.stage === clamped);
    if (meta) setMapId(meta.mapId);
  }, []);

  const secretStageUnlocked =
    unlockedEggs.length >= 4 ||
    unlockedEggs.includes('dont_press_red') ||
    localStats.campaignBestStage >= 11 ||
    badgeTapCount >= 7;

  const handleTapHeroBadge = useCallback(() => {
    const next = badgeTapCountRef.current + 1;
    badgeTapCountRef.current = next;
    setBadgeTapCount(next);
    if (next === 7) {
      const merged = saveUnlockedBomberEggs(['dont_press_red']);
      setUnlockedEggs(merged);
      setStatusNote({ text: t('minigame.bomber.secretStageUnlocked') });
    }
  }, [setStatusNote, t]);

  const fetchLeaderboardAndHistory = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setHistoryLoading(true);
    setLbError(null);
    try {
      const [lbRes, histRes] = await Promise.all([
        getBomberLeaderboard({
          filter: lbFilter,
          mode: lbMode,
          sort: lbSort,
          search: lbSearch,
          limit: 20,
          offset: 0,
          authToken,
          guestToken: effectiveGuestToken,
        }),
        getBomberHistory({
          limit: 8,
          authToken,
          guestToken: effectiveGuestToken,
        }).catch(() => [] as BomberMatchHistoryItem[]),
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
      const lbRes = await getBomberLeaderboard({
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
    setLocalStats(readLocalBomberStats());
    setUnlockedEggs(readUnlockedBomberEggs());
    void fetchLeaderboardAndHistory();
  }, [fetchLeaderboardAndHistory]);

  const handleScoreEvent = useCallback(
    (evt: MinigameScoreUpdatedEvent) => {
      const bomberMode: BomberGameMode =
        evt.mode === 'survival' || evt.mode === 'ai_battle' || evt.mode === 'online_pvp'
          ? evt.mode
          : 'campaign';
      const updated = recordLocalBomberResult({
        game: 'bomber',
        mode: bomberMode,
        stage: evt.stage,
        won: evt.won,
        isDraw: evt.isDraw,
        myRank: evt.myRank,
        score: evt.score ?? evt.myScore,
        eloDelta: evt.eloDelta ?? evt.myEloDelta,
        kills: evt.kills,
        monstersKilled: evt.monstersKilled,
        cratesBroken: evt.cratesBroken,
        powerupsCollected: evt.powerupsCollected,
        bossKilled: evt.bossKilled,
        easterEggsFound: evt.easterEggsFound,
        isOfflineLocal: evt.isOfflineLocal,
      });
      setLocalStats(updated);
      setUnlockedEggs(readUnlockedBomberEggs());
      void fetchLeaderboardAndHistory();
    },
    [fetchLeaderboardAndHistory],
  );

  const handleLaunchGame = useCallback(async () => {
    'background only';
    if (launching) return;
    if (mode === 'online_pvp') {
      setLobbyMode('create');
      setLobbyOpen(true);
      return;
    }
    setLaunching(true);
    setStatusNote(null);
    try {
      let currentGuest = guestProfile;
      if (!isLoggedIn && !currentGuest) {
        currentGuest = await ensureGuestSession();
        if (mountedRef.current) setGuestProfile(currentGuest);
      }
      const activeGuestToken = isLoggedIn ? null : currentGuest?.guestToken || null;
      let startedRoom: BomberRoomSummary | null = null;

      if (mode === 'ai_battle') {
        try {
          const created = await createBomberRoom(
            {
              mode: 'ai_battle',
              mapId,
              characterId,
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
              : await startBomberRoom(created.id, authToken, activeGuestToken, true);
        } catch {
          startedRoom = null;
        }
      }

      const stageMeta = BOMBER_STAGE_OPTIONS.find((s) => s.stage === stage);
      const effectiveMapId = mode === 'campaign' ? stageMeta?.mapId ?? mapId : mapId;

      const launchRes = await openBomberOverlay({
        mode,
        stage,
        mapId: effectiveMapId,
        characterId,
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
      } else if (mode === 'ai_battle' && !startedRoom) {
        setStatusNote({ text: t('minigame.bomber.offlineNote') });
      }
    } finally {
      if (mountedRef.current) setLaunching(false);
    }
  }, [
    launching,
    mode,
    guestProfile,
    isLoggedIn,
    mountedRef,
    setGuestProfile,
    mapId,
    characterId,
    maxPlayers,
    aiDifficulty,
    authToken,
    stage,
    selfPlayerId,
    selfDisplayName,
    locale,
    theme,
    themePreset,
    setStatusNote,
    t,
  ]);

  const handleLaunchOnlineRoom = useCallback(
    async (room: BomberRoomSummary) => {
      'background only';
      setLobbyOpen(false);
      const launchRes = await openBomberOverlay({
        mode: 'online_pvp',
        stage: 1,
        mapId: room.mapId,
        characterId,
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
      characterId,
      isLoggedIn,
      selfPlayerId,
      selfDisplayName,
      authToken,
      effectiveGuestToken,
      locale,
      theme,
      themePreset,
      mountedRef,
      setStatusNote,
      t,
    ],
  );

  return {
    mode,
    setMode,
    stage,
    setStage,
    freeStageMode,
    setFreeStageMode,
    secretStageUnlocked,
    handleTapHeroBadge,
    mapId,
    setMapId,
    characterId,
    setCharacterId,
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
    unlockedEggs,
    lobbyOpen,
    setLobbyOpen,
    lobbyMode,
    setLobbyMode,
    fetchLeaderboardAndHistory,
    loadMoreLeaderboard,
    handleClosedEvent,
    handleScoreEvent,
    handleLaunchGame,
    handleLaunchOnlineRoom,
  };
}
