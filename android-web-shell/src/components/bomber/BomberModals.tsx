import { resolveVerifiedBadgeMeta, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import {
  BOMBER_EASTER_EGGS,
  isStage11Unlocked,
  type BomberEggProgress,
} from './bomberEasterEggs';
import type { BomberGameState } from './bomberTypes';

export interface BomberCodexDrawerProps {
  open: boolean;
  eggProgress: BomberEggProgress;
  onClose: () => void;
  onLaunchStage11?: () => void;
}

export function BomberCodexDrawer({
  open,
  eggProgress,
  onClose,
  onLaunchStage11,
}: BomberCodexDrawerProps) {
  if (!open) return null;
  const stage11Ready = isStage11Unlocked(eggProgress);

  return (
    <div className="bm-modal-backdrop" role="dialog" aria-modal="true" data-testid="bomber-codex-drawer">
      <div className="bm-drawer-card">
        <div className="bm-drawer-head">
          <div>
            <h3 className="bm-drawer-title">Sổ Tay Easter Egg ({eggProgress.unlocked.length}/12)</h3>
            <p className="bm-drawer-sub">
              {stage11Ready
                ? 'Đã mở khóa Màn Bí Mật #11: Phòng Server 404!'
                : `Mở ít nhất 4 bí mật, 3 Mảnh Bug (${eggProgress.bugShards}/3) hoặc bấm Bom Đỏ để mở Màn #11.`}
            </p>
          </div>
          <button type="button" className="bm-icon-close" onClick={onClose} aria-label="Đóng sổ tay">
            ✕
          </button>
        </div>

        {stage11Ready && onLaunchStage11 && (
          <button type="button" className="bm-btn bm-btn--emerald bm-btn--full" onClick={onLaunchStage11}>
            Vào Màn Bí Mật #11: Phòng Server 404
          </button>
        )}

        <div className="bm-codex-list">
          {BOMBER_EASTER_EGGS.map((egg) => {
            const unlocked = eggProgress.unlocked.includes(egg.id);
            return (
              <div
                key={egg.id}
                className={`bm-codex-item ${unlocked ? 'bm-codex-item--unlocked' : 'bm-codex-item--locked'}`}
                data-testid={`bomber-egg-card-${egg.id}`}
              >
                <span
                  className="bm-codex-badge"
                  style={{ backgroundColor: unlocked ? egg.accentHex : '#334155' }}
                >
                  {unlocked ? egg.badgeText : '???'}
                </span>
                <div className="bm-codex-body">
                  <div className="bm-codex-name">
                    {egg.code}: {unlocked ? egg.titleVi : 'Bí mật chưa khám phá'}
                  </div>
                  <div className="bm-codex-desc">
                    {unlocked ? `${egg.storyVi} (${egg.effectVi})` : `Gợi ý: ${egg.hintVi}`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface BomberPauseModalProps {
  open: boolean;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onOpenCodex: () => void;
  onRequestLeave: () => void;
}

export function BomberPauseModal({
  open,
  muted,
  onResume,
  onRestart,
  onToggleMute,
  onOpenCodex,
  onRequestLeave,
}: BomberPauseModalProps) {
  if (!open) return null;
  return (
    <div className="bm-modal-backdrop" role="dialog" aria-modal="true" data-testid="bomber-pause-modal">
      <div className="bm-modal-card">
        <h3 className="bm-modal-title">Tạm Dừng Trận Đấu</h3>
        <p className="bm-modal-sub">Điều khiển: WASD/Mũi tên, Space đặt bom, F ném, E kích nổ.</p>
        <div className="bm-modal-actions">
          <button type="button" className="bm-btn bm-btn--primary" onClick={onResume}>
            Tiếp Tục
          </button>
          <button type="button" className="bm-btn bm-btn--secondary" onClick={onRestart}>
            Chơi Lại Màn Này
          </button>
          <button type="button" className="bm-btn bm-btn--secondary" onClick={onToggleMute}>
            {muted ? 'Bật Âm Thanh' : 'Tắt Âm Thanh'}
          </button>
          <button type="button" className="bm-btn bm-btn--secondary" onClick={onOpenCodex}>
            Mở Sổ Tay Bí Mật
          </button>
          <button type="button" className="bm-btn bm-btn--danger" onClick={onRequestLeave}>
            Rời Trận
          </button>
        </div>
      </div>
    </div>
  );
}

export interface BomberLeaveModalProps {
  open: boolean;
  isOnline: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function BomberLeaveModal({
  open,
  isOnline,
  onCancel,
  onConfirm,
}: BomberLeaveModalProps) {
  if (!open) return null;
  return (
    <div className="bm-modal-backdrop" role="dialog" aria-modal="true" data-testid="bomber-leave-modal">
      <div className="bm-modal-card">
        <h3 className="bm-modal-title">Thoát Đặt Boom Đại Chiến?</h3>
        <p className="bm-modal-sub">
          {isOnline
            ? 'Rời phòng trực tuyến ngay bây giờ sẽ kết thúc lượt chơi của bạn.'
            : 'Tiến độ các Easter Egg đã mở vẫn được lưu tự động.'}
        </p>
        <div className="bm-modal-row">
          <button type="button" className="bm-btn bm-btn--secondary" onClick={onCancel}>
            Ở Lại
          </button>
          <button
            type="button"
            className="bm-btn bm-btn--danger"
            data-testid="bomber-leave-confirm-btn"
            onClick={onConfirm}
          >
            Thoát Ngay
          </button>
        </div>
      </div>
    </div>
  );
}

export interface BomberResultModalProps {
  state: BomberGameState;
  localActorId: string;
  verifiedResult: GameResultEnvelope | null;
  canNextStage: boolean;
  nextStageLabel: string;
  rematchPending: boolean;
  onRematch: () => void;
  onNextStage: () => void;
  onClose: () => void;
}

export function BomberResultModal({
  state,
  localActorId,
  verifiedResult,
  canNextStage,
  nextStageLabel,
  rematchPending,
  onRematch,
  onNextStage,
  onClose,
}: BomberResultModalProps) {
  const me = state.players.find((p) => p.id === localActorId) ?? state.players[0];
  const badge = resolveVerifiedBadgeMeta(verifiedResult, 'vi');
  const outcome = verifiedResult?.outcome ?? (state.phase === 'victory' ? 'win' : state.phase === 'draw' ? 'draw' : 'loss');
  const heading =
    outcome === 'win'
      ? 'CHIẾN THẮNG RỰC RỠ!'
      : outcome === 'draw'
        ? 'HÒA KỊCH TÍNH!'
        : 'BẠI TRẬN RỒI!';
  const standing = verifiedResult?.standings.find((s) => s.playerId === me?.id);
  const eloDelta = standing?.eloDelta ?? 0;

  return (
    <div className="bm-modal-backdrop" role="dialog" aria-modal="true" data-testid="bomber-result-modal">
      <div className="bm-modal-card bm-result-card">
        <div className={`bm-result-banner bm-result-banner--${outcome}`}>{heading}</div>

        {state.mode === 'campaign' && outcome === 'win' && (
          <div className="bm-stars-row" aria-label={`Đạt ${state.starsEarned} sao`}>
            {[1, 2, 3].map((s) => (
              <span key={s} className={s <= state.starsEarned ? 'bm-star bm-star--on' : 'bm-star'}>
                ★
              </span>
            ))}
          </div>
        )}

        {badge && (
          <div className={`bm-verified-pill bm-verified-pill--${badge.tone}`} data-testid="bomber-verified-badge">
            <span className="bm-verified-label">{badge.label}</span>
            <span className="bm-verified-digest">#{badge.shortDigest}</span>
          </div>
        )}

        <div className="bm-stats-grid">
          <div className="bm-stat-box">
            <span className="bm-stat-label">Điểm</span>
            <strong className="bm-stat-value">{standing?.score ?? me?.score ?? 0}</strong>
          </div>
          <div className="bm-stat-box">
            <span className="bm-stat-label">ELO</span>
            <strong className="bm-stat-value">
              {eloDelta >= 0 ? `+${eloDelta}` : String(eloDelta)}
            </strong>
          </div>
          <div className="bm-stat-box">
            <span className="bm-stat-label">Hạ Gục</span>
            <strong className="bm-stat-value">{(me?.kills ?? 0) + (me?.monstersKilled ?? 0)}</strong>
          </div>
          <div className="bm-stat-box">
            <span className="bm-stat-label">Phá Thùng</span>
            <strong className="bm-stat-value">{me?.cratesBroken ?? 0}</strong>
          </div>
          <div className="bm-stat-box">
            <span className="bm-stat-label">Vật Phẩm</span>
            <strong className="bm-stat-value">{me?.powerupsCollected ?? 0}</strong>
          </div>
          <div className="bm-stat-box">
            <span className="bm-stat-label">Bí Mật</span>
            <strong className="bm-stat-value">{state.easterEggsTriggered.length}</strong>
          </div>
        </div>

        <div className="bm-modal-actions">
          {canNextStage && (
            <button
              type="button"
              className="bm-btn bm-btn--emerald"
              data-testid="bomber-next-stage-btn"
              onClick={onNextStage}
            >
              {nextStageLabel}
            </button>
          )}
          <button
            type="button"
            className="bm-btn bm-btn--primary"
            data-testid="bomber-rematch-btn"
            disabled={rematchPending}
            onClick={onRematch}
          >
            {rematchPending ? 'Đang Tạo Trận Mới...' : 'Chơi Lại'}
          </button>
          <button type="button" className="bm-btn bm-btn--secondary" onClick={onClose}>
            Về Sảnh Đặt Boom
          </button>
        </div>
      </div>
    </div>
  );
}
