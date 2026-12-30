import {
  getCharacterSprite,
  getEnemySprite,
  preloadBomberSprites,
} from './bomberSpriteAtlas';
import { getBomberMapSpec } from './bomberStages';
import {
  drawAmbientBiomeMotes,
  drawArenaBackdrop,
  drawBomberBlast,
  drawBomberBomb,
  drawBomberPowerUp,
  drawBomberTile,
} from './bomberTilePainter';
import {
  BOMBER_CHARACTERS,
  BOMBER_COLS,
  BOMBER_ROWS,
  directionDelta,
  tileIndex,
  type BomberEnemyState,
  type BomberFxEvent,
  type BomberGameState,
  type BomberPlayerState,
} from './bomberTypes';

export interface BomberPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface BomberShockwave {
  x: number;
  y: number;
  color: string;
  ttl: number;
  maxTtl: number;
  maxRadiusTiles: number;
}

export interface BomberScorchMark {
  x: number;
  y: number;
  ttl: number;
  maxTtl: number;
}

export interface BomberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  ttl: number;
  maxTtl: number;
}

export interface BomberVisualFxState {
  shakeAmp: number;
  lastEventSeq: number;
  popups: BomberPopup[];
  shockwaves: BomberShockwave[];
  scorches: BomberScorchMark[];
  particles: BomberParticle[];
  prevPos: Record<string, { x: number; y: number; speed: number; atSec: number }>;
}

const MAX_PARTICLES = 90;
const MAX_SCORCHES = 28;
const MAX_SHOCKWAVES = 18;

export function createBomberVisualFxState(): BomberVisualFxState {
  return {
    shakeAmp: 0,
    lastEventSeq: 0,
    popups: [],
    shockwaves: [],
    scorches: [],
    particles: [],
    prevPos: {},
  };
}

function spawnParticleBurst(
  visual: BomberVisualFxState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedScale: number,
): void {
  for (let i = 0; i < count; i += 1) {
    if (visual.particles.length >= MAX_PARTICLES) visual.particles.shift();
    const angle = (Math.PI * 2 * i) / count + (visual.lastEventSeq % 7) * 0.17;
    const mag = speedScale * (0.55 + ((i * 37) % 10) * 0.06);
    visual.particles.push({
      x,
      y,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag,
      color: i % 2 === 0 ? color : '#fef08a',
      size: 2.4 + (i % 3) * 1.1,
      ttl: 0.45 + (i % 3) * 0.1,
      maxTtl: 0.65,
    });
  }
}

export function ingestBomberFxEvents(
  visual: BomberVisualFxState,
  events: readonly BomberFxEvent[],
  dt: number,
): void {
  visual.shakeAmp = Math.max(0, visual.shakeAmp - dt * 26);

  for (let i = visual.popups.length - 1; i >= 0; i -= 1) {
    visual.popups[i].ttl -= dt;
    visual.popups[i].y -= dt * 0.72;
    if (visual.popups[i].ttl <= 0) visual.popups.splice(i, 1);
  }
  for (let i = visual.shockwaves.length - 1; i >= 0; i -= 1) {
    visual.shockwaves[i].ttl -= dt;
    if (visual.shockwaves[i].ttl <= 0) visual.shockwaves.splice(i, 1);
  }
  for (let i = visual.scorches.length - 1; i >= 0; i -= 1) {
    visual.scorches[i].ttl -= dt;
    if (visual.scorches[i].ttl <= 0) visual.scorches.splice(i, 1);
  }
  for (let i = visual.particles.length - 1; i >= 0; i -= 1) {
    const p = visual.particles[i];
    p.ttl -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    if (p.ttl <= 0) visual.particles.splice(i, 1);
  }

  for (const evt of events) {
    if (evt.seq <= visual.lastEventSeq) continue;
    visual.lastEventSeq = evt.seq;
    const ex = evt.x ?? BOMBER_COLS / 2;
    const ey = evt.y ?? BOMBER_ROWS / 2;

    if (evt.type === 'boom' || evt.type === 'barrel' || evt.type === 'chain') {
      const isHeavy = evt.type === 'barrel' || evt.type === 'chain';
      visual.shakeAmp = Math.max(
        visual.shakeAmp,
        evt.type === 'chain' ? ((evt.chainCount ?? 2) >= 5 ? 14 : 9) : isHeavy ? 8 : 5,
      );
      if (visual.shockwaves.length >= MAX_SHOCKWAVES) visual.shockwaves.shift();
      visual.shockwaves.push({
        x: ex,
        y: ey,
        color: evt.color ?? (isHeavy ? '#fb923c' : '#fde047'),
        ttl: 0.36,
        maxTtl: 0.36,
        maxRadiusTiles: isHeavy ? 2.1 : 1.35,
      });
      if (visual.scorches.length >= MAX_SCORCHES) visual.scorches.shift();
      visual.scorches.push({ x: ex, y: ey, ttl: 5.5, maxTtl: 5.5 });
      spawnParticleBurst(visual, ex, ey, evt.color ?? '#f97316', isHeavy ? 12 : 7, isHeavy ? 3.8 : 2.6);
    } else if (evt.type === 'boss_hit' || evt.type === 'sudden_death') {
      visual.shakeAmp = Math.max(visual.shakeAmp, 7);
      if (visual.shockwaves.length >= MAX_SHOCKWAVES) visual.shockwaves.shift();
      visual.shockwaves.push({
        x: ex,
        y: ey,
        color: '#f43f5e',
        ttl: 0.42,
        maxTtl: 0.42,
        maxRadiusTiles: 1.9,
      });
      spawnParticleBurst(visual, ex, ey, '#fb7185', 10, 3.2);
    } else if (evt.type === 'pickup' || evt.type === 'portal' || evt.type === 'egg') {
      spawnParticleBurst(visual, ex, ey, evt.color ?? '#38bdf8', 6, 2.1);
    }

    if (evt.text) {
      visual.popups.push({
        x: ex,
        y: ey,
        text: evt.text,
        color: evt.color ?? '#facc15',
        ttl: 1.25,
        maxTtl: 1.25,
      });
    }
  }
}

