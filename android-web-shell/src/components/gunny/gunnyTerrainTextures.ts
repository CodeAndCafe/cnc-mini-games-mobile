import { GUNNY_WORLD, type MapId } from './gunnyTypes';

export interface TerrainVisualTheme {
  id: MapId;
  soilStops: readonly [string, string, string, string];
  strataColors: readonly [string, string, string, string];
  pebbleColors: readonly [string, string, string];
  pebbleHighlight: string;
  crackColor: string;
  rootColor: string;
  crustTopRim: string;
  crustMidHex: string;
  crustDeepHex: string;
  crustShadow: string;
  accentDotColors: readonly string[];
  undersideRim: string;
  undersideShadow: string;
  scorchOuter: string;
  scorchInner: string;
  bedrockBase: string;
  bedrockBlocks: readonly [string, string, string, string];
  bedrockMortar: string;
  bedrockHighlight: string;
  bedrockShadow: string;
  bedrockCapTop: string;
  bedrockCapSide: string;
  rivetColor: string;
  rivetHighlight: string;
  atmosphereMistTop: string;
  atmosphereMistBottom: string;
  hasBridgePlanks?: boolean;
  hasMagmaVeins?: boolean;
  hasIcicles?: boolean;
  hasGrassBlades?: boolean;
  hasRoots?: boolean;
  hasFossils?: boolean;
}

