import {
  generateFreshLocalMatchId,
  type GameResultEnvelope,
  type LudoVerifiableState,
} from '../../lib/gameResultVerifier';
import {
  canDeployWithDice,
  computeLudoLegalMoves,
  findCapturableOpponent,
  getHorsesOnTrackTile,
  getNextCrownRank,
  hasOwnHorseOnTrack,
  hasShieldedOpponentBlocker,
  isDoubleRoll,
  isOneSixRoll,
  nextPrng,
  pushLudoEvent,
  pushLudoLog,
  rollDie,
} from './ludoRules';
import {
  getSeatColorsForCount,
  LUDO_BOOST_TILE_SET,
  LUDO_HOME_ENTRY_STEPS,
  LUDO_HORSES_PER_PLAYER,
  LUDO_LUCKY_TILE_SET,
  LUDO_SEAT_START,
  LUDO_TRACK_LENGTH,
  type LudoGameState,
  type LudoHorseState,
  type LudoLuckyOutcome,
  type LudoOverlayConfig,
  type LudoOverlayScoreReport,
  type LudoPathPoint,
  type LudoPlayerState,
} from './ludoTypes';

export {
  canDeployWithDice,
  computeLudoLegalMoves,
  getNextCrownRank,
  isDoubleRoll,
  isOneSixRoll,
  nextPrng,
  pushLudoEvent,
  pushLudoLog,
  rollDie,
};

const BOT_NAMES_BY_SEAT: Record<'red' | 'blue' | 'yellow' | 'green', string> = {
  red: 'Kỵ Sĩ Đỏ',
  blue: 'Kỵ Sĩ Lam',
  yellow: 'Kỵ Sĩ Vàng',
  green: 'Kỵ Sĩ Ngọc',
};
const LUCKY_OUTCOMES: readonly LudoLuckyOutcome[] = ['bonus_turn', 'shield', 'boost2', 'jackpot'];

function makeInitialHorses(): LudoHorseState[] {
  return Array.from({ length: LUDO_HORSES_PER_PLAYER }, (_, index) => ({
    index,
    zone: 'stable',
    steps: -1,
    trackPos: -1,
    homeRank: 0,
    locked: false,
    shielded: false,
  }));
}

export function createLocalLudoMatch(config: LudoOverlayConfig, seed?: number): LudoGameState {
  const matchId = generateFreshLocalMatchId('ludo-local');
  const rngSeed = typeof seed === 'number' && Number.isFinite(seed) ? seed | 0 : Date.now() | 0;
  const seats = getSeatColorsForCount(config.maxPlayers);
  const humanId = config.myPlayerId || config.playerId || 'ludo-self';
  const humanName = config.playerName || 'Kỳ Thủ Ngựa';

  const players: LudoPlayerState[] = seats.map((seatColor, idx) => {
    const isHuman = idx === 0;
    return {
      id: isHuman ? humanId : `ludo-bot-${seatColor}`,
      seatIndex: idx,
      seatColor,
      playerType: isHuman ? config.playerType : 'bot',
      playerId: isHuman ? humanId : null,
      displayName: isHuman ? humanName : BOT_NAMES_BY_SEAT[seatColor],
      isBot: !isHuman,
      horses: makeInitialHorses(),
      horsesFinished: 0,
      captures: 0,
      timesCaptured: 0,
      doubleRolls: 0,
      bonusTurns: 0,
      score: 0,
      eloDelta: 0,
      rank: 0,
      connected: true,
    };
  });

  const state: LudoGameState = {
    matchId,
    mode: config.mode,
    boardTheme: config.boardTheme,
    aiDifficulty: config.aiDifficulty,
    phase: 'rolling',
    turnNumber: 1,
    currentPlayerIndex: 0,
    currentPlayerId: players[0].id,
    dice: [],
    diceUsed: [],
    diceRemaining: [],
    consecutiveDoubles: 0,
    bonusTurnPending: false,
    legalMoves: [],
    players,
    winnerId: null,
    isDraw: false,
    totalCaptures: 0,
    eventSeq: 0,
    lastEvents: [],
    lastEmote: null,
    actionLog: [],
    rngState: rngSeed || 1337,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    version: 1,
  };

  pushLudoLog(
    state,
    config.mode === 'turbo_arcade'
      ? 'Trận Turbo Arcade (1 xúc xắc) bắt đầu!'
      : 'Trận Cờ Cá Ngựa Truyền Thống (2 xúc xắc) bắt đầu!',
  );
  return state;
}

