import { memo, useState } from '@lynx-js/react';

import {
  BAUCUA_MODE_OPTIONS,
  type BauCuaAiDifficulty,
  type BauCuaGameMode,
  type BauCuaPlayerCount,
} from '../../api/baucuaMinigame';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';

export interface BaucuaHubCardProps {
  t: TranslateFn;
  locale: LanguageCode;
  mode: BauCuaGameMode;
  onSelectMode: (mode: BauCuaGameMode) => void;
  maxPlayers: BauCuaPlayerCount;
  onSelectMaxPlayers: (count: BauCuaPlayerCount) => void;
  aiDifficulty: BauCuaAiDifficulty;
  onSelectDifficulty: (diff: BauCuaAiDifficulty) => void;
  launching: boolean;
  onPlaySoloAi: () => void;
  onOpenCreateRoom: () => void;
  onOpenJoinRoom: () => void;
}

const PLAYER_COUNTS: ReadonlyArray<BauCuaPlayerCount> = [2, 3, 4, 5, 6, 7, 8];
const DIFFICULTIES: ReadonlyArray<{ id: BauCuaAiDifficulty; labelKey: string }> = [
  { id: 'easy', labelKey: 'minigame.diffEasy' },
  { id: 'medium', labelKey: 'minigame.diffMedium' },
  { id: 'hard', labelKey: 'minigame.diffHard' },
];

export const BaucuaHubCard = memo(function BaucuaHubCard({
  t,
  mode,
  onSelectMode,
  maxPlayers,
  onSelectMaxPlayers,
  aiDifficulty,
  onSelectDifficulty,
  launching,
  onPlaySoloAi,
  onOpenCreateRoom,
  onOpenJoinRoom,
}: BaucuaHubCardProps) {
  if (__MAIN_THREAD__) return null;

  const [bannerError, setBannerError] = useState(false);

  return (
    <view className="card-surface minigame-hub-card baucua-hub-card">
      <view className="minigame-hero-banner baucua-hero-banner">
        {!bannerError ? (
          <image
            className="minigame-hero-image"
            src="./minigames/baucua/poster.webp"
            mode="aspectFill"
            binderror={() => setBannerError(true)}
          />
        ) : (
          <view className="baucua-hero-fallback">
            <NavIcon name="gourd" size={40} color="#fef08a" filled={true} />
          </view>
        )}
        <view className="baucua-hero-scrim" />
        <view className="minigame-hero-overlay">
          <view className="baucua-featured-pill">
            <NavIcon name="gourd" size={13} color="#ffffff" filled={true} />
            <text className="baucua-featured-text">{t('minigame.baucua.badge')}</text>
          </view>
          <text className="minigame-hero-title">{t('minigame.baucua.title')}</text>
          <text className="minigame-hero-tagline">{t('minigame.baucua.tagline')}</text>
        </view>
      </view>

      <view className="minigame-hub-body">
        {/* 3 Tet Modes */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.baucua.modeLabel')}</text>
          <view className="baucua-mode-list">
            {BAUCUA_MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              return (
                <view
                  key={`bc-mode-${opt.id}`}
                  className={active ? 'baucua-mode-card baucua-mode-card--active' : 'baucua-mode-card'}
                  accessibility-element={true}
                  accessibility-label={opt.nameVi}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMode(opt.id)}
                >
                  <view className="baucua-mode-head">
                    <text
                      className={active ? 'baucua-mode-name baucua-mode-name--active' : 'baucua-mode-name'}
                      text-maxline="1"
                    >
                      {opt.nameVi}
                    </text>
                    <view className="baucua-mode-tag" style={{ backgroundColor: opt.accent }}>
                      <text className="baucua-mode-tag-text">{opt.tagVi}</text>
                    </view>
                  </view>
                  <text className="baucua-mode-desc">{opt.descVi}</text>
                </view>
              );
            })}
          </view>
        </view>

        {/* 2-8 Players Horizontal Scroll Strip */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.baucua.playersLabel')}</text>
          <scroll-view className="baucua-players-scroll" scroll-orientation="horizontal">
            <view className="baucua-players-row">
              {PLAYER_COUNTS.map((cnt) => {
                const active = maxPlayers === cnt;
                const label = t('minigame.baucua.playersValue', { count: cnt });
                return (
                  <view
                    key={`bc-p-${cnt}`}
                    className={
                      active ? 'baucua-player-pill baucua-player-pill--active' : 'baucua-player-pill'
                    }
                    accessibility-element={true}
                    accessibility-label={label}
                    accessibility-traits={active ? 'selected' : 'button'}
                    bindtap={() => onSelectMaxPlayers(cnt)}
                  >
                    <text
                      className={
                        active
                          ? 'baucua-player-pill-text baucua-player-pill-text--active'
                          : 'baucua-player-pill-text'
                      }
                      text-maxline="1"
                    >
                      {label}
                    </text>
                  </view>
                );
              })}
            </view>
          </scroll-view>
        </view>

        {/* AI Difficulty */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.baucua.difficultyLabel')}</text>
          <view className="minigame-seg-row">
            {DIFFICULTIES.map((diff) => {
              const active = aiDifficulty === diff.id;
              const label = t(diff.labelKey);
              return (
                <view
                  key={`bc-diff-${diff.id}`}
                  className={active ? 'minigame-seg-btn baucua-seg-btn--active' : 'minigame-seg-btn'}
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectDifficulty(diff.id)}
                >
                  <text
                    className={
                      active ? 'minigame-seg-text baucua-seg-text--active' : 'minigame-seg-text'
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

        {/* Primary Solo CTA + Create/Join Online Row */}
        <view className="minigame-cta-stack">
          <view
            className="btn-primary baucua-primary-cta"
            accessibility-element={true}
            accessibility-label={t('minigame.baucua.playSoloBtn')}
            accessibility-traits="button"
            bindtap={onPlaySoloAi}
          >
            <NavIcon name="play" size={16} color="#ffffff" />
            <text className="btn-primary-text">
              {launching ? t('minigame.baucua.launching') : t('minigame.baucua.playSoloBtn')}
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
