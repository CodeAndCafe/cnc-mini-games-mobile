import {
  LUDO_BOOST_TILE_SET,
  LUDO_HOME_ENTRY_STEPS,
  LUDO_HOME_MAX_RANK,
  LUDO_LUCKY_TILE_SET,
  LUDO_SAFE_STAR_SET,
  LUDO_SEAT_START,
  LUDO_TRACK_LENGTH,
  type LudoAnimEvent,
  type LudoCaptureTarget,
  type LudoGameMode,
  type LudoGameState,
  type LudoHorseState,
  type LudoLegalMove,
  type LudoPathPoint,
  type LudoPlayerState,
} from './ludoTypes';

export function nextPrng(state: LudoGameState): number {
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollDie(state: LudoGameState): number {
  return Math.floor(nextPrng(state) * 6) + 1;
}

export function getNextCrownRank(player: LudoPlayerState): number {
  const lockedCount = player.horses.filter((h) => h.locked).length;
  return Math.max(3, LUDO_HOME_MAX_RANK - lockedCount);
}

export function isDoubleRoll(dice: readonly number[]): boolean {
  return dice.length === 2 && dice[0] === dice[1];
}

export function isOneSixRoll(dice: readonly number[]): boolean {
  return (
    dice.length === 2 &&
    ((dice[0] === 1 && dice[1] === 6) || (dice[0] === 6 && dice[1] === 1))
  );
}

export function canDeployWithDice(
  mode: LudoGameMode,
  dice: readonly number[],
  diceUsed: readonly boolean[],
): boolean {
  if (mode === 'turbo_arcade') {
    return dice.length >= 1 && !diceUsed[0] && (dice[0] === 1 || dice[0] === 6);
  }
  return (
    dice.length === 2 &&
    !diceUsed[0] &&
    !diceUsed[1] &&
    (isDoubleRoll(dice) || isOneSixRoll(dice))
  );
}

export function pushLudoEvent(
  state: LudoGameState,
  event: Omit<LudoAnimEvent, 'seq'>,
): LudoAnimEvent {
  state.eventSeq += 1;
  const full: LudoAnimEvent = { seq: state.eventSeq, ...event };
  state.lastEvents.push(full);
  if (state.lastEvents.length > 48) {
    state.lastEvents.splice(0, state.lastEvents.length - 48);
  }
  return full;
}

export function pushLudoLog(state: LudoGameState, text: string, actorId?: string): void {
  const seq = (state.actionLog[state.actionLog.length - 1]?.seq ?? 0) + 1;
  state.actionLog.push({ seq, turn: state.turnNumber, actorId, text });
  if (state.actionLog.length > 36) {
    state.actionLog.splice(0, state.actionLog.length - 36);
  }
}

export function getHorsesOnTrackTile(
  state: LudoGameState,
  trackPos: number,
): Array<{ player: LudoPlayerState; horse: LudoHorseState }> {
  const out: Array<{ player: LudoPlayerState; horse: LudoHorseState }> = [];
  for (const player of state.players) {
    for (const horse of player.horses) {
      if (horse.zone === 'track' && horse.trackPos === trackPos) {
        out.push({ player, horse });
      }
    }
  }
  return out;
}

export function getOwnHorseAtHomeRank(
  player: LudoPlayerState,
  homeRank: number,
  excludeHorseIndex?: number,
): LudoHorseState | null {
  for (const h of player.horses) {
    if (h.index !== excludeHorseIndex && h.zone === 'home' && h.homeRank === homeRank) {
      return h;
    }
  }
  return null;
}

export function findAllCapturableOpponents(
  state: LudoGameState,
  mover: LudoPlayerState,
  targetTrack: number,
): Array<{ player: LudoPlayerState; horse: LudoHorseState }> {
  if (LUDO_SAFE_STAR_SET.has(targetTrack)) return [];
  const occupants = getHorsesOnTrackTile(state, targetTrack);
  return occupants.filter((occ) => occ.player.id !== mover.id && !occ.horse.shielded);
}

export function findCapturableOpponent(
  state: LudoGameState,
  mover: LudoPlayerState,
  targetTrack: number,
): { player: LudoPlayerState; horse: LudoHorseState } | null {
  return findAllCapturableOpponents(state, mover, targetTrack)[0] ?? null;
}

export function hasOwnHorseOnTrack(
  player: LudoPlayerState,
  trackPos: number,
  excludeHorseIndex?: number,
): boolean {
  return player.horses.some(
    (h) => h.index !== excludeHorseIndex && h.zone === 'track' && h.trackPos === trackPos,
  );
}

export function hasShieldedOpponentBlocker(
  state: LudoGameState,
  mover: LudoPlayerState,
  trackPos: number,
): boolean {
  if (LUDO_SAFE_STAR_SET.has(trackPos)) return false;
  return getHorsesOnTrackTile(state, trackPos).some(
    (occ) => occ.player.id !== mover.id && occ.horse.shielded,
  );
}

function appendCapturesOnTile(
  state: LudoGameState,
  mover: LudoPlayerState,
  trackPos: number,
  out: LudoCaptureTarget[],
): void {
  for (const occ of findAllCapturableOpponents(state, mover, trackPos)) {
    out.push({
      trackPos,
      seatColor: occ.player.seatColor,
      horseIndex: occ.horse.index,
      playerId: occ.player.id,
    });
  }
}

function evaluateHomeStairClimb(
  player: LudoPlayerState,
  horse: LudoHorseState,
  dieFace: number,
  dieIndex: number,
  actionType: 'move_die' | 'move_combined',
): LudoLegalMove | null {
  // Rule 3: Inside home stairs (1..5), ONLY a single die matching exact next stair (k + 1) can climb 1 rung.
  if (actionType !== 'move_die') return null;
  const nextCrown = getNextCrownRank(player);
  const nextRank = horse.homeRank + 1;
  if (nextRank > nextCrown || dieFace !== nextRank) return null;
  if (getOwnHorseAtHomeRank(player, nextRank, horse.index)) return null;

  const willCrown = nextRank === nextCrown;
  return {
    id: `${actionType}_h${horse.index}_d${dieIndex}`,
    actionType,
    horseIndex: horse.index,
    dieIndex,
    dieValue: dieFace,
    path: [{ zone: 'home', homeRank: nextRank, seatColor: player.seatColor }],
    willCapture: false,
    willCrown,
    targetTrack: null,
    targetHomeRank: nextRank,
    labelVi: willCrown
      ? `Ngựa #${horse.index + 1} Về Đích Bậc ${nextRank} (XX ${dieFace})`
      : `Ngựa #${horse.index + 1} Lên Bậc ${nextRank} (XX ${dieFace})`,
  };
}

function evaluateDoorwayEntry(
  player: LudoPlayerState,
  horse: LudoHorseState,
  dieFace: number,
  dieIndex: number,
  actionType: 'move_die' | 'move_combined',
): LudoLegalMove | null {
  // Rule 2 & 3: From doorway (steps === 55), ONLY a single die d (1..6) enters directly onto stair d if 1..d are clear.
  if (actionType !== 'move_die') return null;
  const nextCrown = getNextCrownRank(player);
  if (dieFace < 1 || dieFace > nextCrown) return null;

  const path: LudoPathPoint[] = [];
  for (let r = 1; r <= dieFace; r += 1) {
    if (getOwnHorseAtHomeRank(player, r, horse.index)) return null;
    path.push({ zone: 'home', homeRank: r, seatColor: player.seatColor });
  }

  const willCrown = dieFace === nextCrown;
  return {
    id: `${actionType}_h${horse.index}_d${dieIndex}`,
    actionType,
    horseIndex: horse.index,
    dieIndex,
    dieValue: dieFace,
    path,
    willCapture: false,
    willCrown,
    targetTrack: null,
    targetHomeRank: dieFace,
    labelVi: willCrown
      ? `Ngựa #${horse.index + 1} Về Đích Bậc ${dieFace} (XX ${dieFace})`
      : `Ngựa #${horse.index + 1} Vào Bậc ${dieFace} (XX ${dieFace})`,
  };
}

function evaluateOuterTrackMove(
  state: LudoGameState,
  player: LudoPlayerState,
  horse: LudoHorseState,
  dist: number,
  dieIndex: number,
  actionType: 'move_die' | 'move_combined',
): LudoLegalMove | null {
  const startCell = LUDO_SEAT_START[player.seatColor];
  const totalSteps = horse.steps + dist;
  // Rule 2: Mandatory stop on doorway (steps === 55); overshooting > 55 from outer track is illegal.
  if (totalSteps > LUDO_HOME_ENTRY_STEPS) return null;

  const path: LudoPathPoint[] = [];
  // Rule 1: Strict outer-track blocking ("can ngua"): cannot jump over ANY horse on intermediate cells 1..dist-1.
  for (let s = horse.steps + 1; s < totalSteps; s += 1) {
    const tile = (startCell + s) % LUDO_TRACK_LENGTH;
    if (getHorsesOnTrackTile(state, tile).length > 0) return null;
    path.push({ zone: 'track', trackPos: tile });
  }

  const targetTrack = (startCell + totalSteps) % LUDO_TRACK_LENGTH;
  if (hasOwnHorseOnTrack(player, targetTrack, horse.index)) return null;
  if (hasShieldedOpponentBlocker(state, player, targetTrack)) return null;

  const captureTargets: LudoCaptureTarget[] = [];
  appendCapturesOnTile(state, player, targetTrack, captureTargets);
  // Rule 1: Combined (d1+d2) moves NEVER capture; exact single-die match is required to kick.
  if (actionType === 'move_combined' && captureTargets.length > 0) return null;

  path.push({ zone: 'track', trackPos: targetTrack });
  const firstCap = captureTargets[0];
  const willBoost =
    state.mode === 'turbo_arcade' &&
    LUDO_BOOST_TILE_SET.has(targetTrack) &&
    totalSteps + 1 <= LUDO_HOME_ENTRY_STEPS;
  const willLucky = state.mode === 'turbo_arcade' && LUDO_LUCKY_TILE_SET.has(targetTrack);

  const labelVi = firstCap
    ? `Ngựa #${horse.index + 1} ĐÁ NGỰA (XX ${dist})`
    : totalSteps === LUDO_HOME_ENTRY_STEPS
      ? `Ngựa #${horse.index + 1} Đến Cửa Chuồng (+${dist})`
      : willBoost
        ? `Ngựa #${horse.index + 1} Tăng Tốc (+${dist})`
        : willLucky
          ? `Ngựa #${horse.index + 1} Ô May Mắn (+${dist})`
          : `Ngựa #${horse.index + 1} Đi ${dist} bước`;

  return {
    id: `${actionType}_h${horse.index}_d${dieIndex}`,
    actionType,
    horseIndex: horse.index,
    dieIndex,
    dieValue: dist,
    path,
    willCapture: captureTargets.length > 0,
    capturedPlayerId: firstCap?.playerId ?? null,
    capturedHorseIndex: firstCap?.horseIndex,
    ...(captureTargets.length > 0 ? { captureTargets } : {}),
    willCrown: false,
    targetTrack,
    targetHomeRank: null,
    willBoost,
    willLucky,
    labelVi,
  };
}

function evaluateHorseAdvance(
  state: LudoGameState,
  player: LudoPlayerState,
  horse: LudoHorseState,
  dist: number,
  dieIndex: number,
  actionType: 'move_die' | 'move_combined',
): LudoLegalMove | null {
  if (dist <= 0 || horse.zone === 'stable' || horse.locked) return null;
  if (horse.zone === 'home') {
    return evaluateHomeStairClimb(player, horse, dist, dieIndex, actionType);
  }
  if (horse.steps === LUDO_HOME_ENTRY_STEPS) {
    return evaluateDoorwayEntry(player, horse, dist, dieIndex, actionType);
  }
  return evaluateOuterTrackMove(state, player, horse, dist, dieIndex, actionType);
}

export function computeLudoLegalMoves(state: LudoGameState): LudoLegalMove[] {
  const player = state.players[state.currentPlayerIndex];
  if (!player || state.phase === 'finished' || state.dice.length === 0) return [];

  const moves: LudoLegalMove[] = [];
  const startCell = LUDO_SEAT_START[player.seatColor];

  if (canDeployWithDice(state.mode, state.dice, state.diceUsed)) {
    const stableHorse = player.horses.find((h) => h.zone === 'stable');
    if (
      stableHorse &&
      !hasOwnHorseOnTrack(player, startCell) &&
      !hasShieldedOpponentBlocker(state, player, startCell)
    ) {
      const captureTargets: LudoCaptureTarget[] = [];
      appendCapturesOnTile(state, player, startCell, captureTargets);
      const firstCap = captureTargets[0];
      const dieVal = state.mode === 'classic_vn' ? state.dice[0] + state.dice[1] : state.dice[0];
      moves.push({
        id: `deploy_h${stableHorse.index}`,
        actionType: 'deploy',
        horseIndex: stableHorse.index,
        dieIndex: state.mode === 'classic_vn' ? -1 : 0,
        dieValue: dieVal,
        path: [
          { zone: 'stable', seatColor: player.seatColor, slotIndex: stableHorse.index },
          { zone: 'track', trackPos: startCell },
        ],
        willCapture: captureTargets.length > 0,
        capturedPlayerId: firstCap?.playerId ?? null,
        capturedHorseIndex: firstCap?.horseIndex,
        ...(captureTargets.length > 0 ? { captureTargets } : {}),
        willCrown: false,
        targetTrack: startCell,
        targetHomeRank: null,
        labelVi: firstCap
          ? `Ra Chuồng Ngựa #${stableHorse.index + 1} & ĐÁ!`
          : `Ra Chuồng Ngựa #${stableHorse.index + 1}`,
      });
    }
  }

  const bothUnusedAndEqual =
    state.mode === 'classic_vn' &&
    state.dice.length === 2 &&
    !state.diceUsed[0] &&
    !state.diceUsed[1] &&
    state.dice[0] === state.dice[1];

  for (let dIdx = 0; dIdx < state.dice.length; dIdx += 1) {
    if (state.diceUsed[dIdx]) continue;
    if (bothUnusedAndEqual && dIdx === 1) continue;
    const dieVal = state.dice[dIdx];
    for (const horse of player.horses) {
      const mv = evaluateHorseAdvance(state, player, horse, dieVal, dIdx, 'move_die');
      if (mv) moves.push(mv);
    }
  }

  if (
    state.mode === 'classic_vn' &&
    state.dice.length === 2 &&
    !state.diceUsed[0] &&
    !state.diceUsed[1]
  ) {
    const combined = state.dice[0] + state.dice[1];
    for (const horse of player.horses) {
      const mv = evaluateHorseAdvance(state, player, horse, combined, -1, 'move_combined');
      if (mv) moves.push(mv);
    }
  }

  return moves;
}
