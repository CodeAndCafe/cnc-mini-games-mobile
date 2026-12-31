import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BoardActionDispatch,
  BoardMatchOutcome,
  BoardOverlayConfig,
  BoardSoundEvent,
  ChessSnapshot,
  XiangqiSnapshot,
} from './boardTypes';
import { createSnapshotCache } from './boardClock';
import {
  applyLocalChessAction,
  chooseLocalChessAIMove,
  cloneLocalChessGame,
  createLocalChessGame,
  getChessSnapshot,
  type LocalChessGame,
} from './chessLocal';
import {
  applyDominoAction,
  chooseDominoAiAction,
  createDominoLocalState,
  getDominoSnapshot,
} from './dominoLocal';
import type { DominoLocalState, DominoSnapshot } from './dominoTypes';
import {
  applyGoAction,
  chooseGoAiAction,
  createGoLocalState,
  getGoSnapshot,
} from './goLocal';
import type { GoLocalState, GoSnapshot } from './goTypes';
import {
  applyLocalXiangqiAction,
  chooseLocalXiangqiAIMove,
  cloneLocalXiangqiGame,
  createLocalXiangqiGame,
  getXiangqiSnapshot,
  type LocalXiangqiGame,
} from './xiangqiLocal';

export interface UseBoardLocalEngineOptions {
  config: BoardOverlayConfig;
  enabled: boolean;
  onPlaySound: (sound: BoardSoundEvent) => void;
  onErrorToast: (msg: string) => void;
}

export interface UseBoardLocalEngineResult {
  chessSnap: ChessSnapshot | null;
  xiangqiSnap: XiangqiSnapshot | null;
  dominoSnap: DominoSnapshot | null;
  goSnap: GoSnapshot | null;
  localOutcome: BoardMatchOutcome | null;
  dispatchLocalAction: (action: BoardActionDispatch) => void;
  resetLocal: () => void;
}

function initDomino(config: BoardOverlayConfig): DominoLocalState {
  return createDominoLocalState({
    maxPlayers: config.maxPlayers === 3 || config.maxPlayers === 4 ? config.maxPlayers : 2,
    dominoMode: config.dominoMode,
    targetScore: config.targetScore === 1 || config.targetScore === 50 ? config.targetScore : 100,
    aiDifficulty: config.aiDifficulty,
  });
}

function initGo(config: BoardOverlayConfig): GoLocalState {
  return createGoLocalState({
    boardSize: config.boardSize,
    komi: config.komi,
    timeControlSec: config.timeControlSec,
    incrementSec: config.incrementSec,
    aiDifficulty: config.aiDifficulty,
  });
}

