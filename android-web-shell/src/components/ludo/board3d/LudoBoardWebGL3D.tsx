import {
  memo,
  useCallback,
  useEffect,
  useRef,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { isDocumentHidden, subscribeDocumentVisibility } from '../../../lib/arcadeAudio';
import {
  isLudoTimelineBusy,
  stepLudoVisualTimeline,
  type LudoVisualTimeline,
} from '../ludoAnimations';
import { computeBoardMetrics, type LudoBoardMetrics } from '../ludoBoardLayout';
import type { LudoAnimSpeed, LudoGameState } from '../ludoTypes';
import { LUDO_ATLAS_SIZE } from './ludoBoardAtlas';
import {
  unprojectLudoRayToBoardPlane,
  type LudoOrbitCamera,
} from './ludoWebglGeometry';
import { LudoWebglScene, worldXZToCanvas } from './ludoWebglScene';

export interface LudoBoardWebGL3DProps {
  stateRef: MutableRefObject<LudoGameState>;
  timelineRef: MutableRefObject<LudoVisualTimeline>;
  localActorId: string;
  selectedMoveId: string | null;
  hoveredHorseIndex: number | null;
  speed: LudoAnimSpeed;
  muted: boolean;
  reducedMotion: boolean;
  paused?: boolean;
  resetSignal?: number;
  rematchKey?: number;
  syncTick: number;
  onTimelineSettled: () => void;
  onBoardTap: (canvasX: number, canvasY: number, metrics: LudoBoardMetrics) => void;
  onBoardHover: (canvasX: number, canvasY: number, metrics: LudoBoardMetrics) => void;
  onWebglUnavailable: () => void;
}

const DEFAULT_CAMERA: LudoOrbitCamera = {
  yaw: 0,
  pitch: 0.92,
  dist: 15.2,
  targetX: 0,
  targetZ: 0.15,
};

const DRAG_THRESHOLD_PX = 8;

function getMobile3dDpr(): number {
  if (typeof window === 'undefined') return 1;
  const isCoarse =
    (typeof window.innerWidth === 'number' && window.innerWidth <= 768) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  return Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5);
}