function advanceTurn(state: LudoGameState, keepBonusTurn: boolean, bonusReason?: string): void {
  const actor = state.players[state.currentPlayerIndex];
  if (keepBonusTurn && actor) {
    actor.bonusTurns += 1;
    state.bonusTurnPending = false;
    state.phase = 'rolling';
    state.dice = [];
    state.diceUsed = [];
    state.diceRemaining = [];
    state.legalMoves = [];
    state.version += 1;
    pushLudoEvent(state, {
      type: 'bonus_turn',
      actorId: actor.id,
      seatColor: actor.seatColor,
      bonusReason: bonusReason ?? 'bonus',
      callout: '+1 LƯỢT THƯỞNG!',
    });
    pushLudoLog(state, `${actor.displayName} nhận thêm 1 lượt lắc!`, actor.id);
    return;
  }

  state.consecutiveDoubles = 0;
  state.bonusTurnPending = false;
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  state.currentPlayerId = state.players[state.currentPlayerIndex].id;
  state.turnNumber += 1;
  state.phase = 'rolling';
  state.dice = [];
  state.diceUsed = [];
  state.diceRemaining = [];
  state.legalMoves = [];
  state.version += 1;
}

function finalizeMatchStandings(state: LudoGameState, winner: LudoPlayerState): void {
  winner.score += 500;
  state.winnerId = winner.id;
  state.isDraw = false;
  state.phase = 'finished';
  state.legalMoves = [];
  state.finishedAt = new Date().toISOString();

  const sorted = [...state.players].sort((a, b) => {
    if (a.id === winner.id) return -1;
    if (b.id === winner.id) return 1;
    if (a.horsesFinished !== b.horsesFinished) return b.horsesFinished - a.horsesFinished;
    if (a.captures !== b.captures) return b.captures - a.captures;
    if (a.score !== b.score) return b.score - a.score;
    return a.seatIndex - b.seatIndex;
  });

  const n = sorted.length;
  const eloByRank = n === 2 ? [18, -14] : n === 3 ? [20, -4, -14] : [24, 6, -8, -16];
  sorted.forEach((p, idx) => {
    p.rank = idx + 1;
    p.eloDelta = eloByRank[idx] ?? -12;
  });

  pushLudoEvent(state, {
    type: 'match_win',
    actorId: winner.id,
    seatColor: winner.seatColor,
    callout: `${winner.displayName} CHIẾN THẮNG!`,
  });
  pushLudoLog(state, `${winner.displayName} đưa đủ 4 ngựa về đích và thắng trận!`, winner.id);
  state.version += 1;
}

function executeCaptureIfAny(
  state: LudoGameState,
  mover: LudoPlayerState,
  moverHorse: LudoHorseState,
  targetTrack: number,
): boolean {
  let capturedAny = false;
  while (true) {
    const victim = findCapturableOpponent(state, mover, targetTrack);
    if (!victim) break;
    capturedAny = true;

    victim.horse.zone = 'stable';
    victim.horse.steps = -1;
    victim.horse.trackPos = -1;
    victim.horse.homeRank = 0;
    victim.horse.locked = false;
    victim.horse.shielded = false;

    mover.captures += 1;
    mover.score += 150;
    victim.player.timesCaptured += 1;
    state.totalCaptures += 1;

    pushLudoEvent(state, {
      type: 'horse_capture',
      actorId: mover.id,
      seatColor: mover.seatColor,
      horseIndex: moverHorse.index,
      fromTrack: targetTrack,
      toTrack: targetTrack,
      path: [{ zone: 'track', trackPos: targetTrack }],
      capturedPlayerId: victim.player.id,
      capturedSeatColor: victim.player.seatColor,
      capturedHorseIndex: victim.horse.index,
      callout: 'ĐÁ BAY!',
    });
    pushLudoLog(
      state,
      `${mover.displayName} đá bay ngựa #${victim.horse.index + 1} của ${victim.player.displayName}!`,
      mover.id,
    );
  }
  return capturedAny;
}

