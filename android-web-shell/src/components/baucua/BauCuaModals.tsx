import {
  resolveVerifiedBadgeMeta,
  type GameResultEnvelope,
} from '../../lib/gameResultVerifier';
import { computeBauCuaHotColdStats } from './baucuaEngine';
import {
  BAUCUA_FACES,
  BAUCUA_FACE_META,
  BAUCUA_MODE_CONFIGS,
  type BauCuaGameState,
  type BauCuaStanding,
} from './baucuaTypes';
import './baucuaModals.css';

export interface BauCuaModalsProps {
  state: BauCuaGameState;
  myActorId: string;
  showRules: boolean;
  showHistory: boolean;
  verifiedResult: GameResultEnvelope | null;
  rematchLoading: boolean;
  isOnline: boolean;
  onCloseRules: () => void;
  onCloseHistory: () => void;
  onPlayAgain: () => void;
  onExit: () => void;
}

export function BauCuaModals({
  state,
  myActorId,
  showRules,
  showHistory,
  verifiedResult,
  rematchLoading,
  isOnline,
  onCloseRules,
  onCloseHistory,
  onPlayAgain,
  onExit,
}: BauCuaModalsProps) {
  const hotStats = computeBauCuaHotColdStats(state.history);
  const badgeMeta = resolveVerifiedBadgeMeta(verifiedResult, 'vi');
  const standings: BauCuaStanding[] = state.standings;
  const myStanding = standings.find((s) => s.playerId === myActorId) ?? standings[0];

  return (
    <>
      {showRules && (
        <div className="bc-modal-backdrop" onClick={onCloseRules}>
          <div className="bc-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bc-modal-head">
              <h3>Luật Chơi Bầu Cua Tôm Cá 3D</h3>
              <button type="button" className="bc-modal-close" onClick={onCloseRules}>
                ✕
              </button>
            </div>
            <div className="bc-rules-body">
              <p>
                <strong>Chế độ hiện tại:</strong> {BAUCUA_MODE_CONFIGS[state.mode].labelVi} ({state.totalRounds} ván, vốn {state.startingCoins} Xu).
              </p>
              <ul>
                <li>Trúng 1 mặt: lời x1 tiền cược; 2 mặt: lời x2; <strong>Tam Bảo (3 mặt giống nhau)</strong>: thưởng thêm +2x (tổng lời x5)!</li>
                <li><strong>Linh Vật May Mắn</strong> mỗi ván: cộng thêm +1x tiền lời khi linh vật nổ.</li>
                <li><strong>Chuỗi Thắng Nóng</strong>: thắng liên tiếp 2 / 3 / 4+ ván thưởng thêm +10% / +20% / +35% tiền lời.</li>
                <li><strong>3 Thẻ Phép Tết</strong> (mỗi trận 1 lần): x2 Kim Bài (x2 lời ô cược cao nhất), Khiên Hộ Mệnh (hoàn 50% tiền thua), Bùa Linh Vật (+1x mặt tự chọn).</li>
                <li><strong>Sự Kiện Lễ Hội Nổ Hũ</strong>: Ván 3/9 Mưa Lì Xì (+150/+200 Xu), Ván 6 Xúc Xắc Vàng (viên #3 tính 2 mặt), Ván cuối Siêu Chung Kết (x2 lời & x2 giới hạn cược), Hũ Nổ Lì Xì nổ trọn khi ra Tam Bảo!</li>
                <li><strong>Phát Lộc Cứu Trợ</strong>: còn dưới 50 Xu trước ván kế tiếp sẽ được tiếp sức +200 Xu.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {showHistory && (
        <div className="bc-modal-backdrop" onClick={onCloseHistory}>
          <div className="bc-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bc-modal-head">
              <h3>Cầu Bầu Cua & Tỷ Lệ Nóng / Lạnh</h3>
              <button type="button" className="bc-modal-close" onClick={onCloseHistory}>
                ✕
              </button>
            </div>
            <div className="bc-hot-grid">
              {BAUCUA_FACES.map((f) => {
                const isHot = hotStats.hottestFace === f && hotStats.totalDice > 0;
                const isCold = hotStats.coldestFace === f && hotStats.totalDice > 0;
                return (
                  <div
                    key={`hc-${f}`}
                    className={`bc-hot-tile ${isHot ? 'bc-hot-tile--hot' : ''} ${isCold ? 'bc-hot-tile--cold' : ''}`}
                  >
                    <img src={BAUCUA_FACE_META[f].imagePath} alt={BAUCUA_FACE_META[f].labelVi} />
                    <span>{BAUCUA_FACE_META[f].labelVi}</span>
                    <strong>{hotStats.percents[f]}%</strong>
                    <small>{hotStats.counts[f]} lần</small>
                  </div>
                );
              })}
            </div>
            <div className="bc-history-list">
              {state.history.length === 0 ? (
                <p className="bc-muted-empty">Chưa có lịch sử lắc bát nào.</p>
              ) : (
                [...state.history].reverse().map((h) => (
                  <div key={`h-${h.round}`} className="bc-history-item">
                    <span className="bc-history-round">Ván {h.round}</span>
                    <div className="bc-history-dice">
                      {h.dice.map((d, i) => (
                        <img
                          key={`${h.round}-${i}`}
                          src={BAUCUA_FACE_META[d].imagePath}
                          alt={BAUCUA_FACE_META[d].labelVi}
                        />
                      ))}
                    </div>
                    {h.isTriple && <span className="bc-triple-pill">Tam Bảo</span>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {state.phase === 'finished' && (
        <div className="bc-modal-backdrop">
          <div className="bc-modal-card bc-modal-card--summary" data-testid="baucua-summary-modal">
            <div className="bc-summary-hero">
              <span className="bc-summary-eyebrow">TỔNG KẾT {state.totalRounds} VÁN BẦU CUA 3D</span>
              <h2 className="bc-summary-title">
                {myStanding && myStanding.rank === 1 ? 'ĐẠI THẮNG TẾT #1!' : `Hạng #${myStanding?.rank ?? '-'}`}
              </h2>
              {badgeMeta && (
                <div className={`bc-verified-badge bc-verified-badge--${badgeMeta.tone}`}>
                  <span>{badgeMeta.label}</span>
                  <small>{badgeMeta.detail}</small>
                </div>
              )}
            </div>

            <div className="bc-standings-list">
              {standings.map((s) => {
                const isMe = s.playerId === myActorId;
                const eloPrefix = s.eloDelta > 0 ? '+' : '';
                return (
                  <div
                    key={s.playerId}
                    className={`bc-standing-row ${isMe ? 'bc-standing-row--me' : ''}`}
                  >
                    <span className="bc-standing-rank">#{s.rank}</span>
                    <div className="bc-standing-main">
                      <strong>
                        {s.displayName} {isMe ? '(Bạn)' : ''}
                      </strong>
                      <small>
                        Lời ròng {s.netProfit >= 0 ? `+${s.netProfit}` : s.netProfit} Xu | {s.tripleHits} Tam Bảo
                      </small>
                    </div>
                    <div className="bc-standing-right">
                      <strong>{s.finalCoins.toLocaleString('en-US')} Xu</strong>
                      <span className={s.eloDelta >= 0 ? 'bc-delta-pos' : 'bc-delta-neg'}>
                        {eloPrefix}
                        {s.eloDelta} ELO
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bc-summary-actions">
              <button
                type="button"
                className="bc-btn bc-btn--primary"
                disabled={rematchLoading}
                onClick={onPlayAgain}
              >
                {rematchLoading ? 'Đang tạo ván...' : isOnline ? 'Đấu Lại' : 'Chơi Lại'}
              </button>
              <button type="button" className="bc-btn bc-btn--ghost" onClick={onExit}>
                Thoát
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
