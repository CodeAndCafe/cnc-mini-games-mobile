import { playLudoSound } from './ludoAudio';
import {
  LUDO_SEAT_VISUALS,
  resolvePathPointCanvas,
  type CanvasPoint,
  type LudoBoardMetrics,
} from './ludoBoardLayout';
import {
  pushCallout,
  spawnConfettiBurst,
  spawnDizzyStars,
  spawnDustBurst,
  spawnShockwave,
} from './ludoFxHelpers';
import type {
  LudoAnimEvent,
  LudoAnimSpeed,
  LudoGameState,
  LudoPathPoint,
  LudoSeatColor,
} from './ludoTypes';

export interface LudoDiceAnim {
  dice: number[];
  displayDice: number[];
  elapsed: number;
  duration: number;
  bouncesTriggered: number;
  isDouble: boolean;
  isOneSix: boolean;
  isBust: boolean;
  seatColor: LudoSeatColor;
}

export interface LudoHorseAnim {
  kind: 'deploy' | 'hop' | 'boost' | 'knockback';
  playerId: string;
  seatColor: LudoSeatColor;
  horseIndex: number;
  path: LudoPathPoint[];
  elapsed: number;
  stepDuration: number;
  totalDuration: number;
  lastStepIndex: number;
  trail: CanvasPoint[];
}

export interface LudoParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'star' | 'rect' | 'ring';
  rotation: number;
  spin: number;
}

export interface LudoFloatingCallout {
  text: string;
  x: number;
  y: number;
  color: string;
  bg: string;
  elapsed: number;
  duration: number;
  scale: number;
  starburst?: boolean;
}

export interface LudoStairFlash {
  seatColor: LudoSeatColor;
  homeRank: number;
  elapsed: number;
  duration: number;
}

export interface LudoVisualTimeline {
  lastProcessedSeq: number;
  queue: LudoAnimEvent[];
  activeDice: LudoDiceAnim | null;
  activeHorse: LudoHorseAnim | null;
  activeKnockbacks: LudoHorseAnim[];
  pendingStepCaptures: LudoAnimEvent[];
  hitstopTimer: number;
  shakeTimer: number;
  shakeMag: number;
  particles: LudoParticle[];
  callouts: LudoFloatingCallout[];
  stairFlashes: LudoStairFlash[];
  victoryFireworksTimer: number;
  victoryFireworksActive: boolean;
  clockSec: number;
}

export interface HorseVisualPose {
  x: number;
  y: number;
  liftZ: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  dizzy: boolean;
  trail: CanvasPoint[];
}

export function createLudoVisualTimeline(initialSeq = 0): LudoVisualTimeline {
  return {
    lastProcessedSeq: initialSeq,
    queue: [],
    activeDice: null,
    activeHorse: null,
    activeKnockbacks: [],
    pendingStepCaptures: [],
    hitstopTimer: 0,
    shakeTimer: 0,
    shakeMag: 0,
    particles: [],
    callouts: [],
    stairFlashes: [],
    victoryFireworksTimer: 0,
    victoryFireworksActive: false,
    clockSec: 0,
  };
}

export function isLudoTimelineBusy(tl: LudoVisualTimeline): boolean {
  return Boolean(
    tl.activeDice ||
      tl.activeHorse ||
      tl.activeKnockbacks.length > 0 ||
      tl.pendingStepCaptures.length > 0 ||
      tl.queue.length > 0 ||
      tl.hitstopTimer > 0,
  );
}

export function ingestLudoEvents(
  tl: LudoVisualTimeline,
  events: readonly LudoAnimEvent[],
): void {
  for (const evt of events) {
    if (evt.seq <= tl.lastProcessedSeq) continue;
    tl.lastProcessedSeq = evt.seq;
    tl.queue.push(evt);
  }
  if (tl.queue.length > 18) {
    tl.queue.splice(0, tl.queue.length - 18);
  }
}

