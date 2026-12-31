import { useEffect, useRef } from 'react';
import { isDocumentHidden, subscribeDocumentVisibility } from '../../lib/arcadeAudio';

export interface BauCuaVfxBurst {
  id: number;
  kind: 'chip' | 'win' | 'tam_bao';
  label?: string;
}

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'coin' | 'firework';
}

/** Speeds are written per 1/60 s step, so scale by real time or 120 Hz phones run twice as fast. */
const STEP_MS = 1000 / 60;
/** Falling petals alone only need about 30 fps. */
const IDLE_FRAME_MS = 30;

const PETAL_COLORS = ['#fde047', '#fda4af', '#fef08a', '#fb7185'];
const FIREWORK_COLORS = ['#eab308', '#ef4444', '#fef08a', '#fb923c', '#f43f5e'];

export function BauCuaVfxCanvas({ burst }: { burst: BauCuaVfxBurst | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparksRef = useRef<Spark[]>([]);

  useEffect(() => {
    if (!burst) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    const w = canvas?.clientWidth || 360;
    const h = canvas?.clientHeight || 640;

    if (burst.kind === 'chip') {
      for (let i = 0; i < 6; i += 1) {
        const angle = -Math.PI * 0.75 + Math.random() * Math.PI * 0.5;
        const speed = 2.6 + Math.random() * 2.4;
        sparksRef.current.push({
          x: w * 0.5 + (Math.random() - 0.5) * 80,
          y: h * 0.62,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          life: 0,
          maxLife: 26 + Math.random() * 14,
          size: 4 + Math.random() * 2.5,
          color: '#eab308',
          kind: 'coin',
        });
      }
      return;
    }

    const count = burst.kind === 'tam_bao' ? 42 : 20;
    const originY = burst.kind === 'tam_bao' ? h * 0.3 : h * 0.42;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.2;
      const speed = (burst.kind === 'tam_bao' ? 3.5 : 2.2) + Math.random() * 3.2;
      sparksRef.current.push({
        x: w * 0.5 + (Math.random() - 0.5) * 40,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        life: 0,
        maxLife: 40 + Math.random() * 26,
        size: burst.kind === 'tam_bao' ? 4.5 + Math.random() * 3 : 3.5 + Math.random() * 2.5,
        color: FIREWORK_COLORS[i % FIREWORK_COLORS.length],
        kind: burst.kind === 'tam_bao' ? 'firework' : 'coin',
      });
    }
  }, [burst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    let rafId = 0;
    let lastTs = 0;
    let w = 360;
    let h = 640;
    let hidden = isDocumentHidden();
    const petals: Petal[] = [];

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, canvas.clientWidth || 360);
      h = Math.max(1, canvas.clientHeight || 640);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (petals.length === 0) {
        for (let i = 0; i < 12; i += 1) {
          petals.push({
            x: Math.random() * w,
            y: Math.random() * h,
            vx: -0.25 + Math.random() * 0.5,
            vy: 0.45 + Math.random() * 0.65,
            size: 3.5 + Math.random() * 3,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.04,
            color: PETAL_COLORS[i % PETAL_COLORS.length],
          });
        }
      }
    };

    const tick = (ts: number) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
      if (sparksRef.current.length === 0 && ts - lastTs < IDLE_FRAME_MS) return;
      const step = lastTs ? Math.min(3, Math.max(0, ts - lastTs) / STEP_MS) : 1;
      lastTs = ts;
      ctx.clearRect(0, 0, w, h);

      for (const p of petals) {
        p.x += (p.vx + Math.sin(p.rot) * 0.2) * step;
        p.y += p.vy * step;
        p.rot += p.vrot * step;
        if (p.y > h + 12) {
          p.y = -10;
          p.x = Math.random() * w;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = 0.48;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const nextSparks: Spark[] = [];
      for (const s of sparksRef.current) {
        s.life += step;
        if (s.life >= s.maxLife) continue;
        s.x += s.vx * step;
        s.y += s.vy * step;
        s.vy += 0.14 * step;
        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
        if (s.kind === 'coin') {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
        nextSparks.push(s);
      }
      sparksRef.current = nextSparks;
    };

    const start = () => {
      if (!rafId && !hidden) rafId = window.requestAnimationFrame(tick);
    };
    const unsub = subscribeDocumentVisibility((isHidden) => {
      hidden = isHidden;
      if (!hidden) start();
    });
    resize();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    start();

    return () => {
      observer?.disconnect();
      unsub();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return <canvas ref={canvasRef} className="bc-vfx-canvas" aria-hidden="true" />;
}
