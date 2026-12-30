import { getBomberMapSpec } from './bomberStages';
import { getMapBackdropSprite } from './bomberSpriteAtlas';
import {
  tileIndex,
  tileKey,
  type BomberBlastCell,
  type BomberBombState,
  type BomberGameState,
  type BomberMapId,
  type BomberPowerUpItem,
  type BomberPowerUpKind,
} from './bomberTypes';

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.fill();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.stroke();
}

export function drawArenaBackdrop(
  ctx: CanvasRenderingContext2D,
  state: BomberGameState,
  ox: number,
  oy: number,
  boardW: number,
  boardH: number,
): boolean {
  const mapSpec = getBomberMapSpec(state.mapId);
  const bgImg = getMapBackdropSprite(state.mapId);
  const hasBackdrop = Boolean(bgImg && typeof ctx.drawImage === 'function');

  if (hasBackdrop && bgImg) {
    ctx.drawImage(bgImg, ox, oy, boardW, boardH);
    // Gentle atmospheric scrim so sprites, bombs, and telegraphs stay razor-readable
    ctx.fillStyle = 'rgba(4, 7, 15, 0.22)';
    ctx.fillRect(ox, oy, boardW, boardH);
  } else {
    const grad = ctx.createLinearGradient(ox, oy, ox, oy + boardH);
    grad.addColorStop(0, mapSpec.palette.floorA);
    grad.addColorStop(1, mapSpec.palette.bgHex);
    ctx.fillStyle = grad;
    ctx.fillRect(ox, oy, boardW, boardH);
  }

  return hasBackdrop;
}

function drawWallBiomeDetails(
  ctx: CanvasRenderingContext2D,
  mapId: BomberMapId,
  x: number,
  y: number,
  size: number,
): void {
  const inset = Math.max(4, size * 0.14);
  if (mapId === 'conveyor_factory' || mapId === 'neon_cyber' || mapId === 'server_404') {
    // 4 industrial/cyber corner bolts
    const r = Math.max(1.5, size * 0.045);
    ctx.fillStyle = mapId === 'server_404' ? 'rgba(110, 231, 183, 0.7)' : 'rgba(255, 255, 255, 0.36)';
    const pts: Array<[number, number]> = [
      [x + inset, y + inset],
      [x + size - inset, y + inset],
      [x + inset, y + size - inset - size * 0.1],
      [x + size - inset, y + size - inset - size * 0.1],
    ];
    for (const [px, py] of pts) {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (mapId === 'neon_cyber' || mapId === 'server_404') {
      ctx.strokeStyle = mapId === 'server_404' ? 'rgba(52, 211, 153, 0.45)' : 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + inset * 0.9, y + inset * 0.9, size - inset * 1.8, size - inset * 2.2);
    }
    return;
  }

  if (mapId === 'ice_cavern') {
    // Glacial specular facet
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 4);
    ctx.lineTo(x + size * 0.56, y + 4);
    ctx.lineTo(x + 4, y + size * 0.44);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (mapId === 'lava_forge') {
    // Subtle glowing volcanic seam
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + size * 0.24, y + size * 0.25);
    ctx.lineTo(x + size * 0.54, y + size * 0.46);
    ctx.lineTo(x + size * 0.78, y + size * 0.34);
    ctx.stroke();
    return;
  }

  // Stone masonry mortar joints (cafe_plaza / portal_lab)
  ctx.strokeStyle = mapId === 'portal_lab' ? 'rgba(216, 180, 254, 0.26)' : 'rgba(15, 23, 42, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + size * 0.42);
  ctx.lineTo(x + size - 4, y + size * 0.42);
  ctx.moveTo(x + size * 0.5, y + 4);
  ctx.lineTo(x + size * 0.5, y + size * 0.42);
  ctx.stroke();
}