function triggerCaptureKnockback(
  tl: LudoVisualTimeline,
  evt: LudoAnimEvent,
  metrics: LudoBoardMetrics,
  muted: boolean,
  reducedMotion: boolean,
): void {
  const seat: LudoSeatColor = evt.seatColor ?? 'red';
  const victimSeat: LudoSeatColor = evt.capturedSeatColor ?? 'yellow';
  const victimIdx = evt.capturedHorseIndex ?? 0;
  const captureTrack = evt.toTrack ?? evt.fromTrack ?? 0;
  const capturePt = resolvePathPointCanvas({ zone: 'track', trackPos: captureTrack }, metrics, seat);

  tl.shakeTimer = reducedMotion ? 0 : 0.3;
  tl.shakeMag = metrics.cellSize * 0.22;
  playLudoSound('capture', muted);
  spawnShockwave(tl, capturePt.x, capturePt.y, '#ef4444', metrics.cellSize * 0.55);
  spawnDustBurst(tl, capturePt.x, capturePt.y, '#fb923c', 12);
  pushCallout(
    tl,
    evt.callout ?? 'ĐÁ BAY!',
    capturePt.x,
    capturePt.y - metrics.cellSize * 0.85,
    '#fef08a',
    '#dc2626',
    true,
  );

  const dur = reducedMotion ? 0.14 : 0.68;
  tl.activeKnockbacks.push({
    kind: 'knockback',
    playerId: evt.capturedPlayerId ?? '',
    seatColor: victimSeat,
    horseIndex: victimIdx,
    path: [
      { zone: 'track', trackPos: captureTrack },
      { zone: 'stable', seatColor: victimSeat, slotIndex: victimIdx },
    ],
    elapsed: 0,
    stepDuration: dur,
    totalDuration: dur,
    lastStepIndex: -1,
    trail: [],
  });
}

function attachFollowingStepCaptures(tl: LudoVisualTimeline, hopPath: readonly LudoPathPoint[]): void {
  const pathTracks = new Set<number>();
  for (let i = 1; i < hopPath.length; i += 1) {
    const node = hopPath[i];
    if (node.zone === 'track' && typeof node.trackPos === 'number') pathTracks.add(node.trackPos);
  }
  while (tl.queue.length > 0 && tl.queue[0].type === 'horse_capture') {
    const nextCap = tl.queue[0];
    const capTrack = nextCap.toTrack ?? nextCap.fromTrack;
    if (typeof capTrack === 'number' && pathTracks.has(capTrack)) {
      tl.pendingStepCaptures.push(tl.queue.shift()!);
    } else {
      break;
    }
  }
}