export function useBoardLocalEngine({
  config,
  enabled,
  onPlaySound,
  onErrorToast,
}: UseBoardLocalEngineOptions): UseBoardLocalEngineResult {
  const [chessLocal, setChessLocal] = useState<LocalChessGame | null>(() =>
    enabled && config.game === 'chess'
      ? createLocalChessGame(config.timeControlSec, config.incrementSec)
      : null,
  );
  const [xiangqiLocal, setXiangqiLocal] = useState<LocalXiangqiGame | null>(() =>
    enabled && config.game === 'xiangqi'
      ? createLocalXiangqiGame(config.timeControlSec, config.incrementSec)
      : null,
  );
  const [dominoLocal, setDominoLocal] = useState<DominoLocalState | null>(() =>
    enabled && config.game === 'domino' ? initDomino(config) : null,
  );
  const [goLocal, setGoLocal] = useState<GoLocalState | null>(() =>
    enabled && config.game === 'go' ? initGo(config) : null,
  );

  // Lazily initialize local engine if enabled flips from false -> true (e.g. online solo hydration fallback)
  useEffect(() => {
    if (!enabled) return;
    if (config.game === 'chess' && !chessLocal) {
      setChessLocal(createLocalChessGame(config.timeControlSec, config.incrementSec));
    } else if (config.game === 'xiangqi' && !xiangqiLocal) {
      setXiangqiLocal(createLocalXiangqiGame(config.timeControlSec, config.incrementSec));
    } else if (config.game === 'domino' && !dominoLocal) {
      setDominoLocal(initDomino(config));
    } else if (config.game === 'go' && !goLocal) {
      setGoLocal(initGo(config));
    }
  }, [chessLocal, config, dominoLocal, enabled, goLocal, xiangqiLocal]);

  const [snapshots] = useState(() => ({
    chess: createSnapshotCache(getChessSnapshot),
    xiangqi: createSnapshotCache(getXiangqiSnapshot),
    go: createSnapshotCache(getGoSnapshot),
  }));
  const chessSnap = useMemo(
    () => (enabled && chessLocal ? snapshots.chess(chessLocal) : null),
    [chessLocal, enabled, snapshots],
  );
  const xiangqiSnap = useMemo(
    () => (enabled && xiangqiLocal ? snapshots.xiangqi(xiangqiLocal) : null),
    [enabled, snapshots, xiangqiLocal],
  );
  const dominoSnap = useMemo(
    () => (enabled && dominoLocal ? getDominoSnapshot(dominoLocal, 0) : null),
    [dominoLocal, enabled],
  );
  const goSnap = useMemo(
    () => (enabled && goLocal ? snapshots.go(goLocal) : null),
    [enabled, goLocal, snapshots],
  );

  const localOutcome: BoardMatchOutcome | null =
    chessSnap?.outcome ??
    xiangqiSnap?.outcome ??
    (dominoSnap?.outcome as BoardMatchOutcome | null) ??
    (goSnap?.outcome as BoardMatchOutcome | null) ??
    null;

  // Bot AI auto-stepping for all 4 offline engines
  useEffect(() => {
    if (!enabled || localOutcome?.finished) return;

    if (config.game === 'chess' && chessLocal && chessLocal.turn === 'black') {
      const t = window.setTimeout(() => {
        let sound: BoardSoundEvent = 'move';
        setChessLocal((prev) => {
          if (!prev || prev.outcome || prev.turn !== 'black') return prev;
          const next = cloneLocalChessGame(prev);
          const aiMove = chooseLocalChessAIMove(next, config.aiDifficulty);
          if (!aiMove) return prev;
          const res = applyLocalChessAction(next, 1, 'move', aiMove);
          if (!res.ok) return prev;
          sound = res.check ? 'check' : res.captured ? 'capture' : 'move';
          return next;
        });
        onPlaySound(sound);
      }, 360);
      return () => window.clearTimeout(t);
    }

    if (config.game === 'xiangqi' && xiangqiLocal && xiangqiLocal.turn === 'black') {
      const t = window.setTimeout(() => {
        let sound: BoardSoundEvent = 'move';
        setXiangqiLocal((prev) => {
          if (!prev || prev.outcome || prev.turn !== 'black') return prev;
          const next = cloneLocalXiangqiGame(prev);
          const aiMove = chooseLocalXiangqiAIMove(next, config.aiDifficulty);
          if (!aiMove) return prev;
          const res = applyLocalXiangqiAction(next, 1, 'move', aiMove);
          if (!res.ok) return prev;
          sound = res.check ? 'check' : res.captured ? 'capture' : 'move';
          return next;
        });
        onPlaySound(sound);
      }, 380);
      return () => window.clearTimeout(t);
    }

    if (
      config.game === 'domino' &&
      dominoLocal &&
      dominoLocal.phase === 'playing' &&
      dominoLocal.turnSeat !== 0
    ) {
      const t = window.setTimeout(() => {
        setDominoLocal((prev) => {
          if (!prev || prev.phase !== 'playing' || prev.turnSeat === 0) return prev;
          const aiAct = chooseDominoAiAction(prev, config.aiDifficulty);
          const next = applyDominoAction(prev, aiAct);
          return next.error ? prev : next.state;
        });
        onPlaySound('move');
      }, 420);
      return () => window.clearTimeout(t);
    }

    if (
      config.game === 'go' &&
      goLocal &&
      ((goLocal.phase === 'playing' && goLocal.turn === 'white') ||
        (goLocal.phase === 'scoring' && !goLocal.scoreConfirmedBy.white))
    ) {
      const t = window.setTimeout(() => {
        setGoLocal((prev) => {
          if (!prev) return prev;
          if (prev.phase === 'scoring' && !prev.scoreConfirmedBy.white) {
            const res = applyGoAction(prev, { seatIndex: 1, type: 'confirm_score' });
            return res.error ? prev : res.state;
          }
          if (prev.phase !== 'playing' || prev.turn !== 'white') return prev;
          const aiAct = chooseGoAiAction(prev, config.aiDifficulty);
          const res = applyGoAction(prev, aiAct);
          return res.error ? prev : res.state;
        });
        onPlaySound('move');
      }, 420);
      return () => window.clearTimeout(t);
    }
  }, [
    chessLocal,
    config.aiDifficulty,
    config.game,
    dominoLocal,
    enabled,
    goLocal,
    localOutcome?.finished,
    onPlaySound,
    xiangqiLocal,
  ]);

  // Local countdown clock tick (1s) for Chess, Xiangqi & Go when timeControlSec > 0
  useEffect(() => {
    if (!enabled || config.timeControlSec <= 0 || localOutcome?.finished) return;
    if (config.game === 'domino') return;

    const timer = window.setInterval(() => {
      if (config.game === 'chess') {
        setChessLocal((prev) => {
          if (!prev || prev.outcome) return prev;
          const next = { ...prev, timeLeftMs: { ...prev.timeLeftMs } };
          const active = next.turn;
          next.timeLeftMs[active] = Math.max(0, next.timeLeftMs[active] - 1000);
          if (next.timeLeftMs[active] <= 0) {
            const winSeat = active === 'white' ? 1 : 0;
            next.outcome = {
              finished: true,
              winnerSeat: winSeat,
              winnerSide: winSeat === 0 ? 'white' : 'black',
              reason: 'timeout',
              scores: winSeat === 0 ? [1, 0] : [0, 1],
              summaryText: `Hết giờ! ${winSeat === 0 ? 'Quân Trắng' : 'Quân Đen'} chiến thắng.`,
            };
          }
          return next;
        });
      } else if (config.game === 'xiangqi') {
        setXiangqiLocal((prev) => {
          if (!prev || prev.outcome) return prev;
          const next = { ...prev, timeLeftMs: { ...prev.timeLeftMs } };
          const active = next.turn;
          next.timeLeftMs[active] = Math.max(0, next.timeLeftMs[active] - 1000);
          if (next.timeLeftMs[active] <= 0) {
            const winSeat = active === 'red' ? 1 : 0;
            next.outcome = {
              finished: true,
              winnerSeat: winSeat,
              winnerSide: winSeat === 0 ? 'red' : 'black',
              reason: 'timeout',
              scores: winSeat === 0 ? [1, 0] : [0, 1],
              summaryText: `Hết giờ! ${winSeat === 0 ? 'Quân Đỏ' : 'Quân Đen'} chiến thắng.`,
            };
          }
          return next;
        });
      } else if (config.game === 'go') {
        setGoLocal((prev) => {
          if (!prev || prev.outcome || prev.phase !== 'playing') return prev;
          const active = prev.turn;
          const nextLeft = Math.max(0, prev.timeLeftMs[active] - 1000);
          const nextTime = { ...prev.timeLeftMs, [active]: nextLeft };
          if (nextLeft <= 0) {
            const res = applyGoAction(
              { ...prev, timeLeftMs: nextTime },
              { seatIndex: active === 'black' ? 1 : 0, type: 'claim_timeout' },
            );
            return res.error ? { ...prev, timeLeftMs: nextTime } : res.state;
          }
          return { ...prev, timeLeftMs: nextTime };
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config.game, config.timeControlSec, enabled, localOutcome?.finished]);

  const dispatchLocalAction = useCallback(
    (action: BoardActionDispatch) => {
      if (!enabled || localOutcome?.finished) return;
      const payload = action.payload ?? {};

      if (config.game === 'chess' && chessLocal) {
        const next = cloneLocalChessGame(chessLocal);
        if (action.type === 'offer_draw') {
          const snap = getChessSnapshot(next);
          if (snap.materialDiff <= 1 && next.moves.length >= 16) {
            applyLocalChessAction(next, 0, 'offer_draw');
            applyLocalChessAction(next, 1, 'accept_draw');
            setChessLocal(next);
            onPlaySound('draw');
          } else {
            onErrorToast('Bot AI từ chối cầu hòa.');
          }
          return;
        }
        const res = applyLocalChessAction(next, 0, action.type, payload);
        if (!res.ok) {
          onPlaySound('illegal');
          onErrorToast(res.error || 'Nước đi không hợp lệ');
          return;
        }
        setChessLocal(next);
        onPlaySound(res.check ? 'check' : res.captured ? 'capture' : 'move');
        return;
      }

      if (config.game === 'xiangqi' && xiangqiLocal) {
        const next = cloneLocalXiangqiGame(xiangqiLocal);
        if (action.type === 'offer_draw') {
          const snap = getXiangqiSnapshot(next);
          if (snap.materialDiff <= 1 && next.moves.length >= 16) {
            applyLocalXiangqiAction(next, 0, 'offer_draw');
            applyLocalXiangqiAction(next, 1, 'accept_draw');
            setXiangqiLocal(next);
            onPlaySound('draw');
          } else {
            onErrorToast('Bot AI từ chối cầu hòa.');
          }
          return;
        }
        const res = applyLocalXiangqiAction(next, 0, action.type, payload);
        if (!res.ok) {
          onPlaySound('illegal');
          onErrorToast(res.error || 'Nước đi Cờ Tướng không hợp lệ');
          return;
        }
        setXiangqiLocal(next);
        onPlaySound(res.check ? 'check' : res.captured ? 'capture' : 'move');
        return;
      }

      if (config.game === 'domino' && dominoLocal) {
        const res = applyDominoAction(dominoLocal, {
          seatIndex: 0,
          type: action.type as 'play' | 'draw' | 'pass' | 'next_round' | 'resign',
          payload: {
            tileId: typeof payload.tileId === 'string' ? payload.tileId : undefined,
            side: payload.side === 'left' || payload.side === 'right' ? payload.side : undefined,
          },
        });
        if (res.error) {
          onPlaySound('illegal');
          onErrorToast(res.error);
          return;
        }
        setDominoLocal(res.state);
        return;
      }

      if (config.game === 'go' && goLocal) {
        const res = applyGoAction(goLocal, {
          seatIndex: 0,
          type: action.type as 'place' | 'pass' | 'toggle_dead' | 'confirm_score' | 'resume_play' | 'resign',
          payload: {
            row: typeof payload.row === 'number' ? payload.row : undefined,
            col: typeof payload.col === 'number' ? payload.col : undefined,
          },
        });
        if (res.error) {
          onPlaySound('illegal');
          onErrorToast(res.error);
          return;
        }
        setGoLocal(res.state);
      }
    },
    [chessLocal, config.game, dominoLocal, enabled, goLocal, localOutcome?.finished, onErrorToast, onPlaySound, xiangqiLocal],
  );

  const resetLocal = useCallback(() => {
    if (!enabled) return;
    if (config.game === 'chess') {
      setChessLocal(createLocalChessGame(config.timeControlSec, config.incrementSec));
    } else if (config.game === 'xiangqi') {
      setXiangqiLocal(createLocalXiangqiGame(config.timeControlSec, config.incrementSec));
    } else if (config.game === 'domino') {
      setDominoLocal(initDomino(config));
    } else if (config.game === 'go') {
      setGoLocal(initGo(config));
    }
  }, [config, enabled]);

  return {
    chessSnap,
    xiangqiSnap,
    dominoSnap,
    goSnap,
    localOutcome,
    dispatchLocalAction,
    resetLocal,
  };
}
