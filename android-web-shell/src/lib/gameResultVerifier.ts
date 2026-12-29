import type { GunnyGameState } from '../components/gunny/gunnyTypes';
import type { KittensCard, KittensMatchState } from '../components/kittens/kittensTypes';
import type { MonopolyGameState } from '../components/monopoly/monopolyTypes';
import type { UnoCard, UnoMatchState } from '../components/uno/unoTypes';
import type { LocaleCode } from '../shell/shellTypes';
import {
  buildMatchDedupeKey,
  computeCanonicalDigest,
  generateFreshLocalMatchId,
  makeCheck,
  normalizeServerVerifiedResult,
  parseDurationSec,
  sha256Hex,
  type GameOutcome,
  type GameResultEnvelope,
  type MinigameSlug,
  type VerificationCheck,
  type VerificationSource,
  type VerifiedBadgeMeta,
  type VerifiedStanding,
} from './gameResultCore';

export {
  buildMatchDedupeKey,
  generateFreshLocalMatchId,
  normalizeServerVerifiedResult,
  sha256Hex,
  type GameOutcome,
  type GameResultEnvelope,
  type MinigameSlug,
  type VerificationCheck,
  type VerificationSource,
  type VerifiedBadgeMeta,
  type VerifiedStanding,
};

// ---------------------------------------------------------------------------
// 1. Monopoly Deterministic Verifier
// ---------------------------------------------------------------------------
export function verifyMonopolyResult(
  state: MonopolyGameState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    'monopoly',
    state.gameId,
    opts.rematchKey ?? 0,
    state.finishedAt,
  );
  if (opts.isOnline && opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'monopoly',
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
    'phase_game_over',
    state.phase === 'game_over',
    `phase=${state.phase}`,
  );

  const negativeCash = state.players.filter((p) => !Number.isFinite(p.cash) || p.cash < 0);
  makeCheck(
    checks,
    violations,
    'cash_non_negative',
    negativeCash.length === 0,
    negativeCash.length === 0 ? 'all players >= 0 cash' : `negative cash: ${negativeCash.map((p) => p.id).join(',')}`,
  );

  const badPositions = state.players.filter(
    (p) => !Number.isInteger(p.position) || p.position < 0 || p.position > 39,
  );
  makeCheck(
    checks,
    violations,
    'tile_positions_valid',
    badPositions.length === 0,
    badPositions.length === 0 ? 'all positions within 0..39' : `invalid positions: ${badPositions.map((p) => p.id).join(',')}`,
  );

  let builtHouses = 0;
  let builtHotels = 0;
  const playerIdSet = new Set(state.players.map((p) => p.id));
  const invalidOwners: string[] = [];
  for (const [k, prop] of Object.entries(state.properties ?? {})) {
    if (!prop) continue;
    if (prop.ownerId && !playerIdSet.has(prop.ownerId)) {
      invalidOwners.push(`${k}->${prop.ownerId}`);
    }
    if (prop.hotel) builtHotels += 1;
    else builtHouses += Math.max(0, prop.houses || 0);
  }
  const housesValid =
    builtHouses <= 32 &&
    state.bankHousesRemaining >= 0 &&
    builtHouses + state.bankHousesRemaining <= 32;
  const hotelsValid =
    builtHotels <= 12 &&
    state.bankHotelsRemaining >= 0 &&
    builtHotels + state.bankHotelsRemaining <= 12;
  makeCheck(
    checks,
    violations,
    'bank_building_caps',
    housesValid && hotelsValid,
    `houses=${builtHouses}+${state.bankHousesRemaining}/32 hotels=${builtHotels}+${state.bankHotelsRemaining}/12`,
  );
  makeCheck(
    checks,
    violations,
    'property_ownership_valid',
    invalidOwners.length === 0,
    invalidOwners.length === 0 ? 'all owners valid' : `unknown owners: ${invalidOwners.join(',')}`,
  );

  const rawStandings = Array.isArray(state.standings) ? state.standings : [];
  let rankMonotonic = rawStandings.length > 0;
  for (let i = 0; i < rawStandings.length; i += 1) {
    if (rawStandings[i].placement !== i + 1) {
      rankMonotonic = false;
      break;
    }
  }
  makeCheck(
    checks,
    violations,
    'standings_monotonic',
    rankMonotonic,
    `count=${rawStandings.length}`,
  );

  const topWinnerId = rawStandings[0]?.playerId ?? null;
  const winnerConsistent = Boolean(state.winnerId) && state.winnerId === topWinnerId;
  makeCheck(
    checks,
    violations,
    'winner_matches_rank1',
    winnerConsistent,
    `winnerId=${state.winnerId ?? 'null'} rank1=${topWinnerId ?? 'null'}`,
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

  const standings: VerifiedStanding[] = rawStandings.map((s) => ({
    playerId: s.playerId,
    displayName: s.displayName,
    rank: s.placement,
    outcome: s.playerId === state.winnerId ? 'win' : 'loss',
    score: Number.isFinite(s.score) ? s.score : 0,
    eloDelta: Number.isFinite(s.eloDelta) ? s.eloDelta : 0,
    isBot: s.playerType === 'bot',
  }));

  const isDraw = !state.winnerId;
  const outcome: GameOutcome = isDraw
    ? 'draw'
    : localMatched && state.winnerId === opts.localActorId
      ? 'win'
      : 'loss';

  const rankedEligible = opts.isOnline && state.ruleMode === 'official' && violations.length === 0;
  const rankedIneligibleReason = !opts.isOnline
    ? 'offline_local_match'
    : state.ruleMode !== 'official'
      ? 'house_rules_unranked'
      : violations.length > 0
        ? 'integrity_violation'
        : undefined;

  const digest = computeCanonicalDigest({
    gameSlug: 'monopoly',
    matchId: state.gameId,
    mode: state.mode,
    ruleMode: state.ruleMode,
    outcome,
    winnerId: state.winnerId,
    winnerTeam: null,
    isDraw,
    turns: state.turnNumber,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'monopoly',
    matchId: state.gameId,
    mode: state.mode,
    ruleMode: state.ruleMode,
    outcome,
    winnerId: state.winnerId,
    winnerTeam: null,
    isDraw,
    turns: state.turnNumber,
    durationSec: parseDurationSec(state.startedAt, state.finishedAt),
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

// ---------------------------------------------------------------------------
// 2. Gunny II Deterministic Verifier
// ---------------------------------------------------------------------------
export function verifyGunnyResult(
  state: GunnyGameState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const localActor = opts.localActorId
    ? state.actors.find((a) => a.id === opts.localActorId) ?? null
    : null;
  const dedupeKey = buildMatchDedupeKey('gunny', state.matchId, opts.rematchKey ?? 0);
  if (opts.isOnline && opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'gunny',
      localActorId: localActor?.id ?? opts.localActorId,
      localActorTeam: localActor?.team ?? null,
      dedupeKey,
    });
    if (srv) return srv;
  }

  const checks: VerificationCheck[] = [];
  const violations: string[] = [];

  makeCheck(
    checks,
    violations,
    'phase_finished',
    state.phase === 'finished',
    `phase=${state.phase}`,
  );

  const hpViolations: string[] = [];
  for (const a of state.actors) {
    if (!Number.isFinite(a.hp) || !Number.isFinite(a.maxHp) || a.maxHp <= 0 || a.hp < 0 || a.hp > a.maxHp) {
      hpViolations.push(`${a.id}(${a.hp}/${a.maxHp})`);
    }
    if (a.alive && a.hp <= 0) {
      hpViolations.push(`${a.id}:alive_with_0_hp`);
    }
    if (a.alive && a.koReason === 'abyss') {
      hpViolations.push(`${a.id}:alive_with_abyss_ko`);
    }
    if (!a.alive && a.hp > 0 && a.koReason !== 'abyss') {
      hpViolations.push(`${a.id}:dead_with_hp_no_abyss`);
    }
  }
  makeCheck(
    checks,
    violations,
    'actor_hp_and_ko_bounds',
    hpViolations.length === 0,
    hpViolations.length === 0 ? `checked ${state.actors.length} actors` : hpViolations.join(', '),
  );

  const team1Alive = state.actors.some((a) => a.team === 1 && a.alive);
  const team2Alive = state.actors.some((a) => a.team === 2 && a.alive);
  let teamConsistencyOk = false;
  if (state.winnerTeam === 1) teamConsistencyOk = !team2Alive && team1Alive;
  else if (state.winnerTeam === 2) teamConsistencyOk = !team1Alive && team2Alive;
  else teamConsistencyOk = !team1Alive && !team2Alive; // True Mutual-KO draw!
  makeCheck(
    checks,
    violations,
    'team_elimination_consistent',
    teamConsistencyOk,
    `winnerTeam=${state.winnerTeam ?? 'draw'} t1Alive=${team1Alive} t2Alive=${team2Alive}`,
  );

  const statViolations = state.actors.filter(
    (a) => a.damageDealt < 0 || a.kills < 0 || a.pitKos < 0 || !Number.isFinite(a.damageDealt),
  );
  makeCheck(
    checks,
    violations,
    'combat_stats_non_negative',
    statViolations.length === 0,
    statViolations.length === 0 ? 'all combat stats >= 0' : `bad stats: ${statViolations.map((a) => a.id).join(',')}`,
  );

  const localMatched = Boolean(localActor);
  makeCheck(
    checks,
    violations,
    'local_actor_bound',
    localMatched,
    localMatched ? `actor=${localActor!.id}` : 'unmatched local actor',
  );

  const isDraw = state.winnerTeam === null;
  const outcome: GameOutcome = isDraw
    ? 'draw'
    : localActor && state.winnerTeam === localActor.team
      ? 'win'
      : 'loss';

  const rankedActors = [...state.actors]
    .filter((a) => a.kind !== 'minion')
    .sort((a, b) => {
      const aWon = state.winnerTeam !== null && a.team === state.winnerTeam ? 1 : 0;
      const bWon = state.winnerTeam !== null && b.team === state.winnerTeam ? 1 : 0;
      if (aWon !== bWon) return bWon - aWon;
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return b.damageDealt - a.damageDealt;
    });

  const standings: VerifiedStanding[] = rankedActors.map((a, idx) => {
    const actorOutcome: GameOutcome = isDraw
      ? 'draw'
      : state.winnerTeam === a.team
        ? 'win'
        : 'loss';
    const score =
      (actorOutcome === 'win' ? 1200 : actorOutcome === 'draw' ? 500 : 250) +
      Math.round(a.damageDealt * 0.5) +
      a.pitKos * 250 +
      (state.bossCleared && actorOutcome === 'win' ? 600 : 0);
    const eloDelta =
      actorOutcome === 'draw'
        ? 0
        : actorOutcome === 'win'
          ? state.mode === 'boss_raid'
            ? 24
            : 18
          : -10;
    return {
      playerId: a.id,
      displayName: a.name,
      rank: isDraw ? 1 : idx + 1,
      outcome: actorOutcome,
      score,
      eloDelta,
      isBot: a.kind !== 'player',
    };
  });

  const winnerId = isDraw ? null : standings[0]?.playerId ?? null;
  const rankedEligible = opts.isOnline && violations.length === 0;
  const rankedIneligibleReason = !opts.isOnline
    ? 'offline_local_match'
    : violations.length > 0
      ? 'integrity_violation'
      : undefined;

  const digest = computeCanonicalDigest({
    gameSlug: 'gunny',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId,
    winnerTeam: state.winnerTeam,
    isDraw,
    turns: state.turnNumber,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'gunny',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId,
    winnerTeam: state.winnerTeam,
    isDraw,
    turns: state.turnNumber,
    durationSec: 0,
    rankedEligible,
    ...(rankedIneligibleReason ? { rankedIneligibleReason } : {}),
    integrityPassed: violations.length === 0,
    verificationSource: 'local_verified',
    digest,
    verifiedAt: new Date().toISOString(),
    checks,
    violations,
    standings,
    localActorId: localActor?.id ?? null,
    dedupeKey,
  };
}

// ---------------------------------------------------------------------------
// 3. UNO HD Deterministic Verifier
// ---------------------------------------------------------------------------
export function verifyUnoResult(
  state: UnoMatchState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey(
    'uno',
    state.matchId,
    opts.rematchKey ?? 0,
    state.finishedAt,
  );
  if (opts.isOnline && opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'uno',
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
    'phase_match_over',
    state.phase === 'match_over',
    `phase=${state.phase}`,
  );

  const expectedDeckSize = state.mode === 'no_mercy' ? 168 : 108;
  const isViewerProjected =
    opts.isOnline &&
    state.drawPile.length === 0 &&
    state.drawPileCount > 0;

  if (!isViewerProjected) {
    const allCards: UnoCard[] = [...state.drawPile, ...state.discardPile];
    for (const p of state.players) {
      allCards.push(...p.hand);
    }
    const uniqueIds = new Set(allCards.map((c) => c.id));
    const countOk = allCards.length === expectedDeckSize && uniqueIds.size === expectedDeckSize;
    makeCheck(
      checks,
      violations,
      'uno_card_conservation',
      countOk,
      `total=${allCards.length} unique=${uniqueIds.size} expected=${expectedDeckSize}`,
    );
  } else {
    const totalCountByMeta =
      state.drawPileCount +
      state.discardCount +
      state.players.reduce((sum, p) => sum + Math.max(0, p.cardCount), 0);
    makeCheck(
      checks,
      violations,
      'uno_card_count_conservation',
      totalCountByMeta === expectedDeckSize,
      `projectedTotal=${totalCountByMeta} expected=${expectedDeckSize}`,
    );
  }

  const rank1 = state.standings[0] ?? null;
  const winnerMatches = Boolean(state.matchWinnerId) && state.matchWinnerId === rank1?.playerId;
  makeCheck(
    checks,
    violations,
    'winner_matches_rank1',
    winnerMatches,
    `matchWinnerId=${state.matchWinnerId ?? 'null'} rank1=${rank1?.playerId ?? 'null'}`,
  );

  const winnerPlayer = state.players.find((p) => p.id === state.matchWinnerId) ?? null;
  const alivePlayers = state.players.filter((p) => !p.eliminated);
  const validWinCondition = Boolean(
    winnerPlayer &&
      (winnerPlayer.cardCount === 0 ||
        alivePlayers.length <= 1 ||
        state.roundWinReason === 'stalemate' ||
        (state.rules.targetScore > 0 && winnerPlayer.score >= state.rules.targetScore)),
  );
  makeCheck(
    checks,
    violations,
    'valid_win_condition',
    validWinCondition,
    `winnerCards=${winnerPlayer?.cardCount ?? -1} alive=${alivePlayers.length} reason=${state.roundWinReason ?? 'none'}`,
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

  const standings: VerifiedStanding[] = state.standings.map((s) => ({
    playerId: s.playerId,
    displayName: s.displayName,
    rank: s.rank,
    outcome: s.playerId === state.matchWinnerId ? 'win' : 'loss',
    score: Number.isFinite(s.score) ? s.score : 0,
    eloDelta:
      typeof s.eloDelta === 'number' && Number.isFinite(s.eloDelta)
        ? s.eloDelta
        : s.playerId === state.matchWinnerId
          ? 18
          : -8,
    isBot: s.isAi,
  }));

  const isDraw = !state.matchWinnerId;
  const outcome: GameOutcome = isDraw
    ? 'draw'
    : localMatched && state.matchWinnerId === opts.localActorId
      ? 'win'
      : 'loss';

  const rankedEligible = opts.isOnline && violations.length === 0;
  const rankedIneligibleReason = !opts.isOnline
    ? 'offline_local_match'
    : violations.length > 0
      ? 'integrity_violation'
      : undefined;

  const digest = computeCanonicalDigest({
    gameSlug: 'uno',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId: state.matchWinnerId,
    winnerTeam: null,
    isDraw,
    turns: state.turnNumber,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'uno',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId: state.matchWinnerId,
    winnerTeam: null,
    isDraw,
    turns: state.turnNumber,
    durationSec: parseDurationSec(state.startedAt, state.finishedAt),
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

// ---------------------------------------------------------------------------
// 4. Exploding Kittens HD Deterministic Verifier
// ---------------------------------------------------------------------------
export function verifyKittensResult(
  state: KittensMatchState,
  opts: {
    localActorId: string | null;
    isOnline: boolean;
    rematchKey?: number;
    serverVerifiedResult?: unknown;
  },
): GameResultEnvelope {
  const dedupeKey = buildMatchDedupeKey('kittens', state.matchId, opts.rematchKey ?? 0);
  if (opts.isOnline && opts.serverVerifiedResult) {
    const srv = normalizeServerVerifiedResult(opts.serverVerifiedResult, {
      expectedGameSlug: 'kittens',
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
    'phase_match_over',
    state.phase === 'match_over',
    `phase=${state.phase}`,
  );

  const expectedDeckSize = state.totalDeckSize > 0
    ? state.totalDeckSize
    : state.mode === 'chaos'
      ? 89
      : state.mode === 'imploding'
        ? 75
        : 56;
  const isViewerProjected =
    opts.isOnline &&
    state.drawPile.length === 0 &&
    state.drawPileCount > 0;

  if (!isViewerProjected) {
    const allCards: KittensCard[] = [...state.drawPile, ...state.discardPile];
    if (state.pendingBombCard) allCards.push(state.pendingBombCard);
    if (state.pendingBuryCard) allCards.push(state.pendingBuryCard);
    for (const p of state.players) {
      allCards.push(...p.hand);
    }
    const uniqueIds = new Set(allCards.map((c) => c.id));
    const countOk = allCards.length === expectedDeckSize && uniqueIds.size === expectedDeckSize;
    makeCheck(
      checks,
      violations,
      'kittens_card_conservation',
      countOk,
      `total=${allCards.length} unique=${uniqueIds.size} expected=${expectedDeckSize}`,
    );
  } else {
    const pendingExtras = (state.pendingBombCard ? 1 : 0) + (state.pendingBuryCard ? 1 : 0);
    const totalCountByMeta =
      state.drawPileCount +
      state.discardCount +
      pendingExtras +
      state.players.reduce((sum, p) => sum + Math.max(0, p.cardCount), 0);
    makeCheck(
      checks,
      violations,
      'kittens_card_count_conservation',
      totalCountByMeta === expectedDeckSize,
      `projectedTotal=${totalCountByMeta} expected=${expectedDeckSize}`,
    );
  }

  const alivePlayers = state.players.filter((p) => p.alive && !p.eliminated);
  makeCheck(
    checks,
    violations,
    'survivor_count_valid',
    alivePlayers.length <= 1,
    `aliveCount=${alivePlayers.length}`,
  );

  const rank1 = state.standings[0] ?? null;
  const winnerAlive =
    !state.winnerId ||
    alivePlayers.some((p) => p.id === state.winnerId);
  const winnerConsistent =
    Boolean(state.winnerId) &&
    state.winnerId === rank1?.playerId &&
    winnerAlive;
  makeCheck(
    checks,
    violations,
    'winner_matches_survivor_rank1',
    winnerConsistent,
    `winnerId=${state.winnerId ?? 'null'} rank1=${rank1?.playerId ?? 'null'} alive=${winnerAlive}`,
  );

  const badStats = state.players.filter(
    (p) => p.defusesUsed < 0 || p.nopesPlayed < 0 || p.combosPlayed < 0 || p.cardsDrawn < 0,
  );
  makeCheck(
    checks,
    violations,
    'player_stats_non_negative',
    badStats.length === 0,
    badStats.length === 0 ? 'all stats >= 0' : `negative stats: ${badStats.map((p) => p.id).join(',')}`,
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

  const standings: VerifiedStanding[] = state.standings.map((s) => ({
    playerId: s.playerId,
    displayName: s.displayName,
    rank: s.rank || s.finalRank,
    outcome: s.playerId === state.winnerId ? 'win' : 'loss',
    score: s.survived ? 1000 + s.defusesUsed * 150 + s.nopesPlayed * 80 : s.defusesUsed * 100,
    eloDelta: Number.isFinite(s.eloDelta) ? s.eloDelta : s.survived ? 18 : -8,
    isBot: s.isAi,
  }));

  const isDraw = !state.winnerId && alivePlayers.length === 0;
  const outcome: GameOutcome = isDraw
    ? 'draw'
    : localMatched && state.winnerId === opts.localActorId
      ? 'win'
      : 'loss';

  const rankedEligible = opts.isOnline && violations.length === 0;
  const rankedIneligibleReason = !opts.isOnline
    ? 'offline_local_match'
    : violations.length > 0
      ? 'integrity_violation'
      : undefined;

  const digest = computeCanonicalDigest({
    gameSlug: 'kittens',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId: state.winnerId,
    winnerTeam: null,
    isDraw,
    turns: state.turnNumber,
    standings,
  });

  return {
    schemaVersion: 1,
    gameSlug: 'kittens',
    matchId: state.matchId,
    mode: state.mode,
    outcome,
    winnerId: state.winnerId,
    winnerTeam: null,
    isDraw,
    turns: state.turnNumber,
    durationSec: 0,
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

// ---------------------------------------------------------------------------
// Localized Verification Badge helper for End Modals
// ---------------------------------------------------------------------------
export function resolveVerifiedBadgeMeta(
  envelope: GameResultEnvelope | null | undefined,
  locale: LocaleCode,
): VerifiedBadgeMeta | null {
  if (!envelope) return null;
  const shortDigest = envelope.digest.slice(0, 8).toUpperCase();
  if (!envelope.integrityPassed) {
    return {
      tone: 'warning',
      shortDigest,
      label:
        locale === 'vi'
          ? 'Cảnh báo xác thực'
          : locale === 'ja'
            ? '検証警告'
            : 'Verification Warning',
      detail:
        locale === 'vi'
          ? `${envelope.violations.length} lỗi toàn vẹn`
          : locale === 'ja'
            ? `整合性警告 (${envelope.violations.length})`
            : `${envelope.violations.length} integrity check(s) failed`,
    };
  }
  if (envelope.verificationSource === 'server_verified') {
    return {
      tone: 'server',
      shortDigest,
      label:
        locale === 'vi'
          ? 'Máy chủ đã xác thực'
          : locale === 'ja'
            ? 'サーバー検証済み'
            : 'Server Verified',
      detail: envelope.rankedEligible
        ? locale === 'vi'
          ? `Xếp hạng ELO · #${shortDigest}`
          : locale === 'ja'
            ? `ランク反映 · #${shortDigest}`
            : `Ranked · #${shortDigest}`
        : locale === 'vi'
          ? `Không xếp hạng · #${shortDigest}`
          : locale === 'ja'
            ? `アンランク · #${shortDigest}`
            : `Unranked · #${shortDigest}`,
    };
  }
  return {
    tone: 'local',
    shortDigest,
    label:
      locale === 'vi'
        ? 'Đã xác thực cục bộ'
        : locale === 'ja'
          ? 'ローカル検証済み'
          : 'Local Verified',
    detail:
      locale === 'vi'
        ? `Chơi offline · #${shortDigest}`
        : locale === 'ja'
          ? `オフライン · #${shortDigest}`
          : `Offline match · #${shortDigest}`,
  };
}
