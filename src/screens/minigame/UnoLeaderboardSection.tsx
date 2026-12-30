import { memo } from '@lynx-js/react';

import type {
  LocalUnoStats,
  UnoGameMode,
  UnoLeaderboardEntry,
  UnoLeaderboardModeFilter,
  UnoLeaderboardPlayerFilter,
  UnoLeaderboardSort,
  UnoMatchHistoryItem,
} from '../../api/unoMinigame';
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

export interface UnoLeaderboardSectionProps {
  t: TranslateFn;
  entries: UnoLeaderboardEntry[];
  myEntry: UnoLeaderboardEntry | null;
  localStats: LocalUnoStats;
  total?: number;
  selfPlayerId?: string;
  history: UnoMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: UnoLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: UnoLeaderboardPlayerFilter) => void;
  modeFilter: UnoLeaderboardModeFilter;
  onChangeModeFilter: (next: UnoLeaderboardModeFilter) => void;
  sort?: UnoLeaderboardSort;
  onChangeSort?: (next: UnoLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getModeLabel(mode: UnoGameMode, t: TranslateFn): string {
  if (mode === 'party') return t('minigame.uno.modeParty');
  if (mode === 'no_mercy') return t('minigame.uno.modeNoMercy');
  return t('minigame.uno.modeClassic');
}

function getWinsForMode(entry: UnoLeaderboardEntry, filter: UnoLeaderboardModeFilter): number {
  if (filter === 'classic') return entry.classicWins;
  if (filter === 'party') return entry.partyWins;
  if (filter === 'no_mercy') return entry.noMercyWins;
  return entry.wins;
}

function getUnoMetric(
  entry: UnoLeaderboardEntry,
  sort: UnoLeaderboardSort,
  modeFilter: UnoLeaderboardModeFilter,
  t: TranslateFn,
): string {
  if (sort === 'wins') {
    return t('minigame.winsGames', {
      wins: getWinsForMode(entry, modeFilter),
      games: entry.matchesPlayed,
    });
  }
  if (sort === 'no_mercy_wins') {
    return `${entry.noMercyWins} NM`;
  }
  if (sort === 'uno_catches') {
    return t('minigame.uno.catchesVal', { count: entry.unoCatches });
  }
  if (sort === 'mercy_kos') {
    return t('minigame.uno.mercyKosVal', { count: entry.mercyKos });
  }
  if (sort === 'best_round_score') {
    return t('minigame.scoreLabel', { score: entry.bestRoundScore });
  }
  if (sort === 'best_streak') {
    return t('minigame.uno.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const UnoLeaderboardSection = memo(function UnoLeaderboardSection({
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
}: UnoLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfCatches = myEntry?.unoCatches ?? localStats.unoCatches;
  const selfMercyKos = myEntry?.mercyKos ?? localStats.mercyKos;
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
    { id: 'all' as const, label: t('minigame.uno.filterAll') },
    { id: 'classic' as const, label: t('minigame.uno.filterClassic') },
    { id: 'party' as const, label: t('minigame.uno.filterParty') },
    { id: 'no_mercy' as const, label: t('minigame.uno.filterNoMercy') },
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'no_mercy_wins' as const, label: t('minigame.lb.sortNoMercy') },
        { id: 'uno_catches' as const, label: t('minigame.lb.sortCatches') },
        { id: 'mercy_kos' as const, label: t('minigame.lb.sortMercyKos') },
        { id: 'best_round_score' as const, label: t('minigame.lb.sortBestRound') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `uno-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getUnoMetric(entry, sort, modeFilter, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', {
      wins: getWinsForMode(entry, modeFilter),
      games: entry.matchesPlayed,
    })} | ${t('minigame.uno.catchesVal', { count: entry.unoCatches })} | ${t(
      'minigame.uno.mercyKosVal',
      { count: entry.mercyKos },
    )}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.uno.historyWon')
      : t('minigame.uno.historyLost', { rank: item.myRank }),
    badges: [
      getModeLabel(item.mode, t),
      ...(item.mercyEliminated ? [t('minigame.uno.historyMercyKo')] : []),
    ],
    subLine: `#${item.roomCode} | ${t('minigame.uno.historyRounds', {
      rounds: item.roundsPlayed,
    })} | ${item.winnerName}`,
    eloDelta: item.myEloDelta,
    rightSub: t('minigame.scoreLabel', { score: item.myScore }),
  }));

  return (
    <view className="card-surface minigame-lb-card uno-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.uno.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/uno/emblem_uno_crown_callout.webp"
        fallbackColor="#e11d48"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="uno"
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
          'minigame.uno.catchesVal',
          { count: selfCatches },
        )} | ${t('minigame.uno.mercyKosVal', { count: selfMercyKos })}${
          selfStreak > 0 ? ` | ${t('minigame.uno.streakVal', { count: selfStreak })}` : ''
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
        emptyText={t('minigame.uno.leaderboardEmpty')}
        initialsFallback="UN"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.uno.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.uno.historyEmpty')}
        t={t}
      />
    </view>
  );
});