export const LudoBoardWebGL3D = memo(function LudoBoardWebGL3D({
  stateRef,
  timelineRef,
  localActorId,
  selectedMoveId,
  hoveredHorseIndex,
  speed,
  muted,
  reducedMotion,
  paused = false,
  resetSignal = 0,
  rematchKey = 0,
  syncTick,
  onTimelineSettled,
  onBoardTap,
  onBoardHover,
  onWebglUnavailable,
}: LudoBoardWebGL3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<LudoWebglScene | null>(null);
  const camRef = useRef<LudoOrbitCamera>({ ...DEFAULT_CAMERA });
  const dimsRef = useRef<{ cssW: number; cssH: number; dpr: number }>({ cssW: 0, cssH: 0, dpr: 1 });
  const dirtyRef = useRef<boolean>(true);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

  const localActorRef = useRef(localActorId);
  localActorRef.current = localActorId;
  const selectedMoveRef = useRef(selectedMoveId);
  selectedMoveRef.current = selectedMoveId;
  const hoveredRef = useRef(hoveredHorseIndex);
  hoveredRef.current = hoveredHorseIndex;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onSettledRef = useRef(onTimelineSettled);
  onSettledRef.current = onTimelineSettled;
  const onUnavailableRef = useRef(onWebglUnavailable);
  onUnavailableRef.current = onWebglUnavailable;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    pinchDist: number;
    totalMoved: number;
  } | null>(null);

  const wakeRef = useRef<(() => void) | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    wakeRef.current?.();
  }, []);

  useEffect(() => {
    markDirty();
  }, [syncTick, selectedMoveId, hoveredHorseIndex, localActorId, reducedMotion, markDirty]);

  useEffect(() => {
    if (resetSignal === 0 && rematchKey === 0) return;
    camRef.current = { ...DEFAULT_CAMERA };
    markDirty();
  }, [resetSignal, rematchKey, markDirty]);

  useEffect(() => {
    if (paused) stopRef.current?.();
    else if (!isDocumentHidden()) markDirty();
  }, [paused, markDirty]);

  // WebGL2 init + ResizeObserver (ZERO getBoundingClientRect inside RAF!) + On-demand idle sleep
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = LudoWebglScene.create(canvas);
    if (!scene) {
      onUnavailableRef.current();
      return;
    }
    sceneRef.current = scene;

    const syncCanvasDims = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(120, Math.round(rect.width || canvas.clientWidth || 480));
      const cssH = Math.max(120, Math.round(rect.height || canvas.clientHeight || 480));
      const dpr = getMobile3dDpr();
      dimsRef.current = { cssW, cssH, dpr };
      const pxW = Math.max(120, Math.round(cssW * dpr));
      const pxH = Math.max(120, Math.round(cssH * dpr));
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      dirtyRef.current = true;
    };
    syncCanvasDims();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        syncCanvasDims();
        wakeRef.current?.();
      });
      ro.observe(canvas);
    }

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      stopRef.current?.();
      onUnavailableRef.current();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const atlasMetrics = computeBoardMetrics(LUDO_ATLAS_SIZE, LUDO_ATLAS_SIZE);

    const stopLoop = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTsRef.current = 0;
    };

    const needsContinuousLoop = (st: LudoGameState, tl: LudoVisualTimeline): boolean => {
      if (isLudoTimelineBusy(tl)) return true;
      if (tl.particles.length > 0 || tl.stairFlashes.length > 0 || tl.shakeTimer > 0) return true;
      if (!reducedRef.current) {
        if (st.phase === 'rolling' && st.currentPlayerId === localActorRef.current) return true;
        if (st.phase === 'selecting' && st.currentPlayerId === localActorRef.current) return true;
        if (st.players.some((p) => p.horses.some((h) => h.locked))) return true;
      }
      return false;
    };

    const tick = (ts: number) => {
      rafRef.current = null;
      if (pausedRef.current || isDocumentHidden() || !sceneRef.current) {
        lastTsRef.current = 0;
        return;
      }
      const dt = lastTsRef.current === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTsRef.current) / 1000));
      lastTsRef.current = ts;

      const st = stateRef.current;
      const tl = timelineRef.current;
      const wasDiceActive = Boolean(tl.activeDice);
      stepLudoVisualTimeline(tl, dt, speedRef.current, atlasMetrics, mutedRef.current, reducedRef.current);
      if (wasDiceActive !== Boolean(tl.activeDice)) {
        onSettledRef.current();
      }

      const active = needsContinuousLoop(st, tl);
      if (dirtyRef.current || active) {
        dirtyRef.current = false;
        sceneRef.current.render(
          canvas.width,
          canvas.height,
          camRef.current,
          st,
          tl,
          localActorRef.current,
          selectedMoveRef.current,
          hoveredRef.current,
          reducedRef.current,
        );
      }

      if (active || dirtyRef.current) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        lastTsRef.current = 0;
      }
    };

    const wakeLoop = () => {
      if (pausedRef.current || isDocumentHidden() || rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(tick);
    };

    wakeRef.current = wakeLoop;
    stopRef.current = stopLoop;
    wakeLoop();

    const unsubVis = subscribeDocumentVisibility((hidden) => {
      if (hidden) stopLoop();
      else {
        dirtyRef.current = true;
        wakeLoop();
      }
    });

    return () => {
      stopLoop();
      unsubVis();
      ro?.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      scene.dispose();
      sceneRef.current = null;
      wakeRef.current = null;
      stopRef.current = null;
    };
  }, [stateRef, timelineRef]);

  const rayPickCanvas = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const hit = unprojectLudoRayToBoardPlane(ndcX, ndcY, camRef.current, rect.width / rect.height, 0);
    if (!hit) return null;
    const metrics = computeBoardMetrics(LUDO_ATLAS_SIZE, LUDO_ATLAS_SIZE);
    const pt = worldXZToCanvas(hit.x, hit.z, metrics);
    return { x: pt.x, y: pt.y, metrics };
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      gestureRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        pinchDist: 0,
        totalMoved: 0,
      };
    } else if (pts.length >= 2) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      gestureRef.current = {
        startX: pts[0].x,
        startY: pts[0].y,
        lastX: pts[0].x,
        lastY: pts[0].y,
        pinchDist: dist,
        totalMoved: DRAG_THRESHOLD_PX + 1,
      };
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) {
      const picked = rayPickCanvas(e.clientX, e.clientY);
      if (picked) onBoardHover(picked.x, picked.y, picked.metrics);
      return;
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;
    if (!g) return;

    const pts = Array.from(pointersRef.current.values());
    if (pts.length >= 2) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (g.pinchDist > 0) {
        const delta = (g.pinchDist - dist) * 0.032;
        camRef.current.dist = Math.max(10.5, Math.min(19.5, camRef.current.dist + delta));
        markDirty();
      }
      g.pinchDist = dist;
      g.totalMoved += 10;
      return;
    }

    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    g.totalMoved += Math.hypot(dx, dy);

    if (g.totalMoved >= DRAG_THRESHOLD_PX) {
      camRef.current.yaw -= dx * 0.0085;
      camRef.current.pitch = Math.max(0.45, Math.min(1.36, camRef.current.pitch + dy * 0.0065));
      markDirty();
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      if (g && g.totalMoved < DRAG_THRESHOLD_PX) {
        const picked = rayPickCanvas(e.clientX, e.clientY);
        if (picked) onBoardTap(picked.x, picked.y, picked.metrics);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    camRef.current.dist = Math.max(10.5, Math.min(19.5, camRef.current.dist + e.deltaY * 0.008));
    markDirty();
  };

  return (
    <canvas
      ref={canvasRef}
      className="ld-canvas ld-canvas--3d"
      data-testid="ludo-canvas"
      data-camera-mode="3d"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    />
  );
});

export default LudoBoardWebGL3D;
