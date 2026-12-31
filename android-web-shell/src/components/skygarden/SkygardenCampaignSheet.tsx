import { memo, useState } from 'react';
import {
  CAMPAIGN_PROP_SPRITES,
  CAMPAIGN_STAGES,
  CHAPTER_CHESTS,
  DAILY_CHESTS,
  GARDEN_PASS_TIERS,
  SKYGARDEN_UI_ICON_SPRITES,
  SPECIAL_ICON_SPRITES,
  STREAK_DAYS,
  getMasteryRank,
} from './skygardenCatalog';
import {
  countCompletedDailyQuests,
  floorDivInt,
  totalCampaignStars,
} from './skygardenCore';
import { SkygardenSprite } from './SkygardenSprite';
import type { SkygardenActionPayload, SkygardenState } from './skygardenTypes';

export interface SkygardenCampaignSheetProps {
  garden: SkygardenState;
  onAction: (payload: SkygardenActionPayload) => void;
  onStartStage?: (stageId: string) => void;
}

const CHAPTER_NAMES = [
  'Chương 1: Bình Minh Mây',
  'Chương 2: Xưởng Sương Mai',
  'Chương 3: Đỉnh Lửa & Lai Giống',
  'Chương 4: Vườn Anh Đào Bay',
  'Chương 5: Thánh Địa Cực Quang',
  'Chương 6: Vương Quốc Ngân Hà',
] as const;

