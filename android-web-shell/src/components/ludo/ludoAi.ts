import { nextPrng } from './ludoEngine';
import {
  LUDO_BOOST_TILE_SET,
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
  const diff = (targetTrack - behindTrack + LUDO_TRACK_LENGTH) % LUDO_TRACK_LENGTH;
  return diff;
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
        threats += d <= 6 ? 2 : 1;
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
  const threatRange = state.mode === 'classic_vn' ? 10 : 6;
  const deployedCount = actor.horses.filter((h) => h.zone !== 'stable').length;

  // 1. Crowning a horse is top priority
  if (move.willCrown) {
    score += 1050;
  }

  // 2. Capturing opponent horse(s) ("DA NGUA TREN DUONG DI!" - scales linearly for multi-kick sweeps)
  if (move.willCapture) {
    const targets =
      move.captureTargets && move.captureTargets.length > 0
        ? move.captureTargets
        : move.capturedPlayerId && typeof move.capturedHorseIndex === 'number'
          ? [{ playerId: move.capturedPlayerId, horseIndex: move.capturedHorseIndex }]
          : [{ playerId: undefined, horseIndex: 0 }];

    for (const t of targets) {
      let victimStepsBonus = 0;
      const victimPlayer = t.playerId
        ? state.players.find((p) => p.id === t.playerId)
        : 'seatColor' in t && t.seatColor
          ? state.players.find((p) => p.seatColor === t.seatColor)
          : undefined;
      const victimHorse = victimPlayer?.horses[t.horseIndex];
      if (victimHorse && victimHorse.steps > 0) {
        victimStepsBonus = victimHorse.steps * 4.5;
      }
      score += 620 + victimStepsBonus;
    }
  }

  // 3. Deploying from stable
  if (move.actionType === 'deploy') {
    score += deployedCount === 0 ? 560 : deployedCount === 1 ? 470 : 390;
    // Check if our start tile has immediate threat
    const startCell = LUDO_SEAT_START[actor.seatColor];
    if (difficulty === 'hard') {
      score -= countOpponentsThreateningTile(state, actor.id, startCell, 6) * 20;
    }
  }

  // 4. Entering or climbing home stairs (completely safe from capture!)
  if (move.targetHomeRank !== null) {
    score += horse?.zone === 'track' ? 370 : 240;
    score += move.targetHomeRank * 38;
  }

  // 5. Track movement strategy
  if (move.targetTrack !== null && horse) {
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

    // Reward escaping danger
    if (curThreats > 0 && destThreats === 0) {
      score += difficulty === 'hard' ? 250 : 150;
    }

    // Safe star protection
    if (LUDO_SAFE_STAR_SET.has(move.targetTrack)) {
      score += 185;
    }
    if (horse.zone === 'track' && LUDO_SAFE_STAR_SET.has(horse.trackPos) && !move.willCapture) {
      score -= difficulty === 'hard' ? 68 : 30;
    }

    // Penalize moving into enemy strike range
    if (destThreats > 0 && !horse.shielded) {
      score -= destThreats * (difficulty === 'hard' ? 75 : 35);
    }

    // Turbo special tiles
    if (state.mode === 'turbo_arcade') {
      if (move.willBoost || LUDO_BOOST_TILE_SET.has(move.targetTrack)) {
        score += 145;
      }
      if (move.willLucky || LUDO_LUCKY_TILE_SET.has(move.targetTrack)) {
        score += 118;
      }
    }

    // Prefer advancing furthest horse smoothly toward home
    score += Math.max(0, horse.steps) * 3.2 + move.dieValue * 8;
  }

  // Prefer combined move slightly when advancing cleanly without missing a capture/deploy
  if (move.actionType === 'move_combined') {
    score += 24;
  }

  // Difficulty-controlled human-like variance
  const jitter =
    difficulty === 'hard' ? 18 : difficulty === 'medium' ? 110 : 380;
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
