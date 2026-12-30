import { memo, useState } from '@lynx-js/react';

import type { ArcadeLobbySummary } from '../../api/minigameLobbyShared';
import { NavIcon, type NavIconName } from '../../components/NavIcons';
import type { TranslateFn } from '../../utils/time';

export type ActiveHubGame =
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
export type ArcadeCatalogCategory = 'all' | 'board' | 'card' | 'action';

export interface ArcadeCatalogGameMeta {
  id: ActiveHubGame;
  labelKey: string;
  descKey: string;
  category: Exclude<ArcadeCatalogCategory, 'all'>;
  categoryLabelKey: string;
  playersTag: string;
  modeTagKey: string;
  bannerSrc: string;
  icon: NavIconName;
  iconFilled: boolean;
  accentHex: string;
  fallbackGradient: string;
}

export const ARCADE_CATALOG_GAMES: readonly ArcadeCatalogGameMeta[] = [
  {
    id: 'monopoly',
    labelKey: 'minigame.switchMonopoly',
    descKey: 'minigame.catalog.descMonopoly',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2-4P',
    modeTagKey: 'minigame.catalog.tagMonopoly',
    bannerSrc: './minigames/monopoly/hero-banner.webp',
    icon: 'dice',
    iconFilled: false,
    accentHex: '#2563eb',
    fallbackGradient: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 55%, #0ea5e9 100%)',
  },
  {
    id: 'gunny',
    labelKey: 'minigame.switchGunny',
    descKey: 'minigame.catalog.descGunny',
    category: 'action',
    categoryLabelKey: 'minigame.catalog.catAction',
    playersTag: '1-4P',
    modeTagKey: 'minigame.catalog.tagGunny',
    bannerSrc: './minigames/gunny/hero-banner.webp',
    icon: 'star',
    iconFilled: true,
    accentHex: '#ea580c',
    fallbackGradient: 'linear-gradient(135deg, #c2410c 0%, #ea580c 55%, #eab308 100%)',
  },
  {
    id: 'uno',
    labelKey: 'minigame.switchUno',
    descKey: 'minigame.catalog.descUno',
    category: 'card',
    categoryLabelKey: 'minigame.catalog.catCard',
    playersTag: '2-6P',
    modeTagKey: 'minigame.catalog.tagUno',
    bannerSrc: './minigames/uno/poster_uno_studio_hd.webp',
    icon: 'crown',
    iconFilled: true,
    accentHex: '#dc2626',
    fallbackGradient: 'linear-gradient(135deg, #b91c1c 0%, #e11d48 55%, #f97316 100%)',
  },
  {
    id: 'kittens',
    labelKey: 'minigame.switchKittens',
    descKey: 'minigame.catalog.descKittens',
    category: 'card',
    categoryLabelKey: 'minigame.catalog.catCard',
    playersTag: '2-10P',
    modeTagKey: 'minigame.catalog.tagKittens',
    bannerSrc: './minigames/kittens/poster_kittens_studio_hd.webp',
    icon: 'alert-circle',
    iconFilled: false,
    accentHex: '#e11d48',
    fallbackGradient: 'linear-gradient(135deg, #9f1239 0%, #e11d48 52%, #7c3aed 100%)',
  },
  {
    id: 'bomber',
    labelKey: 'minigame.switchBomber',
    descKey: 'minigame.catalog.descBomber',
    category: 'action',
    categoryLabelKey: 'minigame.catalog.catAction',
    playersTag: '1-4P',
    modeTagKey: 'minigame.catalog.tagBomber',
    bannerSrc: './minigames/bomber/hero-banner.webp',
    icon: 'bomb',
    iconFilled: true,
    accentHex: '#d97706',
    fallbackGradient: 'linear-gradient(135deg, #991b1b 0%, #ea580c 55%, #d97706 100%)',
  },
  {
    id: 'ludo',
    labelKey: 'minigame.switchLudo',
    descKey: 'minigame.catalog.descLudo',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2-4P',
    modeTagKey: 'minigame.catalog.tagLudo',
    bannerSrc: './minigames/ludo/hero-banner.webp',
    icon: 'knight',
    iconFilled: true,
    accentHex: '#059669',
    fallbackGradient: 'linear-gradient(135deg, #047857 0%, #059669 55%, #7c3aed 100%)',
  },
  {
    id: 'baucua',
    labelKey: 'minigame.switchBaucua',
    descKey: 'minigame.catalog.descBaucua',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2-8P',
    modeTagKey: 'minigame.catalog.tagBaucua',
    bannerSrc: './minigames/baucua/poster.webp',
    icon: 'gourd',
    iconFilled: true,
    accentHex: '#dc2626',
    fallbackGradient: 'linear-gradient(135deg, #991b1b 0%, #dc2626 52%, #ca8a04 100%)',
  },
  {
    id: 'skygarden',
    labelKey: 'minigame.switchSkygarden',
    descKey: 'minigame.catalog.descSkygarden',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '1-4P',
    modeTagKey: 'minigame.catalog.tagSkygarden',
    bannerSrc: './minigames/skygarden/poster.webp',
    icon: 'sprout',
    iconFilled: true,
    accentHex: '#0284c7',
    fallbackGradient: 'linear-gradient(135deg, #0369a1 0%, #0284c7 52%, #059669 100%)',
  },
  {
    id: 'chess',
    labelKey: 'minigame.switchChess',
    descKey: 'minigame.catalog.descChess',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2P',
    modeTagKey: 'minigame.catalog.tagChess',
    bannerSrc: './minigames/chess/hero-banner.webp',
    icon: 'chess',
    iconFilled: true,
    accentHex: '#8c6a32',
    fallbackGradient: 'linear-gradient(135deg, #2b2418 0%, #6b4e22 54%, #9a7437 100%)',
  },
  {
    id: 'xiangqi',
    labelKey: 'minigame.switchXiangqi',
    descKey: 'minigame.catalog.descXiangqi',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2P',
    modeTagKey: 'minigame.catalog.tagXiangqi',
    bannerSrc: './minigames/xiangqi/hero-banner.webp',
    icon: 'xiangqi',
    iconFilled: true,
    accentHex: '#9f2a2b',
    fallbackGradient: 'linear-gradient(135deg, #5c1619 0%, #9f2a2b 55%, #b88442 100%)',
  },
  {
    id: 'domino',
    labelKey: 'minigame.switchDomino',
    descKey: 'minigame.catalog.descDomino',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2-4P',
    modeTagKey: 'minigame.catalog.tagDomino',
    bannerSrc: './minigames/domino/hero-banner.webp',
    icon: 'domino',
    iconFilled: true,
    accentHex: '#0f766e',
    fallbackGradient: 'linear-gradient(135deg, #0b3b32 0%, #0f766e 55%, #1d8a74 100%)',
  },
  {
    id: 'go',
    labelKey: 'minigame.switchGo',
    descKey: 'minigame.catalog.descGo',
    category: 'board',
    categoryLabelKey: 'minigame.catalog.catBoard',
    playersTag: '2P',
    modeTagKey: 'minigame.catalog.tagGo',
    bannerSrc: './minigames/go/hero-banner.webp',
    icon: 'weiqi',
    iconFilled: true,
    accentHex: '#4338ca',
    fallbackGradient: 'linear-gradient(135deg, #242159 0%, #4338ca 55%, #6366f1 100%)',
  },
];

