import type { LocaleCode } from '../../shell/shellTypes';
import { ROOM_KICKED_NOTICE_VI, ROOM_KICKED_REASON } from '../shared/roomPresenceGuard';
import { formatVndK, getTileShortName, getTileSpec } from './boardData';
import type { BoardCameraMode } from './MonopolyHudComponents';
import type { MonopolyUiStrings } from './monopolyStrings';
import type {
  ActionPayload,
  GameSpeed,
  MonopolyGameState,
  PlayerState,
  TradeOffer,
} from './monopolyTypes';

export interface MonopolyOverlayHeaderProps {
  str: MonopolyUiStrings;
  turnNumber: number;
  isOnline: boolean;
  roomCode: string;
  ruleMode: MonopolyGameState['ruleMode'];
  gameSpeed: GameSpeed;
  speedLabel: string;
  muted: boolean;
  isGameOverOrWaiting: boolean;
  onExitClick: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onToggleLog: () => void;
}

export function MonopolyOverlayHeader({
  str,
  turnNumber,
  isOnline,
  roomCode,
  ruleMode,
  gameSpeed,
  speedLabel,
  muted,
  isGameOverOrWaiting,
  onExitClick,
  onCycleSpeed,
  onToggleMute,
  onToggleLog,
}: MonopolyOverlayHeaderProps) {
  return (
    <header className="mp-topbar">
      <div className="mp-topbar-left">
        <button
          type="button"
          className="mp-icon-orb"
          onClick={onExitClick}
          aria-label={str.exitAria}
        >
          ←
        </button>
        <div className="mp-topbar-title-box">
          <strong className="mp-topbar-title">{str.gameTitle}</strong>
          <span className="mp-topbar-sub">
            {str.turnPrefix} {turnNumber} · {isOnline ? `Online #${roomCode}` : str.botAiTag} ·{' '}
            {ruleMode === 'official' ? str.officialRuleTag : str.houseRuleTag}
          </span>
        </div>
      </div>

      <div className="mp-topbar-actions">
        <button
          type="button"
          className={`mp-speed-chip mp-speed-chip--${gameSpeed}`}
          data-game-speed={gameSpeed}
          data-testid="mp-speed-switcher"
          onClick={onCycleSpeed}
          aria-label={str.speedAria}
        >
          {speedLabel}
        </button>
        <button
          type="button"
          className="mp-icon-orb"
          onClick={onToggleMute}
          aria-label={muted ? str.muteOnAria : str.muteOffAria}
          data-is-exit-direct={isGameOverOrWaiting ? '1' : '0'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
        <button type="button" className="mp-icon-orb" onClick={onToggleLog} aria-label={str.logAria}>
          📜
        </button>
      </div>
    </header>
  );
}

export interface MonopolyActionDockProps {
  str: MonopolyUiStrings;
  locale: LocaleCode;
  gameState: MonopolyGameState;
  curPlayer: PlayerState | undefined;
  me: PlayerState | undefined;
  isMyTurn: boolean;
  canRollNow: boolean;
  isSequenceLocked: boolean;
  jailModalDismissed: boolean;
  tradeDisabled: boolean;
  onQuickRoll: () => void;
  onReopenJailModal: () => void;
  onDispatchAction: (action: ActionPayload) => void;
  onClearSelectedTile: () => void;
  onOpenPortfolio: () => void;
  onOpenTrade: () => void;
  onSelectCurrentTile: () => void;
}

export function MonopolyActionDock({
  str,
  locale,
  gameState,
  curPlayer,
  me,
  isMyTurn,
  canRollNow,
  isSequenceLocked,
  jailModalDismissed,
  tradeDisabled,
  onQuickRoll,
  onReopenJailModal,
  onDispatchAction,
  onClearSelectedTile,
  onOpenPortfolio,
  onOpenTrade,
  onSelectCurrentTile,
}: MonopolyActionDockProps) {
  return (
    <footer className="mp-action-dock">
      <div className="mp-primary-action-row">
        {canRollNow ? (
          <button
            type="button"
            className="mp-btn mp-btn--primary mp-btn--cta"
            onClick={onQuickRoll}
          >
            🎲 {str.rollDiceBtn} {gameState.canRollAgain ? str.doublesBonusTag : ''}
          </button>
        ) : isMyTurn && gameState.phase === 'jail_decision' && jailModalDismissed ? (
          <button
            type="button"
            className="mp-btn mp-btn--gold mp-btn--cta"
            onClick={onReopenJailModal}
          >
            🔒 {str.jailResolveDockBtn}
          </button>
        ) : !isSequenceLocked &&
          isMyTurn &&
          gameState.phase === 'buy_decision' &&
          gameState.pendingBuyTileIndex !== null ? (
          <>
            <button
              type="button"
              className="mp-btn mp-btn--primary mp-btn--cta"
              disabled={!me || me.cash < (getTileSpec(gameState.pendingBuyTileIndex).price ?? 0)}
              onClick={() => {
                onDispatchAction({ type: 'buy_property' });
                onClearSelectedTile();
              }}
            >
              {str.buyBtnPrefix}{' '}
              {getTileShortName(getTileSpec(gameState.pendingBuyTileIndex), locale)} (
              {formatVndK(getTileSpec(gameState.pendingBuyTileIndex).price ?? 0)})
            </button>
            <button
              type="button"
              className="mp-btn mp-btn--gold"
              onClick={() => {
                onDispatchAction({ type: 'decline_property' });
                onClearSelectedTile();
              }}
            >
              {gameState.rules.skipAuctionOnDecline ? str.skipBuyBtn : str.auctionBtn}
            </button>
          </>
        ) : !isSequenceLocked &&
          isMyTurn &&
          gameState.phase === 'upgrade_decision' &&
          gameState.pendingUpgradeTileIndex !== null &&
          gameState.pendingUpgradeTileIndex !== undefined ? (
          (() => {
            const tileIdx = gameState.pendingUpgradeTileIndex;
            const tile = getTileSpec(tileIdx);
            const prop = gameState.properties[tileIdx];
            const cost = tile.houseCost ?? 0;
            const curLvl = prop?.hotel ? 5 : prop?.houses ?? 0;
            const nextLvl = Math.min(5, curLvl + 1);
            const visits = Math.max(2, prop?.ownerVisits ?? 2);
            const nextRent = tile.rents?.[nextLvl];
            return (
              <>
                <button
                  type="button"
                  className="mp-btn mp-btn--primary mp-btn--cta"
                  data-testid="mp-upgrade-property-btn"
                  disabled={!me || me.cash < cost}
                  onClick={() => {
                    onDispatchAction({ type: 'upgrade_property', tileIndex: tileIdx });
                    onClearSelectedTile();
                  }}
                >
                  {curLvl === 4 ? str.upgradeHotelBtn : str.upgradeHouseBtn}{' '}
                  {getTileShortName(tile, locale)} ({formatVndK(cost)}) · {str.upgradeVisitPrefix}{' '}
                  {visits}
                  {nextRent ? ` · ${str.upgradeNextRentPrefix} ${formatVndK(nextRent)}` : ''}
                </button>
                <button
                  type="button"
                  className="mp-btn mp-btn--gold"
                  data-testid="mp-skip-upgrade-btn"
                  onClick={() => {
                    onDispatchAction({ type: 'skip_upgrade' });
                    onClearSelectedTile();
                  }}
                >
                  {str.skipUpgradeBtn}
                </button>
              </>
            );
          })()
        ) : !isSequenceLocked && isMyTurn && gameState.phase === 'turn_end' ? (
          <button
            type="button"
            className="mp-btn mp-btn--primary mp-btn--cta"
            onClick={() => onDispatchAction({ type: 'end_turn' })}
          >
            {str.endTurnBtn}
          </button>
        ) : (
          <div className="mp-turn-status-pill">
            {str.waitingTurnPrefix} {curPlayer?.displayName ?? '...'}
          </div>
        )}
      </div>

      <div className="mp-secondary-dock-row">
        <button type="button" className="mp-dock-tool-btn" onClick={onOpenPortfolio}>
          🏠 {str.dockPortfolio}
        </button>
        <button
          type="button"
          className="mp-dock-tool-btn"
          disabled={tradeDisabled}
          onClick={onOpenTrade}
        >
          🤝 {str.dockTrade}
        </button>
        <button type="button" className="mp-dock-tool-btn" onClick={onSelectCurrentTile}>
          📍 {str.dockCurrentTile}
        </button>
      </div>
    </footer>
  );
}

export function MonopolyBoardToolbar({
  toolbarHint,
  cameraMode,
  zoomed,
  str,
  onSelectCameraMode,
  onReset3d,
  onToggleZoom,
}: {
  toolbarHint: string;
  cameraMode: BoardCameraMode;
  zoomed: boolean;
  str: MonopolyUiStrings;
  onSelectCameraMode: (mode: BoardCameraMode) => void;
  onReset3d: () => void;
  onToggleZoom: () => void;
}) {
  return (
    <div className="mp-board-toolbar">
      <span className="mp-board-toolbar-hint">{toolbarHint}</span>
      <div className="mp-board-toolbar-controls">
        <div className="mp-cam-switcher" role="group" aria-label="Camera mode">
          {(['3d', '2.5d', '2d'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={cameraMode === mode ? 'mp-cam-pill mp-cam-pill--active' : 'mp-cam-pill'}
              aria-pressed={cameraMode === mode}
              onClick={() => onSelectCameraMode(mode)}
            >
              {mode === '3d' ? str.cam3d : mode === '2.5d' ? str.cam25d : str.cam2d}
            </button>
          ))}
        </div>
        {cameraMode === '3d' ? (
          <button type="button" className="mp-pill-toggle" onClick={onReset3d}>
            {str.resetCam}
          </button>
        ) : (
          <button
            type="button"
            className={zoomed ? 'mp-pill-toggle mp-pill-toggle--on' : 'mp-pill-toggle'}
            onClick={onToggleZoom}
          >
            {zoomed ? '1x' : '1.7x'}
          </button>
        )}
      </div>
    </div>
  );
}

export interface MonopolyStatusBannersProps {
  str: MonopolyUiStrings;
  connectionState: 'connected' | 'reconnecting';
  isOnline: boolean;
  isLocalBotTakeover: boolean;
  roomClosedReason: string | null;
  pendingTrade: TradeOffer | null;
  localPlayerId: string | null;
  players: PlayerState[];
  onManualResync: () => void;
  onOpenTradeModal: () => void;
  onRejectOrCancelTrade: (action: ActionPayload) => void;
  onExitClosedRoom: () => void;
}

export function MonopolyStatusBanners({
  str,
  connectionState,
  isOnline,
  isLocalBotTakeover,
  roomClosedReason,
  pendingTrade,
  localPlayerId,
  players,
  onManualResync,
  onOpenTradeModal,
  onRejectOrCancelTrade,
  onExitClosedRoom,
}: MonopolyStatusBannersProps) {
  const showReconnect = isOnline && !roomClosedReason && connectionState === 'reconnecting';
  const showTakeover = isOnline && !roomClosedReason && isLocalBotTakeover;
  const showTrade = Boolean(pendingTrade && localPlayerId && !roomClosedReason);
  if (!roomClosedReason && !showReconnect && !showTakeover && !showTrade) return null;

  const isRecipient = Boolean(pendingTrade && pendingTrade.toPlayerId === localPlayerId);
  const counterpartyId = pendingTrade
    ? isRecipient
      ? pendingTrade.fromPlayerId
      : pendingTrade.toPlayerId
    : '';
  const counterpartyName =
    players.find((p) => p.id === counterpartyId)?.displayName ?? '...';

  return (
    <div className="mp-status-banners">
      {roomClosedReason && (
        <div className="mp-status-banner mp-status-banner--danger" data-testid="mp-room-closed-banner">
          <span className="mp-status-banner-text">
            {roomClosedReason === ROOM_KICKED_REASON ? ROOM_KICKED_NOTICE_VI : str.roomClosedBanner}
          </span>
          <button type="button" className="mp-status-banner-btn" onClick={onExitClosedRoom}>
            {str.roomClosedExitBtn}
          </button>
        </div>
      )}

      {showReconnect && (
        <div className="mp-status-banner mp-status-banner--warn" data-testid="mp-reconnecting-banner">
          <span className="mp-status-banner-text">{str.reconnectingBanner}</span>
          <button type="button" className="mp-status-banner-btn" onClick={onManualResync}>
            {str.resyncNowBtn}
          </button>
        </div>
      )}

      {showTakeover && (
        <div className="mp-status-banner mp-status-banner--warn" data-testid="mp-bot-takeover-banner">
          <span className="mp-status-banner-text">{str.botTakeoverBanner}</span>
          <button type="button" className="mp-status-banner-btn" onClick={onManualResync}>
            {str.reclaimControlBtn}
          </button>
        </div>
      )}

      {showTrade && pendingTrade && (
        <div className="mp-status-banner mp-status-banner--trade" data-testid="mp-incoming-trade-banner">
          <span className="mp-status-banner-text">
            {isRecipient ? str.incomingTradeBannerPrefix : str.outgoingTradeWaitingPrefix}{' '}
            <strong>{counterpartyName}</strong>
          </span>
          <div className="mp-status-banner-actions">
            <button
              type="button"
              className="mp-status-banner-btn mp-status-banner-btn--primary"
              data-testid="mp-open-incoming-trade-btn"
              onClick={onOpenTradeModal}
            >
              {str.incomingTradeViewBtn}
            </button>
            <button
              type="button"
              className="mp-status-banner-btn"
              onClick={() =>
                onRejectOrCancelTrade(
                  isRecipient
                    ? { type: 'reject_trade', tradeId: pendingTrade.id }
                    : { type: 'cancel_trade', tradeId: pendingTrade.id },
                )
              }
            >
              {str.incomingTradeRejectBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
