import { describe, expect, it, vi } from 'vitest';
import { createSnapshotCache, samePosition } from '../components/board/boardClock';
import {
  applyLocalChessAction,
  cloneLocalChessGame,
  createLocalChessGame,
  getChessSnapshot,
} from '../components/board/chessLocal';

describe('board clock ticks', () => {
  it('recomputes legal moves only when the position changes', () => {
    const build = vi.fn(getChessSnapshot);
    const snapshot = createSnapshotCache(build);
    const game = createLocalChessGame(600, 0);
    const first = snapshot(game);

    const ticked = { ...game, timeLeftMs: { ...game.timeLeftMs, white: 599_000 } };
    const second = snapshot(ticked);
    expect(build).toHaveBeenCalledTimes(1);
    expect(second.timeLeftMs.white).toBe(599_000);
    expect(second.legalMoves).toBe(first.legalMoves);
    expect(samePosition(first, second)).toBe(true);

    const moved = cloneLocalChessGame(ticked);
    expect(applyLocalChessAction(moved, 0, 'move', { from: 'e2', to: 'e4' }).ok).toBe(true);
    const third = snapshot(moved);
    expect(build).toHaveBeenCalledTimes(2);
    expect(third.turn).toBe('black');
    expect(samePosition(second, third)).toBe(false);

    const timeout = { ...moved, outcome: { ...getChessSnapshot(moved).outcome!, finished: true } };
    expect(snapshot(timeout).legalMoves).toEqual([]);
  });
});
