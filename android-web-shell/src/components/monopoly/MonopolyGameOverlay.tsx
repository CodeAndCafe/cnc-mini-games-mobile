import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from 'react';
import { acquireArcadeAudio } from '../../lib/arcadeAudio';
import { verifyMonopolyResult, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import { PRESET_CANVAS } from '../../shell/themeSurface';
import { OWNABLE_TILE_INDICES, PLAYER_COLORS } from './boardData';
import { MobileBoardCanvas } from './MobileBoardCanvas';
import {
  OnlineHttpError,
  computeBotAction,
  extractRoomSnapshotFromJson,
  fetchOnlineRoomSnapshot,
  getNeededActorIdForBotStep,
  postOnlineLeaveRoom,
  postOnlineRematch,
  postOnlineRoomActionSnapshot,
  postOnlineStepAiSnapshot,
  subscribeOnlineRoomStream,
} from './MonopolyAiAndOnline';
import {
  applyMonopolyAction,
  buildSoloBotRoster,
  createLocalMonopolyGame,
  getCurrentPlayer,
  getPlayerById,
} from './MonopolyEngine';
import {
  PlayerWealthChip,
  readPersistedCameraMode,
  savePersistedCameraMode,
  type BoardCameraMode,
} from './MonopolyHudComponents';
import {
  MonopolyActionDock,
  MonopolyBoardToolbar,
  MonopolyOverlayHeader,
} from './MonopolyOverlayChrome';
import { MonopolyOverlayModals } from './MonopolyOverlayModals';
import {
  cycleGameSpeed,
  getPacingTimings,
  readPersistedGameSpeed,
  savePersistedGameSpeed,
} from './monopolyPacing';
import { getEventMessage, getMonopolyStrings } from './monopolyStrings';
import type {
  ActionPayload,
  GameSpeed,
  MonopolyGameState,
  MonopolyLaunchConfig,
  MonopolyScoreReport,
} from './monopolyTypes';
import { useMonopolySequenceLock } from './useMonopolySequenceLock';
import './MonopolyOverlay.css';
import './MonopolyEnhancements.css';

const MobileBoardWebGL3D = lazy(
  () => import(/* webpackChunkName: "monopoly-3d" */ './board3d/MobileBoardWebGL3D'),
);

export type { BoardCameraMode };

export interface MonopolyGameOverlayProps {
  config: MonopolyLaunchConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: MonopolyScoreReport) => void;
  onClose: () => void;
}

function createInitialGame(config: MonopolyLaunchConfig): {
  state: MonopolyGameState;
  isOnline: boolean;
  verifiedResult: unknown;
} {
  const snap = extractRoomSnapshotFromJson(config.initialGameState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      verifiedResult: snap.verifiedResult ?? null,
    };
  }
  const roster = buildSoloBotRoster({
    playerId: config.playerId,
    playerType: config.playerType,
    playerName: config.playerName,
    tokenId: config.tokenId,
    maxPlayers: config.maxPlayers,
    botDifficulty: config.botDifficulty,
    avatarUrl: config.avatarUrl,
    avatarSeed: config.avatarSeed,
  });
  return {
    state: createLocalMonopolyGame({
      mode: config.mode,
      roomCode: config.roomCode ?? 'LOCAL',
      botDifficulty: config.botDifficulty,
      rules: config.rules,
      players: roster,
    }),
    isOnline: false,
    verifiedResult: null,
  };
}

