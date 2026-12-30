import { memo, useState } from '@lynx-js/react';

import {
  BOMBER_CHARACTER_OPTIONS,
  BOMBER_MAP_OPTIONS,
  BOMBER_STAGE_OPTIONS,
  BOMBER_TOTAL_EASTER_EGGS,
  type BomberAiDifficulty,
  type BomberCharacterId,
  type BomberGameMode,
  type BomberMapId,
  type BomberPlayerCount,
} from '../../api/bomberMinigame';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';

export interface BomberHubCardProps {
  t: TranslateFn;
  locale: LanguageCode;
  mode: BomberGameMode;
  onSelectMode: (mode: BomberGameMode) => void;
  stage: number;
  onSelectStage: (stage: number) => void;
  campaignBestStage: number;
  freeStageMode: boolean;
  onToggleFreeStageMode: () => void;
  secretStageUnlocked: boolean;
  onTapHeroBadge: () => void;
  mapId: BomberMapId;
  onSelectMap: (mapId: BomberMapId) => void;
  characterId: BomberCharacterId;
  onSelectCharacter: (id: BomberCharacterId) => void;
  maxPlayers: BomberPlayerCount;
  onSelectMaxPlayers: (count: BomberPlayerCount) => void;
  aiDifficulty: BomberAiDifficulty;
  onSelectDifficulty: (diff: BomberAiDifficulty) => void;
  unlockedEggs: string[];
  launching: boolean;
  onLaunchGame: () => void;
  onOpenCreateRoom: () => void;
  onOpenJoinRoom: () => void;
}

const MODES: ReadonlyArray<{ id: BomberGameMode; labelKey: string }> = [
  { id: 'campaign', labelKey: 'minigame.bomber.modeCampaign' },
  { id: 'survival', labelKey: 'minigame.bomber.modeSurvival' },
  { id: 'ai_battle', labelKey: 'minigame.bomber.modeAiBattle' },
  { id: 'online_pvp', labelKey: 'minigame.bomber.modeOnline' },
];

const PLAYER_COUNTS: ReadonlyArray<BomberPlayerCount> = [2, 3, 4];
const DIFFICULTIES: ReadonlyArray<{ id: BomberAiDifficulty; labelKey: string }> = [
  { id: 'easy', labelKey: 'minigame.diffEasy' },
  { id: 'medium', labelKey: 'minigame.diffMedium' },
  { id: 'hard', labelKey: 'minigame.diffHard' },
];

