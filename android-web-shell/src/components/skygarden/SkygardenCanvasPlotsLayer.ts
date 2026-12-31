import {
  DECOR_BY_ID,
  GEM_BY_ID,
  PET_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_TIERS,
  growthStage,
} from './skygardenCatalog';
import {
  drawSpriteCell,
  getDecorPadCoords,
  getIslandMetrics,
  getPlotCoords,
  type AmbientDrop,
  type AtlasBundle,
  type CritterState,
  type PetRoamState,
} from './SkygardenCanvasLayers';
import {
  SKYGARDEN_DECORS_PER_TIER,
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenPlotState,
  type SkygardenState,
} from './skygardenTypes';

/** L5A: Active Cloud Island + 3 Scenic Decor Pads with animated placed decors. */
export function drawActiveCloudAndDecors(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  garden: SkygardenState,
  activeTier: number,
  w: number,
  h: number,
  yOffset: number,
  tSec: number,
  reducedMotion: boolean,
): void {
  const hover = reducedMotion ? 0 : Math.sin(tSec * 1.3) * 2.2;
  const island = getIslandMetrics(w, h, yOffset + hover);
  const ok = drawSpriteCell(
    ctx,
    bundle,
    SKYGARDEN_PROP_SPRITES.cloud_platform,
    island.left,
    island.top,
    island.w,
    island.h,
  );
  if (!ok) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.roundRect(island.left, island.top + island.h * 0.14, island.w, island.h * 0.68, 36);
    ctx.fill();
    ctx.restore();
  }

  const slots = garden.floorDecors?.[activeTier] ?? [null, null, null];
  ctx.save();
  for (let s = 0; s < SKYGARDEN_DECORS_PER_TIER; s += 1) {
    const pad = getDecorPadCoords(s, w, h, yOffset + hover);
    const decorId = slots[s];
    if (decorId && DECOR_BY_ID[decorId]) {
      const spec = DECOR_BY_ID[decorId];
      const sway = reducedMotion ? 0 : Math.sin(tSec * 2.2 + s * 1.7) * 2;
      ctx.fillStyle = 'rgba(52, 211, 153, 0.24)';
      ctx.beginPath();
      ctx.ellipse(pad.cx, pad.cy + pad.r * 0.52, pad.r * 0.95, pad.r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      const dSize = pad.r * 1.9;
      drawSpriteCell(ctx, bundle, spec.sprite, pad.cx - dSize * 0.5 + sway, pad.cy - dSize * 0.62, dSize, dSize);
      if (!reducedMotion) {
        const spA = 0.4 + Math.abs(Math.sin(tSec * 3.5 + s)) * 0.6;
        ctx.fillStyle = `rgba(254, 240, 138, ${spA.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pad.cx + Math.cos(tSec * 2.6 + s) * 14, pad.cy - pad.r * 0.45, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(pad.cx, pad.cy + 4, pad.r * 0.72, pad.r * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

/** L5B: 8 staggered 2.5D pots with tiered +1..+10 progressive aura VFX, metallic gem pills & 4-stage swaying plants. */
export function drawGardenPlots(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  garden: SkygardenState,
  activeTier: number,
  selectedPlotIndex: number,
  w: number,
  h: number,
  yOffset: number,
  tSec: number,
  reducedMotion: boolean,
): void {
  const hover = reducedMotion ? 0 : Math.sin(tSec * 1.3) * 2.2;
  const startPlot = activeTier * SKYGARDEN_PLOTS_PER_TIER;

  for (let slot = 0; slot < SKYGARDEN_PLOTS_PER_TIER; slot += 1) {
    const pl: SkygardenPlotState | undefined = garden.plots[startPlot + slot];
    if (!pl) continue;
    const { cx, cy, r } = getPlotCoords(slot, w, h, yOffset + hover);
    const selected = pl.plotIndex === selectedPlotIndex;

    ctx.save();
    ctx.fillStyle = selected ? 'rgba(56, 189, 248, 0.36)' : 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.56, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.56, r * 0.98, r * 0.33, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const pot = pl.potId ? POT_BY_ID[pl.potId] : null;
    if (pot) {
      if (pl.potLevel >= 1) {
        const auraR = r * 0.78 + (reducedMotion ? 0 : Math.sin(tSec * 4 + slot) * 2.2);
        if (pl.potLevel >= 10) {
          const hue = reducedMotion ? 48 : (tSec * 120 + slot * 45) % 360;
          ctx.strokeStyle = `hsla(${hue}, 95%, 68%, 0.92)`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy + r * 0.14, auraR, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pl.potLevel >= 7) {
          ctx.fillStyle = 'rgba(168, 85, 247, 0.3)';
          ctx.beginPath();
          ctx.arc(cx, cy + r * 0.14, auraR, 0, Math.PI * 2);
          ctx.fill();
        } else if (pl.potLevel >= 4) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
          ctx.beginPath();
          ctx.arc(cx, cy + r * 0.14, auraR * 0.92, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
          ctx.beginPath();
          ctx.arc(cx, cy + r * 0.14, auraR * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const potSize = r * 1.44;
      const okPot = drawSpriteCell(
        ctx,
        bundle,
        pot.sprite,
        cx - potSize * 0.5,
        cy - potSize * 0.22,
        potSize,
        potSize,
      );
      if (!okPot) {
        ctx.fillStyle = '#9a5b32';
        ctx.beginPath();
        ctx.roundRect(cx - r * 0.44, cy, r * 0.88, r * 0.52, 8);
        ctx.fill();
      }

      if (pl.potLevel > 0) {
        const bx = cx + r * 0.18;
        const by = cy + r * 0.28;
        const badgeBg =
          pl.potLevel >= 10
            ? '#7c3aed'
            : pl.potLevel >= 7
              ? '#6d28d9'
              : pl.potLevel >= 4
                ? '#0284c7'
                : '#9a5b32';
        ctx.fillStyle = badgeBg;
        ctx.strokeStyle = pl.potLevel >= 10 ? '#fde047' : 'rgba(255, 255, 255, 0.82)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(bx, by, 26, 15, 7.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`+${pl.potLevel}`, bx + 13, by + 11);
      }

      const gem = pl.gemId ? GEM_BY_ID[pl.gemId] : null;
      if (gem) {
        const drewGem = drawSpriteCell(ctx, bundle, gem.sprite, cx - r * 0.62, cy + r * 0.16, 19, 19);
        if (!drewGem) {
          ctx.fillStyle = gem.accentHex;
          ctx.beginPath();
          ctx.arc(cx - r * 0.44, cy + r * 0.34, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.34, r * 0.56, r * 0.23, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+', cx, cy + r * 0.41);
    }

    const plant = pl.plantId ? PLANT_BY_ID[pl.plantId] : null;
    if (plant) {
      const stg = growthStage(pl.progress);
      const sway = reducedMotion ? 0 : Math.sin(tSec * 2.5 + slot) * (stg >= 2 ? 2.8 : 1.1);
      const ripeBounce = stg === 3 && !reducedMotion ? 1 + Math.sin(tSec * 4.5 + slot) * 0.045 : 1;
      const scale = (stg === 0 ? 0.42 : stg === 1 ? 0.68 : stg === 2 ? 0.9 : 1.12) * ripeBounce;
      const pSize = r * 1.48 * scale;
      const py = cy - pSize * 0.72 + (stg === 0 ? r * 0.1 : -r * 0.08);

      if (pl.mutation !== 'none') {
        if (pl.mutation === 'prism') {
          const hue = reducedMotion ? 200 : (tSec * 160 + slot * 50) % 360;
          ctx.fillStyle = `hsla(${hue}, 95%, 65%, 0.42)`;
          ctx.strokeStyle = `hsla(${(hue + 120) % 360}, 95%, 75%, 0.9)`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cx + sway, py + pSize * 0.48, pSize * 0.54, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle =
            pl.mutation === 'nebula'
              ? 'rgba(192, 132, 252, 0.46)'
              : pl.mutation === 'crystal'
                ? 'rgba(56, 189, 248, 0.44)'
                : 'rgba(250, 204, 21, 0.44)';
          ctx.beginPath();
          ctx.arc(cx + sway, py + pSize * 0.48, pSize * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const okPlant = drawSpriteCell(ctx, bundle, plant.sprite, cx - pSize * 0.5 + sway, py, pSize, pSize);
      if (!okPlant) {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(cx + sway, py + pSize * 0.5, pSize * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }

      if ((pl.boostFert || pl.boostMut) && pl.progress < SKYGARDEN_PROGRESS_MAX) {
        ctx.fillStyle = pl.boostMut ? '#e879f9' : '#fde047';
        ctx.beginPath();
        ctx.arc(cx + r * 0.45, py + 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (pl.progress < SKYGARDEN_PROGRESS_MAX) {
        const bw = r * 1.06;
        const bx = cx - bw * 0.5;
        const by = cy + r * 0.6;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, 5.5, 3);
        ctx.fill();
        ctx.fillStyle = pl.watered ? '#38bdf8' : '#22c55e';
        ctx.beginPath();
        ctx.roundRect(bx, by, Math.max(4, bw * (pl.progress / SKYGARDEN_PROGRESS_MAX)), 5.5, 3);
        ctx.fill();
      } else {
        const pulse = reducedMotion ? 0 : Math.sin(tSec * 6 + slot) * 2.2;
        ctx.fillStyle = pl.mutation === 'prism' ? '#ec4899' : pl.mutation !== 'none' ? '#7c3aed' : '#15803d';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(cx - 27, py - 15 + pulse, 54, 17, 8.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          pl.mutation === 'prism' ? 'LĂNG KÍNH!' : pl.mutation !== 'none' ? 'ĐỘT BIẾN!' : 'THU HOẠCH',
          cx,
          py - 3.5 + pulse,
        );
      }

      if (pl.pest !== 'none') {
        const px = cx + Math.cos(tSec * 5 + slot) * (r * 0.34);
        const ppy = py + 8 + Math.sin(tSec * 7 + slot) * 3.5;
        ctx.fillStyle = pl.pest === 'crow' ? '#1e293b' : '#dc2626';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, ppy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 8.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pl.pest === 'crow' ? 'QUẠ' : 'SÂU', px, ppy + 3);
      }
    }
    ctx.restore();
  }
}

/** L6: Bezier-roaming Animated Pets (all 8) + ambient butterflies/fireflies + 6 weather particle systems. */
export function drawPetCrittersAndWeather(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  garden: SkygardenState,
  activeTier: number,
  w: number,
  h: number,
  yOffset: number,
  dt: number,
  tSec: number,
  petState: PetRoamState,
  drops: AmbientDrop[],
  critters: CritterState[],
  reducedMotion: boolean,
): void {
  const activePet = garden.activePetId ? PET_BY_ID[garden.activePetId] : null;
  if (activePet) {
    const island = getIslandMetrics(w, h, yOffset);
    const isFlying =
      activePet.id === 'sky_owl' ||
      activePet.id === 'honey_bee' ||
      activePet.id === 'storm_griffin' ||
      activePet.id === 'star_phoenix' ||
      activePet.id === 'cloud_dragon';
    const minX = island.left + island.w * 0.22;
    const maxX = island.left + island.w * 0.78;
    const minY = h * (isFlying ? 0.45 : 0.56) + yOffset;
    const maxY = h * (isFlying ? 0.64 : 0.695) + yOffset;

    if (!petState.initialized) {
      petState.x = island.cx;
      petState.y = h * (isFlying ? 0.52 : 0.68) + yOffset;
      petState.tx = island.left + island.w * 0.38;
      petState.ty = petState.y;
      petState.initialized = true;
    }

    const startPlot = activeTier * SKYGARDEN_PLOTS_PER_TIER;
    const tierPlots = garden.plots.slice(startPlot, startPlot + SKYGARDEN_PLOTS_PER_TIER);
    const pestPlot = tierPlots.find((p) => p.pest !== 'none');
    const ripePlot = tierPlots.find((p) => p.plantId && p.progress >= SKYGARDEN_PROGRESS_MAX);

    if (petState.moodTimer > 0) {
      petState.moodTimer = Math.max(0, petState.moodTimer - dt);
      if (petState.moodTimer === 0) petState.moodIcon = null;
    }

    if (!reducedMotion) {
      if (pestPlot) {
        const pt = getPlotCoords(pestPlot.plotIndex % 8, w, h, yOffset);
        petState.tx = pt.cx;
        petState.ty = Math.max(minY, Math.min(maxY, pt.cy + 10));
        if (!petState.moodIcon) {
          petState.moodIcon = 'alert';
          petState.moodTimer = 1.4;
        }
      } else if (ripePlot && petState.pauseSec <= 0) {
        const pt = getPlotCoords(ripePlot.plotIndex % 8, w, h, yOffset);
        petState.tx = pt.cx;
        petState.ty = Math.max(minY, Math.min(maxY, pt.cy + 10));
      }

      const dx = petState.tx - petState.x;
      const dy = petState.ty - petState.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const spd = pestPlot ? 105 : 58;
        const step = Math.min(dist, spd * dt);
        petState.x += (dx / dist) * step;
        petState.y += (dy / dist) * step;
        petState.facingLeft = dx < -1;
        petState.hopPhase += dt * 11;
      } else {
        petState.pauseSec -= dt;
        if (petState.pauseSec <= 0) {
          petState.tx = minX + Math.random() * (maxX - minX);
          petState.ty = minY + Math.random() * (maxY - minY);
          petState.pauseSec = 1.4 + Math.random() * 1.8;
        }
      }
    }

    // Always keep pet anchored strictly inside the cloud island meadow across resizes and orientation changes
    petState.x = Math.max(minX, Math.min(maxX, petState.x));
    petState.y = Math.max(minY, Math.min(maxY, petState.y));

    const bobY = reducedMotion
      ? 0
      : isFlying
        ? Math.sin(tSec * 4.5) * 5
        : -Math.abs(Math.sin(petState.hopPhase)) * 6;
    const petSize = Math.min(48, Math.max(34, h * 0.095));

    ctx.save();
    ctx.translate(petState.x, petState.y + bobY);
    if (petState.facingLeft) ctx.scale(-1, 1);
    drawSpriteCell(ctx, bundle, activePet.sprite, -petSize * 0.5, -petSize * 0.5, petSize, petSize);
    ctx.restore();

    if (petState.moodIcon && petState.moodTimer > 0) {
      ctx.save();
      ctx.fillStyle = petState.moodIcon === 'heart' ? '#fb7185' : '#fde047';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        petState.moodIcon === 'heart' ? '♥' : petState.moodIcon === 'alert' ? '!' : '★',
        petState.x,
        petState.y + bobY - petSize * 0.52,
      );
      ctx.restore();
    }
  }

  const tierTheme = SKYGARDEN_TIERS[activeTier]?.skyTheme ?? 'daylight';
  const isNight = tierTheme === 'starlight' || tierTheme === 'aurora' || tierTheme === 'storm';
  if (!reducedMotion) {
    ctx.save();
    for (const c of critters) {
      c.phase += dt * c.speed;
      const cx = (c.x + Math.sin(c.phase * 0.6) * 0.08) * w;
      const cy = (c.y + Math.cos(c.phase * 0.9) * 0.04) * h + yOffset;
      if (isNight) {
        const glow = 0.35 + Math.abs(Math.sin(c.phase * 2.2)) * 0.65;
        ctx.fillStyle = `rgba(253, 224, 71, ${glow.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const flap = Math.abs(Math.sin(c.phase * 8)) * 4;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.ellipse(cx - 2.5, cy, 3.5, 1.5 + flap * 0.5, -0.4, 0, Math.PI * 2);
        ctx.ellipse(cx + 2.5, cy, 3.5, 1.5 + flap * 0.5, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  if (reducedMotion) return;
  const wid = garden.weather.id;
  ctx.save();
  for (const d of drops) {
    if (wid === 'rainy' || wid === 'aurora_storm') {
      d.y = (d.y + dt * (0.78 + d.vy)) % 1;
      d.x = (d.x - dt * 0.15 + 1) % 1;
      ctx.strokeStyle =
        wid === 'aurora_storm' ? 'rgba(110, 231, 183, 0.72)' : 'rgba(186, 230, 253, 0.74)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(d.x * w, d.y * h);
      ctx.lineTo(d.x * w - 4, d.y * h + 11);
      ctx.stroke();
    } else if (wid === 'sakura_breeze') {
      d.y = (d.y + dt * (0.14 + d.vy * 0.4)) % 1;
      d.x = (d.x + dt * (0.1 + d.vx)) % 1;
      ctx.fillStyle = 'rgba(251, 207, 232, 0.85)';
      ctx.beginPath();
      ctx.ellipse(d.x * w, d.y * h, d.size + 1.5, d.size * 0.65, tSec * 2 + d.phase, 0, Math.PI * 2);
      ctx.fill();
    } else if (wid === 'meteor_shower') {
      d.y = (d.y + dt * (0.38 + d.vy * 1.4)) % 1;
      d.x = (d.x + dt * 0.46) % 1;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x * w, d.y * h);
      ctx.lineTo(d.x * w - 16, d.y * h - 10);
      ctx.stroke();
    } else if (wid === 'crystal_mist') {
      d.x = (d.x + dt * d.vx) % 1;
      const py = d.y * h + Math.sin(tSec * 2 + d.phase) * 6;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.66)';
      ctx.beginPath();
      ctx.arc(d.x * w, py, d.size + 1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      d.x = (d.x + dt * d.vx) % 1;
      const py = d.y * h * 0.48 + Math.sin(tSec * 1.8 + d.phase) * 8;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.52)';
      ctx.beginPath();
      ctx.arc(d.x * w, py, d.size * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
