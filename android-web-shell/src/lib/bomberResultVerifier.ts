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

export type BomberVerifiableMode = 'campaign' | 'survival' | 'ai_battle' | 'online_pvp';

export interface BomberVerifiablePlayer {
  id: string;
  displayName: string;
  isBot: boolean;
  alive: boolean;
  rank?: number;
  score: number;
  kills: number;
  monstersKilled: number;
  cratesBroken: number;
  powerupsCollected: number;
  eloDelta?: number;
}

export interface BomberVerifiableState {
  matchId: string;
  mode: BomberVerifiableMode;
  stage: number;
  phase: 'playing' | 'paused' | 'victory' | 'defeat' | 'draw' | 'finished';
  winnerId: string | null;
  isDraw: boolean;
  ticks: number;
  durationSec: number;
  bossKilled?: boolean;
  easterEggsFound?: string[];
  players: BomberVerifiablePlayer[];
  startedAt?: string | null;
  finishedAt?: string | null;
}

const VALID_BOMBER_MODES = new Set<string>(['campaign', 'survival', 'ai_battle', 'online_pvp']);
const MAX_STAGE_NUMBER = 11;

export function verifyBomberResult(
  state: BomberVerifiableState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    'bomber',
    state.matchId,
    opts.rematchKey ?? 0,
    state.finishedAt,
  );
  if (opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'bomber',
      localActorId: opts.localActorId,
      dedupeKey,
    });
    if (srv) return srv;
  }

  const checks: VerificationCheck[] = [];
  const violations: string[] = [];

  const phaseTerminal =
    state.phase === 'victory' ||
    state.phase === 'defeat' ||
    state.phase === 'draw' ||
    state.phase === 'finished';
  makeCheck(checks, violations, 'phase_terminal', phaseTerminal, `phase=${state.phase}`);

  makeCheck(
    checks,
    violations,
    'mode_valid',
    VALID_BOMBER_MODES.has(state.mode),
    `mode=${state.mode}`,
  );

  const stageValid =
    state.mode === 'campaign' || state.mode === 'survival'
      ? Number.isInteger(state.stage) && state.stage >= 1 && state.stage <= MAX_STAGE_NUMBER
      : Number.isInteger(state.stage) && state.stage >= 0 && state.stage <= MAX_STAGE_NUMBER;
  makeCheck(checks, violations, 'stage_bounds', stageValid, `stage=${state.stage}`);

  const statIssues: string[] = [];
  for (const p of state.players) {
    if (
      !Number.isFinite(p.score) ||
      p.score < 0 ||
      !Number.isFinite(p.kills) ||
      p.kills < 0 ||
      !Number.isFinite(p.monstersKilled) ||
      p.monstersKilled < 0 ||
      !Number.isFinite(p.cratesBroken) ||
      p.cratesBroken < 0 ||
      !Number.isFinite(p.powerupsCollected) ||
      p.powerupsCollected < 0
    ) {
      statIssues.push(p.id);
    }
  }
  makeCheck(
    checks,
    violations,
    'player_stats_non_negative',
    statIssues.length === 0 && state.players.length > 0,
    statIssues.length === 0
      ? `checked ${state.players.length} players`
      : `invalid stats: ${statIssues.join(',')}`,
  );

  const durationValid =
    Number.isFinite(state.durationSec) &&
    state.durationSec >= 0 &&
    Number.isFinite(state.ticks) &&
    state.ticks >= 0;
  makeCheck(
    checks,
    violations,
    'duration_non_negative',
    durationValid,
    `durationSec=${state.durationSec} ticks=${state.ticks}`,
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

  const isDraw = Boolean(state.isDraw || state.phase === 'draw');
  const winnerPlayer = state.winnerId
    ? state.players.find((p) => p.id === state.winnerId) ?? null
    : null;

  let winnerConsistent = true;
  if (isDraw) {
    winnerConsistent = !state.winnerId;
  } else if (state.mode === 'campaign' || state.mode === 'survival') {
    if (state.phase === 'victory') {
      winnerConsistent = Boolean(winnerPlayer && winnerPlayer.alive);
    } else if (state.phase === 'defeat') {
      winnerConsistent = !localPlayer || !localPlayer.alive || state.winnerId !== localPlayer.id;
    }
  } else {
    const alivePlayers = state.players.filter((p) => p.alive);
    winnerConsistent =
      alivePlayers.length <= 1 &&
      Boolean(winnerPlayer && winnerPlayer.alive);
  }
  makeCheck(
    checks,
    violations,
    'winner_consistency',
    winnerConsistent,
    `winnerId=${state.winnerId ?? 'null'} isDraw=${isDraw} phase=${state.phase}`,
  );

  const sortedPlayers = [...state.players].sort((a, b) => {
    const aWin = !isDraw && state.winnerId === a.id ? 1 : 0;
    const bWin = !isDraw && state.winnerId === b.id ? 1 : 0;
    if (aWin !== bWin) return bWin - aWin;
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (a.score !== b.score) return b.score - a.score;
    return b.kills + b.monstersKilled - (a.kills + a.monstersKilled);
  });

  const standings: VerifiedStanding[] = sortedPlayers.map((p, idx) => {
    const pOutcome: GameOutcome = isDraw
      ? 'draw'
      : state.winnerId === p.id
        ? 'win'
        : 'loss';
    const fallbackElo =
      pOutcome === 'draw'
        ? 0
        : pOutcome === 'win'
          ? state.mode === 'campaign'
            ? 14
            : 20
          : state.mode === 'campaign'
            ? 0
            : -10;
    return {
      playerId: p.id,
      displayName: p.displayName,
      rank: isDraw ? 1 : p.rank && p.rank > 0 ? p.rank : idx + 1,
      outcome: pOutcome,
      score: Math.max(0, Math.round(p.score)),
      eloDelta:
        typeof p.eloDelta === 'number' && Number.isFinite(p.eloDelta)
          ? Math.round(p.eloDelta)
          : fallbackElo,
      isBot: p.isBot,
    };
  });

  const outcome: GameOutcome = isDraw
    ? 'draw'
    : localPlayer && state.winnerId === localPlayer.id
      ? 'win'
      : 'loss';

  const rankedEligible = opts.isOnline && violations.length === 0;
  const rankedIneligibleReason = !opts.isOnline
    ? 'offline_local_match'
    : violations.length > 0
      ? 'integrity_violation'
      : undefined;

  const computedDuration =
    state.durationSec > 0
      ? Math.round(state.durationSec)
      : parseDurationSec(state.startedAt, state.finishedAt);

  const digest = computeCanonicalDigest({
    gameSlug: 'bomber',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId: isDraw ? null : state.winnerId,
    winnerTeam: null,
    isDraw,
    turns: Math.max(0, Math.round(state.ticks)),
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'bomber',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId: isDraw ? null : state.winnerId,
    winnerTeam: null,
    isDraw,
    turns: Math.max(0, Math.round(state.ticks)),
    durationSec: computedDuration,
    rankedEligible,
    ...(rankedIneligibleReason ? { rankedIneligibleReason } : {}),
    integrityPassed: violations.length === 0,
    verificationSource: 'local_verified',
    digest,
    verifiedAt: new Date().toISOString(),
    checks,
    violations,
    standings,
    localActorId: localPlayer?.id ?? null,
    dedupeKey,
  };
}
