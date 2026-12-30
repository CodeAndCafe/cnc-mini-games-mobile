import { getBomberMapSpec } from './bomberStages';
import {
  BOMBER_CHARACTERS,
  BOMBER_COLS,
  BOMBER_ROWS,
  directionDelta,
  tileIndex,
  tileKey,
  type BomberBlastCell,
  type BomberBombState,
  type BomberEnemyState,
  type BomberFxEvent,
  type BomberGameState,
  type BomberPlayerState,
  type BomberPowerUpItem,
  type BomberPowerUpKind,
} from './bomberTypes';

export interface BomberPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface BomberVisualFxState {
  shakeAmp: number;
  lastEventSeq: number;
  popups: BomberPopup[];
}

export function createBomberVisualFxState(): BomberVisualFxState {
  return {
    shakeAmp: 0,
    lastEventSeq: 0,
    popups: [],
  };
}

export function ingestBomberFxEvents(
  visual: BomberVisualFxState,
  events: readonly BomberFxEvent[],
  dt: number,
): void {
  visual.shakeAmp = Math.max(0, visual.shakeAmp - dt * 26);

  for (let i = visual.popups.length - 1; i >= 0; i -= 1) {
    visual.popups[i].ttl -= dt;
    visual.popups[i].y -= dt * 0.7;
    if (visual.popups[i].ttl <= 0) {
      visual.popups.splice(i, 1);
    }
  }

  for (const evt of events) {
    if (evt.seq <= visual.lastEventSeq) continue;
    visual.lastEventSeq = evt.seq;
    if (evt.type === 'boom') visual.shakeAmp = Math.max(visual.shakeAmp, 5);
    if (evt.type === 'barrel') visual.shakeAmp = Math.max(visual.shakeAmp, 8);
    if (evt.type === 'chain') {
      visual.shakeAmp = Math.max(visual.shakeAmp, (evt.chainCount ?? 2) >= 5 ? 14 : 9);
    }
    if (evt.type === 'boss_hit' || evt.type === 'sudden_death') {
      visual.shakeAmp = Math.max(visual.shakeAmp, 7);
    }
    if (evt.text) {
      visual.popups.push({
        x: evt.x ?? BOMBER_COLS / 2,
        y: evt.y ?? BOMBER_ROWS / 2,
        text: evt.text,
        color: evt.color ?? '#facc15',
        ttl: 1.25,
        maxTtl: 1.25,
      });
    }
  }
}

