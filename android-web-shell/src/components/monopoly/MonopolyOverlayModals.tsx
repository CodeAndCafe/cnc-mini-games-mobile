import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import type { LocaleCode } from '../../shell/shellTypes';
import {
  AuctionModal,
  CardFlipModal,
  JailEntryConfirmModal,
  JailModal,
  LeaveConfirmModal,
  LiquidationAndTransferModal,
  PortfolioModal,
  TaxChoiceModal,
  TitleDeedModal,
  TradeModal,
  UtilityCardRollModal,
  VictorySummaryModal,
} from './MonopolyModals';
import { getEventMessage, type MonopolyUiStrings } from './monopolyStrings';
import type { ActionPayload, CardSentiment, GameSpeed, MonopolyGameState } from './monopolyTypes';

export interface MonopolyOverlayModalsProps {
  gameState: MonopolyGameState;
  locale: LocaleCode;
  str: MonopolyUiStrings;
  localPlayerId: string | null;
  modalLocalPlayerId: string;
  selectedTile: number | null;
  canBuyCurrent: boolean;
  gameSpeed: GameSpeed;
  muted: boolean;
  logOpen: boolean;
  hideCardSpoiler: boolean;
  cardSuspenseMsg: string;
  latestEventSeq: number | undefined;
  showCardModal: boolean;
  showUtilityRollModal: boolean;
  showJailEntryConfirmModal: boolean;
  showTaxChoiceModal: boolean;
  showAuctionModal: boolean;
  showJailModal: boolean;
  showLiquidationModal: boolean;
  portfolioOpen: boolean;
  tradeOpen: boolean;
  showTradeModal: boolean;
  waitingRematch: { roomId: string; roomCode?: string } | null;
  showVictoryModal: boolean;
  leaveConfirmOpen: boolean;
  verifiedResult: GameResultEnvelope | null;
  rematchPending: boolean;
  onAction: (action: ActionPayload) => void;
  onCloseLog: () => void;
  onCloseDeed: () => void;
  onAckCard: () => void;
  onCardStageChange: (
    stage: 'roulette' | 'flipping' | 'revealed',
    sentiment: CardSentiment,
    tileIndex?: number,
  ) => void;
  onDismissJail: () => void;
  onOpenPortfolio: () => void;
  onClosePortfolio: () => void;
  onCloseTrade: () => void;
  onPlayAgain: () => void;
  onExitOverlay: () => void;
  onCancelLeave: () => void;
}

export function MonopolyOverlayModals(props: MonopolyOverlayModalsProps) {
  const {
    gameState,
    locale,
    str,
    localPlayerId,
    modalLocalPlayerId,
    selectedTile,
    canBuyCurrent,
    gameSpeed,
    muted,
    logOpen,
    hideCardSpoiler,
    cardSuspenseMsg,
    latestEventSeq,
    showCardModal,
    showUtilityRollModal,
    showJailEntryConfirmModal,
    showTaxChoiceModal,
    showAuctionModal,
    showJailModal,
    showLiquidationModal,
    portfolioOpen,
    tradeOpen,
    showTradeModal,
    waitingRematch,
    showVictoryModal,
    leaveConfirmOpen,
    verifiedResult,
    rematchPending,
    onAction,
    onCloseLog,
    onCloseDeed,
    onAckCard,
    onCardStageChange,
    onDismissJail,
    onOpenPortfolio,
    onClosePortfolio,
    onCloseTrade,
    onPlayAgain,
    onExitOverlay,
    onCancelLeave,
  } = props;

  return (
    <>
      {logOpen && (
        <div className="mp-modal-backdrop" onClick={onCloseLog}>
          <div className="mp-modal-card mp-modal-card--tall" onClick={(e) => e.stopPropagation()}>
            <div className="mp-modal-header">
              <h3 className="mp-modal-title">{str.logTitle}</h3>
              <button
                type="button"
                className="mp-modal-close"
                onClick={onCloseLog}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="mp-modal-body mp-modal-scroll">
              {[...gameState.events].reverse().map((evt) => {
                const maskThisEvent =
                  hideCardSpoiler && evt.type === 'card_drawn' && evt.seq === latestEventSeq;
                return (
                  <div key={evt.seq} className="mp-log-item">
                    <span className="mp-log-seq">#{evt.seq}</span>
                    <span>{maskThisEvent ? cardSuspenseMsg : getEventMessage(evt, locale)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {selectedTile !== null && (
        <TitleDeedModal
          tileIndex={selectedTile}
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          locale={locale}
          canBuyCurrent={canBuyCurrent}
          onAction={onAction}
          onClose={onCloseDeed}
        />
      )}

      {showCardModal && (
        <CardFlipModal
          state={gameState}
          locale={locale}
          gameSpeed={gameSpeed}
          muted={muted}
          canAcknowledge={Boolean(localPlayerId) && gameState.lastDrawnCard?.playerId === localPlayerId}
          onAcknowledge={onAckCard}
          onPhaseChange={onCardStageChange}
        />
      )}

      {showUtilityRollModal && (
        <UtilityCardRollModal
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          locale={locale}
          onAction={onAction}
        />
      )}

      {showJailEntryConfirmModal && (
        <JailEntryConfirmModal
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          locale={locale}
          onAction={onAction}
        />
      )}

      {showTaxChoiceModal && (
        <TaxChoiceModal
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          locale={locale}
          onAction={onAction}
        />
      )}

      {showAuctionModal && (
        <AuctionModal
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          locale={locale}
          onAction={onAction}
        />
      )}

      {showJailModal && (
        <JailModal
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          locale={locale}
          onAction={onAction}
          onClose={onDismissJail}
        />
      )}

      {showLiquidationModal && (
        <LiquidationAndTransferModal
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          hidden={false}
          onAction={onAction}
          onOpenPortfolio={onOpenPortfolio}
        />
      )}

      {portfolioOpen && (
        <PortfolioModal
          open={true}
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          onAction={onAction}
          onClose={onClosePortfolio}
        />
      )}

      {showTradeModal && (
        <TradeModal
          open={tradeOpen}
          state={gameState}
          localPlayerId={modalLocalPlayerId}
          onAction={onAction}
          onClose={onCloseTrade}
        />
      )}

      {waitingRematch && (
        <div className="mp-modal-backdrop" data-testid="mp-waiting-rematch-banner">
          <div className="mp-modal-card mp-waiting-rematch-card">
            <div className="mp-victory-hero">
              <div className="mp-waiting-rematch-icon">⏳</div>
              <h3 className="mp-modal-title">{str.waitingRematchTitle}</h3>
            </div>
            <div className="mp-modal-body">
              {waitingRematch.roomCode && (
                <p className="mp-modal-desc">
                  {str.waitingRematchRoom}: <strong>#{waitingRematch.roomCode}</strong>
                </p>
              )}
            </div>
            <div className="mp-modal-footer">
              <button type="button" className="mp-btn mp-btn--secondary" onClick={onExitOverlay}>
                {str.exitLeaderboardBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {showVictoryModal && (
        <VictorySummaryModal
          state={gameState}
          locale={locale}
          verifiedResult={verifiedResult}
          rematchPending={rematchPending}
          onPlayAgain={onPlayAgain}
          onExit={onExitOverlay}
        />
      )}

      {leaveConfirmOpen && (
        <LeaveConfirmModal
          open={true}
          locale={locale}
          onCancel={onCancelLeave}
          onConfirm={onExitOverlay}
        />
      )}
    </>
  );
}
