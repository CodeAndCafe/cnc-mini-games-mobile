import { useEffect, useRef } from 'react';
import {
  SKYGARDEN_ASSETS,
  SKYGARDEN_SHEET_META,
} from './skygardenCatalog';
import {
  drawActiveCloudAndDecors,
  drawAirshipAndVisitor,
  drawBeanstalkVine,
  drawGardenPlots,
  drawPetCrittersAndWeather,
  drawSkyAndFarLayer,
  drawTowerNeighbors,
  getAirshipHitbox,
  getBeanstalkUnlockHitbox,
  getDecorPadCoords,
  getPlotCoords,
  getVisitorHitbox,
  type AirshipAnimState,
  type AmbientDrop,
  type AtlasBundle,
  type CritterState,
  type PetRoamState,
} from './SkygardenCanvasLayers';
import {
  SkygardenVfxPool,
  type HudTargetPoints,
  type SkygardenVfxEvent,
} from './SkygardenVfxPool';
import {
  SKYGARDEN_DECORS_PER_TIER,
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenHudTargetKey,
  type SkygardenSpriteSheetKey,
  type SkygardenState,
  type SkyThemeId,
} from './skygardenTypes';

export interface SkygardenCanvasProps {
  garden: SkygardenState;
  activeTier: number;
  selectedPlotIndex: number;
  isVisitingNeighbor?: boolean;
  sheetOpen?: boolean;
  canUnlockNextTier?: boolean;
  airshipLaunchSeq?: number;
  vfxEvents: SkygardenVfxEvent[];
  hudTargets: HudTargetPoints;
  onHudPulse?: (key: SkygardenHudTargetKey) => void;
  onTapPlot: (plotIndex: number, screenX: number, screenY: number) => void;
  onSwipePlots?: (mode: 'harvest' | 'water' | 'plant', plotIndices: number[]) => void;
  onTapAirship?: () => void;
  onTapVisitor?: () => void;
  onTapUnlockNext?: () => void;
  onTapDecorPad?: (slotIndex: number) => void;
  onTapPet?: () => void;
  onTapEmptySky?: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function emptyBundle(): AtlasBundle {
  return {
    backdrops: {
      daylight: null,
      sunset: null,
      sakura: null,
      storm: null,
      aurora: null,
      starlight: null,
    },
    sheets: {},
  };
}

export function SkygardenCanvas({
  garden,
  activeTier,
  selectedPlotIndex,
  isVisitingNeighbor = false,
  sheetOpen = false,
  canUnlockNextTier = false,
  airshipLaunchSeq = 0,
  vfxEvents,
  hudTargets,
  onHudPulse,
  onTapPlot,
  onSwipePlots,
  onTapAirship,
  onTapVisitor,
  onTapUnlockNext,
  onTapDecorPad,
  onTapPet,
  onTapEmptySky,
}: SkygardenCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bundleRef = useRef<AtlasBundle>(emptyBundle());
  const vfxPoolRef = useRef<SkygardenVfxPool | null>(null);
  if (!vfxPoolRef.current) vfxPoolRef.current = new SkygardenVfxPool();

  const processedVfxIdRef = useRef<number>(0);
  const prevTierRef = useRef<number>(activeTier);
  const panAnimRef = useRef<{ active: boolean; fromOffset: number; elapsed: number }>({
    active: false,
    fromOffset: 0,
    elapsed: 0,
  });
  const sheetOffsetRef = useRef<number>(0);
  const petRoamRef = useRef<PetRoamState>({
    initialized: false,
    x: 195,
    y: 520,
    tx: 195,
    ty: 520,
    facingLeft: false,
    pauseSec: 1.2,
    hopPhase: 0,
    moodTimer: 0,
    moodIcon: null,
  });
  const airshipAnimRef = useRef<AirshipAnimState>({
    launching: false,
    launchT: 0,
    steamTimer: 0,
  });
  const prevAirshipSeqRef = useRef<number>(airshipLaunchSeq);
  const swipeStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    isDragging: boolean;
    mode: 'harvest' | 'water' | 'plant' | null;
    plots: number[];
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    isDragging: false,
    mode: null,
    plots: [],
  });

  const latestRef = useRef({
    garden,
    activeTier,
    selectedPlotIndex,
    isVisitingNeighbor,
    sheetOpen,
    canUnlockNextTier,
    hudTargets,
    onHudPulse,
  });
  latestRef.current = {
    garden,
    activeTier,
    selectedPlotIndex,
    isVisitingNeighbor,
    sheetOpen,
    canUnlockNextTier,
    hudTargets,
    onHudPulse,
  };

  // Trigger 420ms vertical elevator camera pan on floor change
  useEffect(() => {
    if (prevTierRef.current !== activeTier) {
      const dir = activeTier > prevTierRef.current ? 1 : -1;
      prevTierRef.current = activeTier;
      panAnimRef.current = { active: true, fromOffset: dir * 130, elapsed: 0 };
    }
  }, [activeTier]);

  // Trigger 2.2s Airship launch cinematic
  useEffect(() => {
    if (airshipLaunchSeq > prevAirshipSeqRef.current) {
      prevAirshipSeqRef.current = airshipLaunchSeq;
      airshipAnimRef.current.launching = true;
      airshipAnimRef.current.launchT = 0;
    }
  }, [airshipLaunchSeq]);

  // Load all 6 biome backdrops + 13 sprite sheets once
  useEffect(() => {
    let alive = true;
    const backdropEntries: Array<[SkyThemeId, string]> = [
      ['daylight', SKYGARDEN_ASSETS.backdrop],
      ['sunset', SKYGARDEN_ASSETS.backdropSunset],
      ['sakura', SKYGARDEN_ASSETS.backdropSakura],
      ['storm', SKYGARDEN_ASSETS.backdropStorm],
      ['aurora', SKYGARDEN_ASSETS.backdropAurora],
      ['starlight', SKYGARDEN_ASSETS.backdropCosmos],
    ];
    const sheetKeys = Object.keys(SKYGARDEN_SHEET_META) as SkygardenSpriteSheetKey[];

    void Promise.all([
      ...backdropEntries.map(([, url]) => loadImage(url)),
      ...sheetKeys.map((k) => loadImage(SKYGARDEN_SHEET_META[k].url)),
    ]).then((images) => {
      if (!alive) return;
      const next = emptyBundle();
      backdropEntries.forEach(([theme], i) => {
        next.backdrops[theme] = images[i] ?? null;
      });
      sheetKeys.forEach((k, i) => {
        next.sheets[k] = images[backdropEntries.length + i] ?? null;
      });
      bundleRef.current = next;
    });

    return () => {
      alive = false;
    };
  }, []);

  // Process newly arrived VFX events into the zero-alloc pool
  useEffect(() => {
    const canvas = canvasRef.current;
    const pool = vfxPoolRef.current;
    if (!pool) return;
    const rect = canvas?.getBoundingClientRect();
    const w = Math.max(300, rect?.width || 390);
    const h = Math.max(300, rect?.height || 660);
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (const ev of vfxEvents) {
      if (ev.id <= processedVfxIdRef.current) continue;
      processedVfxIdRef.current = ev.id;
      let px = (ev.xNorm ?? 0.5) * w;
      let py = (ev.yNorm ?? 0.55) * h;
      if (typeof ev.plotIndex === 'number') {
        const pt = getPlotCoords(ev.plotIndex % SKYGARDEN_PLOTS_PER_TIER, w, h, sheetOffsetRef.current);
        px = pt.cx;
        py = pt.cy;
      } else if (ev.kind === 'airship') {
        const air = getAirshipHitbox(w, h, sheetOffsetRef.current);
        px = air.cx;
        py = air.cy;
      } else if (ev.kind === 'pet_heart') {
        px = petRoamRef.current.x;
        py = petRoamRef.current.y;
      }
      pool.triggerEvent(ev, px, py, latestRef.current.hudTargets, w, reduced);
    }
  }, [vfxEvents]);

  // Main 60fps living canvas loop with ResizeObserver & document.hidden pause
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drops: AmbientDrop[] = Array.from({ length: 34 }, (_, i) => ({
      x: ((i + 0.5) * 0.7548776662) % 1,
      y: ((i + 0.5) * 0.5698402909) % 1,
      vx: 0.02 + (i % 5) * 0.008,
      vy: 0.08 + (i % 7) * 0.025,
      size: 2 + (i % 4),
      phase: i * 0.7,
    }));
    const critters: CritterState[] = [
      { x: 0.25, y: 0.48, phase: 0.2, speed: 1.4, color: '#fde047' },
      { x: 0.68, y: 0.52, phase: 2.1, speed: 1.2, color: '#f9a8d4' },
      { x: 0.45, y: 0.64, phase: 4.0, speed: 1.5, color: '#7dd3fc' },
      { x: 0.8, y: 0.44, phase: 5.2, speed: 1.3, color: '#86efac' },
    ];

    let viewW = Math.max(300, Math.floor(canvas.getBoundingClientRect().width || 390));
    let viewH = Math.max(300, Math.floor(canvas.getBoundingClientRect().height || 660));

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      viewW = Math.max(280, Math.floor(rect.width || 390));
      viewH = Math.max(280, Math.floor(rect.height || 660));
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const targetW = Math.floor(viewW * dpr);
      const targetH = Math.floor(viewH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncSize);
      ro.observe(canvas);
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const render = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now / 1000;
      const {
        garden: g,
        activeTier: tier,
        selectedPlotIndex: selIdx,
        isVisitingNeighbor: visiting,
        sheetOpen: isSheetOpen,
        canUnlockNextTier: canUnlock,
        onHudPulse: pulseCb,
      } = latestRef.current;

      // Smooth upward camera offset when bottom sheet is open on portrait
      const targetSheetOffset = isSheetOpen && viewH > viewW ? -viewH * 0.14 : 0;
      sheetOffsetRef.current += (targetSheetOffset - sheetOffsetRef.current) * Math.min(1, dt * 10);

      // 420ms easeOutCubic vertical elevator pan
      let panOffset = 0;
      if (panAnimRef.current.active) {
        panAnimRef.current.elapsed += dt;
        const p = Math.min(1, panAnimRef.current.elapsed / 0.42);
        const ease = 1 - Math.pow(1 - p, 3);
        panOffset = panAnimRef.current.fromOffset * (1 - ease);
        if (p >= 1) panAnimRef.current.active = false;
      }
      const yOffset = sheetOffsetRef.current + panOffset;

      if (airshipAnimRef.current.launching) {
        airshipAnimRef.current.launchT += dt;
        if (airshipAnimRef.current.launchT >= 2.2) {
          airshipAnimRef.current.launching = false;
          airshipAnimRef.current.launchT = 0;
        }
      }

      const bundle = bundleRef.current;
      drawSkyAndFarLayer(ctx, bundle, viewW, viewH, tier, g.weather.id, tSec, yOffset, reducedMotion);
      drawTowerNeighbors(ctx, bundle, viewW, viewH, tier, g.unlockedTiers, yOffset);
      drawBeanstalkVine(ctx, bundle, viewW, viewH, tSec, canUnlock && !visiting, reducedMotion);
      drawAirshipAndVisitor(
        ctx,
        bundle,
        g,
        viewW,
        viewH,
        yOffset,
        tSec,
        airshipAnimRef.current,
        visiting,
        reducedMotion,
      );
      drawActiveCloudAndDecors(ctx, bundle, g, tier, viewW, viewH, yOffset, tSec, reducedMotion);
      drawGardenPlots(ctx, bundle, g, tier, selIdx, viewW, viewH, yOffset, tSec, reducedMotion);
      drawPetCrittersAndWeather(
        ctx,
        bundle,
        g,
        tier,
        viewW,
        viewH,
        yOffset,
        dt,
        tSec,
        petRoamRef.current,
        drops,
        critters,
        reducedMotion,
      );
      vfxPoolRef.current?.updateAndDraw(ctx, dt, pulseCb);

      rafId = window.requestAnimationFrame(render);
    };

    const onVisChange = () => {
      if (!document.hidden && rafId === 0) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    rafId = window.requestAnimationFrame(render);

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      ro?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const hitTestPlot = (x: number, y: number, w: number, h: number): number => {
    const startPlot = activeTier * SKYGARDEN_PLOTS_PER_TIER;
    let bestPlot = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let slot = 0; slot < SKYGARDEN_PLOTS_PER_TIER; slot += 1) {
      const { cx, cy, r } = getPlotCoords(slot, w, h, sheetOffsetRef.current);
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= r * 1.2 && dist < bestDist) {
        bestDist = dist;
        bestPlot = startPlot + slot;
      }
    }
    return bestPlot;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const plotIdx = hitTestPlot(x, y, rect.width, rect.height);
    let mode: 'harvest' | 'water' | 'plant' | null = null;
    if (plotIdx >= 0 && !isVisitingNeighbor) {
      const pl = garden.plots[plotIdx];
      if (pl?.plantId && pl.progress >= SKYGARDEN_PROGRESS_MAX) mode = 'harvest';
      else if (pl?.plantId && !pl.watered) mode = 'water';
      else if (pl?.potId && !pl.plantId) mode = 'plant';
    }
    swipeStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: x,
      startY: y,
      isDragging: false,
      mode,
      plots: plotIdx >= 0 && mode ? [plotIdx] : [],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = swipeStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId || isVisitingNeighbor) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (!st.isDragging && Math.hypot(x - st.startX, y - st.startY) > 16) {
      st.isDragging = true;
    }
    if (!st.isDragging) return;
    vfxPoolRef.current?.addSwipePoint(x, y);
    const pIdx = hitTestPlot(x, y, rect.width, rect.height);
    if (pIdx < 0) return;
    const pl = garden.plots[pIdx];
    if (!pl) return;
    if (!st.mode) {
      if (pl.plantId && pl.progress >= SKYGARDEN_PROGRESS_MAX) st.mode = 'harvest';
      else if (pl.plantId && !pl.watered) st.mode = 'water';
      else if (pl.potId && !pl.plantId) st.mode = 'plant';
    }
    if (!st.mode || st.plots.includes(pIdx)) return;
    const matches =
      (st.mode === 'harvest' && pl.plantId && pl.progress >= SKYGARDEN_PROGRESS_MAX) ||
      (st.mode === 'water' && pl.plantId && !pl.watered && pl.progress < SKYGARDEN_PROGRESS_MAX) ||
      (st.mode === 'plant' && pl.potId && !pl.plantId);
    if (matches) st.plots.push(pIdx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = swipeStateRef.current;
    swipeStateRef.current.active = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (st.isDragging && st.mode && st.plots.length >= 2 && onSwipePlots) {
      onSwipePlots(st.mode, st.plots);
      return;
    }

    // 1. Check plots first
    const plotIdx = hitTestPlot(x, y, rect.width, rect.height);
    if (plotIdx >= 0) {
      const pt = getPlotCoords(plotIdx % SKYGARDEN_PLOTS_PER_TIER, rect.width, rect.height, sheetOffsetRef.current);
      onTapPlot(plotIdx, pt.cx, pt.cy);
      return;
    }

    // 2. Check Pet tap-to-pet
    if (Math.hypot(x - petRoamRef.current.x, y - petRoamRef.current.y) <= 30) {
      petRoamRef.current.moodIcon = 'heart';
      petRoamRef.current.moodTimer = 1.6;
      onTapPet?.();
      return;
    }

    // 3. Check Airship dock
    const airHb = getAirshipHitbox(rect.width, rect.height, sheetOffsetRef.current);
    if (!isVisitingNeighbor && Math.hypot(x - airHb.cx, y - airHb.cy) <= airHb.r + 8) {
      onTapAirship?.();
      return;
    }

    // 4. Check Visitor Hot-Air Balloon
    const visHb = getVisitorHitbox(rect.width, rect.height, sheetOffsetRef.current);
    if (!isVisitingNeighbor && Math.hypot(x - visHb.cx, y - visHb.cy) <= visHb.r + 8) {
      onTapVisitor?.();
      return;
    }

    // 5. Check Beanstalk Unlock Blossom
    if (canUnlockNextTier && !isVisitingNeighbor) {
      const bHb = getBeanstalkUnlockHitbox(rect.width, rect.height);
      if (Math.hypot(x - bHb.cx, y - bHb.cy) <= bHb.r + 10) {
        onTapUnlockNext?.();
        return;
      }
    }

    // 6. Check 3 Decor Pads
    if (!isVisitingNeighbor) {
      for (let s = 0; s < SKYGARDEN_DECORS_PER_TIER; s += 1) {
        const pad = getDecorPadCoords(s, rect.width, rect.height, sheetOffsetRef.current);
        if (Math.hypot(x - pad.cx, y - pad.cy) <= pad.r + 8) {
          onTapDecorPad?.(s);
          return;
        }
      }
    }

    onTapEmptySky?.();
  };

  return (
    <canvas
      ref={canvasRef}
      className="sg-canvas"
      aria-label="Sân Vườn Mây 10 tầng sống động"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        swipeStateRef.current.active = false;
      }}
    />
  );
}
