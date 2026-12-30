import { memo } from '@lynx-js/react';

import type {
  LocalLudoStats,
  LudoGameMode,
  LudoLeaderboardEntry,
  LudoLeaderboardModeFilter,
  LudoLeaderboardPlayerFilter,
  LudoLeaderboardSort,
  LudoMatchHistoryItem,
} from '../../api/ludoMinigame';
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

export interface LudoLeaderboardSectionProps {
  t: TranslateFn;
  entries: LudoLeaderboardEntry[];
  myEntry: LudoLeaderboardEntry | null;
  localStats: LocalLudoStats;
  total?: number;
  selfPlayerId?: string;
  history: LudoMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: LudoLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: LudoLeaderboardPlayerFilter) => void;
  modeFilter: LudoLeaderboardModeFilter;
  onChangeModeFilter: (next: LudoLeaderboardModeFilter) => void;
  sort?: LudoLeaderboardSort;
  onChangeSort?: (next: LudoLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getModeLabel(mode: LudoGameMode, t: TranslateFn): string {
  return mode === 'turbo_arcade'
    ? t('minigame.ludo.modeTurbo')
    : t('minigame.ludo.modeClassic');
}

function getLudoMetric(
  entry: LudoLeaderboardEntry,
  sort: LudoLeaderboardSort,
  t: TranslateFn,
): string {
  if (sort === 'wins') {
    return t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed });
  }
  if (sort === 'captures') {
    return t('minigame.ludo.capturesVal', { count: entry.totalCaptures });
  }
  if (sort === 'horses') {
    return t('minigame.ludo.horsesVal', { count: entry.totalHorsesFinished });
  }
  if (sort === 'best_score') {
    return t('minigame.scoreLabel', { score: entry.bestScore.toLocaleString('en-US') });
  }
  if (sort === 'best_streak') {
    return t('minigame.ludo.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const LudoLeaderboardSection = memo(function LudoLeaderboardSection({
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
}: LudoLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfCaptures = myEntry?.totalCaptures ?? localStats.totalCaptures;
  const selfHorses = myEntry?.totalHorsesFinished ?? localStats.totalHorsesFinished;
  const selfWins = myEntry?.wins ?? localStats.wins;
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
    { id: 'all' as const, label: t('minigame.ludo.filterAll') },
    { id: 'classic_vn' as const, label: t('minigame.ludo.filterClassic') },
    { id: 'turbo_arcade' as const, label: t('minigame.ludo.filterTurbo') },
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'captures' as const, label: t('minigame.lb.sortCaptures') },
        { id: 'horses' as const, label: t('minigame.lb.sortHorses') },
        { id: 'best_score' as const, label: t('minigame.sortBestScore') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `ludo-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getLudoMetric(entry, sort, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed })} | ${t(
      'minigame.ludo.capturesVal',
      { count: entry.totalCaptures },
    )} | ${t('minigame.ludo.horsesVal', { count: entry.totalHorsesFinished })}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.ludo.historyWon')
      : t('minigame.ludo.historyLost', { rank: item.myRank }),
    badges: [getModeLabel(item.mode, t)],
    subLine: `${getModeLabel(item.mode, t)} | ${t('minigame.ludo.historyMeta', {
      horses: item.horsesFinished,
      captures: item.captures,
      turns: item.totalTurns,
    })}`,
    eloDelta: item.myEloDelta,
    rightSub: item.score > 0 ? t('minigame.scoreLabel', { score: item.score }) : undefined,
  }));

  return (
    <view className="card-surface minigame-lb-card ludo-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.ludo.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/ludo/trophy.webp"
        fallbackColor="#059669"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="ludo"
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
          'minigame.ludo.capturesVal',
          { count: selfCaptures },
        )} | ${t('minigame.ludo.horsesVal', { count: selfHorses })}${
          selfStreak > 0 ? ` | ${t('minigame.ludo.streakVal', { count: selfStreak })}` : ''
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
        emptyText={t('minigame.ludo.leaderboardEmpty')}
        initialsFallback="CN"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.ludo.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.ludo.historyEmpty')}
        t={t}
      />
    </view>
  );
});