export const BomberHubCard = memo(function BomberHubCard({
  t,
  mode,
  onSelectMode,
  stage,
  onSelectStage,
  campaignBestStage,
  freeStageMode,
  onToggleFreeStageMode,
  secretStageUnlocked,
  onTapHeroBadge,
  mapId,
  onSelectMap,
  characterId,
  onSelectCharacter,
  maxPlayers,
  onSelectMaxPlayers,
  aiDifficulty,
  onSelectDifficulty,
  unlockedEggs,
  launching,
  onLaunchGame,
  onOpenCreateRoom,
  onOpenJoinRoom,
}: BomberHubCardProps) {
  if (__MAIN_THREAD__) return null;

  const [bannerError, setBannerError] = useState(false);
  const [failedCharSprites, setFailedCharSprites] = useState<Record<string, boolean>>({});

  const selectedStageMeta =
    BOMBER_STAGE_OPTIONS.find((s) => s.stage === stage) ?? BOMBER_STAGE_OPTIONS[0];
  const goldenUnlocked = unlockedEggs.includes('konami_gold');
  const glitchUnlocked = secretStageUnlocked || unlockedEggs.length >= 4;

  const primaryCtaLabel = launching
    ? t('minigame.bomber.launching')
    : mode === 'campaign'
      ? t('minigame.bomber.playCampaignBtn', { stage })
      : mode === 'survival'
        ? t('minigame.bomber.playSurvivalBtn')
        : mode === 'ai_battle'
          ? t('minigame.bomber.playAiBtn')
          : t('minigame.createRoomBtn');

  return (
    <view className="card-surface minigame-hub-card bomber-hub-card">
      <view className="minigame-hero-banner bomber-hero-banner">
        {!bannerError ? (
          <image
            className="minigame-hero-image"
            src="./minigames/bomber/hero-banner.webp"
            mode="aspectFill"
            binderror={() => setBannerError(true)}
          />
        ) : (
          <view className="bomber-hero-fallback">
            <NavIcon name="bomb" size={38} color="#fef08a" />
          </view>
        )}
        <view className="bomber-hero-scrim" />
        <view className="minigame-hero-overlay">
          <view className="bomber-hero-pill-row">
            <view
              className="bomber-featured-pill"
              accessibility-element={true}
              accessibility-label={t('minigame.bomber.badge')}
              accessibility-traits="button"
              bindtap={onTapHeroBadge}
            >
              <NavIcon name="bomb" size={13} color="#fef08a" />
              <text className="bomber-featured-text">{t('minigame.bomber.badge')}</text>
            </view>

            <view className="bomber-egg-pill">
              <NavIcon name="star" size={12} color="#fde047" filled={true} />
              <text className="bomber-egg-pill-text">
                {t('minigame.bomber.eggCodexBadge', {
                  found: unlockedEggs.length,
                  total: BOMBER_TOTAL_EASTER_EGGS,
                })}
              </text>
            </view>
          </view>
          <text className="minigame-hero-title">{t('minigame.bomber.title')}</text>
          <text className="minigame-hero-tagline">{t('minigame.bomber.tagline')}</text>
        </view>
      </view>

      <view className="minigame-hub-body">
        {/* Mode Switcher: Campaign / Survival / AI Battle / Online PvP */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.bomber.modeLabel')}</text>
          <view className="minigame-seg-row">
            {MODES.map((m) => {
              const active = mode === m.id;
              const label = t(m.labelKey);
              return (
                <view
                  key={`bm-mode-${m.id}`}
                  className={
                    active ? 'minigame-seg-btn bomber-seg-btn--active' : 'minigame-seg-btn'
                  }
                  accessibility-element={true}
                  accessibility-label={label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMode(m.id)}
                >
                  <text
                    className={
                      active ? 'minigame-seg-text bomber-seg-text--active' : 'minigame-seg-text'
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

        {/* Campaign Stage Picker (1-10 + Secret Stage #11) */}
        {mode === 'campaign' && (
          <view className="minigame-config-block">
            <view className="bomber-stage-header">
              <text className="minigame-config-label">{t('minigame.bomber.stageLabel')}</text>
              <view
                className={
                  freeStageMode
                    ? 'bomber-free-toggle bomber-free-toggle--active'
                    : 'bomber-free-toggle'
                }
                accessibility-element={true}
                accessibility-label={t('minigame.bomber.freeStageToggle')}
                accessibility-traits={freeStageMode ? 'selected' : 'button'}
                bindtap={onToggleFreeStageMode}
              >
                <text
                  className={
                    freeStageMode
                      ? 'bomber-free-toggle-text bomber-free-toggle-text--active'
                      : 'bomber-free-toggle-text'
                  }
                >
                  {t('minigame.bomber.freeStageToggle')}
                </text>
              </view>
            </view>

            <view className="bomber-stage-grid">
              {BOMBER_STAGE_OPTIONS.map((st) => {
                const locked = st.isSecret
                  ? !secretStageUnlocked
                  : !freeStageMode && st.stage > campaignBestStage;
                const active = stage === st.stage;
                const chipCls = active
                  ? 'bomber-stage-chip bomber-stage-chip--active'
                  : st.isSecret
                    ? locked
                      ? 'bomber-stage-chip bomber-stage-chip--secret bomber-stage-chip--locked'
                      : 'bomber-stage-chip bomber-stage-chip--secret'
                    : locked
                      ? 'bomber-stage-chip bomber-stage-chip--locked'
                      : 'bomber-stage-chip';
                return (
                  <view
                    key={`bm-st-${st.stage}`}
                    className={chipCls}
                    accessibility-element={true}
                    accessibility-label={st.nameVi}
                    accessibility-traits={active ? 'selected' : 'button'}
                    bindtap={() => {
                      if (!locked) onSelectStage(st.stage);
                    }}
                  >
                    <text
                      className={
                        active
                          ? 'bomber-stage-num bomber-stage-num--active'
                          : 'bomber-stage-num'
                      }
                    >
                      {st.isSecret ? '#11' : String(st.stage)}
                    </text>
                    {st.hasBoss && (
                      <text className="bomber-stage-tag">
                        {st.isSecret
                          ? t('minigame.bomber.secretStageBadge')
                          : t('minigame.bomber.bossBadge')}
                      </text>
                    )}
                  </view>
                );
              })}
            </view>

            <view className="bomber-stage-preview">
              <text className="bomber-stage-preview-title">{selectedStageMeta.nameVi}</text>
              <text className="bomber-stage-preview-sub">
                {secretStageUnlocked && selectedStageMeta.isSecret
                  ? t('minigame.bomber.secretStageUnlocked')
                  : selectedStageMeta.themeVi}
              </text>
              {!secretStageUnlocked && (
                <text className="bomber-stage-secret-hint">
                  {t('minigame.bomber.secretStageLocked')}
                </text>
              )}
            </view>
          </view>
        )}

        {/* Arena Map Picker for Survival / AI Battle / Online PvP */}
        {mode !== 'campaign' && (
          <view className="minigame-config-block">
            <text className="minigame-config-label">{t('minigame.bomber.mapLabel')}</text>
            <scroll-view className="bomber-map-scroll" scroll-orientation="horizontal">
              <view className="bomber-map-strip">
                {BOMBER_MAP_OPTIONS.filter(
                  (m) => m.id !== 'server_404' || secretStageUnlocked,
                ).map((m) => {
                  const active = mapId === m.id;
                  return (
                    <view
                      key={`bm-map-${m.id}`}
                      className={
                        active ? 'bomber-map-card bomber-map-card--active' : 'bomber-map-card'
                      }
                      accessibility-element={true}
                      accessibility-label={m.nameVi}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onSelectMap(m.id)}
                    >
                      <view className="bomber-map-dot" style={{ backgroundColor: m.accent }} />
                      <text className="bomber-map-name" text-maxline="1">
                        {m.nameVi}
                      </text>
                      <text className="bomber-map-tag" text-maxline="1">
                        {m.tagVi}
                      </text>
                    </view>
                  );
                })}
              </view>
            </scroll-view>
          </view>
        )}

        {/* Player Count (for AI Battle & Online) + AI Difficulty */}
        <view className="minigame-config-row-grid">
          {(mode === 'ai_battle' || mode === 'online_pvp') && (
            <view className="minigame-config-block">
              <text className="minigame-config-label">{t('minigame.bomber.playersLabel')}</text>
              <view className="minigame-seg-row">
                {PLAYER_COUNTS.map((cnt) => {
                  const active = maxPlayers === cnt;
                  const label = t('minigame.bomber.playersValue', { count: cnt });
                  return (
                    <view
                      key={`bm-pc-${cnt}`}
                      className={
                        active ? 'minigame-seg-btn bomber-seg-btn--active' : 'minigame-seg-btn'
                      }
                      accessibility-element={true}
                      accessibility-label={label}
                      accessibility-traits={active ? 'selected' : 'button'}
                      bindtap={() => onSelectMaxPlayers(cnt)}
                    >
                      <text
                        className={
                          active
                            ? 'minigame-seg-text bomber-seg-text--active'
                            : 'minigame-seg-text'
                        }
                      >
                        {label}
                      </text>
                    </view>
                  );
                })}
              </view>
            </view>
          )}

          <view className="minigame-config-block">
            <text className="minigame-config-label">{t('minigame.bomber.difficultyLabel')}</text>
            <view className="minigame-seg-row">
              {DIFFICULTIES.map((diff) => {
                const active = aiDifficulty === diff.id;
                const label = t(diff.labelKey);
                return (
                  <view
                    key={`bm-diff-${diff.id}`}
                    className={
                      active ? 'minigame-seg-btn bomber-seg-btn--active' : 'minigame-seg-btn'
                    }
                    accessibility-element={true}
                    accessibility-label={label}
                    accessibility-traits={active ? 'selected' : 'button'}
                    bindtap={() => onSelectDifficulty(diff.id)}
                  >
                    <text
                      className={
                        active ? 'minigame-seg-text bomber-seg-text--active' : 'minigame-seg-text'
                      }
                    >
                      {label}
                    </text>
                  </view>
                );
              })}
            </view>
          </view>
        </view>

        {/* Character Selector Strip */}
        <view className="minigame-config-block">
          <text className="minigame-config-label">{t('minigame.bomber.characterLabel')}</text>
          <scroll-view className="bomber-char-scroll" scroll-orientation="horizontal">
            <view className="bomber-char-strip">
              {BOMBER_CHARACTER_OPTIONS.map((ch) => {
                const locked =
                  (ch.id === 'golden' && !goldenUnlocked) ||
                  (ch.id === 'glitch' && !glitchUnlocked);
                const isSelected = characterId === ch.id;
                return (
                  <view
                    key={`bm-ch-${ch.id}`}
                    className={
                      isSelected
                        ? 'bomber-char-pill bomber-char-pill--active'
                        : locked
                          ? 'bomber-char-pill bomber-char-pill--locked'
                          : 'bomber-char-pill'
                    }
                    accessibility-element={true}
                    accessibility-label={ch.nameVi}
                    accessibility-traits={isSelected ? 'selected' : 'button'}
                    bindtap={() => {
                      if (!locked) onSelectCharacter(ch.id);
                    }}
                  >
                    <view
                      className="bomber-char-avatar"
                      style={{ backgroundColor: `${ch.accent}24`, borderColor: ch.accent }}
                    >
                      {!failedCharSprites[ch.id] ? (
                        <image
                          className="bomber-char-portrait"
                          src={`./minigames/bomber/char_${ch.id}.webp`}
                          mode="aspectFill"
                          binderror={() =>
                            setFailedCharSprites((prev) =>
                              prev[ch.id] ? prev : { ...prev, [ch.id]: true },
                            )
                          }
                        />
                      ) : (
                        <NavIcon name={ch.secret ? 'crown' : 'bomb'} size={20} color="#ffffff" />
                      )}
                    </view>
                    <text
                      className={
                        isSelected
                          ? 'bomber-char-name bomber-char-name--active'
                          : 'bomber-char-name'
                      }
                      text-maxline="1"
                    >
                      {ch.nameVi}
                    </text>
                    <text className="bomber-char-perk" text-maxline="1">
                      {ch.perkVi}
                    </text>
                  </view>
                );
              })}
            </view>
          </scroll-view>
        </view>

        {/* Launch & Online Room CTAs */}
        <view className="minigame-launch-stack">
          <view
            className={
              launching
                ? 'btn-primary bomber-play-primary btn-primary--disabled'
                : 'btn-primary bomber-play-primary'
            }
            accessibility-element={true}
            accessibility-label={primaryCtaLabel}
            accessibility-traits="button"
            bindtap={onLaunchGame}
          >
            <NavIcon name="play" size={18} color="#ffffff" />
            <text className="btn-primary-text">{primaryCtaLabel}</text>
          </view>

          <view className="minigame-launch-secondary-row">
            <view
              className="btn-outline minigame-secondary-btn"
              accessibility-element={true}
              accessibility-label={t('minigame.createRoomBtn')}
              accessibility-traits="button"
              bindtap={onOpenCreateRoom}
            >
              <NavIcon name="plus" size={16} color="var(--color-01)" />
              <text className="btn-outline-text" text-maxline="1">
                {t('minigame.createRoomBtn')}
              </text>
            </view>

            <view
              className="btn-outline minigame-secondary-btn"
              accessibility-element={true}
              accessibility-label={t('minigame.joinRoomBtn')}
              accessibility-traits="button"
              bindtap={onOpenJoinRoom}
            >
              <NavIcon name="users" size={16} color="var(--color-01)" />
              <text className="btn-outline-text" text-maxline="1">
                {t('minigame.joinRoomBtn')}
              </text>
            </view>
          </view>
        </view>
      </view>
    </view>
  );
});
