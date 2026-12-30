import { resolveGunnyAssetUrl } from './gunnyCatalog';
import type { GunnyTerrain } from './gunnyTerrain';
import {
  GUNNY_TERRAIN_THEMES,
  getOrBakeTerrainTextures,
  type TerrainVisualTheme,
} from './gunnyTerrainTextures';
import { GUNNY_WORLD } from './gunnyTypes';

interface TerrainScratchBuffers {
  gridMaskCanvas: HTMLCanvasElement;
  foreLayerCanvas: HTMLCanvasElement;
  bedLayerCanvas: HTMLCanvasElement;
  scorchMaskCanvas: HTMLCanvasElement;
}

let scratchBuffers: TerrainScratchBuffers | null = null;

function getScratchBuffers(gridW: number, gridH: number): TerrainScratchBuffers | null {
  if (typeof document === 'undefined') return null;
  const w = GUNNY_WORLD.WIDTH;
  const h = GUNNY_WORLD.HEIGHT;
  if (!scratchBuffers) {
    const mk = (cw: number, ch: number) => {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      return c;
    };
    scratchBuffers = {
      gridMaskCanvas: mk(gridW, gridH),
      foreLayerCanvas: mk(w, h),
      bedLayerCanvas: mk(w, h),
      scorchMaskCanvas: mk(gridW, gridH),
    };
  }
  if (scratchBuffers.gridMaskCanvas.width !== gridW || scratchBuffers.gridMaskCanvas.height !== gridH) {
    scratchBuffers.gridMaskCanvas.width = gridW;
    scratchBuffers.gridMaskCanvas.height = gridH;
    scratchBuffers.scorchMaskCanvas.width = gridW;
    scratchBuffers.scorchMaskCanvas.height = gridH;
  }
  return scratchBuffers;
}

function isBitAt(arr: Uint8Array, rowBytes: number, w: number, h: number, gx: number, gy: number): boolean {
  if (gx < 0 || gx >= w || gy < 0 || gy >= h) return false;
  return (arr[gy * rowBytes + (gx >> 3)] & (1 << (7 - (gx & 7)))) !== 0;
}

