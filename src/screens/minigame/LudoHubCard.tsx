import { memo, useState } from '@lynx-js/react';

import {
  LUDO_MODE_OPTIONS,
  LUDO_THEME_OPTIONS,
  type LudoAiDifficulty,
  type LudoBoardTheme,
  type LudoCameraMode,
  type LudoGameMode,
  type LudoPlayerCount,
} from '../../api/ludoMinigame';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';

export interface LudoHubCardProps {
  t: TranslateFn;
  locale: LanguageCode;
  mode: LudoGameMode;
  onSelectMode: (mode: LudoGameMode) => void;
  boardTheme: LudoBoardTheme;
  onSelectBoardTheme: (theme: LudoBoardTheme) => void;
  cameraMode?: LudoCameraMode;
  onSelectCameraMode?: (cam: LudoCameraMode) => void;
  maxPlayers: LudoPlayerCount;
  onSelectMaxPlayers: (count: LudoPlayerCount) => void;
  aiDifficulty: LudoAiDifficulty;
  onSelectDifficulty: (diff: LudoAiDifficulty) => void;
  launching: boolean;
  onPlaySoloAi: () => void;
  onOpenCreateRoom: () => void;
  onOpenJoinRoom: () => void;
}

const CAMERA_OPTIONS: ReadonlyArray<{ id: LudoCameraMode; labelKey: string }> = [
  { id: '3d', labelKey: 'minigame.ludo.cam3d' },
  { id: '2.5d', labelKey: 'minigame.ludo.cam25d' },
  { id: '2d', labelKey: 'minigame.ludo.cam2d' },
];
const PLAYER_COUNTS: ReadonlyArray<LudoPlayerCount> = [2, 3, 4];
const DIFFICULTIES: ReadonlyArray<{ id: LudoAiDifficulty; labelKey: string }> = [
  { id: 'easy', labelKey: 'minigame.diffEasy' },
  { id: 'medium', labelKey: 'minigame.diffMedium' },
  { id: 'hard', labelKey: 'minigame.diffHard' },
];