const CATEGORY_FILTERS: ReadonlyArray<{ id: ArcadeCatalogCategory; labelKey: string }> = [
  { id: 'all', labelKey: 'minigame.catalog.catAll' },
  { id: 'board', labelKey: 'minigame.catalog.catBoard' },
  { id: 'card', labelKey: 'minigame.catalog.catCard' },
  { id: 'action', labelKey: 'minigame.catalog.catAction' },
];

export function getCatalogGameMeta(id: ActiveHubGame): ArcadeCatalogGameMeta {
  return ARCADE_CATALOG_GAMES.find((g) => g.id === id) ?? ARCADE_CATALOG_GAMES[0];
}

export interface ArcadeGameCatalogProps {
  t: TranslateFn;
  lobbySummary?: ArcadeLobbySummary | null;
  onSelectGame: (game: ActiveHubGame) => void;
}

export const ArcadeGameCatalog = memo(function ArcadeGameCatalog({
  t,
  lobbySummary,
  onSelectGame,
}: ArcadeGameCatalogProps) {
  if (__MAIN_THREAD__) return null;

  const [category, setCategory] = useState<ArcadeCatalogCategory>('all');
  const [failedBanners, setFailedBanners] = useState<Record<string, boolean>>({});

  const visibleGames =
    category === 'all'
      ? ARCADE_CATALOG_GAMES
      : ARCADE_CATALOG_GAMES.filter((g) => g.category === category);

  return (
    <view className="arcade-catalog-root">
      <view className="card-surface arcade-catalog-header">
        <view className="arcade-catalog-header-top">
          <view className="arcade-catalog-badge">
            <NavIcon name="minigame" size={13} color="#ffffff" filled={true} />
            <text className="arcade-catalog-badge-text">
              {t('minigame.catalog.countBadge', { count: ARCADE_CATALOG_GAMES.length })}
            </text>
          </view>
          {(lobbySummary?.totalOpenRooms ?? 0) > 0 && (
            <view className="arcade-catalog-live-total">
              <view className="quick-rejoin-dot" />
              <text className="arcade-catalog-live-total-text">
                {t('minigame.lobby.totalOpenRooms', {
                  count: lobbySummary?.totalOpenRooms ?? 0,
                })}
              </text>
            </view>
          )}
        </view>
        <text className="arcade-catalog-title">{t('minigame.catalog.title')}</text>
        <text className="arcade-catalog-subtitle">{t('minigame.catalog.subtitle')}</text>

        <scroll-view className="arcade-cat-scroll" scroll-orientation="horizontal">
          <view className="arcade-cat-row">
            {CATEGORY_FILTERS.map((cat) => {
              const active = category === cat.id;
              const label = t(cat.labelKey);
              return (
                <view
                  key={`cat-${cat.id}`}
                  className={active ? 'arcade-cat-pill arcade-cat-pill--active' : 'arcade-cat-pill'}
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => setCategory(cat.id)}
                >
                  <text
                    className={
                      active
                        ? 'arcade-cat-pill-text arcade-cat-pill-text--active'
                        : 'arcade-cat-pill-text'
                    }
                  >
                    {label}
                  </text>
                </view>
              );
            })}
          </view>
        </scroll-view>
      </view>

      <view className="arcade-catalog-list">
        {visibleGames.map((game) => {
          const title = t(game.labelKey);
          const desc = t(game.descKey);
          const catLabel = t(game.categoryLabelKey);
          const modeTag = t(game.modeTagKey);
          const showFallback = Boolean(failedBanners[game.id]);
          const openRoomsCount = lobbySummary?.games?.[game.id]?.openRooms ?? 0;

          return (
            <view
              key={`catalog-game-${game.id}`}
              className="card-surface minigame-catalog-card"
              accessibility-element={true}
              accessibility-label={title}
              accessibility-traits="button"
              bindtap={() => onSelectGame(game.id)}
            >
              <view className="arcade-game-cover">
                {!showFallback ? (
                  <image
                    className="arcade-game-cover-img"
                    src={game.bannerSrc}
                    mode="aspectFill"
                    binderror={() =>
                      setFailedBanners((prev) => (prev[game.id] ? prev : { ...prev, [game.id]: true }))
                    }
                  />
                ) : (
                  <view
                    className="arcade-game-cover-fallback"
                    style={{ backgroundImage: game.fallbackGradient }}
                  >
                    <NavIcon name={game.icon} size={34} color="#ffffff" filled={game.iconFilled} />
                  </view>
                )}
                <view className="arcade-game-cover-scrim" />
                {openRoomsCount > 0 && (
                  <view className="arcade-live-rooms-pill">
                    <view className="arcade-live-rooms-dot" />
                    <text className="arcade-live-rooms-text">
                      {t('minigame.lobby.openRoomsBadge', { count: openRoomsCount })}
                    </text>
                  </view>
                )}
                <view className="arcade-game-cover-pills">
                  <view className="arcade-game-genre-pill" style={{ backgroundColor: game.accentHex }}>
                    <text className="arcade-game-genre-text">{catLabel}</text>
                  </view>
                  <view className="arcade-game-meta-pill">
                    <text className="arcade-game-meta-text">
                      {`${game.playersTag} | ${modeTag}`}
                    </text>
                  </view>
                </view>
              </view>

              <view className="arcade-game-body">
                <view className="arcade-game-info">
                  <view className="arcade-game-title-row">
                    <view className="arcade-game-icon-chip" style={{ backgroundColor: game.accentHex }}>
                      <NavIcon name={game.icon} size={15} color="#ffffff" filled={game.iconFilled} />
                    </view>
                    <text className="arcade-game-title" text-maxline="1">
                      {title}
                    </text>
                  </view>
                  <text className="arcade-game-desc" text-maxline="2">
                    {desc}
                  </text>
                </view>

                <view className="arcade-game-play-cta" style={{ backgroundColor: game.accentHex }}>
                  <NavIcon name="play" size={14} color="#ffffff" />
                  <text className="arcade-game-play-text">{t('minigame.catalog.playNow')}</text>
                </view>
              </view>
            </view>
          );
        })}
      </view>
    </view>
  );
});

