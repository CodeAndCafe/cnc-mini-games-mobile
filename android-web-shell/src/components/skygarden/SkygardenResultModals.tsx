import { memo } from 'react';
import type { GameResultEnvelope } from '../../lib/gameResultCore';
import { CAMPAIGN_PROP_SPRITES, CAMPAIGN_STAGES } from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import type {
  CampaignRunState,
  SkygardenRoomLobby,
  SkygardenRoomPlayerState,
  SkygardenRoomState,
} from './skygardenTypes';

const num = (n: number) => n.toLocaleString('vi-VN');

export interface SkygardenCampaignResultModalProps {
  run: CampaignRunState | null;
  /** Stars this stage already had, so rewards that were claimed before are not promised again. */
  previousStars: number;
  onStart: (stageId: string) => void;
  onReturnGarden: () => void;
}

export const SkygardenCampaignResultModal = memo(function SkygardenCampaignResultModal({
  run,
  previousStars,
  onStart,
  onReturnGarden,
}: SkygardenCampaignResultModalProps) {
  if (!run || run.phase !== 'finished') return null;
  const { stage, earnedStars: stars, metrics } = run;
  const passed = stars >= 1;
  const next = passed ? CAMPAIGN_STAGES[stage.index] : undefined;
  const rewards = [
    previousStars === 0
      ? `+${num(stage.firstClearGold)} vàng, +${num(stage.firstClearDust)} bụi sao${
          stage.firstClearGems > 0 ? `, +${stage.firstClearGems} ngọc` : ''
        }`
      : '',
    stars === 3 && previousStars < 3 ? stage.masteryRewardLabelVi : '',
  ].filter(Boolean);

  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kết quả ải Hành Trình">
      <div className="sg-modal-card sg-cozy-modal">
        <div className="sg-campaign-stars-big">
          {[1, 2, 3].map((k) => (
            <SkygardenSprite
              key={k}
              coord={stars >= k ? CAMPAIGN_PROP_SPRITES.star_lit : CAMPAIGN_PROP_SPRITES.star_empty}
              size={46}
            />
          ))}
        </div>
        <h3 className="sg-modal-title sg-center">
          {passed ? `Qua ải ${stage.id}: ${stage.titleVi}` : `Ải ${stage.id} chưa đạt sao nào`}
        </h3>
        <ul className="sg-goal-list">
          {[stage.star1LabelVi, stage.star2LabelVi, stage.star3LabelVi].map((label, i) => (
            <li key={label} className={stars > i ? 'sg-goal sg-goal--done' : 'sg-goal'}>
              {`${stars > i ? '✓' : '○'} ${i + 1} sao: ${label}`}
            </li>
          ))}
        </ul>
        <p className="sg-modal-sub sg-center">
          {`Thịnh vượng ${num(metrics.prosperityScore)}, thu hoạch ${metrics.harvests}, đặc sản ${metrics.productsCrafted}`}
        </p>
        {passed && (
          <p className="sg-modal-sub sg-center">
            {rewards.length > 0
              ? `Phần thưởng: ${rewards.join(' · ')}`
              : 'Đã nhận thưởng ải này trước đó, lần này chỉ nhận kinh nghiệm.'}
          </p>
        )}
        <div className="sg-modal-actions">
          <button type="button" className="sg-btn sg-btn--muted" onClick={() => onStart(run.stageId)}>
            Chơi lại
          </button>
          <button type="button" className="sg-btn sg-btn--sky" onClick={onReturnGarden}>
            Về vườn
          </button>
          {next && (
            <button type="button" className="sg-btn sg-btn--success" onClick={() => onStart(next.id)}>
              {`Ải ${next.id}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export interface SkygardenMatchResultModalProps {
  match: SkygardenRoomState | null;
  ranking: SkygardenRoomPlayerState[];
  selfId: string | null;
  envelope: GameResultEnvelope | null;
  rematchOffered: boolean;
  busy: boolean;
  onRematch: () => void;
  onExit: () => void;
}

export const SkygardenMatchResultModal = memo(function SkygardenMatchResultModal({
  match,
  ranking,
  selfId,
  envelope,
  rematchOffered,
  busy,
  onRematch,
  onExit,
}: SkygardenMatchResultModalProps) {
  if (!match || match.phase !== 'finished') return null;
  const coop = match.mode === 'coop_beanstalk';
  const place = Math.max(1, ranking.findIndex((p) => p.id === selfId) + 1);
  const title = coop
    ? match.coopWon
      ? 'Cả đội đã đạt mục tiêu!'
      : 'Chưa đạt mục tiêu của đội'
    : !match.winnerId
      ? 'Hòa!'
      : match.winnerId === selfId
        ? 'Bạn thắng!'
        : `Bạn về thứ ${place}`;
  const elo = envelope?.standings.find((s) => s.playerId === selfId)?.eloDelta ?? 0;

  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kết quả trận đấu">
      <div className="sg-modal-card sg-cozy-modal">
        <h3 className="sg-modal-title sg-center">{title}</h3>
        {coop && (
          <p className="sg-modal-sub sg-center">{`Điểm cả đội: ${num(match.coopScore)} / ${num(match.coopGoal)}`}</p>
        )}
        <ol className="sg-standings">
          {ranking.map((p, i) => (
            <li key={p.id} className={p.id === selfId ? 'sg-standing sg-standing--me' : 'sg-standing'}>
              <span className="sg-standing-rank">{i + 1}</span>
              <span className="sg-standing-name">{p.id === selfId ? `${p.displayName} (bạn)` : p.displayName}</span>
              <strong>{num(p.prosperityScore)}</strong>
            </li>
          ))}
        </ol>
        {elo !== 0 && <p className="sg-modal-sub sg-center">{`Điểm hạng: ${elo > 0 ? '+' : ''}${elo}`}</p>}
        {envelope && !envelope.rankedEligible && (
          <p className="sg-modal-sub sg-center">Trận này chơi ngoại tuyến nên không tính điểm hạng.</p>
        )}
        {rematchOffered && <p className="sg-modal-sub sg-center">Có người trong phòng muốn đấu lại!</p>}
        <div className="sg-modal-actions">
          <button type="button" className="sg-btn sg-btn--muted" onClick={onExit}>
            Về sảnh
          </button>
          <button type="button" className="sg-btn sg-btn--success" disabled={busy} onClick={onRematch}>
            {rematchOffered ? 'Vào đấu lại' : 'Đấu lại'}
          </button>
        </div>
      </div>
    </div>
  );
});

/** Shown until the match itself arrives: connecting, or a rematch room that is filling up. */
export function SkygardenRoomWaiting({
  lobby,
  busy,
  onStart,
  onExit,
}: {
  lobby: SkygardenRoomLobby | null;
  busy: boolean;
  onStart: () => void;
  onExit: () => void;
}) {
  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Phòng chờ">
      <div className="sg-modal-card sg-cozy-modal">
        <h3 className="sg-modal-title sg-center">{lobby ? 'Chờ mọi người vào phòng' : 'Đang vào phòng...'}</h3>
        {lobby && (
          <>
            <p className="sg-modal-sub sg-center">{`${lobby.names.length}/${lobby.maxPlayers} người chơi`}</p>
            <ol className="sg-standings">
              {lobby.names.map((name, i) => (
                <li key={`${name}-${i}`} className="sg-standing">
                  <span className="sg-standing-rank">{i + 1}</span>
                  <span className="sg-standing-name">{name}</span>
                </li>
              ))}
            </ol>
            {!lobby.iAmHost && <p className="sg-modal-sub sg-center">Chủ phòng sẽ bắt đầu trận.</p>}
          </>
        )}
        <div className="sg-modal-actions">
          <button type="button" className="sg-btn sg-btn--muted" onClick={onExit}>
            Rời phòng
          </button>
          {lobby?.iAmHost && (
            <button type="button" className="sg-btn sg-btn--success" disabled={busy} onClick={onStart}>
              Bắt đầu
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
