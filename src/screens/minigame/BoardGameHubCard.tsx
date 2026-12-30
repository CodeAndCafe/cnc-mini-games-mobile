import { memo, useState } from '@lynx-js/react';

import {
  BOARD_GAME_META,
  DOMINO_PLAYER_COUNTS,
  DOMINO_TARGET_SCORES,
  type BoardAiDifficulty,
  type BoardGameSlug,
} from '../../api/boardMinigame';
import { NavIcon, type NavIconName } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';

export interface BoardGameHubCardProps {
  game: BoardGameSlug;
  t: TranslateFn;
  locale: LanguageCode;
  mode: string;
  onSelectMode: (mode: string) => void;
  boardTheme: string;
  onSelectTheme: (theme: string) => void;
  aiDifficulty: BoardAiDifficulty;
  onSelectDifficulty: (diff: BoardAiDifficulty) => void;
  maxPlayers: number;
  onSelectMaxPlayers: (count: number) => void;
  targetScore: number;
  onSelectTargetScore: (pts: number) => void;
  launching: boolean;
  onPlaySoloAi: () => void;
  onOpenCreateRoom: () => void;
  onOpenJoinRoom: () => void;
}

const GAME_ICON: Record<BoardGameSlug, NavIconName> = {
  chess: 'chess',
  xiangqi: 'xiangqi',
  domino: 'domino',
  go: 'weiqi',
};

const DIFFICULTIES: ReadonlyArray<{ id: BoardAiDifficulty; labelKey: string }> = [
  { id: 'easy', labelKey: 'minigame.diffEasy' },
  { id: 'medium', labelKey: 'minigame.diffMedium' },
  { id: 'hard', labelKey: 'minigame.diffHard' },
];

