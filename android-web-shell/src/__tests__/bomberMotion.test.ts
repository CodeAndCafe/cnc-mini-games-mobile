import { describe, expect, it } from 'vitest';
import { createLocalBomberMatch, stepBomberMatch } from '../components/bomber/bomberEngine';
import { BomberSnapshotSmoother } from '../components/bomber/bomberSnapshotSmoother';
import type { BomberDirection, BomberGameState } from '../components/bomber/bomberTypes';
import type { BomberOverlayConfig } from '../shell/useMinigameOverlayState';

const DT = 1 / 60;

function makeMatch(extra: Partial<BomberOverlayConfig> = {}): BomberGameState {
  return createLocalBomberMatch(
    {
      mode: 'campaign',
      stage: 1,
      mapId: 'cafe_plaza',
      aiDifficulty: 'medium',
      characterId: 'classic',
      ...extra,
    } as BomberOverlayConfig,
    42,
  );
}

type Mover = { id: string; x: number; y: number };

/** Largest single-frame move, and moves straight back within two frames. */
function trackMotion() {
  const last = new Map<string, { x: number; y: number; dx: number; dy: number; flips: number }>();
  let maxStep = 0;
  let shakes = 0;
  return {
    sample(movers: readonly Mover[]) {
      for (const m of movers) {
        const p = last.get(m.id);
        if (!p) {
          last.set(m.id, { x: m.x, y: m.y, dx: 0, dy: 0, flips: 0 });
          continue;
        }
        const dx = m.x - p.x;
        const dy = m.y - p.y;
        if (Math.hypot(dx, dy) < 2) maxStep = Math.max(maxStep, Math.hypot(dx, dy));
        const flipped = dx * p.dx < -1e-7 || dy * p.dy < -1e-7;
        p.flips = flipped ? p.flips + 1 : 0;
        if (p.flips >= 2) shakes += 1;
        Object.assign(p, { x: m.x, y: m.y, dx, dy });
      }
    },
    result: () => ({ maxStep, shakes }),
  };
}

describe('Bomber motion smoothness', () => {
  it('stands still when the player keeps walking into a wall', () => {
    for (const dir of ['left', 'up'] as BomberDirection[]) {
      const state = makeMatch();
      const hero = state.players[0];
      hero.invulnTimer = 999;
      const seen: number[] = [];
      for (let i = 0; i < 90; i += 1) {
        stepBomberMatch(state, DT, {
          [hero.id]: { moveDir: dir, plantBomb: false, detonateRemote: false, throwBomb: false },
        });
        if (i >= 30) seen.push(dir === 'left' ? hero.x : hero.y);
      }
      expect(state.phase).toBe('playing');
      expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(1e-6);
    }
  });

  it('never snaps or shakes monsters and bots', () => {
    const matches = [1, 2, 3, 5, 8, 10].map((stage) => makeMatch({ stage }));
    for (const mapId of ['cafe_plaza', 'ice_cavern', 'conveyor_factory', 'portal_lab'] as const) {
      matches.push(makeMatch({ mode: 'ai_battle', mapId }));
    }
    for (const state of matches) {
      if (state.mode === 'campaign') state.players[0].invulnTimer = 999;
      const motion = trackMotion();
      for (let i = 0; i < 1500 && state.phase === 'playing'; i += 1) {
        stepBomberMatch(state, DT, {});
        motion.sample([...state.players, ...state.enemies].filter((a) => a.alive));
      }
      const { maxStep, shakes } = motion.result();
      const label = `${state.mode} ${state.stageNumber} ${state.mapId}`;
      expect(maxStep, `${label} snapped`).toBeLessThan(0.16);
      // A bot may change its mind once in a while; the old bug shook hundreds of times
      expect(shakes, `${label} shakes`).toBeLessThanOrEqual(3);
    }
  });

  it('glides online players between server tiles instead of jumping', () => {
    const state = makeMatch();
    state.enemies = [];
    state.bombs = [];
    const hero = state.players[0];
    const startX = hero.col + 0.5;
    const smoother = new BomberSnapshotSmoother();
    smoother.accept(state, 0);
    let server = startX;
    let nextStep = 100;
    const xs: number[] = [];
    for (let now = 16; now < 1400; now += 16) {
      if (now >= nextStep && server < startX + 8) {
        server += 1;
        hero.x = server;
        smoother.accept(state, now);
        nextStep += 130;
      }
      smoother.advance(state, now);
      xs.push(hero.x);
    }
    const steps = xs.slice(1).map((x, i) => x - xs[i]);
    expect(Math.max(...steps)).toBeLessThan(0.2);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(hero.x).toBeCloseTo(server, 6);
  });
});
