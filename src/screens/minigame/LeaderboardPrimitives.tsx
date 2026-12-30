import { memo, useEffect, useState, type ReactNode } from '@lynx-js/react';

import { LynxInput } from '../../components/LynxInput';
import { NavIcon, type NavIconName } from '../../components/NavIcons';
import { RANK_TIER_VISUALS, type RankTierInfo } from '../../lib/rankTier';
import type { TranslateFn } from '../../utils/time';

export type LeaderboardAccentKey =
  | 'global'
  | 'monopoly'
  | 'gunny'
  | 'uno'
  | 'kittens'
  | 'bomber'
  | 'ludo'
  | 'baucua'
  | 'skygarden'
  | 'chess'
  | 'xiangqi'
  | 'domino'
  | 'go';

export interface LeaderboardOptionItem<T extends string> {
  id: T;
  label: string;
}

export interface LeaderboardDisplayRow {
  key: string;
  rank: number;
  playerType: 'user' | 'guest';
  playerId: string;
  displayName: string;
  tier: RankTierInfo;
  primaryMetric: string;
  secondaryMetric?: string;
  subLine: string;
  isMe: boolean;
}

export interface LeaderboardHistoryDisplayItem {
  id: string;
  won: boolean;
  resultLabel: string;
  badges: string[];
  subLine: string;
  eloDelta: number;
  rightSub?: string;
}