function tryApplyTrackBoost(
  state: LudoGameState,
  player: LudoPlayerState,
  horse: LudoHorseState,
  boostSteps: number,
  eventType: 'tile_boost' | 'tile_lucky',
  luckyKind?: LudoLuckyOutcome,
): boolean {
  if (horse.zone !== 'track') return false;
  const startCell = LUDO_SEAT_START[player.seatColor];
  const fromTrack = horse.trackPos;

  // Respect strict blocking: advance step-by-step and stop before any blocking horse (no jumping, landing-only capture).
  let movedSteps = 0;
  for (let d = 1; d <= boostSteps; d += 1) {
    const nextSteps = horse.steps + d;
    if (nextSteps > LUDO_HOME_ENTRY_STEPS) break;
    const tile = (startCell + nextSteps) % LUDO_TRACK_LENGTH;
    if (hasOwnHorseOnTrack(player, tile, horse.index)) break;
    if (hasShieldedOpponentBlocker(state, player, tile)) break;
    movedSteps = d;
    // Stop on the first occupied cell (opponent or Safe Star occupant) so we never jump over any horse.
    if (getHorsesOnTrackTile(state, tile).length > 0) break;
  }

  if (movedSteps <= 0) return false;
  const path: LudoPathPoint[] = [{ zone: 'track', trackPos: fromTrack }];
  for (let s = 1; s <= movedSteps; s += 1) {
    const tile = (startCell + horse.steps + s) % LUDO_TRACK_LENGTH;
    path.push({ zone: 'track', trackPos: tile });
  }
  const destTrack = (startCell + horse.steps + movedSteps) % LUDO_TRACK_LENGTH;
  horse.steps += movedSteps;
  horse.trackPos = destTrack;
  player.score += boostSteps >= 3 ? 25 : 35;

  pushLudoEvent(state, {
    type: eventType,
    actorId: player.id,
    seatColor: player.seatColor,
    horseIndex: horse.index,
    fromTrack,
    toTrack: destTrack,
    path,
    ...(luckyKind ? { luckyKind } : {}),
    callout: boostSteps >= 3 ? 'TĂNG TỐC +3!' : 'MAY MẮN +2!',
  });

  // Landing-only capture on final boost tile; never grants an extra roll (Rule 4).
  executeCaptureIfAny(state, player, horse, destTrack);
  return true;
}

function resolveTurboSpecialTiles(
  state: LudoGameState,
  actor: LudoPlayerState,
  horse: LudoHorseState,
): string | undefined {
  if (state.mode !== 'turbo_arcade' || horse.zone !== 'track') return undefined;
  if (LUDO_BOOST_TILE_SET.has(horse.trackPos)) {
    tryApplyTrackBoost(state, actor, horse, 3, 'tile_boost');
    return undefined;
  }
  if (!LUDO_LUCKY_TILE_SET.has(horse.trackPos)) return undefined;

  const outcome = LUCKY_OUTCOMES[Math.floor(nextPrng(state) * LUCKY_OUTCOMES.length)] ?? 'jackpot';
  if (outcome === 'bonus_turn') {
    state.bonusTurnPending = true;
    actor.score += 30;
    pushLudoEvent(state, {
      type: 'tile_lucky',
      actorId: actor.id,
      seatColor: actor.seatColor,
      horseIndex: horse.index,
      toTrack: horse.trackPos,
      luckyKind: 'bonus_turn',
      callout: 'MAY MẮN: +1 LƯỢT!',
    });
    return 'lucky';
  }
  if (outcome === 'shield') {
    horse.shielded = true;
    actor.score += 30;
    pushLudoEvent(state, {
      type: 'tile_lucky',
      actorId: actor.id,
      seatColor: actor.seatColor,
      horseIndex: horse.index,
      toTrack: horse.trackPos,
      luckyKind: 'shield',
      callout: 'KHIÊN BẢO VỆ!',
    });
    return undefined;
  }
  if (outcome === 'boost2' && tryApplyTrackBoost(state, actor, horse, 2, 'tile_lucky', 'boost2')) {
    return undefined;
  }
  const bonusPts = outcome === 'boost2' ? 60 : 120;
  actor.score += bonusPts;
  pushLudoEvent(state, {
    type: 'tile_lucky',
    actorId: actor.id,
    seatColor: actor.seatColor,
    horseIndex: horse.index,
    toTrack: horse.trackPos,
    luckyKind: 'jackpot',
    callout: `KHO BÁU +${bonusPts}!`,
  });
  return undefined;
}

