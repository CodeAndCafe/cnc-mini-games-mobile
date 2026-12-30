import { memo, useState } from '@lynx-js/react';

import type {
  LocalLudoStats,
  LudoGameMode,
  LudoLeaderboardEntry,
  LudoLeaderboardModeFilter,
  LudoMatchHistoryItem,
} from '../../api/ludoMinigame';
import { NavIcon } from '../../components/NavIcons';
import type { TranslateFn } from '../../utils/time';

export interface LudoLeaderboardSectionProps {
  t: TranslateFn;
  entries: LudoLeaderboardEntry[];
  myEntry: LudoLeaderboardEntry | null;
  localStats: LocalLudoStats;
  history: LudoMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  modeFilter: LudoLeaderboardModeFilter;
  onChangeModeFilter: (next: LudoLeaderboardModeFilter) => void;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const MODE_FILTERS: ReadonlyArray<{ id: LudoLeaderboardModeFilter; labelKey: string }> = [
  { id: 'all', labelKey: 'minigame.ludo.filterAll' },
  { id: 'classic_vn', labelKey: 'minigame.ludo.filterClassic' },
  { id: 'turbo_arcade', labelKey: 'minigame.ludo.filterTurbo' },
];

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'CN';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getModeLabel(mode: LudoGameMode, t: TranslateFn): string {
  return mode === 'turbo_arcade'
    ? t('minigame.ludo.modeTurbo')
    : t('minigame.ludo.modeClassic');
}

export const LudoLeaderboardSection = memo(function LudoLeaderboardSection({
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
}: LudoLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const [emblemError, setEmblemError] = useState(false);

  const podiumEntries = entries.slice(0, 3);
  const restEntries = entries.slice(3);
  const orderedPodium: Array<{
    entry: LudoLeaderboardEntry;
    tier: 'gold' | 'silver' | 'bronze';
  }> = [];
  if (podiumEntries[1]) orderedPodium.push({ entry: podiumEntries[1], tier: 'silver' });
  if (podiumEntries[0]) orderedPodium.push({ entry: podiumEntries[0], tier: 'gold' });
  if (podiumEntries[2]) orderedPodium.push({ entry: podiumEntries[2], tier: 'bronze' });

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfCaptures = myEntry?.totalCaptures ?? localStats.totalCaptures;
  const selfHorses = myEntry?.totalHorsesFinished ?? localStats.totalHorsesFinished;
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;

  return (
    <view className="card-surface minigame-lb-card ludo-lb-card">
      <view className="minigame-lb-header">
        <view className="minigame-lb-title-row">
          {!emblemError ? (
            <image
              className="minigame-lb-trophy-img"
              src="./minigames/ludo/trophy.webp"
              mode="aspectFit"
              binderror={() => setEmblemError(true)}
            />
          ) : (
            <NavIcon name="trophy" size={22} color="#059669" />
          )}
          <text className="minigame-lb-title">{t('minigame.ludo.leaderboardTitle')}</text>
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

      {/* Mode Filter: All / Classic VN / Turbo */}
      <view className="minigame-seg-row">
        {MODE_FILTERS.map((f) => {
          const active = modeFilter === f.id;
          const label = t(f.labelKey);
          return (
            <view
              key={`ludolb-${f.id}`}
              className={active ? 'minigame-seg-btn ludo-seg-btn--active' : 'minigame-seg-btn'}
              accessibility-element={true}
              accessibility-label={label}
              accessibility-traits={active ? 'selected' : 'button'}
              bindtap={() => onChangeModeFilter(f.id)}
            >
              <text
                className={
                  active ? 'minigame-seg-text ludo-seg-text--active' : 'minigame-seg-text'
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
            {`${t('minigame.eloLabel', { elo: selfElo })} | ${t('minigame.ludo.capturesVal', {
              count: selfCaptures,
            })} | ${t('minigame.ludo.horsesVal', { count: selfHorses })}`}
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
            {t('minigame.ludo.leaderboardEmpty')}
          </text>
        </view>
      ) : (
        <view className="minigame-lb-content">
          <view className="minigame-podium-row">
            {orderedPodium.map(({ entry, tier }) => (
              <view
                key={`ludopod-${entry.playerType}-${entry.playerId}`}
                className={`minigame-podium-card minigame-podium-card--${tier}`}
              >
                <view className={`minigame-podium-medal minigame-podium-medal--${tier}`}>
                  <text className="minigame-podium-medal-text">
                    {t('minigame.rankHash', { rank: entry.rank })}
                  </text>
                </view>
                <view className="minigame-podium-avatar">
                  <text className="minigame-podium-avatar-text">
                    {getInitials(entry.displayName)}
                  </text>
                </view>
                <text className="minigame-podium-name" text-maxline="1">
                  {entry.displayName}
                </text>
                <text className="minigame-podium-stat">
                  {t('minigame.eloLabel', { elo: entry.eloRating })}
                </text>
              </view>
            ))}
          </view>

          {restEntries.length > 0 && (
            <view className="minigame-lb-list">
              {restEntries.map((entry) => (
                <view
                  key={`ludorow-${entry.playerType}-${entry.playerId}`}
                  className="minigame-lb-row"
                >
                  <text className="minigame-lb-rank">
                    {t('minigame.rankHash', { rank: entry.rank })}
                  </text>
                  <view className="minigame-lb-row-main">
                    <text className="minigame-lb-row-name" text-maxline="1">
                      {entry.displayName}
                    </text>
                    <text className="minigame-lb-row-sub">
                      {`${t('minigame.ludo.capturesVal', {
                        count: entry.totalCaptures,
                      })} | ${t('minigame.ludo.horsesVal', {
                        count: entry.totalHorsesFinished,
                      })}`}
                    </text>
                  </view>
                  <view className="minigame-lb-row-right">
                    <text className="minigame-lb-row-elo">{entry.eloRating}</text>
                    <text className="minigame-lb-row-wins">
                      {t('minigame.winsGames', {
                        wins: entry.wins,
                        games: entry.matchesPlayed,
                      })}
                    </text>
                  </view>
                </view>
              ))}
            </view>
          )}
        </view>
      )}

      {/* Match History */}
      <view className="ludo-history-section">
        <text className="minigame-config-label">{t('minigame.ludo.historyTitle')}</text>
        {historyLoading && history.length === 0 ? (
          <view className="skeleton-block minigame-lb-skel-row" />
        ) : history.length === 0 ? (
          <text className="muted-text">{t('minigame.ludo.historyEmpty')}</text>
        ) : (
          <view className="ludo-history-list">
            {history.map((item) => (
              <view key={item.id} className="ludo-history-row">
                <view className="ludo-history-left">
                  <text className="ludo-history-outcome">
                    {item.won
                      ? t('minigame.ludo.historyWon')
                      : t('minigame.ludo.historyLost', { rank: item.myRank })}
                  </text>
                  <text className="ludo-history-sub">
                    {`${getModeLabel(item.mode, t)} | ${t('minigame.ludo.historyMeta', {
                      horses: item.horsesFinished,
                      captures: item.captures,
                      turns: item.totalTurns,
                    })}`}
                  </text>
                </view>
                <text
                  className={
                    item.myEloDelta >= 0
                      ? 'ludo-history-elo ludo-history-elo--pos'
                      : 'ludo-history-elo ludo-history-elo--neg'
                  }
                >
                  {item.myEloDelta >= 0 ? `+${item.myEloDelta}` : `${item.myEloDelta}`}
                </text>
              </view>
            ))}
          </view>
        )}
      </view>
    </view>
  );
});
