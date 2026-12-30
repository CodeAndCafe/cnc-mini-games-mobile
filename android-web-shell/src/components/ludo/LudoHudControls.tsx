import { LUDO_BOARD_THEMES, LUDO_SEAT_VISUALS } from './ludoBoardLayout';
import {
  LUDO_EMOTE_LIST,
  type LudoAnimSpeed,
  type LudoBoardTheme,
  type LudoCameraMode,
  type LudoEmoteId,
  type LudoGameState,
  type LudoLegalMove,
  type LudoPlayerState,
} from './ludoTypes';

const CAMERA_MODES: ReadonlyArray<{ id: LudoCameraMode; label: string; testId: string }> = [
  { id: '3d', label: '3D', testId: 'ludo-cam-3d' },
  { id: '2.5d', label: '2.5D', testId: 'ludo-cam-25d' },
  { id: '2d', label: '2D', testId: 'ludo-cam-2d' },
];

export interface LudoTopBarProps {
  mode: LudoGameState['mode'];
  turnNumber: number;
  totalCaptures: number;
  boardTheme: LudoBoardTheme;
  cameraMode: LudoCameraMode;
  roomCode?: string;
  speed: LudoAnimSpeed;
  muted: boolean;
  onPause: () => void;
  onCycleTheme: () => void;
  onSelectCameraMode: (mode: LudoCameraMode) => void;
  onReset3dCamera: () => void;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
  onOpenRules: () => void;
}