export function getLeaderboardInitials(name: string, fallback = 'MG'): string {
  const clean = name.trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function isSelfLeaderboardEntry(
  entry: { playerId: string; playerType: 'user' | 'guest'; displayName: string },
  myEntry: { playerId: string; playerType: 'user' | 'guest' } | null,
  selfPlayerId?: string,
  selfIsGuest?: boolean,
): boolean {
  if (myEntry && myEntry.playerId && entry.playerId === myEntry.playerId && entry.playerType === myEntry.playerType) {
    return true;
  }
  if (selfPlayerId && entry.playerId === selfPlayerId) {
    if (selfIsGuest === undefined) return true;
    return entry.playerType === (selfIsGuest ? 'guest' : 'user');
  }
  return false;
}

export const RankTierBadge = memo(function RankTierBadge({
  tier,
  size = 'md',
}: {
  tier: RankTierInfo;
  size?: 'sm' | 'md';
}) {
  const visual = RANK_TIER_VISUALS[tier.id];
  return (
    <view
      className={size === 'sm' ? 'lb-tier-pill lb-tier-pill--sm' : 'lb-tier-pill'}
      style={{
        backgroundColor: visual.bgHex,
        borderColor: visual.accentHex,
      }}
    >
      <text
        className={size === 'sm' ? 'lb-tier-pill-text lb-tier-pill-text--sm' : 'lb-tier-pill-text'}
        style={{ color: visual.textHex }}
        text-maxline="1"
      >
        {tier.labelVi}
      </text>
    </view>
  );
});

export const LeaderboardCardHeader = memo(function LeaderboardCardHeader({
  title,
  total,
  emblemSrc,
  fallbackIcon = 'trophy',
  fallbackColor = 'var(--brand-amp)',
  t,
  onRefresh,
}: {
  title: string;
  total?: number;
  emblemSrc?: string;
  fallbackIcon?: NavIconName;
  fallbackColor?: string;
  t: TranslateFn;
  onRefresh: () => void;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <view className="minigame-lb-header">
      <view className="minigame-lb-title-row">
        {emblemSrc && !imgError ? (
          <image
            className="minigame-lb-trophy-img"
            src={emblemSrc}
            mode="aspectFit"
            binderror={() => setImgError(true)}
          />
        ) : (
          <NavIcon name={fallbackIcon} size={22} color={fallbackColor} />
        )}
        <text className="minigame-lb-title" text-maxline="1">
          {title}
        </text>
        {typeof total === 'number' && total > 0 && (
          <view className="lb-total-pill">
            <text className="lb-total-pill-text">
              {t('minigame.lb.totalPlayers', { count: total })}
            </text>
          </view>
        )}
      </view>

      <view
        className="minigame-icon-btn"
        accessibility-element={true}
        accessibility-label={t('minigame.leaderboardRefresh')}
        accessibility-traits="button"
        bindtap={onRefresh}
      >
        <NavIcon name="refresh" size={17} color="var(--color-01)" />
      </view>
    </view>
  );
});

export const LeaderboardFilterBar = memo(function LeaderboardFilterBar<
  TPlayer extends string,
  TMode extends string = string,
  TSort extends string = string,
>({
  accent,
  playerFilters,
  activePlayerFilter,
  onChangePlayerFilter,
  modeOptions,
  activeMode,
  onChangeMode,
  sortOptions,
  activeSort,
  onChangeSort,
  searchQuery,
  onSubmitSearch,
  extraControls,
  t,
}: {
  accent: LeaderboardAccentKey;
  playerFilters?: ReadonlyArray<LeaderboardOptionItem<TPlayer>>;
  activePlayerFilter?: TPlayer;
  onChangePlayerFilter?: (next: TPlayer) => void;
  modeOptions?: ReadonlyArray<LeaderboardOptionItem<TMode>>;
  activeMode?: TMode;
  onChangeMode?: (next: TMode) => void;
  sortOptions?: ReadonlyArray<LeaderboardOptionItem<TSort>>;
  activeSort?: TSort;
  onChangeSort?: (next: TSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  extraControls?: ReactNode;
  t: TranslateFn;
}) {
  const [draft, setDraft] = useState(searchQuery ?? '');
  const [searchOpen, setSearchOpen] = useState<boolean>(() => Boolean((searchQuery ?? '').trim()));

  useEffect(() => {
    setDraft(searchQuery ?? '');
    if ((searchQuery ?? '').trim()) {
      setSearchOpen(true);
    }
  }, [searchQuery]);

  const activeChipClass = `minigame-chip-btn lb-compact-chip lb-chip-active--${accent}`;
  const inactiveChipClass = 'minigame-chip-btn lb-compact-chip';
  const showSearchInput = Boolean(onSubmitSearch && (searchOpen || (searchQuery ?? '').trim().length > 0));

  return (
    <view className="lb-filter-stack">
      {(playerFilters && playerFilters.length > 0 && onChangePlayerFilter) || onSubmitSearch ? (
        <view className="lb-filter-top-row">
          {playerFilters && playerFilters.length > 0 && onChangePlayerFilter && (
            <view className="minigame-seg-row lb-filter-seg-row">
              {playerFilters.map((f) => {
                const active = activePlayerFilter === f.id;
                return (
                  <view
                    key={`pf-${f.id}`}
                    className={
                      active
                        ? `minigame-seg-btn lb-compact-seg-btn lb-chip-active--${accent}`
                        : 'minigame-seg-btn lb-compact-seg-btn'
                    }
                    accessibility-element={true}
                    accessibility-label={f.label}
                    accessibility-traits={active ? 'selected' : 'button'}
                    bindtap={() => onChangePlayerFilter(f.id)}
                  >
                    <text
                      className={
                        active ? 'minigame-seg-text lb-chip-text--active' : 'minigame-seg-text'
                      }
                      text-maxline="1"
                    >
                      {f.label}
                    </text>
                  </view>
                );
              })}
            </view>
          )}

          {onSubmitSearch && (
            <view
              className={
                showSearchInput
                  ? `lb-search-toggle-btn lb-chip-active--${accent}`
                  : 'lb-search-toggle-btn'
              }
              accessibility-element={true}
              accessibility-label={t('minigame.lb.searchBtn')}
              accessibility-traits={showSearchInput ? 'selected' : 'button'}
              bindtap={() => {
                if (showSearchInput) {
                  setSearchOpen(false);
                  if ((searchQuery ?? '').trim()) {
                    setDraft('');
                    onSubmitSearch('');
                  }
                } else {
                  setSearchOpen(true);
                }
              }}
            >
              <NavIcon
                name={showSearchInput ? 'close' : 'search'}
                size={16}
                color={showSearchInput ? '#ffffff' : 'var(--color-01)'}
              />
            </view>
          )}
        </view>
      ) : null}

      {showSearchInput && onSubmitSearch && (
        <view className="lb-search-row">
          <view className="lb-search-input-wrap">
            <LynxInput
              value={draft}
              onChange={(val) => {
                setDraft(val);
                if (val.trim() === '' && (searchQuery ?? '').trim() !== '') {
                  onSubmitSearch('');
                }
              }}
              placeholder={t('minigame.lb.searchPlaceholder')}
              leadingIcon="search"
              clearable={true}
              maxLength={40}
              confirmType="search"
              onConfirm={(val) => onSubmitSearch(val.trim())}
            />
          </view>
          <view
            className={`lb-search-submit-btn lb-chip-active--${accent}`}
            accessibility-element={true}
            accessibility-label={t('minigame.lb.searchBtn')}
            accessibility-traits="button"
            bindtap={() => onSubmitSearch(draft.trim())}
          >
            <text className="lb-search-submit-text">{t('minigame.lb.searchBtn')}</text>
          </view>
        </view>
      )}

      {modeOptions && modeOptions.length > 0 && onChangeMode && (
        <scroll-view className="lb-mode-scroll" scroll-orientation="horizontal">
          <view className="lb-mode-strip">
            {modeOptions.map((m) => {
              const active = activeMode === m.id;
              return (
                <view
                  key={`mode-${m.id}`}
                  className={active ? activeChipClass : inactiveChipClass}
                  accessibility-element={true}
                  accessibility-label={m.label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onChangeMode(m.id)}
                >
                  <text
                    className={
                      active ? 'minigame-chip-text lb-chip-text--active' : 'minigame-chip-text'
                    }
                    text-maxline="1"
                  >
                    {m.label}
                  </text>
                </view>
              );
            })}
          </view>
        </scroll-view>
      )}

      {(extraControls || (sortOptions && sortOptions.length > 0 && onChangeSort)) && (
        <view className="minigame-lb-controls-row lb-controls-compact">
          {extraControls}
          {sortOptions && sortOptions.length > 0 && onChangeSort && (
            <scroll-view className="minigame-sort-scroll lb-sort-compact" scroll-orientation="horizontal">
              <view className="minigame-sort-strip">
                {sortOptions.map((s) => {
                  const active = activeSort === s.id;
                  return (
                    <view
                      key={`sort-${s.id}`}
                      className={active ? activeChipClass : inactiveChipClass}
                      accessibility-element={true}
                      accessibility-label={s.label}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onChangeSort(s.id)}
                    >
                      <text
                        className={
                          active ? 'minigame-chip-text lb-chip-text--active' : 'minigame-chip-text'
                        }
                        text-maxline="1"
                      >
                        {s.label}
                      </text>
                    </view>
                  );
                })}
              </view>
            </scroll-view>
          )}
        </view>
      )}
    </view>
  );
}) as <
  TPlayer extends string,
  TMode extends string = string,
  TSort extends string = string,
>(props: {
  accent: LeaderboardAccentKey;
  playerFilters?: ReadonlyArray<LeaderboardOptionItem<TPlayer>>;
  activePlayerFilter?: TPlayer;
  onChangePlayerFilter?: (next: TPlayer) => void;
  modeOptions?: ReadonlyArray<LeaderboardOptionItem<TMode>>;
  activeMode?: TMode;
  onChangeMode?: (next: TMode) => void;
  sortOptions?: ReadonlyArray<LeaderboardOptionItem<TSort>>;
  activeSort?: TSort;
  onChangeSort?: (next: TSort) => void;
  searchQuery?: string;
  onSubmitSearch?: (q: string) => void;
  extraControls?: ReactNode;
  t: TranslateFn;
}) => ReactNode;

export const LeaderboardSelfCard = memo(function LeaderboardSelfCard({
  displayName,
  isGuest,
  rank,
  elo,
  tier,
  metaLine,
  rightSub,
  t,
}: {
  displayName: string;
  isGuest: boolean;
  rank: number;
  elo: number;
  tier: RankTierInfo;
  metaLine: string;
  rightSub: string;
  t: TranslateFn;
}) {
  const visual = RANK_TIER_VISUALS[tier.id];
  const remaining = tier.nextTierElo !== null ? Math.max(0, tier.nextTierElo - Math.round(elo)) : 0;

  return (
    <view className="lb-self-card-wrap">
      <view className="lb-self-card-top">
        <view className="minigame-self-rank-left">
          <text className="minigame-self-rank-eyebrow">{t('minigame.yourRankTitle')}</text>
          <view className="minigame-self-rank-name-row">
            <text className="minigame-self-rank-name" text-maxline="1">
              {displayName}
            </text>
            <view
              className={
                isGuest
                  ? 'minigame-role-pill minigame-role-pill--guest'
                  : 'minigame-role-pill minigame-role-pill--member'
              }
            >
              <text
                className={
                  isGuest
                    ? 'minigame-role-pill-text minigame-role-pill-text--guest'
                    : 'minigame-role-pill-text minigame-role-pill-text--member'
                }
              >
                {isGuest ? t('minigame.guestBadge') : t('minigame.memberBadge')}
              </text>
            </view>
            <RankTierBadge tier={tier} size="sm" />
          </view>
          <text className="minigame-self-rank-meta" text-maxline="2">
            {metaLine}
          </text>
        </view>

        <view className="minigame-self-rank-badge">
          <text className="minigame-self-rank-num">
            {rank > 0 ? t('minigame.rankHash', { rank }) : t('minigame.unranked')}
          </text>
          <text className="minigame-self-rank-score" text-maxline="1">
            {rightSub}
          </text>
        </view>
      </view>

      <view className="lb-tier-progress-wrap">
        <view className="lb-tier-progress-head">
          <text className="lb-tier-progress-label">
            {tier.nextTierElo !== null
              ? t('minigame.lb.nextTierNeed', { points: remaining, next: tier.nextTierElo })
              : t('minigame.lb.maxTierReached')}
          </text>
          <text className="lb-tier-progress-label">{`${tier.progressPct}%`}</text>
        </view>
        <view className="lb-tier-progress-track">
          <view
            className="lb-tier-progress-fill"
            style={{
              width: `${Math.max(4, Math.min(100, tier.progressPct))}%`,
              backgroundColor: visual.accentHex,
            }}
          />
        </view>
      </view>
    </view>
  );
});

export const LeaderboardRowsBody = memo(function LeaderboardRowsBody({
  rows,
  total,
  loading,
  loadingMore,
  error,
  emptyText,
  initialsFallback,
  isSearching = false,
  onRefresh,
  onLoadMore,
  t,
}: {
  rows: LeaderboardDisplayRow[];
  total: number;
  loading: boolean;
  loadingMore?: boolean;
  error: string | null;
  emptyText: string;
  initialsFallback: string;
  isSearching?: boolean;
  onRefresh: () => void;
  onLoadMore?: () => void;
  t: TranslateFn;
}) {
  if (loading && rows.length === 0) {
    return (
      <view className="minigame-lb-skeleton">
        <view className="skeleton-block minigame-lb-skel-row" />
        <view className="skeleton-block minigame-lb-skel-row" />
        <view className="skeleton-block minigame-lb-skel-row" />
      </view>
    );
  }

  if (error && rows.length === 0) {
    return (
      <view className="minigame-lb-empty">
        <text className="muted-text">{t('minigame.leaderboardError')}</text>
        <view className="btn-outline minigame-retry-btn" bindtap={onRefresh}>
          <text className="btn-outline-text">{t('common.retry')}</text>
        </view>
      </view>
    );
  }

  if (rows.length === 0) {
    return (
      <view className="minigame-lb-empty">
        <NavIcon name="trophy" size={28} color="var(--ink-muted)" />
        <text className="muted-text minigame-lb-empty-text">{emptyText}</text>
      </view>
    );
  }

  const showPodium = !isSearching;
  const podiumRows = showPodium ? rows.slice(0, 3) : [];
  const listRows = showPodium ? rows.slice(3) : rows;
  const podiumSlots: Array<{ row: LeaderboardDisplayRow; tier: 'gold' | 'silver' | 'bronze' }> = [];
  if (podiumRows[0]) podiumSlots.push({ row: podiumRows[0], tier: 'gold' });
  if (podiumRows[1]) podiumSlots.push({ row: podiumRows[1], tier: 'silver' });
  if (podiumRows[2]) podiumSlots.push({ row: podiumRows[2], tier: 'bronze' });
  const hasMore = Boolean(onLoadMore && total > rows.length);

  return (
    <view className="minigame-lb-content">
      {showPodium && podiumSlots.length > 0 && (
        <view className="lb-podium-grid">
          {podiumSlots.map(({ row, tier }) => {
            const isChampion = tier === 'gold';
            return (
              <view
                key={`pod-${row.key}`}
                className={
                  row.isMe
                    ? `minigame-podium-card minigame-podium-card--${tier} lb-podium-slot lb-podium-slot--${tier} minigame-podium-card--me`
                    : `minigame-podium-card minigame-podium-card--${tier} lb-podium-slot lb-podium-slot--${tier}`
                }
              >
                <view className={isChampion ? 'lb-podium-head lb-podium-head--gold' : 'lb-podium-head'}>
                  <view className={`minigame-podium-medal minigame-podium-medal--${tier}`}>
                    <text className="minigame-podium-medal-text">
                      {t('minigame.rankHash', { rank: row.rank })}
                    </text>
                  </view>
                  <view className={isChampion ? 'minigame-podium-avatar lb-podium-avatar--gold' : 'minigame-podium-avatar'}>
                    <text className="minigame-podium-initials">
                      {getLeaderboardInitials(row.displayName, initialsFallback)}
                    </text>
                  </view>
                </view>

                <view className={isChampion ? 'lb-podium-body lb-podium-body--gold' : 'lb-podium-body'}>
                  <view className={isChampion ? 'lb-podium-name-row lb-podium-name-row--gold' : 'lb-podium-name-row'}>
                    <text className={isChampion ? 'minigame-podium-name lb-podium-name--gold' : 'minigame-podium-name'} text-maxline="1">
                      {row.displayName}
                    </text>
                    {row.isMe && (
                      <view className="lb-me-pill">
                        <text className="lb-me-pill-text">{t('minigame.lb.youBadge')}</text>
                      </view>
                    )}
                  </view>
                  <view className={isChampion ? 'lb-podium-badges lb-podium-badges--gold' : 'lb-podium-badges'}>
                    <RankTierBadge tier={row.tier} size="sm" />
                    <view
                      className={
                        row.playerType === 'guest'
                          ? 'minigame-role-pill minigame-role-pill--guest'
                          : 'minigame-role-pill minigame-role-pill--member'
                      }
                    >
                      <text
                        className={
                          row.playerType === 'guest'
                            ? 'minigame-role-pill-text minigame-role-pill-text--guest'
                            : 'minigame-role-pill-text minigame-role-pill-text--member'
                        }
                      >
                        {row.playerType === 'guest'
                          ? t('minigame.guestBadge')
                          : t('minigame.memberBadge')}
                      </text>
                    </view>
                  </view>
                </view>

                <view className={isChampion ? 'lb-podium-metric-col lb-podium-metric-col--gold' : 'lb-podium-metric-col'}>
                  <text className={isChampion ? 'minigame-podium-metric lb-podium-metric--gold' : 'minigame-podium-metric'} text-maxline="1">
                    {row.primaryMetric}
                  </text>
                  {!!row.secondaryMetric && (
                    <text className="lb-podium-sub-metric" text-maxline="1">
                      {row.secondaryMetric}
                    </text>
                  )}
                </view>
              </view>
            );
          })}
        </view>
      )}

      {listRows.length > 0 && (
        <view className="minigame-lb-list">
          {listRows.map((row) => (
            <view
              key={`row-${row.key}`}
              className={row.isMe ? 'minigame-lb-row minigame-lb-row--me' : 'minigame-lb-row'}
            >
              <text className="minigame-lb-row-rank">
                {t('minigame.rankHash', { rank: row.rank })}
              </text>
              <view className="minigame-lb-row-avatar">
                <text className="minigame-lb-row-initials">
                  {getLeaderboardInitials(row.displayName, initialsFallback)}
                </text>
              </view>
              <view className="minigame-lb-row-main">
                <view className="lb-row-name-line">
                  <text className="minigame-lb-row-name" text-maxline="1">
                    {row.displayName}
                  </text>
                  {row.isMe && (
                    <view className="lb-me-pill">
                      <text className="lb-me-pill-text">{t('minigame.lb.youBadge')}</text>
                    </view>
                  )}
                </view>
                <view className="lb-row-badges-line">
                  <RankTierBadge tier={row.tier} size="sm" />
                  <view
                    className={
                      row.playerType === 'guest'
                        ? 'minigame-role-pill minigame-role-pill--guest'
                        : 'minigame-role-pill minigame-role-pill--member'
                    }
                  >
                    <text
                      className={
                        row.playerType === 'guest'
                          ? 'minigame-role-pill-text minigame-role-pill-text--guest'
                          : 'minigame-role-pill-text minigame-role-pill-text--member'
                      }
                    >
                      {row.playerType === 'guest'
                        ? t('minigame.guestBadge')
                        : t('minigame.memberBadge')}
                    </text>
                  </view>
                </view>
                <text className="minigame-lb-row-sub" text-maxline="1">
                  {row.subLine}
                </text>
              </view>
              <view className="lb-row-right-col">
                <text className="minigame-lb-row-metric" text-maxline="1">
                  {row.primaryMetric}
                </text>
                {!!row.secondaryMetric && (
                  <text className="lb-row-sub-metric" text-maxline="1">
                    {row.secondaryMetric}
                  </text>
                )}
              </view>
            </view>
          ))}
        </view>
      )}

      {hasMore && (
        <view
          className="lb-load-more-btn"
          accessibility-element={true}
          accessibility-label={t('minigame.lb.loadMore', { shown: rows.length, total })}
          accessibility-traits="button"
          bindtap={() => {
            if (!loadingMore) onLoadMore?.();
          }}
        >
          <text className="lb-load-more-text">
            {loadingMore
              ? t('common.loading')
              : t('minigame.lb.loadMore', { shown: rows.length, total })}
          </text>
        </view>
      )}
    </view>
  );
});

export const LeaderboardHistoryPanel = memo(function LeaderboardHistoryPanel({
  title,
  items,
  loading,
  emptyText,
  t,
}: {
  title: string;
  items: LeaderboardHistoryDisplayItem[];
  loading: boolean;
  emptyText: string;
  t: TranslateFn;
}) {
  return (
    <view className="lb-history-section">
      <text className="lb-history-heading">{title}</text>
      {loading && items.length === 0 ? (
        <text className="muted-text">{t('common.loading')}</text>
      ) : items.length === 0 ? (
        <text className="muted-text">{emptyText}</text>
      ) : (
        <view className="lb-history-list">
          {items.slice(0, 6).map((item) => {
            const deltaPrefix = item.eloDelta > 0 ? '+' : '';
            return (
              <view key={item.id} className="lb-history-row">
                <view className="lb-history-main">
                  <view className="lb-history-top">
                    <text
                      className={
                        item.won
                          ? 'lb-history-result lb-history-result--won'
                          : 'lb-history-result lb-history-result--lost'
                      }
                    >
                      {item.resultLabel}
                    </text>
                    {item.badges.map((badge, idx) => (
                      <view key={`${item.id}-b-${idx}`} className="lb-history-pill">
                        <text className="lb-history-pill-text">{badge}</text>
                      </view>
                    ))}
                  </view>
                  <text className="lb-history-sub" text-maxline="1">
                    {item.subLine}
                  </text>
                </view>

                <view className="lb-history-right">
                  <text
                    className={
                      item.eloDelta > 0
                        ? 'lb-history-elo lb-history-elo--pos'
                        : item.eloDelta < 0
                          ? 'lb-history-elo lb-history-elo--neg'
                          : 'lb-history-elo'
                    }
                  >
                    {`${deltaPrefix}${item.eloDelta} ELO`}
                  </text>
                  {!!item.rightSub && (
                    <text className="lb-history-stats" text-maxline="1">
                      {item.rightSub}
                    </text>
                  )}
                </view>
              </view>
            );
          })}
        </view>
      )}
    </view>
  );
});
