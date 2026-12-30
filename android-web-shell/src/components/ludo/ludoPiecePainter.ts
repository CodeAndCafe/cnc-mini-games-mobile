import type { LudoVisualTimeline } from './ludoAnimations';
import {
  LUDO_SEAT_VISUALS,
  resolveHorseCanvasPoint,
  resolvePathPointCanvas,
  type LudoBoardMetrics,
} from './ludoBoardLayout';
import type { LudoGameState, LudoLegalMove, LudoSeatColor } from './ludoTypes';

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / points) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawMovePreview(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  move: LudoLegalMove,
  seatColor: LudoSeatColor,
  metrics: LudoBoardMetrics,
  clockSec: number,
): void {
  const player = state.players.find((p) => p.seatColor === seatColor);
  const horse = player?.horses[move.horseIndex];
  if (!player || !horse || move.path.length === 0) return;

  const startPt = resolveHorseCanvasPoint(horse, seatColor, metrics);
  const pts = [
    startPt,
    ...move.path.map((node) => resolvePathPointCanvas(node, metrics, seatColor, move.horseIndex)),
  ];

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  const strokeColor = move.willCapture
    ? '#ef4444'
    : move.willCrown
      ? '#eab308'
      : '#10b981';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(3, metrics.cellSize * 0.12);
  ctx.setLineDash([metrics.cellSize * 0.24, metrics.cellSize * 0.16]);
  ctx.lineDashOffset = -clockSec * 36;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  const dest = pts[pts.length - 1];
  const pulse = 0.85 + 0.18 * Math.sin(clockSec * 7);
  const r = metrics.cellSize * 0.44 * pulse;

  ctx.save();
  ctx.beginPath();
  ctx.arc(dest.x, dest.y, r, 0, Math.PI * 2);
  ctx.fillStyle = move.willCapture
    ? 'rgba(239, 68, 68, 0.28)'
    : move.willCrown
      ? 'rgba(234, 179, 8, 0.34)'
      : 'rgba(16, 185, 129, 0.26)';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  const tag = move.willCapture ? 'ĐÁ!' : move.willCrown ? 'VỀ ĐÍCH!' : 'ĐI';
  ctx.font = `900 ${Math.max(9, Math.round(metrics.cellSize * 0.28))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(tag).width + 10;
  drawRoundedRect(ctx, dest.x - tw / 2, dest.y - metrics.cellSize * 0.88, tw, metrics.cellSize * 0.42, 6);
  ctx.fillStyle = strokeColor;
  ctx.fill();
  ctx.fillStyle = move.willCrown ? '#1e293b' : '#ffffff';
  ctx.fillText(tag, dest.x, dest.y - metrics.cellSize * 0.67);
  ctx.restore();
}

export function drawChessHorsePiece(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  seatColor: LudoSeatColor,
  horseIndex: number,
  opts: {
    liftZ: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
    movable: boolean;
    selected: boolean;
    locked: boolean;
    shielded: boolean;
    dizzy: boolean;
    clockSec: number;
  },
): void {
  const vis = LUDO_SEAT_VISUALS[seatColor];

  const shadowScale = Math.max(0.45, 1 - opts.liftZ / (radius * 4.5));
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 0.45, radius * 0.82 * shadowScale, radius * 0.36 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.44)';
  ctx.fill();
  ctx.restore();

  if (opts.movable) {
    const haloPulse = 0.9 + 0.18 * Math.sin(opts.clockSec * 6.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y + radius * 0.1, radius * (opts.selected ? 1.32 : 1.16) * haloPulse, 0, Math.PI * 2);
    ctx.strokeStyle = opts.selected ? '#fef08a' : vis.light;
    ctx.lineWidth = opts.selected ? 3.2 : 2.2;
    ctx.shadowColor = opts.selected ? '#eab308' : vis.glow;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y - opts.liftZ);
  ctx.rotate(opts.rotation);
  ctx.scale(opts.scaleX, opts.scaleY);

  ctx.beginPath();
  ctx.arc(0, radius * 0.16, radius * 0.78, 0, Math.PI * 2);
  const baseGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.1, radius * 0.1, 0, radius * 0.16, radius * 0.85);
  baseGrad.addColorStop(0, vis.light);
  baseGrad.addColorStop(0.55, vis.fill);
  baseGrad.addColorStop(1, vis.dark);
  ctx.fillStyle = baseGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = opts.locked ? '#fef08a' : '#ffffff';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-radius * 0.42, radius * 0.36);
  ctx.lineTo(radius * 0.42, radius * 0.36);
  ctx.quadraticCurveTo(radius * 0.38, -radius * 0.05, radius * 0.22, -radius * 0.25);
  ctx.quadraticCurveTo(radius * 0.52, -radius * 0.35, radius * 0.44, -radius * 0.62);
  ctx.quadraticCurveTo(radius * 0.15, -radius * 0.88, -radius * 0.15, -radius * 0.76);
  ctx.lineTo(-radius * 0.28, -radius * 0.92);
  ctx.lineTo(-radius * 0.34, -radius * 0.56);
  ctx.quadraticCurveTo(-radius * 0.52, -radius * 0.12, -radius * 0.42, radius * 0.36);
  ctx.closePath();
  ctx.fillStyle = vis.fill;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = vis.text;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(radius * 0.12, -radius * 0.5, Math.max(1.5, radius * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(8, Math.round(radius * 0.58))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(horseIndex + 1), 0, radius * 0.08);

  if (opts.shielded) {
    ctx.beginPath();
    ctx.arc(0, -radius * 0.12, radius * 1.12, 0, Math.PI * 2);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  if (opts.locked) {
    const bob = Math.sin(opts.clockSec * 4.5 + horseIndex) * 2.2;
    const cy = -radius * 1.18 + bob;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.42, cy + radius * 0.22);
    ctx.lineTo(-radius * 0.5, cy - radius * 0.18);
    ctx.lineTo(-radius * 0.18, cy + radius * 0.02);
    ctx.lineTo(0, cy - radius * 0.28);
    ctx.lineTo(radius * 0.18, cy + radius * 0.02);
    ctx.lineTo(radius * 0.5, cy - radius * 0.18);
    ctx.lineTo(radius * 0.42, cy + radius * 0.22);
    ctx.closePath();
    ctx.fillStyle = '#eab308';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#fef9c3';
    ctx.stroke();
  }

  if (opts.dizzy) {
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.round(radius * 0.7)}px system-ui, sans-serif`;
    ctx.fillText('★', -radius * 0.8, -radius * 0.9);
    ctx.fillText('✦', radius * 0.8, -radius * 0.7);
  }

  ctx.restore();
}