export function rollLudoDice(state: LudoGameState, forcedDice?: number[]): LudoGameState {
  if (state.phase !== 'rolling') return state;
  const actor = state.players[state.currentPlayerIndex];
  if (!actor) return state;

  const dice =
    forcedDice && forcedDice.length > 0
      ? forcedDice.slice(0, state.mode === 'classic_vn' ? 2 : 1)
      : state.mode === 'classic_vn'
        ? [rollDie(state), rollDie(state)]
        : [rollDie(state)];

  state.dice = dice;
  state.diceUsed = dice.map(() => false);
  state.diceRemaining = [...dice];

  const isDbl = state.mode === 'classic_vn' && isDoubleRoll(dice);
  const isOneSix = state.mode === 'classic_vn' && isOneSixRoll(dice);
  const isTurboSix = state.mode === 'turbo_arcade' && dice[0] === 6;

  if (isDbl || isTurboSix) {
    actor.doubleRolls += 1;
    state.consecutiveDoubles += 1;
  } else {
    state.consecutiveDoubles = 0;
  }

  if (state.consecutiveDoubles >= 3) {
    pushLudoEvent(state, {
      type: 'dice_roll',
      actorId: actor.id,
      seatColor: actor.seatColor,
      dice: [...dice],
      isDouble: isDbl,
      isBust: true,
      callout: 'TAM ĐÔI - MẤT LƯỢT!',
    });
    pushLudoEvent(state, {
      type: 'no_moves',
      actorId: actor.id,
      seatColor: actor.seatColor,
      callout: 'MẤT LƯỢT!',
    });
    pushLudoLog(state, `${actor.displayName} lắc 3 đôi liên tiếp (${dice.join('-')}), mất lượt!`, actor.id);
    advanceTurn(state, false);
    return state;
  }

  if (isDbl || isOneSix || isTurboSix) state.bonusTurnPending = true;

  const callout = isOneSix
    ? '1-6 RA CHUỒNG!'
    : isDbl
      ? `ĐÔI ${dice[0]}-${dice[1]} X2!`
      : isTurboSix
        ? 'LỤC 6 - THÊM LƯỢT!'
        : null;

  pushLudoEvent(state, {
    type: 'dice_roll',
    actorId: actor.id,
    seatColor: actor.seatColor,
    dice: [...dice],
    isDouble: isDbl,
    isOneSix,
    callout,
  });

  state.legalMoves = computeLudoLegalMoves(state);
  if (state.legalMoves.length === 0) {
    pushLudoEvent(state, {
      type: 'no_moves',
      actorId: actor.id,
      seatColor: actor.seatColor,
      callout: 'KHÔNG CÓ NƯỚC ĐI',
    });
    pushLudoLog(state, `${actor.displayName} lắc ${dice.join('-')} không có nước đi.`, actor.id);
    advanceTurn(state, state.bonusTurnPending, isDbl ? 'double' : isOneSix ? 'one_six' : 'six');
    return state;
  }

  state.phase = 'selecting';
  state.version += 1;
  return state;
}