export interface ArcadeGameDetailBarProps {
  t: TranslateFn;
  selectedGame: ActiveHubGame;
  onBack: () => void;
  onSelectGame: (game: ActiveHubGame) => void;
}

export const ArcadeGameDetailBar = memo(function ArcadeGameDetailBar({
  t,
  selectedGame,
  onBack,
  onSelectGame,
}: ArcadeGameDetailBarProps) {
  if (__MAIN_THREAD__) return null;

  const [switchOpen, setSwitchOpen] = useState(false);
  const current = getCatalogGameMeta(selectedGame);
  const backLabel = t('minigame.catalog.backToList');
  const switchLabel = t('minigame.catalog.quickSwitch');

  return (
    <view className="card-surface arcade-detail-bar-wrap">
      <view className="arcade-detail-bar">
        <view
          className="arcade-detail-back-btn"
          accessibility-element={true}
          accessibility-label={backLabel}
          accessibility-traits="button"
          bindtap={() => {
            setSwitchOpen(false);
            onBack();
          }}
        >
          <NavIcon name="back" size={16} color="var(--color-01)" />
          <text className="arcade-detail-back-text" text-maxline="1">
            {backLabel}
          </text>
        </view>

        <view className="arcade-detail-current">
          <view className="arcade-detail-dot" style={{ backgroundColor: current.accentHex }}>
            <NavIcon name={current.icon} size={13} color="#ffffff" filled={current.iconFilled} />
          </view>
          <text className="arcade-detail-title" text-maxline="1">
            {t(current.labelKey)}
          </text>
        </view>

        <view
          className={
            switchOpen
              ? 'arcade-detail-switch-btn arcade-detail-switch-btn--open'
              : 'arcade-detail-switch-btn'
          }
          accessibility-element={true}
          accessibility-label={switchLabel}
          accessibility-traits="button"
          bindtap={() => setSwitchOpen((prev) => !prev)}
        >
          <text className="arcade-detail-switch-text" text-maxline="1">
            {switchLabel}
          </text>
          <NavIcon
            name={switchOpen ? 'chevron-up' : 'chevron-down'}
            size={14}
            color="var(--color-01)"
          />
        </view>
      </view>

      {switchOpen && (
        <view className="arcade-quick-switch-tray">
          <view className="arcade-quick-switch-grid">
            {ARCADE_CATALOG_GAMES.map((game) => {
              const active = game.id === selectedGame;
              const label = t(game.labelKey);
              return (
                <view
                  key={`qs-${game.id}`}
                  className={
                    active
                      ? 'arcade-quick-chip arcade-quick-chip--active'
                      : 'arcade-quick-chip'
                  }
                  style={active ? { borderColor: game.accentHex } : undefined}
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => {
                    setSwitchOpen(false);
                    onSelectGame(game.id);
                  }}
                >
                  <NavIcon
                    name={game.icon}
                    size={14}
                    color={active ? 'var(--pill-selected-fg)' : 'var(--color-05)'}
                    filled={active && game.iconFilled}
                  />
                  <text
                    className={
                      active
                        ? 'arcade-quick-chip-text arcade-quick-chip-text--active'
                        : 'arcade-quick-chip-text'
                    }
                    text-maxline="1"
                  >
                    {label}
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