function draw3dDie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  value: number,
  liftZ: number,
  angle: number,
  goldenGlow: boolean,
): void {
  const half = size / 2;
  const shadowScale = Math.max(0.45, 1 - liftZ / (size * 2.4));

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy + half * 0.72, half * 0.95 * shadowScale, half * 0.36 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.46)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy - liftZ);
  ctx.rotate(angle);

  if (goldenGlow) {
    ctx.shadowColor = '#eab308';
    ctx.shadowBlur = 18;
  }

  drawRoundedRect(ctx, -half, -half + 3, size, size, size * 0.22);
  ctx.fillStyle = goldenGlow ? '#b45309' : '#cbd5e1';
  ctx.fill();

  drawRoundedRect(ctx, -half, -half, size, size, size * 0.22);
  const faceGrad = ctx.createLinearGradient(-half, -half, half, half);
  faceGrad.addColorStop(0, goldenGlow ? '#fef9c3' : '#ffffff');
  faceGrad.addColorStop(1, goldenGlow ? '#fde047' : '#e2e8f0');
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = goldenGlow ? '#d97706' : '#94a3b8';
  ctx.stroke();

  const pipR = size * 0.095;
  const off = size * 0.25;
  const pipMap: Record<number, Array<[number, number]>> = {
    1: [[0, 0]],
    2: [[-off, -off], [off, off]],
    3: [[-off, -off], [0, 0], [off, off]],
    4: [[-off, -off], [off, -off], [-off, off], [off, off]],
    5: [[-off, -off], [off, -off], [0, 0], [-off, off], [off, off]],
    6: [[-off, -off], [off, -off], [-off, 0], [off, 0], [-off, off], [off, off]],
  };
  const coords = pipMap[Math.max(1, Math.min(6, value))] ?? pipMap[1];
  for (const [px, py] of coords) {
    ctx.beginPath();
    ctx.arc(px, py, pipR, 0, Math.PI * 2);
    ctx.fillStyle = value === 1 || value === 6 ? '#dc2626' : '#1e293b';
    ctx.fill();
  }
  ctx.restore();
}

export function drawDiceTray(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  timeline: LudoVisualTimeline,
  metrics: LudoBoardMetrics,
): void {
  const anim = timeline.activeDice;
  const values = anim ? anim.displayDice : state.dice;
  if (values.length === 0) return;

  const dieSize = metrics.cellSize * 0.92;
  const gap = values.length === 2 ? dieSize * 0.64 : 0;
  const isSpecial = anim
    ? anim.isDouble || anim.isOneSix
    : values.length === 2 &&
      (values[0] === values[1] ||
        (values[0] === 1 && values[1] === 6) ||
        (values[0] === 6 && values[1] === 1));

  if (isSpecial) {
    ctx.save();
    ctx.translate(metrics.centerX, metrics.centerY);
    ctx.rotate(timeline.clockSec * 1.4);
    for (let r = 0; r < 10; r += 1) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dieSize * 0.14, -dieSize * 1.45);
      ctx.lineTo(dieSize * 0.14, -dieSize * 1.45);
      ctx.closePath();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.fill();
    }
    ctx.restore();
  }

  for (let i = 0; i < values.length; i += 1) {
    const baseCx = metrics.centerX + (values.length === 2 ? (i === 0 ? -gap : gap) : 0);
    const baseCy = metrics.centerY;
    let liftZ = 0;
    let angle = 0;
    let offsetX = 0;

    if (anim) {
      const t = Math.min(1, anim.elapsed / Math.max(0.01, anim.duration));
      const bounceWave = Math.abs(Math.sin(t * Math.PI * 3));
      const decay = Math.pow(1 - t, 1.35);
      liftZ = bounceWave * decay * metrics.cellSize * 2.1;
      angle = (1 - t) * Math.PI * (i === 0 ? 4 : -4);
      offsetX = (1 - t) * (i === 0 ? -metrics.cellSize * 0.7 : metrics.cellSize * 0.7);
    }

    const used = !anim && state.diceUsed[i];
    ctx.save();
    if (used) ctx.globalAlpha = 0.45;
    draw3dDie(ctx, baseCx + offsetX, baseCy, dieSize, values[i], liftZ, angle, isSpecial);
    ctx.restore();
  }
}