export const SkygardenCampaignSheet = memo(function SkygardenCampaignSheet({
  garden,
  onAction,
  onStartStage,
}: SkygardenCampaignSheetProps) {
  const [sub, setSub] = useState<'map' | 'quests' | 'streak' | 'pass'>('map');
  const [chapter, setChapter] = useState<number>(1);

  const starsTotal = totalCampaignStars(garden);
  const completedQuests = countCompletedDailyQuests(garden);
  const masteryPoints = garden.gardenPass?.points ?? 0;
  const rank = getMasteryRank(masteryPoints);
  const todayKey = floorDivInt(Math.floor(Date.now() / 1000), 86400);
  const streakClaimedToday = (garden.streak?.lastClaimDayKey ?? 0) === todayKey;
  const curStreakDay = garden.streak?.day ?? 0;

  return (
    <div className="sg-drawer-body">
      <div className="sg-sub-tabs">
        <button
          type="button"
          className={sub === 'map' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('map')}
        >
          <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.campaign_flag} size={16} />
          <span>{`18 Ải (${starsTotal}/54★)`}</span>
        </button>
        <button
          type="button"
          className={sub === 'quests' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('quests')}
        >
          <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.sky_treasure_chest} size={16} />
          <span>{`Nhiệm Vụ (${completedQuests}/6)`}</span>
        </button>
        <button
          type="button"
          className={sub === 'streak' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('streak')}
        >
          <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.star_lit} size={16} />
          <span>7 Ngày</span>
        </button>
        <button
          type="button"
          className={sub === 'pass' ? 'sg-pill sg-pill--active sg-icon-btn' : 'sg-pill sg-icon-btn'}
          onClick={() => setSub('pass')}
        >
          <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.mastery_crown} size={16} />
          <span>Vé 30 Bậc</span>
        </button>
      </div>

      {sub === 'map' && (
        <>
          <div className="sg-chapter-strip">
            {[1, 2, 3, 4, 5, 6].map((ch) => (
              <button
                key={ch}
                type="button"
                className={chapter === ch ? 'sg-ch-btn sg-ch-btn--active' : 'sg-ch-btn'}
                onClick={() => setChapter(ch)}
              >
                {`Ch.${ch}`}
              </button>
            ))}
          </div>

          <div className="sg-banner-card">
            <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.campaign_flag} size={42} alt="Hành Trình Mây" />
            <div className="sg-banner-copy">
              <strong>{CHAPTER_NAMES[chapter - 1]}</strong>
              <span className="sg-muted">{`Tổng Sao Hành Trình: ${starsTotal}/54 ★ (Dùng sao mở tầng mây miễn phí!)`}</span>
            </div>
          </div>

          <div className="sg-list">
            {CAMPAIGN_STAGES.filter((st) => st.chapter === chapter).map((st) => {
              const earned = garden.campaign?.starsByStage?.[st.id] ?? 0;
              const prevStage = st.index > 1 ? CAMPAIGN_STAGES[st.index - 2] : null;
              const unlocked =
                !prevStage || (garden.campaign?.starsByStage?.[prevStage.id] ?? 0) >= 1;
              return (
                <div
                  key={st.id}
                  className={
                    unlocked
                      ? st.isBoss
                        ? 'sg-stage-card sg-stage-card--boss'
                        : 'sg-stage-card'
                      : 'sg-stage-card sg-item-card--locked'
                  }
                >
                  <div className="sg-stage-top">
                    <SkygardenSprite
                      coord={
                        st.isBoss
                          ? SPECIAL_ICON_SPRITES.icon_boss_crow
                          : CAMPAIGN_PROP_SPRITES.campaign_flag
                      }
                      size={40}
                      alt={st.titleVi}
                      dimmed={!unlocked}
                    />
                    <div className="sg-list-main">
                      <strong>
                        {`${st.id} · ${st.titleVi}${st.isBoss ? ' [BOSS]' : st.isFestival ? ' [LỄ HỘI]' : ''}`}
                      </strong>
                      <span className="sg-muted">{st.mechanicVi}</span>
                      <div className="sg-star-row">
                        {[1, 2, 3].map((k) => (
                          <SkygardenSprite
                            key={k}
                            coord={
                              earned >= k
                                ? CAMPAIGN_PROP_SPRITES.star_lit
                                : CAMPAIGN_PROP_SPRITES.star_empty
                            }
                            size={16}
                          />
                        ))}
                        <span className="sg-muted">{`3★: ${st.masteryRewardLabelVi}`}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!unlocked || !onStartStage}
                      className="sg-btn sg-btn--primary sg-btn--compact"
                      onClick={() => onStartStage?.(st.id)}
                    >
                      {unlocked ? (earned > 0 ? 'Chơi lại' : 'Vào ải') : 'Khóa'}
                    </button>
                  </div>
                  <div className="sg-stage-goals">
                    <span>{`★1: ${st.star1LabelVi}`}</span>
                    <span>{`★2: ${st.star2LabelVi}`}</span>
                    <span>{`★3: ${st.star3LabelVi}`}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sg-sub-section">
            <div className="sg-sub-title">6 Rương Sao Chương</div>
            <div className="sg-visual-grid">
              {CHAPTER_CHESTS.map((chest) => {
                const claimed = Boolean(garden.campaign?.claimedChapterChests?.[chest.id]);
                const ready = !claimed && starsTotal >= chest.starsRequired;
                return (
                  <div key={chest.id} className="sg-item-card">
                    <div className="sg-item-card-top">
                      <SkygardenSprite
                        coord={CAMPAIGN_PROP_SPRITES.sky_treasure_chest}
                        size={36}
                        dimmed={claimed}
                      />
                      <div className="sg-item-card-info">
                        <strong className="sg-item-title">{chest.titleVi}</strong>
                        <span className="sg-muted">
                          {`+${chest.rewardGold}V · +${chest.rewardGems} Ngọc`}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!ready}
                      className={
                        claimed
                          ? 'sg-btn sg-btn--muted sg-btn--compact'
                          : 'sg-btn sg-btn--success sg-btn--compact'
                      }
                      onClick={() => onAction({ type: 'claim_chapter_chest', chapterId: chest.id })}
                    >
                      {claimed ? 'Đã mở' : ready ? 'Mở Rương' : `${starsTotal}/${chest.starsRequired}★`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {sub === 'quests' && (
        <>
          <div className="sg-sub-section">
            <div className="sg-sub-title">{`3 Rương Mốc Ngày (${completedQuests}/6 hoàn thành)`}</div>
            <div className="sg-daily-chest-row">
              {DAILY_CHESTS.map((ch) => {
                const claimed = Boolean(garden.dailyChestsClaimed?.[ch.id]);
                const ready = !claimed && completedQuests >= ch.requiredCount;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={!ready}
                    className={ready ? 'sg-daily-chest sg-daily-chest--ready' : 'sg-daily-chest'}
                    onClick={() => onAction({ type: 'claim_daily_chest', chestId: ch.id })}
                  >
                    <SkygardenSprite
                      coord={CAMPAIGN_PROP_SPRITES.sky_treasure_chest}
                      size={32}
                      dimmed={claimed}
                    />
                    <strong>{`${ch.requiredCount}/6`}</strong>
                    <small>{claimed ? 'Đã mở' : `+${ch.rewardGems} Ngọc`}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sg-list">
            {garden.dailyQuests.map((q) => (
              <div key={q.id} className="sg-list-row">
                <div className="sg-list-main">
                  <strong>{q.labelVi}</strong>
                  <div className="sg-reward-strip">
                    <span className="sg-muted">{`${q.progress}/${q.target}`}</span>
                    <span className="sg-reward-chip">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={13} />
                      <span>{`+${q.rewardGold}V`}</span>
                    </span>
                    <span className="sg-reward-chip">
                      <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={13} />
                      <span>{`+${q.rewardGems}`}</span>
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={q.claimed || q.progress < q.target}
                  className={q.claimed ? 'sg-btn sg-btn--muted sg-btn--compact' : 'sg-btn sg-btn--success sg-btn--compact'}
                  onClick={() => onAction({ type: 'claim_quest', questId: q.id })}
                >
                  {q.claimed ? 'Đã nhận' : 'Nhận'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {sub === 'streak' && (
        <div className="sg-sub-section">
          <div className="sg-banner-card">
            <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.star_lit} size={42} alt="Điểm danh 7 ngày" />
            <div className="sg-banner-copy">
              <strong>{`Chuỗi Đăng Nhập 7 Ngày (Ngày ${curStreakDay}/7)`}</strong>
              <span className="sg-muted">Điểm danh mỗi ngày nhận Vật Phẩm, Ngọc Mây & Cối Xay Gió!</span>
            </div>
            <button
              type="button"
              disabled={streakClaimedToday}
              className="sg-btn sg-btn--success sg-btn--compact"
              onClick={() => onAction({ type: 'claim_streak' })}
            >
              {streakClaimedToday ? 'Đã nhận' : 'Điểm danh'}
            </button>
          </div>
          <div className="sg-visual-grid">
            {STREAK_DAYS.map((d) => {
              const done = curStreakDay >= d.day;
              return (
                <div
                  key={d.day}
                  className={done ? 'sg-item-card sg-item-card--active' : 'sg-item-card'}
                >
                  <div className="sg-item-card-top">
                    <SkygardenSprite
                      coord={
                        d.day === 7
                          ? CAMPAIGN_PROP_SPRITES.sky_treasure_chest
                          : CAMPAIGN_PROP_SPRITES.star_lit
                      }
                      size={32}
                      dimmed={!done}
                    />
                    <div className="sg-item-card-info">
                      <strong className="sg-item-title">{d.labelVi}</strong>
                      <span className="sg-muted">
                        {[
                          d.rewardGold > 0 ? `+${d.rewardGold}V` : '',
                          d.rewardStarDust > 0 ? `+${d.rewardStarDust} Bụi` : '',
                          d.rewardGems > 0 ? `+${d.rewardGems} Ngọc` : '',
                          d.decorId ? '+Trang trí' : d.boosterId ? '+Vật phẩm' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {sub === 'pass' && (
        <div className="sg-sub-section">
          <div className="sg-banner-card">
            <SkygardenSprite coord={CAMPAIGN_PROP_SPRITES.mastery_crown} size={46} alt={rank.titleVi} />
            <div className="sg-banner-copy">
              <strong style={{ color: rank.badgeColor }}>{`Danh Hiệu: ${rank.titleVi}`}</strong>
              <span className="sg-muted">
                {`Điểm Tinh Thông: ${masteryPoints.toLocaleString('en-US')} (100% Miễn phí 30 Bậc)`}
              </span>
            </div>
          </div>
          <div className="sg-list">
            {GARDEN_PASS_TIERS.map((tier) => {
              const claimed = Boolean(garden.gardenPass?.claimedTiers?.[tier.tier]);
              const ready = !claimed && masteryPoints >= tier.pointsRequired;
              return (
                <div key={tier.tier} className="sg-list-row">
                  <div className="sg-list-main">
                    <strong>{`Bậc ${tier.tier}${tier.titleVi ? ` · ${tier.titleVi}` : ''}`}</strong>
                    <span className="sg-muted">
                      {`${tier.pointsRequired}đ · +${tier.rewardGold}V · +${tier.rewardStarDust} Bụi · +${tier.rewardGems} Ngọc${tier.rewardKind ? ` · +Quà đặc biệt` : ''}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    className={
                      claimed
                        ? 'sg-btn sg-btn--muted sg-btn--compact'
                        : 'sg-btn sg-btn--accent sg-btn--compact'
                    }
                    onClick={() => onAction({ type: 'claim_garden_pass', passTier: tier.tier })}
                  >
                    {claimed ? 'Đã nhận' : ready ? 'Nhận' : 'Chưa đủ'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