/** 5 bespoke AAA hand-painted Gunny arena terrain palettes (legacy amber excluded). */
export const GUNNY_TERRAIN_THEMES: Record<MapId, TerrainVisualTheme> = {
  bridge: {
    id: 'bridge',
    soilStops: ['#9c5a2c', '#7c411d', '#5c2d13', '#3b1c0b'],
    strataColors: ['#8c4d24', '#6d3718', '#4f2610', '#a96836'],
    pebbleColors: ['#9ca3af', '#78716c', '#a8a29e'],
    pebbleHighlight: 'rgba(254, 243, 199, 0.42)',
    crackColor: 'rgba(34, 15, 6, 0.52)',
    rootColor: '#5c3419',
    crustTopRim: '#bef264',
    crustMidHex: '#4d9a2a',
    crustDeepHex: '#256019',
    crustShadow: 'rgba(24, 12, 5, 0.48)',
    accentDotColors: ['#fde047', '#fef9c3', '#f472b6', '#ffffff'],
    undersideRim: '#241107',
    undersideShadow: 'rgba(12, 6, 3, 0.58)',
    scorchOuter: 'rgba(20, 14, 10, 0.84)',
    scorchInner: 'rgba(72, 34, 16, 0.58)',
    bedrockBase: '#2d333b',
    bedrockBlocks: ['#3b424d', '#333a44', '#444c57', '#2f3640'],
    bedrockMortar: '#161b22',
    bedrockHighlight: 'rgba(226, 232, 240, 0.28)',
    bedrockShadow: 'rgba(9, 13, 18, 0.55)',
    bedrockCapTop: '#64748b',
    bedrockCapSide: '#334155',
    rivetColor: '#1e293b',
    rivetHighlight: '#cbd5e1',
    atmosphereMistTop: 'rgba(186, 230, 253, 0.0)',
    atmosphereMistBottom: 'rgba(15, 42, 36, 0.36)',
    hasBridgePlanks: true,
    hasGrassBlades: true,
    hasRoots: true,
  },
  gulu: {
    id: 'gulu',
    soilStops: ['#a46131', '#824620', '#5e3116', '#3c1f0e'],
    strataColors: ['#915328', '#733c1b', '#552b13', '#b3723d'],
    pebbleColors: ['#a8a29e', '#857d75', '#d6d3d1'],
    pebbleHighlight: 'rgba(255, 251, 235, 0.4)',
    crackColor: 'rgba(38, 18, 8, 0.48)',
    rootColor: '#63371b',
    crustTopRim: '#bef264',
    crustMidHex: '#65a30d',
    crustDeepHex: '#365314',
    crustShadow: 'rgba(28, 14, 6, 0.46)',
    accentDotColors: ['#fde047', '#fb923c', '#ffffff'],
    undersideRim: '#261308',
    undersideShadow: 'rgba(15, 7, 3, 0.56)',
    scorchOuter: 'rgba(22, 15, 11, 0.84)',
    scorchInner: 'rgba(82, 38, 18, 0.56)',
    bedrockBase: '#3c3834',
    bedrockBlocks: ['#524c46', '#46413b', '#5c554d', '#3e3934'],
    bedrockMortar: '#1f1c19',
    bedrockHighlight: 'rgba(245, 240, 230, 0.26)',
    bedrockShadow: 'rgba(15, 12, 9, 0.56)',
    bedrockCapTop: '#78716c',
    bedrockCapSide: '#44403c',
    rivetColor: '#292524',
    rivetHighlight: '#d6d3d1',
    atmosphereMistTop: 'rgba(254, 243, 199, 0.0)',
    atmosphereMistBottom: 'rgba(42, 26, 12, 0.34)',
    hasGrassBlades: true,
    hasRoots: true,
  },
  antcave: {
    id: 'antcave',
    soilStops: ['#d98a42', '#b96429', '#8e4219', '#5a260d'],
    strataColors: ['#c87433', '#a34f20', '#7c3614', '#e39e56'],
    pebbleColors: ['#e7ccb0', '#c29267', '#a16b44'],
    pebbleHighlight: 'rgba(254, 249, 195, 0.45)',
    crackColor: 'rgba(67, 20, 7, 0.5)',
    rootColor: '#7c2d12',
    crustTopRim: '#fde047',
    crustMidHex: '#d97706',
    crustDeepHex: '#92400e',
    crustShadow: 'rgba(69, 26, 3, 0.44)',
    accentDotColors: ['#fef08a', '#fed7aa', '#b45309'],
    undersideRim: '#3f1908',
    undersideShadow: 'rgba(28, 10, 3, 0.58)',
    scorchOuter: 'rgba(28, 14, 8, 0.85)',
    scorchInner: 'rgba(104, 42, 16, 0.56)',
    bedrockBase: '#4a3529',
    bedrockBlocks: ['#634736', '#563c2d', '#70513e', '#4c3528'],
    bedrockMortar: '#261810',
    bedrockHighlight: 'rgba(253, 230, 138, 0.25)',
    bedrockShadow: 'rgba(20, 10, 5, 0.56)',
    bedrockCapTop: '#9a6b48',
    bedrockCapSide: '#5c3c26',
    rivetColor: '#3b2416',
    rivetHighlight: '#e7ccb0',
    atmosphereMistTop: 'rgba(253, 186, 116, 0.0)',
    atmosphereMistBottom: 'rgba(67, 20, 7, 0.36)',
    hasFossils: true,
  },
  icepeak: {
    id: 'icepeak',
    soilStops: ['#67c6eb', '#2a85b8', '#155482', '#0b2d4d'],
    strataColors: ['#46a8d6', '#1e6e9e', '#11416b', '#8cdbf7'],
    pebbleColors: ['#bae6fd', '#7dd3fc', '#38bdf8'],
    pebbleHighlight: 'rgba(248, 250, 252, 0.6)',
    crackColor: 'rgba(224, 242, 254, 0.45)',
    rootColor: '#38bdf8',
    crustTopRim: '#f8fafc',
    crustMidHex: '#e0f2fe',
    crustDeepHex: '#7dd3fc',
    crustShadow: 'rgba(12, 54, 88, 0.42)',
    accentDotColors: ['#ffffff', '#bae6fd', '#e0f2fe'],
    undersideRim: '#082038',
    undersideShadow: 'rgba(4, 16, 32, 0.56)',
    scorchOuter: 'rgba(12, 28, 46, 0.8)',
    scorchInner: 'rgba(30, 76, 114, 0.56)',
    bedrockBase: '#243547',
    bedrockBlocks: ['#344a61', '#2b3e52', '#3d5670', '#25374a'],
    bedrockMortar: '#101b26',
    bedrockHighlight: 'rgba(224, 242, 254, 0.34)',
    bedrockShadow: 'rgba(6, 14, 24, 0.58)',
    bedrockCapTop: '#6485a3',
    bedrockCapSide: '#2c445c',
    rivetColor: '#172536',
    rivetHighlight: '#bae6fd',
    atmosphereMistTop: 'rgba(224, 242, 254, 0.0)',
    atmosphereMistBottom: 'rgba(8, 30, 56, 0.38)',
    hasIcicles: true,
  },
  volcano: {
    id: 'volcano',
    soilStops: ['#57534e', '#3f3b38', '#292524', '#161313'],
    strataColors: ['#4a4542', '#332f2d', '#211d1c', '#645d58'],
    pebbleColors: ['#78716c', '#57534e', '#44403c'],
    pebbleHighlight: 'rgba(251, 146, 60, 0.34)',
    crackColor: 'rgba(12, 10, 9, 0.72)',
    rootColor: '#ea580c',
    crustTopRim: '#94a3b8',
    crustMidHex: '#52525b',
    crustDeepHex: '#27272a',
    crustShadow: 'rgba(9, 9, 11, 0.62)',
    accentDotColors: ['#f97316', '#ea580c', '#cbd5e1'],
    undersideRim: '#09090b',
    undersideShadow: 'rgba(10, 5, 5, 0.7)',
    scorchOuter: 'rgba(10, 8, 8, 0.88)',
    scorchInner: 'rgba(194, 65, 12, 0.45)',
    bedrockBase: '#211e20',
    bedrockBlocks: ['#322d31', '#2a2629', '#3b353a', '#242023'],
    bedrockMortar: '#0f0c0e',
    bedrockHighlight: 'rgba(249, 115, 22, 0.24)',
    bedrockShadow: 'rgba(5, 3, 4, 0.68)',
    bedrockCapTop: '#524b52',
    bedrockCapSide: '#2c272c',
    rivetColor: '#181518',
    rivetHighlight: '#fb923c',
    atmosphereMistTop: 'rgba(234, 88, 12, 0.0)',
    atmosphereMistBottom: 'rgba(124, 24, 12, 0.34)',
    hasMagmaVeins: true,
  },
};

