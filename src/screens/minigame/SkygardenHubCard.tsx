import { memo, useState } from '@lynx-js/react';

import {
  SKYGARDEN_MODE_OPTIONS,
  type SkygardenAiDifficulty,
  type SkygardenGameMode,
  type SkygardenPlayerCount,
} from '../../api/skygardenMinigame';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';

export interface SkygardenHubCardProps {
  t: TranslateFn;
  locale: LanguageCode;
  mode: SkygardenGameMode;
  onSelectMode: (mode: SkygardenGameMode) => void;
  maxPlayers: SkygardenPlayerCount;
  onSelectMaxPlayers: (count: SkygardenPlayerCount) => void;
  aiDifficulty: SkygardenAiDifficulty;
  onSelectDifficulty: (diff: SkygardenAiDifficulty) => void;
  launching: boolean;
  onPlaySoloAi: () => void;
  onOpenCreateRoom: () => void;
  onOpenJoinRoom: () => void;
}

const PLAYER_COUNTS: ReadonlyArray<SkygardenPlayerCount> = [2, 3, 4];
const DIFFICULTIES: ReadonlyArray<{ id: SkygardenAiDifficulty; labelKey: string }> = [
  { id: 'easy', labelKey: 'minigame.diffEasy' },
  { id: 'medium', labelKey: 'minigame.diffMedium' },
  { id: 'hard', labelKey: 'minigame.diffHard' },
];

const BIOME_PREVIEWS = [
  { id: 'meadow', labelVi: 'T1-4 Nắng & Hoàng Hôn', src: './minigames/skygarden/backdrop.webp' },
  { id: 'sakura', labelVi: 'T5-6 Anh Đào', src: './minigames/skygarden/backdrop-sakura.webp' },
  { id: 'aurora', labelVi: 'T7-10 Cực Quang', src: './minigames/skygarden/backdrop-aurora.webp' },
] as const;

const GUIDE_LOOP_STEPS = [
  { id: 'plant', labelVi: '1. Gieo Hạt', col: 0, row: 2 },
  { id: 'care', labelVi: '2. Tưới & Chăm', col: 1, row: 2 },
  { id: 'craft', labelVi: '3. Lai & Chế', col: 2, row: 2 },
  { id: 'airship', labelVi: '4. Giao Khí Cầu', col: 3, row: 2 },
] as const;

const MODE_VISUALS: Record<
  SkygardenGameMode,
  { backdrop: string; col: number; row: number }
> = {
  zen_garden: { backdrop: './minigames/skygarden/backdrop.webp', col: 0, row: 1 },
  harvest_festival: { backdrop: './minigames/skygarden/backdrop-sunset.webp', col: 1, row: 1 },
  coop_beanstalk: { backdrop: './minigames/skygarden/backdrop-cosmos.webp', col: 2, row: 1 },
};

interface LynxSpriteCropProps {
  src: string;
  cols: number;
  rows: number;
  col: number;
  row: number;
  size: number;
}

function LynxSpriteCrop({ src, cols, rows, col, row, size }: LynxSpriteCropProps) {
  return (
    <view
      className="skygarden-lynx-crop"
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <image
        src={src}
        mode="scaleToFill"
        style={{
          position: 'absolute',
          width: `${cols * size}px`,
          height: `${rows * size}px`,
          left: `${-col * size}px`,
          top: `${-row * size}px`,
        }}
      />
    </view>
  );
}

