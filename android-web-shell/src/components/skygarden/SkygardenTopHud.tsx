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
import type { HudTargetKey } from './skyEffects';
import { SkygardenHintBar } from './SkygardenActionBar';
import type { SkygardenHint } from './skygardenScene';
import { SkygardenSprite } from './SkygardenSprite';
import {
  SKYGARDEN_WEATHER_CYCLE_SEC,
  type CampaignRunState,
  type SkygardenActionPayload,
  type SkygardenRoomPlayerState,
  type SkygardenRoomState,
  type SkygardenState,
} from './skygardenTypes';

export interface SkygardenTopHudProps {
  garden: SkygardenState;
  displayGarden: SkygardenState;
  activeTier: number;
  visitingName: string | null;
  match: SkygardenRoomState | null;
  ranking: SkygardenRoomPlayerState[];
  selfId: string | null;
  hint: SkygardenHint | null;
  remainingSec: number;
  activeCampaignRun: CampaignRunState | null;
  muted: boolean;
  toast: string;
  pulsedHud: Partial<Record<HudTargetKey, number>>;
  hudRefs: Record<HudTargetKey, RefObject<HTMLDivElement | null>>;
  onFollowHint: (hint: SkygardenHint) => void;
  onFinishEarly?: () => void;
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

function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function nextGoal(run: CampaignRunState): string {
  const { stage, earnedStars } = run;
  if (earnedStars >= 2) return `3 sao: ${stage.star3LabelVi}`;
  return earnedStars === 1 ? `2 sao: ${stage.star2LabelVi}` : `1 sao: ${stage.star1LabelVi}`;
}

export const SkygardenTopHud = memo(function SkygardenTopHud({
  garden,
  displayGarden,
  activeTier,
  visitingName,
  match,
  ranking,
  selfId,
  hint,
  remainingSec,
  activeCampaignRun,
  muted,
  toast,
  pulsedHud,
  hudRefs,
  onFollowHint,
  onFinishEarly,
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
            ref={hudRefs.level}
            className={pulsedHud.level ? 'sg-level-crest sg-hud-pulse' : 'sg-level-crest'}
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
            ref={hudRefs.gem}
            className={pulsedHud.gem ? 'sg-curr-pill sg-hud-pulse' : 'sg-curr-pill'}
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

      {visitingName ? (
        <div className="sg-mode-ribbon">
          <span className="sg-mode-pill">{`Đang thăm: ${visitingName}`}</span>
        </div>
      ) : activeCampaignRun ? (
        <div className="sg-mode-ribbon">
          <div className="sg-campaign-live-bar">
            <span className="sg-timer-badge">{clock(remainingSec)}</span>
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
            <span className="sg-ribbon-goal">{nextGoal(activeCampaignRun)}</span>
            {onFinishEarly && (
              <button type="button" className="sg-ribbon-btn" onClick={onFinishEarly}>
                {activeCampaignRun.earnedStars >= 1 ? 'Xong' : 'Bỏ ải'}
              </button>
            )}
          </div>
        </div>
      ) : match ? (
        <div className="sg-mode-ribbon">
          <div className="sg-campaign-live-bar">
            <span className="sg-timer-badge">{clock(remainingSec)}</span>
            <span className="sg-ribbon-goal">
              {match.mode === 'coop_beanstalk'
                ? `Cả đội: ${formatCompactNum(match.coopScore)} / ${formatCompactNum(match.coopGoal)}`
                : ranking.map((p, i) => (
                    <span key={p.id} className={p.id === selfId ? 'sg-rank-chip sg-rank-chip--me' : 'sg-rank-chip'}>
                      {`${i + 1}. ${p.id === selfId ? 'Bạn' : p.displayName} ${formatCompactNum(p.prosperityScore)}`}
                    </span>
                  ))}
            </span>
            {onFinishEarly && (
              <button type="button" className="sg-ribbon-btn" onClick={onFinishEarly}>
                Kết thúc
              </button>
            )}
          </div>
        </div>
      ) : hint ? (
        <SkygardenHintBar hint={hint} onFollow={onFollowHint} />
      ) : null}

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
