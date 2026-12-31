import {
  CAMPAIGN_PROP_SPRITES,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_SHEET_META,
  SKYGARDEN_TIERS,
  SPECIAL_ICON_SPRITES,
} from './skygardenCatalog';
import type {
  SkygardenSpriteCoord,
  SkygardenSpriteSheetKey,
  SkygardenState,
  SkyThemeId,
} from './skygardenTypes';

export {
  drawActiveCloudAndDecors,
  drawGardenPlots,
  drawPetCrittersAndWeather,
} from './SkygardenCanvasPlotsLayer';

export interface AtlasBundle {
  backdrops: Record<SkyThemeId, HTMLImageElement | null>;
  sheets: Partial<Record<SkygardenSpriteSheetKey, HTMLImageElement | null>>;
}

export interface AmbientDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

export interface CritterState {
  x: number;
  y: number;
  phase: number;
  speed: number;
  color: string;
}

export interface PetRoamState {
  initialized?: boolean;
  x: number;
  y: number;
  tx: number;
  ty: number;
  facingLeft: boolean;
  pauseSec: number;
  hopPhase: number;
  moodTimer: number;
  moodIcon: 'heart' | 'alert' | 'star' | null;
}

export interface AirshipAnimState {
  launching: boolean;
  launchT: number;
  steamTimer: number;
}

export interface HitCircle {
  cx: number;
  cy: number;
  r: number;
}

export interface IslandMetrics {
  left: number;
  top: number;
  w: number;
  h: number;
  cx: number;
}

export const PLOT_LAYOUT_NORM: ReadonlyArray<{ x: number; y: number; scale: number }> = [
  { x: 0.26, y: 0.565, scale: 0.94 },
  { x: 0.42, y: 0.555, scale: 0.96 },
  { x: 0.58, y: 0.555, scale: 0.96 },
  { x: 0.74, y: 0.565, scale: 0.94 },
  { x: 0.28, y: 0.652, scale: 1.04 },
  { x: 0.43, y: 0.666, scale: 1.06 },
  { x: 0.57, y: 0.666, scale: 1.06 },
  { x: 0.72, y: 0.652, scale: 1.04 },
];

export const DECOR_PAD_NORM: ReadonlyArray<{ x: number; y: number }> = [
  { x: 0.3, y: 0.495 },
  { x: 0.5, y: 0.482 },
  { x: 0.7, y: 0.495 },
];

/** Shared cloud island bounds so platform, 8 plots, 3 decor pads, and roaming pets always align across portrait & landscape. */
export function getIslandMetrics(w: number, h: number, yOffset = 0): IslandMetrics {
  const isLandscape = w > h;
  const islandW = isLandscape ? Math.min(w * 0.76, 660) : Math.min(w * 0.9, 540);
  const islandH = h * 0.58;
  const left = (w - islandW) * 0.5;
  const top = h * 0.37 + yOffset;
  return { left, top, w: islandW, h: islandH, cx: w * 0.5 };
}

/** Staggered 2.5D plot layout anchored strictly inside the active cloud island grassy meadow. */
export function getPlotCoords(
  slotIdx: number,
  w: number,
  h: number,
  yOffset = 0,
): HitCircle {
  const island = getIslandMetrics(w, h, yOffset);
  const norm = PLOT_LAYOUT_NORM[slotIdx] ?? PLOT_LAYOUT_NORM[0];
  const cx = island.left + norm.x * island.w;
  const cy = h * norm.y + yOffset;
  const baseR = Math.min(island.w * 0.092, h * 0.072, 36);
  const r = baseR * norm.scale;
  return { cx, cy, r };
}

export function getDecorPadCoords(
  slotIdx: number,
  w: number,
  h: number,
  yOffset = 0,
): HitCircle {
  const island = getIslandMetrics(w, h, yOffset);
  const norm = DECOR_PAD_NORM[slotIdx] ?? DECOR_PAD_NORM[1];
  const cx = island.left + norm.x * island.w;
  const cy = h * norm.y + yOffset;
  const r = Math.min(island.w * 0.068, h * 0.048, 26);
  return { cx, cy, r };
}