export const BoardGameHubCard = memo(function BoardGameHubCard({
  game,
  t,
  mode,
  onSelectMode,
  boardTheme,
  onSelectTheme,
  aiDifficulty,
  onSelectDifficulty,
  maxPlayers,
  onSelectMaxPlayers,
  targetScore,
  onSelectTargetScore,
  launching,
  onPlaySoloAi,
  onOpenCreateRoom,
  onOpenJoinRoom,
}: BoardGameHubCardProps) {
  if (__MAIN_THREAD__) return null;

  const meta = BOARD_GAME_META[game];
  const iconName = GAME_ICON[game];
  const [bannerError, setBannerError] = useState(false);

  return (
    <view className={`card-surface minigame-hub-card board-hub-card board-hub-card--${game}`}>
      <view className="minigame-hero-banner board-hero-banner">
        {!bannerError ? (
          <image
            className="minigame-hero-image"
            src={meta.bannerSrc}
            mode="aspectFill"
            binderror={() => setBannerError(true)}
          />
        ) : (
          <view className={`board-hero-fallback board-hero-fallback--${game}`}>
            <NavIcon name={iconName} size={42} color="#f5e6c8" filled={true} />
          </view>
        )}
        <view className="board-hero-scrim" />
        <view className="minigame-hero-overlay">
          <view className="board-featured-pill" style={{ backgroundColor: meta.accentHex }}>
            <NavIcon name={iconName} size={13} color="#ffffff" filled={true} />
            <text className="board-featured-text">{meta.badgeVi}</text>
          </view>
          <text className="minigame-hero-title">{meta.titleVi}</text>
          <text className="minigame-hero-tagline">{meta.taglineVi}</text>
        </view>
      </view>

      <view className="minigame-hub-body">
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.board.modeLabel')}</text>
          <view className="board-mode-list">
            {meta.modes.map((opt) => {
              const active = mode === opt.id;
              return (
                <view
                  key={`bd-m-${opt.id}`}
                  className={
                    active ? 'board-mode-card board-mode-card--active' : 'board-mode-card'
                  }
                  accessibility-element={true}
                  accessibility-label={opt.nameVi}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMode(opt.id)}
                >
                  <view className="board-mode-head">
                    <text
                      className={
                        active ? 'board-mode-name board-mode-name--active' : 'board-mode-name'
                      }
                      text-maxline="1"
                    >
                      {opt.nameVi}
                    </text>
                    <view className="board-mode-tag" style={{ backgroundColor: meta.accentHex }}>
                      <text className="board-mode-tag-text">{opt.tagVi}</text>
                    </view>
                  </view>
                  <text className="board-mode-desc">{opt.descVi}</text>
                </view>
              );
            })}
          </view>
        </view>

        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.board.skinLabel')}</text>
          <view className="board-skin-row">
            {meta.themes.map((th) => {
              const active = boardTheme === th.id;
              return (
                <view
                  key={`bd-th-${th.id}`}
                  className={
                    active ? 'board-skin-card board-skin-card--active' : 'board-skin-card'
                  }
                  accessibility-element={true}
                  accessibility-label={th.nameVi}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectTheme(th.id)}
                >
                  <view className="board-skin-swatches">
                    <view className="board-swatch-dot" style={{ backgroundColor: th.swatchA }} />
                    <view className="board-swatch-dot" style={{ backgroundColor: th.swatchB }} />
                    <view className="board-swatch-dot" style={{ backgroundColor: th.accent }} />
                  </view>
                  <text
                    className={
                      active ? 'board-skin-name board-skin-name--active' : 'board-skin-name'
                    }
                    text-maxline="1"
                  >
                    {th.nameVi}
                  </text>
                </view>
              );
            })}
          </view>
        </view>

        {game === 'domino' && (
          <>
            <view className="minigame-config-block">
              <text className="minigame-config-label">{t('minigame.playersCountLabel')}</text>
              <view className="minigame-seg-row">
                {DOMINO_PLAYER_COUNTS.map((cnt) => {
                  const active = maxPlayers === cnt;
                  const label = t('minigame.playersCountValue', { count: cnt });
                  return (
                    <view
                      key={`dom-p-${cnt}`}
                      className={
                        active ? 'minigame-seg-btn board-seg-btn--active' : 'minigame-seg-btn'
                      }
                      accessibility-element={true}
                      accessibility-label={label}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onSelectMaxPlayers(cnt)}
                    >
                      <text
                        className={
                          active ? 'minigame-seg-text board-seg-text--active' : 'minigame-seg-text'
                        }
                      >
                        {label}
                      </text>
                    </view>
                  );
                })}
              </view>
            </view>

            <view className="minigame-config-block">
              <text className="minigame-config-label">{t('minigame.board.targetScoreLabel')}</text>
              <view className="minigame-seg-row">
                {DOMINO_TARGET_SCORES.map((pts) => {
                  const active = targetScore === pts;
                  const label =
                    pts === 1
                      ? t('minigame.board.targetSingleRound')
                      : t('minigame.board.targetScorePts', { pts });
                  return (
                    <view
                      key={`dom-t-${pts}`}
                      className={
                        active ? 'minigame-seg-btn board-seg-btn--active' : 'minigame-seg-btn'
                      }
                      accessibility-element={true}
                      accessibility-label={label}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onSelectTargetScore(pts)}
                    >
                      <text
                        className={
                          active ? 'minigame-seg-text board-seg-text--active' : 'minigame-seg-text'
                        }
                      >
                        {label}
                      </text>
                    </view>
                  );
                })}
              </view>
            </view>
          </>
        )}

        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.difficultyLabel')}</text>
          <view className="minigame-seg-row">
            {DIFFICULTIES.map((diff) => {
              const active = aiDifficulty === diff.id;
              const label = t(diff.labelKey);
              return (
                <view
                  key={`bd-d-${diff.id}`}
                  className={
                    active ? 'minigame-seg-btn board-seg-btn--active' : 'minigame-seg-btn'
                  }
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectDifficulty(diff.id)}
                >
                  <text
                    className={
                      active ? 'minigame-seg-text board-seg-text--active' : 'minigame-seg-text'
                    }
                  >
                    {label}
                  </text>
                </view>
              );
            })}
          </view>
        </view>

        <view className="minigame-cta-stack">
          <view
            className={`btn-primary board-primary-cta board-primary-cta--${game}`}
            accessibility-element={true}
            accessibility-label={t('minigame.board.playSoloBtn')}
            accessibility-traits="button"
            bindtap={onPlaySoloAi}
          >
            <NavIcon name="play" size={16} color="#ffffff" />
            <text className="btn-primary-text">
              {launching ? t('minigame.launchingGame') : t('minigame.board.playSoloBtn')}
            </text>
          </view>

          <view className="minigame-cta-row">
            <view
              className="btn-outline minigame-cta-half"
              accessibility-element={true}
              accessibility-label={t('minigame.createRoomBtn')}
              accessibility-traits="button"
              bindtap={onOpenCreateRoom}
            >
              <NavIcon name="plus" size={15} color="var(--color-01)" />
              <text className="btn-outline-text">{t('minigame.createRoomBtn')}</text>
            </view>

            <view
              className="btn-outline minigame-cta-half"
              accessibility-element={true}
              accessibility-label={t('minigame.joinRoomBtn')}
              accessibility-traits="button"
              bindtap={onOpenJoinRoom}
            >
              <NavIcon name="users" size={15} color="var(--color-01)" />
              <text className="btn-outline-text">{t('minigame.joinRoomBtn')}</text>
            </view>
          </view>
        </view>
      </view>
    </view>
  );
});