function startNextQueuedEvent(
  tl: LudoVisualTimeline,
  metrics: LudoBoardMetrics,
  muted: boolean,
  reducedMotion: boolean,
): void {
  while (!tl.activeDice && !tl.activeHorse && tl.queue.length > 0) {
    const evt = tl.queue.shift()!;
    const seat: LudoSeatColor = evt.seatColor ?? 'red';
    const seatVis = LUDO_SEAT_VISUALS[seat];

    if (evt.type === 'dice_roll') {
      const dice = evt.dice && evt.dice.length > 0 ? evt.dice : [1];
      const dur = reducedMotion ? 0.14 : 0.68;
      tl.activeDice = {
        dice: [...dice],
        displayDice: dice.map(() => Math.floor(Math.random() * 6) + 1),
        elapsed: 0,
        duration: dur,
        bouncesTriggered: 0,
        isDouble: Boolean(evt.isDouble),
        isOneSix: Boolean(evt.isOneSix),
        isBust: Boolean(evt.isBust),
        seatColor: seat,
      };
      playLudoSound('dice_roll', muted);
      if (evt.callout) {
        pushCallout(
          tl,
          evt.callout,
          metrics.centerX,
          metrics.centerY - metrics.cellSize * 1.4,
          evt.isBust ? '#fecdd3' : '#fef08a',
          evt.isBust ? '#be123c' : '#7c2d12',
          Boolean(evt.isDouble || evt.isOneSix || evt.isBust),
        );
      }
      return;
    }

    if (evt.type === 'horse_deploy') {
      const startNode: LudoPathPoint = {
        zone: 'stable',
        seatColor: seat,
        slotIndex: evt.horseIndex ?? 0,
      };
      const deployPath: LudoPathPoint[] =
        evt.path && evt.path.length >= 2
          ? evt.path
          : evt.path && evt.path.length === 1
            ? [startNode, evt.path[0]]
            : typeof evt.toTrack === 'number'
              ? [startNode, { zone: 'track', trackPos: evt.toTrack }]
              : [];
      if (deployPath.length >= 2) {
        const dur = reducedMotion ? 0.12 : 0.48;
        tl.activeHorse = {
          kind: 'deploy',
          playerId: evt.actorId ?? '',
          seatColor: seat,
          horseIndex: evt.horseIndex ?? 0,
          path: deployPath,
          elapsed: 0,
          stepDuration: dur,
          totalDuration: dur,
          lastStepIndex: -1,
          trail: [],
        };
        playLudoSound('deploy', muted);
        const dest = resolvePathPointCanvas(deployPath[deployPath.length - 1], metrics, seat, evt.horseIndex ?? 0);
        spawnShockwave(tl, dest.x, dest.y, '#eab308', metrics.cellSize * 0.45);
        pushCallout(tl, evt.callout ?? 'RA CHUỒNG!', dest.x, dest.y - metrics.cellSize * 0.85, '#fefce8', seatVis.dark);
        return;
      }
    }

    if ((evt.type === 'horse_hop' || evt.type === 'tile_boost') && evt.path && evt.path.length >= 1) {
      const hopPath: LudoPathPoint[] =
        evt.path.length >= 2
          ? evt.path
          : typeof evt.fromTrack === 'number'
            ? [{ zone: 'track', trackPos: evt.fromTrack }, evt.path[0]]
            : evt.path;
      if (hopPath.length >= 2) {
        const steps = hopPath.length - 1;
        const stepDur = reducedMotion ? 0.04 : evt.type === 'tile_boost' ? 0.12 : 0.155;
        tl.activeHorse = {
          kind: evt.type === 'tile_boost' ? 'boost' : 'hop',
          playerId: evt.actorId ?? '',
          seatColor: seat,
          horseIndex: evt.horseIndex ?? 0,
          path: hopPath,
          elapsed: 0,
          stepDuration: stepDur,
          totalDuration: Math.max(0.1, steps * stepDur),
          lastStepIndex: -1,
          trail: [],
        };
        attachFollowingStepCaptures(tl, hopPath);
        if (evt.type === 'tile_boost') {
          playLudoSound('boost', muted);
          const startPt = resolvePathPointCanvas(hopPath[0], metrics, seat, evt.horseIndex ?? 0);
          pushCallout(tl, evt.callout ?? 'TĂNG TỐC +3!', startPt.x, startPt.y - metrics.cellSize * 0.9, '#e0f2fe', '#0369a1');
        }
        return;
      }
    }

    if (evt.type === 'horse_capture') {
      tl.hitstopTimer = reducedMotion ? 0 : 0.06;
      triggerCaptureKnockback(tl, evt, metrics, muted, reducedMotion);
      return;
    }

    if (evt.type === 'horse_crown') {
      const rank = evt.toHomeRank ?? 6;
      const pt = resolvePathPointCanvas({ zone: 'home', homeRank: rank, seatColor: seat }, metrics, seat);
      playLudoSound('crown', muted);
      tl.stairFlashes.push({ seatColor: seat, homeRank: rank, elapsed: 0, duration: 0.9 });
      spawnConfettiBurst(tl, pt.x, pt.y, reducedMotion ? 10 : 42);
      spawnShockwave(tl, pt.x, pt.y, '#eab308', metrics.cellSize * 0.5);
      pushCallout(tl, evt.callout ?? `VỀ ĐÍCH Ô ${rank}!`, pt.x, pt.y - metrics.cellSize * 0.9, '#fef08a', '#854d0e', true);
      continue;
    }

    if (evt.type === 'tile_lucky') {
      playLudoSound('lucky', muted);
      const pt =
        typeof evt.toTrack === 'number'
          ? resolvePathPointCanvas({ zone: 'track', trackPos: evt.toTrack }, metrics, seat)
          : { x: metrics.centerX, y: metrics.centerY };
      spawnConfettiBurst(tl, pt.x, pt.y, reducedMotion ? 8 : 20);
      pushCallout(tl, evt.callout ?? 'Ô MAY MẮN!', pt.x, pt.y - metrics.cellSize * 0.85, '#f5f3ff', '#6d28d9');
      if (evt.path && evt.path.length >= 2) {
        const dur = reducedMotion ? 0.08 : 0.28;
        tl.activeHorse = {
          kind: 'boost',
          playerId: evt.actorId ?? '',
          seatColor: seat,
          horseIndex: evt.horseIndex ?? 0,
          path: evt.path,
          elapsed: 0,
          stepDuration: dur / (evt.path.length - 1),
          totalDuration: dur,
          lastStepIndex: -1,
          trail: [],
        };
        attachFollowingStepCaptures(tl, evt.path);
        return;
      }
      continue;
    }

    if (evt.type === 'bonus_turn') {
      playLudoSound('bonus', muted);
      pushCallout(tl, evt.callout ?? '+1 LƯỢT!', metrics.centerX, metrics.centerY - metrics.cellSize * 1.15, '#fef08a', '#0f766e');
      continue;
    }

    if (evt.type === 'no_moves') {
      if (evt.isBust) {
        tl.shakeTimer = reducedMotion ? 0 : 0.26;
        tl.shakeMag = metrics.cellSize * 0.16;
      }
      if (evt.callout) {
        pushCallout(
          tl,
          evt.callout,
          metrics.centerX,
          evt.isBust ? metrics.centerY - metrics.cellSize * 1.15 : metrics.centerY + metrics.cellSize * 1.15,
          evt.isBust ? '#fecdd3' : '#f1f5f9',
          evt.isBust ? '#be123c' : '#334155',
          Boolean(evt.isBust),
        );
      }
      continue;
    }

    if (evt.type === 'match_win') {
      tl.victoryFireworksActive = true;
      playLudoSound('victory', muted);
      spawnConfettiBurst(tl, metrics.centerX, metrics.centerY, reducedMotion ? 16 : 64);
      pushCallout(tl, evt.callout ?? 'CHIẾN THẮNG!', metrics.centerX, metrics.centerY - metrics.cellSize * 1.1, '#fef08a', '#15803d', true);
    }
  }
}