export function applyLudoMove(
  state: LudoGameState,
  selection: { moveId?: string; horseIndex?: number; dieIndex?: number },
): LudoGameState {
  if (state.phase !== 'selecting') return state;
  const actor = state.players[state.currentPlayerIndex];
  if (!actor) return state;

  let move = selection.moveId ? state.legalMoves.find((m) => m.id === selection.moveId) : undefined;
  if (!move && typeof selection.horseIndex === 'number') {
    move = state.legalMoves.find(
      (m) =>
        m.horseIndex === selection.horseIndex &&
        (selection.dieIndex === undefined || m.dieIndex === selection.dieIndex),
    );
    if (!move && selection.dieIndex === 1) {
      move = state.legalMoves.find(
        (m) => m.horseIndex === selection.horseIndex && m.actionType === 'move_die',
      );
    }
  }
  if (!move) return state;

  const horse = actor.horses[move.horseIndex];
  if (!horse) return state;

  let earnedBonusReason: string | undefined;

  if (move.actionType === 'deploy') {
    const startCell = LUDO_SEAT_START[actor.seatColor];
    horse.zone = 'track';
    horse.steps = 0;
    horse.trackPos = startCell;
    horse.homeRank = 0;
    actor.score += 40;
    state.diceUsed = state.dice.map(() => true);
    state.diceRemaining = [];

    pushLudoEvent(state, {
      type: 'horse_deploy',
      actorId: actor.id,
      seatColor: actor.seatColor,
      horseIndex: horse.index,
      toTrack: startCell,
      path: move.path,
      callout: 'RA CHUỒNG!',
    });
    pushLudoLog(state, `${actor.displayName} xuất chuồng Ngựa #${horse.index + 1}!`, actor.id);

    // Classic spawn-tile capture; extra roll is strictly from doubles/1-6 (Rule 4), not capture.
    executeCaptureIfAny(state, actor, horse, startCell);
  } else {
    const fromPoint: LudoPathPoint =
      horse.zone === 'track'
        ? { zone: 'track', trackPos: horse.trackPos }
        : { zone: 'home', homeRank: horse.homeRank, seatColor: actor.seatColor };
    const fromTrack = horse.zone === 'track' ? horse.trackPos : null;

    if (move.actionType === 'move_combined' || move.dieIndex < 0) {
      state.diceUsed = state.dice.map(() => true);
    } else if (move.dieIndex >= 0 && move.dieIndex < state.diceUsed.length) {
      state.diceUsed[move.dieIndex] = true;
    }
    state.diceRemaining = state.dice.filter((_, idx) => !state.diceUsed[idx]);

    if (move.targetHomeRank !== null) {
      horse.zone = 'home';
      horse.steps = LUDO_HOME_ENTRY_STEPS + move.targetHomeRank;
      horse.trackPos = -1;
      horse.homeRank = move.targetHomeRank;
      horse.shielded = false;
    } else if (move.targetTrack !== null) {
      horse.zone = 'track';
      horse.steps += move.dieValue;
      horse.trackPos = move.targetTrack;
    }
    actor.score += move.dieValue * 2;

    pushLudoEvent(state, {
      type: 'horse_hop',
      actorId: actor.id,
      seatColor: actor.seatColor,
      horseIndex: horse.index,
      fromTrack,
      toTrack: move.targetTrack,
      toHomeRank: move.targetHomeRank,
      path: [fromPoint, ...move.path],
    });

    // Rule 1 & 4: Landing-only capture strictly on exact single-die move (never move_combined, no bonus roll).
    if (move.actionType === 'move_die' && move.targetTrack !== null) {
      executeCaptureIfAny(state, actor, horse, move.targetTrack);
    }

    const luckyReason = resolveTurboSpecialTiles(state, actor, horse);
    if (luckyReason) earnedBonusReason = luckyReason;

    const nextCrown = getNextCrownRank(actor);
    if (horse.zone === 'home' && !horse.locked && horse.homeRank === nextCrown) {
      horse.locked = true;
      actor.horsesFinished = actor.horses.filter((h) => h.locked).length;
      actor.score += 250;

      pushLudoEvent(state, {
        type: 'horse_crown',
        actorId: actor.id,
        seatColor: actor.seatColor,
        horseIndex: horse.index,
        toHomeRank: horse.homeRank,
        callout: `VỀ ĐÍCH BẬC ${horse.homeRank}!`,
      });
      pushLudoLog(
        state,
        `${actor.displayName} khóa vương miện Ngựa #${horse.index + 1} tại bậc ${horse.homeRank}!`,
        actor.id,
      );

      if (actor.horsesFinished >= LUDO_HORSES_PER_PLAYER) {
        finalizeMatchStandings(state, actor);
        return state;
      }
    }
  }

  if (state.diceUsed.some((used) => !used)) {
    state.legalMoves = computeLudoLegalMoves(state);
    if (state.legalMoves.length > 0) {
      state.phase = 'selecting';
      state.version += 1;
      return state;
    }
  }

  const finalBonusReason =
    earnedBonusReason ??
    (state.mode === 'classic_vn'
      ? isDoubleRoll(state.dice)
        ? 'double'
        : isOneSixRoll(state.dice)
          ? 'one_six'
          : undefined
      : state.dice[0] === 6
        ? 'six'
        : undefined);
  advanceTurn(state, state.bonusTurnPending, finalBonusReason);
  return state;
}

