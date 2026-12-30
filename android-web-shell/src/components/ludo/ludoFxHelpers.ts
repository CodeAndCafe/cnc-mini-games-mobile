import type { LudoVisualTimeline } from './ludoAnimations';

export function spawnDustBurst(
  tl: LudoVisualTimeline,
  x: number,
  y: number,
  color: string,
  count = 7,
): void {
  for (let i = 0; i < count; i += 1) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const spd = 28 + Math.random() * 44;
    tl.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 12,
      gravity: 65,
      size: 3 + Math.random() * 3.5,
      color,
      alpha: 0.9,
      life: 0,
      maxLife: 0.34 + Math.random() * 0.16,
      shape: 'circle',
      rotation: 0,
      spin: 0,
    });
  }
}

export function spawnShockwave(
  tl: LudoVisualTimeline,
  x: number,
  y: number,
  color: string,
  size = 16,
): void {
  tl.particles.push({
    x,
    y,
    vx: 0,
    vy: 0,
    gravity: 0,
    size,
    color,
    alpha: 0.95,
    life: 0,
    maxLife: 0.42,
    shape: 'ring',
    rotation: 0,
    spin: 0,
  });
}

export function spawnConfettiBurst(
  tl: LudoVisualTimeline,
  x: number,
  y: number,
  count = 34,
): void {
  const palette = ['#eab308', '#e11d2e', '#0e9f52', '#1d74e8', '#ec4899', '#8b5cf6', '#22d3ee'];
  for (let i = 0; i < count; i += 1) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 60 + Math.random() * 190;
    tl.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 90,
      gravity: 280,
      size: 4 + Math.random() * 5,
      color: palette[i % palette.length],
      alpha: 1,
      life: 0,
      maxLife: 0.85 + Math.random() * 0.6,
      shape: i % 3 === 0 ? 'star' : 'rect',
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 11,
    });
  }
}

export function spawnDizzyStars(
  tl: LudoVisualTimeline,
  x: number,
  y: number,
  count = 2,
): void {
  for (let i = 0; i < count; i += 1) {
    tl.particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 38,
      vy: -25 - Math.random() * 35,
      gravity: 40,
      size: 5 + Math.random() * 3,
      color: i % 2 === 0 ? '#fef08a' : '#fb923c',
      alpha: 1,
      life: 0,
      maxLife: 0.45,
      shape: 'star',
      rotation: Math.random() * Math.PI,
      spin: 8,
    });
  }
}

export function pushCallout(
  tl: LudoVisualTimeline,
  text: string,
  x: number,
  y: number,
  color: string,
  bg: string,
  starburst = false,
): void {
  tl.callouts.push({
    text,
    x,
    y,
    color,
    bg,
    elapsed: 0,
    duration: starburst ? 1.15 : 1.05,
    scale: starburst ? 1.2 : 1,
    starburst,
  });
}
