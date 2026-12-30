import { useEffect, useRef } from 'react';
import {
  GEM_BY_ID,
  PET_BY_ID,
  PLANT_BY_ID,
  POT_BY_ID,
  SKYGARDEN_ASSETS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_SHEET_META,
  SKYGARDEN_TIERS,
  SKYGARDEN_WEATHER_CATALOG,
  getWeatherSprite,
  growthStage,
} from './skygardenCatalog';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenPlotState,
  type SkygardenSpriteCoord,
  type SkygardenState,
} from './skygardenTypes';

export interface SkygardenBurstParticle {
  id: number;
  xNorm: number;
  yNorm: number;
  color: string;
  label: string;
  createdAt: number;
}

export interface SkygardenCanvasProps {
  garden: SkygardenState;
  activeTier: number;
  selectedPlotIndex: number;
  isVisitingNeighbor?: boolean;
  bursts: SkygardenBurstParticle[];
  onSelectPlot: (plotIndex: number) => void;
}

interface AtlasBundle {
  backdropMeadow: HTMLImageElement | null;
  backdropSunset: HTMLImageElement | null;
  backdropCosmos: HTMLImageElement | null;
  plantsA: HTMLImageElement | null;
  plantsB: HTMLImageElement | null;
  potsPets: HTMLImageElement | null;
  machinesProps: HTMLImageElement | null;
  gemsToolsWeather: HTMLImageElement | null;
}

interface AmbientDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getSlotCoords(slotIdx: number, w: number, h: number): { cx: number; cy: number; r: number } {
  const col = slotIdx % 4;
  const row = Math.floor(slotIdx / 4);
  const padX = Math.max(36, w * 0.13);
  const spanX = w - padX * 2;
  const cx = padX + (spanX / 3) * col;
  const cy = row === 0 ? h * 0.56 : h * 0.78;
  const r = Math.min(w * 0.105, h * 0.145, 48);
  return { cx, cy, r };
}

function drawSpriteCell(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  coord: SkygardenSpriteCoord,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): boolean {
  let img: HTMLImageElement | null = null;
  if (coord.sheet === 'plants-a') img = bundle.plantsA;
  else if (coord.sheet === 'plants-b') img = bundle.plantsB;
  else if (coord.sheet === 'pots-pets') img = bundle.potsPets;
  else if (coord.sheet === 'machines-props') img = bundle.machinesProps;
  else if (coord.sheet === 'gems-tools-weather') img = bundle.gemsToolsWeather;
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const meta = SKYGARDEN_SHEET_META[coord.sheet];
  ctx.drawImage(img, coord.col * meta.cellW, coord.row * meta.cellH, meta.cellW, meta.cellH, dx, dy, dw, dh);
  return true;
}

