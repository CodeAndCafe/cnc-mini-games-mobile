import { memo } from '@lynx-js/react';

import type {
  KittensGameMode,
  KittensLeaderboardEntry,
  KittensLeaderboardModeFilter,
  KittensLeaderboardPlayerFilter,
  KittensLeaderboardSort,
  KittensMatchHistoryItem,
  LocalKittensStats,
} from '../../api/kittensMinigame';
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

export interface KittensLeaderboardSectionProps {
  t: TranslateFn;
  entries: KittensLeaderboardEntry[];
  myEntry: KittensLeaderboardEntry | null;
  localStats: LocalKittensStats;
  total?: number;
  selfPlayerId?: string;
  history: KittensMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: KittensLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: KittensLeaderboardPlayerFilter) => void;
  modeFilter: KittensLeaderboardModeFilter;
  onChangeModeFilter: (next: KittensLeaderboardModeFilter) => void;
  sort?: KittensLeaderboardSort;
  onChangeSort?: (next: KittensLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getModeLabel(mode: KittensGameMode, t: TranslateFn): string {
  if (mode === 'imploding') return t('minigame.kittens.modeImploding');
  if (mode === 'chaos') return t('minigame.kittens.modeChaos');
  return t('minigame.kittens.modeClassic');
}

function getWinsForMode(
  entry: KittensLeaderboardEntry,
  filter: KittensLeaderboardModeFilter,
): number {
  if (filter === 'classic') return entry.classicWins;
  if (filter === 'imploding') return entry.implodingWins;
  if (filter === 'chaos') return entry.chaosWins;
  return entry.wins;
}

function getKittensMetric(
  entry: KittensLeaderboardEntry,
  sort: KittensLeaderboardSort,
  modeFilter: KittensLeaderboardModeFilter,
  t: TranslateFn,
): string {
  if (sort === 'wins') {
    return t('minigame.winsGames', {
      wins: getWinsForMode(entry, modeFilter),
      games: entry.matchesPlayed,
    });
  }
  if (sort === 'chaos_wins') {
    return `${entry.chaosWins} Chaos`;
  }
  if (sort === 'defuses_used') {
    return t('minigame.kittens.defusesVal', { count: entry.defusesUsed });
  }
  if (sort === 'nopes_played') {
    return t('minigame.kittens.nopesVal', { count: entry.nopesPlayed });
  }
  if (sort === 'combos_played') {
    return t('minigame.kittens.combosVal', { count: entry.combosPlayed });
  }
  if (sort === 'best_streak') {
    return t('minigame.lb.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const KittensLeaderboardSection = memo(function KittensLeaderboardSection({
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
}: KittensLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfDefuses = myEntry?.defusesUsed ?? localStats.defusesUsed;
  const selfNopes = myEntry?.nopesPlayed ?? localStats.nopesPlayed;
  const selfWins = myEntry ? getWinsForMode(myEntry, modeFilter) : localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);
  const selfStreak = myEntry?.bestStreak ?? localStats.bestStreak;

  const playerFilters = onChangePlayerFilter
    ? [
        { id: 'all' as const, label: t('minigame.filterAll') },
        { id: 'member' as const, label: t('minigame.filterRegistered') },
        { id: 'guest' as const, label: t('minigame.filterGuest') },
      ]
    : undefined;

  const modeOptions = [
    { id: 'all' as const, label: t('minigame.kittens.filterAll') },
    { id: 'classic' as const, label: t('minigame.kittens.filterClassic') },
    { id: 'imploding' as const, label: t('minigame.kittens.filterImploding') },
    { id: 'chaos' as const, label: t('minigame.kittens.filterChaos') },
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'chaos_wins' as const, label: t('minigame.lb.sortChaos') },
        { id: 'defuses_used' as const, label: t('minigame.lb.sortDefuses') },
        { id: 'nopes_played' as const, label: t('minigame.lb.sortNopes') },
        { id: 'combos_played' as const, label: t('minigame.lb.sortCombos') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `ek-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getKittensMetric(entry, sort, modeFilter, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', {
      wins: getWinsForMode(entry, modeFilter),
      games: entry.matchesPlayed,
    })} | ${t('minigame.kittens.defusesVal', { count: entry.defusesUsed })} | ${t(
      'minigame.kittens.nopesVal',
      { count: entry.nopesPlayed },
    )}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => {
    const koLabel =
      item.eliminatedBy === 'imploding_kitten'
        ? t('minigame.kittens.historyImploded')
        : item.eliminatedBy === 'exploding_kitten'
          ? t('minigame.kittens.historyBoom')
          : '';
    return {
      id: item.id,
      won: item.won,
      resultLabel: item.won
        ? t('minigame.kittens.historyWon')
        : t('minigame.kittens.historyLost', { rank: item.myRank }),
      badges: [getModeLabel(item.mode, t), ...(koLabel ? [koLabel] : [])],
      subLine: `#${item.roomCode} | ${t('minigame.kittens.historyTurns', {
        turns: item.turnsPlayed,
      })} | ${item.winnerName}`,
      eloDelta: item.myEloDelta,
      rightSub: `${t('minigame.kittens.defusesVal', { count: item.myDefusesUsed })} | ${t(
        'minigame.kittens.nopesVal',
        { count: item.myNopesPlayed },
      )}`,
    };
  });

  return (
    <view className="card-surface minigame-lb-card kittens-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.kittens.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/kittens/art_exploding_kitten.webp"
        fallbackColor="#ea580c"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="kittens"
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
          'minigame.kittens.defusesVal',
          { count: selfDefuses },
        )} | ${t('minigame.kittens.nopesVal', { count: selfNopes })}${
          selfStreak > 0 ? ` | ${t('minigame.lb.streakVal', { count: selfStreak })}` : ''
        }`}
        rightSub={t('minigame.winsGames', { wins: selfWins, games: selfGames })}
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total ?? entries.length}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.kittens.leaderboardEmpty')}
        initialsFallback="EK"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.kittens.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.kittens.historyEmpty')}
        t={t}
      />
    </view>
  );
});