export function stepLudoVisualTimeline(
  tl: LudoVisualTimeline,
  dtRaw: number,
  speed: LudoAnimSpeed,
  metrics: LudoBoardMetrics,
  muted: boolean,
  reducedMotion: boolean,
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  const scaledDt = dt * speed;
  tl.clockSec += dt;

  if (tl.shakeTimer > 0) {
    tl.shakeTimer = Math.max(0, tl.shakeTimer - dt);
  }

  if (tl.hitstopTimer > 0) {
    tl.hitstopTimer = Math.max(0, tl.hitstopTimer - dt);
    return;
  }

  startNextQueuedEvent(tl, metrics, muted, reducedMotion);

  // 1. Update active dice tumble
  if (tl.activeDice) {
    const d = tl.activeDice;
    d.elapsed += scaledDt;
    const progress = Math.min(1, d.elapsed / d.duration);

    if (progress < 0.82) {
      d.displayDice = d.dice.map((_, idx) => ((Math.floor(d.elapsed * 26) + idx * 3) % 6) + 1);
    } else {
      d.displayDice = [...d.dice];
    }

    const bounceThreshold = d.bouncesTriggered === 0 ? 0.25 : d.bouncesTriggered === 1 ? 0.54 : 0.78;
    if (d.bouncesTriggered < 3 && progress >= bounceThreshold) {
      playLudoSound('dice_bounce', muted, d.bouncesTriggered);
      d.bouncesTriggered += 1;
    }

    if (progress >= 1) {
      if (d.isBust) {
        playLudoSound('bust', muted);
      } else if (d.isDouble || d.isOneSix) {
        playLudoSound('dice_special', muted);
        spawnConfettiBurst(tl, metrics.centerX, metrics.centerY, reducedMotion ? 8 : 26);
      }
      tl.activeDice = null;
      startNextQueuedEvent(tl, metrics, muted, reducedMotion);
    }
  }

  // 2. Update active horse hop / deploy / knockback
  if (tl.activeHorse) {
    const h = tl.activeHorse;
    h.elapsed += scaledDt;
    const totalProgress = Math.min(1, h.elapsed / h.totalDuration);

    if (h.kind === 'knockback') {
      if (!reducedMotion && Math.random() < 0.45) {
        const pose = computeHorseAnimPose(h, metrics);
        spawnDizzyStars(tl, pose.x, pose.y - pose.liftZ, 1);
      }
    } else {
      const steps = Math.max(1, h.path.length - 1);
      const stepIdx = Math.min(steps - 1, Math.floor(h.elapsed / h.stepDuration));
      if (stepIdx > h.lastStepIndex) {
        h.lastStepIndex = stepIdx;
        const targetNode = h.path[stepIdx + 1];
        if (targetNode) {
          const pt = resolvePathPointCanvas(targetNode, metrics, h.seatColor, h.horseIndex);
          if (targetNode.zone === 'home' && typeof targetNode.homeRank === 'number') {
            tl.stairFlashes.push({
              seatColor: h.seatColor,
              homeRank: targetNode.homeRank,
              elapsed: 0,
              duration: 0.55,
            });
            playLudoSound('stair', muted, targetNode.homeRank - 1);
          } else if (h.kind !== 'deploy') {
            playLudoSound('hop', muted, stepIdx);
          }
          if (!reducedMotion) {
            spawnDustBurst(tl, pt.x, pt.y + metrics.cellSize * 0.14, LUDO_SEAT_VISUALS[h.seatColor].light, 4);
          }
        }
      }
      // Pass-Through Sweep Kick: trigger victim knockback at the exact moment stallion LANDS on their tile!
      if (tl.pendingStepCaptures.length > 0) {
        const landedCount = Math.min(steps, Math.floor(h.elapsed / Math.max(0.01, h.stepDuration)));
        for (let k = 1; k <= landedCount; k += 1) {
          const landedNode = h.path[k];
          if (landedNode?.zone !== 'track' || typeof landedNode.trackPos !== 'number') continue;
          for (let ci = tl.pendingStepCaptures.length - 1; ci >= 0; ci -= 1) {
            const cap = tl.pendingStepCaptures[ci];
            if ((cap.toTrack ?? cap.fromTrack) === landedNode.trackPos) {
              tl.pendingStepCaptures.splice(ci, 1);
              triggerCaptureKnockback(tl, cap, metrics, muted, reducedMotion);
            }
          }
        }
      }
      const pose = computeHorseAnimPose(h, metrics);
      h.trail.push({ x: pose.x, y: pose.y - pose.liftZ * 0.7 });
      if (h.trail.length > 14) h.trail.shift();
    }

    if (totalProgress >= 1) {
      while (tl.pendingStepCaptures.length > 0) {
        triggerCaptureKnockback(tl, tl.pendingStepCaptures.shift()!, metrics, muted, reducedMotion);
      }
      const endNode = h.path[h.path.length - 1];
      if (endNode && !reducedMotion) {
        const endPt = resolvePathPointCanvas(endNode, metrics, h.seatColor, h.horseIndex);
        spawnDustBurst(tl, endPt.x, endPt.y, LUDO_SEAT_VISUALS[h.seatColor].light, h.kind === 'knockback' ? 9 : 6);
      }
      tl.activeHorse = null;
      startNextQueuedEvent(tl, metrics, muted, reducedMotion);
    }
  }

  // 2b. Step concurrent sweep knockback flights back to stable
  for (let i = tl.activeKnockbacks.length - 1; i >= 0; i -= 1) {
    const kb = tl.activeKnockbacks[i];
    kb.elapsed += scaledDt;
    if (!reducedMotion && Math.random() < 0.45) {
      const pose = computeHorseAnimPose(kb, metrics);
      spawnDizzyStars(tl, pose.x, pose.y - pose.liftZ, 1);
    }
    if (kb.elapsed >= kb.totalDuration) {
      const endNode = kb.path[kb.path.length - 1];
      if (endNode && !reducedMotion) {
        const endPt = resolvePathPointCanvas(endNode, metrics, kb.seatColor, kb.horseIndex);
        spawnDustBurst(tl, endPt.x, endPt.y, LUDO_SEAT_VISUALS[kb.seatColor].light, 8);
      }
      tl.activeKnockbacks.splice(i, 1);
    }
  }

  // 3. Particles
  for (let i = tl.particles.length - 1; i >= 0; i -= 1) {
    const p = tl.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      tl.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.spin * dt;
    p.alpha = 1 - p.life / p.maxLife;
  }

  // 4. Callouts
  for (let i = tl.callouts.length - 1; i >= 0; i -= 1) {
    const c = tl.callouts[i];
    c.elapsed += dt;
    c.y -= 24 * dt;
    if (c.elapsed >= c.duration) {
      tl.callouts.splice(i, 1);
    }
  }

  // 5. Stair flashes
  for (let i = tl.stairFlashes.length - 1; i >= 0; i -= 1) {
    const f = tl.stairFlashes[i];
    f.elapsed += dt;
    if (f.elapsed >= f.duration) {
      tl.stairFlashes.splice(i, 1);
    }
  }

  // 6. Grand Victory Fireworks Show
  if (tl.victoryFireworksActive && !reducedMotion) {
    tl.victoryFireworksTimer += dt;
    if (tl.victoryFireworksTimer >= 0.72) {
      tl.victoryFireworksTimer = 0;
      const fxX = metrics.pad + metrics.boardSize * (0.18 + Math.random() * 0.64);
      const fxY = metrics.pad + metrics.boardSize * (0.16 + Math.random() * 0.56);
      spawnConfettiBurst(tl, fxX, fxY, 26);
    }
  }
}

