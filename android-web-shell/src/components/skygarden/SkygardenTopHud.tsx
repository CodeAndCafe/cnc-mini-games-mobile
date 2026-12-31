import { memo, useState, type RefObject } from 'react';
import {
  BOOSTER_BY_ID,
  CAMPAIGN_PROP_SPRITES,
  SKYGARDEN_TIERS,
  SKYGARDEN_UI_ICON_SPRITES,
  SKYGARDEN_WEATHER_CATALOG,
  getWeatherSprite,
} from './skygardenCatalog';
import { weatherAt } from './skygardenCore';
import { SkygardenSprite } from './SkygardenSprite';
import {
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type CampaignRunState,
  type SkygardenActionPayload,
  type SkygardenHudTargetKey,
  type SkygardenState,
} from './skygardenTypes';

export interface SkygardenTopHudProps {
  garden: SkygardenState;
  displayGarden: SkygardenState;
  activeTier: number;
  visitingName: string | null;
  isTimedMode: boolean;
  remainingSec: number;
  activeCampaignRun: CampaignRunState | null;
  muted: boolean;
  toast: string;
  pulsedHud: Partial<Record<SkygardenHudTargetKey, number>>;
  hudRefs: Record<SkygardenHudTargetKey, RefObject<HTMLDivElement | null>>;
  onExit: () => void;
  onExitCampaign?: () => void;
  onLeaveNeighbor?: () => void;
  onToggleMute: () => void;
  onOpenGuide: () => void;
  onAction: (payload: SkygardenActionPayload) => void;
}

export function formatCompactNum(n: number): string {
  const v = Math.max(0, Math.floor(n));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 10_000) return `${Math.floor(v / 1000)}K`;
  if (v >= 1_000) return `${(v / 1000).toFixed(1)}K`;
  return String(v);
}

