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

export type LudoVerifiableMode = 'classic_vn' | 'turbo_arcade';

export interface LudoVerifiablePlayer {
  id: string;
  displayName: string;
  seatColor: 'red' | 'yellow' | 'green' | 'blue';
  isBot: boolean;
  rank?: number;
  horsesFinished: number;
  captures: number;
  timesCaptured?: number;
  doubleRolls?: number;
  score: number;
  eloDelta?: number;
}

export interface LudoVerifiableState {
  matchId: string;
  mode: LudoVerifiableMode;
  boardTheme?: string;
  phase: 'rolling' | 'selecting' | 'animating' | 'finished';
  winnerId: string | null;
  isDraw?: boolean;
  turns: number;
  totalCaptures?: number;
  durationSec: number;
  players: LudoVerifiablePlayer[];
  startedAt?: string | null;
  finishedAt?: string | null;
}

const VALID_LUDO_MODES = new Set<string>(['classic_vn', 'turbo_arcade']);

export function verifyLudoResult(
  state: LudoVerifiableState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    'ludo',
    state.matchId,
    opts.rematchKey ?? 0,
    state.finishedAt,
  );

  if (opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'ludo',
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
    VALID_LUDO_MODES.has(state.mode),
    `mode=${state.mode}`,
  );

  makeCheck(
    checks,
    violations,
    'player_count_bounds',
    state.players.length >= 2 && state.players.length <= 4,
    `players=${state.players.length}`,
  );

  const statIssues: string[] = [];
  for (const p of state.players) {
    if (
      !Number.isInteger(p.horsesFinished) ||
      p.horsesFinished < 0 ||
      p.horsesFinished > 4 ||
      !Number.isFinite(p.captures) ||
      p.captures < 0 ||
      !Number.isFinite(p.score) ||
      p.score < 0
    ) {
      statIssues.push(p.id);
    }
  }
  makeCheck(
    checks,
    violations,
    'player_stats_bounds',
    statIssues.length === 0 && state.players.length > 0,
    statIssues.length === 0
      ? `checked ${state.players.length} players`
      : `invalid stats: ${statIssues.join(',')}`,
  );

  const durationValid =
    Number.isFinite(state.durationSec) &&
    state.durationSec >= 0 &&
    Number.isFinite(state.turns) &&
    state.turns >= 0;
  makeCheck(
    checks,
    violations,
    'duration_and_turns_non_negative',
    durationValid,
    `durationSec=${state.durationSec} turns=${state.turns}`,
  );

  const localPlayer = opts.localActorId
    ? state.players.find((p) => p.id === opts.localActorId) ?? null
    : null;
  makeCheck(
    checks,
    violations,
    'local_actor_bound',
    Boolean(localPlayer),
    localPlayer ? `actor=${localPlayer.id}` : 'unmatched local actor',
  );

  const isDraw = Boolean(state.isDraw);
  const winnerPlayer = state.winnerId
    ? state.players.find((p) => p.id === state.winnerId) ?? null
    : null;

  let winnerConsistent = true;
  if (isDraw) {
    winnerConsistent = !state.winnerId;
  } else {
    winnerConsistent =
      Boolean(winnerPlayer) &&
      state.players.every(
        (p) => p.id === winnerPlayer!.id || p.horsesFinished <= winnerPlayer!.horsesFinished,
      );
  }
  makeCheck(
    checks,
    violations,
    'winner_consistent',
    winnerConsistent,
    isDraw
      ? 'draw'
      : winnerPlayer
        ? `winner=${winnerPlayer.id} finished=${winnerPlayer.horsesFinished}`
        : 'missing or inconsistent winner',
  );

  const sorted = [...state.players].sort((a, b) => {
    if (!isDraw) {
      if (a.id === state.winnerId && b.id !== state.winnerId) return -1;
      if (b.id === state.winnerId && a.id !== state.winnerId) return 1;
    }
    if (
      typeof a.rank === 'number' &&
      typeof b.rank === 'number' &&
      a.rank > 0 &&
      b.rank > 0 &&
      a.rank !== b.rank
    ) {
      return a.rank - b.rank;
    }
    if (a.horsesFinished !== b.horsesFinished) return b.horsesFinished - a.horsesFinished;
    if (a.captures !== b.captures) return b.captures - a.captures;
    if (a.score !== b.score) return b.score - a.score;
    return a.id.localeCompare(b.id);
  });

  const standings: VerifiedStanding[] = sorted.map((p, idx) => {
    const rank = typeof p.rank === 'number' && p.rank > 0 ? p.rank : idx + 1;
    const pOutcome: GameOutcome = isDraw
      ? 'draw'
      : state.winnerId
        ? p.id === state.winnerId
          ? 'win'
          : 'loss'
        : rank === 1
          ? 'win'
          : 'loss';
    return {
      playerId: p.id,
      displayName: p.displayName,
      rank,
      outcome: pOutcome,
      score: Math.max(0, Math.round(p.score)),
      eloDelta: typeof p.eloDelta === 'number' && Number.isFinite(p.eloDelta) ? Math.round(p.eloDelta) : 0,
      isBot: Boolean(p.isBot),
    };
  });

  let outcome: GameOutcome = 'loss';
  if (isDraw) {
    outcome = 'draw';
  } else if (localPlayer) {
    const myStanding = standings.find((s) => s.playerId === localPlayer.id);
    outcome = myStanding?.outcome ?? (state.winnerId === localPlayer.id ? 'win' : 'loss');
  }

  const integrityPassed = violations.length === 0;
  const durationSec = Math.max(
    0,
    Math.round(
      state.durationSec > 0
        ? state.durationSec
        : parseDurationSec(state.startedAt, state.finishedAt),
    ),
  );
  const turns = Math.max(0, Math.round(state.turns));
  const humanCount = state.players.filter((p) => !p.isBot).length;
  const rankedEligible = opts.isOnline && integrityPassed && humanCount >= 2;

  const digest = computeCanonicalDigest({
    gameSlug: 'ludo',
    matchId: state.matchId,
    mode: opts.isOnline ? 'online' : 'local',
    ruleMode: state.mode,
    outcome,
    winnerId: isDraw ? null : state.winnerId,
    winnerTeam: null,
    isDraw,
    turns,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'ludo',
    matchId: state.matchId,
    mode: opts.isOnline ? 'online' : 'local',
    ruleMode: state.mode,
    outcome,
    winnerId: state.winnerId,
    winnerTeam: null,
    isDraw,
    turns,
    durationSec,
    rankedEligible,
    ...(!rankedEligible
      ? {
          rankedIneligibleReason: !opts.isOnline
            ? 'offline_local_match'
            : !integrityPassed
              ? 'integrity_check_failed'
              : 'insufficient_human_players',
        }
      : {}),
    integrityPassed,
    verificationSource: 'local_verified',
    digest,
    verifiedAt: state.finishedAt || new Date().toISOString(),
    checks,
    violations,
    standings,
    localActorId: opts.localActorId,
    dedupeKey,
  };
}