export const LudoHubCard = memo(function LudoHubCard({
  t,
  mode,
  onSelectMode,
  boardTheme,
  onSelectBoardTheme,
  cameraMode = '3d',
  onSelectCameraMode,
  maxPlayers,
  onSelectMaxPlayers,
  aiDifficulty,
  onSelectDifficulty,
  launching,
  onPlaySoloAi,
  onOpenCreateRoom,
  onOpenJoinRoom,
}: LudoHubCardProps) {
  if (__MAIN_THREAD__) return null;

  const [bannerError, setBannerError] = useState(false);

  const selectedModeMeta =
    LUDO_MODE_OPTIONS.find((m) => m.id === mode) ?? LUDO_MODE_OPTIONS[0];

  return (
    <view className="card-surface minigame-hub-card ludo-hub-card">
      <view className="minigame-hero-banner ludo-hero-banner">
        {!bannerError ? (
          <image
            className="minigame-hero-image"
            src="./minigames/ludo/hero-banner.webp"
            mode="aspectFill"
            binderror={() => setBannerError(true)}
          />
        ) : (
          <view className="ludo-hero-fallback">
            <NavIcon name="knight" size={38} color="#fef08a" filled={true} />
          </view>
        )}
        <view className="ludo-hero-scrim" />
        <view className="minigame-hero-overlay">
          <view className="ludo-featured-pill">
            <NavIcon name="knight" size={13} color="#fef08a" filled={true} />
            <text className="ludo-featured-text">{t('minigame.ludo.badge')}</text>
          </view>
          <text className="minigame-hero-title">{t('minigame.ludo.title')}</text>
          <text className="minigame-hero-tagline">{t('minigame.ludo.tagline')}</text>
        </view>
      </view>

      <view className="minigame-hub-body">
        {/* Game Mode Picker: Classic VN (2 dice) vs Turbo Arcade (1 die + Boost/Lucky) */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.ludo.modeLabel')}</text>
          <view className="ludo-mode-grid">
            {LUDO_MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              return (
                <view
                  key={`ludo-mode-${opt.id}`}
                  className={active ? 'ludo-mode-card ludo-mode-card--active' : 'ludo-mode-card'}
                  accessibility-element={true}
                  accessibility-label={opt.nameVi}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMode(opt.id)}
                >
                  <view className="ludo-mode-head">
                    <text
                      className={
                        active ? 'ludo-mode-name ludo-mode-name--active' : 'ludo-mode-name'
                      }
                      text-maxline="1"
                    >
                      {opt.nameVi}
                    </text>
                    <view
                      className="ludo-mode-tag"
                      style={{ backgroundColor: active ? 'rgba(255,255,255,0.22)' : opt.accent }}
                    >
                      <text className="ludo-mode-tag-text">{opt.tagVi}</text>
                    </view>
                  </view>
                </view>
              );
            })}
          </view>
          <view className="ludo-mode-desc-box">
            <text className="ludo-mode-desc-text">{selectedModeMeta.descVi}</text>
          </view>
        </view>

        {/* Player Count (2 / 3 / 4) */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.ludo.playersLabel')}</text>
          <view className="minigame-seg-row">
            {PLAYER_COUNTS.map((cnt) => {
              const active = maxPlayers === cnt;
              const label = t('minigame.ludo.playersValue', { count: cnt });
              return (
                <view
                  key={`ludo-p-${cnt}`}
                  className={active ? 'minigame-seg-btn ludo-seg-btn--active' : 'minigame-seg-btn'}
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMaxPlayers(cnt)}
                >
                  <text
                    className={
                      active ? 'minigame-seg-text ludo-seg-text--active' : 'minigame-seg-text'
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

        {/* AI Difficulty */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.ludo.difficultyLabel')}</text>
          <view className="minigame-seg-row">
            {DIFFICULTIES.map((diff) => {
              const active = aiDifficulty === diff.id;
              const label = t(diff.labelKey);
              return (
                <view
                  key={`ludo-diff-${diff.id}`}
                  className={active ? 'minigame-seg-btn ludo-seg-btn--active' : 'minigame-seg-btn'}
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectDifficulty(diff.id)}
                >
                  <text
                    className={
                      active ? 'minigame-seg-text ludo-seg-text--active' : 'minigame-seg-text'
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

        {/* 4 Board Themes */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.ludo.themeLabel')}</text>
          <view className="ludo-theme-grid">
            {LUDO_THEME_OPTIONS.map((th) => {
              const active = boardTheme === th.id;
              return (
                <view
                  key={`ludo-th-${th.id}`}
                  className={
                    active ? 'ludo-theme-card ludo-theme-card--active' : 'ludo-theme-card'
                  }
                  accessibility-element={true}
                  accessibility-label={th.nameVi}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectBoardTheme(th.id)}
                >
                  <view className="ludo-theme-dot" style={{ backgroundColor: th.accent }} />
                  <view className="ludo-theme-info">
                    <text
                      className={
                        active ? 'ludo-theme-name ludo-theme-name--active' : 'ludo-theme-name'
                      }
                      text-maxline="1"
                    >
                      {th.nameVi}
                    </text>
                    <text className="ludo-theme-tag" text-maxline="1">
                      {th.tagVi}
                    </text>
                  </view>
                </view>
              );
            })}
          </view>
        </view>

        {/* 3 Graphics Modes (3D / 2.5D / 2D) */}
        {onSelectCameraMode && (
          <view className="minigame-config-block">
            <text className="minigame-config-label">{t('minigame.ludo.cameraLabel')}</text>
            <view className="minigame-seg-row">
              {CAMERA_OPTIONS.map((cam) => {
                const active = cameraMode === cam.id;
                const label = t(cam.labelKey);
                return (
                  <view
                    key={`ludo-cam-${cam.id}`}
                    className={active ? 'minigame-seg-btn ludo-seg-btn--active' : 'minigame-seg-btn'}
                    accessibility-element={true}
                    accessibility-label={label}
                    accessibility-traits={active ? 'selected' : 'button'}
                    bindtap={() => onSelectCameraMode(cam.id)}
                  >
                    <text
                      className={
                        active ? 'minigame-seg-text ludo-seg-text--active' : 'minigame-seg-text'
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

        {/* Primary Solo AI CTA + Online Create/Join Row */}
        <view className="minigame-cta-stack">
          <view
            className="btn-primary ludo-primary-cta"
            accessibility-element={true}
            accessibility-label={t('minigame.ludo.playSoloBtn')}
            accessibility-traits="button"
            bindtap={onPlaySoloAi}
          >
            <NavIcon name="play" size={16} color="#ffffff" />
            <text className="btn-primary-text">
              {launching ? t('minigame.ludo.launching') : t('minigame.ludo.playSoloBtn')}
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