export function drawBomberTile(
  ctx: CanvasRenderingContext2D,
  state: BomberGameState,
  col: number,
  row: number,
  x: number,
  y: number,
  size: number,
  nowSec: number,
  hasBackdrop: boolean,
): void {
  const mapSpec = getBomberMapSpec(state.mapId);
  const pal = mapSpec.palette;
  const tile = state.grid[tileIndex(col, row)];

  // Base floor rhythm
  if (hasBackdrop) {
    ctx.fillStyle = (col + row) % 2 === 0 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  } else {
    ctx.fillStyle = (col + row) % 2 === 0 ? pal.floorA : pal.floorB;
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  }

  switch (tile) {
    case 'wall': {
      // Cast drop shadow onto lower-right floor
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(x + 4, y + 6, size, size - 2);

      // 2.5D extruded side base
      const bevelH = Math.max(5, Math.floor(size * 0.16));
      ctx.fillStyle = pal.wallSide;
      fillRoundedRect(ctx, x + 1, y + 1, size - 2, size - 2, Math.max(3, size * 0.08));

      // Top raised cap with vertical gradient
      const topGrad = ctx.createLinearGradient(x, y, x, y + size - bevelH);
      topGrad.addColorStop(0, pal.wallTop);
      topGrad.addColorStop(1, pal.wallSide);
      ctx.fillStyle = topGrad;
      fillRoundedRect(ctx, x + 2, y + 2, size - 4, size - bevelH - 2, Math.max(3, size * 0.07));

      // Crisp specular highlight rim along top edge
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(x + 4, y + 3, size - 8, Math.max(2, size * 0.06));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x + 2, y + size - bevelH, size - 4, bevelH - 1);

      drawWallBiomeDetails(ctx, state.mapId, x, y, size);
      break;
    }
    case 'crush': {
      ctx.fillStyle = '#1e293b';
      fillRoundedRect(ctx, x + 1, y + 1, size - 2, size - 2, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 3, y + 3, size - 6, size - 9);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.strokeRect(x + 4, y + 4, size - 8, size - 8);
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 6);
      ctx.lineTo(x + size - 6, y + size - 6);
      ctx.moveTo(x + size - 6, y + 6);
      ctx.lineTo(x + 6, y + size - 6);
      ctx.stroke();
      break;
    }
    case 'brick': {
      // Soft 2.5D drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      fillRoundedRect(ctx, x + 4, y + 6, size - 4, size - 4, 5);

      const tag = state.crateTags[tileKey(col, row)];
      const r = Math.max(4, size * 0.1);
      ctx.fillStyle = tag ? '#022c22' : pal.brickTrim;
      fillRoundedRect(ctx, x + 2, y + 2, size - 4, size - 4, r);

      const crateGrad = ctx.createLinearGradient(x, y + 3, x, y + size - 5);
      if (tag) {
        crateGrad.addColorStop(0, '#059669');
        crateGrad.addColorStop(1, '#065f46');
      } else {
        crateGrad.addColorStop(0, pal.brickTop);
        crateGrad.addColorStop(1, pal.brickTrim);
      }
      ctx.fillStyle = crateGrad;
      fillRoundedRect(ctx, x + 4, y + 4, size - 8, size - 10, Math.max(3, r - 1));

      // Top shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fillRect(x + 6, y + 5, size - 12, Math.max(2, size * 0.05));

      if (tag) {
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.65)';
        ctx.lineWidth = 1.4;
        strokeRoundedRect(ctx, x + 5, y + 5, size - 10, size - 12, 3);
        ctx.fillStyle = '#ecfdf5';
        ctx.font = `900 ${Math.max(10, Math.floor(size * 0.28))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, x + size / 2, y + size * 0.47);
      } else {
        // Wood-crate planks & diagonal reinforcement bar
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = Math.max(1.2, size * 0.03);
        ctx.beginPath();
        ctx.moveTo(x + 5, y + size * 0.36);
        ctx.lineTo(x + size - 5, y + size * 0.36);
        ctx.moveTo(x + 5, y + size * 0.62);
        ctx.lineTo(x + size - 5, y + size * 0.62);
        ctx.moveTo(x + 6, y + 6);
        ctx.lineTo(x + size - 6, y + size - 9);
        ctx.stroke();
      }
      break;
    }
    case 'barrel': {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x + size * 0.52, y + size * 0.82, size * 0.36, size * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      const barrelGrad = ctx.createLinearGradient(x + 5, y, x + size - 5, y);
      barrelGrad.addColorStop(0, '#7f1d1d');
      barrelGrad.addColorStop(0.35, '#dc2626');
      barrelGrad.addColorStop(0.7, '#b91c1c');
      barrelGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = barrelGrad;
      fillRoundedRect(ctx, x + 6, y + 4, size - 12, size - 9, Math.max(5, size * 0.14));

      // Top lid rim
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(x + size * 0.5, y + size * 0.16, size * 0.32, size * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Hazard band & TNT label
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(x + 7, y + size * 0.38, size - 14, size * 0.27);
      ctx.fillStyle = '#450a0a';
      ctx.font = `900 ${Math.max(10, Math.floor(size * 0.28))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', x + size / 2, y + size * 0.52);
      break;
    }
    case 'ice': {
      const iceGrad = ctx.createLinearGradient(x, y, x + size, y + size);
      iceGrad.addColorStop(0, 'rgba(186, 230, 253, 0.88)');
      iceGrad.addColorStop(0.5, 'rgba(125, 211, 252, 0.72)');
      iceGrad.addColorStop(1, 'rgba(56, 189, 248, 0.82)');
      ctx.fillStyle = iceGrad;
      fillRoundedRect(ctx, x + 1, y + 1, size - 2, size - 2, 4);

      const glint = 0.38 + 0.24 * Math.sin(nowSec * 3.5 + col * 0.7 + row);
      ctx.fillStyle = `rgba(255, 255, 255, ${glint.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(x + 5, y + size * 0.42);
      ctx.lineTo(x + size * 0.42, y + 5);
      ctx.lineTo(x + size * 0.62, y + 5);
      ctx.lineTo(x + 5, y + size * 0.62);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'conveyor_u':
    case 'conveyor_d':
    case 'conveyor_l':
    case 'conveyor_r': {
      ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
      fillRoundedRect(ctx, x + 2, y + 2, size - 4, size - 4, 4);
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.42)';
      ctx.lineWidth = 1.4;
      strokeRoundedRect(ctx, x + 3, y + 3, size - 6, size - 6, 3);
      ctx.fillStyle = '#facc15';
      const arrow =
        tile === 'conveyor_u' ? '▲' : tile === 'conveyor_d' ? '▼' : tile === 'conveyor_l' ? '◀' : '▶';
      const shift = Math.sin(nowSec * 6.5) * (size * 0.08);
      const ox = tile === 'conveyor_l' ? -shift : tile === 'conveyor_r' ? shift : 0;
      const oy = tile === 'conveyor_u' ? -shift : tile === 'conveyor_d' ? shift : 0;
      ctx.font = `900 ${Math.max(12, Math.floor(size * 0.44))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, x + size / 2 + ox, y + size / 2 + oy);
      break;
    }
    case 'portal_a':
    case 'portal_b': {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const r = size * 0.4;
      const isA = tile === 'portal_a';
      const pGrad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      pGrad.addColorStop(0, '#ffffff');
      pGrad.addColorStop(0.45, isA ? 'rgba(34, 211, 238, 0.82)' : 'rgba(192, 132, 252, 0.82)');
      pGrad.addColorStop(1, isA ? 'rgba(8, 145, 178, 0.05)' : 'rgba(126, 34, 206, 0.05)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isA ? '#67e8f9' : '#e879f9';
      ctx.lineWidth = Math.max(2.4, size * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.82, nowSec * 4.2, nowSec * 4.2 + Math.PI * 1.4);
      ctx.stroke();

      ctx.strokeStyle = isA ? '#06b6d4' : '#a855f7';
      ctx.lineWidth = Math.max(1.8, size * 0.04);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.52, -nowSec * 5.2, -nowSec * 5.2 + Math.PI * 1.3);
      ctx.stroke();
      break;
    }
    case 'cracked': {
      ctx.fillStyle = 'rgba(234, 88, 12, 0.18)';
      ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = Math.max(1.8, size * 0.04);
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 5);
      ctx.lineTo(x + size * 0.54, y + size * 0.48);
      ctx.lineTo(x + size - 6, y + size - 7);
      ctx.moveTo(x + size * 0.54, y + size * 0.48);
      ctx.lineTo(x + size * 0.24, y + size - 5);
      ctx.stroke();
      break;
    }
    case 'lava': {
      const glow = 0.72 + 0.28 * Math.sin(nowSec * 5 + col + row);
      ctx.fillStyle = `rgba(220, 38, 38, ${glow.toFixed(2)})`;
      fillRoundedRect(ctx, x + 1, y + 1, size - 2, size - 2, 4);
      const bubbleR = size * (0.09 + 0.05 * Math.abs(Math.sin(nowSec * 3.4 + col * 1.7 + row)));
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x + size * 0.42, y + size * 0.46, bubbleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(x + size * 0.68, y + size * 0.66, bubbleR * 0.7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'lava_vent': {
      ctx.fillStyle = state.lavaTelegraph ? '#f97316' : state.lavaActive ? '#ef4444' : '#7c2d12';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = state.lavaTelegraph ? '#fef08a' : '#fb923c';
      ctx.lineWidth = state.lavaTelegraph ? 3 : 1.8;
      ctx.stroke();
      break;
    }
    case 'switch': {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = state.gatesOpen ? '#10b981' : '#e11d48';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }
    case 'gate': {
      if (state.gatesOpen) {
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(x + 5, y + 5, size - 10, size - 10);
      } else {
        ctx.fillStyle = 'rgba(225, 29, 72, 0.72)';
        fillRoundedRect(ctx, x + 2, y + 2, size - 4, size - 4, 4);
        ctx.fillStyle = '#fecdd3';
        ctx.fillRect(x + 5, y + size * 0.32, size - 10, size * 0.1);
        ctx.fillRect(x + 5, y + size * 0.58, size - 10, size * 0.1);
      }
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (Math.sin(nowSec * 6.5 + col) > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'oneway_u':
    case 'oneway_d':
    case 'oneway_l':
    case 'oneway_r': {
      ctx.fillStyle = 'rgba(99, 102, 241, 0.34)';
      fillRoundedRect(ctx, x + 3, y + 3, size - 6, size - 6, 6);
      ctx.fillStyle = '#e0e7ff';
      const sym = tile === 'oneway_u' ? '↑' : tile === 'oneway_d' ? '↓' : tile === 'oneway_l' ? '←' : '→';
      ctx.font = `900 ${Math.max(13, Math.floor(size * 0.48))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sym, x + size / 2, y + size / 2);
      break;
    }
    case 'laser_h':
    case 'laser_v': {
      ctx.fillStyle = '#164e63';
      fillRoundedRect(ctx, x + 5, y + 5, size - 10, size - 10, 6);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6;
      strokeRoundedRect(ctx, x + 5, y + 5, size - 10, size - 10, 6);
      ctx.fillStyle = state.laserTelegraph ? '#facc15' : state.laserActive ? '#ffffff' : '#67e8f9';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

function powerUpBadge(kind: BomberPowerUpKind): { label: string; bg: string; fg: string; glow: string } {
  switch (kind) {
    case 'bomb':
      return { label: '+B', bg: '#0284c7', fg: '#ffffff', glow: 'rgba(56, 189, 248, 0.55)' };
    case 'flame':
      return { label: '+F', bg: '#ea580c', fg: '#ffffff', glow: 'rgba(251, 146, 60, 0.55)' };
    case 'speed':
      return { label: '>>', bg: '#06b6d4', fg: '#042f2e', glow: 'rgba(34, 211, 238, 0.55)' };
    case 'shield':
      return { label: 'SH', bg: '#10b981', fg: '#ffffff', glow: 'rgba(52, 211, 153, 0.55)' };
    case 'kick':
      return { label: 'KK', bg: '#9333ea', fg: '#ffffff', glow: 'rgba(192, 132, 252, 0.55)' };
    case 'throw':
      return { label: 'TH', bg: '#db2777', fg: '#ffffff', glow: 'rgba(244, 114, 182, 0.55)' };
    case 'remote':
      return { label: 'RM', bg: '#eab308', fg: '#0f172a', glow: 'rgba(250, 204, 21, 0.55)' };
    case 'pierce':
      return { label: 'PR', bg: '#e11d48', fg: '#ffffff', glow: 'rgba(251, 113, 133, 0.55)' };
    case 'ice_bomb':
      return { label: 'IC', bg: '#38bdf8', fg: '#0f172a', glow: 'rgba(125, 211, 252, 0.55)' };
    case 'star':
      return { label: '★', bg: '#facc15', fg: '#0f172a', glow: 'rgba(254, 240, 138, 0.65)' };
    case 'skull':
      return { label: '☠', bg: '#581c87', fg: '#f8fafc', glow: 'rgba(168, 85, 247, 0.55)' };
    case 'bug_shard':
      return { label: '404', bg: '#059669', fg: '#ecfdf5', glow: 'rgba(52, 211, 153, 0.6)' };
    case 'phin_coffee':
      return { label: '☕', bg: '#92400e', fg: '#fef3c7', glow: 'rgba(234, 88, 12, 0.55)' };
    case 'rubber_duck':
      return { label: 'DUK', bg: '#facc15', fg: '#1e293b', glow: 'rgba(250, 204, 21, 0.6)' };
    case 'kitten_bomb':
      return { label: 'CAT', bg: '#f97316', fg: '#ffffff', glow: 'rgba(251, 146, 60, 0.6)' };
    case 'uno_reverse':
      return { label: 'UNO', bg: '#e11d48', fg: '#ffffff', glow: 'rgba(244, 63, 94, 0.6)' };
    case 'monopoly_box':
      return { label: '200K', bg: '#10b981', fg: '#ffffff', glow: 'rgba(52, 211, 153, 0.6)' };
    case 'gunny_chicken':
      return { label: 'GÀ', bg: '#0284c7', fg: '#ffffff', glow: 'rgba(56, 189, 248, 0.6)' };
  }
}

export function drawBomberPowerUp(
  ctx: CanvasRenderingContext2D,
  item: BomberPowerUpItem,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  const bob = Math.sin(nowSec * 5.2 + item.col * 1.3 + item.row) * (size * 0.065);
  const cx = ox + (item.col + 0.5) * size;
  const cy = oy + (item.row + 0.48) * size + bob;
  const badge = powerUpBadge(item.kind);
  const r = size * 0.34;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, oy + (item.row + 0.8) * size, r * 0.82, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing outer arcade halo
  const haloR = r * (1.22 + 0.1 * Math.sin(nowSec * 6 + item.col));
  ctx.fillStyle = badge.glow;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Glossy medallion body
  ctx.fillStyle = badge.bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, size * 0.04);
  ctx.stroke();

  // Top glossy sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.34, r * 0.62, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = badge.fg;
  ctx.font = `900 ${Math.max(10, Math.floor(size * 0.27))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.label, cx, cy + 1);
}

export function drawBomberBomb(
  ctx: CanvasRenderingContext2D,
  bomb: BomberBombState,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  const arcOffset = bomb.thrown ? Math.sin(bomb.thrown.progress * Math.PI) * size * 0.92 : 0;
  const gx = ox + bomb.x * size;
  const gy = oy + bomb.y * size;
  const cx = gx;
  const cy = gy - arcOffset;
  const urgent = bomb.fuse < 0.85;
  const pulse = 1 + (urgent ? 0.14 : 0.08) * Math.sin(nowSec * (urgent ? 24 : 9));
  const r = size * 0.34 * pulse;

  const dangerAlpha = urgent ? 0.34 + 0.26 * Math.abs(Math.sin(nowSec * 18)) : 0.18;
  ctx.fillStyle =
    bomb.kind === 'ice'
      ? `rgba(56, 189, 248, ${dangerAlpha.toFixed(2)})`
      : `rgba(239, 68, 68, ${dangerAlpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(gx, gy + size * 0.16, size * 0.42 * pulse, size * 0.2 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(gx, gy + size * 0.22, size * 0.29, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  const colorSet: Record<BomberBombState['kind'], [string, string]> = {
    ice: ['#7dd3fc', '#0369a1'],
    pierce: ['#fb7185', '#9f1239'],
    remote: ['#fde047', '#a16207'],
    kitten: ['#fdba74', '#c2410c'],
    boss: ['#c084fc', '#581c87'],
    normal: ['#475569', '#090d16'],
  };
  const [hi, lo] = colorSet[bomb.kind] ?? colorSet.normal;
  const sphereGrad = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.35, r * 0.12, cx, cy, r);
  sphereGrad.addColorStop(0, hi);
  sphereGrad.addColorStop(1, lo);
  ctx.fillStyle = sphereGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = urgent ? '#facc15' : 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = urgent ? 2 : 1.2;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(cx - r * 0.24, cy - r * 1.12, r * 0.48, r * 0.24);

  const tipX = cx + r * 0.48;
  const tipY = cy - r * 1.44;
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = Math.max(2, size * 0.045);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.18, cy - r * 1.38, tipX, tipY);
  ctx.stroke();

  const sparkR = size * (0.08 + 0.04 * Math.abs(Math.sin(nowSec * 32)));
  ctx.fillStyle = Math.sin(nowSec * 34) > 0 ? '#fef08a' : '#ef4444';
  ctx.beginPath();
  ctx.arc(tipX, tipY, sparkR, 0, Math.PI * 2);
  ctx.fill();

  if (bomb.thrown?.isChicken) {
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.max(11, Math.floor(size * 0.34))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GÀ', cx, cy + 1);
  } else if (bomb.kind === 'remote' || bomb.kind === 'kitten') {
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.max(9, Math.floor(size * 0.24))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bomb.kind === 'remote' ? 'E' : '🐱', cx, cy + 1);
  }
}

export function drawBomberBlast(
  ctx: CanvasRenderingContext2D,
  blast: BomberBlastCell,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  const ratio = Math.max(0.18, blast.timer / Math.max(0.05, blast.maxTimer));
  const x = ox + blast.col * size;
  const y = oy + blast.row * size;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const aGlow = (ratio * 0.88).toFixed(2);
  const aMid = (ratio * 0.95).toFixed(2);
  const aCore = ratio.toFixed(2);
  const palette: Record<BomberBlastCell['kind'], [string, string, string]> = {
    fire: [`rgba(220,38,38,${aGlow})`, `rgba(249,115,22,${aMid})`, `rgba(254,249,195,${aCore})`],
    ice: [`rgba(2,132,199,${aGlow})`, `rgba(56,189,248,${aMid})`, `rgba(240,249,255,${aCore})`],
    pierce: [`rgba(190,18,60,${aGlow})`, `rgba(244,63,94,${aMid})`, `rgba(255,241,242,${aCore})`],
    rainbow: [`rgba(147,51,234,${aGlow})`, `rgba(236,72,153,${aMid})`, `rgba(254,240,138,${aCore})`],
    kitten: [`rgba(234,88,12,${aGlow})`, `rgba(251,146,60,${aMid})`, `rgba(255,247,237,${aCore})`],
    lava: [`rgba(185,28,28,${aGlow})`, `rgba(234,88,12,${aMid})`, `rgba(253,224,71,${aCore})`],
    laser: [`rgba(8,145,178,${aGlow})`, `rgba(34,211,238,${aMid})`, `rgba(255,255,255,${aCore})`],
  };
  const [glow, mid, core] = palette[blast.kind];
  const plume = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.58);
  plume.addColorStop(0, core);
  plume.addColorStop(0.52, mid);
  plume.addColorStop(1, glow);
  ctx.fillStyle = plume;
  fillRoundedRect(ctx, x + 2, y + 2, size - 4, size - 4, blast.isCenter ? size * 0.34 : size * 0.18);

  const innerR = size * (blast.isCenter ? 0.3 : 0.22) * (0.9 + 0.12 * Math.sin(nowSec * 30));
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fill();
}

export function drawAmbientBiomeMotes(
  ctx: CanvasRenderingContext2D,
  mapId: BomberMapId,
  ox: number,
  oy: number,
  boardW: number,
  boardH: number,
  nowSec: number,
): void {
  for (let i = 0; i < 14; i += 1) {
    const seed = i * 97.31;
    if (mapId === 'ice_cavern') {
      const px = ox + (((seed * 19 + nowSec * 18) % boardW) + boardW) % boardW;
      const py = oy + (((seed * 31 + nowSec * 28) % boardH) + boardH) % boardH;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    } else if (mapId === 'server_404' || mapId === 'neon_cyber') {
      const px = ox + ((seed * 23) % boardW);
      const py = oy + (((seed * 41 + nowSec * 52) % boardH) + boardH) % boardH;
      ctx.fillStyle = mapId === 'server_404' ? 'rgba(52, 211, 153, 0.36)' : 'rgba(34, 211, 238, 0.32)';
      ctx.fillRect(px, py, 2, 7 + (i % 4) * 2);
    } else if (mapId === 'lava_forge') {
      const px = ox + (((seed * 17 + Math.sin(nowSec + i) * 14) % boardW) + boardW) % boardW;
      const py = oy + (((boardH - ((seed * 29 + nowSec * 36) % boardH)) + boardH) % boardH);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.52)';
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const px = ox + (((seed * 21 + Math.sin(nowSec * 0.7 + i) * 18) % boardW) + boardW) % boardW;
      const py = oy + (((seed * 37 + Math.cos(nowSec * 0.6 + i) * 14) % boardH) + boardH) % boardH;
      const alpha = 0.2 + 0.18 * Math.sin(nowSec * 2 + i);
      ctx.fillStyle =
        mapId === 'portal_lab'
          ? `rgba(192, 132, 252, ${alpha.toFixed(2)})`
          : `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
