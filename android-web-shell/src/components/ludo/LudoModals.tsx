import { resolveVerifiedBadgeMeta, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import {
  LUDO_BOARD_THEMES,
  LUDO_SEAT_VISUALS,
  LUDO_THEME_ORDER,
} from './ludoBoardLayout';
import type {
  LudoAnimSpeed,
  LudoBoardTheme,
  LudoGameMode,
  LudoGameState,
} from './ludoTypes';

export interface LudoPauseModalProps {
  open: boolean;
  isOnline: boolean;
  muted: boolean;
  speed: LudoAnimSpeed;
  boardTheme: LudoBoardTheme;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onCycleSpeed: () => void;
  onSelectTheme: (theme: LudoBoardTheme) => void;
  onOpenRules: () => void;
  onRequestLeave: () => void;
}

export function LudoPauseModal({
  open,
  isOnline,
  muted,
  speed,
  boardTheme,
  onResume,
  onRestart,
  onToggleMute,
  onCycleSpeed,
  onSelectTheme,
  onOpenRules,
  onRequestLeave,
}: LudoPauseModalProps) {
  if (!open) return null;

  return (
    <div className="ld-modal-backdrop" role="dialog" aria-modal="true" data-testid="ludo-pause-modal">
      <div className="ld-modal-card">
        <h3 className="ld-modal-title">Tạm Dừng Cờ Cá Ngựa HD</h3>
        <p className="ld-modal-sub">
          Phím tắt: Space lắc/đi, 1-4 chọn ngựa, Tab đổi nước đi, M tắt âm thanh.
        </p>

        <div className="ld-theme-section">
          <div className="ld-section-label">Chủ Đề Bàn Cờ</div>
          <div className="ld-theme-grid">
            {LUDO_THEME_ORDER.map((tId) => {
              const pal = LUDO_BOARD_THEMES[tId];
              const active = boardTheme === tId;
              return (
                <button
                  key={tId}
                  type="button"
                  className={`ld-theme-chip ${active ? 'ld-theme-chip--active' : ''}`}
                  onClick={() => onSelectTheme(tId)}
                >
                  <span
                    className="ld-theme-dot"
                    style={{ background: pal.frameTrim }}
                  />
                  <span>{pal.labelVi}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="ld-modal-actions">
          <button type="button" className="ld-btn ld-btn--primary" onClick={onResume}>
            Tiếp Tục
          </button>
          {!isOnline && (
            <button type="button" className="ld-btn ld-btn--secondary" onClick={onRestart}>
              Chơi Lại Từ Đầu
            </button>
          )}
          <div className="ld-modal-row">
            <button type="button" className="ld-btn ld-btn--secondary" onClick={onToggleMute}>
              {muted ? 'Bật Âm Thanh' : 'Tắt Âm Thanh'}
            </button>
            <button type="button" className="ld-btn ld-btn--secondary" onClick={onCycleSpeed}>
              Tốc Độ: {speed}x
            </button>
          </div>
          <button type="button" className="ld-btn ld-btn--secondary" onClick={onOpenRules}>
            Xem Luật Chơi
          </button>
          <button type="button" className="ld-btn ld-btn--danger" onClick={onRequestLeave}>
            Rời Trận
          </button>
        </div>
      </div>
    </div>
  );
}

export interface LudoRulesModalProps {
  open: boolean;
  mode: LudoGameMode;
  onClose: () => void;
}

export function LudoRulesModal({ open, mode, onClose }: LudoRulesModalProps) {
  if (!open) return null;

  return (
    <div className="ld-modal-backdrop" role="dialog" aria-modal="true" data-testid="ludo-rules-modal">
      <div className="ld-modal-card">
        <div className="ld-modal-head">
          <h3 className="ld-modal-title">Luật Cờ Cá Ngựa Việt Nam</h3>
          <button type="button" className="ld-icon-close" onClick={onClose} aria-label="Đóng luật">
            ✕
          </button>
        </div>
        <div className="ld-rules-body">
          <p className="ld-rules-tag">
            Chế độ hiện tại:{' '}
            <strong>
              {mode === 'turbo_arcade'
                ? 'Turbo Arcade (1 Xúc Xắc)'
                : 'Truyền Thống VN (2 Xúc Xắc)'}
            </strong>
          </p>
          <ul className="ld-rules-list">
            <li>
              <strong>Xuất Chuồng &amp; Đổ Tiếp:</strong>{' '}
              {mode === 'turbo_arcade'
                ? 'Lắc được 1 hoặc 6 để ra chuồng; chỉ được đổ tiếp khi ra 6 hoặc trúng ô May Mắn +1 Lượt (đá ngựa và về đích không cộng lượt).'
                : 'Chỉ được đổ tiếp khi lắc Đôi (1-1 đến 6-6) hoặc cặp 1-6 (dùng để ra chuồng). Đá ngựa và khóa vương miện không cộng thêm lượt.'}
            </li>
            <li>
              <strong>Cản Ngựa &amp; Đá Ngựa Chính Xác:</strong> Không được nhảy qua bất kỳ quân
              ngựa nào (kể cả quân mình hoặc đối thủ) trên đường chạy. Muốn đá ngựa đối thủ, phải
              có đúng 1 viên xúc xắc trùng với số bước tới ô đối thủ (không đá bằng tổng 2 viên;
              trừ 4 ô Sao An Toàn ★ hoặc ngựa có Khiên).
            </li>
            <li>
              <strong>Cửa Chuồng &amp; Leo Bậc Từ Từ:</strong> Ngựa phải dừng đúng ô cửa chuồng
              trước khi vào thang 1..6 (không đi lố qua cửa chuồng). Từ cửa chuồng, dùng đúng 1
              viên xúc xắc để vào thẳng bậc tương ứng (VD: ra 6 lên thẳng bậc 6, ra 2 vào bậc 2).
              Khi đã ở bậc k trong chuồng, phải đổ đúng mặt k+1 để leo từng bậc một (VD: ở bậc 2
              cần ra 3 -&gt; 4 -&gt; 5 -&gt; 6) và khóa vương miện giảm dần{' '}
              <strong>6 -&gt; 5 -&gt; 4 -&gt; 3</strong> để thắng trận!
            </li>
            {mode === 'classic_vn' ? (
              <li>
                <strong>Tam Đôi Mất Lượt:</strong> Lắc 3 đôi liên tiếp sẽ bị phạm luật và mất lượt
                ngay lập tức.
              </li>
            ) : (
              <li>
                <strong>Ô Turbo Đặc Biệt:</strong> Ô <strong>+3</strong> đẩy ngựa tiến tối đa 3
                bước (dừng trước quân cản); ô <strong>?</strong> tặng Khiên Bảo Vệ, +1 Lượt, +2
                Bước hoặc Kho Báu +120 điểm.
              </li>
            )}
          </ul>
        </div>
        <div className="ld-modal-actions">
          <button type="button" className="ld-btn ld-btn--primary" onClick={onClose}>
            Đã Hiểu
          </button>
        </div>
      </div>
    </div>
  );
}

export interface LudoLeaveModalProps {
  open: boolean;
  isOnline: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LudoLeaveModal({
  open,
  isOnline,
  onCancel,
  onConfirm,
}: LudoLeaveModalProps) {
  if (!open) return null;

  return (
    <div className="ld-modal-backdrop" role="dialog" aria-modal="true" data-testid="ludo-leave-modal">
      <div className="ld-modal-card">
        <h3 className="ld-modal-title">Thoát Cờ Cá Ngựa HD?</h3>
        <p className="ld-modal-sub">
          {isOnline
            ? 'Rời phòng trực tuyến ngay bây giờ sẽ kết thúc phiên chơi của bạn.'
            : 'Ván chơi offline hiện tại sẽ kết thúc nếu bạn rời khỏi bàn cờ.'}
        </p>
        <div className="ld-modal-row">
          <button type="button" className="ld-btn ld-btn--secondary" onClick={onCancel}>
            Ở Lại
          </button>
          <button
            type="button"
            className="ld-btn ld-btn--danger"
            data-testid="ludo-leave-confirm-btn"
            onClick={onConfirm}
          >
            Thoát Ngay
          </button>
        </div>
      </div>
    </div>
  );
}

export interface LudoResultModalProps {
  state: LudoGameState;
  localActorId: string;
  verifiedResult: GameResultEnvelope | null;
  rematchPending: boolean;
  onRematch: () => void;
  onClose: () => void;
}

export function LudoResultModal({
  state,
  localActorId,
  verifiedResult,
  rematchPending,
  onRematch,
  onClose,
}: LudoResultModalProps) {
  const me = state.players.find((p) => p.id === localActorId) ?? state.players[0];
  const badge = resolveVerifiedBadgeMeta(verifiedResult, 'vi');
  const outcome =
    verifiedResult?.outcome ??
    (state.isDraw ? 'draw' : state.winnerId === me?.id ? 'win' : 'loss');

  const heading =
    outcome === 'win'
      ? 'CHIẾN THẮNG LỊCH SỬ!'
      : outcome === 'draw'
        ? 'HÒA KỊCH TÍNH!'
        : 'VỀ NHÌ ĐẦY TIẾC NUỐI!';

  const rankedPlayers = [...state.players].sort((a, b) => {
    if (a.rank && b.rank && a.rank !== b.rank) return a.rank - b.rank;
    if (a.horsesFinished !== b.horsesFinished) return b.horsesFinished - a.horsesFinished;
    if (a.captures !== b.captures) return b.captures - a.captures;
    return b.score - a.score;
  });

  const myStanding = verifiedResult?.standings.find((s) => s.playerId === me?.id);
  const myElo = myStanding?.eloDelta ?? me?.eloDelta ?? 0;

  return (
    <div className="ld-modal-backdrop" role="dialog" aria-modal="true" data-testid="ludo-result-modal">
      <div className="ld-modal-card ld-result-card">
        <div className={`ld-result-banner ld-result-banner--${outcome}`}>{heading}</div>

        {badge && (
          <div
            className={`ld-verified-pill ld-verified-pill--${badge.tone}`}
            data-testid="ludo-verified-badge"
          >
            <span>{badge.label}</span>
            <span>#{badge.shortDigest}</span>
          </div>
        )}

        <div className="ld-stats-grid">
          <div className="ld-stat-box">
            <span className="ld-stat-label">Điểm</span>
            <strong className="ld-stat-value">{myStanding?.score ?? me?.score ?? 0}</strong>
          </div>
          <div className="ld-stat-box">
            <span className="ld-stat-label">ELO</span>
            <strong className="ld-stat-value">
              {myElo >= 0 ? `+${myElo}` : String(myElo)}
            </strong>
          </div>
          <div className="ld-stat-box">
            <span className="ld-stat-label">Về Đích</span>
            <strong className="ld-stat-value">{me?.horsesFinished ?? 0}/4</strong>
          </div>
          <div className="ld-stat-box">
            <span className="ld-stat-label">Đá Ngựa</span>
            <strong className="ld-stat-value">{me?.captures ?? 0}</strong>
          </div>
        </div>

        <div className="ld-standings-list">
          {rankedPlayers.map((p, idx) => {
            const vis = LUDO_SEAT_VISUALS[p.seatColor];
            const isMe = p.id === localActorId;
            return (
              <div
                key={p.id}
                className={`ld-standing-row ${isMe ? 'ld-standing-row--me' : ''}`}
              >
                <span className="ld-standing-rank">#{p.rank || idx + 1}</span>
                <span className="ld-seat-dot" style={{ background: vis.fill }} />
                <span className="ld-standing-name">
                  {p.displayName} {isMe ? '(Bạn)' : ''}
                </span>
                <span className="ld-standing-meta">
                  👑{p.horsesFinished}/4 | 💥{p.captures}
                </span>
                <strong className="ld-standing-score">{p.score}</strong>
              </div>
            );
          })}
        </div>

        <div className="ld-modal-actions">
          <button
            type="button"
            className="ld-btn ld-btn--primary"
            data-testid="ludo-rematch-btn"
            disabled={rematchPending}
            onClick={onRematch}
          >
            {rematchPending ? 'Đang Tạo Ván Mới...' : 'Đấu Lại Ngay'}
          </button>
          <button type="button" className="ld-btn ld-btn--secondary" onClick={onClose}>
            Về Sảnh Cờ Cá Ngựa
          </button>
        </div>
      </div>
    </div>
  );
}