export function computeHorseAnimPose(
  h: LudoHorseAnim,
  metrics: LudoBoardMetrics,
): HorseVisualPose {
  if (h.kind === 'knockback') {
    const t = Math.min(1, h.elapsed / Math.max(0.01, h.totalDuration));
    const p0 = resolvePathPointCanvas(h.path[0], metrics, h.seatColor, h.horseIndex);
    const p1 = resolvePathPointCanvas(h.path[h.path.length - 1], metrics, h.seatColor, h.horseIndex);
    const x = p0.x + (p1.x - p0.x) * t;
    const y = p0.y + (p1.y - p0.y) * t;
    const liftZ = Math.sin(Math.PI * t) * metrics.cellSize * 2.5;
    const landingSquash = t > 0.85 ? Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.25 : 0;
    return {
      x,
      y,
      liftZ,
      scaleX: 1 + landingSquash,
      scaleY: 1 - landingSquash,
      rotation: t * Math.PI * 5,
      dizzy: true,
      trail: h.trail,
    };
  }

  const steps = Math.max(1, h.path.length - 1);
  const rawStep = Math.min(steps - 0.0001, h.elapsed / Math.max(0.01, h.stepDuration));
  const stepIdx = Math.max(0, Math.floor(rawStep));
  const localT = Math.min(1, rawStep - stepIdx);

  const fromPt = resolvePathPointCanvas(h.path[stepIdx], metrics, h.seatColor, h.horseIndex);
  const toPt = resolvePathPointCanvas(h.path[stepIdx + 1], metrics, h.seatColor, h.horseIndex);

  // Ease smoothly in-out for gallop momentum
  const easeT = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
  const x = fromPt.x + (toPt.x - fromPt.x) * easeT;
  const y = fromPt.y + (toPt.y - fromPt.y) * easeT;

  const arcPeak = h.kind === 'deploy' ? metrics.cellSize * 1.45 : metrics.cellSize * 0.62;
  const liftZ = Math.sin(Math.PI * localT) * arcPeak;

  // Squash on takeoff/landing, stretch at mid-leap
  let scaleX = 1;
  let scaleY = 1;
  if (localT < 0.16) {
    const s = Math.sin((localT / 0.16) * Math.PI) * 0.18;
    scaleX = 1 + s;
    scaleY = 1 - s;
  } else if (localT > 0.84) {
    const s = Math.sin(((localT - 0.84) / 0.16) * Math.PI) * 0.22;
    scaleX = 1 + s;
    scaleY = 1 - s;
  } else {
    const stretch = Math.sin(Math.PI * localT) * 0.12;
    scaleX = 1 - stretch * 0.5;
    scaleY = 1 + stretch;
  }

  const dx = toPt.x - fromPt.x;
  const tiltDir = dx >= 0 ? 1 : -1;
  const rotation = Math.sin(Math.PI * localT) * 0.18 * tiltDir;

  return {
    x,
    y,
    liftZ,
    scaleX,
    scaleY,
    rotation,
    dizzy: false,
    trail: h.trail,
  };
}

