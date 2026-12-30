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

function evaluateHorseAdvance(
  state: LudoGameState,
  player: LudoPlayerState,
  horse: LudoHorseState,
  dist: number,
  dieIndex: number,
  actionType: 'move_die' | 'move_combined',
): LudoLegalMove | null {
  if (dist <= 0 || horse.zone === 'stable' || horse.locked) return null;
  const startCell = LUDO_SEAT_START[player.seatColor];
  const nextCrown = getNextCrownRank(player);

  // Inside home ladder (1..6): strict blocking preserved, no jumping own horses
  if (horse.zone === 'home') {
    const targetRank = horse.homeRank + dist;
    if (targetRank > nextCrown) return null;
    for (let r = horse.homeRank + 1; r <= targetRank; r += 1) {
      if (getOwnHorseAtHomeRank(player, r, horse.index)) return null;
    }
    const path: LudoPathPoint[] = [];
    for (let r = horse.homeRank + 1; r <= targetRank; r += 1) {
      path.push({ zone: 'home', homeRank: r, seatColor: player.seatColor });
    }
    const willCrown = targetRank === nextCrown;
    return {
      id: `${actionType}_h${horse.index}_d${dieIndex}`,
      actionType,
      horseIndex: horse.index,
      dieIndex,
      dieValue: dist,
      path,
      willCapture: false,
      willCrown,
      targetTrack: null,
      targetHomeRank: targetRank,
      labelVi: willCrown
        ? `Ngựa #${horse.index + 1} Về Đích Ô ${targetRank} (+${dist})`
        : `Ngựa #${horse.index + 1} Lên Chuồng ${targetRank} (+${dist})`,
    };
  }

  const totalSteps = horse.steps + dist;
  if (totalSteps > LUDO_HOME_ENTRY_STEPS + nextCrown) return null;

  const path: LudoPathPoint[] = [];
  const captureTargets: LudoCaptureTarget[] = [];

  // Outer-track move: Pass-Through Sweep Kick (no blocking on intermediate cells!)
  if (totalSteps <= LUDO_HOME_ENTRY_STEPS) {
    for (let s = horse.steps + 1; s < totalSteps; s += 1) {
      const tile = (startCell + s) % LUDO_TRACK_LENGTH;
      path.push({ zone: 'track', trackPos: tile });
      appendCapturesOnTile(state, player, tile, captureTargets);
    }
    const targetTrack = (startCell + totalSteps) % LUDO_TRACK_LENGTH;
    // Final cell: block own-horse stacking and shielded non-Safe-Star opponents
    if (hasOwnHorseOnTrack(player, targetTrack, horse.index)) return null;
    if (hasShieldedOpponentBlocker(state, player, targetTrack)) return null;
    path.push({ zone: 'track', trackPos: targetTrack });
    appendCapturesOnTile(state, player, targetTrack, captureTargets);

    const firstCap = captureTargets[0];
    const willBoost =
      state.mode === 'turbo_arcade' &&
      LUDO_BOOST_TILE_SET.has(targetTrack) &&
      totalSteps + 1 <= LUDO_HOME_ENTRY_STEPS;
    const willLucky = state.mode === 'turbo_arcade' && LUDO_LUCKY_TILE_SET.has(targetTrack);

    const labelVi =
      captureTargets.length >= 2
        ? `Ngựa #${horse.index + 1} ĐÁ x${captureTargets.length}! (+${dist})`
        : firstCap
          ? `Ngựa #${horse.index + 1} ĐÁ NGỰA (+${dist})`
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

  // Track -> Home ladder transition: sweep remaining outer-track cells up to gate, strict home check
  const targetRank = totalSteps - LUDO_HOME_ENTRY_STEPS;
  if (targetRank < 1 || targetRank > nextCrown) return null;

  for (let s = horse.steps + 1; s <= LUDO_HOME_ENTRY_STEPS; s += 1) {
    const tile = (startCell + s) % LUDO_TRACK_LENGTH;
    path.push({ zone: 'track', trackPos: tile });
    appendCapturesOnTile(state, player, tile, captureTargets);
  }
  for (let r = 1; r <= targetRank; r += 1) {
    if (getOwnHorseAtHomeRank(player, r, horse.index)) return null;
    path.push({ zone: 'home', homeRank: r, seatColor: player.seatColor });
  }

  const firstCap = captureTargets[0];
  const willCrown = targetRank === nextCrown;
  const labelVi =
    captureTargets.length > 0 && willCrown
      ? `Ngựa #${horse.index + 1} ĐÁ x${captureTargets.length} & Về Đích Ô ${targetRank}!`
      : captureTargets.length > 0
        ? `Ngựa #${horse.index + 1} ĐÁ x${captureTargets.length} & Vào Chuồng ${targetRank}`
        : willCrown
          ? `Ngựa #${horse.index + 1} Về Đích Ô ${targetRank} (+${dist})`
          : `Ngựa #${horse.index + 1} Vào Chuồng ${targetRank} (+${dist})`;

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
    willCrown,
    targetTrack: null,
    targetHomeRank: targetRank,
    labelVi,
  };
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
        labelVi:
          captureTargets.length >= 2
            ? `Ra Chuồng Ngựa #${stableHorse.index + 1} & ĐÁ x${captureTargets.length}!`
            : firstCap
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
