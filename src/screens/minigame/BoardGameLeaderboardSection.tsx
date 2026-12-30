import { memo } from '@lynx-js/react';

import {
  BOARD_GAME_META,
  type BoardGameSlug,
  type BoardLeaderboardEntry,
  type BoardLeaderboardPlayerFilter,
  type BoardLeaderboardSort,
  type BoardMatchHistoryItem,
  type LocalBoardStats,
} from '../../api/boardMinigame';
import type { NavIconName } from '../../components/NavIcons';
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

const GAME_ICON: Record<BoardGameSlug, NavIconName> = {
  chess: 'chess',
  xiangqi: 'xiangqi',
  domino: 'domino',
  go: 'weiqi',
};

export interface BoardGameLeaderboardSectionProps {
  game: BoardGameSlug;
  t: TranslateFn;
  entries: BoardLeaderboardEntry[];
  myEntry: BoardLeaderboardEntry | null;
  localStats: LocalBoardStats;
  total?: number;
  selfPlayerId?: string;
  history: BoardMatchHistoryItem[];
  historyLoading: boolean;
  selfDisplayName: string;
  selfIsGuest: boolean;
  playerFilter?: BoardLeaderboardPlayerFilter;
  onChangePlayerFilter?: (next: BoardLeaderboardPlayerFilter) => void;
  modeFilter: string;
  onChangeModeFilter: (next: string) => void;
  sort?: BoardLeaderboardSort;
  onChangeSort?: (next: BoardLeaderboardSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore?: () => void;
}

function getBoardMetric(
  entry: BoardLeaderboardEntry,
  sort: BoardLeaderboardSort,
  t: TranslateFn,
): string {
  if (sort === 'wins') return t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed });
  if (sort === 'matches') return t('minigame.lb.matchesVal', { count: entry.matchesPlayed });
  if (sort === 'best_streak') return t('minigame.lb.streakVal', { count: entry.bestStreak });
  return t('minigame.eloLabel', { elo: entry.eloRating });
}

export const BoardGameLeaderboardSection = memo(function BoardGameLeaderboardSection({
  game,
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
}: BoardGameLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const meta = BOARD_GAME_META[game];
  const selfElo = myEntry?.eloRating ?? localStats.eloRating;
  const selfTier = myEntry?.rankTier ?? computeRankTier(selfElo);
  const selfWins = myEntry?.wins ?? localStats.wins;
  const selfGames = myEntry?.matchesPlayed ?? localStats.matchesPlayed;
  const selfWinRate = formatWinRate(selfWins, selfGames, myEntry?.winRate);
  const selfBestStreak = myEntry?.bestStreak ?? localStats.bestStreak;

  const playerFilters = onChangePlayerFilter
    ? [
        { id: 'all' as const, label: t('minigame.filterAll') },
        { id: 'member' as const, label: t('minigame.filterRegistered') },
        { id: 'guest' as const, label: t('minigame.filterGuest') },
      ]
    : undefined;

  const modeOptions = [
    { id: 'all', label: t('minigame.modeAll') },
    ...meta.modes.map((m) => ({ id: m.id, label: m.nameVi })),
  ];

  const sortOptions = onChangeSort
    ? [
        { id: 'elo' as const, label: t('minigame.sortElo') },
        { id: 'wins' as const, label: t('minigame.sortWins') },
        { id: 'matches' as const, label: t('minigame.lb.sortMatches') },
        { id: 'best_streak' as const, label: t('minigame.sortStreak') },
      ]
    : undefined;

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => ({
    key: `bd-${game}-${entry.playerType}-${entry.playerId}`,
    rank: entry.rank,
    playerType: entry.playerType,
    playerId: entry.playerId,
    displayName: entry.displayName,
    tier: entry.rankTier,
    primaryMetric: getBoardMetric(entry, sort, t),
    secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
    subLine: `${t('minigame.winsGames', { wins: entry.wins, games: entry.matchesPlayed })} | ${t(
      'minigame.lb.streakVal',
      { count: entry.bestStreak },
    )}`,
    isMe: isSelfLeaderboardEntry(entry, myEntry, selfPlayerId, selfIsGuest),
  }));

  const historyItems: LeaderboardHistoryDisplayItem[] = history.map((item) => ({
    id: item.id,
    won: item.won,
    resultLabel: item.isDraw
      ? t('minigame.board.historyDraw')
      : item.won
        ? t('minigame.board.historyWon')
        : t('minigame.board.historyLost'),
    badges: [meta.modes.find((m) => m.id === item.mode)?.nameVi ?? item.mode],
    subLine: `#${item.roomCode}${item.reason ? ` | ${item.reason}` : ''}`,
    eloDelta: item.myEloDelta,
    rightSub: item.durationSec > 0 ? `${Math.max(1, Math.round(item.durationSec / 60))}p` : undefined,
  }));

  return (
    <view className={`card-surface minigame-lb-card board-lb-card--${game}`}>
      <LeaderboardCardHeader
        title={t('minigame.board.leaderboardTitle', { game: meta.titleVi })}
        total={total ?? entries.length}
        fallbackIcon={GAME_ICON[game]}
        fallbackColor={meta.accentHex}
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent={game}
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
          'minigame.lb.streakVal',
          { count: selfBestStreak },
        )}`}
        rightSub={t('minigame.winsGames', { wins: selfWins, games: selfGames })}
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total ?? entries.length}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.board.leaderboardEmpty', { game: meta.titleVi })}
        initialsFallback={game.slice(0, 2).toUpperCase()}
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      <LeaderboardHistoryPanel
        title={t('minigame.board.historyTitle', { game: meta.titleVi })}
        items={historyItems}
        loading={historyLoading}
        emptyText={t('minigame.board.historyEmpty')}
        t={t}
      />
    </view>
  );
});