export function getActiveHorsePose(
  tl: LudoVisualTimeline,
  playerId: string,
  horseIndex: number,
  metrics: LudoBoardMetrics,
): HorseVisualPose | null {
  const h = tl.activeHorse;
  if (h && h.playerId === playerId && h.horseIndex === horseIndex) {
    return computeHorseAnimPose(h, metrics);
  }
  for (let i = 0; i < tl.activeKnockbacks.length; i += 1) {
    const kb = tl.activeKnockbacks[i];
    if (kb.playerId === playerId && kb.horseIndex === horseIndex) {
      return computeHorseAnimPose(kb, metrics);
    }
  }
  for (let i = 0; i < tl.pendingStepCaptures.length; i += 1) {
    const cap = tl.pendingStepCaptures[i];
    if (cap.capturedPlayerId === playerId && cap.capturedHorseIndex === horseIndex) {
      const victimSeat: LudoSeatColor = cap.capturedSeatColor ?? 'yellow';
      const capTrack = cap.toTrack ?? cap.fromTrack;
      if (typeof capTrack === 'number') {
        const pt = resolvePathPointCanvas(
          { zone: 'track', trackPos: capTrack },
          metrics,
          victimSeat,
          horseIndex,
        );
        return { x: pt.x, y: pt.y, liftZ: 0, scaleX: 1, scaleY: 1, rotation: 0, dizzy: false, trail: [] };
      }
    }
  }
  // Pin horses that have queued animations so neither moving horses nor capture victims
  // teleport to their post-move state before earlier dice/hop animations finish.
  for (let i = 0; i < tl.queue.length; i += 1) {
    const evt = tl.queue[i];
    if (
      (evt.type === 'horse_deploy' ||
        evt.type === 'horse_hop' ||
        evt.type === 'tile_boost' ||
        evt.type === 'tile_lucky') &&
      evt.actorId === playerId &&
      evt.horseIndex === horseIndex
    ) {
      const seat: LudoSeatColor = evt.seatColor ?? 'red';
      let startPoint: LudoPathPoint | null = null;
      if (evt.type === 'horse_deploy') {
        startPoint = { zone: 'stable', seatColor: seat, slotIndex: horseIndex };
      } else if (evt.path && evt.path.length > 0) {
        startPoint = evt.path[0];
      } else if (typeof evt.fromTrack === 'number') {
        startPoint = { zone: 'track', trackPos: evt.fromTrack };
      }
      if (startPoint) {
        const pt = resolvePathPointCanvas(startPoint, metrics, seat, horseIndex);
        return {
          x: pt.x,
          y: pt.y,
          liftZ: 0,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          dizzy: false,
          trail: [],
        };
      }
    }
    if (
      evt.type === 'horse_capture' &&
      evt.capturedPlayerId === playerId &&
      evt.capturedHorseIndex === horseIndex
    ) {
      const victimSeat: LudoSeatColor = evt.capturedSeatColor ?? 'yellow';
      const capTrack = evt.toTrack ?? evt.fromTrack;
      if (typeof capTrack === 'number') {
        const pt = resolvePathPointCanvas(
          { zone: 'track', trackPos: capTrack },
          metrics,
          victimSeat,
          horseIndex,
        );
        return {
          x: pt.x,
          y: pt.y,
          liftZ: 0,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          dizzy: false,
          trail: [],
        };
      }
    }
  }
  return null;
}

export function syncTimelineMatchState(tl: LudoVisualTimeline, state: LudoGameState): void {
  if (state.phase === 'finished') {
    tl.victoryFireworksActive = true;
  }
}
