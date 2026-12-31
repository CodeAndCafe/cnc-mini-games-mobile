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
import { computeProsperityScore } from '../components/skygarden/skygardenEngine';
import {
  SKYGARDEN_MAX_POT_LEVEL,
  SKYGARDEN_NUM_TIERS,
  SKYGARDEN_TOTAL_PLOTS,
  isValidSkygardenMode,
  type SkygardenRoomState,
  type SkygardenState,
} from '../components/skygarden/skygardenTypes';

export function verifySkygardenResult(
  garden: SkygardenState,
  opts: {
    matchId: string;
    durationSec: number;
    localActorId: string | null;
    isOnline: boolean;
    roomState?: SkygardenRoomState | null;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    'skygarden',
    opts.matchId,
    opts.rematchKey ?? 0,
    String(garden.lastTickSec),
  );

  if (opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'skygarden',
      localActorId: opts.localActorId,
      dedupeKey,
    });
    if (srv) return srv;
  }

  const checks: VerificationCheck[] = [];
  const violations: string[] = [];

  makeCheck(checks, violations, 'mode_valid', isValidSkygardenMode(garden.mode), `mode=${garden.mode}`);
  makeCheck(
    checks,
    violations,
    'resources_non_negative',
    garden.gold >= 0 && garden.starDust >= 0 && garden.gems >= 0 && garden.xp >= 0,
    `gold=${garden.gold} dust=${garden.starDust} gems=${garden.gems}`,
  );
  makeCheck(
    checks,
    violations,
    'tiers_bounds',
    garden.unlockedTiers >= 1 && garden.unlockedTiers <= SKYGARDEN_NUM_TIERS,
    `tiers=${garden.unlockedTiers}/${SKYGARDEN_NUM_TIERS}`,
  );
  makeCheck(
    checks,
    violations,
    'plots_count',
    garden.plots.length === SKYGARDEN_TOTAL_PLOTS,
    `plots=${garden.plots.length}/${SKYGARDEN_TOTAL_PLOTS}`,
  );
  const badPot = garden.plots.find((pl) => pl.potLevel < 0 || pl.potLevel > SKYGARDEN_MAX_POT_LEVEL);
  makeCheck(
    checks,
    violations,
    'pot_levels_bounds',
    !badPot,
    badPot ? `plot=${badPot.plotIndex} lvl=${badPot.potLevel}` : 'all plots in [0..10]',
  );

  const recomputedProsperity = computeProsperityScore(garden);
  makeCheck(
    checks,
    violations,
    'prosperity_consistent',
    Math.abs(recomputedProsperity - garden.prosperityScore) <= 10,
    `state=${garden.prosperityScore} recomputed=${recomputedProsperity}`,
  );

  const room = opts.roomState;
  const standings: VerifiedStanding[] =
    room && room.finalStandings.length > 0
      ? room.finalStandings.map((s) => ({
          playerId: s.playerId,
          displayName: s.displayName,
          rank: s.placement,
          outcome:
            room.mode === 'coop_beanstalk'
              ? room.coopWon
                ? 'win'
                : 'loss'
              : s.placement === 1
                ? 'win'
                : 'loss',
          score: s.prosperityScore,
          eloDelta: s.eloDelta,
          isBot: s.isBot,
        }))
      : [
          {
            playerId: opts.localActorId || garden.ownerId,
            displayName: garden.ownerName,
            rank: 1,
            outcome: 'win',
            score: recomputedProsperity,
            eloDelta: 0,
            isBot: false,
          },
        ];

  const winnerId = room ? room.winnerId : opts.localActorId || garden.ownerId;
  const isDraw = Boolean(room && room.mode === 'harvest_festival' && !winnerId);
  const outcome: GameOutcome = isDraw
    ? 'draw'
    : room
      ? room.mode === 'coop_beanstalk'
        ? room.coopWon
          ? 'win'
          : 'loss'
        : winnerId === opts.localActorId
          ? 'win'
          : 'loss'
      : 'win';

  const rankedEligible = opts.isOnline && violations.length === 0;
  const digest = computeCanonicalDigest({
    gameSlug: 'skygarden',
    matchId: opts.matchId,
    mode: garden.mode,
    outcome,
    winnerId,
    winnerTeam: null,
    isDraw,
    turns: garden.actionSeq,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'skygarden',
    matchId: opts.matchId,
    mode: garden.mode,
    outcome,
    winnerId,
    winnerTeam: null,
    isDraw,
    turns: garden.actionSeq,
    durationSec: Math.max(1, Math.floor(opts.durationSec)),
    rankedEligible,
    ...(!opts.isOnline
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
    localActorId: opts.localActorId,
    dedupeKey,
  };
}