function powerUpBadge(kind: BomberPowerUpKind): { label: string; bg: string; fg: string } {
  switch (kind) {
    case 'bomb':
      return { label: '+B', bg: '#0284c7', fg: '#ffffff' };
    case 'flame':
      return { label: '+F', bg: '#ea580c', fg: '#ffffff' };
    case 'speed':
      return { label: '>>', bg: '#06b6d4', fg: '#042f2e' };
    case 'shield':
      return { label: 'SH', bg: '#10b981', fg: '#ffffff' };
    case 'kick':
      return { label: 'KK', bg: '#9333ea', fg: '#ffffff' };
    case 'throw':
      return { label: 'TH', bg: '#db2777', fg: '#ffffff' };
    case 'remote':
      return { label: 'RM', bg: '#eab308', fg: '#0f172a' };
    case 'pierce':
      return { label: 'PR', bg: '#e11d48', fg: '#ffffff' };
    case 'ice_bomb':
      return { label: 'IC', bg: '#38bdf8', fg: '#0f172a' };
    case 'star':
      return { label: '★', bg: '#facc15', fg: '#0f172a' };
    case 'skull':
      return { label: '☠', bg: '#581c87', fg: '#f8fafc' };
    case 'bug_shard':
      return { label: '404', bg: '#059669', fg: '#ecfdf5' };
    case 'phin_coffee':
      return { label: '☕', bg: '#92400e', fg: '#fef3c7' };
    case 'rubber_duck':
      return { label: 'DUK', bg: '#facc15', fg: '#1e293b' };
    case 'kitten_bomb':
      return { label: 'CAT', bg: '#f97316', fg: '#ffffff' };
    case 'uno_reverse':
      return { label: 'UNO', bg: '#e11d48', fg: '#ffffff' };
    case 'monopoly_box':
      return { label: '200K', bg: '#10b981', fg: '#ffffff' };
    case 'gunny_chicken':
      return { label: 'GÀ', bg: '#0284c7', fg: '#ffffff' };
  }
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  state: BomberGameState,
  col: number,
  row: number,
  x: number,
  y: number,
  size: number,
  nowSec: number,
): void {
  const mapSpec = getBomberMapSpec(state.mapId);
  const pal = mapSpec.palette;
  const tile = state.grid[tileIndex(col, row)];

  // Base checkered floor
  ctx.fillStyle = (col + row) % 2 === 0 ? pal.floorA : pal.floorB;
  ctx.fillRect(x, y, size, size);

  switch (tile) {
    case 'wall': {
      ctx.fillStyle = pal.wallSide;
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(x + 2, y + 2, size - 4, size - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 3, y + 3, size - 6, 3);
      break;
    }
    case 'crush': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y, size, size);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 4);
      ctx.lineTo(x + size - 4, y + size - 4);
      ctx.stroke();
      break;
    }
    case 'brick': {
      ctx.fillStyle = pal.brickTrim;
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.fillStyle = pal.brickTop;
      ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 3, y + size * 0.5);
      ctx.lineTo(x + size - 3, y + size * 0.5);
      ctx.stroke();
      const tag = state.crateTags[tileKey(col, row)];
      if (tag) {
        ctx.fillStyle = '#ecfdf5';
        ctx.font = `bold ${Math.max(8, Math.floor(size * 0.28))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, x + size / 2, y + size / 2);
      }
      break;
    }
    case 'barrel': {
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.roundRect?.(x + 4, y + 3, size - 8, size - 6, 6);
      if (!ctx.roundRect) ctx.rect(x + 4, y + 3, size - 8, size - 6);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(x + 5, y + size * 0.36, size - 10, size * 0.26);
      ctx.fillStyle = '#fef2f2';
      ctx.font = `bold ${Math.max(9, Math.floor(size * 0.3))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', x + size / 2, y + size / 2);
      break;
    }
    case 'ice': {
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(x + 4, y + size * 0.35);
      ctx.lineTo(x + size * 0.35, y + 4);
      ctx.lineTo(x + size * 0.55, y + 4);
      ctx.lineTo(x + 4, y + size * 0.55);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'conveyor_u':
    case 'conveyor_d':
    case 'conveyor_l':
    case 'conveyor_r': {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.fillStyle = '#eab308';
      const arrow =
        tile === 'conveyor_u' ? '▲' : tile === 'conveyor_d' ? '▼' : tile === 'conveyor_l' ? '◀' : '▶';
      const shift = Math.sin(nowSec * 6) * 2.5;
      const ox = tile === 'conveyor_l' ? -shift : tile === 'conveyor_r' ? shift : 0;
      const oy = tile === 'conveyor_u' ? -shift : tile === 'conveyor_d' ? shift : 0;
      ctx.font = `bold ${Math.max(10, Math.floor(size * 0.42))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, x + size / 2 + ox, y + size / 2 + oy);
      break;
    }
    case 'portal_a':
    case 'portal_b': {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const r = size * 0.38;
      ctx.strokeStyle = tile === 'portal_a' ? '#22d3ee' : '#c084fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, nowSec * 4, nowSec * 4 + Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = tile === 'portal_a' ? 'rgba(34,211,238,0.28)' : 'rgba(192,132,252,0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cracked': {
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 4);
      ctx.lineTo(x + size * 0.55, y + size * 0.5);
      ctx.lineTo(x + size - 5, y + size - 6);
      ctx.moveTo(x + size * 0.55, y + size * 0.5);
      ctx.lineTo(x + size * 0.25, y + size - 4);
      ctx.stroke();
      break;
    }
    case 'lava': {
      const glow = 0.65 + 0.35 * Math.sin(nowSec * 5 + col + row);
      ctx.fillStyle = `rgba(234, 88, 12, ${glow.toFixed(2)})`;
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(x + size * 0.4, y + size * 0.45, size * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'lava_vent': {
      ctx.fillStyle = state.lavaTelegraph ? '#f97316' : state.lavaActive ? '#ef4444' : '#7c2d12';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.34, 0, Math.PI * 2);
      ctx.fill();
      if (state.lavaTelegraph) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
      }
      break;
    }
    case 'switch': {
      ctx.fillStyle = state.gatesOpen ? '#10b981' : '#e11d48';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'gate': {
      if (state.gatesOpen) {
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 4, y + 4, size - 8, size - 8);
      } else {
        ctx.fillStyle = 'rgba(225, 29, 72, 0.72)';
        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
        ctx.fillStyle = '#fecdd3';
        ctx.fillRect(x + 4, y + size * 0.44, size - 8, size * 0.12);
      }
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.22, 0, Math.PI * 2);
      ctx.fill();
      if (Math.sin(nowSec * 6 + col) > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'oneway_u':
    case 'oneway_d':
    case 'oneway_l':
    case 'oneway_r': {
      ctx.fillStyle = 'rgba(99, 102, 241, 0.35)';
      ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
      ctx.fillStyle = '#c7d2fe';
      const sym = tile === 'oneway_u' ? '↑' : tile === 'oneway_d' ? '↓' : tile === 'oneway_l' ? '←' : '→';
      ctx.font = `bold ${Math.max(11, Math.floor(size * 0.48))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sym, x + size / 2, y + size / 2);
      break;
    }
    case 'laser_h':
    case 'laser_v': {
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
      ctx.fillStyle = state.laserTelegraph ? '#facc15' : state.laserActive ? '#22d3ee' : '#67e8f9';
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  item: BomberPowerUpItem,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  const bob = Math.sin(nowSec * 5 + item.col) * 2.5;
  const cx = ox + (item.col + 0.5) * size;
  const cy = oy + (item.row + 0.5) * size + bob;
  const badge = powerUpBadge(item.kind);
  const r = size * 0.34;

  ctx.fillStyle = badge.bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = badge.fg;
  ctx.font = `bold ${Math.max(8, Math.floor(size * 0.28))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.label, cx, cy);
}

function drawBomb(
  ctx: CanvasRenderingContext2D,
  bomb: BomberBombState,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  const arcOffset = bomb.thrown ? Math.sin(bomb.thrown.progress * Math.PI) * size * 0.9 : 0;
  const cx = ox + bomb.x * size;
  const cy = oy + bomb.y * size - arcOffset;
  const pulse = 1 + 0.1 * Math.sin(nowSec * (bomb.fuse < 0.8 ? 22 : 9));
  const r = size * 0.33 * pulse;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ox + bomb.x * size, oy + bomb.y * size + size * 0.22, size * 0.28, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bomb body color by kind
  const bodyColor =
    bomb.kind === 'ice'
      ? '#0284c7'
      : bomb.kind === 'pierce'
        ? '#be123c'
        : bomb.kind === 'remote'
          ? '#ca8a04'
          : bomb.kind === 'kitten'
            ? '#ea580c'
            : '#0f172a';
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Sparking fuse
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.45, cy - r * 1.38);
  ctx.stroke();

  ctx.fillStyle = Math.sin(nowSec * 30) > 0 ? '#facc15' : '#ef4444';
  ctx.beginPath();
  ctx.arc(cx + r * 0.48, cy - r * 1.4, 3.2, 0, Math.PI * 2);
  ctx.fill();

  if (bomb.thrown?.isChicken) {
    ctx.fillStyle = '#fef08a';
    ctx.font = `bold ${Math.max(10, Math.floor(size * 0.36))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GÀ', cx, cy);
  }
}

function drawBlast(
  ctx: CanvasRenderingContext2D,
  blast: BomberBlastCell,
  ox: number,
  oy: number,
  size: number,
): void {
  const alpha = Math.max(0.2, blast.timer / Math.max(0.05, blast.maxTimer));
  const x = ox + blast.col * size;
  const y = oy + blast.row * size;

  const colors: Record<BomberBlastCell['kind'], { outer: string; core: string }> = {
    fire: { outer: `rgba(234, 88, 12, ${alpha})`, core: `rgba(254, 240, 138, ${alpha})` },
    ice: { outer: `rgba(56, 189, 248, ${alpha})`, core: `rgba(224, 242, 254, ${alpha})` },
    pierce: { outer: `rgba(225, 29, 72, ${alpha})`, core: `rgba(255, 228, 230, ${alpha})` },
    rainbow: { outer: `rgba(168, 85, 247, ${alpha})`, core: `rgba(250, 204, 21, ${alpha})` },
    kitten: { outer: `rgba(249, 115, 22, ${alpha})`, core: `rgba(255, 237, 213, ${alpha})` },
    lava: { outer: `rgba(220, 38, 38, ${alpha})`, core: `rgba(251, 146, 60, ${alpha})` },
    laser: { outer: `rgba(6, 182, 212, ${alpha})`, core: `rgba(207, 250, 254, ${alpha})` },
  };
  const c = colors[blast.kind];
  ctx.fillStyle = c.outer;
  ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
  ctx.fillStyle = c.core;
  ctx.fillRect(x + size * 0.22, y + size * 0.22, size * 0.56, size * 0.56);
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: BomberPlayerState,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  if (!player.alive) return;
  if (player.invulnTimer > 0 && Math.floor(nowSec * 14) % 2 === 0) return;

  const spec = BOMBER_CHARACTERS[player.characterId] ?? BOMBER_CHARACTERS.classic;
  const cx = ox + player.x * size;
  const cy = oy + player.y * size;
  const r = size * 0.36;

  // Rubber Duck familiar floating behind player
  if (player.duckFamiliar) {
    const face = directionDelta(player.facing);
    const dx = cx - face.dx * size * 0.52;
    const dy = cy - face.dy * size * 0.52 + Math.sin(nowSec * 6) * 2;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(dx, dy, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(dx + size * 0.1, dy - 1.5, size * 0.1, 3);
  }

  // Body
  ctx.fillStyle = spec.bodyHex;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.18, r * 0.84, 0, Math.PI * 2);
  ctx.fill();

  // Helmet
  ctx.fillStyle = spec.helmetHex;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.2, r * 0.72, 0, Math.PI * 2);
  ctx.fill();

  // Visor
  ctx.fillStyle = spec.visorHex;
  ctx.fillRect(cx - r * 0.45, cy - r * 0.32, r * 0.9, r * 0.32);

  // Shield bubble
  if (player.hasShield) {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Skull curse ring
  if (player.skullCurse) {
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.32, nowSec * 5, nowSec * 5 + Math.PI * 1.3);
    ctx.stroke();
  }

  // AFK nap Zzz animation
  if (player.afkNapTriggered && player.afkTimer >= 15) {
    ctx.fillStyle = '#c7d2fe';
    ctx.font = `bold ${Math.max(10, Math.floor(size * 0.34))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Zzz', cx + r, cy - r - Math.abs(Math.sin(nowSec * 3)) * 5);
  }
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: BomberEnemyState,
  ox: number,
  oy: number,
  size: number,
  nowSec: number,
): void {
  if (!enemy.alive) return;
  const cx = ox + enemy.x * size;
  const cy = oy + enemy.y * size;
  const r = enemy.isBoss ? size * 0.56 : size * 0.34;

  // Boss telegraphed danger cells
  if (enemy.bossTelegraph) {
    const pulse = 0.25 + 0.35 * Math.abs(Math.sin(nowSec * 12));
    ctx.fillStyle = `rgba(225, 29, 72, ${pulse.toFixed(2)})`;
    for (const cell of enemy.bossTelegraph.cells) {
      ctx.fillRect(ox + cell.col * size + 2, oy + cell.row * size + 2, size - 4, size - 4);
    }
  }

  const colorMap: Record<BomberEnemyState['kind'], string> = {
    slime: '#ef4444',
    frost_slime: '#38bdf8',
    ghost: 'rgba(226, 232, 240, 0.78)',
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
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = enemy.panicTimer > 0 ? '#fef08a' : '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, cy - r * 0.15, r * 0.2, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.3, cy - r * 0.15, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, cy - r * 0.15, r * 0.09, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.3, cy - r * 0.15, r * 0.09, 0, Math.PI * 2);
  ctx.fill();

  // Shielded Knight directional metallic shield
  if (enemy.shieldFront) {
    const f = directionDelta(enemy.facing);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + f.dx * r - f.dy * r * 0.7, cy + f.dy * r + f.dx * r * 0.7);
    ctx.lineTo(cx + f.dx * r + f.dy * r * 0.7, cy + f.dy * r - f.dx * r * 0.7);
    ctx.stroke();
  }

  // Boss mini HP bar above boss
  if (enemy.isBoss) {
    const bw = size * 1.4;
    const bh = 6;
    const bx = cx - bw / 2;
    const by = cy - r - 11;
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(bx + 1, by + 1, ((bw - 2) * enemy.hp) / Math.max(1, enemy.maxHp), bh - 2);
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
  const nowSec = nowMs * 0.001;
  const mapSpec = getBomberMapSpec(state.mapId);

  ctx.save();
  ctx.fillStyle = mapSpec.palette.bgHex;
  ctx.fillRect(0, 0, width, height);

  const tileSize = Math.floor(Math.min(width / BOMBER_COLS, height / BOMBER_ROWS));
  const boardW = tileSize * BOMBER_COLS;
  const boardH = tileSize * BOMBER_ROWS;
  const shakeX = visual.shakeAmp > 0.2 ? (Math.sin(nowSec * 90) * visual.shakeAmp) : 0;
  const shakeY = visual.shakeAmp > 0.2 ? (Math.cos(nowSec * 110) * visual.shakeAmp) : 0;
  const ox = Math.floor((width - boardW) / 2 + shakeX);
  const oy = Math.floor((height - boardH) / 2 + shakeY);

  // 1. Tiles
  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      drawTile(ctx, state, c, r, ox + c * tileSize, oy + r * tileSize, tileSize, nowSec);
    }
  }

  // Telegraph laser sightlines
  if (state.laserTelegraph) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 2;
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

  // 2. Visible power-ups
  for (const item of state.visibleItems) {
    drawPowerUp(ctx, item, ox, oy, tileSize, nowSec);
  }

  // 3. Bombs
  for (const bomb of state.bombs) {
    drawBomb(ctx, bomb, ox, oy, tileSize, nowSec);
  }

  // 4. Active blasts
  for (const blast of state.blasts) {
    drawBlast(ctx, blast, ox, oy, tileSize);
  }

  // 5. Players & Enemies
  for (const player of state.players) {
    drawPlayer(ctx, player, ox, oy, tileSize, nowSec);
  }
  for (const enemy of state.enemies) {
    drawEnemy(ctx, enemy, ox, oy, tileSize, nowSec);
  }

  // 6. Bush concealment overlay
  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      if (state.grid[tileIndex(c, r)] === 'bush') {
        const bx = ox + c * tileSize;
        const by = oy + r * tileSize;
        ctx.fillStyle = 'rgba(22, 163, 74, 0.86)';
        ctx.beginPath();
        ctx.arc(bx + tileSize * 0.5, by + tileSize * 0.5, tileSize * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 7. Stage 7 torchlight vignette
  if (state.torchlightRadius > 0) {
    const hero = state.players[0];
    if (hero) {
      const gx = ox + hero.x * tileSize;
      const gy = oy + hero.y * tileSize;
      const grad = ctx.createRadialGradient(
        gx,
        gy,
        tileSize * 1.4,
        gx,
        gy,
        tileSize * state.torchlightRadius,
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(3,7,18,0.84)');
      ctx.fillStyle = grad;
      ctx.fillRect(ox, oy, boardW, boardH);
    }
  }

  // 8. Floating popups
  for (const pop of visual.popups) {
    const alpha = Math.max(0, Math.min(1, pop.ttl / pop.maxTtl));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pop.color;
    ctx.font = `bold ${Math.max(11, Math.floor(tileSize * 0.36))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pop.text, ox + pop.x * tileSize, oy + pop.y * tileSize);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