/** 0 = standing, 1 = walking. Uses real time, so it holds at any frame rate. */
function sampleMotionSpeed(
  visual: BomberVisualFxState,
  id: string,
  x: number,
  y: number,
  nowSec: number,
): number {
  const prev = visual.prevPos[id];
  if (!prev) {
    visual.prevPos[id] = { x, y, speed: 0, atSec: nowSec };
    return 0;
  }
  const dist = Math.hypot(x - prev.x, y - prev.y);
  const dt = nowSec - prev.atSec;
  if (dt <= 0) return prev.speed;
  const instant = Math.min(1, dist / dt / 1.2);
  prev.speed += (instant - prev.speed) * (1 - Math.exp(-dt * 16));
  prev.x = x;
  prev.y = y;
  prev.atSec = nowSec;
  return prev.speed;
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: BomberPlayerState,
  isPrimaryHero: boolean,
  visual: BomberVisualFxState,
  state: BomberGameState,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  if (!player.alive) return;
  const invulnBlink = player.invulnTimer > 0 && Math.floor(nowSec * 14) % 2 === 0;

  const spec = BOMBER_CHARACTERS[player.characterId] ?? BOMBER_CHARACTERS.classic;
  const cx = ox + player.x * size;
  const cy = oy + player.y * size;
  const speed = sampleMotionSpeed(visual, `p:${player.id}`, player.x, player.y, nowSec);
  // Blend idle and walk instead of switching, so starting or stopping never pops
  const walkPhase = nowSec * 14;
  const bob =
    Math.abs(Math.sin(walkPhase)) * size * 0.11 * speed +
    Math.sin(nowSec * 3.2) * size * 0.03 * (1 - speed);
  const squash = Math.sin(walkPhase * 2) * 0.06 * speed;
  const squashX = 1 + squash;
  const squashY = 1 - squash;
  const footY = cy + size * 0.3;

  // Ground team halo ring + contact shadow
  ctx.strokeStyle = state.rainbowTrail && isPrimaryHero ? '#facc15' : spec.accentHex;
  ctx.lineWidth = isPrimaryHero ? 2.4 : 1.6;
  ctx.globalAlpha = isPrimaryHero ? 0.72 : 0.45;
  ctx.beginPath();
  ctx.ellipse(cx, footY, size * 0.34, size * 0.15, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, footY, size * (0.29 - bob * 0.002), size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rubber Duck familiar bobbing behind player
  if (player.duckFamiliar) {
    const face = directionDelta(player.facing);
    const dx = cx - face.dx * size * 0.52;
    const dy = cy - face.dy * size * 0.42 + Math.sin(nowSec * 6.2) * 3;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(dx, dy, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(dx + size * 0.1, dy - 2, size * 0.11, 4);
  }

  // Caffeine speed-rush golden glow
  if (player.caffeineTimer > 0) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.beginPath();
    ctx.arc(cx, cy - bob, size * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  const sprite = getCharacterSprite(player.characterId);
  if (sprite && typeof ctx.drawImage === 'function') {
    const drawSize = size * 1.38;
    const flipX = player.facing === 'left' ? -1 : 1;
    ctx.save();
    if (invulnBlink) ctx.globalAlpha = 0.5;
    ctx.translate(cx, footY - bob);
    ctx.scale(flipX * squashX, squashY);
    ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.86, drawSize, drawSize);
    ctx.restore();
  } else {
    // Crisp fallback when sprite is decoding or running under jsdom
    const r = size * 0.36;
    ctx.fillStyle = spec.bodyHex;
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.16 - bob, r * 0.84, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = spec.helmetHex;
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.22 - bob, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = spec.visorHex;
    ctx.fillRect(cx - r * 0.45, cy - r * 0.34 - bob, r * 0.9, r * 0.32);
  }

  // Shield bubble
  if (player.hasShield) {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = Math.max(2.4, size * 0.05);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.1 - bob, size * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Skull curse spinning ring
  if (player.skullCurse) {
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08, size * 0.58, nowSec * 5.2, nowSec * 5.2 + Math.PI * 1.35);
    ctx.stroke();
  }

  // Local hero overhead marker chevron in multi-player arenas
  if (isPrimaryHero && state.players.length > 1) {
    const markerY = cy - size * 0.86 - bob + Math.sin(nowSec * 6) * 2;
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(cx, markerY + 6);
    ctx.lineTo(cx - 5, markerY - 2);
    ctx.lineTo(cx + 5, markerY - 2);
    ctx.closePath();
    ctx.fill();
  }

  // AFK nap Zzz
  if (player.afkNapTriggered && player.afkTimer >= 15) {
    ctx.fillStyle = '#e0e7ff';
    ctx.font = `900 ${Math.max(11, Math.floor(size * 0.32))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Zzz', cx + size * 0.38, cy - size * 0.62 - Math.abs(Math.sin(nowSec * 3)) * 6);
  }
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: BomberEnemyState,
  visual: BomberVisualFxState,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  if (!enemy.alive) return;
  const cx = ox + enemy.x * size;
  const cy = oy + enemy.y * size;
  const speed = sampleMotionSpeed(visual, `e:${enemy.id}`, enemy.x, enemy.y, nowSec);
  const bob = enemy.isBoss
    ? Math.abs(Math.sin(nowSec * 5.2)) * size * 0.09
    : (Math.abs(Math.sin(nowSec * 11)) * speed + Math.abs(Math.sin(nowSec * 4.2)) * (1 - speed)) *
      size *
      0.1;
  const footY = cy + size * (enemy.isBoss ? 0.42 : 0.28);
  const r = enemy.isBoss ? size * 0.58 : size * 0.35;

  // Boss rage aura ring (phase 2+)
  if (enemy.isBoss && enemy.bossPhase >= 2) {
    const ragePulse = 0.28 + 0.22 * Math.abs(Math.sin(nowSec * 9));
    ctx.strokeStyle =
      enemy.bossPhase >= 3
        ? `rgba(244, 63, 94, ${(ragePulse + 0.3).toFixed(2)})`
        : `rgba(251, 146, 60, ${(ragePulse + 0.2).toFixed(2)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(cx, footY, size * 0.78, size * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, footY, enemy.isBoss ? size * 0.56 : size * 0.3, enemy.isBoss ? size * 0.2 : size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  const hitBlink = enemy.invulnTimer > 0 && Math.floor(nowSec * 18) % 2 === 0;
  const sprite = getEnemySprite(enemy.kind);
  if (sprite && typeof ctx.drawImage === 'function') {
    const drawSize = enemy.isBoss ? size * 1.92 : size * 1.24;
    const flipX = enemy.facing === 'left' ? -1 : 1;
    ctx.save();
    if (hitBlink) ctx.globalAlpha = 0.52;
    ctx.translate(cx, footY - bob);
    ctx.scale(flipX, 1);
    ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.84, drawSize, drawSize);
    ctx.restore();
  } else {
    const colorMap: Record<BomberEnemyState['kind'], string> = {
      slime: '#ef4444',
      frost_slime: '#38bdf8',
      ghost: 'rgba(226, 232, 240, 0.82)',
      gremlin: '#ea580c',
      knight: '#6366f1',
      drone: '#06b6d4',
      hunter: '#ec4899',
      bug_red: '#e11d48',
      mem_leak: '#10b981',
      boss_golem: '#dc2626',
      boss_king: '#9333ea',
      boss_friday: '#059669',
    };
    ctx.fillStyle = enemy.freezeTimer > 0 ? '#7dd3fc' : colorMap[enemy.kind];
    ctx.beginPath();
    ctx.arc(cx, cy - bob, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = enemy.panicTimer > 0 ? '#fef08a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.15 - bob, r * 0.2, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.3, cy - r * 0.15 - bob, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.15 - bob, r * 0.09, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.3, cy - r * 0.15 - bob, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frost crystal prison overlay when frozen
  if (enemy.freezeTimer > 0) {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(cx - r * 0.95, cy - r * 1.1, r * 1.9, r * 1.85);
    ctx.fill();
    ctx.stroke();
  }

  // UNO Reverse panic icon
  if (enemy.panicTimer > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.max(12, Math.floor(size * 0.34))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy - r * 1.45 - bob);
  }

  // Shielded Knight directional metallic shield
  if (enemy.shieldFront) {
    const f = directionDelta(enemy.facing);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(4, size * 0.09);
    ctx.beginPath();
    ctx.moveTo(cx + f.dx * r - f.dy * r * 0.72, cy + f.dy * r + f.dx * r * 0.72);
    ctx.lineTo(cx + f.dx * r + f.dy * r * 0.72, cy + f.dy * r - f.dx * r * 0.72);
    ctx.stroke();
  }

  // Boss HP bar overhead
  if (enemy.isBoss) {
    const bw = size * 1.65;
    const bh = Math.max(7, size * 0.13);
    const bx = cx - bw / 2;
    const by = cy - size * 1.18 - bob;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = enemy.bossPhase >= 3 ? '#f43f5e' : '#ea580c';
    ctx.fillRect(bx + 1.5, by + 1.5, ((bw - 3) * enemy.hp) / Math.max(1, enemy.maxHp), bh - 3);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
  }
}

export function renderBomberFrame(
  ctx: CanvasRenderingContext2D,
  state: BomberGameState,
  visual: BomberVisualFxState,
  width: number,
  height: number,
  nowMs: number,
): void {
  preloadBomberSprites(state.mapId);
  const nowSec = nowMs * 0.001;
  const mapSpec = getBomberMapSpec(state.mapId);

  ctx.save();
  ctx.fillStyle = mapSpec.palette.bgHex;
  ctx.fillRect(0, 0, width, height);

  const tileSize = Math.floor(Math.min(width / BOMBER_COLS, height / BOMBER_ROWS));
  const boardW = tileSize * BOMBER_COLS;
  const boardH = tileSize * BOMBER_ROWS;
  const shakeX = visual.shakeAmp > 0.2 ? Math.sin(nowSec * 90) * visual.shakeAmp : 0;
  const shakeY = visual.shakeAmp > 0.2 ? Math.cos(nowSec * 110) * visual.shakeAmp : 0;
  const ox = Math.floor((width - boardW) / 2) + shakeX;
  const oy = Math.floor((height - boardH) / 2) + shakeY;

  // 1. Illustrated Arena Backdrop + 2.5D Tiles
  const hasBackdrop = drawArenaBackdrop(ctx, state, ox, oy, boardW, boardH);
  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      drawBomberTile(ctx, state, c, r, ox + c * tileSize, oy + r * tileSize, tileSize, nowSec, hasBackdrop);
    }
  }

  // 2. Scorched Blast Decals on Floor
  for (const sc of visual.scorches) {
    const a = Math.max(0, Math.min(0.42, (sc.ttl / sc.maxTtl) * 0.42));
    ctx.fillStyle = `rgba(9, 13, 22, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(ox + sc.x * tileSize, oy + sc.y * tileSize, tileSize * 0.46, tileSize * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Boss Telegraphed Danger Zones & Laser Sightlines
  for (const enemy of state.enemies) {
    if (!enemy.alive || !enemy.bossTelegraph) continue;
    const pulse = 0.26 + 0.34 * Math.abs(Math.sin(nowSec * 12));
    ctx.fillStyle = `rgba(225, 29, 72, ${pulse.toFixed(2)})`;
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 2;
    for (const cell of enemy.bossTelegraph.cells) {
      const tx = ox + cell.col * tileSize + 2;
      const ty = oy + cell.row * tileSize + 2;
      ctx.fillRect(tx, ty, tileSize - 4, tileSize - 4);
      ctx.strokeRect(tx, ty, tileSize - 4, tileSize - 4);
    }
  }

  if (state.laserTelegraph) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.lineWidth = 2.4;
    for (let r = 0; r < BOMBER_ROWS; r += 1) {
      for (let c = 0; c < BOMBER_COLS; c += 1) {
        const t = state.grid[tileIndex(c, r)];
        if (t === 'laser_h') {
          ctx.beginPath();
          ctx.moveTo(ox + tileSize, oy + (r + 0.5) * tileSize);
          ctx.lineTo(ox + (BOMBER_COLS - 1) * tileSize, oy + (r + 0.5) * tileSize);
          ctx.stroke();
        } else if (t === 'laser_v') {
          ctx.beginPath();
          ctx.moveTo(ox + (c + 0.5) * tileSize, oy + tileSize);
          ctx.lineTo(ox + (c + 0.5) * tileSize, oy + (BOMBER_ROWS - 1) * tileSize);
          ctx.stroke();
        }
      }
    }
  }

  // 4. Power-ups & Bombs
  for (const item of state.visibleItems) {
    drawBomberPowerUp(ctx, item, ox, oy, tileSize, nowSec);
  }
  for (const bomb of state.bombs) {
    drawBomberBomb(ctx, bomb, ox, oy, tileSize, nowSec);
  }

  // 5. Active Blasts & Expanding Shockwaves
  for (const blast of state.blasts) {
    drawBomberBlast(ctx, blast, ox, oy, tileSize, nowSec);
  }
  for (const sw of visual.shockwaves) {
    const progress = 1 - sw.ttl / sw.maxTtl;
    const rad = tileSize * (0.35 + progress * sw.maxRadiusTiles);
    ctx.save();
    ctx.globalAlpha = Math.max(0, (1 - progress) * 0.75);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = Math.max(2, (1 - progress) * 6);
    ctx.beginPath();
    ctx.arc(ox + sw.x * tileSize, oy + sw.y * tileSize, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Y-Sorted 2D Sprites (Players & Enemies/Bosses) for authentic 2.5D overlap
  const primaryHeroId = state.players.find((p) => !p.isBot)?.id ?? state.players[0]?.id;
  const drawables: Array<
    | { kind: 'player'; y: number; player: BomberPlayerState }
    | { kind: 'enemy'; y: number; enemy: BomberEnemyState }
  > = [];
  for (const player of state.players) {
    if (player.alive) drawables.push({ kind: 'player', y: player.y, player });
  }
  for (const enemy of state.enemies) {
    if (enemy.alive) drawables.push({ kind: 'enemy', y: enemy.y, enemy });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    if (d.kind === 'player') {
      drawPlayer(ctx, d.player, d.player.id === primaryHeroId, visual, state, ox, oy, tileSize, nowSec);
    } else {
      drawEnemy(ctx, d.enemy, visual, ox, oy, tileSize, nowSec);
    }
  }

  // 7. Bush Concealment Overlay + Explosion Debris Particles + Ambient Biome Motes
  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      if (state.grid[tileIndex(c, r)] === 'bush') {
        const bx = ox + c * tileSize;
        const by = oy + r * tileSize;
        ctx.fillStyle = 'rgba(21, 128, 61, 0.9)';
        ctx.beginPath();
        ctx.arc(bx + tileSize * 0.5, by + tileSize * 0.5, tileSize * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(74, 222, 128, 0.45)';
        ctx.beginPath();
        ctx.arc(bx + tileSize * 0.38, by + tileSize * 0.38, tileSize * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (const pt of visual.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.ttl / pt.maxTtl));
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(ox + pt.x * tileSize, oy + pt.y * tileSize, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawAmbientBiomeMotes(ctx, state.mapId, ox, oy, boardW, boardH, nowSec);

  // 8. Stage 7 Torchlight Vignette
  if (state.torchlightRadius > 0) {
    const hero = state.players[0];
    if (hero) {
      const gx = ox + hero.x * tileSize;
      const gy = oy + hero.y * tileSize;
      const grad = ctx.createRadialGradient(gx, gy, tileSize * 1.4, gx, gy, tileSize * state.torchlightRadius);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(3,7,18,0.84)');
      ctx.fillStyle = grad;
      ctx.fillRect(ox, oy, boardW, boardH);
    }
  }

  // 9. Floating Popups with crisp stroke outline
  for (const pop of visual.popups) {
    const alpha = Math.max(0, Math.min(1, pop.ttl / pop.maxTtl));
    const px = ox + pop.x * tileSize;
    const py = oy + pop.y * tileSize;
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${Math.max(13, Math.floor(tileSize * 0.34))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.88)';
    ctx.strokeText(pop.text, px, py);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, px, py);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
