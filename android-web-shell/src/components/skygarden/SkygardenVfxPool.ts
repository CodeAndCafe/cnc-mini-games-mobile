import type { SkygardenHudTargetKey } from './skygardenTypes';

export interface HudTargetPoint {
  x: number;
  y: number;
}

export type HudTargetPoints = Partial<Record<SkygardenHudTargetKey, HudTargetPoint>>;

export interface SkygardenVfxEvent {
  id: number;
  kind:
    | 'sow'
    | 'water'
    | 'harvest'
    | 'rare_harvest'
    | 'pest'
    | 'enhance_ok'
    | 'enhance_fail'
    | 'decor'
    | 'booster'
    | 'airship'
    | 'pet_heart'
    | 'level_up';
  plotIndex?: number;
  xNorm?: number;
  yNorm?: number;
  label?: string;
  color?: string;
  goldArcs?: number;
  dustArcs?: number;
  gemArcs?: number;
  xpArcs?: number;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 0 | 1 | 2; // 0=circle, 1=petal/diamond, 2=heart/star
  rot: number;
  vrot: number;
}

interface PooledTrail {
  active: boolean;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  color: string;
  rimColor: string;
  size: number;
  targetKey: SkygardenHudTargetKey;
}

interface PooledPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  scale: number;
}