export function LudoTopBar({
  mode,
  turnNumber,
  totalCaptures,
  boardTheme,
  cameraMode,
  roomCode,
  speed,
  muted,
  onPause,
  onCycleTheme,
  onSelectCameraMode,
  onReset3dCamera,
  onCycleSpeed,
  onToggleMute,
  onOpenRules,
}: LudoTopBarProps) {
  const themeMeta = LUDO_BOARD_THEMES[boardTheme];
  return (
    <header className="ld-topbar">
      <div className="ld-topbar-left">
        <button
          type="button"
          className="ld-orb-btn"
          aria-label="Tạm dừng"
          onClick={onPause}
        >
          ⏸
        </button>
        <button
          type="button"
          className="ld-orb-btn"
          aria-label="Đổi chủ đề bàn cờ"
          title={`Chủ đề: ${themeMeta.labelVi}`}
          onClick={onCycleTheme}
        >
          🎨
        </button>
      </div>

      <div className="ld-topbar-center">
        <div className="ld-title-pill">
          <span>
            {mode === 'turbo_arcade' ? 'Cờ Cá Ngựa Turbo' : 'Cờ Cá Ngựa VN'}
          </span>
          {roomCode && <span className="ld-room-tag">#{roomCode}</span>}
        </div>
        <div className="ld-hud-strip">
          <span className="ld-hud-chip">Lượt {turnNumber}</span>
          <span className="ld-hud-chip">Đá: {totalCaptures}</span>
          <span className="ld-hud-chip">{themeMeta.labelVi}</span>
        </div>
      </div>

      <div className="ld-topbar-right">
        <button
          type="button"
          className="ld-speed-btn"
          data-testid="ludo-speed-btn"
          onClick={onCycleSpeed}
        >
          {speed}x
        </button>
        <button
          type="button"
          className={`ld-orb-btn ${muted ? 'ld-orb-btn--muted' : ''}`}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          onClick={onToggleMute}
        >
          {muted ? '🔇' : '🔊'}
        </button>
        <button
          type="button"
          className="ld-orb-btn"
          aria-label="Luật chơi"
          onClick={onOpenRules}
        >
          ?
        </button>
      </div>

      <div className="ld-cam-bar" role="group" aria-label="Chế độ đồ họa bàn cờ">
        <div className="ld-cam-switcher">
          {CAMERA_MODES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`ld-cam-pill ${cameraMode === opt.id ? 'ld-cam-pill--active' : ''}`}
              data-testid={opt.testId}
              aria-pressed={cameraMode === opt.id}
              onClick={() => onSelectCameraMode(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {cameraMode === '3d' && (
          <button
            type="button"
            className="ld-cam-reset-btn"
            data-testid="ludo-cam-reset-btn"
            aria-label="Đặt lại góc nhìn 3D"
            title="Đặt lại góc nhìn 3D"
            onClick={onReset3dCamera}
          >
            ↺
          </button>
        )}
      </div>
    </header>
  );
}

export interface LudoPlayersStripProps {
  players: LudoPlayerState[];
  currentPlayerId: string;
  terminal: boolean;
}

export function LudoPlayersStrip({
  players,
  currentPlayerId,
  terminal,
}: LudoPlayersStripProps) {
  return (
    <section className="ld-players-strip" aria-label="Danh sách người chơi">
      {players.map((p) => {
        const vis = LUDO_SEAT_VISUALS[p.seatColor];
        const active = p.id === currentPlayerId && !terminal;
        return (
          <div
            key={p.id}
            className={`ld-player-pill ${active ? 'ld-player-pill--active' : ''}`}
            style={{ borderColor: active ? vis.light : vis.dark }}
          >
            <span className="ld-seat-dot" style={{ background: vis.fill }} />
            <span className="ld-player-name">{p.displayName}</span>
            <span className="ld-player-crown">👑{p.horsesFinished}/4</span>
          </div>
        );
      })}
    </section>
  );
}

export interface LudoBottomDockProps {
  terminal: boolean;
  canRollNow: boolean;
  canSelectNow: boolean;
  isOnline: boolean;
  dice: number[];
  currentPlayer: LudoPlayerState | undefined;
  legalMoves: LudoLegalMove[];
  selectedMoveId: string | null;
  onRoll: () => void;
  onPass: () => void;
  onSelectMove: (moveId: string) => void;
  onExecuteMove: (move: LudoLegalMove) => void;
  onSendEmote: (emoteId: LudoEmoteId) => void;
}

export function LudoBottomDock({
  terminal,
  canRollNow,
  canSelectNow,
  isOnline,
  dice,
  currentPlayer,
  legalMoves,
  selectedMoveId,
  onRoll,
  onPass,
  onSelectMove,
  onExecuteMove,
  onSendEmote,
}: LudoBottomDockProps) {
  return (
    <footer className="ld-dock">
      <div className="ld-dock-main">
        <button
          type="button"
          className={`ld-roll-btn ${canRollNow ? 'ld-roll-btn--ready' : ''}`}
          data-testid="ludo-roll-btn"
          disabled={!canRollNow}
          onClick={onRoll}
        >
          <span className="ld-roll-icon">🎲</span>
          <span className="ld-roll-text">
            {terminal
              ? 'Trận Đấu Kết Thúc'
              : canRollNow
                ? 'Lắc Xúc Xắc'
                : canSelectNow
                  ? `Chọn Ngựa (${dice.join(' - ')})`
                  : currentPlayer
                    ? `Lượt ${currentPlayer.displayName}...`
                    : 'Đang Chờ...'}
          </span>
        </button>

        {canSelectNow && legalMoves.length === 0 && (
          <button type="button" className="ld-pass-btn" onClick={onPass}>
            Bỏ Lượt
          </button>
        )}
      </div>

      {canSelectNow && legalMoves.length > 0 && (
        <div className="ld-moves-strip" data-testid="ludo-moves-strip">
          {legalMoves.map((mv) => {
            const isSel = selectedMoveId === mv.id;
            const toneClass = mv.willCapture
              ? 'ld-move-chip--capture'
              : mv.willCrown
                ? 'ld-move-chip--crown'
                : mv.actionType === 'deploy'
                  ? 'ld-move-chip--deploy'
                  : '';
            return (
              <button
                key={mv.id}
                type="button"
                className={`ld-move-chip ${toneClass} ${isSel ? 'ld-move-chip--selected' : ''}`}
                onMouseEnter={() => onSelectMove(mv.id)}
                onFocus={() => onSelectMove(mv.id)}
                onClick={() => onExecuteMove(mv)}
              >
                {mv.labelVi}
              </button>
            );
          })}
        </div>
      )}

      {isOnline && (
        <div className="ld-emote-strip">
          {LUDO_EMOTE_LIST.map((em) => (
            <button
              key={em.id}
              type="button"
              className="ld-emote-btn"
              title={em.labelVi}
              onClick={() => onSendEmote(em.id)}
            >
              {em.icon}
            </button>
          ))}
        </div>
      )}
    </footer>
  );
}
