import { memo } from '@lynx-js/react';

import type { MonopolyMatchHistoryItem } from '../../api/arcadeLeaderboard';
import {
  formatMonopolyVndK,
  type LocalMonopolyStats,
  type MiniGameLeaderboardEntry,
  type MonopolyLeaderboardFilter,
  type MonopolyLeaderboardModeFilter,
  type MonopolyLeaderboardRuleFilter,
  type MonopolyLeaderboardSort,
} from '../../api/minigames';
import { computeRankTier, formatWinRate } from '../../lib/rankTier';
import type { TranslateFn } from '../../utils/time';
import {
  LeaderboardCardHeader,
  LeaderboardFilterBar,
  LeaderboardHistoryPanel,
  LeaderboardRowsBody,
  LeaderboardSelfCard,
  isSelfLeaderboardEntry,
  type LeaderboardDisplayRow,
  type LeaderboardHistoryDisplayItem,
} from './LeaderboardPrimitives';

export interface LeaderboardSectionProps {
  t: TranslateFn;
  entries: MiniGameLeaderboardEntry[];
  myEntry: MiniGameLeaderboardEntry | null;
  localStats: LocalMonopolyStats;
  total?: number;
  selfPlayerId?: string;
  selfDisplayName: string;
  selfIsGuest: boolean;
  filter: MonopolyLeaderboardFilter;
  onChangeFilter: (next: MonopolyLeaderboardFilter) => void;
  modeFilter?: MonopolyLeaderboardModeFilter;
  onChangeModeFilter?: (next: MonopolyLeaderboardModeFilter) => void;
  ruleMode: MonopolyLeaderboardRuleFilter;
  onChangeRuleMode: (next: MonopolyLeaderboardRuleFilter) => void;
  sort: MonopolyLeaderboardSort;
  onChangeSort: (next: MonopolyLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  history?: MonopolyMatchHistoryItem[];
  historyLoading?: boolean;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getMetricSummary(
  entry: MiniGameLeaderboardEntry,
  sort: MonopolyLeaderboardSort,
  t: TranslateFn,
): string {
  if (sort === 'best_score') {
    return t('minigame.scoreLabel', { score: entry.bestScore.toLocaleString('en-US') });
  }
  if (sort === 'wins') {
    return t('minigame.winsGames', { wins: entry.wins, games: entry.gamesPlayed });
  }
  if (sort === 'peak_net_worth') {
    return t('minigame.netWorthLabel', { amount: formatMonopolyVndK(entry.peakNetWorth) });
  }
  if (sort === 'best_streak') {
    return t('minigame.lb.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.elo });
}

export const LeaderboardSection = memo(function LeaderboardSection({
  t,
  entries,
  myEntry,
  localStats,
  total,
  selfPlayerId,
  selfDisplayName,
  selfIsGuest,
  filter,
  onChangeFilter,
  modeFilter = 'all',
  onChangeModeFilter,
  ruleMode,
  onChangeRuleMode,
  sort,
  onChangeSort,
  searchQuery = '',
  onSubmitSearch,
  history = [],
  historyLoading = false,
  loading,
  loadingMore = false,
  error,
  onRefresh,
  onLoadMore,
}: LeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.elo ?? localStats.elo;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.gamesPlayed ?? localStats.gamesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);
  const selfStreak = myEntry?.bestStreak ?? 0;

  const playerFilters = [
    { id: 'all' as const, label: t('minigame.filterAll') },
    { id: 'registered' as const, label: t('minigame.filterRegistered') },
    { id: 'guest' as const, label: t('minigame.filterGuest') },
  ];

  const modeOptions = onChangeModeFilter
    ? [
        { id: 'all' as const, label: t('minigame.modeAll') },
        { id: 'solo_ai' as const, label: t('minigame.modeSoloAi') },
        { id: 'online_pvp' as const, label: t('minigame.modeOnlinePvp') },
        { id: 'online_mixed' as const, label: t('minigame.modeOnlineMixed') },
      ]
    : undefined;

  const sortOptions = [
    { id: 'elo' as const, label: t('minigame.sortElo') },
    { id: 'best_score' as const, label: t('minigame.sortBestScore') },
    { id: 'wins' as const, label: t('minigame.sortWins') },
    { id: 'peak_net_worth' as const, label: t('minigame.sortNetWorth') },
    { id: 'best_streak' as const, label: t('minigame.sortStreak') },
  ];

  const ruleToggle = (
    <view className="minigame-rule-toggle">
      {(['official', 'all'] as const).map((rm) => {
        const active = ruleMode === rm;
        const label =
          rm === 'official' ? t('minigame.ruleFilterOfficial') : t('minigame.ruleFilterAll');
        return (
          <view
            key={`rf-${rm}`}
            className={
              active ? 'minigame-chip-btn lb-chip-active--monopoly' : 'minigame-chip-btn'
            }
            accessibility-element={true}
            accessibility-label={label}
            accessibility-traits={active ? 'selected' : 'button'}
            bindtap={() => onChangeRuleMode(rm)}
          >
            <text
              className={
                active ? 'minigame-chip-text lb-chip-text--active' : 'minigame-chip-text'
              }
            >
              {label}
            </text>
          </view>
        );
      })}
    </view>
  );

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `mp-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getMetricSummary(entry, sort, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', { wins: entry.wins, games: entry.gamesPlayed })} | ${t(
      'minigame.scoreLabel',
      { score: entry.bestScore.toLocaleString('en-US') },
    )}${entry.bestStreak > 0 ? ` | ${t('minigame.lb.streakVal', { count: entry.bestStreak })}` : ''}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.historyWon')
      : t('minigame.historyLost', { rank: item.myRank }),
    badges: [
      item.ruleMode === 'house' ? t('minigame.ruleHouse') : t('minigame.ruleOfficial'),
    ],
    subLine: `#${item.roomCode} | ${t('minigame.historyTurns', { turns: item.totalTurns })} | ${item.winnerName}`,
    eloDelta: item.myEloDelta,
    rightSub:
      item.myNetWorth > 0
        ? formatMonopolyVndK(item.myNetWorth)
        : t('minigame.scoreLabel', { score: item.myScore.toLocaleString('en-US') }),
  }));

  return (
    <view className="card-surface minigame-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/monopoly/trophy-gold.webp"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="monopoly"
        playerFilters={playerFilters}
        activePlayerFilter={filter}
        onChangePlayerFilter={onChangeFilter}
        modeOptions={modeOptions}
        activeMode={modeFilter}
        onChangeMode={onChangeModeFilter}
        sortOptions={sortOptions}
        activeSort={sort}
        onChangeSort={onChangeSort}
        searchQuery={searchQuery}
        onSubmitSearch={onSubmitSearch}
        extraControls={ruleToggle}
        t={t}
      />

      <LeaderboardSelfCard
        displayName={myEntry?.displayName || selfDisplayName}
        isGuest={selfIsGuest}
        rank={myEntry?.rank ?? 0}
        elo={selfElo}
        tier={selfTier}
        metaLine={`${t('minigame.eloLabel', { elo: selfElo })} | ${t('minigame.winsGames', {
          wins: selfWins,
          games: selfGames,
        })} (${selfWinRate})${selfStreak > 0 ? ` | ${t('minigame.lb.streakVal', { count: selfStreak })}` : ''}`}
        rightSub={t('minigame.scoreLabel', {
          score: (myEntry?.bestScore ?? localStats.bestScore).toLocaleString('en-US'),
        })}
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total ?? entries.length}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.leaderboardEmpty')}
        initialsFallback="TP"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.historyEmpty')}
        t={t}
      />
    </view>
  );
});
