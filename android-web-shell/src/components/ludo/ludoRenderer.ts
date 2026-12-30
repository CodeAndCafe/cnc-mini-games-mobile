import { getActiveHorsePose, type LudoStairFlash, type LudoVisualTimeline } from './ludoAnimations';
import {
  computeBoardMetrics,
  getHorseFacingYaw,
  getTrackCellCoord,
  getTrackPipColor,
  LUDO_BOARD_THEMES,
  LUDO_HOME_COORDS,
  LUDO_PADDOCK_RECTS,
  LUDO_SEAT_VISUALS,
  LUDO_STABLE_SLOTS,
  LUDO_TRACK_COORDS,
  project25dPoint,
  resolveHorseCanvasPoint,
  type LudoBoardMetrics,
  type LudoThemePalette,
} from './ludoBoardLayout';
import {
  drawChessHorsePiece,
  drawDiceTray,
  drawMovePreview,
  drawRoundedRect,
  drawStarShape,
} from './ludoPiecePainter';
import {
  LUDO_BOOST_TILE_SET,
  LUDO_HOME_ENTRY,
  LUDO_LUCKY_TILE_SET,
  LUDO_SAFE_STAR_SET,
  LUDO_SEAT_ORDER,
  LUDO_SEAT_START,
  type LudoGameState,
  type LudoSeatColor,
} from './ludoTypes';

export interface LudoRenderOptions {
  localActorId: string;
  selectedMoveId: string | null;
  hoveredHorseIndex: number | null;
  reducedMotion: boolean;
  perspective25d?: boolean;
}

