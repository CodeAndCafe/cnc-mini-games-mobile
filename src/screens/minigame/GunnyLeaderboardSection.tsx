import { memo } from '@lynx-js/react';

import type {
  GunnyLeaderboardEntry,
  GunnyLeaderboardFilter,
  GunnyLeaderboardModeFilter,
  GunnyLeaderboardSort,
  GunnyMatchHistoryItem,
  LocalGunnyStats,
} from '../../api/gunnyMinigame';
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

export interface GunnyLeaderboardSectionProps {
  t: TranslateFn;
  entries: GunnyLeaderboardEntry[];
  myEntry: GunnyLeaderboardEntry | null;
  localStats: LocalGunnyStats;
  total?: number;
  selfPlayerId?: string;
  selfDisplayName: string;
  selfIsGuest: boolean;
  filter: GunnyLeaderboardFilter;
  onChangeFilter: (next: GunnyLeaderboardFilter) => void;
  modeFilter?: GunnyLeaderboardModeFilter;
  onChangeModeFilter?: (next: GunnyLeaderboardModeFilter) => void;
  sort: GunnyLeaderboardSort;
  onChangeSort: (next: GunnyLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  history?: GunnyMatchHistoryItem[];
  historyLoading?: boolean;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getMetricText(
  entry: GunnyLeaderboardEntry,
  sort: GunnyLeaderboardSort,
  t: TranslateFn,
): string {
  if (sort === 'wins') {
    return t('minigame.winsGames', { wins: entry.wins, games: entry.gamesPlayed });
  }
  if (sort === 'boss_clears') {
    return t('minigame.gunny.bossClearsVal', { count: entry.bossClears });
  }
  if (sort === 'pit_kos') {
    return t('minigame.gunny.pitKosVal', { count: entry.pitKos });
  }
  if (sort === 'best_score') {
    return t('minigame.scoreLabel', { score: entry.bestScore.toLocaleString('en-US') });
  }
  if (sort === 'total_kills') {
    return t('minigame.bomber.killsVal', { count: entry.totalKills });
  }
  if (sort === 'best_streak') {
    return t('minigame.lb.streakVal', { count: entry.bestStreak });
  }
  return t('minigame.eloLabel', { elo: entry.elo });
}

function getGunnyHistoryModeLabel(mode: string, pveMode: string | null | undefined, t: TranslateFn): string {
  if (pveMode === 'boss_rush') return t('minigame.lb.gunnyModeBossRush');
  if (pveMode === 'nightmare') return t('minigame.lb.gunnyModeNightmare');
  if (pveMode === 'chaos_mutator') return t('minigame.lb.gunnyModeChaos');
  if (pveMode === 'timed_raid') return t('minigame.lb.gunnyModeTimed');
  if (mode === 'boss_raid') return t('minigame.gunny.modeBoss');
  if (mode === 'online_pvp') return t('minigame.gunny.modeOnline');
  return t('minigame.gunny.modeSolo');
}

export const GunnyLeaderboardSection = memo(function GunnyLeaderboardSection({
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
}: GunnyLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const selfElo = myEntry?.elo ?? localStats.elo;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.gamesPlayed ?? localStats.gamesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);
  const selfBossClears = myEntry?.bossClears ?? localStats.bossClears;
  const selfPitKos = myEntry?.pitKos ?? localStats.pitKos;

  const playerFilters = [
    { id: 'all' as const, label: t('minigame.gunny.filterAll') },
    { id: 'member' as const, label: t('minigame.gunny.filterMember') },
    { id: 'guest' as const, label: t('minigame.gunny.filterGuest') },
  ];

  const modeOptions = onChangeModeFilter
    ? [
        { id: 'all' as const, label: t('minigame.lb.gunnyModeAll') },
        { id: 'solo_pvp' as const, label: t('minigame.lb.gunnyModeSolo') },
        { id: 'online_pvp' as const, label: t('minigame.lb.gunnyModeOnline') },
        { id: 'boss_raid' as const, label: t('minigame.lb.gunnyModeBoss') },
        { id: 'boss_rush' as const, label: t('minigame.lb.gunnyModeBossRush') },
        { id: 'nightmare' as const, label: t('minigame.lb.gunnyModeNightmare') },
        { id: 'chaos_mutator' as const, label: t('minigame.lb.gunnyModeChaos') },
        { id: 'timed_raid' as const, label: t('minigame.lb.gunnyModeTimed') },
        { id: 'pvp_2v2' as const, label: t('minigame.lb.gunnyMode2v2') },
        { id: 'pvp_4p_ffa' as const, label: t('minigame.lb.gunnyModeFfa') },
      ]
    : undefined;

  const sortOptions = [
    { id: 'elo' as const, label: t('minigame.gunny.sortElo') },
    { id: 'wins' as const, label: t('minigame.gunny.sortWins') },
    { id: 'boss_clears' as const, label: t('minigame.gunny.sortBossClears') },
    { id: 'pit_kos' as const, label: t('minigame.gunny.sortPitKos') },
    { id: 'best_score' as const, label: t('minigame.sortBestScore') },
    { id: 'total_kills' as const, label: t('minigame.lb.sortTotalKills') },
    { id: 'best_streak' as const, label: t('minigame.sortStreak') },
  ];

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `gn-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getMetricText(entry, sort, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', { wins: entry.wins, games: entry.gamesPlayed })} | ${t(
      'minigame.gunny.bossClearsVal',
      { count: entry.bossClears },
    )} | ${t('minigame.gunny.pitKosVal', { count: entry.pitKos })}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.won
      ? t('minigame.bomber.historyWon')
      : t('minigame.bomber.historyLost', { rank: item.myRank }),
    badges: [
      getGunnyHistoryModeLabel(item.mode, item.pveMode, t),
      ...(item.bossCleared ? [t('minigame.gunny.sortBossClears')] : []),
    ],
    subLine: `#${item.roomCode} | ${t('minigame.gunny.dmgLabel', { dmg: item.damageDealt })} | ${t(
      'minigame.gunny.pitKosVal',
      { count: item.pitKos },
    )}`,
    eloDelta: item.myEloDelta,
    rightSub: t('minigame.scoreLabel', { score: item.score.toLocaleString('en-US') }),
  }));

  return (
    <view className="card-surface minigame-lb-card gunny-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.gunny.leaderboardTitle')}
        total={total ?? entries.length}
        emblemSrc="./minigames/gunny/trophy.webp"
        fallbackColor="#ea580c"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="gunny"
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
        t={t}
      />

      <LeaderboardSelfCard
        displayName={myEntry?.displayName || selfDisplayName}
        isGuest={selfIsGuest}
        rank={myEntry?.rank ?? 0}
        elo={selfElo}
        tier={selfTier}
        metaLine={`${t('minigame.eloLabel', { elo: selfElo })} (${selfWinRate}) | ${t(
          'minigame.gunny.bossClearsVal',
          { count: selfBossClears },
        )} | ${t('minigame.gunny.pitKosVal', { count: selfPitKos })}`}
        rightSub={t('minigame.winsGames', { wins: selfWins, games: selfGames })}
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total ?? entries.length}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.gunny.leaderboardEmpty')}
        initialsFallback="GN"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.lb.gunnyHistoryTitle')}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.lb.gunnyHistoryEmpty')}
        t={t}
      />
    </view>
  );
});
