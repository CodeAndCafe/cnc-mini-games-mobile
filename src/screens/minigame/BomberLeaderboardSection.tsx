import { memo } from '@lynx-js/react';

import type {
  BomberGameMode,
  BomberLeaderboardEntry,
  BomberLeaderboardModeFilter,
  BomberLeaderboardPlayerFilter,
  BomberLeaderboardSort,
  BomberMatchHistoryItem,
  LocalBomberStats,
} from '../../api/bomberMinigame';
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

export interface BomberLeaderboardSectionProps {
  t: TranslateFn;
  entries: BomberLeaderboardEntry[];
  myEntry: BomberLeaderboardEntry | null;
  localStats: LocalBomberStats;
  total?: number;
  selfPlayerId?: string;
  history: BomberMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: BomberLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: BomberLeaderboardPlayerFilter) => void;
  modeFilter: BomberLeaderboardModeFilter;
  onChangeModeFilter: (next: BomberLeaderboardModeFilter) => void;
  sort?: BomberLeaderboardSort;
  onChangeSort?: (next: BomberLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getModeLabel(mode: BomberGameMode, t: TranslateFn): string {
  if (mode === 'survival') return t('minigame.bomber.modeSurvival');
  if (mode === 'ai_battle') return t('minigame.bomber.modeAiBattle');
  if (mode === 'online_pvp') return t('minigame.bomber.modeOnline');
  return t('minigame.bomber.modeCampaign');
}

function getBomberMetric(
  entry: BomberLeaderboardEntry,
  sort: BomberLeaderboardSort,
  modeFilter: BomberLeaderboardModeFilter,
  t: TranslateFn,
): string {
  if (sort === 'campaign' || (sort === 'elo' && modeFilter === 'campaign')) {
    return t('minigame.bomber.stageVal', { stage: entry.campaignBestStage });
  }
  if (sort === 'survival' || (sort === 'elo' && modeFilter === 'survival')) {
    return t('minigame.scoreLabel', {
      score: entry.survivalBestScore.toLocaleString('en-US'),
    });
  }
  if (sort === 'wins') {
    return t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed });
  }
  if (sort === 'kills') {
    return t('minigame.bomber.killsVal', { count: entry.totalKills });
  }
  if (sort === 'boss_kills') {
    return t('minigame.bomber.bossVal', { count: entry.bossKills });
  }
  if (sort === 'easter_eggs') {
    return t('minigame.bomber.eggsVal', { count: entry.easterEggsTotal });
  }
  if (sort === 'best_streak') {
    return t('minigame.lb.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const BomberLeaderboardSection = memo(function BomberLeaderboardSection({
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
}: BomberLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfStage = myEntry?.campaignBestStage ?? localStats.campaignBestStage;
  const selfBossKills = myEntry?.bossKills ?? localStats.bossKills;
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);

  const playerFilters = onChangePlayerFilter
    ? [
        { id: 'all' as const, label: t('minigame.filterAll') },
        { id: 'member' as const, label: t('minigame.filterRegistered') },
        { id: 'guest' as const, label: t('minigame.filterGuest') },
      ]
    : undefined;

  const modeOptions = [
    { id: 'all' as const, label: t('minigame.bomber.filterAll') },
    { id: 'campaign' as const, label: t('minigame.bomber.filterCampaign') },
    { id: 'survival' as const, label: t('minigame.bomber.filterSurvival') },
    { id: 'ai_battle' as const, label: t('minigame.bomber.modeAiBattle') },
    { id: 'online_pvp' as const, label: t('minigame.bomber.filterPvp') },
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'campaign' as const, label: t('minigame.lb.sortCampaign') },
        { id: 'survival' as const, label: t('minigame.lb.sortSurvival') },
        { id: 'kills' as const, label: t('minigame.lb.sortKills') },
        { id: 'boss_kills' as const, label: t('minigame.lb.sortBossKills') },
        { id: 'easter_eggs' as const, label: t('minigame.lb.sortEggs') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `bm-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getBomberMetric(entry, sort, modeFilter, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.bomber.stageVal', { stage: entry.campaignBestStage })} | ${t(
      'minigame.bomber.killsVal',
      { count: entry.totalKills },
    )} | ${t('minigame.bomber.eggsVal', { count: entry.easterEggsTotal })}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.bomber.historyWon')
      : t('minigame.bomber.historyLost', { rank: item.myRank }),
    badges: [
      getModeLabel(item.mode, t),
      ...(item.stageReached > 0
        ? [t('minigame.bomber.stageVal', { stage: item.stageReached })]
        : []),
    ],
    subLine: `${t('minigame.scoreLabel', { score: item.score })} | ${t('minigame.bomber.killsVal', {
      count: item.kills + item.monstersKilled,
    })}`,
    eloDelta: item.myEloDelta,
    rightSub: t('minigame.bomber.eggsVal', { count: item.easterEggsFound }),
  }));

  return (
    <view className="card-surface minigame-lb-card bomber-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.bomber.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/bomber/trophy.webp"
        fallbackColor="#d97706"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="bomber"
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
          'minigame.bomber.stageVal',
          { stage: selfStage },
        )} | ${t('minigame.bomber.bossVal', { count: selfBossKills })}`}
        rightSub={t('minigame.winsGames', { wins: selfWins, games: selfGames })}
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total ?? entries.length}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.bomber.leaderboardEmpty')}
        initialsFallback="BM"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.bomber.historyTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.bomber.historyEmpty')}
        t={t}
      />
    </view>
  );
});
