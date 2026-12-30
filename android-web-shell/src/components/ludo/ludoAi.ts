import { getNextCrownRank, nextPrng } from './ludoEngine';
import {
  LUDO_BOOST_TILE_SET,
  LUDO_HOME_ENTRY_STEPS,
  LUDO_LUCKY_TILE_SET,
  LUDO_SAFE_STAR_SET,
  LUDO_SEAT_START,
  LUDO_TRACK_LENGTH,
  type LudoAiDifficulty,
  type LudoGameState,
  type LudoLegalMove,
  type LudoPlayerState,
} from './ludoTypes';

function distanceBehindOnTrack(behindTrack: number, targetTrack: number): number {
  return (targetTrack - behindTrack + LUDO_TRACK_LENGTH) % LUDO_TRACK_LENGTH;
}

function countOpponentsThreateningTile(
  state: LudoGameState,
  actorId: string,
  trackPos: number,
  maxRange: number,
): number {
  if (LUDO_SAFE_STAR_SET.has(trackPos)) return 0;
  let threats = 0;
  for (const opp of state.players) {
    if (opp.id === actorId) continue;
    for (const h of opp.horses) {
      if (h.zone !== 'track') continue;
      const d = distanceBehindOnTrack(h.trackPos, trackPos);
      if (d >= 1 && d <= maxRange) {
        threats += 2;
      }
    }
  }
  return threats;
}

function scoreMove(
  state: LudoGameState,
  actor: LudoPlayerState,
  move: LudoLegalMove,
  difficulty: LudoAiDifficulty,
): number {
  let score = 0;
  const horse = actor.horses[move.horseIndex];
  // Rule 1: Only a single die (1..6) can capture an opponent on the outer track.
  const threatRange = 6;
  const deployedCount = actor.horses.filter((h) => h.zone !== 'stable').length;
  const nextCrown = getNextCrownRank(actor);

  // 1. Crowning a horse is top priority
  if (move.willCrown) {
    score += 1100;
  }

  // 2. Exact single-die capture on landing cell
  if (move.willCapture) {
    const victimPlayer = move.capturedPlayerId
      ? state.players.find((p) => p.id === move.capturedPlayerId)
      : undefined;
    const victimHorse =
      typeof move.capturedHorseIndex === 'number'
        ? victimPlayer?.horses[move.capturedHorseIndex]
        : undefined;
    const victimStepsBonus = victimHorse && victimHorse.steps > 0 ? victimHorse.steps * 4.5 : 0;
    score += 640 + victimStepsBonus;
  }

  // 3. Deploying from stable
  if (move.actionType === 'deploy') {
    score += deployedCount === 0 ? 580 : deployedCount === 1 ? 480 : 400;
    const startCell = LUDO_SEAT_START[actor.seatColor];
    if (difficulty === 'hard') {
      score -= countOpponentsThreateningTile(state, actor.id, startCell, threatRange) * 18;
    }
  }

  // 4. Doorway entry & step-by-step home stair climbing (Rule 3)
  if (move.targetHomeRank !== null && horse) {
    if (horse.zone === 'track') {
      // Entering from doorway (steps === 55): strongly prefer high open ranks near nextCrown (6/5/4/3)
      // rather than entering rank 1/2 which requires climbing 3->4->5->6 step by step!
      if (move.targetHomeRank >= nextCrown - 1) {
        score += 520 + move.targetHomeRank * 75;
      } else {
        score += 140 + move.targetHomeRank * 45;
      }
    } else {
      // Already inside stairs: exact rung k -> k+1 progress is always high value
      score += 420 + move.targetHomeRank * 65;
    }
  }

  // 5. Outer track movement strategy
  if (move.targetTrack !== null && horse) {
    const nextSteps = horse.steps + move.dieValue;
    const destThreats = countOpponentsThreateningTile(
      state,
      actor.id,
      move.targetTrack,
      threatRange,
    );
    const curThreats =
      horse.zone === 'track'
        ? countOpponentsThreateningTile(state, actor.id, horse.trackPos, threatRange)
        : 0;

    // Rule 2: Strongly reward landing exactly on doorway (steps === 55) so next die enters stairs!
    if (nextSteps === LUDO_HOME_ENTRY_STEPS) {
      score += 360;
    }

    if (curThreats > 0 && destThreats === 0) {
      score += difficulty === 'hard' ? 240 : 140;
    }

    if (LUDO_SAFE_STAR_SET.has(move.targetTrack)) {
      score += 175;
    }
    if (horse.zone === 'track' && LUDO_SAFE_STAR_SET.has(horse.trackPos) && !move.willCapture) {
      score -= difficulty === 'hard' ? 60 : 28;
    }

    if (destThreats > 0 && !horse.shielded) {
      score -= destThreats * (difficulty === 'hard' ? 70 : 32);
    }

    if (state.mode === 'turbo_arcade') {
      if (move.willBoost || LUDO_BOOST_TILE_SET.has(move.targetTrack)) {
        score += 145;
      }
      if (move.willLucky || LUDO_LUCKY_TILE_SET.has(move.targetTrack)) {
        score += 118;
      }
    }

    score += Math.max(0, horse.steps) * 3.4 + move.dieValue * 8;
  }

  // Prefer single-die moves slightly when they preserve tactical flexibility, combined when cleanly advancing
  if (move.actionType === 'move_combined') {
    score += 16;
  }

  const jitter = difficulty === 'hard' ? 18 : difficulty === 'medium' ? 110 : 360;
  score += (nextPrng(state) - 0.5) * 2 * jitter;

  return score;
}

export function chooseLudoBotMove(
  state: LudoGameState,
  difficulty: LudoAiDifficulty = state.aiDifficulty,
): LudoLegalMove | null {
  if (state.phase !== 'selecting' || state.legalMoves.length === 0) return null;
  if (state.legalMoves.length === 1) return state.legalMoves[0];

  const actor = state.players[state.currentPlayerIndex];
  if (!actor) return state.legalMoves[0];

  let bestMove = state.legalMoves[0];
  let bestScore = -Infinity;

  for (const move of state.legalMoves) {
    const sc = scoreMove(state, actor, move, difficulty);
    if (sc > bestScore) {
      bestScore = sc;
      bestMove = move;
    }
  }

  return bestMove;
}