export function SkygardenCanvas({
  garden,
  activeTier,
  selectedPlotIndex,
  isVisitingNeighbor = false,
  bursts,
  onSelectPlot,
}: SkygardenCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<AtlasBundle>({
    backdropMeadow: null,
    backdropSunset: null,
    backdropCosmos: null,
    plantsA: null,
    plantsB: null,
    potsPets: null,
    machinesProps: null,
    gemsToolsWeather: null,
  });
  const latestRef = useRef({ garden, activeTier, selectedPlotIndex, isVisitingNeighbor, bursts });
  latestRef.current = { garden, activeTier, selectedPlotIndex, isVisitingNeighbor, bursts };

  useEffect(() => {
    let alive = true;
    void Promise.all([
      loadImage(SKYGARDEN_ASSETS.backdrop),
      loadImage(SKYGARDEN_ASSETS.backdropSunset),
      loadImage(SKYGARDEN_ASSETS.backdropCosmos),
      loadImage(SKYGARDEN_ASSETS.plantsA),
      loadImage(SKYGARDEN_ASSETS.plantsB),
      loadImage(SKYGARDEN_ASSETS.potsPets),
      loadImage(SKYGARDEN_ASSETS.machinesProps),
      loadImage(SKYGARDEN_ASSETS.gemsToolsWeather),
    ]).then(
      ([
        backdropMeadow,
        backdropSunset,
        backdropCosmos,
        plantsA,
        plantsB,
        potsPets,
        machinesProps,
        gemsToolsWeather,
      ]) => {
        if (!alive) return;
        atlasRef.current = {
          backdropMeadow,
          backdropSunset,
          backdropCosmos,
          plantsA,
          plantsB,
          potsPets,
          machinesProps,
          gemsToolsWeather,
        };
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drops: AmbientDrop[] = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 37) % 100) / 100,
      y: ((i * 53) % 100) / 100,
      vx: 0.02 + (i % 5) * 0.008,
      vy: 0.08 + (i % 7) * 0.025,
      size: 2 + (i % 4),
      phase: i * 0.7,
    }));

    let rafId = 0;
    let lastTs = performance.now();

    const drawPlot = (
      pl: SkygardenPlotState,
      slotIdx: number,
      w: number,
      h: number,
      tSec: number,
      selected: boolean,
    ) => {
      const { cx, cy, r } = getSlotCoords(slotIdx, w, h);
      const bundle = atlasRef.current;

      ctx.save();
      ctx.fillStyle = selected ? 'rgba(56, 189, 248, 0.36)' : 'rgba(15, 23, 42, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.56, r * 0.92, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();

      if (selected) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy + r * 0.56, r * 0.98, r * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const pot = pl.potId ? POT_BY_ID[pl.potId] : null;
      if (pot) {
        const potSize = r * 1.38;
        if (pl.potLevel >= 5) {
          ctx.fillStyle = pl.potLevel >= 8 ? 'rgba(168, 85, 247, 0.3)' : 'rgba(234, 179, 8, 0.28)';
          ctx.beginPath();
          ctx.arc(cx, cy + r * 0.12, r * 0.78, 0, Math.PI * 2);
          ctx.fill();
        }
        const ok = drawSpriteCell(
          ctx,
          bundle,
          pot.sprite,
          cx - potSize * 0.5,
          cy - potSize * 0.22,
          potSize,
          potSize,
        );
        if (!ok) {
          ctx.fillStyle = '#c2713a';
          ctx.fillRect(cx - r * 0.45, cy, r * 0.9, r * 0.55);
        }
        if (pl.potLevel > 0) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx + r * 0.24, cy + r * 0.32, 24, 14);
          ctx.fillStyle = '#fde047';
          ctx.font = '700 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`+${pl.potLevel}`, cx + r * 0.24 + 12, cy + r * 0.32 + 10.5);
        }
        const gem = pl.gemId ? GEM_BY_ID[pl.gemId] : null;
        if (gem) {
          const drewGem = drawSpriteCell(ctx, bundle, gem.sprite, cx - r * 0.58, cy + r * 0.18, 18, 18);
          if (!drewGem) {
            ctx.fillStyle = gem.accentHex;
            ctx.beginPath();
            ctx.arc(cx - r * 0.42, cy + r * 0.36, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy + r * 0.35, r * 0.58, r * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = '700 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('+', cx, cy + r * 0.4);
      }

      const plant = pl.plantId ? PLANT_BY_ID[pl.plantId] : null;
      if (plant) {
        const stg = growthStage(pl.progress);
        const sway = Math.sin(tSec * 2.4 + slotIdx) * (stg >= 2 ? 2.5 : 1);
        const scale = stg === 0 ? 0.38 : stg === 1 ? 0.64 : stg === 2 ? 0.86 : 1.08;
        const pSize = r * 1.48 * scale;
        const py = cy - pSize * 0.72 + (stg === 0 ? r * 0.1 : -r * 0.08);

        if (pl.mutation !== 'none') {
          const haloColor =
            pl.mutation === 'nebula'
              ? 'rgba(192, 132, 252, 0.46)'
              : pl.mutation === 'crystal'
                ? 'rgba(56, 189, 248, 0.44)'
                : 'rgba(250, 204, 21, 0.44)';
          ctx.fillStyle = haloColor;
          ctx.beginPath();
          ctx.arc(cx + sway, py + pSize * 0.48, pSize * 0.54 + Math.sin(tSec * 5) * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        const ok = drawSpriteCell(ctx, bundle, plant.sprite, cx - pSize * 0.5 + sway, py, pSize, pSize);
        if (!ok) {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(cx + sway, py + pSize * 0.5, pSize * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }

        if (pl.progress < SKYGARDEN_PROGRESS_MAX) {
          const bw = r * 1.05;
          const bx = cx - bw * 0.5;
          const by = cy + r * 0.62;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(bx, by, bw, 5);
          ctx.fillStyle = pl.watered ? '#38bdf8' : '#22c55e';
          ctx.fillRect(bx, by, bw * (pl.progress / SKYGARDEN_PROGRESS_MAX), 5);
        } else {
          const pulse = Math.sin(tSec * 6 + slotIdx) * 2;
          ctx.fillStyle = pl.mutation !== 'none' ? '#a855f7' : '#16a34a';
          ctx.beginPath();
          ctx.roundRect(cx - 26, py - 14 + pulse, 52, 16, 8);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(pl.mutation !== 'none' ? 'ĐỘT BIẾN!' : 'THU HOẠCH', cx, py - 2.5 + pulse);
        }

        if (pl.pest !== 'none') {
          const px = cx + Math.cos(tSec * 5 + slotIdx) * (r * 0.35);
          const ppy = py + 8 + Math.sin(tSec * 7 + slotIdx) * 4;
          ctx.fillStyle = pl.pest === 'crow' ? '#1e293b' : '#dc2626';
          ctx.beginPath();
          ctx.arc(px, ppy, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(pl.pest === 'crow' ? 'QUẠ' : 'SÂU', px, ppy + 3);
        }
      }
      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now / 1000;
      const { garden: g, activeTier: tier, selectedPlotIndex: selIdx, bursts: fxList } = latestRef.current;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Dynamic 3-Biome Sky Backdrop (T1-2 Meadow, T3-4 Sunset, T5-6 Cosmos)
      const tierSpec = SKYGARDEN_TIERS[tier] ?? SKYGARDEN_TIERS[0];
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, tierSpec.skyTop);
      grad.addColorStop(1, tierSpec.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const bundle = atlasRef.current;
      const biomeBackdrop =
        tierSpec.biome === 'cosmos'
          ? bundle.backdropCosmos ?? bundle.backdropMeadow
          : tierSpec.biome === 'sunset'
            ? bundle.backdropSunset ?? bundle.backdropMeadow
            : bundle.backdropMeadow;
      if (biomeBackdrop && biomeBackdrop.complete && biomeBackdrop.naturalWidth > 0) {
        ctx.save();
        ctx.globalAlpha = g.weather.id === 'meteor_shower' ? 0.65 : 0.88;
        ctx.drawImage(biomeBackdrop, 0, 0, w, h);
        ctx.restore();
      }
      if (g.weather.id === 'meteor_shower') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Flying Airship across upper sky
      const shipX = ((tSec * 24) % (w + 140)) - 70;
      const shipY = h * 0.11 + Math.sin(tSec * 1.8) * 6;
      drawSpriteCell(ctx, bundle, SKYGARDEN_PROP_SPRITES.airship, shipX, shipY, 66, 66);

      // 3. Painted Weather Badge in top-right sky corner
      const wSpec = SKYGARDEN_WEATHER_CATALOG[g.weather.id];
      const badgeW = 124;
      const badgeX = w - badgeW - 8;
      const badgeY = 8;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, 30, 15);
      ctx.fill();
      drawSpriteCell(ctx, bundle, getWeatherSprite(g.weather.id), badgeX + 4, badgeY + 2, 26, 26);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 10.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(wSpec?.nameVi ?? g.weather.nameVi, badgeX + 34, badgeY + 13);
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 9px sans-serif';
      ctx.fillText(wSpec?.buffHintVi ?? '', badgeX + 34, badgeY + 24);
      ctx.restore();

      // 4. Fluffy Cloud Terrace Island
      const islandW = w * 0.92;
      const islandH = h * 0.62;
      const okIsland = drawSpriteCell(
        ctx,
        bundle,
        SKYGARDEN_PROP_SPRITES.cloud_platform,
        (w - islandW) * 0.5,
        h * 0.36,
        islandW,
        islandH,
      );
      if (!okIsland) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.roundRect(w * 0.06, h * 0.44, w * 0.88, h * 0.48, 32);
        ctx.fill();
      }

      // 5. Patrolling Guardian Pet on upper edge of cloud island
      const activePet = g.activePetId ? PET_BY_ID[g.activePetId] : null;
      if (activePet) {
        const petX = w * 0.5 + Math.sin(tSec * 0.7) * (w * 0.28);
        const petY = h * 0.3 + Math.abs(Math.sin(tSec * 4.2)) * -7;
        drawSpriteCell(ctx, bundle, activePet.sprite, petX - 24, petY, 48, 48);
      }

      // 6. Render 8 plots of current tier
      const startPlot = tier * SKYGARDEN_PLOTS_PER_TIER;
      for (let slot = 0; slot < SKYGARDEN_PLOTS_PER_TIER; slot += 1) {
        const pl = g.plots[startPlot + slot];
        if (!pl) continue;
        drawPlot(pl, slot, w, h, tSec, pl.plotIndex === selIdx);
      }

      // 7. Weather particles
      ctx.save();
      for (const d of drops) {
        if (g.weather.id === 'rainy') {
          d.y = (d.y + dt * (0.75 + d.vy)) % 1;
          d.x = (d.x - dt * 0.14 + 1) % 1;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(d.x * w, d.y * h);
          ctx.lineTo(d.x * w - 4, d.y * h + 11);
          ctx.stroke();
        } else if (g.weather.id === 'meteor_shower') {
          d.y = (d.y + dt * (0.35 + d.vy * 1.4)) % 1;
          d.x = (d.x + dt * 0.45) % 1;
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(d.x * w, d.y * h);
          ctx.lineTo(d.x * w - 16, d.y * h - 10);
          ctx.stroke();
        } else if (g.weather.id === 'crystal_mist') {
          d.x = (d.x + dt * d.vx) % 1;
          const py = d.y * h + Math.sin(tSec * 2 + d.phase) * 6;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
          ctx.beginPath();
          ctx.arc(d.x * w, py, d.size + 1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          d.x = (d.x + dt * d.vx) % 1;
          const py = d.y * h * 0.45 + Math.sin(tSec * 1.8 + d.phase) * 8;
          ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
          ctx.beginPath();
          ctx.arc(d.x * w, py, d.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 8. Burst labels
      ctx.save();
      for (const b of fxList) {
        const age = (now - b.createdAt) / 1000;
        if (age < 0 || age > 1.2) continue;
        ctx.globalAlpha = Math.max(0, 1 - age / 1.2);
        ctx.font = '800 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(b.label, b.xNorm * w + 1, b.yNorm * h - age * 36 + 1);
        ctx.fillStyle = b.color;
        ctx.fillText(b.label, b.xNorm * w, b.yNorm * h - age * 36);
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleCanvasTap = (evt: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const startPlot = activeTier * SKYGARDEN_PLOTS_PER_TIER;
    let bestPlot = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let slot = 0; slot < SKYGARDEN_PLOTS_PER_TIER; slot += 1) {
      const { cx, cy, r } = getSlotCoords(slot, rect.width, rect.height);
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= r * 1.15 && dist < bestDist) {
        bestDist = dist;
        bestPlot = startPlot + slot;
      }
    }
    if (bestPlot >= 0) {
      onSelectPlot(bestPlot);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      className="sg-canvas"
      aria-label="Sân Vườn Mây 6 tầng"
      onClick={handleCanvasTap}
    />
  );
}
