import { memo } from '@lynx-js/react';

import {
  ARCADE_GAME_KEYS,
  type ArcadeLeaderboardEntry,
  type ArcadeLeaderboardFilter,
  type ArcadeLeaderboardGameFilter,
  type ArcadeLeaderboardSort,
  type ArcadeProfileRanksResponse,
} from '../../api/arcadeLeaderboard';
import type { MinigameKind } from '../../api/minigames';
import { computeRankTier, formatWinRate } from '../../lib/rankTier';
import type { TranslateFn } from '../../utils/time';
import { isAuthRequiredHubGame } from './ArcadeGameCatalog';
import {
  LeaderboardCardHeader,
  LeaderboardFilterBar,
  LeaderboardRowsBody,
  LeaderboardSelfCard,
  RankTierBadge,
  isSelfLeaderboardEntry,
  type LeaderboardDisplayRow,
} from './LeaderboardPrimitives';

export interface GlobalLeaderboardSectionProps {
  t: TranslateFn;
  entries: ArcadeLeaderboardEntry[];
  myEntry: ArcadeLeaderboardEntry | null;
  profileRanks: ArcadeProfileRanksResponse | null;
  total: number;
  selfPlayerId: string;
  selfDisplayName: string;
  selfIsGuest: boolean;
  isLoggedIn?: boolean;
  filter: ArcadeLeaderboardFilter;
  onChangeFilter: (next: ArcadeLeaderboardFilter) => void;
  gameFilter: ArcadeLeaderboardGameFilter;
  onChangeGameFilter: (next: ArcadeLeaderboardGameFilter) => void;
  sort: ArcadeLeaderboardSort;
  onChangeSort: (next: ArcadeLeaderboardSort) => void;
  searchQuery: string;
  onSubmitSearch: (q: string) => void;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  onRefresh: () => void;
  onLoadMore: () => void;
  onJumpToGame?: (game: MinigameKind) => void;
}

const GAME_NAME_KEY: Record<MinigameKind, string> = {
  monopoly: 'minigame.switchMonopoly',
  gunny: 'minigame.switchGunny',
  uno: 'minigame.switchUno',
  kittens: 'minigame.switchKittens',
  bomber: 'minigame.switchBomber',
  ludo: 'minigame.switchLudo',
  baucua: 'minigame.switchBaucua',
  skygarden: 'minigame.switchSkygarden',
  chess: 'minigame.switchChess',
  xiangqi: 'minigame.switchXiangqi',
  domino: 'minigame.switchDomino',
  go: 'minigame.switchGo',
};

function getGlobalMetric(
  entry: ArcadeLeaderboardEntry,
  sort: ArcadeLeaderboardSort,
  t: TranslateFn,
  visibleGameCount: number,
): string {
  if (sort === 'avg_elo') return t('minigame.lb.avgEloVal', { elo: entry.avgElo });
  if (sort === 'total_wins') {
    return t('minigame.winsGames', { wins: entry.totalWins, games: entry.totalMatches });
  }
  if (sort === 'total_matches') {
    return t('minigame.lb.matchesVal', { count: entry.totalMatches });
  }
  if (sort === 'games_played') {
    return t('minigame.lb.gamesCountDynamic', {
      count: entry.gamesPlayedCount,
      total: visibleGameCount,
    });
  }
  return t('minigame.lb.powerVal', { power: entry.arcadePower });
}

