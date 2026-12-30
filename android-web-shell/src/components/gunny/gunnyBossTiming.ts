import { computeBaseDelay } from './gunnyEngine';
import type { GunnyActor, GunnyGameState } from './gunnyTypes';

function livingPlayers(state: GunnyGameState): GunnyActor[] {
  return state.actors.filter((a) => a.team === 1 && a.alive);
}

/** Delay by which every living player has had a turn. Frozen turns do not count. */
function playerResponseWindow(state: GunnyGameState): number {
  return livingPlayers(state).reduce(
    (window, p) =>
      Math.max(window, p.delay + p.status.frozenTurns * computeBaseDelay(p.agility, p.attack)),
    0,
  );
}

/**
 * Delay by which every player able to break the ice has acted. With nobody free to help it
 * covers the single frozen turn, so the ice melts before Shatter.
 */
function shatterRescueWindow(state: GunnyGameState): number {
  const players = livingPlayers(state);
  const free = players.filter((p) => p.status.frozenTurns === 0);
  return (free.length > 0 ? free : players).reduce((window, p) => Math.max(window, p.delay), 0);
}

/** Limits Freeze to 1 turn when no teammate is free to break it. */
export function softenFreezeWithoutRescuer(state: GunnyGameState): boolean {
  const players = livingPlayers(state);
  if (players.some((p) => p.status.frozenTurns === 0)) return false;
  for (const p of players) p.status.frozenTurns = 1;
  return true;
}

/**
 * Adds the boss's own delay and, while an attack that players are meant to answer is pending,
 * holds the boss back until every player has had a turn.
 */
export function scheduleBossNextTurn(state: GunnyGameState, boss: GunnyActor, ownDelay: number): void {
  let next = ownDelay;
  if (boss.bossId === 'gulu_king' && (boss.bossCycleIndex ?? 0) % 4 === 2) {
    next = Math.max(next, shatterRescueWindow(state) + 1);
  }
  const hazardPending = (state.hazardZones ?? []).some((z) => z.ownerId === boss.id);
  if (boss.rageState === 'charging' || hazardPending) {
    next = Math.max(next, playerResponseWindow(state) + 1);
  }
  boss.delay += next;
}
