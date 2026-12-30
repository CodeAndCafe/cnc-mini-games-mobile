import type { LudoVisualTimeline } from './ludoAnimations';
import {
  LUDO_SEAT_VISUALS,
  project25dPoint,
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
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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
  perspective25d = false,
): void {
  const player = state.players.find((p) => p.seatColor === seatColor);
  const horse = player?.horses[move.horseIndex];
  if (!player || !horse || move.path.length === 0) return;

  const rawStart = resolveHorseCanvasPoint(horse, seatColor, metrics);
  const rawPts = [
    rawStart,
    ...move.path.map((node) => resolvePathPointCanvas(node, metrics, seatColor, move.horseIndex)),
  ];
  const pts = perspective25d
    ? rawPts.map((p, idx) => {
        const node = idx > 0 ? move.path[idx - 1] : null;
        const elev = node?.zone === 'home' && node.homeRank ? node.homeRank * 3.5 : 0;
        return project25dPoint(p.x, p.y, elev, metrics);
      })
    : rawPts.map((p) => ({ x: p.x, y: p.y, scale: 1 }));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  const strokeColor = move.willCapture
    ? '#e11d48'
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
  const pulse = 0.88 + 0.16 * Math.sin(clockSec * 7);
  const r = metrics.cellSize * 0.44 * pulse * dest.scale;

  // Highlight EVERY opponent along the pass-through path that will be swept & kicked!
  if (move.captureTargets && move.captureTargets.length > 0) {
    const destTrackPos = move.targetTrack;
    for (const ct of move.captureTargets) {
      if (ct.trackPos === destTrackPos) continue;
      const rawPt = resolvePathPointCanvas({ zone: 'track', trackPos: ct.trackPos }, metrics, seatColor);
      const cp = perspective25d
        ? project25dPoint(rawPt.x, rawPt.y, 0, metrics)
        : { x: rawPt.x, y: rawPt.y, scale: 1 };
      const cr = metrics.cellSize * 0.46 * pulse * cp.scale;
      ctx.save();
      ctx.beginPath();
      if (perspective25d) ctx.ellipse(cp.x, cp.y, cr, cr * 0.68, 0, 0, Math.PI * 2);
      else ctx.arc(cp.x, cp.y, cr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(225, 29, 72, 0.3)';
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#e11d48';
      ctx.stroke();

      const cFont = Math.max(8, Math.round(metrics.cellSize * 0.25 * cp.scale));
      ctx.font = `900 ${cFont}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ctw = ctx.measureText('ĐÁ!').width + 8;
      const cbh = metrics.cellSize * 0.38 * cp.scale;
      drawRoundedRect(ctx, cp.x - ctw / 2, cp.y - metrics.cellSize * 0.84 * cp.scale, ctw, cbh, 5);
      ctx.fillStyle = '#e11d48';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText('ĐÁ!', cp.x, cp.y - metrics.cellSize * 0.84 * cp.scale + cbh * 0.52);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.beginPath();
  if (perspective25d) {
    ctx.ellipse(dest.x, dest.y, r, r * 0.68, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(dest.x, dest.y, r, 0, Math.PI * 2);
  }
  ctx.fillStyle = move.willCapture
    ? 'rgba(225, 29, 72, 0.28)'
    : move.willCrown
      ? 'rgba(234, 179, 8, 0.34)'
      : 'rgba(16, 185, 129, 0.26)';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  const kickCount = move.captureTargets?.length ?? (move.willCapture ? 1 : 0);
  const tag =
    kickCount >= 2 ? `ĐÁ x${kickCount}!` : move.willCapture ? 'ĐÁ!' : move.willCrown ? 'VỀ ĐÍCH!' : 'ĐI';
  const fontPx = Math.max(9, Math.round(metrics.cellSize * 0.28 * dest.scale));
  ctx.font = `900 ${fontPx}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(tag).width + 10;
  const bh = metrics.cellSize * 0.42 * dest.scale;
  drawRoundedRect(ctx, dest.x - tw / 2, dest.y - metrics.cellSize * 0.92 * dest.scale, tw, bh, 6);
  ctx.fillStyle = strokeColor;
  ctx.fill();
  ctx.fillStyle = move.willCrown ? '#1e293b' : '#ffffff';
  ctx.fillText(tag, dest.x, dest.y - metrics.cellSize * 0.92 * dest.scale + bh * 0.52);
  ctx.restore();
}

export interface HorsePieceDrawOpts {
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
  facingLeft?: boolean;
  perspective25d?: boolean;
}

/**
 * Studio-HD Sculpted Staunton Chess-Knight Figurine (Quan Co Ca Ngua).
 * Turned tiered pedestal + metallic gold collar + arched stallion neck + layered mane +
 * chiseled muzzle & ears + glossy ceramic specular highlight + clean pedestal index badge.
 */
export function drawChessHorsePiece(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  seatColor: LudoSeatColor,
  horseIndex: number,
  opts: HorsePieceDrawOpts,
): void {
  const vis = LUDO_SEAT_VISUALS[seatColor];
  const is25d = Boolean(opts.perspective25d);
  const tall = is25d ? 1.24 : 1.04;
  const groundY = y + radius * (is25d ? 0.22 : 0.42);
  const shadowScale = Math.max(0.42, 1 - opts.liftZ / (radius * 4.8));

  // 1. Soft Ambient-Occlusion Ground Contact Shadow
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(
    x,
    groundY,
    radius * 0.88 * shadowScale,
    radius * (is25d ? 0.34 : 0.4) * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.fill();
  ctx.restore();

  // 2. Pulsing Movable / Selected Ring on Board Plane
  if (opts.movable) {
    const haloPulse = 0.92 + 0.14 * Math.sin(opts.clockSec * 6.4);
    const hr = radius * (opts.selected ? 1.3 : 1.15) * haloPulse;
    ctx.save();
    ctx.beginPath();
    if (is25d) {
      ctx.ellipse(x, groundY - radius * 0.04, hr, hr * 0.56, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(x, y + radius * 0.12, hr, 0, Math.PI * 2);
    }
    ctx.strokeStyle = opts.selected ? '#fef08a' : vis.light;
    ctx.lineWidth = opts.selected ? 3.2 : 2.3;
    ctx.shadowColor = opts.selected ? '#eab308' : vis.glow;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Figurine Body Transform (with hop lift, squash-stretch, optional flip)
  ctx.save();
  ctx.translate(x, y - opts.liftZ);
  ctx.rotate(opts.rotation);
  ctx.scale(opts.scaleX, opts.scaleY);

  // Turned Pedestal Base (dark underside + domed lacquered foot)
  const baseY = radius * (is25d ? 0.14 : 0.28);
  ctx.beginPath();
  ctx.ellipse(0, baseY + radius * 0.12, radius * 0.78, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = vis.dark;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(0, baseY, radius * 0.76, radius * 0.32, 0, 0, Math.PI * 2);
  const pedGrad = ctx.createRadialGradient(
    -radius * 0.24,
    baseY - radius * 0.12,
    radius * 0.08,
    0,
    baseY,
    radius * 0.82,
  );
  pedGrad.addColorStop(0, vis.light);
  pedGrad.addColorStop(0.55, vis.fill);
  pedGrad.addColorStop(1, vis.dark);
  ctx.fillStyle = pedGrad;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = opts.locked ? '#fef08a' : 'rgba(255, 255, 255, 0.75)';
  ctx.stroke();

  // Metallic Gold Pedestal Collar Ring
  const collarY = baseY - radius * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, collarY, radius * 0.56, radius * 0.2, 0, 0, Math.PI * 2);
  const goldGrad = ctx.createLinearGradient(-radius * 0.56, collarY, radius * 0.56, collarY);
  goldGrad.addColorStop(0, '#92400e');
  goldGrad.addColorStop(0.32, '#fef08a');
  goldGrad.addColorStop(0.62, '#eab308');
  goldGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#fef9c3';
  ctx.stroke();

  // Sculpted Stallion Head & Arched Neck Silhouette (flippable for CCW facing)
  ctx.save();
  if (opts.facingLeft) ctx.scale(-1, 1);

  const neckBotY = collarY - radius * 0.02;
  const topH = radius * 1.16 * tall;

  // Back ear (darker for 3D depth)
  ctx.beginPath();
  ctx.moveTo(-radius * 0.12, neckBotY - topH * 0.74);
  ctx.lineTo(-radius * 0.28, neckBotY - topH * 1.02);
  ctx.lineTo(radius * 0.02, neckBotY - topH * 0.84);
  ctx.closePath();
  ctx.fillStyle = vis.dark;
  ctx.fill();

  // Flowing sculpted mane crest along back of neck
  ctx.beginPath();
  ctx.moveTo(-radius * 0.44, neckBotY);
  ctx.quadraticCurveTo(-radius * 0.64, neckBotY - topH * 0.34, -radius * 0.48, neckBotY - topH * 0.72);
  ctx.quadraticCurveTo(-radius * 0.34, neckBotY - topH * 0.94, -radius * 0.1, neckBotY - topH * 0.86);
  ctx.lineTo(-radius * 0.14, neckBotY - topH * 0.18);
  ctx.closePath();
  ctx.fillStyle = vis.dark;
  ctx.fill();

  // Main Sculpted Chess-Knight Body, Arched Neck, Forehead, Tapered Muzzle & Jaw
  ctx.beginPath();
  ctx.moveTo(-radius * 0.42, neckBotY);
  ctx.lineTo(radius * 0.42, neckBotY);
  // Proud muscular chest curving up to throat
  ctx.quadraticCurveTo(radius * 0.48, neckBotY - topH * 0.28, radius * 0.2, neckBotY - topH * 0.46);
  // Under-jaw & mouth indent
  ctx.quadraticCurveTo(radius * 0.36, neckBotY - topH * 0.5, radius * 0.54, neckBotY - topH * 0.44);
  // Tapered stallion muzzle / snout tip
  ctx.quadraticCurveTo(radius * 0.66, neckBotY - topH * 0.52, radius * 0.58, neckBotY - topH * 0.64);
  // Bridge of nose to brow
  ctx.quadraticCurveTo(radius * 0.34, neckBotY - topH * 0.76, radius * 0.18, neckBotY - topH * 0.88);
  // Front pointed ear
  ctx.lineTo(radius * 0.04, neckBotY - topH * 1.05);
  ctx.lineTo(-radius * 0.08, neckBotY - topH * 0.86);
  // Arched mane crest down to pedestal shoulder
  ctx.quadraticCurveTo(-radius * 0.48, neckBotY - topH * 0.72, -radius * 0.48, neckBotY - topH * 0.3);
  ctx.quadraticCurveTo(-radius * 0.48, neckBotY - topH * 0.1, -radius * 0.42, neckBotY);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(
    -radius * 0.5,
    neckBotY - topH,
    radius * 0.55,
    neckBotY,
  );
  bodyGrad.addColorStop(0, vis.specular);
  bodyGrad.addColorStop(0.24, vis.light);
  bodyGrad.addColorStop(0.56, vis.fill);
  bodyGrad.addColorStop(1, vis.dark);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 1.35;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.stroke();

  // Glossy ceramic specular highlight along brow & chest
  ctx.beginPath();
  ctx.moveTo(radius * 0.02, neckBotY - topH * 0.8);
  ctx.quadraticCurveTo(radius * 0.24, neckBotY - topH * 0.68, radius * 0.46, neckBotY - topH * 0.58);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = Math.max(1.1, radius * 0.085);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Subtle golden royal bridle strap across cheek
  ctx.beginPath();
  ctx.moveTo(radius * 0.1, neckBotY - topH * 0.68);
  ctx.lineTo(radius * 0.38, neckBotY - topH * 0.48);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = Math.max(1, radius * 0.075);
  ctx.stroke();

  // Gleaming dark onyx eye + white catchlight dot
  const eyeX = radius * 0.2;
  const eyeY = neckBotY - topH * 0.7;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, Math.max(1.6, radius * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(eyeX - radius * 0.03, eyeY - radius * 0.03, Math.max(0.7, radius * 0.038), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Delicate nostril dot
  ctx.beginPath();
  ctx.arc(radius * 0.5, neckBotY - topH * 0.56, Math.max(0.9, radius * 0.048), 0, Math.PI * 2);
  ctx.fillStyle = vis.dark;
  ctx.fill();

  ctx.restore();

  // Crisp Pedestal Index Medallion (#1..#4) tucked cleanly on the front base
  const badgeR = Math.max(5.2, radius * 0.31);
  const badgeY = baseY + radius * 0.02;
  ctx.beginPath();
  ctx.arc(0, badgeY, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = '#fde047';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(7.5, Math.round(badgeR * 1.38))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(horseIndex + 1), 0, badgeY + 0.4);

  // Turbo Shield Aura
  if (opts.shielded) {
    ctx.beginPath();
    ctx.arc(0, -radius * 0.35, radius * 1.12, 0, Math.PI * 2);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Locked Royal Golden Crown
  if (opts.locked) {
    const bob = Math.sin(opts.clockSec * 4.5 + horseIndex) * 2.2;
    const cy = neckBotY - radius * 1.32 * tall + bob;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.42, cy + radius * 0.2);
    ctx.lineTo(-radius * 0.5, cy - radius * 0.18);
    ctx.lineTo(-radius * 0.18, cy + radius * 0.02);
    ctx.lineTo(0, cy - radius * 0.28);
    ctx.lineTo(radius * 0.18, cy + radius * 0.02);
    ctx.lineTo(radius * 0.5, cy - radius * 0.18);
    ctx.lineTo(radius * 0.42, cy + radius * 0.2);
    ctx.closePath();
    ctx.fillStyle = '#eab308';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#fef9c3';
    ctx.stroke();
  }

  if (opts.dizzy) {
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.round(radius * 0.72)}px system-ui, sans-serif`;
    ctx.fillText('★', -radius * 0.82, -radius * 0.96);
    ctx.fillText('✦', radius * 0.82, -radius * 0.76);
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
  ctx.ellipse(
    cx,
    cy + half * 0.74,
    half * 0.96 * shadowScale,
    half * 0.36 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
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

  // Extruded die underside thickness
  drawRoundedRect(ctx, -half, -half + 3.5, size, size, size * 0.22);
  ctx.fillStyle = goldenGlow ? '#b45309' : '#94a3b8';
  ctx.fill();

  // Ivory top face
  drawRoundedRect(ctx, -half, -half, size, size, size * 0.22);
  const faceGrad = ctx.createLinearGradient(-half, -half, half, half);
  faceGrad.addColorStop(0, goldenGlow ? '#fef9c3' : '#ffffff');
  faceGrad.addColorStop(1, goldenGlow ? '#fde047' : '#e2e8f0');
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = goldenGlow ? '#ca8a04' : '#94a3b8';
  ctx.stroke();

  const pipR = size * 0.098;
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
    ctx.fillStyle = value === 1 || value === 6 ? '#dc2626' : '#0f172a';
    ctx.fill();
  }
  ctx.restore();
}

export function drawDiceTray(
  ctx: CanvasRenderingContext2D,
  state: LudoGameState,
  timeline: LudoVisualTimeline,
  metrics: LudoBoardMetrics,
  perspective25d = false,
): void {
  const anim = timeline.activeDice;
  const values = anim ? anim.displayDice : state.dice;
  if (values.length === 0) return;

  const centerPt = perspective25d
    ? project25dPoint(metrics.centerX, metrics.centerY, 6, metrics)
    : { x: metrics.centerX, y: metrics.centerY, scale: 1 };

  const dieSize = metrics.cellSize * 0.94 * centerPt.scale;
  const gap = values.length === 2 ? dieSize * 0.64 : 0;
  const isSpecial = anim
    ? anim.isDouble || anim.isOneSix
    : values.length === 2 &&
      (values[0] === values[1] ||
        (values[0] === 1 && values[1] === 6) ||
        (values[0] === 6 && values[1] === 1));

  if (isSpecial) {
    ctx.save();
    ctx.translate(centerPt.x, centerPt.y);
    ctx.rotate(timeline.clockSec * 1.4);
    for (let r = 0; r < 10; r += 1) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dieSize * 0.14, -dieSize * 1.45);
      ctx.lineTo(dieSize * 0.14, -dieSize * 1.45);
      ctx.closePath();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.fill();
    }
    ctx.restore();
  }

  for (let i = 0; i < values.length; i += 1) {
    const baseCx = centerPt.x + (values.length === 2 ? (i === 0 ? -gap : gap) : 0);
    const baseCy = centerPt.y;
    let liftZ = 0;
    let angle = 0;
    let offsetX = 0;

    if (anim) {
      const t = Math.min(1, anim.elapsed / Math.max(0.01, anim.duration));
      const bounceWave = Math.abs(Math.sin(t * Math.PI * 3));
      const decay = Math.pow(1 - t, 1.35);
      liftZ = bounceWave * decay * metrics.cellSize * 2.1 * centerPt.scale;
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