export function passLudoTurn(state: LudoGameState): LudoGameState {
  if (state.phase !== 'selecting') return state;
  const actor = state.players[state.currentPlayerIndex];
  if (actor) {
    pushLudoEvent(state, {
      type: 'no_moves',
      actorId: actor.id,
      seatColor: actor.seatColor,
      callout: 'BỎ LƯỢT',
    });
  }
  advanceTurn(state, state.bonusTurnPending);
  return state;
}

export function toVerifiableLudoState(state: LudoGameState): LudoVerifiableState {
  const startMs = Date.parse(state.startedAt);
  const endMs = state.finishedAt ? Date.parse(state.finishedAt) : Date.now();
  const durationSec =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? Math.max(0, Math.round((endMs - startMs) / 1000))
      : 0;

  return {
    matchId: state.matchId,
    mode: state.mode,
    boardTheme: state.boardTheme,
    phase: state.phase,
    winnerId: state.winnerId,
    isDraw: state.isDraw,
    turns: state.turnNumber,
    totalCaptures: state.totalCaptures,
    durationSec,
    players: state.players.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      seatColor: p.seatColor,
      isBot: p.isBot,
      rank: p.rank || undefined,
      horsesFinished: p.horsesFinished,
      captures: p.captures,
      timesCaptured: p.timesCaptured,
      doubleRolls: p.doubleRolls,
      score: Math.max(0, Math.round(p.score)),
      eloDelta: Math.round(p.eloDelta),
    })),
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
  };
}

export function buildLudoScoreReport(
  state: LudoGameState,
  _config: LudoOverlayConfig,
  verifiedResult: GameResultEnvelope,
  localActorId: string,
  isOfflineLocal: boolean,
): LudoOverlayScoreReport {
  const me = state.players.find((p) => p.id === localActorId) ?? state.players[0];
  const myStanding = verifiedResult.standings.find((s) => s.playerId === me?.id);
  const won = verifiedResult.outcome === 'win';
  return {
    game: 'ludo',
    mode: state.mode,
    boardTheme: state.boardTheme,
    won,
    isDraw: verifiedResult.isDraw,
    myRank: myStanding?.rank ?? me?.rank ?? (won ? 1 : 2),
    score: myStanding?.score ?? Math.max(0, Math.round(me?.score ?? 0)),
    eloDelta: myStanding?.eloDelta ?? Math.round(me?.eloDelta ?? 0),
    horsesFinished: me?.horsesFinished ?? 0,
    captures: me?.captures ?? 0,
    timesCaptured: me?.timesCaptured ?? 0,
    doubleRolls: me?.doubleRolls ?? 0,
    totalTurns: state.turnNumber,
    isOfflineLocal,
    dedupeKey: verifiedResult.dedupeKey,
    verifiedResult,
  };
}
