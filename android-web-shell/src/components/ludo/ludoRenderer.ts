import { getActiveHorsePose, type LudoVisualTimeline } from './ludoAnimations';
import {
  computeBoardMetrics,
  gridCenterToCanvas,
  LUDO_BOARD_THEMES,
  LUDO_HOME_COORDS,
  LUDO_PADDOCK_RECTS,
  LUDO_SEAT_VISUALS,
  LUDO_STABLE_SLOTS,
  LUDO_TRACK_COORDS,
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
}

function drawPaddocks(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  palette: LudoThemePalette,
  metrics: LudoBoardMetrics,
  clockSec: number,
): void {
  const cs = metrics.cellSize;
  const activeSeat = state.players[state.currentPlayerIndex]?.seatColor;

  for (const seat of LUDO_SEAT_ORDER) {
    const rect = LUDO_PADDOCK_RECTS[seat];
    const vis = LUDO_SEAT_VISUALS[seat];
    const player = state.players.find((p) => p.seatColor === seat);
    const isActive = Boolean(player && activeSeat === seat && state.phase !== 'finished');

    const x = metrics.pad + rect.col * cs + 2;
    const y = metrics.pad + rect.row * cs + 2;
    const w = rect.cols * cs - 4;
    const h = rect.rows * cs - 4;

    drawRoundedRect(ctx, x, y, w, h, cs * 0.45);
    ctx.fillStyle = palette.paddockFloor;
    ctx.fill();

    drawRoundedRect(ctx, x + cs * 0.28, y + cs * 0.28, w - cs * 0.56, h - cs * 0.56, cs * 0.32);
    ctx.fillStyle = player ? vis.softBg : 'rgba(148, 163, 184, 0.08)';
    ctx.fill();

    drawRoundedRect(ctx, x, y, w, h, cs * 0.45);
    ctx.lineWidth = isActive ? 3.5 : 1.6;
    ctx.strokeStyle = isActive ? vis.light : player ? vis.fill : palette.tileStroke;
    if (isActive) {
      const pulse = 0.55 + 0.45 * Math.sin(clockSec * 5.2);
      ctx.save();
      ctx.shadowColor = vis.glow;
      ctx.shadowBlur = 10 + pulse * 12;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.stroke();
    }

    for (const slot of LUDO_STABLE_SLOTS[seat]) {
      const sx = metrics.pad + slot.col * cs;
      const sy = metrics.pad + slot.row * cs;
      ctx.beginPath();
      ctx.arc(sx, sy, cs * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = player ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = player ? vis.fill : 'rgba(148, 163, 184, 0.25)';
      ctx.stroke();
    }

    if (player) {
      const labelY = rect.row === 0 ? y + cs * 0.52 : y + h - cs * 0.52;
      ctx.save();
      ctx.font = `800 ${Math.max(9, Math.round(cs * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = vis.text;
      const shortName =
        player.displayName.length > 13
          ? `${player.displayName.slice(0, 12)}...`
          : player.displayName;
      ctx.fillText(`${shortName} (${player.horsesFinished}/4)`, x + w / 2, labelY);
      ctx.restore();
    }
  }
}

function drawTrackAndHomeTiles(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  palette: LudoThemePalette,
  metrics: LudoBoardMetrics,
  timeline: LudoVisualTimeline,
  localActorId: string,
): void {
  const cs = metrics.cellSize;
  const startSeatByTile = new Map<number, LudoSeatColor>();
  for (const s of LUDO_SEAT_ORDER) startSeatByTile.set(LUDO_SEAT_START[s], s);

  for (let i = 0; i < LUDO_TRACK_COORDS.length; i += 1) {
    const coord = LUDO_TRACK_COORDS[i];
    const x = metrics.pad + coord.col * cs;
    const y = metrics.pad + coord.row * cs;
    const cx = x + cs / 2;
    const cy = y + cs / 2;

    const startSeat = startSeatByTile.get(i);
    const isSafeStar = LUDO_SAFE_STAR_SET.has(i);
    const isBoost = state.mode === 'turbo_arcade' && LUDO_BOOST_TILE_SET.has(i);
    const isLucky = state.mode === 'turbo_arcade' && LUDO_LUCKY_TILE_SET.has(i);

    let bg = i % 2 === 0 ? palette.tileBg : palette.tileAltBg;
    if (startSeat) bg = LUDO_SEAT_VISUALS[startSeat].fill;
    else if (isSafeStar) bg = palette.safeStarBg;
    else if (isBoost) bg = palette.boostBg;
    else if (isLucky) bg = palette.luckyBg;

    drawRoundedRect(ctx, x + 1, y + 1, cs - 2, cs - 2, cs * 0.16);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.tileStroke;
    ctx.stroke();

    if (startSeat) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(cs * 0.42)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▶', cx, cy + 0.5);
    } else if (isSafeStar) {
      const shimmer = 0.88 + 0.14 * Math.sin(timeline.clockSec * 3.4 + i);
      drawStarShape(ctx, cx, cy, cs * 0.34 * shimmer, cs * 0.15 * shimmer, 5);
      ctx.fillStyle = palette.safeStarFill;
      ctx.fill();
    } else if (isBoost) {
      ctx.fillStyle = palette.boostAccent;
      ctx.font = `900 ${Math.round(cs * 0.36)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+3', cx, cy + 0.5);
    } else if (isLucky) {
      ctx.fillStyle = palette.luckyAccent;
      ctx.font = `900 ${Math.round(cs * 0.46)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + 0.5);
    }
  }

  for (const seat of LUDO_SEAT_ORDER) {
    const vis = LUDO_SEAT_VISUALS[seat];
    const coords = LUDO_HOME_COORDS[seat];
    for (let idx = 0; idx < coords.length; idx += 1) {
      const rank = idx + 1;
      const coord = coords[idx];
      const x = metrics.pad + coord.col * cs;
      const y = metrics.pad + coord.row * cs;
      const flash = timeline.stairFlashes.find(
        (f) => f.seatColor === seat && f.homeRank === rank,
      );

      drawRoundedRect(ctx, x + 1.2, y + 1.2, cs - 2.4, cs - 2.4, cs * 0.18);
      ctx.fillStyle = rank >= 3 ? vis.fill : vis.dark;
      ctx.globalAlpha = rank >= 3 ? 0.92 : 0.72;
      ctx.fill();
      ctx.globalAlpha = 1;

      if (flash) {
        const glowAlpha = Math.max(0, 1 - flash.elapsed / flash.duration);
        ctx.fillStyle = `rgba(254, 240, 138, ${glowAlpha * 0.78})`;
        ctx.fill();
      }

      ctx.lineWidth = rank >= 3 ? 1.5 : 1;
      ctx.strokeStyle = rank >= 3 ? '#fef08a' : vis.light;
      ctx.stroke();

      ctx.fillStyle = rank >= 3 ? '#ffffff' : vis.text;
      ctx.font = `900 ${Math.round(cs * 0.36)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(rank), x + cs / 2, y + cs / 2 + 0.5);
    }
  }

  const hubR = cs * 0.76;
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
    ctx.shadowBlur = 10 + 6 * Math.sin(timeline.clockSec * 5);
  }
  ctx.stroke();
  ctx.restore();

  if (state.dice.length === 0 && !timeline.activeDice) {
    ctx.fillStyle = palette.centerRing;
    ctx.font = `900 ${Math.max(9, Math.round(cs * 0.32))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LẮC', metrics.centerX, metrics.centerY + 0.5);
  }
}

function drawParticlesAndCallouts(
  ctx: CanvasRenderingContext2D,
  timeline: LudoVisualTimeline,
  metrics: LudoBoardMetrics,
): void {
  for (const pt of timeline.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    if (pt.shape === 'ring') {
      const expand = 1 + (pt.life / pt.maxLife) * 2.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * expand, 0, Math.PI * 2);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.5, 4 * pt.alpha);
      ctx.stroke();
    } else if (pt.shape === 'star') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation);
      drawStarShape(ctx, 0, 0, pt.size, pt.size * 0.45, 5);
      ctx.fillStyle = pt.color;
      ctx.fill();
    } else if (pt.shape === 'rect') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size * 0.35, pt.size, pt.size * 0.7);
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fillStyle = pt.color;
      ctx.fill();
    }
    ctx.restore();
  }

  for (const c of timeline.callouts) {
    const progress = c.elapsed / c.duration;
    const alpha = progress > 0.72 ? Math.max(0, (1 - progress) / 0.28) : 1;
    const popScale = progress < 0.14 ? 0.65 + (progress / 0.14) * 0.45 : 1;
    const clampedX = Math.max(metrics.size * 0.22, Math.min(metrics.size * 0.78, c.x));
    const clampedY = Math.max(metrics.size * 0.1, Math.min(metrics.size * 0.9, c.y));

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

  ctx.save();
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (timeline.shakeTimer > 0 && !options.reducedMotion) {
    const decay = timeline.shakeTimer / 0.32;
    ctx.translate(
      (Math.random() - 0.5) * 2 * timeline.shakeMag * decay,
      (Math.random() - 0.5) * 2 * timeline.shakeMag * decay,
    );
  }

  ctx.fillStyle = palette.frameOuter;
  drawRoundedRect(ctx, 0, 0, canvasWidth, canvasHeight, 16);
  ctx.fill();

  const innerPad = Math.max(4, metrics.pad * 0.45);
  ctx.fillStyle = palette.frameInner;
  drawRoundedRect(ctx, innerPad, innerPad, canvasWidth - innerPad * 2, canvasHeight - innerPad * 2, 12);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.frameTrim;
  ctx.stroke();

  ctx.fillStyle = palette.boardBg;
  ctx.fillRect(metrics.pad, metrics.pad, metrics.boardSize, metrics.boardSize);

  drawPaddocks(ctx, state, palette, metrics, timeline.clockSec);
  drawTrackAndHomeTiles(ctx, state, palette, metrics, timeline, options.localActorId);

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
      drawMovePreview(ctx, state, previewMove, localPlayer.seatColor, metrics, timeline.clockSec);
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
      const p0 = timeline.activeHorse.trail[i - 1];
      const p1 = timeline.activeHorse.trail[i];
      const ratio = i / timeline.activeHorse.trail.length;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = vis.light;
      ctx.globalAlpha = ratio * 0.65;
      ctx.lineWidth = Math.max(2, metrics.cellSize * 0.24 * ratio);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  const pieceRadius = metrics.cellSize * 0.41;
  const deferredDraws: Array<() => void> = [];

  for (const p of state.players) {
    for (const h of p.horses) {
      const animPose = getActiveHorsePose(timeline, p.id, h.index, metrics);
      const isMovable = isMySelecting && p.id === options.localActorId && movableSet.has(h.index);
      const isSelected =
        isMovable &&
        (options.hoveredHorseIndex === h.index ||
          state.legalMoves.some((m) => m.id === options.selectedMoveId && m.horseIndex === h.index));

      const drawFn = () => {
        if (animPose) {
          drawChessHorsePiece(ctx, animPose.x, animPose.y, pieceRadius, p.seatColor, h.index, {
            liftZ: animPose.liftZ,
            scaleX: animPose.scaleX,
            scaleY: animPose.scaleY,
            rotation: animPose.rotation,
            movable: false,
            selected: false,
            locked: h.locked,
            shielded: h.shielded,
            dizzy: animPose.dizzy,
            clockSec: timeline.clockSec,
          });
          return;
        }
        const gKey = h.zone === 'track' ? `t_${h.trackPos}` : '';
        const group = gKey ? tileGroups.get(gKey) : undefined;
        const idxInGroup = group ? Math.max(0, group.indexOf(`${p.id}_${h.index}`)) : 0;
        const pt = resolveHorseCanvasPoint(h, p.seatColor, metrics, idxInGroup, group?.length ?? 1);
        const idleBob = options.reducedMotion
          ? 0
          : isMovable
            ? Math.abs(Math.sin(timeline.clockSec * 5.2 + h.index)) * metrics.cellSize * 0.16
            : Math.sin(timeline.clockSec * 2.4 + h.index * 1.3 + p.seatIndex) * 1.6;
        drawChessHorsePiece(ctx, pt.x, pt.y, pieceRadius, p.seatColor, h.index, {
          liftZ: Math.max(0, idleBob),
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          movable: isMovable,
          selected: isSelected,
          locked: h.locked,
          shielded: h.shielded,
          dizzy: false,
          clockSec: timeline.clockSec,
        });
      };

      if (animPose) deferredDraws.push(drawFn);
      else drawFn();
    }
  }
  for (const fn of deferredDraws) fn();

  drawDiceTray(ctx, state, timeline, metrics);
  drawParticlesAndCallouts(ctx, timeline, metrics);

  ctx.restore();
  return metrics;
}

export function getTrackCenterCanvas(
  trackPos: number,
  metrics: LudoBoardMetrics,
): { x: number; y: number } {
  const coord = LUDO_TRACK_COORDS[((trackPos % 56) + 56) % 56];
  return gridCenterToCanvas(coord.col, coord.row, metrics);
}
