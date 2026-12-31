import { useRef } from 'react';

interface Clocked {
  timeLeftMs: object;
}

/** True when two states differ at most in their clocks, so the position is the same. */
export function samePosition<T extends Clocked>(a: T, b: T): boolean {
  if (a === b) return true;
  const keys = Object.keys(b) as (keyof T)[];
  return (
    keys.length === Object.keys(a).length &&
    keys.every((key) => key === 'timeLeftMs' || a[key] === b[key])
  );
}

/**
 * Builds a snapshot from a game, but a clock tick only refreshes the clocks: legal moves,
 * notation and territory are recomputed when the position really changes.
 */
export function createSnapshotCache<G extends Clocked, S extends Clocked>(
  build: (game: G) => S,
): (game: G) => S {
  let lastGame: G | null = null;
  let lastSnap: S | null = null;
  return (game) => {
    if (!lastGame || !lastSnap || !samePosition(lastGame, game)) {
      lastSnap = build(game);
    } else if (lastGame !== game) {
      lastSnap = { ...lastSnap, timeLeftMs: { ...game.timeLeftMs } };
    }
    lastGame = game;
    return lastSnap;
  };
}

/** Keeps the same object while only the clocks move, so the board canvas is not repainted. */
export function useBoardPosition<S extends Clocked>(snap: S | null): S | null {
  const ref = useRef<S | null>(snap);
  if (!snap || !ref.current || !samePosition(ref.current, snap)) ref.current = snap;
  return ref.current;
}
