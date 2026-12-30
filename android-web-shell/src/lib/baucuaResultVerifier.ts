import {
  buildMatchDedupeKey,
  computeCanonicalDigest,
  makeCheck,
  normalizeServerVerifiedResult,
  parseDurationSec,
  type GameOutcome,
  type GameResultEnvelope,
  type VerificationCheck,
  type VerifiedStanding,
} from './gameResultCore';
import {
  BAUCUA_MODE_CONFIGS,
  isValidBauCuaMode,
  type BauCuaGameState,
} from '../components/baucua/baucuaTypes';
import { buildBauCuaStandings } from '../components/baucua/baucuaEngine';

export function verifyBauCuaResult(
  state: BauCuaGameState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    'baucua',
    state.matchId,
    opts.rematchKey ?? 0,
    state.finishedAt,
  );

  if (opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'baucua',
      localActorId: opts.localActorId,
      dedupeKey,
    });
    if (srv) return srv;
  }

  const checks: VerificationCheck[] = [];
  const violations: string[] = [];

  makeCheck(
    checks,
    violations,
    'phase_terminal',
    state.phase === 'finished',
    `phase=${state.phase}`,
  );

  makeCheck(
    checks,
    violations,
    'mode_valid',
    isValidBauCuaMode(state.mode),
    `mode=${state.mode}`,
  );

  const expectedRounds = isValidBauCuaMode(state.mode)
    ? BAUCUA_MODE_CONFIGS[state.mode].totalRounds
    : state.totalRounds;
  makeCheck(
    checks,
    violations,
    'rounds_completed',
    state.history.length >= expectedRounds && state.round >= expectedRounds,
    `history=${state.history.length} round=${state.round} expected=${expectedRounds}`,
  );

  makeCheck(
    checks,
    violations,
    'player_count_bounds',
    state.players.length >= 2 && state.players.length <= 8,
    `players=${state.players.length}`,
  );

  const coinIssues: string[] = [];
  for (const p of state.players) {
    if (!Number.isFinite(p.coins) || p.coins < 0 || p.rescuesUsed < 0) {
      coinIssues.push(p.id);
    }
  }
  makeCheck(
    checks,
    violations,
    'player_coins_non_negative',
    coinIssues.length === 0 && state.players.length > 0,
    coinIssues.length === 0 ? `checked ${state.players.length} seats` : `bad=${coinIssues.join(',')}`,
  );

  const computedStandings =
    state.standings.length === state.players.length
      ? state.standings
      : buildBauCuaStandings(state);
  const rank1 = computedStandings[0] ?? null;
  const winnerId = state.winnerId ?? rank1?.playerId ?? null;
  makeCheck(
    checks,
    violations,
    'winner_matches_rank1',
    Boolean(winnerId && rank1 && winnerId === rank1.playerId),
    `winner=${winnerId ?? 'null'} rank1=${rank1?.playerId ?? 'null'}`,
  );

  const localMatched = Boolean(
    opts.localActorId && state.players.some((p) => p.id === opts.localActorId),
  );
  makeCheck(
    checks,
    violations,
    'local_actor_bound',
    localMatched,
    localMatched ? `actor=${opts.localActorId}` : 'unmatched local actor',
  );

  const standings: VerifiedStanding[] = computedStandings.map((s) => ({
    playerId: s.playerId,
    displayName: s.displayName,
    rank: s.rank,
    outcome: s.rank === 1 ? 'win' : 'loss',
    score: s.finalCoins,
    eloDelta: s.eloDelta,
    isBot: s.isBot,
  }));

  const isDraw = !winnerId;
  const outcome: GameOutcome = isDraw
    ? 'draw'
    : localMatched && winnerId === opts.localActorId
      ? 'win'
      : 'loss';

  const durationSec = parseDurationSec(state.startedAt, state.finishedAt);
  const rankedEligible = opts.isOnline && violations.length === 0;
  const rankedIneligibleReason = !opts.isOnline
    ? 'offline_local_match'
    : violations.length > 0
      ? 'integrity_violation'
      : undefined;

  const digest = computeCanonicalDigest({
    gameSlug: 'baucua',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId,
    winnerTeam: null,
    isDraw,
    turns: state.history.length,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'baucua',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId,
    winnerTeam: null,
    isDraw,
    turns: state.history.length,
    durationSec,
    rankedEligible,
    ...(rankedIneligibleReason ? { rankedIneligibleReason } : {}),
    integrityPassed: violations.length === 0,
    verificationSource: 'local_verified',
    digest,
    verifiedAt: new Date().toISOString(),
    checks,
    violations,
    standings,
    localActorId: localMatched ? opts.localActorId : null,
    dedupeKey,
  };
}
