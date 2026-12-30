import { memo, useState } from '@lynx-js/react';

import type {
  BomberGameMode,
  BomberLeaderboardEntry,
  BomberLeaderboardModeFilter,
  BomberMatchHistoryItem,
  LocalBomberStats,
} from '../../api/bomberMinigame';
import { NavIcon } from '../../components/NavIcons';
import type { TranslateFn } from '../../utils/time';

export interface BomberLeaderboardSectionProps {
  t: TranslateFn;
  entries: BomberLeaderboardEntry[];
  myEntry: BomberLeaderboardEntry | null;
  localStats: LocalBomberStats;
  history: BomberMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  modeFilter: BomberLeaderboardModeFilter;
  onChangeModeFilter: (next: BomberLeaderboardModeFilter) => void;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const MODE_FILTERS: ReadonlyArray<{ id: BomberLeaderboardModeFilter; labelKey: string }> = [
  { id: 'all', labelKey: 'minigame.bomber.filterAll' },
  { id: 'campaign', labelKey: 'minigame.bomber.filterCampaign' },
  { id: 'survival', labelKey: 'minigame.bomber.filterSurvival' },
  { id: 'pvp', labelKey: 'minigame.bomber.filterPvp' },
];

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'BM';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getModeLabel(mode: BomberGameMode, t: TranslateFn): string {
  if (mode === 'survival') return t('minigame.bomber.modeSurvival');
  if (mode === 'ai_battle') return t('minigame.bomber.modeAiBattle');
  if (mode === 'online_pvp') return t('minigame.bomber.modeOnline');
  return t('minigame.bomber.modeCampaign');
}

export const BomberLeaderboardSection = memo(function BomberLeaderboardSection({
  t,
  entries,
  myEntry,
  localStats,
  history,
  historyLoading,
  selfDisplayName,
  selfIsGuest,
  modeFilter,
  onChangeModeFilter,
  loading,
  error,
  onRefresh,
}: BomberLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const [emblemError, setEmblemError] = useState(false);

  const podiumEntries = entries.slice(0, 3);
  const restEntries = entries.slice(3);
  const orderedPodium: Array<{
    entry: BomberLeaderboardEntry;
    tier: 'gold' | 'silver' | 'bronze';
  }> = [];
  if (podiumEntries[1]) orderedPodium.push({ entry: podiumEntries[1], tier: 'silver' });
  if (podiumEntries[0]) orderedPodium.push({ entry: podiumEntries[0], tier: 'gold' });
  if (podiumEntries[2]) orderedPodium.push({ entry: podiumEntries[2], tier: 'bronze' });

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfStage = myEntry?.campaignBestStage ?? localStats.campaignBestStage;
  const selfBossKills = myEntry?.bossKills ?? localStats.bossKills;
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;

  return (
    <view className="card-surface minigame-lb-card bomber-lb-card">
      <view className="minigame-lb-header">
        <view className="minigame-lb-title-row">
          {!emblemError ? (
            <image
              className="minigame-lb-trophy-img"
              src="./minigames/bomber/trophy.webp"
              mode="aspectFit"
              binderror={() => setEmblemError(true)}
            />
          ) : (
            <NavIcon name="trophy" size={22} color="#ea580c" />
          )}
          <text className="minigame-lb-title">{t('minigame.bomber.leaderboardTitle')}</text>
        </view>

        <view
          className="minigame-icon-btn"
          accessibility-element={true}
          accessibility-label={t('minigame.leaderboardRefresh')}
          accessibility-traits="button"
          bindtap={onRefresh}
        >
          <NavIcon name="refresh" size={17} color="var(--color-01)" />
        </view>
      </view>

      {/* Mode Filter: All / Campaign / Survival / PvP */}
      <view className="minigame-seg-row">
        {MODE_FILTERS.map((f) => {
          const active = modeFilter === f.id;
          const label = t(f.labelKey);
          return (
            <view
              key={`bmlb-${f.id}`}
              className={
                active ? 'minigame-seg-btn bomber-seg-btn--active' : 'minigame-seg-btn'
              }
              accessibility-element={true}
              accessibility-label={label}
              accessibility-traits={active ? 'selected' : 'button'}
              bindtap={() => onChangeModeFilter(f.id)}
            >
              <text
                className={
                  active ? 'minigame-seg-text bomber-seg-text--active' : 'minigame-seg-text'
                }
                text-maxline="1"
              >
                {label}
              </text>
            </view>
          );
        })}
      </view>

      {/* My Standing Card */}
      <view className="minigame-self-rank-card">
        <view className="minigame-self-rank-left">
          <text className="minigame-self-rank-eyebrow">{t('minigame.yourRankTitle')}</text>
          <view className="minigame-self-rank-name-row">
            <text className="minigame-self-rank-name" text-maxline="1">
              {myEntry?.displayName || selfDisplayName}
            </text>
            <view
              className={
                selfIsGuest
                  ? 'minigame-role-pill minigame-role-pill--guest'
                  : 'minigame-role-pill minigame-role-pill--member'
              }
            >
              <text
                className={
                  selfIsGuest
                    ? 'minigame-role-pill-text minigame-role-pill-text--guest'
                    : 'minigame-role-pill-text minigame-role-pill-text--member'
                }
              >
                {selfIsGuest ? t('minigame.guestBadge') : t('minigame.memberBadge')}
              </text>
            </view>
          </view>
          <text className="minigame-self-rank-meta">
            {`${t('minigame.eloLabel', { elo: selfElo })} | ${t('minigame.bomber.stageVal', {
              stage: selfStage,
            })} | ${t('minigame.bomber.bossVal', { count: selfBossKills })}`}
          </text>
        </view>

        <view className="minigame-self-rank-badge">
          <text className="minigame-self-rank-num">
            {myEntry && myEntry.rank > 0
              ? t('minigame.rankHash', { rank: myEntry.rank })
              : t('minigame.unranked')}
          </text>
          <text className="minigame-self-rank-score">
            {t('minigame.winsGames', { wins: selfWins, games: selfGames })}
          </text>
        </view>
      </view>

      {loading && entries.length === 0 ? (
        <view className="minigame-lb-skeleton">
          <view className="skeleton-block minigame-lb-skel-row" />
          <view className="skeleton-block minigame-lb-skel-row" />
          <view className="skeleton-block minigame-lb-skel-row" />
        </view>
      ) : error && entries.length === 0 ? (
        <view className="minigame-lb-empty">
          <text className="muted-text">{t('minigame.leaderboardError')}</text>
          <view className="btn-outline minigame-retry-btn" bindtap={onRefresh}>
            <text className="btn-outline-text">{t('common.retry')}</text>
          </view>
        </view>
      ) : entries.length === 0 ? (
        <view className="minigame-lb-empty">
          <NavIcon name="trophy" size={28} color="var(--ink-muted)" />
          <text className="muted-text minigame-lb-empty-text">
            {t('minigame.bomber.leaderboardEmpty')}
          </text>
        </view>
      ) : (
        <view className="minigame-lb-content">
          <view className="minigame-podium-row">
            {orderedPodium.map(({ entry, tier }) => (
              <view
                key={`bmpod-${entry.playerType}-${entry.playerId}`}
                className={`minigame-podium-card minigame-podium-card--${tier}`}
              >
                <view className={`minigame-podium-medal minigame-podium-medal--${tier}`}>
                  <text className="minigame-podium-medal-text">
                    {t('minigame.rankHash', { rank: entry.rank })}
                  </text>
                </view>
                <view className="minigame-podium-avatar">
                  <text className="minigame-podium-initials">
                    {getInitials(entry.displayName)}
                  </text>
                </view>
                <text className="minigame-podium-name" text-maxline="1">
                  {entry.displayName}
                </text>
                <text className="minigame-podium-metric" text-maxline="1">
                  {t('minigame.eloLabel', { elo: entry.eloRating })}
                </text>
              </view>
            ))}
          </view>

          {restEntries.length > 0 && (
            <view className="minigame-lb-list">
              {restEntries.map((entry) => (
                <view
                  key={`bmlb-row-${entry.playerType}-${entry.playerId}`}
                  className="minigame-lb-row"
                >
                  <text className="minigame-lb-row-rank">
                    {t('minigame.rankHash', { rank: entry.rank })}
                  </text>
                  <view className="minigame-lb-row-avatar">
                    <text className="minigame-lb-row-initials">
                      {getInitials(entry.displayName)}
                    </text>
                  </view>
                  <view className="minigame-lb-row-main">
                    <view className="minigame-lb-row-name-line">
                      <text className="minigame-lb-row-name" text-maxline="1">
                        {entry.displayName}
                      </text>
                      <view
                        className={
                          entry.playerType === 'guest'
                            ? 'minigame-role-pill minigame-role-pill--guest'
                            : 'minigame-role-pill minigame-role-pill--member'
                        }
                      >
                        <text
                          className={
                            entry.playerType === 'guest'
                              ? 'minigame-role-pill-text minigame-role-pill-text--guest'
                              : 'minigame-role-pill-text minigame-role-pill-text--member'
                          }
                        >
                          {entry.playerType === 'guest'
                            ? t('minigame.guestBadge')
                            : t('minigame.memberBadge')}
                        </text>
                      </view>
                    </view>
                    <text className="minigame-lb-row-sub">
                      {`${t('minigame.bomber.stageVal', {
                        stage: entry.campaignBestStage,
                      })} | ${t('minigame.bomber.killsVal', {
                        count: entry.totalKills,
                      })} | ${t('minigame.bomber.eggsVal', { count: entry.easterEggsTotal })}`}
                    </text>
                  </view>
                  <text className="minigame-lb-row-metric">
                    {t('minigame.eloLabel', { elo: entry.eloRating })}
                  </text>
                </view>
              ))}
            </view>
          )}
        </view>
      )}

      {/* Recent Match History */}
      <view className="kittens-history-section">
        <text className="kittens-history-heading">{t('minigame.bomber.historyTitle')}</text>
        {historyLoading && history.length === 0 ? (
          <text className="muted-text">{t('common.loading')}</text>
        ) : history.length === 0 ? (
          <text className="muted-text">{t('minigame.bomber.historyEmpty')}</text>
        ) : (
          <view className="kittens-history-list">
            {history.slice(0, 6).map((item) => {
              const deltaPrefix = item.myEloDelta > 0 ? '+' : '';
              return (
                <view key={item.id} className="kittens-history-row">
                  <view className="kittens-history-main">
                    <view className="kittens-history-top">
                      <text
                        className={
                          item.won
                            ? 'kittens-history-result kittens-history-result--won'
                            : 'kittens-history-result kittens-history-result--lost'
                        }
                      >
                        {item.won
                          ? t('minigame.bomber.historyWon')
                          : t('minigame.bomber.historyLost', { rank: item.myRank })}
                      </text>
                      <view className="kittens-history-mode-pill">
                        <text className="kittens-history-mode-text">
                          {getModeLabel(item.mode, t)}
                        </text>
                      </view>
                      {item.stageReached > 0 && (
                        <view className="kittens-history-mode-pill">
                          <text className="kittens-history-mode-text">
                            {t('minigame.bomber.stageVal', { stage: item.stageReached })}
                          </text>
                        </view>
                      )}
                    </view>
                    <text className="kittens-history-sub" text-maxline="1">
                      {`${t('minigame.scoreLabel', { score: item.score })} | ${t(
                        'minigame.bomber.killsVal',
                        { count: item.kills + item.monstersKilled },
                      )}`}
                    </text>
                  </view>

                  <view className="kittens-history-right">
                    <text
                      className={
                        item.myEloDelta > 0
                          ? 'kittens-history-elo kittens-history-elo--pos'
                          : item.myEloDelta < 0
                            ? 'kittens-history-elo kittens-history-elo--neg'
                            : 'kittens-history-elo'
                      }
                    >
                      {`${deltaPrefix}${item.myEloDelta} ELO`}
                    </text>
                    <text className="kittens-history-stats">
                      {t('minigame.bomber.eggsVal', { count: item.easterEggsFound })}
                    </text>
                  </view>
                </view>
              );
            })}
          </view>
        )}
      </view>
    </view>
  );
});