interface PooledRing {
  active: boolean;
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface PooledWaterCan {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface SwipePoint {
  active: boolean;
  x: number;
  y: number;
  life: number;
}

const MAX_PARTICLES = 140;
const MAX_TRAILS = 48;
const MAX_POPUPS = 24;
const MAX_RINGS = 16;
const MAX_WATER_CANS = 6;
const MAX_SWIPE_PTS = 24;

/** Zero-allocation pooled VFX manager for locked 60fps mobile Canvas rendering. */
export class SkygardenVfxPool {
  private particles: PooledParticle[];
  private trails: PooledTrail[];
  private popups: PooledPopup[];
  private rings: PooledRing[];
  private waterCans: PooledWaterCan[];
  private swipePts: SwipePoint[];
  private pCursor = 0;
  private tCursor = 0;
  private popCursor = 0;
  private rCursor = 0;
  private wCursor = 0;
  private swCursor = 0;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      g: 0,
      size: 3,
      life: 0,
      maxLife: 1,
      color: '#fde047',
      shape: 0,
      rot: 0,
      vrot: 0,
    }));
    this.trails = Array.from({ length: MAX_TRAILS }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      cx: 0,
      cy: 0,
      tx: 0,
      ty: 0,
      t: 0,
      dur: 0.6,
      color: '#fde047',
      rimColor: '#ffffff',
      size: 6,
      targetKey: 'gold',
    }));
    this.popups = Array.from({ length: MAX_POPUPS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -42,
      life: 0,
      maxLife: 1.15,
      text: '',
      color: '#fde047',
      scale: 1,
    }));
    this.rings = Array.from({ length: MAX_RINGS }, () => ({
      active: false,
      x: 0,
      y: 0,
      r0: 8,
      r1: 56,
      life: 0,
      maxLife: 0.5,
      color: '#38bdf8',
      lineWidth: 2.5,
    }));
    this.waterCans = Array.from({ length: MAX_WATER_CANS }, () => ({
      active: false,
      x: 0,
      y: 0,
      life: 0,
      maxLife: 0.55,
    }));
    this.swipePts = Array.from({ length: MAX_SWIPE_PTS }, () => ({
      active: false,
      x: 0,
      y: 0,
      life: 0,
    }));
  }

  public addSwipePoint(x: number, y: number): void {
    const pt = this.swipePts[this.swCursor];
    this.swCursor = (this.swCursor + 1) % MAX_SWIPE_PTS;
    pt.active = true;
    pt.x = x;
    pt.y = y;
    pt.life = 0.28;
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    g: number,
    size: number,
    maxLife: number,
    color: string,
    shape: 0 | 1 | 2,
  ): void {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.g = g;
    p.size = size;
    p.life = 0;
    p.maxLife = maxLife;
    p.color = color;
    p.shape = shape;
    p.rot = Math.random() * Math.PI * 2;
    p.vrot = (Math.random() - 0.5) * 9;
  }

  public spawnRing(
    x: number,
    y: number,
    r0: number,
    r1: number,
    color: string,
    maxLife = 0.48,
    lineWidth = 2.6,
  ): void {
    const r = this.rings[this.rCursor];
    this.rCursor = (this.rCursor + 1) % MAX_RINGS;
    r.active = true;
    r.x = x;
    r.y = y;
    r.r0 = r0;
    r.r1 = r1;
    r.life = 0;
    r.maxLife = maxLife;
    r.color = color;
    r.lineWidth = lineWidth;
  }

  public spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    if (!text) return;
    const pop = this.popups[this.popCursor];
    this.popCursor = (this.popCursor + 1) % MAX_POPUPS;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.vy = -44;
    pop.life = 0;
    pop.maxLife = 1.25;
    pop.text = text;
    pop.color = color;
    pop.scale = scale;
  }

  public spawnWaterCan(x: number, y: number): void {
    const wc = this.waterCans[this.wCursor];
    this.wCursor = (this.wCursor + 1) % MAX_WATER_CANS;
    wc.active = true;
    wc.x = x;
    wc.y = y;
    wc.life = 0;
    wc.maxLife = 0.58;
  }

  public spawnHudArc(
    sx: number,
    sy: number,
    targetKey: SkygardenHudTargetKey,
    targets: HudTargetPoints,
    w: number,
    count: number,
  ): void {
    const fallback: Record<SkygardenHudTargetKey, HudTargetPoint> = {
      xp: { x: w * 0.24, y: 24 },
      gold: { x: w * 0.54, y: 24 },
      dust: { x: w * 0.67, y: 24 },
      gems: { x: w * 0.78, y: 24 },
    };
    const dst = targets[targetKey] ?? fallback[targetKey];
    const color =
      targetKey === 'gold'
        ? '#facc15'
        : targetKey === 'dust'
          ? '#38bdf8'
          : targetKey === 'gems'
            ? '#c084fc'
            : '#4ade80';
    const rim = targetKey === 'gold' ? '#fef9c3' : '#ffffff';

    for (let i = 0; i < count; i += 1) {
      const tr = this.trails[this.tCursor];
      this.tCursor = (this.tCursor + 1) % MAX_TRAILS;
      tr.active = true;
      tr.sx = sx + (Math.random() - 0.5) * 20;
      tr.sy = sy + (Math.random() - 0.5) * 14;
      tr.tx = dst.x;
      tr.ty = dst.y;
      const spreadX = (Math.random() - 0.5) * 130;
      tr.cx = (tr.sx + tr.tx) * 0.5 + spreadX;
      tr.cy = Math.min(tr.sy, tr.ty) - 42 - Math.random() * 68;
      tr.t = -i * 0.045;
      tr.dur = 0.52 + Math.random() * 0.22;
      tr.color = color;
      tr.rimColor = rim;
      tr.size = targetKey === 'gold' ? 6.2 : 5.4;
      tr.targetKey = targetKey;
    }
  }

  public triggerEvent(
    ev: SkygardenVfxEvent,
    x: number,
    y: number,
    targets: HudTargetPoints,
    w: number,
    reducedMotion: boolean,
  ): void {
    if (ev.label) {
      this.spawnPopup(
        x,
        y - 16,
        ev.label,
        ev.color ?? '#fde047',
        ev.kind === 'rare_harvest' || ev.kind === 'level_up' || ev.kind === 'airship' ? 1.18 : 1,
      );
    }
    if (reducedMotion) return;

    if (ev.kind === 'sow') {
      this.spawnRing(x, y + 10, 6, 30, '#a3e635', 0.36, 2);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        this.spawnParticle(x, y + 8, Math.cos(a) * 52, Math.sin(a) * 22 - 28, 120, 4, 0.42, '#d6b48a', 0);
      }
    } else if (ev.kind === 'water') {
      this.spawnWaterCan(x, y - 28);
      this.spawnRing(x, y + 10, 8, 38, '#38bdf8', 0.48, 2.4);
      for (let i = 0; i < 12; i += 1) {
        this.spawnParticle(
          x + (Math.random() - 0.5) * 18,
          y - 24,
          (Math.random() - 0.5) * 48,
          55 + Math.random() * 55,
          180,
          3.4,
          0.46,
          i % 2 === 0 ? '#38bdf8' : '#bae6fd',
          0,
        );
      }
      this.spawnHudArc(x, y - 8, 'xp', targets, w, ev.xpArcs ?? 1);
    } else if (ev.kind === 'harvest' || ev.kind === 'rare_harvest') {
      const isRare = ev.kind === 'rare_harvest';
      const palette = isRare
        ? ['#fde047', '#38bdf8', '#e879f9', '#34d399', '#fb7185']
        : ['#fde047', '#4ade80', '#f9a8d4', '#fef08a'];
      const n = isRare ? 22 : 14;
      this.spawnRing(x, y, 10, isRare ? 64 : 46, isRare ? '#e879f9' : '#fde047', 0.52, isRare ? 3.2 : 2.4);
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.25;
        const spd = 65 + Math.random() * (isRare ? 95 : 65);
        this.spawnParticle(x, y - 8, Math.cos(a) * spd, Math.sin(a) * spd - 40, 150, isRare ? 5 : 4, 0.62, palette[i % palette.length], 1);
      }
      this.spawnHudArc(x, y - 10, 'gold', targets, w, ev.goldArcs ?? (isRare ? 6 : 3));
      this.spawnHudArc(x, y - 10, 'dust', targets, w, ev.dustArcs ?? (isRare ? 3 : 1));
      this.spawnHudArc(x, y - 10, 'xp', targets, w, ev.xpArcs ?? 1);
    } else if (ev.kind === 'pest') {
      this.spawnRing(x, y - 8, 8, 42, '#4ade80', 0.38, 2.5);
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        this.spawnParticle(x, y - 8, Math.cos(a) * 75, Math.sin(a) * 55 - 20, 90, 4, 0.45, i % 2 === 0 ? '#fde047' : '#ffffff', 2);
      }
      this.spawnHudArc(x, y - 8, 'gold', targets, w, ev.goldArcs ?? 4);
      this.spawnHudArc(x, y - 8, 'dust', targets, w, ev.dustArcs ?? 2);
    } else if (ev.kind === 'enhance_ok') {
      this.spawnRing(x, y, 10, 68, '#fde047', 0.58, 3.4);
      for (let i = 0; i < 22; i += 1) {
        const a = (i / 22) * Math.PI * 2;
        this.spawnParticle(x, y, Math.cos(a) * (80 + Math.random() * 55), Math.sin(a) * (70 + Math.random() * 40) - 35, 110, 4.8, 0.68, i % 3 === 0 ? '#c084fc' : '#fde047', 2);
      }
      this.spawnHudArc(x, y, 'xp', targets, w, 2);
    } else if (ev.kind === 'enhance_fail') {
      this.spawnRing(x, y, 8, 42, '#38bdf8', 0.45, 2.2);
      for (let i = 0; i < 8; i += 1) {
        this.spawnParticle(x + (Math.random() - 0.5) * 24, y, (Math.random() - 0.5) * 30, -35 - Math.random() * 35, 20, 4.5, 0.55, '#93c5fd', 0);
      }
    } else if (ev.kind === 'decor' || ev.kind === 'booster') {
      this.spawnRing(x, y, 12, 86, ev.kind === 'decor' ? '#34d399' : '#c084fc', 0.65, 3);
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        this.spawnParticle(x, y, Math.cos(a) * 65, Math.sin(a) * 45 - 30, 60, 4.2, 0.6, i % 2 === 0 ? '#34d399' : '#fde047', 1);
      }
    } else if (ev.kind === 'airship' || ev.kind === 'level_up') {
      const cols = ['#fde047', '#38bdf8', '#fb7185', '#4ade80', '#c084fc'];
      this.spawnRing(x, y, 14, 90, '#fde047', 0.7, 3.2);
      for (let i = 0; i < 26; i += 1) {
        this.spawnParticle(x, y, (Math.random() - 0.5) * 190, -70 - Math.random() * 110, 180, 5, 0.9, cols[i % cols.length], 1);
      }
      this.spawnHudArc(x, y, 'gold', targets, w, ev.goldArcs ?? 8);
      this.spawnHudArc(x, y, 'dust', targets, w, ev.dustArcs ?? 4);
      this.spawnHudArc(x, y, 'gems', targets, w, ev.gemArcs ?? 3);
    } else if (ev.kind === 'pet_heart') {
      for (let i = 0; i < 5; i += 1) {
        this.spawnParticle(x + (Math.random() - 0.5) * 18, y - 14, (Math.random() - 0.5) * 28, -42 - Math.random() * 34, -10, 5.5, 0.78, i % 2 === 0 ? '#fb7185' : '#fda4af', 2);
      }
    }
  }

  public updateAndDraw(
    ctx: CanvasRenderingContext2D,
    dt: number,
    onHudPulse?: (key: SkygardenHudTargetKey) => void,
  ): void {
    // 1. Swipe trail
    let swCount = 0;
    for (let i = 0; i < MAX_SWIPE_PTS; i += 1) {
      const s = this.swipePts[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      swCount += 1;
    }
    if (swCount > 1) {
      ctx.save();
      for (let i = 0; i < MAX_SWIPE_PTS; i += 1) {
        const s = this.swipePts[i];
        if (!s.active) continue;
        const alpha = Math.max(0, s.life / 0.28);
        ctx.fillStyle = `rgba(253, 224, 71, ${(alpha * 0.55).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4 + alpha * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Expanding rings
    ctx.save();
    for (let i = 0; i < MAX_RINGS; i += 1) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        continue;
      }
      const p = r.life / r.maxLife;
      const ease = 1 - (1 - p) * (1 - p);
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * ease, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Watering can pour arcs
    ctx.save();
    for (let i = 0; i < MAX_WATER_CANS; i += 1) {
      const wc = this.waterCans[i];
      if (!wc.active) continue;
      wc.life += dt;
      if (wc.life >= wc.maxLife) {
        wc.active = false;
        continue;
      }
      const p = wc.life / wc.maxLife;
      const tilt = Math.sin(p * Math.PI) * -0.55;
      ctx.save();
      ctx.translate(wc.x + 16, wc.y);
      ctx.rotate(tilt);
      ctx.globalAlpha = p < 0.8 ? 1 : (1 - p) / 0.2;
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-10, -8, 18, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-19, -7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 4. Particles
    ctx.save();
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.72, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    // 5. Quadratic Bezier HUD flying trails
    ctx.save();
    for (let i = 0; i < MAX_TRAILS; i += 1) {
      const tr = this.trails[i];
      if (!tr.active) continue;
      tr.t += dt / tr.dur;
      if (tr.t < 0) continue;
      if (tr.t >= 1) {
        tr.active = false;
        onHudPulse?.(tr.targetKey);
        continue;
      }
      const u = 1 - tr.t;
      const px = u * u * tr.sx + 2 * u * tr.t * tr.cx + tr.t * tr.t * tr.tx;
      const py = u * u * tr.sy + 2 * u * tr.t * tr.cy + tr.t * tr.t * tr.ty;
      ctx.fillStyle = tr.color;
      ctx.strokeStyle = tr.rimColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, tr.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 6. Floating stroked combat-style popups
    ctx.save();
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 0.96;
      const p = pop.life / pop.maxLife;
      const alpha = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
      const fontSize = Math.round(13.5 * pop.scale);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}
