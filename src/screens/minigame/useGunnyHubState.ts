import { useCallback, useEffect, useState, type MutableRefObject } from '@lynx-js/react';

import {
  GUNNY_BOSS_OPTIONS,
  GUNNY_PVP_FORMAT_OPTIONS,
  createGunnyRoom,
  getGunnyHistory,
  getGunnyLeaderboard,
  openGunnyOverlay,
  readLocalGunnyStats,
  recordLocalGunnyResult,
  startGunnyRoom,
  type GunnyAvatarId,
  type GunnyBossId,
  type GunnyBotDifficulty,
  type GunnyGameMode,
  type GunnyLeaderboardEntry,
  type GunnyLeaderboardFilter,
  type GunnyLeaderboardModeFilter,
  type GunnyLeaderboardSort,
  type GunnyMapId,
  type GunnyMatchHistoryItem,
  type GunnyPveMode,
  type GunnyPvpFormat,
  type GunnyPvpFormatOption,
  type GunnyRoomSummary,
  type GunnyWeaponId,
  type LocalGunnyStats,
} from '../../api/gunnyMinigame';
import {
  ensureGuestSession,
  type MiniGameGuestProfile,
  type MinigameScoreUpdatedEvent,
} from '../../api/minigames';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import type { GunnyLobbySheetMode } from './GunnyLobbySheet';

export interface UseGunnyHubStateParams {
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

export function useGunnyHubState(params: UseGunnyHubStateParams) {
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

  const [mode, setMode] = useState<GunnyGameMode>('solo_pvp');
  const [weaponId, setWeaponId] = useState<GunnyWeaponId>('lugach');
  const [avatarId, setAvatarId] = useState<GunnyAvatarId>('knight');
  const [mapId, setMapId] = useState<GunnyMapId>('bridge');
  const [bossId, setBossId] = useState<GunnyBossId>('ant_queen');
  const [teamSize, setTeamSizeState] = useState<1 | 2>(1);
  const [pvpFormat, setPvpFormat] = useState<GunnyPvpFormat>('teams');
  const [pvpMaxPlayers, setPvpMaxPlayers] = useState<2 | 3 | 4>(2);
  const [pveSquadSize, setPveSquadSize] = useState<1 | 2 | 3 | 4>(2);
  const [pveMode, setPveMode] = useState<GunnyPveMode>('campaign');
  const [bossRushCount, setBossRushCount] = useState<3 | 5>(3);
  const [botDifficulty, setBotDifficulty] = useState<GunnyBotDifficulty>('medium');
  const [launching, setLaunching] = useState(false);

  const [lbFilter, setLbFilter] = useState<GunnyLeaderboardFilter>('all');
  const [lbMode, setLbMode] = useState<GunnyLeaderboardModeFilter>('all');
  const [lbSort, setLbSort] = useState<GunnyLeaderboardSort>('elo');
  const [lbSearch, setLbSearch] = useState<string>('');
  const [lbEntries, setLbEntries] = useState<GunnyLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<GunnyLeaderboardEntry | null>(null);
  const [lbTotal, setLbTotal] = useState<number>(0);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbLoadingMore, setLbLoadingMore] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [history, setHistory] = useState<GunnyMatchHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [localStats, setLocalStats] = useState<LocalGunnyStats>(() => readLocalGunnyStats());

  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [lobbyMode, setLobbyMode] = useState<GunnyLobbySheetMode>('create');

  const setTeamSize = useCallback((size: 1 | 2) => {
    setTeamSizeState(size);
    setPvpFormat('teams');
    setPvpMaxPlayers(size === 2 ? 4 : 2);
  }, []);

  const selectPvpPreset = useCallback((presetId: GunnyPvpFormatOption['id']) => {
    const preset = GUNNY_PVP_FORMAT_OPTIONS.find((opt) => opt.id === presetId);
    if (!preset) return;
    setPvpFormat(preset.pvpFormat);
    setPvpMaxPlayers(preset.maxPlayers);
    setTeamSizeState(preset.teamSize);
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setHistoryLoading(true);
    setLbError(null);
    try {
      const [res, histRes] = await Promise.all([
        getGunnyLeaderboard({
          filter: lbFilter,
          mode: lbMode,
          sort: lbSort,
          search: lbSearch,
          limit: 20,
          offset: 0,
          authToken,
          guestToken: effectiveGuestToken,
        }),
        getGunnyHistory({
          limit: 8,
          authToken,
          guestToken: effectiveGuestToken,
        }).catch(() => [] as GunnyMatchHistoryItem[]),
      ]);
      if (!mountedRef.current) return;
      setLbEntries(res.entries);
      setLbMyEntry(res.myEntry);
      setLbTotal(res.total);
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
      const res = await getGunnyLeaderboard({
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
        return [...prev, ...res.entries.filter((e) => !seen.has(`${e.playerType}:${e.playerId}`))];
      });
      setLbTotal(res.total);
      if (res.myEntry) setLbMyEntry(res.myEntry);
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
      void fetchLeaderboard();
    }
  }, [active, fetchLeaderboard]);

