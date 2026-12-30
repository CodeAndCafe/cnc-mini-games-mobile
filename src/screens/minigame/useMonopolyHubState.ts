import { useCallback, useEffect, useState, type MutableRefObject } from '@lynx-js/react';

import {
  MONOPOLY_RULE_PRESETS,
  createMonopolyRoom,
  ensureGuestSession,
  getMonopolyLeaderboard,
  openMonopolyOverlay,
  readLocalMonopolyStats,
  recordLocalMonopolyResult,
  startMonopolyRoom,
  type LocalMonopolyStats,
  type MiniGameGuestProfile,
  type MiniGameLeaderboardEntry,
  type MinigameScoreUpdatedEvent,
  type MonopolyBotDifficulty,
  type MonopolyLeaderboardFilter,
  type MonopolyLeaderboardRuleFilter,
  type MonopolyLeaderboardSort,
  type MonopolyRoomSummary,
  type MonopolyRuleMode,
  type MonopolyRulePresetId,
  type MonopolyRulesConfig,
  type MonopolyTokenId,
  type MonopolyTurnLimit,
} from '../../api/minigames';
import type { LanguageCode, ThemeMode, ThemePresetId } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import type { RoomLobbyMode } from './RoomLobbySheet';

export interface UseMonopolyHubStateParams {
  active: boolean;
  mountedRef: MutableRefObject<boolean>;
  isLoggedIn: boolean;
  authToken: string | null;
  avatarImageUrl?: string | null;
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

export function useMonopolyHubState(params: UseMonopolyHubStateParams) {
  const {
    active,
    mountedRef,
    isLoggedIn,
    authToken,
    avatarImageUrl,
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

  const [selectedToken, setSelectedToken] = useState<MonopolyTokenId>('nonla');
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [botDifficulty, setBotDifficulty] = useState<MonopolyBotDifficulty>('medium');
  const [ruleMode, setRuleMode] = useState<MonopolyRuleMode>('official');
  const [houseRules, setHouseRules] = useState<MonopolyRulesConfig>({
    ...MONOPOLY_RULE_PRESETS.classic_vn,
  });
  const [launching, setLaunching] = useState(false);

  const [lbFilter, setLbFilter] = useState<MonopolyLeaderboardFilter>('all');
  const [lbRuleMode, setLbRuleMode] = useState<MonopolyLeaderboardRuleFilter>('official');
  const [lbSort, setLbSort] = useState<MonopolyLeaderboardSort>('elo');
  const [lbEntries, setLbEntries] = useState<MiniGameLeaderboardEntry[]>([]);
  const [lbMyEntry, setLbMyEntry] = useState<MiniGameLeaderboardEntry | null>(null);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [localStats, setLocalStats] = useState<LocalMonopolyStats>(() => readLocalMonopolyStats());

  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [lobbyMode, setLobbyMode] = useState<RoomLobbyMode>('create');

  const activeRules: MonopolyRulesConfig =
    ruleMode === 'official' ? { ...MONOPOLY_RULE_PRESETS.official } : houseRules;

  const fetchLeaderboard = useCallback(async () => {
    'background only';
    setLbLoading(true);
    setLbError(null);
    try {
      const res = await getMonopolyLeaderboard({
        filter: lbFilter,
        ruleMode: lbRuleMode,
        sort: lbSort,
        limit: 25,
        authToken,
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
  }, [lbFilter, lbRuleMode, lbSort, authToken, effectiveGuestToken, mountedRef]);

  useEffect(() => {
    if (active) {
      void fetchLeaderboard();
    }
  }, [active, fetchLeaderboard]);

  const handleClosedEvent = useCallback(() => {
    setLocalStats(readLocalMonopolyStats());
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  const handleScoreEvent = useCallback(
    (evt: MinigameScoreUpdatedEvent) => {
      const updated = recordLocalMonopolyResult(evt);
      setLocalStats(updated);
      void fetchLeaderboard();
    },
    [fetchLeaderboard],
  );

  const handleApplyRulePreset = useCallback((presetId: MonopolyRulePresetId) => {
    if (presetId === 'official') {
      setRuleMode('official');
      return;
    }
    setRuleMode('house');
    setHouseRules({ ...MONOPOLY_RULE_PRESETS[presetId] });
  }, []);

  const handleToggleRuleFlag = useCallback(
    (
      key:
        | 'freeParkingPot'
        | 'doubleGoSalary'
        | 'incomeTaxChoice'
        | 'noRentInJail'
        | 'skipAuctionOnDecline'
        | 'vietnamQuickWin',
    ) => {
      setRuleMode('house');
      setHouseRules((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    [],
  );

  const handleSelectTurnLimit = useCallback((limit: MonopolyTurnLimit) => {
    setRuleMode('house');
    setHouseRules((prev) => ({ ...prev, turnLimit: limit }));
  }, []);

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
      let startedRoom: MonopolyRoomSummary | null = null;
      try {
        const created = await createMonopolyRoom(
          {
            mode: 'solo_ai',
            maxPlayers: playerCount,
            botCount: Math.max(1, playerCount - 1),
            botDifficulty,
            tokenId: selectedToken,
            rules: activeRules,
          },
          authToken,
          activeGuestToken,
        );
        startedRoom =
          created.status === 'playing' && created.gameState
            ? created
            : await startMonopolyRoom(created.id, authToken, activeGuestToken, true);
      } catch {
        startedRoom = null;
      }

      const launchRes = await openMonopolyOverlay({
        mode: 'solo_ai',
        ...(startedRoom ? { roomId: startedRoom.id, roomCode: startedRoom.code } : {}),
        authToken,
        guestToken: activeGuestToken,
        playerType: isLoggedIn ? 'user' : 'guest',
        playerId: selfPlayerId,
        playerName: selfDisplayName,
        avatarUrl: isLoggedIn ? avatarImageUrl ?? null : null,
        avatarSeed: isLoggedIn ? null : currentGuest?.avatarSeed ?? null,
        tokenId: selectedToken,
        maxPlayers: playerCount,
        botDifficulty,
        rules: activeRules,
        locale,
        theme,
        themePreset,
        initialGameState: startedRoom?.gameState ?? null,
      });

      if (!mountedRef.current) return;
      if (!launchRes.ok) {
        setStatusNote({ text: t('minigame.overlayUnavailable'), isError: true });
      } else if (!startedRoom) {
        setStatusNote({ text: t('minigame.offlineFallbackNote') });
      }
    } finally {
      if (mountedRef.current) setLaunching(false);
    }
  }, [
    launching,
    guestProfile,
    isLoggedIn,
    authToken,
    avatarImageUrl,
    playerCount,
    botDifficulty,
    selectedToken,
    activeRules,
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
    async (room: MonopolyRoomSummary) => {
      'background only';
      setLobbyOpen(false);
      const launchRes = await openMonopolyOverlay({
        mode: room.mode,
        roomId: room.id,
        roomCode: room.code,
        authToken,
        guestToken: effectiveGuestToken,
        playerType: isLoggedIn ? 'user' : 'guest',
        playerId: selfPlayerId,
        playerName: selfDisplayName,
        avatarUrl: isLoggedIn ? avatarImageUrl ?? null : null,
        avatarSeed: isLoggedIn ? null : guestProfile?.avatarSeed ?? null,
        tokenId: selectedToken,
        maxPlayers: room.maxPlayers,
        botDifficulty: room.botDifficulty,
        rules: room.rules,
        locale,
        theme,
        themePreset,
        initialGameState: room.gameState,
      });
      if (!launchRes.ok && mountedRef.current) {
        setStatusNote({ text: t('minigame.overlayUnavailable'), isError: true });
      }
    },
    [
      authToken,
      isLoggedIn,
      avatarImageUrl,
      effectiveGuestToken,
      selfPlayerId,
      selfDisplayName,
      guestProfile?.avatarSeed,
      selectedToken,
      locale,
      theme,
      themePreset,
      t,
      mountedRef,
      setStatusNote,
    ],
  );

  return {
    selectedToken,
    setSelectedToken,
    playerCount,
    setPlayerCount,
    botDifficulty,
    setBotDifficulty,
    ruleMode,
    setRuleMode,
    activeRules,
    launching,
    lbFilter,
    setLbFilter,
    lbRuleMode,
    setLbRuleMode,
    lbSort,
    setLbSort,
    lbEntries,
    lbMyEntry,
    lbLoading,
    lbError,
    localStats,
    lobbyOpen,
    setLobbyOpen,
    lobbyMode,
    setLobbyMode,
    fetchLeaderboard,
    handleClosedEvent,
    handleScoreEvent,
    handleApplyRulePreset,
    handleToggleRuleFlag,
    handleSelectTurnLimit,
    handlePlaySoloAi,
    handleLaunchOnlineRoom,
  };
}