export const GlobalLeaderboardSection = memo(function GlobalLeaderboardSection({
  t,
  entries,
  myEntry,
  profileRanks,
  total,
  selfPlayerId,
  selfDisplayName,
  selfIsGuest,
  isLoggedIn,
  filter,
  onChangeFilter,
  gameFilter,
  onChangeGameFilter,
  sort,
  onChangeSort,
  searchQuery,
  onSubmitSearch,
  loading,
  loadingMore,
  error,
  onRefresh,
  onLoadMore,
  onJumpToGame,
}: GlobalLeaderboardSectionProps) {
  if (__MAIN_THREAD__) return null;

  const effectiveLoggedIn = isLoggedIn ?? !selfIsGuest;
  const visibleGameKeys = ARCADE_GAME_KEYS.filter(
    (g) => effectiveLoggedIn || !isAuthRequiredHubGame(g),
  );
  const visibleGameCount = visibleGameKeys.length;

  const effectiveSelf = myEntry ?? profileRanks?.overall ?? null;
  const selfPower = effectiveSelf?.arcadePower ?? 1200;
  const selfTier = effectiveSelf?.rankTier ?? computeRankTier(selfPower);
  const selfRank = effectiveSelf?.rank ?? 0;
  const selfWins = effectiveSelf?.totalWins ?? 0;
  const selfMatches = effectiveSelf?.totalMatches ?? 0;
  const selfGamesCount = effectiveSelf?.gamesPlayedCount ?? 0;
  const selfWinRate = formatWinRate(selfWins, selfMatches, effectiveSelf?.winRate);

  const playerFilters = [
    { id: 'all' as const, label: t('minigame.filterAll') },
    { id: 'member' as const, label: t('minigame.filterRegistered') },
    { id: 'guest' as const, label: t('minigame.filterGuest') },
  ];

  const gameOptions = [
    {
      id: 'all' as const,
      label: t('minigame.lb.allVisibleGames', { count: visibleGameCount }),
    },
    ...visibleGameKeys.map((g) => ({ id: g, label: t(GAME_NAME_KEY[g]) })),
  ];

  const sortOptions = [
    { id: 'arcade_power' as const, label: t('minigame.lb.sortPower') },
    { id: 'avg_elo' as const, label: t('minigame.lb.sortAvgElo') },
    { id: 'total_wins' as const, label: t('minigame.sortWins') },
    { id: 'total_matches' as const, label: t('minigame.lb.sortMatches') },
    { id: 'games_played' as const, label: t('minigame.lb.sortGamesCount') },
  ];

  const rows: LeaderboardDisplayRow[] = entries.map((entry) => {
    const bestGame = entry.bestGame;
    const canShowBest =
      bestGame !== null && (effectiveLoggedIn || !isAuthRequiredHubGame(bestGame));
    const bestLabel = canShowBest ? t(GAME_NAME_KEY[bestGame]) : '--';
    return {
      key: `global-${entry.playerType}-${entry.playerId}`,
      rank: entry.rank,
      playerType: entry.playerType,
      playerId: entry.playerId,
      displayName: entry.displayName,
      tier: entry.rankTier,
      primaryMetric: getGlobalMetric(entry, sort, t, visibleGameCount),
      secondaryMetric: t('minigame.lb.winRateVal', { rate: `${entry.winRate}%` }),
      subLine: `${t('minigame.lb.gamesCountDynamic', {
        count: entry.gamesPlayedCount,
        total: visibleGameCount,
      })} | ${t(
        'minigame.winsGames',
        { wins: entry.totalWins, games: entry.totalMatches },
      )} | ${bestLabel}`,
      isMe: isSelfLeaderboardEntry(entry, effectiveSelf, selfPlayerId, selfIsGuest),
    };
  });

  return (
    <view className="card-surface minigame-lb-card">
      <LeaderboardCardHeader
        title={t('minigame.lb.globalTitle')}
        total={total}
        fallbackIcon="crown"
        fallbackColor="#ca8a04"
        t={t}
        onRefresh={onRefresh}
      />

      <LeaderboardFilterBar
        accent="global"
        playerFilters={playerFilters}
        activePlayerFilter={filter}
        onChangePlayerFilter={onChangeFilter}
        modeOptions={gameOptions}
        activeMode={gameFilter}
        onChangeMode={onChangeGameFilter}
        sortOptions={sortOptions}
        activeSort={sort}
        onChangeSort={onChangeSort}
        searchQuery={searchQuery}
        onSubmitSearch={onSubmitSearch}
        t={t}
      />

      <LeaderboardSelfCard
        displayName={effectiveSelf?.displayName || selfDisplayName}
        isGuest={selfIsGuest}
        rank={selfRank}
        elo={selfPower}
        tier={selfTier}
        metaLine={`${t('minigame.lb.powerVal', { power: selfPower })} | ${t(
          'minigame.lb.gamesCountDynamic',
          { count: selfGamesCount, total: visibleGameCount },
        )} | ${t('minigame.lb.winRateVal', { rate: selfWinRate })}`}
        rightSub={t('minigame.winsGames', { wins: selfWins, games: selfMatches })}
        t={t}
      />

      <LeaderboardRowsBody
        rows={rows}
        total={total}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        emptyText={t('minigame.lb.globalEmpty')}
        initialsFallback="CN"
        isSearching={Boolean(searchQuery.trim())}
        onRefresh={onRefresh}
        onLoadMore={onLoadMore}
        t={t}
      />

      {profileRanks && (
        <view className="lb-six-game-section">
          <text className="lb-six-game-title">
            {t('minigame.lb.yourVisibleGamesTitle', { count: visibleGameCount })}
          </text>
          <view className="lb-six-game-grid">
            {visibleGameKeys.map((gameKey) => {
              const info = profileRanks.games[gameKey];
              if (!info) return null;
              const gameName = t(GAME_NAME_KEY[gameKey]);
              return (
                <view
                  key={`six-${gameKey}`}
                  className="lb-six-game-tile"
                  accessibility-element={true}
                  accessibility-label={gameName}
                  accessibility-traits="button"
                  bindtap={() => onJumpToGame?.(gameKey)}
                >
                  <view className="lb-six-game-tile-head">
                    <text className="lb-six-game-name" text-maxline="1">
                      {gameName}
                    </text>
                    <text className="lb-six-game-rank">
                      {info.ranked && info.rank > 0
                        ? t('minigame.rankHash', { rank: info.rank })
                        : '--'}
                    </text>
                  </view>
                  <view className="lb-six-game-tile-head">
                    <RankTierBadge tier={info.rankTier} size="sm" />
                    <text className="lb-six-game-meta">
                      {t('minigame.eloLabel', { elo: info.elo })}
                    </text>
                  </view>
                  <text className="lb-six-game-meta" text-maxline="1">
                    {`${t('minigame.winsGames', { wins: info.wins, games: info.matches })} | ${info.winRate}%`}
                  </text>
                </view>
              );
            })}
          </view>
        </view>
      )}
    </view>
  );
});