export interface PrebakedTerrainTextures {
  mapId: MapId;
  soilCanvas: HTMLCanvasElement;
  bedrockCanvas: HTMLCanvasElement;
}

const BAKED_CACHE = new Map<MapId, PrebakedTerrainTextures>();

export function clearTerrainTextureCache(): void {
  BAKED_CACHE.clear();
}

function makePrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedForMap(mapId: MapId): number {
  let h = 2166136261;
  for (let i = 0; i < mapId.length; i += 1) {
    h ^= mapId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function paintBridgePlanksOverlay(ctx: CanvasRenderingContext2D, rng: () => number): void {
  // Hand-painted timber suspension bridge span across bridge map middle (x: 350..1250, y: 505..632)
  ctx.save();
  if (typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
    ctx.beginPath();
    ctx.rect(352, 505, 896, 128);
    ctx.clip();
  }

  const beamGrad = ctx.createLinearGradient(0, 508, 0, 628);
  beamGrad.addColorStop(0, '#c08242');
  beamGrad.addColorStop(0.28, '#9c6028');
  beamGrad.addColorStop(0.72, '#734118');
  beamGrad.addColorStop(1, '#4a260c');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(352, 505, 896, 128);

  // Individual vertical timber deck planks + wood grain streaks
  const plankW = 26;
  for (let px = 352; px < 1250; px += plankW) {
    const shade = (rng() - 0.5) * 18;
    ctx.fillStyle = shade > 0 ? `rgba(254, 243, 199, ${(shade / 180).toFixed(3)})` : `rgba(28, 12, 4, ${(-shade / 110).toFixed(3)})`;
    ctx.fillRect(px + 1, 505, plankW - 2, 128);

    // Dark plank seam + warm left highlight
    ctx.fillStyle = 'rgba(32, 14, 4, 0.56)';
    ctx.fillRect(px, 505, 2, 128);
    ctx.fillStyle = 'rgba(253, 224, 171, 0.18)';
    ctx.fillRect(px + 2, 505, 1.5, 128);

    // Subtle timber grain waves
    ctx.strokeStyle = 'rgba(54, 25, 8, 0.28)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 3; g += 1) {
      const gx = px + 5 + g * 6 + rng() * 2;
      ctx.beginPath();
      ctx.moveTo(gx, 508);
      if (typeof ctx.bezierCurveTo === 'function') {
        ctx.bezierCurveTo(gx - 2, 545, gx + 2, 585, gx - 1, 626);
      } else {
        ctx.lineTo(gx - 1, 626);
      }
      ctx.stroke();
    }
  }

  // Horizontal heavy structural support beams + iron bolt plates
  for (const beamY of [538, 578]) {
    ctx.fillStyle = 'rgba(42, 19, 6, 0.42)';
    ctx.fillRect(352, beamY + 12, 896, 5);
    const bGrad = ctx.createLinearGradient(0, beamY, 0, beamY + 13);
    bGrad.addColorStop(0, '#b57435');
    bGrad.addColorStop(1, '#5c3111');
    ctx.fillStyle = bGrad;
    ctx.fillRect(352, beamY, 896, 13);

    // Forged iron brackets & bolts every 104px
    for (let bx = 378; bx < 1230; bx += 104) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(bx - 6, beamY - 2, 12, 17);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx - 6, beamY - 2, 12, 17);
      // Bolts
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(bx, beamY + 3, 2, 0, Math.PI * 2);
      ctx.arc(bx, beamY + 10, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Coiled rope lashings at key suspension anchor points
  for (const rx of [430, 586, 742, 858, 1014, 1170]) {
    ctx.strokeStyle = '#d6b47c';
    ctx.lineWidth = 3;
    for (let r = 0; r < 3; r += 1) {
      ctx.beginPath();
      ctx.moveTo(rx - 7 + r * 5, 535);
      ctx.lineTo(rx - 3 + r * 5, 593);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(66, 38, 14, 0.55)';
    ctx.lineWidth = 1;
    for (let r = 0; r < 3; r += 1) {
      ctx.beginPath();
      ctx.moveTo(rx - 5 + r * 5, 535);
      ctx.lineTo(rx - 1 + r * 5, 593);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintSoilTexture(canvas: HTMLCanvasElement, theme: TerrainVisualTheme): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const rng = makePrng(seedForMap(theme.id) ^ 0x51a7a3);

  // 1. Rich multi-stop geological depth base gradient
  const baseGrad = ctx.createLinearGradient(0, 420, 0, h);
  baseGrad.addColorStop(0, theme.soilStops[0]);
  baseGrad.addColorStop(0.32, theme.soilStops[1]);
  baseGrad.addColorStop(0.68, theme.soilStops[2]);
  baseGrad.addColorStop(1, theme.soilStops[3]);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Wavy sedimentary geological strata bands (organic canyon/rock layers)
  const bandCount = 9;
  for (let b = 0; b < bandCount; b += 1) {
    const yBase = 455 + b * 46 + (rng() - 0.5) * 14;
    const thickness = 22 + rng() * 26;
    const amp1 = 6 + rng() * 11;
    const amp2 = 3 + rng() * 6;
    const freq1 = 0.0055 + rng() * 0.004;
    const freq2 = 0.017 + rng() * 0.009;
    const phase = rng() * Math.PI * 2;

    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= w; x += 24) {
      const y = yBase + Math.sin(x * freq1 + phase) * amp1 + Math.cos(x * freq2 - phase) * amp2;
      ctx.lineTo(x, y);
    }
    for (let x = w; x >= 0; x -= 24) {
      const y =
        yBase +
        thickness +
        Math.sin(x * freq1 + phase + 0.5) * (amp1 * 0.85) +
        Math.cos(x * freq2 - phase) * (amp2 * 0.7);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = theme.strataColors[b % theme.strataColors.length];
    ctx.globalAlpha = 0.44 + rng() * 0.16;
    ctx.fill();

    // Subtle sunlit top seam along strata edge
    ctx.strokeStyle = theme.pebbleHighlight;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 28) {
      const y = yBase + Math.sin(x * freq1 + phase) * amp1 + Math.cos(x * freq2 - phase) * amp2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 3. Glacial crystal facets (icepeak) or Obsidian angular facets (volcano)
  if (theme.hasIcicles || theme.hasMagmaVeins) {
    ctx.save();
    for (let f = 0; f < 56; f += 1) {
      const fx = rng() * w;
      const fy = 435 + rng() * (h - 455);
      const fw = 36 + rng() * 72;
      const fh = 24 + rng() * 48;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + fw * 0.65, fy - fh * 0.35);
      ctx.lineTo(fx + fw, fy + fh * 0.45);
      ctx.lineTo(fx + fw * 0.25, fy + fh);
      ctx.closePath();
      ctx.fillStyle = theme.hasIcicles
        ? f % 2 === 0
          ? 'rgba(224, 242, 254, 0.14)'
          : 'rgba(12, 74, 110, 0.22)'
        : f % 2 === 0
          ? 'rgba(148, 163, 184, 0.08)'
          : 'rgba(9, 9, 11, 0.28)';
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Embedded hand-painted stones, boulders & pebbles with bevel light + cast shadow
  const stoneCount = 155;
  for (let i = 0; i < stoneCount; i += 1) {
    const sx = rng() * w;
    const sy = 445 + rng() * (h - 460);
    const rx = 5 + rng() * (i < 35 ? 16 : 8);
    const ry = rx * (0.52 + rng() * 0.36);
    const rot = (rng() - 0.5) * 0.9;
    const col = theme.pebbleColors[i % theme.pebbleColors.length];

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);

    // Recessed soil shadow beneath embedded stone
    ctx.fillStyle = 'rgba(10, 6, 4, 0.36)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2.2, rx * 1.06, ry * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone body
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm sunlit top-left crescent highlight
    ctx.fillStyle = theme.pebbleHighlight;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.22, -ry * 0.25, rx * 0.58, ry * 0.44, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Desert spiral fossils on antcave
  if (theme.hasFossils) {
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.34)';
    ctx.lineWidth = 1.8;
    for (let f = 0; f < 16; f += 1) {
      const fx = 60 + rng() * (w - 120);
      const fy = 510 + rng() * (h - 560);
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.8; a += 0.35) {
        const rad = 1.6 + a * 1.15;
        const px = fx + Math.cos(a) * rad;
        const py = fy + Math.sin(a) * rad;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Subtle organic soil fissures / geological cracks
  ctx.save();
  ctx.strokeStyle = theme.crackColor;
  ctx.lineCap = 'round';
  for (let c = 0; c < 46; c += 1) {
    let cx = rng() * w;
    let cy = 470 + rng() * (h - 500);
    ctx.lineWidth = 1 + rng() * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const segs = 3 + Math.floor(rng() * 4);
    for (let s = 0; s < segs; s += 1) {
      cx += (rng() - 0.45) * 26;
      cy += 8 + rng() * 18;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 7. Glowing magma veins inside volcano basalt (warm crimson-orange magma)
  if (theme.hasMagmaVeins) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let m = 0; m < 18; m += 1) {
      let mx = 40 + rng() * (w - 80);
      let my = 530 + rng() * (h - 570);
      const pts: Array<[number, number]> = [[mx, my]];
      const segs = 4 + Math.floor(rng() * 4);
      for (let s = 0; s < segs; s += 1) {
        mx += (rng() - 0.5) * 44;
        my += 12 + rng() * 26;
        pts.push([mx, my]);
      }
      // Outer orange-red glow
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.42)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      // Hot inner molten filament
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Fine organic grain flecks (subtle matte hand-painted tooth, not harsh checker noise)
  for (let d = 0; d < 650; d += 1) {
    const dx = rng() * w;
    const dy = 435 + rng() * (h - 440);
    const r = 0.9 + rng() * 1.6;
    ctx.fillStyle = d % 2 === 0 ? 'rgba(255, 250, 235, 0.08)' : 'rgba(12, 7, 4, 0.16)';
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 9. Bridge timber plank cross-section overlay on bridge arena
  if (theme.hasBridgePlanks) {
    paintBridgePlanksOverlay(ctx, rng);
  }
}

function paintBedrockTexture(canvas: HTMLCanvasElement, theme: TerrainVisualTheme): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const rng = makePrng(seedForMap(theme.id) ^ 0xb3d90c);

  // Dark fortress mortar base
  ctx.fillStyle = theme.bedrockMortar;
  ctx.fillRect(0, 0, w, h);

  // Running-bond carved ashlar granite/iron fortress stone blocks
  const blockW = 56;
  const blockH = 28;
  const mortar = 3;

  for (let row = 0; row * blockH < h; row += 1) {
    const by = row * blockH;
    const offset = row % 2 === 1 ? blockW * 0.5 : 0;
    for (let bx = -offset; bx < w; bx += blockW) {
      const x = Math.round(bx) + mortar * 0.5;
      const y = by + mortar * 0.5;
      const bw = blockW - mortar;
      const bh = blockH - mortar;
      const baseCol = theme.bedrockBlocks[Math.floor(rng() * theme.bedrockBlocks.length)];

      // Carved stone face with subtle vertical depth gradient
      const g = ctx.createLinearGradient(x, y, x, y + bh);
      g.addColorStop(0, baseCol);
      g.addColorStop(1, theme.bedrockBase);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, bw, bh);

      // Sunlit top & left carved bevel highlight
      ctx.fillStyle = theme.bedrockHighlight;
      ctx.fillRect(x, y, bw, 2.2);
      ctx.fillRect(x, y, 2, bh);

      // Deep bottom & right carved bevel shadow
      ctx.fillStyle = theme.bedrockShadow;
      ctx.fillRect(x, y + bh - 2.5, bw, 2.5);
      ctx.fillRect(x + bw - 2.2, y, 2.2, bh);

      // Subtle weathered chisel hairline crack inside ~35% of stones
      if (rng() < 0.35) {
        const cx = x + 8 + rng() * (bw - 18);
        const cy = y + 5 + rng() * (bh - 12);
        ctx.strokeStyle = theme.bedrockShadow;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (rng() - 0.5) * 14, cy + 4 + rng() * 7);
        ctx.stroke();
      }

      // Recessed forged-iron corner rivets on reinforced stone plates (every 3rd block)
      if ((row + Math.floor((bx + offset) / blockW)) % 3 === 0) {
        const rivets: ReadonlyArray<[number, number]> = [
          [x + 6, y + 6],
          [x + bw - 6, y + 6],
          [x + 6, y + bh - 6],
          [x + bw - 6, y + bh - 6],
        ];
        for (const [rx, ry] of rivets) {
          ctx.fillStyle = theme.rivetColor;
          ctx.beginPath();
          ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = theme.rivetHighlight;
          ctx.beginPath();
          ctx.arc(rx - 0.6, ry - 0.6, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

/**
 * Pre-bakes and caches full-resolution (1600x900) hand-painted geological strata + fortress
 * bedrock masonry textures ONCE per mapId -> buttery 60fps with zero per-frame baking!
 */
export function getOrBakeTerrainTextures(mapId: MapId): PrebakedTerrainTextures | null {
  const existing = BAKED_CACHE.get(mapId);
  if (existing) return existing;

  const w = GUNNY_WORLD.WIDTH;
  const h = GUNNY_WORLD.HEIGHT;
  const soilCanvas = createCanvas(w, h);
  const bedrockCanvas = createCanvas(w, h);
  if (!soilCanvas || !bedrockCanvas) return null;

  const theme = GUNNY_TERRAIN_THEMES[mapId] ?? GUNNY_TERRAIN_THEMES.bridge;
  paintSoilTexture(soilCanvas, theme);
  paintBedrockTexture(bedrockCanvas, theme);

  const bundle: PrebakedTerrainTextures = { mapId, soilCanvas, bedrockCanvas };
  BAKED_CACHE.set(mapId, bundle);
  return bundle;
}