function drawBrassCornerAccents(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  inset: number,
  len: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, len * 0.14);
  ctx.lineCap = 'round';
  const corners: Array<[number, number, number, number]> = [
    [inset, inset, 1, 1],
    [w - inset, inset, -1, 1],
    [inset, h - inset, 1, -1],
    [w - inset, h - inset, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * len, cy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDirectionArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  angleRad: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.moveTo(r * 0.55, 0);
  ctx.lineTo(-r * 0.35, -r * 0.44);
  ctx.lineTo(-r * 0.12, 0);
  ctx.lineTo(-r * 0.35, r * 0.44);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Paints the canonical Vietnamese Counter-Clockwise (CCW) Co Ca Ngua board surface:
 * - Lacquered mahogany/theme wooden frame + brass corners + warm ivory inlaid surface
 * - 4 corner rooms with bold circular stable rings (Blue TL, Red TR, Yellow BL, Green BR)
 * - 56 quadrant-colored circular track pips + bold double Spawn rings + Home Gates
 * - Bold numbered 1 -> 2 -> 3 -> 4 -> 5 -> 6 colored home ladders + ornate center star
 * Reused cleanly by 2D mode, 2.5D offscreen warp cache, and 1024px WebGL2 3D board atlas.
 */
export function paintCanonicalBoardSurface(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  palette: LudoThemePalette,
  metrics: LudoBoardMetrics,
  clockSec: number,
  localActorId: string,
  stairFlashes: readonly LudoStairFlash[],
  includeFrame = true,
): void {
  const cs = metrics.cellSize;
  const activeSeat = state.players[state.currentPlayerIndex]?.seatColor;

  if (includeFrame) {
    ctx.fillStyle = palette.frameOuter;
    drawRoundedRect(ctx, 0, 0, metrics.size, metrics.size, 18);
    ctx.fill();

    const innerPad = Math.max(4, metrics.pad * 0.38);
    const frameGrad = ctx.createLinearGradient(0, 0, metrics.size, metrics.size);
    frameGrad.addColorStop(0, palette.frameInner);
    frameGrad.addColorStop(0.5, palette.frameBevel);
    frameGrad.addColorStop(1, palette.frameOuter);
    ctx.fillStyle = frameGrad;
    drawRoundedRect(ctx, innerPad, innerPad, metrics.size - innerPad * 2, metrics.size - innerPad * 2, 14);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.frameTrim;
    ctx.stroke();

    drawBrassCornerAccents(ctx, metrics.size, metrics.size, innerPad + 5, cs * 0.65, palette.frameTrim);
  }

  // Clean inlaid cream/ivory playing surface
  drawRoundedRect(ctx, metrics.pad, metrics.pad, metrics.boardSize, metrics.boardSize, 6);
  ctx.fillStyle = palette.surfaceBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.stroke();

  // 1. 4 Corner Circular Stables (Blue TL, Red TR, Yellow BL, Green BR)
  for (const seat of LUDO_SEAT_ORDER) {
    const rect = LUDO_PADDOCK_RECTS[seat];
    const vis = LUDO_SEAT_VISUALS[seat];
    const player = state.players.find((p) => p.seatColor === seat);
    const isActive = Boolean(player && activeSeat === seat && state.phase !== 'finished');

    const x = metrics.pad + rect.col * cs;
    const y = metrics.pad + rect.row * cs;
    const w = rect.cols * cs;
    const h = rect.rows * cs;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    ctx.fillStyle = palette.paddockFloor;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = palette.surfaceBorder;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // Iconic large bold colored stable circle (canonical Vietnamese Co Ca Ngua signature)
    const ringR = cs * 2.15;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.fillStyle = player ? vis.softBg : 'rgba(148, 163, 184, 0.08)';
    ctx.fill();
    ctx.lineWidth = Math.max(4, cs * (isActive ? 0.2 : 0.16));
    ctx.strokeStyle = player ? vis.fill : palette.tileStroke;
    if (isActive) {
      ctx.shadowColor = vis.glow;
      ctx.shadowBlur = 12 + 8 * Math.sin(clockSec * 5);
    }
    ctx.stroke();
    ctx.restore();

    // Subtle inner filigree ring
    ctx.beginPath();
    ctx.arc(cx, cy, ringR - cs * 0.2, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = player ? vis.light : 'rgba(148, 163, 184, 0.22)';
    ctx.stroke();

    // 4 neat stable pads inside circular yard
    for (const slot of LUDO_STABLE_SLOTS[seat]) {
      const sx = metrics.pad + slot.col * cs;
      const sy = metrics.pad + slot.row * cs;
      ctx.beginPath();
      ctx.arc(sx, sy, cs * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = palette.surfaceBg;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = player ? vis.fill : 'rgba(148, 163, 184, 0.35)';
      ctx.stroke();
    }

    if (player) {
      const labelY = rect.row === 0 ? y + cs * 0.46 : y + h - cs * 0.46;
      const fontPx = Math.max(9, Math.round(cs * 0.31));
      ctx.save();
      ctx.font = `800 ${fontPx}px system-ui, sans-serif`;
      const shortName =
        player.displayName.length > 11
          ? `${player.displayName.slice(0, 10)}...`
          : player.displayName;
      const label = `${shortName} (${player.horsesFinished}/4)`;
      const tw = Math.min(w - 10, ctx.measureText(label).width + 14);
      drawRoundedRect(ctx, cx - tw / 2, labelY - cs * 0.28, tw, cs * 0.56, cs * 0.28);
      ctx.fillStyle = vis.dark;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = isActive ? '#fef08a' : vis.light;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, cx, labelY + 0.5);
      ctx.restore();
    }
  }

  // 2. 56 Quadrant-Colored Circular Track Pips + Bold Spawn Rings + Home Gates
  const startSeatByTile = new Map<number, LudoSeatColor>();
  const gateSeatByTile = new Map<number, LudoSeatColor>();
  for (const s of LUDO_SEAT_ORDER) {
    startSeatByTile.set(LUDO_SEAT_START[s], s);
    gateSeatByTile.set(LUDO_HOME_ENTRY[s], s);
  }

  for (let i = 0; i < LUDO_TRACK_COORDS.length; i += 1) {
    const coord = LUDO_TRACK_COORDS[i];
    const cx = metrics.pad + (coord.col + 0.5) * cs;
    const cy = metrics.pad + (coord.row + 0.5) * cs;

    const pipColor = getTrackPipColor(i);
    const vis = LUDO_SEAT_VISUALS[pipColor];
    const startSeat = startSeatByTile.get(i);
    const gateSeat = gateSeatByTile.get(i);
    const isSafeStar = LUDO_SAFE_STAR_SET.has(i);
    const isBoost = state.mode === 'turbo_arcade' && LUDO_BOOST_TILE_SET.has(i);
    const isLucky = state.mode === 'turbo_arcade' && LUDO_LUCKY_TILE_SET.has(i);

    const pipR = cs * (startSeat ? 0.43 : 0.4);
    ctx.beginPath();
    ctx.arc(cx, cy, pipR, 0, Math.PI * 2);

    if (startSeat) {
      ctx.fillStyle = vis.softBg;
      ctx.fill();
      ctx.lineWidth = Math.max(3.2, cs * 0.13);
      ctx.strokeStyle = vis.fill;
      ctx.stroke();

      // Subtle CCW travel direction chevron inside bold Spawn circle
      const next = getTrackCellCoord(i + 1);
      const ang = Math.atan2(next.row - coord.row, next.col - coord.col);
      drawDirectionArrow(ctx, cx, cy, cs * 0.28, ang, vis.fill);
    } else if (gateSeat) {
      ctx.fillStyle = palette.tileBg;
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, cs * 0.065);
      ctx.strokeStyle = vis.fill;
      ctx.stroke();

      // Subtle inward pointer chevron toward stair 1
      const firstHome = LUDO_HOME_COORDS[gateSeat][0];
      const ang = Math.atan2(firstHome.row - coord.row, firstHome.col - coord.col);
      drawDirectionArrow(ctx, cx, cy, cs * 0.24, ang, vis.fill);
    } else {
      ctx.fillStyle = isSafeStar
        ? palette.safeStarBg
        : isBoost
          ? palette.boostBg
          : isLucky
            ? palette.luckyBg
            : palette.tileBg;
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, cs * 0.06);
      ctx.strokeStyle = vis.fill;
      ctx.stroke();

      if (isSafeStar) {
        const shimmer = 0.9 + 0.1 * Math.sin(clockSec * 3.2 + i);
        drawStarShape(ctx, cx, cy, cs * 0.27 * shimmer, cs * 0.12 * shimmer, 5);
        ctx.fillStyle = palette.safeStarFill;
        ctx.fill();
      } else if (isBoost) {
        ctx.fillStyle = palette.boostAccent;
        ctx.font = `900 ${Math.round(cs * 0.34)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+3', cx, cy + 0.5);
      } else if (isLucky) {
        ctx.fillStyle = palette.luckyAccent;
        ctx.font = `900 ${Math.round(cs * 0.42)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', cx, cy + 0.5);
      }
    }
  }

  // 3. Numbered 1 -> 2 -> 3 -> 4 -> 5 -> 6 Colored Home Ladders
  for (const seat of LUDO_SEAT_ORDER) {
    const vis = LUDO_SEAT_VISUALS[seat];
    const coords = LUDO_HOME_COORDS[seat];
    for (let idx = 0; idx < coords.length; idx += 1) {
      const rank = idx + 1;
      const coord = coords[idx];
      const x = metrics.pad + coord.col * cs;
      const y = metrics.pad + coord.row * cs;
      const flash = stairFlashes.find((f) => f.seatColor === seat && f.homeRank === rank);

      drawRoundedRect(ctx, x + 1.5, y + 1.5, cs - 3, cs - 3, cs * 0.14);
      const stairGrad = ctx.createLinearGradient(x, y, x + cs, y + cs);
      stairGrad.addColorStop(0, vis.fill);
      stairGrad.addColorStop(1, vis.dark);
      ctx.fillStyle = stairGrad;
      ctx.fill();

      if (flash) {
        const glowAlpha = Math.max(0, 1 - flash.elapsed / flash.duration);
        ctx.fillStyle = `rgba(254, 240, 138, ${glowAlpha * 0.78})`;
        ctx.fill();
      }

      ctx.lineWidth = rank >= 3 ? 1.6 : 1.1;
      ctx.strokeStyle = rank >= 3 ? '#fef08a' : 'rgba(255, 255, 255, 0.85)';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(cs * 0.44)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(rank), x + cs / 2, y + cs / 2 + 0.5);
    }
  }

  // 4. Ornate Center Trophy Courtyard (7, 7)
  const hubR = cs * 0.78;
  const isMyRoll = state.phase === 'rolling' && state.currentPlayerId === localActorId;
  ctx.save();
  ctx.beginPath();
  ctx.arc(metrics.centerX, metrics.centerY, hubR, 0, Math.PI * 2);
  ctx.fillStyle = palette.centerBg;
  ctx.fill();
  ctx.lineWidth = isMyRoll ? 3.2 : 2.2;
  ctx.strokeStyle = palette.centerRing;
  if (isMyRoll) {
    ctx.shadowColor = palette.centerRing;
    ctx.shadowBlur = 10 + 6 * Math.sin(clockSec * 5);
  }
  ctx.stroke();

  drawStarShape(ctx, metrics.centerX, metrics.centerY, hubR * 0.74, hubR * 0.34, 8);
  ctx.fillStyle = 'rgba(234, 179, 8, 0.22)';
  ctx.fill();
  ctx.restore();

  if (state.dice.length === 0) {
    ctx.fillStyle = palette.centerRing;
    ctx.font = `900 ${Math.max(9, Math.round(cs * 0.32))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LẮC', metrics.centerX, metrics.centerY + 0.5);
  }
}

let cached25dBoardCanvas: HTMLCanvasElement | null = null;
let cached25dSignature = '';

function getOrPaint25dBoardSurface(
  state: LudoGameState,
  palette: LudoThemePalette,
  metrics: LudoBoardMetrics,
  localActorId: string,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const sig = `${metrics.size}|${state.boardTheme}|${state.mode}|${state.currentPlayerIndex}|${state.phase}|${state.players
    .map((p) => `${p.seatColor}:${p.displayName}:${p.horsesFinished}`)
    .join(',')}`;
  if (cached25dBoardCanvas && cached25dSignature === sig) {
    return cached25dBoardCanvas;
  }
  const off = cached25dBoardCanvas ?? document.createElement('canvas');
  if (off.width !== metrics.size || off.height !== metrics.size) {
    off.width = metrics.size;
    off.height = metrics.size;
  }
  const octx = off.getContext('2d');
  if (!octx) return null;
  octx.clearRect(0, 0, metrics.size, metrics.size);
  paintCanonicalBoardSurface(octx, state, palette, metrics, 0, localActorId, [], true);
  cached25dBoardCanvas = off;
  cached25dSignature = sig;
  return off;
}

function draw25dExtrudedBoard(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  palette: LudoThemePalette,
  metrics: LudoBoardMetrics,
  localActorId: string,
): void {
  const tl = project25dPoint(0, 0, 0, metrics);
  const tr = project25dPoint(metrics.size, 0, 0, metrics);
  const bl = project25dPoint(0, metrics.size, 0, metrics);
  const br = project25dPoint(metrics.size, metrics.size, 0, metrics);
  const depth = Math.max(18, Math.round(metrics.size * 0.045));

  // Velvet tabletop drop shadow under extruded plinth
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bl.x - 10, bl.y + depth + 16);
  ctx.lineTo(br.x + 10, br.y + depth + 16);
  ctx.lineTo(tr.x + 8, tr.y + depth * 0.45);
  ctx.lineTo(tl.x - 8, tl.y + depth * 0.45);
  ctx.closePath();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.56)';
  ctx.fill();
  ctx.restore();

  // Extruded Mahogany Front Bezel Slab (gives genuine 2.5D thickness)
  const frontGrad = ctx.createLinearGradient(bl.x, bl.y, bl.x, bl.y + depth);
  frontGrad.addColorStop(0, palette.frameInner);
  frontGrad.addColorStop(0.45, palette.frameBevel);
  frontGrad.addColorStop(1, palette.frameOuter);
  ctx.beginPath();
  ctx.moveTo(bl.x, bl.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(br.x, br.y + depth);
  ctx.lineTo(bl.x, bl.y + depth);
  ctx.closePath();
  ctx.fillStyle = frontGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = palette.frameTrim;
  ctx.stroke();

  // Side beveled edges
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.lineTo(bl.x, bl.y + depth);
  ctx.lineTo(tl.x, tl.y + depth * 0.6);
  ctx.closePath();
  ctx.fillStyle = palette.frameOuter;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(br.x, br.y + depth);
  ctx.lineTo(tr.x, tr.y + depth * 0.6);
  ctx.closePath();
  ctx.fillStyle = palette.frameOuter;
  ctx.fill();

  // Perspective-warped board top surface via crisp horizontal strips
  const off = getOrPaint25dBoardSurface(state, palette, metrics, localActorId);
  if (off && typeof ctx.drawImage === 'function') {
    const strips = 36;
    const srcH = metrics.size / strips;
    for (let s = 0; s < strips; s += 1) {
      const sy0 = s * srcH;
      const sy1 = (s + 1) * srcH;
      const pL = project25dPoint(0, sy0, 0, metrics);
      const pR = project25dPoint(metrics.size, sy0, 0, metrics);
      const pNext = project25dPoint(0, sy1, 0, metrics);
      const dstW = pR.x - pL.x;
      const dstH = Math.max(1.2, pNext.y - pL.y + 0.75);
      ctx.drawImage(off, 0, sy0, metrics.size, srcH, pL.x, pL.y, dstW, dstH);
    }
  } else {
    // Fallback for minimal mock Canvas2D without drawImage
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fillStyle = palette.surfaceBg;
    ctx.fill();
  }

  // Rising 3D Extruded Home Stair Steps (1 -> 6) so stairs visibly ascend toward center
  const cs = metrics.cellSize;
  for (const seat of LUDO_SEAT_ORDER) {
    const vis = LUDO_SEAT_VISUALS[seat];
    const coords = LUDO_HOME_COORDS[seat];
    for (let idx = 0; idx < coords.length; idx += 1) {
      const rank = idx + 1;
      const c = coords[idx];
      const elev = rank * 3.2;
      const x0 = metrics.pad + c.col * cs + 2;
      const y0 = metrics.pad + c.row * cs + 2;
      const x1 = metrics.pad + (c.col + 1) * cs - 2;
      const y1 = metrics.pad + (c.row + 1) * cs - 2;

      const tTL = project25dPoint(x0, y0, elev, metrics);
      const tTR = project25dPoint(x1, y0, elev, metrics);
      const tBR = project25dPoint(x1, y1, elev, metrics);
      const tBL = project25dPoint(x0, y1, elev, metrics);
      const bBL = project25dPoint(x0, y1, 0, metrics);
      const bBR = project25dPoint(x1, y1, 0, metrics);

      // Extruded stair front riser
      ctx.beginPath();
      ctx.moveTo(tBL.x, tBL.y);
      ctx.lineTo(tBR.x, tBR.y);
      ctx.lineTo(bBR.x, bBR.y);
      ctx.lineTo(bBL.x, bBL.y);
      ctx.closePath();
      ctx.fillStyle = vis.dark;
      ctx.fill();

      // Elevated tread top
      ctx.beginPath();
      ctx.moveTo(tTL.x, tTL.y);
      ctx.lineTo(tTR.x, tTR.y);
      ctx.lineTo(tBR.x, tBR.y);
      ctx.lineTo(tBL.x, tBL.y);
      ctx.closePath();
      ctx.fillStyle = vis.fill;
      ctx.fill();
      ctx.lineWidth = rank >= 3 ? 1.4 : 1;
      ctx.strokeStyle = rank >= 3 ? '#fef08a' : 'rgba(255,255,255,0.85)';
      ctx.stroke();

      const mid = project25dPoint((x0 + x1) * 0.5, (y0 + y1) * 0.5, elev, metrics);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round(cs * 0.36 * mid.scale))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(rank), mid.x, mid.y + 0.5);
    }
  }
}

function drawParticlesAndCallouts(
  ctx: CanvasRenderingContext2D,
  timeline: LudoVisualTimeline,
  metrics: LudoBoardMetrics,
  perspective25d: boolean,
): void {
  for (const pt of timeline.particles) {
    const pos = perspective25d
      ? project25dPoint(pt.x, pt.y, 12, metrics)
      : { x: pt.x, y: pt.y, scale: 1 };
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    if (pt.shape === 'ring') {
      const expand = 1 + (pt.life / pt.maxLife) * 2.6;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, pt.size * expand * pos.scale, 0, Math.PI * 2);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.5, 4 * pt.alpha);
      ctx.stroke();
    } else if (pt.shape === 'star') {
      ctx.translate(pos.x, pos.y);
      ctx.rotate(pt.rotation);
      drawStarShape(ctx, 0, 0, pt.size * pos.scale, pt.size * 0.45 * pos.scale, 5);
      ctx.fillStyle = pt.color;
      ctx.fill();
    } else if (pt.shape === 'rect') {
      ctx.translate(pos.x, pos.y);
      ctx.rotate(pt.rotation);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size * 0.35, pt.size, pt.size * 0.7);
    } else {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, pt.size * pos.scale, 0, Math.PI * 2);
      ctx.fillStyle = pt.color;
      ctx.fill();
    }
    ctx.restore();
  }

  for (const c of timeline.callouts) {
    const progress = c.elapsed / c.duration;
    const alpha = progress > 0.72 ? Math.max(0, (1 - progress) / 0.28) : 1;
    const popScale = progress < 0.14 ? 0.65 + (progress / 0.14) * 0.45 : 1;
    const basePos = perspective25d
      ? project25dPoint(c.x, c.y, 24, metrics)
      : { x: c.x, y: c.y, scale: 1 };
    const clampedX = Math.max(metrics.size * 0.22, Math.min(metrics.size * 0.78, basePos.x));
    const clampedY = Math.max(metrics.size * 0.1, Math.min(metrics.size * 0.9, basePos.y));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(clampedX, clampedY);
    ctx.scale(c.scale * popScale, c.scale * popScale);

    if (c.starburst) {
      drawStarShape(ctx, 0, 0, metrics.cellSize * 1.45, metrics.cellSize * 0.85, 10);
      ctx.fillStyle = c.bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();
    } else {
      ctx.font = `900 ${Math.max(11, Math.round(metrics.cellSize * 0.38))}px system-ui, sans-serif`;
      const tw = ctx.measureText(c.text).width + 20;
      const th = metrics.cellSize * 0.64;
      drawRoundedRect(ctx, -tw / 2, -th / 2, tw, th, th / 2);
      ctx.fillStyle = c.bg;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = c.color;
      ctx.stroke();
    }

    ctx.font = `900 ${Math.max(11, Math.round(metrics.cellSize * 0.38))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 1);
    ctx.restore();
  }
}

export function renderLudoFrame(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  timeline: LudoVisualTimeline,
  canvasWidth: number,
  canvasHeight: number,
  options: LudoRenderOptions,
): LudoBoardMetrics {
  const metrics = computeBoardMetrics(canvasWidth, canvasHeight);
  const palette = LUDO_BOARD_THEMES[state.boardTheme] ?? LUDO_BOARD_THEMES.royal_wood;
  const is25d = Boolean(options.perspective25d);

  ctx.save();
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (timeline.shakeTimer > 0 && !options.reducedMotion) {
    const decay = timeline.shakeTimer / 0.32;
    ctx.translate(
      (Math.random() - 0.5) * 2 * timeline.shakeMag * decay,
      (Math.random() - 0.5) * 2 * timeline.shakeMag * decay,
    );
  }

  if (is25d) {
    draw25dExtrudedBoard(ctx, state, palette, metrics, options.localActorId);
  } else {
    paintCanonicalBoardSurface(
      ctx,
      state,
      palette,
      metrics,
      timeline.clockSec,
      options.localActorId,
      timeline.stairFlashes,
      true,
    );
  }

  const localPlayer = state.players.find((p) => p.id === options.localActorId);
  const isMySelecting =
    state.phase === 'selecting' && state.currentPlayerId === options.localActorId && Boolean(localPlayer);
  const movableSet = new Set(isMySelecting ? state.legalMoves.map((m) => m.horseIndex) : []);

  if (isMySelecting && localPlayer) {
    const previewMove =
      state.legalMoves.find((m) => m.id === options.selectedMoveId) ??
      (options.hoveredHorseIndex !== null
        ? state.legalMoves.find((m) => m.horseIndex === options.hoveredHorseIndex)
        : undefined) ??
      (state.legalMoves.length === 1 ? state.legalMoves[0] : undefined);

    if (previewMove) {
      drawMovePreview(ctx, state, previewMove, localPlayer.seatColor, metrics, timeline.clockSec, is25d);
    }
  }

  const tileGroups = new Map<string, string[]>();
  for (const p of state.players) {
    for (const h of p.horses) {
      if (h.zone === 'track') {
        const key = `t_${h.trackPos}`;
        const list = tileGroups.get(key) ?? [];
        list.push(`${p.id}_${h.index}`);
        tileGroups.set(key, list);
      }
    }
  }

  if (timeline.activeHorse && timeline.activeHorse.trail.length >= 2) {
    const vis = LUDO_SEAT_VISUALS[timeline.activeHorse.seatColor];
    ctx.save();
    for (let i = 1; i < timeline.activeHorse.trail.length; i += 1) {
      const r0 = timeline.activeHorse.trail[i - 1];
      const r1 = timeline.activeHorse.trail[i];
      const p0 = is25d ? project25dPoint(r0.x, r0.y, 8, metrics) : r0;
      const p1 = is25d ? project25dPoint(r1.x, r1.y, 8, metrics) : r1;
      const ratio = i / timeline.activeHorse.trail.length;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = vis.light;
      ctx.globalAlpha = ratio * 0.65;
      ctx.lineWidth = Math.max(2, metrics.cellSize * 0.22 * ratio);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  // Depth-sort all horses back-to-front (essential in 2.5D upright perspective!)
  const pieceRadius = metrics.cellSize * 0.44;
  interface DrawHorseItem {
    sortY: number;
    isAnim: boolean;
    draw: () => void;
  }
  const drawItems: DrawHorseItem[] = [];

  for (const p of state.players) {
    for (const h of p.horses) {
      const animPose = getActiveHorsePose(timeline, p.id, h.index, metrics);
      const isMovable = isMySelecting && p.id === options.localActorId && movableSet.has(h.index);
      const isSelected =
        isMovable &&
        (options.hoveredHorseIndex === h.index ||
          state.legalMoves.some((m) => m.id === options.selectedMoveId && m.horseIndex === h.index));
      const facingYaw = getHorseFacingYaw(h, p.seatColor);
      const facingLeft = Math.cos(facingYaw) < -0.1;

      if (animPose) {
        const proj = is25d
          ? project25dPoint(animPose.x, animPose.y, 0, metrics)
          : { x: animPose.x, y: animPose.y, scale: 1 };
        drawItems.push({
          sortY: proj.y + 1000,
          isAnim: true,
          draw: () =>
            drawChessHorsePiece(ctx, proj.x, proj.y, pieceRadius * proj.scale, p.seatColor, h.index, {
              liftZ: animPose.liftZ * proj.scale,
              scaleX: animPose.scaleX,
              scaleY: animPose.scaleY,
              rotation: animPose.rotation,
              movable: false,
              selected: false,
              locked: h.locked,
              shielded: h.shielded,
              dizzy: animPose.dizzy,
              clockSec: timeline.clockSec,
              facingLeft,
              perspective25d: is25d,
            }),
        });
        continue;
      }

      const gKey = h.zone === 'track' ? `t_${h.trackPos}` : '';
      const group = gKey ? tileGroups.get(gKey) : undefined;
      const idxInGroup = group ? Math.max(0, group.indexOf(`${p.id}_${h.index}`)) : 0;
      const pt = resolveHorseCanvasPoint(h, p.seatColor, metrics, idxInGroup, group?.length ?? 1);
      const stairElev = is25d && h.zone === 'home' ? h.homeRank * 3.2 : 0;
      const proj = is25d
        ? project25dPoint(pt.x, pt.y, stairElev, metrics)
        : { x: pt.x, y: pt.y, scale: 1 };
      const idleBob = options.reducedMotion
        ? 0
        : isMovable
          ? Math.abs(Math.sin(timeline.clockSec * 5.2 + h.index)) * metrics.cellSize * 0.16
          : Math.sin(timeline.clockSec * 2.4 + h.index * 1.3 + p.seatIndex) * 1.5;

      drawItems.push({
        sortY: proj.y,
        isAnim: false,
        draw: () =>
          drawChessHorsePiece(ctx, proj.x, proj.y, pieceRadius * proj.scale, p.seatColor, h.index, {
            liftZ: Math.max(0, idleBob) * proj.scale,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            movable: isMovable,
            selected: isSelected,
            locked: h.locked,
            shielded: h.shielded,
            dizzy: false,
            clockSec: timeline.clockSec,
            facingLeft,
            perspective25d: is25d,
          }),
      });
    }
  }

  drawItems.sort((a, b) => a.sortY - b.sortY);
  for (const item of drawItems) item.draw();

  drawDiceTray(ctx, state, timeline, metrics, is25d);
  drawParticlesAndCallouts(ctx, timeline, metrics, is25d);

  ctx.restore();
  return metrics;
}
