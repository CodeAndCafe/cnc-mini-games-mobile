import { memo } from 'react';
import { CAMPAIGN_PROP_SPRITES, SKYGARDEN_UI_ICON_SPRITES } from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import type { CampaignRunState, OfflineCatchupSummary } from './skygardenTypes';

export interface SkygardenOfflineModalProps {
  summary: OfflineCatchupSummary | null;
  onCollectAndClose: () => void;
  onCloseOnly: () => void;
}

function formatAwayDuration(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 0) return `${hrs} giờ ${mins} phút`;
  return `${mins} phút`;
}

export const SkygardenOfflineModal = memo(function SkygardenOfflineModal({
  summary,
  onCollectAndClose,
  onCloseOnly,
}: SkygardenOfflineModalProps) {
  if (!summary) return null;

  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Tổng kết ngoại tuyến">
      <div className="sg-modal-card sg-cozy-modal">
        <div className="sg-modal-hero">
          <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.offline_sun_clock} size={58} alt="Ngoại tuyến" />
          <div>
            <h3 className="sg-modal-title">Chào Mừng Trở Lại Vườn Mây!</h3>
            <p className="sg-modal-sub">{`Bạn vừa vắng mặt ${formatAwayDuration(summary.elapsedSec)}`}</p>
          </div>
        </div>

        <div className="sg-offline-grid">
          <div className="sg-offline-stat">
            <strong>{summary.ripePlotIndices.length}</strong>
            <span>Hoa đã chín rộ</span>
          </div>
          <div className="sg-offline-stat">
            <strong>{summary.readyCrafts}</strong>
            <span>Đặc sản chờ nhận</span>
          </div>
          <div className="sg-offline-stat">
            <strong>{summary.pestsBlockedEstimate}</strong>
            <span>Sâu bị Linh Thú chặn</span>
          </div>
          <div className="sg-offline-stat">
            <strong>{`${summary.estimatedGoldValue.toLocaleString('en-US')}V`}</strong>
            <span>Ước tính giá trị</span>
          </div>
        </div>

        {summary.readyHybrid && (
          <div className="sg-banner-card">
            <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.star_lit} size={28} />
            <span className="sg-muted">Bàn Lai Tạo đã hoàn thành hạt giống bí mật!</span>
          </div>
        )}

        <div className="sg-modal-actions">
          {summary.ripePlotIndices.length > 0 ? (
            <button type="button" className="sg-btn sg-btn--success" onClick={onCollectAndClose}>
              Thu Hoạch Nhanh & Tiếp Tục!
            </button>
          ) : (
            <button type="button" className="sg-btn sg-btn--primary" onClick={onCloseOnly}>
              Vào Vườn Ngay!
            </button>
          )}
          {summary.ripePlotIndices.length > 0 && (
            <button type="button" className="sg-btn sg-btn--muted" onClick={onCloseOnly}>
              Để sau
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export interface SkygardenCampaignResultModalProps {
  run: CampaignRunState | null;
  onReplay: () => void;
  onReturnGarden: () => void;
}

export const SkygardenCampaignResultModal = memo(function SkygardenCampaignResultModal({
  run,
  onReplay,
  onReturnGarden,
}: SkygardenCampaignResultModalProps) {
  if (!run || run.phase !== 'finished') return null;
  const won = run.earnedStars >= 1;

  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kết quả ải Hành Trình">
      <div className="sg-modal-card sg-cozy-modal">
        <div className="sg-campaign-stars-big">
          {[1, 2, 3].map((k) => (
            <SkygardenSprite
              key={k}
              coord={
                run.earnedStars >= k
                  ? CAMPAIGN_PROP_SPRITES.star_lit
                  : CAMPAIGN_PROP_SPRITES.star_empty
              }
              size={46}
            />
          ))}
        </div>

        <h3 className="sg-modal-title" style={{ textAlign: 'center' }}>
          {won
            ? `HOÀN THÀNH ẢI ${run.stage.id}: ${run.stage.titleVi.toUpperCase()}!`
            : `CHƯA ĐẠT SAO - ẢI ${run.stage.id}`}
        </h3>

        <p className="sg-modal-sub" style={{ textAlign: 'center' }}>
          {`Thịnh Vượng: ${run.metrics.prosperityScore.toLocaleString('en-US')} · Thu hoạch: ${run.metrics.harvests} · Khí Cầu: ${run.metrics.airshipsLaunched}`}
        </p>

        {won && (
          <div className="sg-reward-strip" style={{ justifyContent: 'center' }}>
            <span className="sg-reward-chip">
              <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={16} />
              <span>{`+${run.stage.firstClearGold}V`}</span>
            </span>
            <span className="sg-reward-chip">
              <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_stardust} size={16} />
              <span>{`+${run.stage.firstClearDust} Bụi`}</span>
            </span>
            {run.earnedStars === 3 && (
              <span className="sg-reward-chip">
                <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.sky_treasure_chest} size={16} />
                <span>{`3★ ${run.stage.masteryRewardLabelVi}`}</span>
              </span>
            )}
          </div>
        )}

        <div className="sg-modal-actions">
          <button type="button" className="sg-btn sg-btn--primary" onClick={onReplay}>
            Chơi lại ải
          </button>
          <button type="button" className="sg-btn sg-btn--success" onClick={onReturnGarden}>
            Về Vườn Chính
          </button>
        </div>
      </div>
    </div>
  );
});