export function getAirshipHitbox(w: number, h: number, yOffset = 0): HitCircle {
  return { cx: w * 0.76, cy: h * 0.22 + yOffset * 0.4, r: 36 };
}

export function getVisitorHitbox(w: number, h: number, yOffset = 0): HitCircle {
  return { cx: Math.max(70, w * 0.24), cy: h * 0.23 + yOffset * 0.4, r: 30 };
}

export function getBeanstalkUnlockHitbox(w: number, h: number): HitCircle {
  return { cx: Math.max(24, w * 0.068), cy: h * 0.22, r: 24 };
}

export function drawSpriteCell(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  coord: SkygardenSpriteCoord,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): boolean {
  const img = bundle.sheets[coord.sheet];
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const meta = SKYGARDEN_SHEET_META[coord.sheet];
  ctx.drawImage(
    img,
    coord.col * meta.cellW,
    coord.row * meta.cellH,
    meta.cellW,
    meta.cellH,
    dx,
    dy,
    dw,
    dh,
  );
  return true;
}

/** L0 + L1: 6 dynamic biome sky domes, parallax panoramas, celestials, far floating islands & clouds. */
export function drawSkyAndFarLayer(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  w: number,
  h: number,
  tierIndex: number,
  weatherId: string,
  tSec: number,
  cameraY: number,
  reducedMotion: boolean,
): void {
  const tierSpec = SKYGARDEN_TIERS[tierIndex] ?? SKYGARDEN_TIERS[0];
  const theme = tierSpec.skyTheme;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, tierSpec.skyTop);
  grad.addColorStop(1, tierSpec.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const img = bundle.backdrops[theme] ?? bundle.backdrops.daylight;
  if (img && img.complete && img.naturalWidth > 0) {
    const driftX = reducedMotion ? 0 : Math.sin(tSec * 0.12) * 14;
    const paraY = cameraY * 0.18;
    const scale = Math.max((w + 34) / img.naturalWidth, (h + 44) / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (w - dw) * 0.5 + driftX;
    const dy = (h - dh) * 0.5 + paraY;
    ctx.save();
    ctx.globalAlpha = weatherId === 'meteor_shower' ? 0.72 : 0.92;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  ctx.save();
  if (theme === 'daylight' || theme === 'sunset') {
    const beamAlpha = reducedMotion ? 0.08 : 0.07 + Math.sin(tSec * 0.8) * 0.03;
    ctx.fillStyle =
      theme === 'sunset'
        ? `rgba(254, 215, 170, ${beamAlpha.toFixed(3)})`
        : `rgba(254, 249, 195, ${beamAlpha.toFixed(3)})`;
    for (let i = 0; i < 3; i += 1) {
      const bx = w * (0.18 + i * 0.28);
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 54, 0);
      ctx.lineTo(bx - 42, h * 0.68);
      ctx.lineTo(bx - 96, h * 0.68);
      ctx.closePath();
      ctx.fill();
    }
  } else if (theme === 'aurora' || weatherId === 'aurora_storm') {
    for (let i = 0; i < 2; i += 1) {
      const ribbonY = h * (0.14 + i * 0.12);
      const rg = ctx.createLinearGradient(0, ribbonY - 26, w, ribbonY + 26);
      rg.addColorStop(0, 'rgba(52, 211, 153, 0)');
      rg.addColorStop(0.35, 'rgba(52, 211, 153, 0.22)');
      rg.addColorStop(0.65, 'rgba(167, 139, 250, 0.22)');
      rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, ribbonY);
      for (let x = 0; x <= w; x += 48) {
        const wave = reducedMotion ? 0 : Math.sin(x * 0.012 + tSec * 0.9 + i * 2) * 14;
        ctx.lineTo(x, ribbonY + wave);
      }
      ctx.lineTo(w, ribbonY + 40);
      ctx.lineTo(0, ribbonY + 40);
      ctx.closePath();
      ctx.fill();
    }
  } else if (theme === 'starlight' || weatherId === 'meteor_shower') {
    ctx.fillStyle = '#fef9c3';
    for (let i = 0; i < 22; i += 1) {
      const sx = ((i * 89 + 17) % 100) * 0.01 * w;
      const sy = ((i * 47 + 11) % 58) * 0.01 * h;
      const tw = reducedMotion ? 0.65 : 0.35 + Math.abs(Math.sin(tSec * 2.1 + i)) * 0.65;
      ctx.globalAlpha = tw;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 3 === 0 ? 1.9 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'storm') {
    const flash = !reducedMotion && Math.sin(tSec * 3.7) > 0.965 ? 0.16 : 0;
    if (flash > 0) {
      ctx.fillStyle = `rgba(186, 230, 253, ${flash})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  ctx.globalAlpha = theme === 'starlight' || theme === 'storm' ? 0.18 : 0.34;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 3; i += 1) {
    const speed = reducedMotion ? 0 : 7 + i * 3;
    const cx = ((i * 190 + tSec * speed) % (w + 180)) - 90;
    const cy = h * (0.17 + i * 0.09);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 56 + i * 12, 13 + i * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** L2: Multi-Cloud Vertical Tower neighbors (Floor N+1 belly top + Floor N-1 canopy bottom). */
export function drawTowerNeighbors(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  w: number,
  h: number,
  activeTier: number,
  unlockedTiers: number,
  yOffset: number,
): void {
  const islandW = w * 0.72;
  ctx.save();
  if (activeTier + 1 < SKYGARDEN_TIERS.length) {
    const nextUnlocked = activeTier + 1 < unlockedTiers;
    ctx.globalAlpha = nextUnlocked ? 0.62 : 0.3;
    drawSpriteCell(
      ctx,
      bundle,
      SKYGARDEN_PROP_SPRITES.cloud_platform,
      (w - islandW) * 0.5,
      -h * 0.16 + yOffset * 0.5,
      islandW,
      h * 0.25,
    );
  }
  if (activeTier > 0) {
    ctx.globalAlpha = 0.52;
    drawSpriteCell(
      ctx,
      bundle,
      SKYGARDEN_PROP_SPRITES.cloud_platform,
      (w - islandW) * 0.5,
      h * 0.87 + yOffset * 0.5,
      islandW,
      h * 0.24,
    );
  }
  ctx.restore();
}

/** L3: Living spiral Beanstalk vine trunk on left edge + sap motes + clickable unlock blossom. */
export function drawBeanstalkVine(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  w: number,
  h: number,
  tSec: number,
  canUnlockNext: boolean,
  reducedMotion: boolean,
): void {
  const baseX = Math.max(20, w * 0.064);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 14;
  ctx.beginPath();
  for (let y = 0; y <= h; y += 28) {
    const sway = Math.sin(y * 0.025 + (reducedMotion ? 0 : tSec * 1.1)) * 4;
    if (y === 0) ctx.moveTo(baseX + sway, y);
    else ctx.lineTo(baseX + sway, y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 8.5;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(187, 247, 208, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (let i = 0; i < 6; i += 1) {
    const ly = h * (0.14 + i * 0.14);
    const dir = i % 2 === 0 ? 1 : -1;
    const flap = reducedMotion ? 0 : Math.sin(tSec * 2 + i) * 0.12;
    ctx.save();
    ctx.translate(baseX + dir * 4, ly);
    ctx.rotate(dir * 0.45 + flap);
    ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(dir * 11, 0, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (!reducedMotion) {
    ctx.fillStyle = '#fef08a';
    for (let i = 0; i < 5; i += 1) {
      const sy = h - ((tSec * 36 + i * (h / 5)) % h);
      const sx = baseX + Math.sin(sy * 0.03 + i) * 5;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (canUnlockNext) {
    const hb = getBeanstalkUnlockHitbox(w, h);
    const pulse = reducedMotion ? 1 : 1 + Math.sin(tSec * 5) * 0.1;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.beginPath();
    ctx.arc(hb.cx, hb.cy, 22 * pulse, 0, Math.PI * 2);
    ctx.fill();
    drawSpriteCell(ctx, bundle, CAMPAIGN_PROP_SPRITES.beanstalk_node, hb.cx - 18, hb.cy - 18, 36, 36);
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.roundRect(hb.cx - 22, hb.cy + 14, 44, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 8.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MỞ TẦNG', hb.cx, hb.cy + 24);
  }
  ctx.restore();
}

/** L4: Animated Docking Airship (propellers, steam, cargo badge, launch) + Visitor Balloon. */
export function drawAirshipAndVisitor(
  ctx: CanvasRenderingContext2D,
  bundle: AtlasBundle,
  garden: SkygardenState,
  w: number,
  h: number,
  yOffset: number,
  tSec: number,
  airshipAnim: AirshipAnimState,
  isVisiting: boolean,
  reducedMotion: boolean,
): void {
  const airHb = getAirshipHitbox(w, h, yOffset);
  const bob = reducedMotion ? 0 : Math.sin(tSec * 1.8) * 4;
  let ax = airHb.cx;
  let ay = airHb.cy + bob;

  if (airshipAnim.launching) {
    const p = Math.min(1, airshipAnim.launchT / 2.2);
    if (p < 0.65) {
      const k = p / 0.65;
      ax += k * k * (w * 0.45);
      ay -= k * k * (h * 0.35);
    } else {
      const k = (p - 0.65) / 0.35;
      ax = airHb.cx - (1 - k) * 90;
      ay = airHb.cy - (1 - k) * 36;
    }
  }

  ctx.save();
  drawSpriteCell(ctx, bundle, CAMPAIGN_PROP_SPRITES.airship_pier, airHb.cx - 28, airHb.cy + 8, 58, 34);

  if (!reducedMotion) {
    for (let i = 0; i < 3; i += 1) {
      const ph = (tSec * 1.1 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(255, 255, 255, ${((1 - ph) * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(ax + 18 + ph * 14, ay - 12 - ph * 22, 3.5 + ph * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawSpriteCell(ctx, bundle, SKYGARDEN_PROP_SPRITES.airship, ax - 38, ay - 36, 76, 76);

  ctx.save();
  ctx.translate(ax + 28, ay + 3);
  ctx.rotate(reducedMotion ? 0 : tSec * 14);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(6, 0);
  ctx.moveTo(0, -6);
  ctx.lineTo(0, 6);
  ctx.stroke();
  ctx.restore();

  if (!isVisiting) {
    const done = garden.airship.crates.filter((c) => c.fulfilled).length;
    const total = garden.airship.crates.length || 3;
    const canFillAny = garden.airship.crates.some((c) => {
      if (c.fulfilled) return false;
      const have = c.itemKind === 'product' ? garden.products[c.itemId] ?? 0 : garden.crops[c.itemId] ?? 0;
      return have >= c.quantity;
    });
    ctx.fillStyle = canFillAny ? '#15803d' : 'rgba(20, 38, 62, 0.86)';
    ctx.strokeStyle = canFillAny ? '#86efac' : 'rgba(186, 236, 255, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(ax - 22, ay + 24, 44, 17, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${done}/${total}`, ax, ay + 36);
  }

  if (!isVisiting) {
    const visHb = getVisitorHitbox(w, h, yOffset);
    const vbob = reducedMotion ? 0 : Math.sin(tSec * 1.4 + 1.1) * 5;
    drawSpriteCell(
      ctx,
      bundle,
      SPECIAL_ICON_SPRITES.icon_visitor_balloon,
      visHb.cx - 26,
      visHb.cy - 28 + vbob,
      52,
      52,
    );
    ctx.fillStyle = 'rgba(190, 24, 93, 0.88)';
    ctx.strokeStyle = '#fbcfe8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(visHb.cx - 25, visHb.cy + 20 + vbob, 50, 15, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 8.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ƯU ĐÃI', visHb.cx, visHb.cy + 30.5 + vbob);
  }
  ctx.restore();
}