export function MonopolyGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: MonopolyGameOverlayProps) {
  const initial = useMemo(() => createInitialGame(config), [config]);
  const [gameState, setGameState] = useState<MonopolyGameState>(initial.state);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(config.roomCode);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [rematchPending, setRematchPending] = useState<boolean>(false);
  const [waitingRematch, setWaitingRematch] = useState<{
    roomId: string;
    roomCode?: string;
  } | null>(null);
  const [serverVerifiedResult, setServerVerifiedResult] = useState<unknown>(initial.verifiedResult);
  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [jailModalDismissed, setJailModalDismissed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [gameSpeed, setGameSpeed] = useState<GameSpeed>(readPersistedGameSpeed);
  const [cameraMode, setCameraMode] = useState<BoardCameraMode>(readPersistedCameraMode);
  const [zoomed, setZoomed] = useState(false);
  const [reset3dSignal, setReset3dSignal] = useState(0);
  const [busyAction, setBusyAction] = useState(false);

  const activeConfig = useMemo<MonopolyLaunchConfig>(
    () => ({
      ...config,
      roomId: activeRoomId,
      roomCode: activeRoomCode,
    }),
    [config, activeRoomId, activeRoomCode],
  );

  // Acquire shared arcade Web Audio lifecycle
  useEffect(() => acquireArcadeAudio(), []);

  const scoreReportedRef = useRef<string | null>(null);
  const gameIdRef = useRef<string>(initial.state.gameId);
  gameIdRef.current = gameState.gameId;
  const str = getMonopolyStrings(config.locale);
  const timings = getPacingTimings(gameSpeed);

  const {
    isRollingDice,
    diceRollNonce,
    isSequenceLocked,
    isCardRouletting,
    cardSpotlight,
    cardMoodBurst,
    cardRevealEnteredAtMs,
    triggerDiceSpin,
    handleCardStageChange,
    resetSequenceState,
  } = useMonopolySequenceLock(gameState, gameSpeed, muted);

  const resetOverlayUiForMatch = useCallback(
    (nextState: MonopolyGameState, nextVerifiedResult: unknown = null) => {
      setBusyAction(false);
      setSelectedTile(null);
      setPortfolioOpen(false);
      setTradeOpen(false);
      setLogOpen(false);
      setLeaveConfirmOpen(false);
      setJailModalDismissed(false);
      setServerVerifiedResult(nextVerifiedResult);
      scoreReportedRef.current = null;
      resetSequenceState(nextState);
    },
    [resetSequenceState],
  );

  useEffect(() => {
    setGameState(initial.state);
    setIsOnline(initial.isOnline);
    setActiveRoomId(config.roomId);
    setActiveRoomCode(config.roomCode);
    setWaitingRematch(null);
    setRematchPending(false);
    resetOverlayUiForMatch(initial.state, initial.verifiedResult);
  }, [initial, config.roomId, config.roomCode, resetOverlayUiForMatch]);

  // Reset jail modal dismissal whenever turn or phase transitions into jail_decision
  useEffect(() => {
    if (gameState.phase === 'jail_decision') {
      setJailModalDismissed(false);
    }
  }, [gameState.phase, gameState.turnNumber]);

  const handleCycleSpeed = useCallback(() => {
    setGameSpeed((prev) => {
      const next = cycleGameSpeed(prev);
      savePersistedGameSpeed(next);
      return next;
    });
  }, []);

  const handleSelectCameraMode = useCallback((nextMode: BoardCameraMode) => {
    setCameraMode(nextMode);
    savePersistedCameraMode(nextMode);
    if (nextMode === '3d') {
      setZoomed(false);
    }
  }, []);

  // Strict local player resolution (NEVER blindly fall back to players[0]!)
  const localPlayerId = useMemo<string | null>(() => {
    const byId = gameState.players.find(
      (p) => p.id === config.playerId || (p.playerId && p.playerId === config.playerId),
    );
    if (byId) return byId.id;
    const byTypeAndName = gameState.players.find(
      (p) => p.playerType === config.playerType && p.displayName === config.playerName,
    );
    if (byTypeAndName) return byTypeAndName.id;
    const nonBot = gameState.players.find((p) => p.playerType !== 'bot');
    return nonBot?.id ?? null;
  }, [gameState.players, config.playerId, config.playerType, config.playerName]);
  const modalLocalPlayerId = localPlayerId ?? '';

  // Precompute owned property count per player ONCE per render instead of filtering 4x
  const ownedCountByPlayer = useMemo(() => {
    const counts = new Map<string, number>();
    for (let i = 0; i < OWNABLE_TILE_INDICES.length; i += 1) {
      const ownerId = gameState.properties[OWNABLE_TILE_INDICES[i]]?.ownerId;
      if (ownerId) {
        counts.set(ownerId, (counts.get(ownerId) ?? 0) + 1);
      }
    }
    return counts;
  }, [gameState.properties]);

  // Online SSE stream subscription when connected to live backend room (including `event: rematch`)
  useEffect(() => {
    if (!isOnline || !activeConfig.roomId) return;
    return subscribeOnlineRoomStream(activeConfig, {
      onState: (next, meta) => {
        if (meta?.roomCode) setActiveRoomCode(meta.roomCode);
        setWaitingRematch(null);
        if (next.gameId !== gameIdRef.current) {
          resetOverlayUiForMatch(next, meta?.verifiedResult ?? null);
          setRematchKey((k) => k + 1);
          setGameState(next);
          return;
        }
        if (meta?.verifiedResult !== undefined) {
          setServerVerifiedResult(meta.verifiedResult);
        }
        setGameState((prev) => (next.version >= prev.version ? next : prev));
      },
      onWaitingRoom: (snap) => {
        setWaitingRematch({
          roomId: snap.roomId ?? activeConfig.roomId ?? '',
          roomCode: snap.roomCode ?? activeConfig.roomCode,
        });
      },
      onRematch: (payload) => {
        if (!payload.rematchRoomId) return;
        const nextSnap = payload.room;
        if (
          nextSnap.status === 'playing' &&
          nextSnap.gameState &&
          nextSnap.gameState.phase !== 'game_over' &&
          nextSnap.gameState.gameId !== gameIdRef.current
        ) {
          setActiveRoomId(payload.rematchRoomId);
          if (nextSnap.roomCode) setActiveRoomCode(nextSnap.roomCode);
          setWaitingRematch(null);
          resetOverlayUiForMatch(nextSnap.gameState, nextSnap.verifiedResult ?? null);
          setRematchKey((k) => k + 1);
          setGameState(nextSnap.gameState);
        } else if (nextSnap.status === 'waiting') {
          setActiveRoomId(payload.rematchRoomId);
          if (nextSnap.roomCode) setActiveRoomCode(nextSnap.roomCode);
          setWaitingRematch({
            roomId: payload.rematchRoomId,
            roomCode: nextSnap.roomCode,
          });
        }
      },
    });
  }, [isOnline, activeConfig, resetOverlayUiForMatch]);

  // Deterministic result verification & deduplicated score emission (gated on !isSequenceLocked)
  const verifiedResult = useMemo<GameResultEnvelope | null>(() => {
    if (gameState.phase !== 'game_over') return null;
    return verifyMonopolyResult(gameState, {
      localActorId: localPlayerId,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [gameState, localPlayerId, isOnline, rematchKey, serverVerifiedResult]);

  useEffect(() => {
    if (
      gameState.phase !== 'game_over' ||
      isSequenceLocked ||
      !verifiedResult ||
      scoreReportedRef.current === verifiedResult.dedupeKey
    ) {
      return;
    }
    scoreReportedRef.current = verifiedResult.dedupeKey;
    const myRow = localPlayerId
      ? gameState.standings.find((s) => s.playerId === localPlayerId)
      : undefined;
    const myVerifiedRow = localPlayerId
      ? verifiedResult.standings.find((s) => s.playerId === localPlayerId)
      : undefined;
    onScoreUpdated?.({
      winnerId: gameState.winnerId ?? undefined,
      myScore: myVerifiedRow?.score ?? myRow?.score ?? 0,
      myNetWorth: myRow?.netWorth ?? 0,
      myEloDelta: myVerifiedRow?.eloDelta ?? myRow?.eloDelta ?? 0,
      won: verifiedResult.outcome === 'win',
      ruleMode: gameState.ruleMode,
      mode: gameState.mode,
      isOfflineLocal: !isOnline,
      verifiedResult,
      dedupeKey: verifiedResult.dedupeKey,
    });
  }, [gameState, isSequenceLocked, localPlayerId, isOnline, verifiedResult, onScoreUpdated]);

  const dispatchAction = useCallback(
    async (action: ActionPayload) => {
      if (busyAction) return;
      if (
        action.type === 'roll_dice' ||
        action.type === 'roll_jail_doubles' ||
        action.type === 'roll_utility_dice'
      ) {
        triggerDiceSpin();
      }

      if (isOnline && activeConfig.roomId) {
        setBusyAction(true);
        try {
          const snap = await postOnlineRoomActionSnapshot(activeConfig, action);
          if (snap?.verifiedResult !== undefined) {
            setServerVerifiedResult(snap.verifiedResult);
          }
          if (snap?.gameState) {
            setGameState(snap.gameState);
            return;
          }
        } catch (err) {
          // NEVER detach online room on 4xx rejected actions; resync authoritative server state instead
          if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
            void fetchOnlineRoomSnapshot(activeConfig)
              .then((fresh) => {
                if (fresh?.verifiedResult !== undefined) {
                  setServerVerifiedResult(fresh.verifiedResult);
                }
                if (fresh?.gameState) setGameState(fresh.gameState);
              })
              .catch(() => {});
            return;
          }
          setIsOnline(false);
        } finally {
          setBusyAction(false);
        }
      }

      if (!localPlayerId) return;
      setGameState((prev) => {
        const res = applyMonopolyAction(prev, localPlayerId, action);
        return res.ok ? res.state : prev;
      });
    },
    [busyAction, isOnline, activeConfig, localPlayerId, triggerDiceSpin],
  );

  // Automated relaxed Bot AI turn execution (NEVER fires while dice/hop/glow/roulette is animating!)
  const pendingBotId = getNeededActorIdForBotStep(gameState);
  useEffect(() => {
    if (
      !pendingBotId ||
      gameState.phase === 'game_over' ||
      isRollingDice ||
      isSequenceLocked ||
      isCardRouletting
    ) {
      return;
    }
    let delayMs = timings.botNormalDelayMs;
    if (gameState.phase === 'card_reveal') {
      const elapsed = Math.max(0, performance.now() - cardRevealEnteredAtMs);
      delayMs = Math.max(timings.botCardPostRevealMs, timings.botCardRevealMinMs - elapsed);
    } else if (
      gameState.phase === 'auction' ||
      gameState.phase === 'jail_entry_confirm' ||
      gameState.phase === 'jail_decision' ||
      gameState.phase === 'tax_choice' ||
      gameState.phase === 'utility_card_roll'
    ) {
      delayMs = timings.botConfirmDelayMs;
    }

    const timer = window.setTimeout(() => {
      if (isOnline && activeConfig.roomId) {
        void postOnlineStepAiSnapshot(activeConfig)
          .then((snap) => {
            if (snap?.verifiedResult !== undefined) {
              setServerVerifiedResult(snap.verifiedResult);
            }
            if (snap?.gameState) setGameState(snap.gameState);
          })
          .catch((err) => {
            if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
              void fetchOnlineRoomSnapshot(activeConfig)
                .then((fresh) => {
                  if (fresh?.verifiedResult !== undefined) {
                    setServerVerifiedResult(fresh.verifiedResult);
                  }
                  if (fresh?.gameState) setGameState(fresh.gameState);
                })
                .catch(() => {});
              return;
            }
            setIsOnline(false);
          });
        return;
      }

      const botAction = computeBotAction(gameState, pendingBotId);
      if (!botAction) return;
      if (
        botAction.type === 'roll_dice' ||
        botAction.type === 'roll_jail_doubles' ||
        botAction.type === 'roll_utility_dice'
      ) {
        triggerDiceSpin();
      }
      setGameState((prev) => {
        const res = applyMonopolyAction(prev, pendingBotId, botAction);
        return res.ok ? res.state : prev;
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    pendingBotId,
    gameState,
    isOnline,
    activeConfig,
    isRollingDice,
    isSequenceLocked,
    isCardRouletting,
    cardRevealEnteredAtMs,
    timings,
    triggerDiceSpin,
  ]);

  // Auto-open Sổ Đỏ buy sheet AFTER Sequence Lock finishes (dice settle + token hop!)
  useEffect(() => {
    if (isSequenceLocked) return;
    const cur = getCurrentPlayer(gameState);
    if (
      gameState.phase === 'buy_decision' &&
      cur?.id === localPlayerId &&
      gameState.pendingBuyTileIndex !== null
    ) {
      setSelectedTile(gameState.pendingBuyTileIndex);
    }
  }, [
    isSequenceLocked,
    gameState.phase,
    gameState.pendingBuyTileIndex,
    gameState.currentPlayerIndex,
    gameState.players,
    localPlayerId,
  ]);

  const handleExitOverlay = useCallback(() => {
    if (isOnline && activeConfig.roomId) {
      void postOnlineLeaveRoom(activeConfig);
    }
    onClose();
  }, [isOnline, activeConfig, onClose]);

  // Register Android hardware Back button handler
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (leaveConfirmOpen) {
        setLeaveConfirmOpen(false);
        return true;
      }
      if (selectedTile !== null) {
        setSelectedTile(null);
        return true;
      }
      if (portfolioOpen) {
        setPortfolioOpen(false);
        return true;
      }
      if (tradeOpen) {
        setTradeOpen(false);
        return true;
      }
      if (logOpen) {
        setLogOpen(false);
        return true;
      }
      if (gameState.phase === 'jail_decision' && !jailModalDismissed && getCurrentPlayer(gameState)?.id === localPlayerId) {
        setJailModalDismissed(true);
        return true;
      }
      if (gameState.phase === 'game_over' || waitingRematch) {
        handleExitOverlay();
        return true;
      }
      setLeaveConfirmOpen(true);
      return true;
    };
    return () => {
      if (backHandlerRef.current) backHandlerRef.current = null;
    };
  }, [
    backHandlerRef,
    leaveConfirmOpen,
    selectedTile,
    portfolioOpen,
    tradeOpen,
    logOpen,
    jailModalDismissed,
    localPlayerId,
    gameState,
    waitingRematch,
    handleExitOverlay,
  ]);

  const handlePlayAgain = useCallback(async () => {
    if (rematchPending) return;
    if (isOnline && activeConfig.roomId) {
      setRematchPending(true);
      try {
        const res = await postOnlineRematch(activeConfig);
        if (res?.rematchRoomId) {
          setActiveRoomId(res.rematchRoomId);
          if (res.room.roomCode) setActiveRoomCode(res.room.roomCode);
          if (res.room.status === 'waiting' || !res.room.gameState) {
            setWaitingRematch({
              roomId: res.rematchRoomId,
              roomCode: res.room.roomCode,
            });
            resetOverlayUiForMatch(gameState, null);
            setRematchKey((k) => k + 1);
            return;
          }
          setWaitingRematch(null);
          resetOverlayUiForMatch(res.room.gameState, res.room.verifiedResult ?? null);
          setRematchKey((k) => k + 1);
          setGameState(res.room.gameState);
          return;
        }
      } catch (err) {
        if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
          void fetchOnlineRoomSnapshot(activeConfig)
            .then((fresh) => {
              if (fresh?.verifiedResult !== undefined) {
                setServerVerifiedResult(fresh.verifiedResult);
              }
              if (fresh?.gameState) setGameState(fresh.gameState);
            })
            .catch(() => {});
          return;
        }
        setIsOnline(false);
      } finally {
        setRematchPending(false);
      }
    }

    const fresh = createInitialGame({ ...config, initialGameState: null, roomId: undefined });
    setIsOnline(false);
    setActiveRoomId(undefined);
    setActiveRoomCode(undefined);
    setWaitingRematch(null);
    resetOverlayUiForMatch(fresh.state, null);
    setRematchKey((k) => k + 1);
    setGameState(fresh.state);
  }, [rematchPending, isOnline, activeConfig, config, gameState, resetOverlayUiForMatch]);

  const handleQuickRoll = useCallback(() => {
    void dispatchAction({ type: 'roll_dice' });
  }, [dispatchAction]);

  const handleModalAction = useCallback(
    (a: ActionPayload) => {
      void dispatchAction(a);
    },
    [dispatchAction],
  );

  const handleCloseDeed = useCallback(() => setSelectedTile(null), []);
  const handleClosePortfolio = useCallback(() => setPortfolioOpen(false), []);
  const handleCloseTrade = useCallback(() => setTradeOpen(false), []);
  const handleOpenPortfolio = useCallback(() => setPortfolioOpen(true), []);
  const handleCancelLeave = useCallback(() => setLeaveConfirmOpen(false), []);
  const handleDismissJail = useCallback(() => setJailModalDismissed(true), []);
  const handleAckCard = useCallback(() => {
    void dispatchAction({ type: 'acknowledge_card' });
  }, [dispatchAction]);

  const curPlayer = getCurrentPlayer(gameState);
  const isMyTurn = Boolean(localPlayerId) && curPlayer?.id === localPlayerId;
  const canRollNow = isMyTurn && gameState.phase === 'pre_roll' && !busyAction && !isSequenceLocked;
  const canBuyCurrent =
    !isSequenceLocked &&
    isMyTurn &&
    gameState.phase === 'buy_decision' &&
    gameState.pendingBuyTileIndex !== null &&
    selectedTile === gameState.pendingBuyTileIndex;

  const palette = PRESET_CANVAS[config.themePreset] ?? PRESET_CANVAS['apple-glass'];
  const rootStyle = {
    '--mp-safe-top': `${Math.max(0, safeAreaTop)}px`,
    '--mp-safe-bottom': `${Math.max(0, safeAreaBottom)}px`,
    '--mp-canvas-bg': config.theme === 'light' ? palette.light : palette.dark,
    '--mp-ink': config.theme === 'light' ? palette.fgLight : palette.fgDark,
  } as CSSProperties;

  const hideCardSpoiler =
    gameState.phase === 'card_reveal' && (isSequenceLocked || isCardRouletting);
  const cardSuspenseMsg =
    gameState.lastDrawnCard?.card.deck === 'community_chest'
      ? str.cardDrawingChest
      : str.cardDrawingChance;
  const latestEvent = gameState.events[gameState.events.length - 1];
  const latestTicker = hideCardSpoiler
    ? cardSuspenseMsg
    : getEventMessage(latestEvent, config.locale);
  const me = localPlayerId ? getPlayerById(gameState, localPlayerId) : undefined;

  const toolbarHint =
    cameraMode === '3d'
      ? str.hint3d
      : zoomed
        ? str.hintZoomed
        : cameraMode === '2.5d'
          ? str.hint25d
          : str.hint2d;

  // Conditional active modal gates so closed modals mount ZERO hooks & obey Sequence Lock!
  const showCardModal =
    !isSequenceLocked && gameState.phase === 'card_reveal' && Boolean(gameState.lastDrawnCard);
  const showUtilityRollModal =
    !isSequenceLocked && gameState.phase === 'utility_card_roll' && isMyTurn;
  const showJailEntryConfirmModal =
    !isSequenceLocked &&
    Boolean(localPlayerId) &&
    gameState.phase === 'jail_entry_confirm' &&
    gameState.pendingJailEntry?.playerId === localPlayerId;
  const showTaxChoiceModal =
    !isSequenceLocked &&
    Boolean(localPlayerId) &&
    gameState.phase === 'tax_choice' &&
    gameState.pendingTaxChoice?.playerId === localPlayerId;
  const showAuctionModal =
    !isSequenceLocked && gameState.phase === 'auction' && Boolean(gameState.activeAuction);
  const showJailModal =
    !isSequenceLocked &&
    !jailModalDismissed &&
    gameState.phase === 'jail_decision' &&
    isMyTurn;
  const showLiquidationModal =
    !isSequenceLocked &&
    !portfolioOpen &&
    !tradeOpen &&
    Boolean(localPlayerId) &&
    ((gameState.phase === 'debt_resolution' &&
      gameState.pendingDebt?.debtorId === localPlayerId) ||
      (gameState.phase === 'mortgage_transfer' &&
        gameState.pendingMortgageTransfers[0]?.playerId === localPlayerId));
  const showIncomingTrade =
    Boolean(localPlayerId) &&
    gameState.phase === 'trade_pending' &&
    Boolean(gameState.activeTrade) &&
    (gameState.activeTrade!.toPlayerId === localPlayerId ||
      gameState.activeTrade!.fromPlayerId === localPlayerId);
  const showTradeModal = tradeOpen || showIncomingTrade;
  const showVictoryModal =
    gameState.phase === 'game_over' && !isSequenceLocked && !waitingRematch;
  const boardPaused = showVictoryModal || Boolean(waitingRematch);

  const speedLabel =
    gameSpeed === 'relaxed'
      ? str.speedSlow
      : gameSpeed === 'fast'
        ? str.speedFast
        : str.speedNormal;
  const tradeDisabled =
    gameState.phase === 'auction' ||
    gameState.phase === 'card_reveal' ||
    gameState.phase === 'utility_card_roll' ||
    gameState.phase === 'jail_entry_confirm' ||
    gameState.phase === 'tax_choice';

  return (
    <div
      className={[
        'mp-overlay',
        'monopoly-overlay',
        config.theme === 'light' ? 'mp-overlay--light' : 'mp-overlay--dark',
        containerMode === 'contained' ? 'mp-overlay--contained' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={rootStyle}
      role="dialog"
      aria-modal="true"
      aria-label={str.gameTitle}
    >
      <MonopolyOverlayHeader
        str={str}
        turnNumber={gameState.turnNumber}
        isOnline={isOnline}
        roomCode={activeRoomCode || gameState.roomCode}
        ruleMode={gameState.ruleMode}
        gameSpeed={gameSpeed}
        speedLabel={speedLabel}
        muted={muted}
        isGameOverOrWaiting={gameState.phase === 'game_over' || Boolean(waitingRematch)}
        onExitClick={() =>
          gameState.phase === 'game_over' || waitingRematch
            ? handleExitOverlay()
            : setLeaveConfirmOpen(true)
        }
        onCycleSpeed={handleCycleSpeed}
        onToggleMute={() => setMuted((prev) => !prev)}
        onToggleLog={() => setLogOpen((prev) => !prev)}
      />

      {/* Player Wealth Strip with Rolling Cash Counters, GOOJF Badges & Delta Pills */}
      <div className="mp-players-strip">
        {gameState.players.map((p, idx) => (
          <PlayerWealthChip
            key={p.id}
            player={p}
            color={PLAYER_COLORS[idx % PLAYER_COLORS.length]}
            isTurn={idx === gameState.currentPlayerIndex && gameState.phase !== 'game_over'}
            propCount={ownedCountByPlayer.get(p.id) ?? 0}
            inJailSuffix={str.inJailSuffix}
            bankruptLabel={str.bankruptLabel}
            tilesUnit={str.tilesUnit}
            goojfLabel={str.goojfShortBadge}
          />
        ))}
      </div>

      {/* Live Event Ticker */}
      {latestTicker && (
        <div className="mp-ticker">
          <span className="mp-ticker-text">{latestTicker}</span>
        </div>
      )}

      {/* Main Interactive 40-Tile Tabletop Stage (3D | 2.5D | 2D) */}
      <main className="mp-board-stage">
        <MonopolyBoardToolbar
          toolbarHint={toolbarHint}
          cameraMode={cameraMode}
          zoomed={zoomed}
          str={str}
          onSelectCameraMode={handleSelectCameraMode}
          onReset3d={() => setReset3dSignal((s) => s + 1)}
          onToggleZoom={() => setZoomed((prev) => !prev)}
        />

        {cameraMode === '3d' ? (
          <Suspense
            fallback={
              <div className="mp-board-viewport mp-board-viewport--loading">
                <span className="mp-3d-loading-pill">{str.loading3d}</span>
              </div>
            }
          >
            <MobileBoardWebGL3D
              state={gameState}
              locale={config.locale}
              theme={config.theme}
              selectedTileIndex={selectedTile}
              onSelectTile={setSelectedTile}
              isRollingDice={isRollingDice}
              diceRollNonce={diceRollNonce}
              gameSpeed={gameSpeed}
              cardSpotlight={cardSpotlight}
              cardMoodBurst={cardMoodBurst}
              canQuickRoll={canRollNow}
              onQuickRoll={handleQuickRoll}
              resetSignal={reset3dSignal}
              rematchKey={rematchKey}
              paused={boardPaused}
            />
          </Suspense>
        ) : (
          <MobileBoardCanvas
            state={gameState}
            locale={config.locale}
            selectedTileIndex={selectedTile}
            onSelectTile={setSelectedTile}
            isRollingDice={isRollingDice}
            diceRollNonce={diceRollNonce}
            gameSpeed={gameSpeed}
            cardSpotlight={cardSpotlight}
            cardMoodBurst={cardMoodBurst}
            canQuickRoll={canRollNow}
            onQuickRoll={handleQuickRoll}
            perspective25d={cameraMode === '2.5d'}
            zoomed={zoomed}
            rematchKey={rematchKey}
            paused={boardPaused}
            onZoomedChange={setZoomed}
          />
        )}
      </main>

      <MonopolyActionDock
        str={str}
        locale={config.locale}
        gameState={gameState}
        curPlayer={curPlayer}
        me={me}
        isMyTurn={isMyTurn}
        canRollNow={canRollNow}
        isSequenceLocked={isSequenceLocked}
        jailModalDismissed={jailModalDismissed}
        tradeDisabled={tradeDisabled}
        onQuickRoll={handleQuickRoll}
        onReopenJailModal={() => setJailModalDismissed(false)}
        onDispatchAction={handleModalAction}
        onClearSelectedTile={handleCloseDeed}
        onOpenPortfolio={handleOpenPortfolio}
        onOpenTrade={() => setTradeOpen(true)}
        onSelectCurrentTile={() => setSelectedTile(me?.position ?? 0)}
      />

      <MonopolyOverlayModals
        gameState={gameState}
        locale={config.locale}
        str={str}
        localPlayerId={localPlayerId}
        modalLocalPlayerId={modalLocalPlayerId}
        selectedTile={selectedTile}
        canBuyCurrent={canBuyCurrent}
        gameSpeed={gameSpeed}
        muted={muted}
        logOpen={logOpen}
        hideCardSpoiler={hideCardSpoiler}
        cardSuspenseMsg={cardSuspenseMsg}
        latestEventSeq={latestEvent?.seq}
        showCardModal={showCardModal}
        showUtilityRollModal={showUtilityRollModal}
        showJailEntryConfirmModal={showJailEntryConfirmModal}
        showTaxChoiceModal={showTaxChoiceModal}
        showAuctionModal={showAuctionModal}
        showJailModal={showJailModal}
        showLiquidationModal={showLiquidationModal}
        portfolioOpen={portfolioOpen}
        tradeOpen={tradeOpen}
        showTradeModal={showTradeModal}
        waitingRematch={waitingRematch}
        showVictoryModal={showVictoryModal}
        leaveConfirmOpen={leaveConfirmOpen}
        verifiedResult={verifiedResult}
        rematchPending={rematchPending}
        onAction={handleModalAction}
        onCloseLog={() => setLogOpen(false)}
        onCloseDeed={handleCloseDeed}
        onAckCard={handleAckCard}
        onCardStageChange={handleCardStageChange}
        onDismissJail={handleDismissJail}
        onOpenPortfolio={handleOpenPortfolio}
        onClosePortfolio={handleClosePortfolio}
        onCloseTrade={handleCloseTrade}
        onPlayAgain={() => {
          void handlePlayAgain();
        }}
        onExitOverlay={handleExitOverlay}
        onCancelLeave={handleCancelLeave}
      />
    </div>
  );
}

export default MonopolyGameOverlay;
