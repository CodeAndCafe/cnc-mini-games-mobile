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
import { extractRoomSnapshotFromJson, postOnlineLeaveRoom } from './MonopolyAiAndOnline';
import {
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
  MonopolyStatusBanners,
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
import { useMonopolyOnlineSync } from './useMonopolyOnlineSync';
import { useMonopolySequenceLock } from './useMonopolySequenceLock';
import './MonopolyOverlay.css';
import './MonopolyResponsive.css';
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

function buildOfflineLocalState(config: MonopolyLaunchConfig): MonopolyGameState {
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
  return createLocalMonopolyGame({
    mode: config.mode,
    roomCode: config.roomCode ?? 'LOCAL',
    botDifficulty: config.botDifficulty,
    rules: config.rules,
    players: roster,
  });
}

function createInitialGame(config: MonopolyLaunchConfig): {
  state: MonopolyGameState;
  isOnline: boolean;
  verifiedResult: unknown;
  myActorId: string | null;
  hostPlayerId: string | null;
} {
  const snap = extractRoomSnapshotFromJson(config.initialGameState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      verifiedResult: snap.verifiedResult ?? null,
      myActorId: snap.myActorId ?? null,
      hostPlayerId: snap.hostPlayerId ?? null,
    };
  }
  return {
    state: buildOfflineLocalState(config),
    isOnline: false,
    verifiedResult: null,
    myActorId: null,
    hostPlayerId: null,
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
  const str = useMemo(() => getMonopolyStrings(config.locale), [config.locale]);
  const timings = useMemo(() => getPacingTimings(gameSpeed), [gameSpeed]);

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

  const createOfflineFallbackGame = useCallback(
    () => buildOfflineLocalState({ ...config, initialGameState: null, roomId: undefined }),
    [config],
  );

  const {
    localPlayerId,
    isLocalBotTakeover,
    connectionState,
    roomClosedReason,
    busyAction,
    rematchPending,
    dispatchAction,
    handlePlayAgain,
    triggerManualResync,
  } = useMonopolyOnlineSync({
    config,
    activeConfig,
    gameState,
    setGameState,
    isOnline,
    setIsOnline,
    setActiveRoomId,
    setActiveRoomCode,
    setWaitingRematch,
    setRematchKey,
    setServerVerifiedResult,
    initialMyActorId: initial.myActorId,
    initialHostPlayerId: initial.hostPlayerId,
    timings,
    isRollingDice,
    isSequenceLocked,
    isCardRouletting,
    cardRevealEnteredAtMs,
    triggerDiceSpin,
    resetOverlayUiForMatch,
    createOfflineFallbackGame,
  });

  useEffect(() => {
    setGameState(initial.state);
    setIsOnline(initial.isOnline);
    setActiveRoomId(config.roomId);
    setActiveRoomCode(config.roomCode);
    setWaitingRematch(null);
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

  const modalLocalPlayerId = localPlayerId ?? '';

  // Precompute owned property count per player ONCE per render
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
    if (isOnline && activeConfig.roomId && !roomClosedReason) {
      void postOnlineLeaveRoom(activeConfig);
    }
    onClose();
  }, [isOnline, activeConfig, roomClosedReason, onClose]);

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
      if (
        gameState.phase === 'jail_decision' &&
        !jailModalDismissed &&
        getCurrentPlayer(gameState)?.id === localPlayerId
      ) {
        setJailModalDismissed(true);
        return true;
      }
      if (gameState.phase === 'game_over' || waitingRematch || roomClosedReason) {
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
    roomClosedReason,
    handleExitOverlay,
  ]);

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
  const handleOpenTrade = useCallback(() => setTradeOpen(true), []);
  const handleCancelLeave = useCallback(() => setLeaveConfirmOpen(false), []);
  const handleDismissJail = useCallback(() => setJailModalDismissed(true), []);
  const handleAckCard = useCallback(() => {
    void dispatchAction({ type: 'acknowledge_card' });
  }, [dispatchAction]);
  const handleManualResyncClick = useCallback(() => {
    void triggerManualResync();
  }, [triggerManualResync]);

  const curPlayer = getCurrentPlayer(gameState);
  const isMyTurn = Boolean(localPlayerId) && curPlayer?.id === localPlayerId;
  const canRollNow =
    isMyTurn &&
    gameState.phase === 'pre_roll' &&
    !busyAction &&
    !isSequenceLocked &&
    !roomClosedReason;
  const canBuyCurrent =
    !isSequenceLocked &&
    isMyTurn &&
    gameState.phase === 'buy_decision' &&
    gameState.pendingBuyTileIndex !== null &&
    selectedTile === gameState.pendingBuyTileIndex;

  const palette = PRESET_CANVAS[config.themePreset] ?? PRESET_CANVAS['apple-glass'];
  const rootStyle = useMemo(
    () =>
      ({
        '--mp-safe-top': `${Math.max(0, safeAreaTop)}px`,
        '--mp-safe-bottom': `${Math.max(0, safeAreaBottom)}px`,
        '--mp-canvas-bg': config.theme === 'light' ? palette.light : palette.dark,
        '--mp-ink': config.theme === 'light' ? palette.fgLight : palette.fgDark,
      }) as CSSProperties,
    [safeAreaTop, safeAreaBottom, config.theme, palette],
  );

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

  // Non-blocking incoming trade banner (NEVER force-ambushes the screen with an unclosable modal!)
  const activePendingTrade =
    !isSequenceLocked &&
    Boolean(localPlayerId) &&
    gameState.phase === 'trade_pending' &&
    gameState.activeTrade?.status === 'pending' &&
    (gameState.activeTrade.toPlayerId === localPlayerId ||
      gameState.activeTrade.fromPlayerId === localPlayerId)
      ? gameState.activeTrade
      : null;

  const showTradeModal = tradeOpen;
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
    Boolean(roomClosedReason) ||
    gameState.phase === 'auction' ||
    gameState.phase === 'upgrade_decision' ||
    gameState.phase === 'card_reveal' ||
    gameState.phase === 'utility_card_roll' ||
    gameState.phase === 'jail_entry_confirm' ||
    gameState.phase === 'tax_choice' ||
    gameState.phase === 'trade_pending' ||
    gameState.phase === 'debt_resolution' ||
    gameState.phase === 'mortgage_transfer' ||
    gameState.phase === 'game_over';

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
        isGameOverOrWaiting={
          gameState.phase === 'game_over' || Boolean(waitingRematch) || Boolean(roomClosedReason)
        }
        onExitClick={() =>
          gameState.phase === 'game_over' || waitingRematch || roomClosedReason
            ? handleExitOverlay()
            : setLeaveConfirmOpen(true)
        }
        onCycleSpeed={handleCycleSpeed}
        onToggleMute={() => setMuted((prev) => !prev)}
        onToggleLog={() => setLogOpen((prev) => !prev)}
      />

      <div className="mp-overlay-body">
        <div className="mp-hud-column">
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

          {/* Non-blocking status banners (Reconnect / Bot Takeover / Incoming Trade / Room Closed) */}
          <MonopolyStatusBanners
            str={str}
            connectionState={connectionState}
            isOnline={isOnline}
            isLocalBotTakeover={isLocalBotTakeover}
            roomClosedReason={roomClosedReason}
            pendingTrade={activePendingTrade}
            localPlayerId={localPlayerId}
            players={gameState.players}
            onManualResync={handleManualResyncClick}
            onOpenTradeModal={handleOpenTrade}
            onRejectOrCancelTrade={handleModalAction}
            onExitClosedRoom={handleExitOverlay}
          />

          {/* Live Event Ticker */}
          {latestTicker && (
            <div className="mp-ticker">
              <span className="mp-ticker-text">{latestTicker}</span>
            </div>
          )}
        </div>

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

          <div className="mp-board-square-wrap">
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
          </div>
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
          onOpenTrade={handleOpenTrade}
          onSelectCurrentTile={() => setSelectedTile(me?.position ?? 0)}
        />
      </div>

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