export const SkygardenTopHud = memo(function SkygardenTopHud({
  garden,
  displayGarden,
  activeTier,
  visitingName,
  isTimedMode,
  remainingSec,
  activeCampaignRun,
  muted,
  toast,
  pulsedHud,
  hudRefs,
  onExit,
  onExitCampaign,
  onLeaveNeighbor,
  onToggleMute,
  onOpenGuide,
  onAction,
}: SkygardenTopHudProps) {
  const [weatherOpen, setWeatherOpen] = useState(false);

  const weatherSpec =
    SKYGARDEN_WEATHER_CATALOG[displayGarden.weather.id] ?? SKYGARDEN_WEATHER_CATALOG.sunny;
  const nowSec = Math.floor(Date.now() / 1000);
  const nextCycleSec =
    (Math.floor(nowSec / SKYGARDEN_WEATHER_CYCLE_SEC) + 1) * SKYGARDEN_WEATHER_CYCLE_SEC;
  const secToWeatherShift = Math.max(0, nextCycleSec - nowSec);
  const nextWeather = weatherAt(displayGarden.gardenSeed, nextCycleSec);
  const xpPct = Math.min(100, Math.round((garden.xp / Math.max(1, garden.nextLevelXp)) * 100));
  const tierName = SKYGARDEN_TIERS[activeTier]?.nameVi ?? `Tầng ${activeTier + 1}`;

  const shortWeatherTag =
    weatherSpec.id === 'rainy'
      ? '+30%'
      : weatherSpec.id === 'meteor_shower'
        ? '+50%'
        : weatherSpec.id === 'aurora_storm'
          ? 'CựcQ'
          : weatherSpec.id === 'sakura_breeze'
            ? '+15XP'
            : weatherSpec.id === 'crystal_mist'
              ? '+5.5%'
              : '+15%';

  return (
    <div className="sg-hud-top-wrap">
      <header className="sg-floating-hud">
        <div className="sg-hud-left">
          <button
            type="button"
            className="sg-hud-icon-btn"
            aria-label={visitingName ? 'Về nhà' : activeCampaignRun ? 'Thoát màn' : 'Đóng'}
            onClick={
              visitingName && onLeaveNeighbor
                ? onLeaveNeighbor
                : activeCampaignRun && onExitCampaign
                  ? onExitCampaign
                  : onExit
            }
          >
            ✕
          </button>

          <div
            ref={hudRefs.xp}
            className={pulsedHud.xp ? 'sg-level-crest sg-hud-pulse' : 'sg-level-crest'}
            title={`Cấp ${garden.level} · ${tierName}`}
          >
            <span className="sg-level-num">{`Lv.${garden.level}`}</span>
            <span className="sg-xp-track">
              <span className="sg-xp-fill" style={{ width: `${xpPct}%` }} />
            </span>
          </div>
        </div>

        <div className="sg-hud-currencies">
          <div
            ref={hudRefs.gold}
            className={pulsedHud.gold ? 'sg-curr-pill sg-hud-pulse' : 'sg-curr-pill'}
            title={`${garden.gold.toLocaleString('en-US')} Vàng`}
          >
            <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={16} alt="Vàng" />
            <span>{formatCompactNum(garden.gold)}</span>
          </div>
          <div
            ref={hudRefs.dust}
            className={pulsedHud.dust ? 'sg-curr-pill sg-hud-pulse' : 'sg-curr-pill'}
            title={`${garden.starDust} Bụi Sao`}
          >
            <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_stardust} size={16} alt="Bụi Sao" />
            <span>{formatCompactNum(garden.starDust)}</span>
          </div>
          <div
            ref={hudRefs.gems}
            className={pulsedHud.gems ? 'sg-curr-pill sg-hud-pulse' : 'sg-curr-pill'}
            title={`${garden.gems} Ngọc Mây`}
          >
            <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={16} alt="Ngọc Mây" />
            <span>{formatCompactNum(garden.gems)}</span>
          </div>
        </div>

        <div className="sg-hud-right">
          <button
            type="button"
            className="sg-weather-chip"
            aria-label={`Thời tiết ${weatherSpec.nameVi}`}
            onClick={() => setWeatherOpen((v) => !v)}
          >
            <SkygardenSprite
              coord={getWeatherSprite(displayGarden.weather.id)}
              size={19}
              alt={weatherSpec.nameVi}
            />
            <span>{shortWeatherTag}</span>
          </button>
          <button
            type="button"
            className="sg-hud-icon-btn"
            aria-label={muted ? 'Bật âm' : 'Tắt âm'}
            onClick={onToggleMute}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            className="sg-hud-icon-btn"
            aria-label="Hướng dẫn nhanh"
            onClick={onOpenGuide}
          >
            ?
          </button>
        </div>
      </header>

      {/* Secondary slim strip for Visiting / Timed Match / Active Campaign Stage */}
      {(visitingName || isTimedMode || activeCampaignRun) && (
        <div className="sg-mode-ribbon">
          {visitingName && (
            <span className="sg-mode-pill">{`Đang thăm: ${visitingName}`}</span>
          )}
          {activeCampaignRun && (
            <div className="sg-campaign-live-bar">
              <span className="sg-mode-pill sg-mode-pill--gold">
                {`Ải ${activeCampaignRun.stage.id}: ${activeCampaignRun.stage.titleVi}`}
              </span>
              <span className="sg-campaign-stars-inline">
                {[1, 2, 3].map((s) => (
                  <SkygardenSprite
                    key={s}
                    coord={
                      activeCampaignRun.earnedStars >= s
                        ? CAMPAIGN_PROP_SPRITES.star_lit
                        : CAMPAIGN_PROP_SPRITES.star_empty
                    }
                    size={16}
                  />
                ))}
              </span>
              <span className="sg-timer-badge">
                {`${Math.floor(Math.max(0, activeCampaignRun.endsAtSec - nowSec) / 60)}:${String(Math.max(0, activeCampaignRun.endsAtSec - nowSec) % 60).padStart(2, '0')}`}
              </span>
            </div>
          )}
          {!activeCampaignRun && isTimedMode && (
            <span className="sg-timer-badge">
              {`⏱ ${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')} · TV ${garden.prosperityScore.toLocaleString('en-US')}`}
            </span>
          )}
        </div>
      )}

      {/* Ephemeral Sky-Ribbon Toast directly below top HUD (NEVER covers pots!) */}
      {toast && (
        <div className="sg-sky-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Compact Sky Weather Forecast & Quick Weather Boosters Popover */}
      {weatherOpen && (
        <div className="sg-weather-popover" role="dialog" aria-label="Dự báo thời tiết Vườn Mây">
          <div className="sg-weather-pop-head">
            <SkygardenSprite coord={getWeatherSprite(displayGarden.weather.id)} size={28} />
            <div className="sg-weather-pop-copy">
              <strong>{weatherSpec.nameVi}</strong>
              <span>{weatherSpec.buffHintVi ?? ''}</span>
            </div>
            <button
              type="button"
              className="sg-mini-close"
              aria-label="Đóng dự báo"
              onClick={() => setWeatherOpen(false)}
            >
              ✕
            </button>
          </div>
          <div className="sg-weather-pop-next">
            <span>{`Kế tiếp (${Math.floor(secToWeatherShift / 60)}:${String(secToWeatherShift % 60).padStart(2, '0')}):`}</span>
            <strong>{nextWeather.nameVi}</strong>
          </div>
          {!visitingName && (
            <div className="sg-weather-pop-actions">
              {(['rain_caller_scroll', 'meteor_charm', 'pest_ward_bell'] as const).map((bid) => {
                const b = BOOSTER_BY_ID[bid];
                if (!b) return null;
                const qty = garden.boostersBag?.[bid] ?? 0;
                return (
                  <button
                    key={bid}
                    type="button"
                    className="sg-weather-boost-btn"
                    onClick={() => {
                      onAction({ type: 'use_booster', boosterId: bid });
                      setWeatherOpen(false);
                    }}
                  >
                    <SkygardenSprite coord={b.sprite} size={20} />
                    <span>{b.nameVi}</span>
                    <small>{qty > 0 ? `x${qty}` : `${b.costGold}V`}</small>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