  const handleClosedEvent = useCallback(() => {
    setLocalStats(readLocalGunnyStats());
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  const handleScoreEvent = useCallback(
    (evt: MinigameScoreUpdatedEvent) => {
      const updated = recordLocalGunnyResult({
        game: 'gunny',
        won: evt.won,
        score: evt.score ?? evt.myScore,
        damageDealt: evt.damageDealt,
        pitKos: evt.pitKos,
        bossCleared: evt.bossCleared,
        eloDelta: evt.eloDelta ?? evt.myEloDelta,
      });
      setLocalStats(updated);
      void fetchLeaderboard();
    },
    [fetchLeaderboard],
  );

  const handleLaunchBattle = useCallback(async () => {
    'background only';
    if (mode === 'online_pvp') {
      setLobbyMode('create');
      setLobbyOpen(true);
      return;
    }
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
      const effectiveBossId: GunnyBossId = pveMode === 'boss_rush' ? 'ant_queen' : bossId;
      const effectiveMap: GunnyMapId =
        mode === 'boss_raid'
          ? (GUNNY_BOSS_OPTIONS.find((b) => b.id === effectiveBossId)?.mapId ?? mapId)
          : mapId;
      const effectiveMaxPlayers = (
        mode === 'boss_raid' ? pveSquadSize : pvpMaxPlayers
      ) as 1 | 2 | 3 | 4;
      const effectivePvpFormat: GunnyPvpFormat =
        mode === 'boss_raid' ? 'teams' : pvpFormat;
      const effectiveTeamSize: 1 | 2 =
        mode !== 'boss_raid' && effectivePvpFormat === 'teams' && effectiveMaxPlayers === 4 ? 2 : 1;
      const effectiveAllyBotCount = (
        mode === 'boss_raid'
          ? Math.max(0, effectiveMaxPlayers - 1)
          : effectiveTeamSize === 2
            ? 1
            : 0
      ) as 0 | 1 | 2 | 3;

      let startedRoom: GunnyRoomSummary | null = null;
      try {
        const created = await createGunnyRoom(
          {
            mode,
            mapId: effectiveMap,
            ...(mode === 'boss_raid'
              ? {
                  bossId: effectiveBossId,
                  pveMode,
                  allyBotCount: effectiveAllyBotCount,
                  ...(pveMode === 'boss_rush' ? { bossRushCount } : {}),
                }
              : { pvpFormat: effectivePvpFormat }),
            maxPlayers: effectiveMaxPlayers,
            botDifficulty,
            weaponId,
            avatarId,
          },
          authToken,
          activeGuestToken,
        );
        startedRoom =
          created.status === 'playing' && created.gameState
            ? created
            : await startGunnyRoom(created.id, authToken, activeGuestToken, { fillBots: true });
      } catch {
        startedRoom = null;
      }

      const launchRes = await openGunnyOverlay({
        mode,
        mapId: effectiveMap,
        ...(mode === 'boss_raid'
          ? {
              bossId: effectiveBossId,
              pveMode,
              ...(pveMode === 'boss_rush' ? { bossRushCount } : {}),
            }
          : { pvpFormat: effectivePvpFormat }),
        maxPlayers: effectiveMaxPlayers,
        allyBotCount: effectiveAllyBotCount,
        weaponId,
        avatarId,
        teamSize: effectiveTeamSize,
        botDifficulty,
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
        setStatusNote({ text: t('minigame.gunny.offlineNote') });
      }
    } finally {
      if (mountedRef.current) setLaunching(false);
    }
  }, [
    mode,
    launching,
    guestProfile,
    isLoggedIn,
    mountedRef,
    setGuestProfile,
    bossId,
    mapId,
    pvpFormat,
    pvpMaxPlayers,
    pveSquadSize,
    pveMode,
    bossRushCount,
    botDifficulty,
    weaponId,
    avatarId,
    authToken,
    selfDisplayName,
    selfPlayerId,
    locale,
    theme,
    themePreset,
    setStatusNote,
    t,
  ]);

  const handleLaunchOnlineRoom = useCallback(
    async (room: GunnyRoomSummary) => {
      'background only';
      setLobbyOpen(false);
      const roomMax = Math.max(1, Math.min(4, room.maxPlayers)) as 1 | 2 | 3 | 4;
      const roomPvpFormat: GunnyPvpFormat =
        room.mode === 'boss_raid' ? 'teams' : room.pvpFormat ?? (roomMax === 3 ? 'ffa' : 'teams');
      const launchRes = await openGunnyOverlay({
        mode: room.mode,
        mapId: room.mapId,
        ...(room.bossId ? { bossId: room.bossId } : {}),
        pvpFormat: roomPvpFormat,
        ...(room.mode === 'boss_raid'
          ? {
              pveMode: room.pveMode ?? 'campaign',
              bossRushCount: room.bossRushCount ?? 3,
            }
          : {}),
        maxPlayers: roomMax,
        allyBotCount:
          room.mode === 'boss_raid'
            ? (Math.max(0, roomMax - 1) as 0 | 1 | 2 | 3)
            : roomPvpFormat === 'teams' && roomMax === 4
              ? 1
              : 0,
        weaponId,
        avatarId,
        teamSize: room.mode !== 'boss_raid' && roomPvpFormat === 'teams' && roomMax >= 4 ? 2 : 1,
        botDifficulty: room.botDifficulty,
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
      weaponId,
      avatarId,
      selfDisplayName,
      isLoggedIn,
      authToken,
      effectiveGuestToken,
      selfPlayerId,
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
    weaponId,
    setWeaponId,
    avatarId,
    setAvatarId,
    mapId,
    setMapId,
    bossId,
    setBossId,
    teamSize,
    setTeamSize,
    pvpFormat,
    pvpMaxPlayers,
    selectPvpPreset,
    pveSquadSize,
    setPveSquadSize,
    pveMode,
    setPveMode,
    bossRushCount,
    setBossRushCount,
    botDifficulty,
    setBotDifficulty,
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
    fetchLeaderboard,
    loadMoreLeaderboard,
    handleClosedEvent,
    handleScoreEvent,
    handleLaunchBattle,
    handleLaunchOnlineRoom,
  };
}
