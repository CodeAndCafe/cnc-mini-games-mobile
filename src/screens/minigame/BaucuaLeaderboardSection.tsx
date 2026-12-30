import { memo } from '@lynx-js/react';

import type {
  BauCuaGameMode,
  BauCuaLeaderboardEntry,
  BauCuaLeaderboardModeFilter,
  BauCuaLeaderboardPlayerFilter,
  BauCuaLeaderboardSort,
  BauCuaMatchHistoryItem,
  LocalBauCuaStats,
} from '../../api/baucuaMinigame';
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

export interface BaucuaLeaderboardSectionProps {
  t: TranslateFn;
  entries: BauCuaLeaderboardEntry[];
  myEntry: BauCuaLeaderboardEntry | null;
  localStats: LocalBauCuaStats;
  total?: number;
  selfPlayerId?: string;
  history: BauCuaMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: BauCuaLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: BauCuaLeaderboardPlayerFilter) => void;
  modeFilter: BauCuaLeaderboardModeFilter;
  onChangeModeFilter: (next: BauCuaLeaderboardModeFilter) => void;
  sort?: BauCuaLeaderboardSort;
  onChangeSort?: (next: BauCuaLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getModeLabel(mode: BauCuaGameMode, t: TranslateFn): string {
  if (mode === 'classic_tet') return t('minigame.baucua.filterClassic');
  if (mode === 'dealer_duel') return t('minigame.baucua.filterDealer');
  return t('minigame.baucua.filterFestival');
}

function getBauCuaMetric(
  entry: BauCuaLeaderboardEntry,
  sort: BauCuaLeaderboardSort,
  t: TranslateFn,
): string {
  if (sort === 'wins') {
    return t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed });
  }
  if (sort === 'best_coins') {
    return `${entry.bestCoins.toLocaleString('en-US')} Xu`;
  }
  if (sort === 'total_profit') {
    const sign = entry.totalProfit >= 0 ? '+' : '';
    return `${sign}${entry.totalProfit.toLocaleString('en-US')} Xu`;
  }
  if (sort === 'triple_hits') {
    return t('minigame.baucua.triplesVal', { count: entry.tripleHits });
  }
  if (sort === 'jackpots_won') {
    return t('minigame.baucua.jackpotsVal', { count: entry.jackpotsWon });
  }
  if (sort === 'best_streak') {
    return t('minigame.lb.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const BaucuaLeaderboardSection = memo(function BaucuaLeaderboardSection({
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
}: BaucuaLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);
  const selfTriples = myEntry?.tripleHits ?? localStats.tripleHits;
  const selfJackpots = myEntry?.jackpotsWon ?? localStats.jackpotsWon;
  const selfBestCoins = myEntry?.bestCoins ?? localStats.bestCoins;

  const playerFilters = onChangePlayerFilter
    ? [
        { id: 'all' as const, label: t('minigame.filterAll') },
        { id: 'member' as const, label: t('minigame.filterRegistered') },
        { id: 'guest' as const, label: t('minigame.filterGuest') },
      ]
    : undefined;

  const modeOptions = [
    { id: 'all' as const, label: t('minigame.baucua.filterAll') },
    { id: 'classic_tet' as const, label: t('minigame.baucua.filterClassic') },
    { id: 'festival_chaos' as const, label: t('minigame.baucua.filterFestival') },
    { id: 'dealer_duel' as const, label: t('minigame.baucua.filterDealer') },
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'best_coins' as const, label: t('minigame.baucua.sortCoins') },
        { id: 'total_profit' as const, label: t('minigame.baucua.sortProfit') },
        { id: 'triple_hits' as const, label: t('minigame.baucua.sortTriples') },
        { id: 'jackpots_won' as const, label: t('minigame.baucua.sortJackpots') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `bc-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getBauCuaMetric(entry, sort, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed })} | ${t(
      'minigame.baucua.triplesVal',
      { count: entry.tripleHits },
    )} | ${t('minigame.baucua.jackpotsVal', { count: entry.jackpotsWon })}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.baucua.historyWon')
      : t('minigame.baucua.historyLost', { rank: item.myRank }),
    badges: [getModeLabel(item.mode, t)],
    subLine: `#${item.roomCode} | ${item.finalCoins.toLocaleString('en-US')} Xu | ${t(
      'minigame.baucua.triplesVal',
      { count: item.tripleHits },
    )}`,
    eloDelta: item.myEloDelta,
    rightSub: `${item.netProfit >= 0 ? '+' : ''}${item.netProfit} Xu`,
  }));

  return (
    <view className="card-surface minigame-lb-card baucua-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.baucua.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/baucua/prop-jackpot-pouch.webp"
        fallbackColor="#dc2626"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="baucua"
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
          'minigame.baucua.triplesVal',
          { count: selfTriples },
        )} | ${t('minigame.baucua.jackpotsVal', { count: selfJackpots })}`}
        rightSub={
          selfBestCoins > 0
            ? `${selfBestCoins.toLocaleString('en-US')} Xu`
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
        emptyText={t('minigame.baucua.leaderboardEmpty')}
        initialsFallback="BC"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.baucua.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.baucua.historyEmpty')}
        t={t}
      />
    </view>
  );
});
