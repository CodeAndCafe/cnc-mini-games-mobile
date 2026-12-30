import { memo } from '@lynx-js/react';

import type {
  LocalSkygardenStats,
  SkygardenGameMode,
  SkygardenLeaderboardEntry,
  SkygardenLeaderboardModeFilter,
  SkygardenLeaderboardPlayerFilter,
  SkygardenLeaderboardSort,
  SkygardenMatchHistoryItem,
} from '../../api/skygardenMinigame';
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

export interface SkygardenLeaderboardSectionProps {
  t: TranslateFn;
  entries: SkygardenLeaderboardEntry[];
  myEntry: SkygardenLeaderboardEntry | null;
  localStats: LocalSkygardenStats;
  total?: number;
  selfPlayerId?: string;
  history: SkygardenMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: SkygardenLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: SkygardenLeaderboardPlayerFilter) => void;
  modeFilter: SkygardenLeaderboardModeFilter;
  onChangeModeFilter: (next: SkygardenLeaderboardModeFilter) => void;
  sort?: SkygardenLeaderboardSort;
  onChangeSort?: (next: SkygardenLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getModeLabel(mode: SkygardenGameMode, t: TranslateFn): string {
  if (mode === 'harvest_festival') return t('minigame.skygarden.filterFestival');
  if (mode === 'coop_beanstalk') return t('minigame.skygarden.filterCoop');
  return t('minigame.skygarden.filterZen');
}

function getSkygardenMetric(
  entry: SkygardenLeaderboardEntry,
  sort: SkygardenLeaderboardSort,
  t: TranslateFn,
): string {
  if (sort === 'prosperity') {
    return `${entry.prosperityScore.toLocaleString('en-US')} ★`;
  }
  if (sort === 'harvests') {
    return t('minigame.skygarden.harvestsVal', { count: entry.totalHarvests });
  }
  if (sort === 'airships') {
    return t('minigame.skygarden.airshipsVal', { count: entry.airshipsLaunched });
  }
  if (sort === 'wins') {
    return t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed });
  }
  if (sort === 'best_streak') {
    return t('minigame.lb.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const SkygardenLeaderboardSection = memo(function SkygardenLeaderboardSection({
  t,
  entries,
  myEntry,
  localStats,
  total,
  selfPlayerId,
  history,
  historyLoading,
  selfDisplayName,
  selfIsGuest,
  playerFilter = 'all',
  onChangePlayerFilter,
  modeFilter,
  onChangeModeFilter,
  sort = 'elo',
  onChangeSort,
  searchQuery = '',
  onSubmitSearch,
  loading,
  loadingMore = false,
  error,
  onRefresh,
  onLoadMore,
}: SkygardenLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);
  const selfProsperity = myEntry?.prosperityScore ?? localStats.bestProsperity;
  const selfHarvests = myEntry?.totalHarvests ?? localStats.totalHarvests;
  const selfAirships = myEntry?.airshipsLaunched ?? localStats.airshipsLaunched;

  const playerFilters = onChangePlayerFilter
    ? [
        { id: 'all' as const, label: t('minigame.filterAll') },
        { id: 'member' as const, label: t('minigame.filterRegistered') },
        { id: 'guest' as const, label: t('minigame.filterGuest') },
      ]
    : undefined;

  const modeOptions = [
    { id: 'all' as const, label: t('minigame.skygarden.filterAll') },
    { id: 'zen_garden' as const, label: t('minigame.skygarden.filterZen') },
    { id: 'harvest_festival' as const, label: t('minigame.skygarden.filterFestival') },
    { id: 'coop_beanstalk' as const, label: t('minigame.skygarden.filterCoop') },
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'prosperity' as const, label: t('minigame.skygarden.sortProsperity') },
        { id: 'harvests' as const, label: t('minigame.skygarden.sortHarvests') },
        { id: 'airships' as const, label: t('minigame.skygarden.sortAirships') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `sg-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getSkygardenMetric(entry, sort, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${entry.prosperityScore.toLocaleString('en-US')} ★ | ${t(
      'minigame.skygarden.harvestsVal',
      { count: entry.totalHarvests },
    )} | ${t('minigame.skygarden.airshipsVal', { count: entry.airshipsLaunched })}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.skygarden.historyWon')
      : t('minigame.skygarden.historyLost', { rank: item.myRank }),
    badges: [getModeLabel(item.mode, t)],
    subLine: `#${item.roomCode} | ${item.prosperityScore.toLocaleString('en-US')} ★ | ${t(
      'minigame.skygarden.harvestsVal',
      { count: item.totalHarvests },
    )}`,
    eloDelta: item.myEloDelta,
    rightSub: t('minigame.skygarden.airshipsVal', { count: item.airshipsLaunched }),
  }));

  return (
    <view className="card-surface minigame-lb-card skygarden-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.skygarden.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/skygarden/trophy.webp"
        fallbackIcon="sprout"
        fallbackColor="#0284c7"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="skygarden"
        playerFilters={playerFilters}
        activePlayerFilter={playerFilter}
        onChangePlayerFilter={onChangePlayerFilter}
        modeOptions={modeOptions}
        activeMode={modeFilter}
        onChangeMode={onChangeModeFilter}
        sortOptions={sortOptions}
        activeSort={sort}
        onChangeSort={onChangeSort}
        searchQuery={searchQuery}
        onSubmitSearch={onSubmitSearch}
        t={t}
      />

      <LeaderboardSelfCard
        displayName={myEntry?.displayName || selfDisplayName}
        isGuest={selfIsGuest}
        rank={myEntry?.rank ?? 0}
        elo={selfElo}
        tier={selfTier}
        metaLine={`${t('minigame.eloLabel', { elo: selfElo })} (${selfWinRate}) | ${t(
          'minigame.skygarden.harvestsVal',
          { count: selfHarvests },
        )} | ${t('minigame.skygarden.airshipsVal', { count: selfAirships })}`}
        rightSub={
          selfProsperity > 0
            ? `${selfProsperity.toLocaleString('en-US')} ★`
            : t('minigame.winsGames', { wins: selfWins, games: selfGames })
        }
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total ?? entries.length}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.skygarden.leaderboardEmpty')}
        initialsFallback="VM"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.skygarden.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.skygarden.historyEmpty')}
        t={t}
      />
    </view>
  );
});