export const SkygardenHubCard = memo(function SkygardenHubCard({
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
}: SkygardenHubCardProps) {
  if (__MAIN_THREAD__) return null;

  const [bannerError, setBannerError] = useState(false);

  return (
    <view className="card-surface minigame-hub-card skygarden-hub-card">
      <view className="minigame-hero-banner skygarden-hero-banner">
        {!bannerError ? (
          <image
            className="minigame-hero-image"
            src="./minigames/skygarden/poster.webp"
            mode="aspectFill"
            binderror={() => setBannerError(true)}
          />
        ) : (
          <view className="skygarden-hero-fallback">
            <NavIcon name="sprout" size={40} color="#dcfce7" filled={true} />
          </view>
        )}
        <view className="skygarden-hero-scrim" />
        <view className="minigame-hero-overlay">
          <view className="skygarden-featured-pill">
            <NavIcon name="sprout" size={13} color="#ffffff" filled={true} />
            <text className="skygarden-featured-text">{t('minigame.skygarden.badge')}</text>
          </view>
          <text className="minigame-hero-title">{t('minigame.skygarden.title')}</text>
          <text className="minigame-hero-tagline">{t('minigame.skygarden.tagline')}</text>
        </view>
      </view>

      <view className="minigame-hub-body">
        <view className="skygarden-biome-strip">
          {BIOME_PREVIEWS.map((biome) => (
            <view key={biome.id} className="skygarden-biome-tile">
              <image className="skygarden-biome-img" src={biome.src} mode="aspectFill" />
              <view className="skygarden-biome-scrim" />
              <text className="skygarden-biome-label" text-maxline="1">
                {biome.labelVi}
              </text>
            </view>
          ))}
        </view>

        <view className="skygarden-guide-strip">
          {GUIDE_LOOP_STEPS.map((step) => (
            <view key={step.id} className="skygarden-guide-step">
              <LynxSpriteCrop
                src="./minigames/skygarden/npcs-modes-sheet.webp"
                cols={4}
                rows={3}
                col={step.col}
                row={step.row}
                size={36}
              />
              <text className="skygarden-guide-label" text-maxline="1">
                {step.labelVi}
              </text>
            </view>
          ))}
        </view>

        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.skygarden.modeLabel')}</text>
          <view className="skygarden-mode-list">
            {SKYGARDEN_MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              const visual = MODE_VISUALS[opt.id];
              return (
                <view
                  key={`sg-mode-${opt.id}`}
                  className={
                    active ? 'skygarden-mode-card skygarden-mode-card--active' : 'skygarden-mode-card'
                  }
                  accessibility-element={true}
                  accessibility-label={opt.nameVi}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMode(opt.id)}
                >
                  <view className="skygarden-mode-card-row">
                    <view className="skygarden-mode-art">
                      <image
                        className="skygarden-mode-bg"
                        src={visual.backdrop}
                        mode="aspectFill"
                      />
                      <view className="skygarden-mode-art-scrim" />
                      <LynxSpriteCrop
                        src="./minigames/skygarden/npcs-modes-sheet.webp"
                        cols={4}
                        rows={3}
                        col={visual.col}
                        row={visual.row}
                        size={42}
                      />
                    </view>
                    <view className="skygarden-mode-copy">
                      <view className="skygarden-mode-head">
                        <text
                          className={
                            active
                              ? 'skygarden-mode-name skygarden-mode-name--active'
                              : 'skygarden-mode-name'
                          }
                          text-maxline="1"
                        >
                          {opt.nameVi}
                        </text>
                        <view className="skygarden-mode-tag" style={{ backgroundColor: opt.accent }}>
                          <text className="skygarden-mode-tag-text">{opt.tagVi}</text>
                        </view>
                      </view>
                      <text className="skygarden-mode-desc">{opt.descVi}</text>
                    </view>
                  </view>
                </view>
              );
            })}
          </view>
        </view>

        {mode !== 'zen_garden' && (
          <>
            <view className="minigame-config-block">
              <text className="minigame-config-label">{t('minigame.skygarden.playersLabel')}</text>
              <view className="minigame-seg-row">
                {PLAYER_COUNTS.map((cnt) => {
                  const active = maxPlayers === cnt;
                  const label = t('minigame.skygarden.playersValue', { count: cnt });
                  return (
                    <view
                      key={`sg-p-${cnt}`}
                      className={
                        active ? 'minigame-seg-btn skygarden-seg-btn--active' : 'minigame-seg-btn'
                      }
                      accessibility-element={true}
                      accessibility-label={label}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onSelectMaxPlayers(cnt)}
                    >
                      <text
                        className={
                          active
                            ? 'minigame-seg-text skygarden-seg-text--active'
                            : 'minigame-seg-text'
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

            <view className="minigame-config-block">
              <text className="minigame-config-label">
                {t('minigame.skygarden.difficultyLabel')}
              </text>
              <view className="minigame-seg-row">
                {DIFFICULTIES.map((diff) => {
                  const active = aiDifficulty === diff.id;
                  const label = t(diff.labelKey);
                  return (
                    <view
                      key={`sg-diff-${diff.id}`}
                      className={
                        active ? 'minigame-seg-btn skygarden-seg-btn--active' : 'minigame-seg-btn'
                      }
                      accessibility-element={true}
                      accessibility-label={label}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onSelectDifficulty(diff.id)}
                    >
                      <text
                        className={
                          active
                            ? 'minigame-seg-text skygarden-seg-text--active'
                            : 'minigame-seg-text'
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
          </>
        )}

        <view className="minigame-cta-stack">
          <view
            className="btn-primary skygarden-primary-cta"
            accessibility-element={true}
            accessibility-label={
              mode === 'zen_garden'
                ? t('minigame.skygarden.playZenBtn')
                : t('minigame.skygarden.playSoloBtn')
            }
            accessibility-traits="button"
            bindtap={onPlaySoloAi}
          >
            <NavIcon name="play" size={16} color="#ffffff" />
            <text className="btn-primary-text">
              {launching
                ? t('minigame.skygarden.launching')
                : mode === 'zen_garden'
                  ? t('minigame.skygarden.playZenBtn')
                  : t('minigame.skygarden.playSoloBtn')}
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
