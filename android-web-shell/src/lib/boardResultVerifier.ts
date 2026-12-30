import {
  buildMatchDedupeKey,
  computeCanonicalDigest,
  makeCheck,
  normalizeServerVerifiedResult,
  type GameOutcome,
  type GameResultEnvelope,
  type VerificationCheck,
  type VerifiedStanding,
} from './gameResultCore';
import type {
  BoardGameSlug,
  BoardMatchOutcome,
  BoardSeatPlayer,
} from '../components/board/boardTypes';

export function verifyBoardMatchResult(params: {
  game: BoardGameSlug;
  matchId: string;
  mode: string;
  outcome: BoardMatchOutcome;
  players: BoardSeatPlayer[];
  mySeatIndex: number;
  localActorId: string | null;
  turns: number;
  durationSec: number;
  isOnline: boolean;
  rematchKey?: number;
  serverVerifiedResult?: unknown;
}): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    params.game,
    params.matchId,
    params.rematchKey ?? 0,
  );

  if (params.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(params.serverVerifiedResult, {
      expectedGameSlug: params.game,
      localActorId: params.localActorId,
      dedupeKey,
    });
    if (srv) return srv;
  }

  const checks: VerificationCheck[] = [];
  const violations: string[] = [];

  makeCheck(checks, violations, 'match_finished', Boolean(params.outcome.finished), `reason=${params.outcome.reason}`);
  makeCheck(
    checks,
    violations,
    'players_valid',
    params.players.length >= 2,
    `players=${params.players.length}`,
  );

  const isDraw = params.outcome.winnerSeat < 0 || params.outcome.winnerSide === 'draw';
  const myOutcome: GameOutcome = isDraw
    ? 'draw'
    : params.outcome.winnerSeat === params.mySeatIndex
      ? 'win'
      : 'loss';

  const standings: VerifiedStanding[] = params.players.map((p, idx) => {
    const seatOutcome: GameOutcome = isDraw
      ? 'draw'
      : params.outcome.winnerSeat === p.seatIndex
        ? 'win'
        : 'loss';
    const score = params.outcome.scores[p.seatIndex] ?? p.score ?? (seatOutcome === 'win' ? 1 : 0);
    return {
      playerId: p.actorId,
      displayName: p.displayName,
      rank: seatOutcome === 'win' || isDraw ? 1 : idx + 2,
      outcome: seatOutcome,
      score,
      eloDelta: seatOutcome === 'win' ? 16 : seatOutcome === 'draw' ? 0 : -12,
      isBot: p.isBot,
    };
  });

  const winnerPlayer = isDraw
    ? null
    : params.players.find((p) => p.seatIndex === params.outcome.winnerSeat) ?? null;

  const digest = computeCanonicalDigest({
    gameSlug: params.game,
    matchId: params.matchId,
    mode: params.mode,
    outcome: myOutcome,
    winnerId: winnerPlayer?.actorId ?? null,
    winnerTeam: null,
    isDraw,
    turns: Math.max(0, Math.round(params.turns)),
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: params.game,
    matchId: params.matchId,
    mode: params.mode,
    outcome: myOutcome,
    winnerId: winnerPlayer?.actorId ?? null,
    winnerTeam: null,
    isDraw,
    turns: Math.max(0, Math.round(params.turns)),
    durationSec: Math.max(1, Math.round(params.durationSec)),
    rankedEligible: params.isOnline && violations.length === 0,
    ...(!params.isOnline
      ? { rankedIneligibleReason: 'offline_local_match' }
      : violations.length > 0
        ? { rankedIneligibleReason: 'integrity_violation' }
        : {}),
    integrityPassed: violations.length === 0,
    verificationSource: 'local_verified',
    digest,
    verifiedAt: new Date().toISOString(),
    checks,
    violations,
    standings,
    localActorId: params.localActorId,
    dedupeKey,
  };
}