function hash01(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function paintBitmaskToGridCanvas(
  maskCanvas: HTMLCanvasElement,
  bits: Uint8Array,
  gridW: number,
  gridH: number,
): boolean {
  const ctx = maskCanvas.getContext('2d');
  if (!ctx) return false;
  const img = ctx.createImageData(gridW, gridH);
  const data = img.data;
  const rowBytes = gridW >> 3;

  for (let gy = 0; gy < gridH; gy += 1) {
    const rowOff = gy * rowBytes;
    const pxRow = gy * gridW;
    for (let bx = 0; bx < rowBytes; bx += 1) {
      const byte = bits[rowOff + bx];
      if (byte === 0) continue;
      const baseGx = bx << 3;
      for (let bit = 0; bit < 8; bit += 1) {
        if ((byte & (1 << (7 - bit))) !== 0) {
          const idx = (pxRow + baseGx + bit) * 4;
          data[idx] = 255;
          data[idx + 1] = 255;
          data[idx + 2] = 255;
          data[idx + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return true;
}

function paintScorchOverlay(
  foreCtx: CanvasRenderingContext2D,
  scorchCanvas: HTMLCanvasElement,
  terrain: GunnyTerrain,
  baseTerrain: GunnyTerrain,
  theme: TerrainVisualTheme,
): void {
  const sCtx = scorchCanvas.getContext('2d');
  if (!sCtx) return;
  const gridW = terrain.gridW;
  const gridH = terrain.gridH;
  const rowBytes = gridW >> 3;

  // Quick check: did ANY crater carve pixels? If fore === baseTerrain.fore, skip scorch pass!
  let anyCarved = false;
  for (let i = 0; i < terrain.fore.length; i += 1) {
    if ((baseTerrain.fore[i] & ~terrain.fore[i]) !== 0) {
      anyCarved = true;
      break;
    }
  }
  if (!anyCarved) return;

  const img = sCtx.createImageData(gridW, gridH);
  const data = img.data;
  const wasCarved = (gx: number, gy: number) =>
    isBitAt(baseTerrain.fore, rowBytes, gridW, gridH, gx, gy) &&
    !isBitAt(terrain.fore, rowBytes, gridW, gridH, gx, gy);

  for (let gy = 0; gy < gridH; gy += 1) {
    const rowOff = gy * rowBytes;
    for (let bx = 0; bx < rowBytes; bx += 1) {
      const byte = terrain.fore[rowOff + bx];
      if (byte === 0) continue;
      const baseGx = bx << 3;
      for (let bit = 0; bit < 8; bit += 1) {
        if ((byte & (1 << (7 - bit))) === 0) continue;
        const gx = baseGx + bit;
        const near1 =
          wasCarved(gx, gy - 2) ||
          wasCarved(gx, gy + 2) ||
          wasCarved(gx - 2, gy) ||
          wasCarved(gx + 2, gy) ||
          wasCarved(gx - 2, gy - 2) ||
          wasCarved(gx + 2, gy - 2) ||
          wasCarved(gx - 2, gy + 2) ||
          wasCarved(gx + 2, gy + 2);
        const near2 =
          !near1 &&
          (wasCarved(gx, gy - 5) ||
            wasCarved(gx, gy + 5) ||
            wasCarved(gx - 5, gy) ||
            wasCarved(gx + 5, gy) ||
            wasCarved(gx - 4, gy - 4) ||
            wasCarved(gx + 4, gy - 4) ||
            wasCarved(gx - 4, gy + 4) ||
            wasCarved(gx + 4, gy + 4));
        if (!near1 && !near2) continue;

        const idx = (gy * gridW + gx) * 4;
        if (near1) {
          // Deep charred soot + jagged blasted stone rim
          data[idx] = theme.hasMagmaVeins ? 48 : 22;
          data[idx + 1] = theme.hasMagmaVeins ? 18 : 14;
          data[idx + 2] = theme.hasIcicles ? 48 : 10;
          data[idx + 3] = 220;
        } else {
          // Outer blast-heat transition halo
          data[idx] = theme.hasMagmaVeins ? 180 : 62;
          data[idx + 1] = theme.hasMagmaVeins ? 56 : 32;
          data[idx + 2] = theme.hasIcicles ? 98 : 18;
          data[idx + 3] = 128;
        }
      }
    }
  }
  sCtx.putImageData(img, 0, 0);

  foreCtx.save();
  foreCtx.globalCompositeOperation = 'source-atop';
  foreCtx.imageSmoothingEnabled = true;
  foreCtx.drawImage(scorchCanvas, 0, 0, GUNNY_WORLD.WIDTH, GUNNY_WORLD.HEIGHT);
  foreCtx.restore();
}

interface ContourPoint {
  x: number;
  y: number;
}

/** Traces smooth continuous surface runs across the intact top edge of destructible terrain. */
function collectIntactTopRuns(terrain: GunnyTerrain, baseTerrain: GunnyTerrain): ContourPoint[][] {
  const gridW = terrain.gridW;
  const gridH = terrain.gridH;
  const rowBytes = gridW >> 3;
  const cell = terrain.cellSize;
  const runs: ContourPoint[][] = [];

  // Scan top-most solid fore cell for every vertical transition (handles multi-tier islands too!)
  const activeRunByY = new Map<number, ContourPoint[]>();

  for (let gx = 0; gx < gridW; gx += 2) {
    const foundYs: number[] = [];
    for (let gy = 1; gy < gridH - 1; gy += 1) {
      const solid = isBitAt(terrain.fore, rowBytes, gridW, gridH, gx, gy);
      if (!solid) continue;
      const aboveFore = isBitAt(terrain.fore, rowBytes, gridW, gridH, gx, gy - 1);
      const aboveBed = isBitAt(terrain.bedrock, rowBytes, gridW, gridH, gx, gy - 1);
      if (aboveFore || aboveBed) continue;

      // Skip freshly blasted crater interiors (where base terrain WAS solid just above!)
      const carvedAbove =
        isBitAt(baseTerrain.fore, rowBytes, gridW, gridH, gx, gy - 1) ||
        isBitAt(baseTerrain.fore, rowBytes, gridW, gridH, gx, gy - 2);
      if (carvedAbove) continue;
      foundYs.push(gy);
    }

    const nextActive = new Map<number, ContourPoint[]>();
    for (const gy of foundYs) {
      let matchedKey: number | null = null;
      let bestDist = 7;
      for (const prevY of activeRunByY.keys()) {
        const d = Math.abs(prevY - gy);
        if (d < bestDist) {
          bestDist = d;
          matchedKey = prevY;
        }
      }
      const pt: ContourPoint = { x: gx * cell + 1, y: gy * cell };
      if (matchedKey !== null) {
        const run = activeRunByY.get(matchedKey)!;
        activeRunByY.delete(matchedKey);
        run.push(pt);
        nextActive.set(gy, run);
      } else {
        const fresh: ContourPoint[] = [pt];
        runs.push(fresh);
        nextActive.set(gy, fresh);
      }
    }
    activeRunByY.clear();
    for (const [k, v] of nextActive) activeRunByY.set(k, v);
  }

  // Smooth each run gently with a 3-point moving average to remove any 2px grid stair-steps!
  return runs
    .filter((r) => r.length >= 3)
    .map((run) =>
      run.map((pt, i) => {
        if (i === 0 || i === run.length - 1) return pt;
        return {
          x: pt.x,
          y: (run[i - 1].y + pt.y * 2 + run[i + 1].y) * 0.25,
        };
      }),
    );
}

/** Traces continuous underside overhang edges for rocky cliff bevel & icicle/root accents. */
function collectUndersideRuns(terrain: GunnyTerrain): ContourPoint[][] {
  const gridW = terrain.gridW;
  const gridH = terrain.gridH;
  const rowBytes = gridW >> 3;
  const cell = terrain.cellSize;
  const runs: ContourPoint[][] = [];
  const activeRunByY = new Map<number, ContourPoint[]>();

  for (let gx = 0; gx < gridW; gx += 3) {
    const foundYs: number[] = [];
    for (let gy = 2; gy < gridH - 2; gy += 1) {
      const solid =
        isBitAt(terrain.fore, rowBytes, gridW, gridH, gx, gy) ||
        isBitAt(terrain.bedrock, rowBytes, gridW, gridH, gx, gy);
      if (!solid) continue;
      const belowSolid =
        isBitAt(terrain.fore, rowBytes, gridW, gridH, gx, gy + 1) ||
        isBitAt(terrain.bedrock, rowBytes, gridW, gridH, gx, gy + 1);
      if (!belowSolid) foundYs.push(gy);
    }

    const nextActive = new Map<number, ContourPoint[]>();
    for (const gy of foundYs) {
      let matchedKey: number | null = null;
      let bestDist = 9;
      for (const prevY of activeRunByY.keys()) {
        const d = Math.abs(prevY - gy);
        if (d < bestDist) {
          bestDist = d;
          matchedKey = prevY;
        }
      }
      const pt: ContourPoint = { x: gx * cell + 1, y: gy * cell + cell };
      if (matchedKey !== null) {
        const run = activeRunByY.get(matchedKey)!;
        activeRunByY.delete(matchedKey);
        run.push(pt);
        nextActive.set(gy, run);
      } else {
        const fresh: ContourPoint[] = [pt];
        runs.push(fresh);
        nextActive.set(gy, fresh);
      }
    }
    activeRunByY.clear();
    for (const [k, v] of nextActive) activeRunByY.set(k, v);
  }

  return runs
    .filter((r) => r.length >= 3)
    .map((run) =>
      run.map((pt, i) => {
        if (i === 0 || i === run.length - 1) return pt;
        return { x: pt.x, y: (run[i - 1].y + pt.y * 2 + run[i + 1].y) * 0.25 };
      }),
    );
}

function paintOrganicTopCrust(
  ctx: CanvasRenderingContext2D,
  runs: ContourPoint[][],
  theme: TerrainVisualTheme,
): void {
  if (runs.length === 0) return;

  for (const run of runs) {
    // 1. Soft dark cast lip shadow onto soil right beneath the overhanging crust
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(run[0].x, run[0].y + 11);
    for (let i = 1; i < run.length; i += 1) {
      const wave = Math.sin(run[i].x * 0.065) * 3.5 + Math.cos(run[i].x * 0.14) * 2;
      ctx.lineTo(run[i].x, run[i].y + 16 + wave);
    }
    ctx.strokeStyle = theme.crustShadow;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // 2. Thick multi-tone organic crust body (14-20px) with scalloped overhanging tufts
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(run[0].x - 2, run[0].y - 1);
    for (let i = 1; i < run.length; i += 1) {
      ctx.lineTo(run[i].x, run[i].y - 1);
    }
    ctx.lineTo(run[run.length - 1].x + 2, run[run.length - 1].y + 13);
    for (let i = run.length - 1; i >= 0; i -= 1) {
      const pt = run[i];
      const tuft =
        13.5 +
        Math.sin(pt.x * 0.075) * 3.6 +
        Math.sin(pt.x * 0.19 + 1.2) * 2.2;
      ctx.lineTo(pt.x, pt.y + tuft);
    }
    ctx.closePath();

    const minY = Math.min(...run.map((p) => p.y));
    const crustGrad = ctx.createLinearGradient(0, minY - 2, 0, minY + 24);
    crustGrad.addColorStop(0, theme.crustTopRim);
    crustGrad.addColorStop(0.32, theme.crustMidHex);
    crustGrad.addColorStop(1, theme.crustDeepHex);
    ctx.fillStyle = crustGrad;
    ctx.fill();
    ctx.restore();

    // 3. Sunlit top contour rim highlight (eliminating flat edge!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(run[0].x, run[0].y);
    for (let i = 1; i < run.length; i += 1) {
      ctx.lineTo(run[i].x, run[i].y);
    }
    ctx.strokeStyle = theme.crustTopRim;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // 4. Hand-painted surface accents: grass blades, tiny flowers, snow puffs, or roots
    for (let i = 1; i < run.length - 1; i += 2) {
      const pt = run[i];
      const r = hash01(Math.round(pt.x), Math.round(pt.y));

      if (theme.hasGrassBlades) {
        // Curved lush blades peeking above crust
        const lean = (r - 0.5) * 8;
        const bladeH = 5 + r * 6;
        ctx.strokeStyle = r > 0.45 ? theme.crustTopRim : theme.crustMidHex;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y + 1);
        if (typeof ctx.quadraticCurveTo === 'function') {
          ctx.quadraticCurveTo(pt.x + lean * 0.5, pt.y - bladeH * 0.6, pt.x + lean, pt.y - bladeH);
        } else {
          ctx.lineTo(pt.x + lean, pt.y - bladeH);
        }
        ctx.stroke();

        // Tiny scattered meadow wildflower blossoms
        if (r > 0.82) {
          const dotCol = theme.accentDotColors[Math.floor(r * 19) % theme.accentDotColors.length];
          ctx.fillStyle = dotCol;
          ctx.beginPath();
          ctx.arc(pt.x + lean * 0.4, pt.y + 3, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (theme.hasIcicles) {
        // Sparkling snow crest glints
        if (r > 0.62) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 1, 5 + r * 5, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (r > 0.72) {
        // Desert pebbles / volcanic embers & obsidian chips along crust
        ctx.fillStyle = theme.accentDotColors[Math.floor(r * 13) % theme.accentDotColors.length];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + 4, 2 + r * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dangling fine earthen roots right below soil crust on forest/gulu maps
      if (theme.hasRoots && r > 0.84) {
        ctx.strokeStyle = theme.rootColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y + 14);
        if (typeof ctx.quadraticCurveTo === 'function') {
          ctx.quadraticCurveTo(pt.x + (r - 0.9) * 28, pt.y + 24, pt.x + (r - 0.88) * 18, pt.y + 34);
        } else {
          ctx.lineTo(pt.x + (r - 0.88) * 18, pt.y + 34);
        }
        ctx.stroke();
      }
    }
  }
}

function paintUndersideBevelAndAccents(
  ctx: CanvasRenderingContext2D,
  runs: ContourPoint[][],
  theme: TerrainVisualTheme,
): void {
  for (const run of runs) {
    // Crisp dark rocky cliff overhang bevel border
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(run[0].x, run[0].y - 1);
    for (let i = 1; i < run.length; i += 1) {
      ctx.lineTo(run[i].x, run[i].y - 1);
    }
    ctx.strokeStyle = theme.undersideShadow;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = theme.undersideRim;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();

    // Hanging glacial icicles along cliff undersides on Icepeak!
    if (theme.hasIcicles) {
      ctx.save();
      for (let i = 1; i < run.length - 1; i += 3) {
        const pt = run[i];
        const r = hash01(Math.round(pt.x), Math.round(pt.y) + 77);
        if (r < 0.35) continue;
        const icicleLen = 10 + r * 20;
        const halfW = 3 + r * 3.5;
        ctx.beginPath();
        ctx.moveTo(pt.x - halfW, pt.y - 2);
        ctx.lineTo(pt.x + halfW, pt.y - 2);
        ctx.lineTo(pt.x + (r - 0.5) * 2, pt.y + icicleLen);
        ctx.closePath();
        ctx.fillStyle = 'rgba(186, 230, 253, 0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

interface BedrockRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Finds connected rectangular bounds of indestructible bedrock masonry foundations. */
function findBedrockRects(terrain: GunnyTerrain): BedrockRect[] {
  const gridW = terrain.gridW;
  const gridH = terrain.gridH;
  const rowBytes = gridW >> 3;
  const cell = terrain.cellSize;
  const rects: BedrockRect[] = [];

  // Scan horizontal column spans where bedrock exists to detect separate island foundations
  let inSpan = false;
  let spanGx0 = 0;
  let minGy: number = gridH;
  let maxGy: number = 0;

  for (let gx = 0; gx <= gridW; gx += 1) {
    let colMin = -1;
    let colMax = -1;
    if (gx < gridW) {
      for (let gy = 0; gy < gridH; gy += 1) {
        if (isBitAt(terrain.bedrock, rowBytes, gridW, gridH, gx, gy)) {
          if (colMin < 0) colMin = gy;
          colMax = gy;
        }
      }
    }
    if (colMin >= 0) {
      if (!inSpan) {
        inSpan = true;
        spanGx0 = gx;
        minGy = colMin;
        maxGy = colMax;
      } else {
        if (colMin < minGy) minGy = colMin;
        if (colMax > maxGy) maxGy = colMax;
      }
    } else if (inSpan) {
      rects.push({
        x0: spanGx0 * cell,
        y0: minGy * cell,
        x1: gx * cell,
        y1: (maxGy + 1) * cell,
      });
      inSpan = false;
    }
  }
  return rects;
}

/** Paints stepped/beveled fortress granite capstone trim & rivets around bedrock foundations. */
function paintBedrockFortressTrim(
  ctx: CanvasRenderingContext2D,
  rects: BedrockRect[],
  theme: TerrainVisualTheme,
): void {
  for (const r of rects) {
    const rw = r.x1 - r.x0;
    const rh = r.y1 - r.y0;
    if (rw < 8 || rh < 8) continue;

    ctx.save();
    // 1. Soft embedded soil-to-stone shadow around perimeter so masonry sits INSIDE the cliff
    ctx.strokeStyle = 'rgba(10, 7, 5, 0.56)';
    ctx.lineWidth = 7;
    ctx.strokeRect(r.x0 + 2, r.y0 + 2, rw - 4, rh - 4);

    // 2. Stepped granite capstone trim bar across top edge of foundation
    const capH = Math.min(14, rh * 0.22);
    const capGrad = ctx.createLinearGradient(r.x0, r.y0, r.x0, r.y0 + capH);
    capGrad.addColorStop(0, theme.bedrockCapTop);
    capGrad.addColorStop(1, theme.bedrockCapSide);
    ctx.fillStyle = capGrad;
    ctx.fillRect(r.x0 + 2, r.y0 + 1, rw - 4, capH);

    // Top sunlit stone rim + underside shadow below capstone
    ctx.fillStyle = theme.bedrockHighlight;
    ctx.fillRect(r.x0 + 2, r.y0 + 1, rw - 4, 2.5);
    ctx.fillStyle = theme.bedrockShadow;
    ctx.fillRect(r.x0 + 2, r.y0 + capH, rw - 4, 3);

    // Segmented ashlar capstone joints + forged iron rivets
    const step = 48;
    for (let sx = r.x0 + step; sx < r.x1 - 12; sx += step) {
      ctx.fillStyle = theme.bedrockMortar;
      ctx.fillRect(sx, r.y0 + 1, 2.5, capH);
      ctx.fillStyle = theme.bedrockHighlight;
      ctx.fillRect(sx + 2.5, r.y0 + 2, 1.5, capH - 2);
    }
    for (let rx = r.x0 + 16; rx < r.x1 - 12; rx += 32) {
      ctx.fillStyle = theme.rivetColor;
      ctx.beginPath();
      ctx.arc(rx, r.y0 + capH * 0.55, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.rivetHighlight;
      ctx.beginPath();
      ctx.arc(rx - 0.7, r.y0 + capH * 0.55 - 0.7, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Side beveled iron-granite pillar trim
    ctx.strokeStyle = theme.bedrockCapSide;
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x0 + 2, r.y0 + 2, rw - 4, rh - 4);
    ctx.restore();
  }
}

/**
 * Paints AAA hand-painted multi-strata destructible terrain, reinforced ancient fortress granite
 * bedrock, lush organic surface crust, cliff underside bevels, and scorched blast rims into the
 * full-resolution (1600x900) offscreen canvas while keeping GunnyTerrain collision 100% untouched.
 */
export function paintTerrainToOffscreen(
  canvas: HTMLCanvasElement,
  terrain: GunnyTerrain,
  baseTerrain: GunnyTerrain,
): void {
  const w = GUNNY_WORLD.WIDTH;
  const h = GUNNY_WORLD.HEIGHT;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const textures = getOrBakeTerrainTextures(terrain.mapId);
  const scratch = getScratchBuffers(terrain.gridW, terrain.gridH);
  if (!textures || !scratch) return;

  const theme = GUNNY_TERRAIN_THEMES[terrain.mapId] ?? GUNNY_TERRAIN_THEMES.bridge;
  ctx.clearRect(0, 0, w, h);

  // 1. Destructible terrain (`fore`) masked smoothly onto pre-baked multi-strata soil texture
  const foreCtx = scratch.foreLayerCanvas.getContext('2d');
  if (foreCtx && paintBitmaskToGridCanvas(scratch.gridMaskCanvas, terrain.fore, terrain.gridW, terrain.gridH)) {
    foreCtx.globalCompositeOperation = 'source-over';
    foreCtx.clearRect(0, 0, w, h);
    foreCtx.imageSmoothingEnabled = true;
    foreCtx.drawImage(scratch.gridMaskCanvas, 0, 0, w, h);

    foreCtx.globalCompositeOperation = 'source-in';
    foreCtx.drawImage(textures.soilCanvas, 0, 0, w, h);

    // Dynamic charred blast-scorch rim along newly carved crater interiors
    paintScorchOverlay(foreCtx, scratch.scorchMaskCanvas, terrain, baseTerrain, theme);

    foreCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(scratch.foreLayerCanvas, 0, 0, w, h);
  }

  // 2. Indestructible Bedrock (`bedrock`) masked onto Fortress Granite Masonry + beveled stone cap
  const bedCtx = scratch.bedLayerCanvas.getContext('2d');
  if (
    bedCtx &&
    paintBitmaskToGridCanvas(scratch.gridMaskCanvas, terrain.bedrock, terrain.gridW, terrain.gridH)
  ) {
    bedCtx.globalCompositeOperation = 'source-over';
    bedCtx.clearRect(0, 0, w, h);
    bedCtx.imageSmoothingEnabled = true;
    bedCtx.drawImage(scratch.gridMaskCanvas, 0, 0, w, h);

    bedCtx.globalCompositeOperation = 'source-in';
    bedCtx.drawImage(textures.bedrockCanvas, 0, 0, w, h);

    bedCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(scratch.bedLayerCanvas, 0, 0, w, h);

    const bedrockRects = findBedrockRects(terrain);
    paintBedrockFortressTrim(ctx, bedrockRects, theme);
  }

  // 3. Underside rocky cliff bevel border + hanging icicles
  const undersideRuns = collectUndersideRuns(terrain);
  paintUndersideBevelAndAccents(ctx, undersideRuns, theme);

  // 4. Lush multi-tone organic surface crust (14-20px), cast lip shadow, grass blades & roots
  const topRuns = collectIntactTopRuns(terrain, baseTerrain);
  paintOrganicTopCrust(ctx, topRuns, theme);
}

const IMAGE_CACHE = new Map<string, HTMLImageElement | null>();

export function getCachedGunnyImage(fileName: string): HTMLImageElement | null {
  const cached = IMAGE_CACHE.get(fileName);
  if (cached !== undefined) return cached;
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  IMAGE_CACHE.set(fileName, null);
  img.onload = () => {
    IMAGE_CACHE.set(fileName, img);
  };
  img.onerror = () => {
    IMAGE_CACHE.set(fileName, null);
  };
  img.src = resolveGunnyAssetUrl(fileName);
  return null;
}
