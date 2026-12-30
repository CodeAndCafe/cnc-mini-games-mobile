import { generateFreshLocalMatchId, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import {
  BAUCUA_BOT_NAMES,
  BAUCUA_CHIPS,
  BAUCUA_FACES,
  BAUCUA_MODE_CONFIGS,
  clampBauCuaPlayerCount,
  createEmptyBets,
  createInitialCharms,
  type BauCuaActionPayload,
  type BauCuaCharmId,
  type BauCuaEventId,
  type BauCuaFace,
  type BauCuaGameState,
  type BauCuaMode,
  type BauCuaOverlayConfig,
  type BauCuaOverlayScoreReport,
  type BauCuaPlayerSettlement,
  type BauCuaPlayerState,
  type BauCuaStanding,
} from './baucuaTypes';

export function nextBauCuaRng(state: number): { value: number; rngState: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  return { value, rngState: next };
}

function pickRandomFace(rngState: number): { face: BauCuaFace; rngState: number } {
  const step = nextBauCuaRng(rngState);
  const idx = Math.floor(step.value * BAUCUA_FACES.length) % BAUCUA_FACES.length;
  return { face: BAUCUA_FACES[idx], rngState: step.rngState };
}

export function getBauCuaRoundEvent(
  mode: BauCuaMode,
  round: number,
  totalRounds: number,
): BauCuaEventId {
  const cfg = BAUCUA_MODE_CONFIGS[mode];
  if (!cfg.events) return 'none';
  if (round === totalRounds) return 'super_finale';
  if (round === 3 || round === 9) return 'red_envelope_rain';
  if (round === 6) return 'golden_die';
  return 'none';
}

export function getBauCuaRoundMaxBet(
  mode: BauCuaMode,
  round: number,
  totalRounds: number,
): number {
  const cfg = BAUCUA_MODE_CONFIGS[mode];
  const evt = getBauCuaRoundEvent(mode, round, totalRounds);
  return evt === 'super_finale' ? cfg.maxBetPerRound * 2 : cfg.maxBetPerRound;
}

export function getTotalBetsForPlayer(bets: Record<BauCuaFace, number>): number {
  let sum = 0;
  for (const face of BAUCUA_FACES) {
    sum += Math.max(0, Math.floor(bets[face] || 0));
  }
  return sum;
}

export function getHotStreakRate(streak: number): number {
  if (streak >= 4) return 0.35;
  if (streak === 3) return 0.2;
  if (streak === 2) return 0.1;
  return 0;
}

function cloneBauCuaState(state: BauCuaGameState): BauCuaGameState {
  return {
    ...state,
    dice: [...state.dice] as [BauCuaFace, BauCuaFace, BauCuaFace],
    players: state.players.map((p) => ({
      ...p,
      bets: { ...p.bets },
      lastBets: { ...p.lastBets },
      charmsRemaining: { ...p.charmsRemaining },
    })),
    history: state.history.map((h) => ({
      ...h,
      dice: [...h.dice] as [BauCuaFace, BauCuaFace, BauCuaFace],
      settlements: h.settlements.map((s) => ({ ...s })),
    })),
    standings: state.standings.map((s) => ({ ...s })),
  };
}

export function createLocalBauCuaMatch(
  config: BauCuaOverlayConfig,
  seed?: number,
): BauCuaGameState {
  const modeCfg = BAUCUA_MODE_CONFIGS[config.mode];
  const playerCount = clampBauCuaPlayerCount(config.maxPlayers);
  const initialSeed =
    seed !== undefined
      ? seed >>> 0 || 1
      : (((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1);

  const humanId = config.myPlayerId?.trim() || config.playerId.trim() || 'baucua-self';
  const players: BauCuaPlayerState[] = [
    {
      id: humanId,
      seatIndex: 0,
      playerType: config.playerType,
      playerId: humanId,
      displayName: config.playerName.trim() || 'Khách Chơi Tết',
      isAi: false,
      coins: modeCfg.startingCoins,
      startingCoins: modeCfg.startingCoins,
      bets: createEmptyBets(),
      lastBets: createEmptyBets(),
      locked: false,
      activeCharm: null,
      charmFace: null,
      charmsRemaining: createInitialCharms(modeCfg.charms),
      roundStreak: 0,
      bestStreak: 0,
      roundsWon: 0,
      tripleHits: 0,
      jackpotsWon: 0,
      dealerWins: 0,
      rescuesUsed: 0,
      lastRoundDelta: 0,
      isHost: true,
      connected: true,
    },
  ];

  for (let i = 1; i < playerCount; i += 1) {
    players.push({
      id: `bot_${i}`,
      seatIndex: i,
      playerType: 'bot',
      playerId: null,
      displayName: BAUCUA_BOT_NAMES[(i - 1) % BAUCUA_BOT_NAMES.length],
      isAi: true,
      aiDifficulty: config.aiDifficulty,
      coins: modeCfg.startingCoins,
      startingCoins: modeCfg.startingCoins,
      bets: createEmptyBets(),
      lastBets: createEmptyBets(),
      locked: false,
      activeCharm: null,
      charmFace: null,
      charmsRemaining: createInitialCharms(modeCfg.charms),
      roundStreak: 0,
      bestStreak: 0,
      roundsWon: 0,
      tripleHits: 0,
      jackpotsWon: 0,
      dealerWins: 0,
      rescuesUsed: 0,
      lastRoundDelta: 0,
      isHost: false,
      connected: true,
    });
  }

  let rngState = initialSeed;
  let luckyMascot: BauCuaFace | null = null;
  if (modeCfg.luckyMascot) {
    const picked = pickRandomFace(rngState);
    luckyMascot = picked.face;
    rngState = picked.rngState;
  }

  const event = getBauCuaRoundEvent(config.mode, 1, modeCfg.totalRounds);
  const roundMaxBet = getBauCuaRoundMaxBet(config.mode, 1, modeCfg.totalRounds);

  return {
    matchId: generateFreshLocalMatchId('baucua-local'),
    mode: config.mode,
    phase: 'betting',
    round: 1,
    totalRounds: modeCfg.totalRounds,
    startingCoins: modeCfg.startingCoins,
    minBet: modeCfg.minBet,
    maxBetPerRound: modeCfg.maxBetPerRound,
    roundMaxBet,
    dealerSeatIndex: modeCfg.rotatingDealer ? 0 : null,
    luckyMascot,
    event,
    jackpotPot: modeCfg.jackpot ? modeCfg.startPot : 0,
    dice: ['bau', 'cua', 'tom'],
    isTriple: false,
    players,
    history: [],
    standings: [],
    winnerId: null,
    rngState,
    startedAt: new Date().toISOString(),
    finishedAt: null,
  };
}

function isPlayerDealer(state: BauCuaGameState, seatIndex: number): boolean {
  return state.dealerSeatIndex !== null && state.dealerSeatIndex === seatIndex;
}

export function applyBauCuaBet(
  prev: BauCuaGameState,
  actorId: string,
  face: BauCuaFace,
  rawAmount: number,
): BauCuaGameState {
  if (prev.phase !== 'betting') return prev;
  const amount = Math.floor(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) return prev;
  const next = cloneBauCuaState(prev);
  const player = next.players.find((p) => p.id === actorId);
  if (!player || player.locked || isPlayerDealer(next, player.seatIndex)) return prev;

  const currentTotal = getTotalBetsForPlayer(player.bets);
  const remainingCap = Math.max(0, next.roundMaxBet - currentTotal);
  const affordable = Math.min(player.coins, remainingCap);
  const actual = Math.min(amount, affordable);
  if (actual <= 0) return prev;

  player.coins -= actual;
  player.bets[face] += actual;
  return next;
}

export function applyBauCuaClearBets(prev: BauCuaGameState, actorId: string): BauCuaGameState {
  if (prev.phase !== 'betting') return prev;
  const next = cloneBauCuaState(prev);
  const player = next.players.find((p) => p.id === actorId);
  if (!player || player.locked || isPlayerDealer(next, player.seatIndex)) return prev;

  const refund = getTotalBetsForPlayer(player.bets);
  if (refund <= 0) return prev;
  player.coins += refund;
  player.bets = createEmptyBets();
  return next;
}

export function applyBauCuaRepeatBets(prev: BauCuaGameState, actorId: string): BauCuaGameState {
  if (prev.phase !== 'betting') return prev;
  const next = cloneBauCuaState(prev);
  const player = next.players.find((p) => p.id === actorId);
  if (!player || player.locked || isPlayerDealer(next, player.seatIndex)) return prev;

  const lastTotal = getTotalBetsForPlayer(player.lastBets);
  if (lastTotal <= 0) return prev;

  // Refund current bets first before reapplying previous round bets cleanly.
  player.coins += getTotalBetsForPlayer(player.bets);
  player.bets = createEmptyBets();

  let spent = 0;
  for (const face of BAUCUA_FACES) {
    const wanted = player.lastBets[face];
    if (wanted <= 0) continue;
    const avail = Math.min(player.coins, Math.max(0, next.roundMaxBet - spent));
    const actual = Math.min(wanted, avail);
    if (actual > 0) {
      player.coins -= actual;
      player.bets[face] = actual;
      spent += actual;
    }
  }
  return next;
}

export function applyBauCuaAllIn(
  prev: BauCuaGameState,
  actorId: string,
  face: BauCuaFace,
): BauCuaGameState {
  if (prev.phase !== 'betting') return prev;
  const player = prev.players.find((p) => p.id === actorId);
  if (!player || player.locked || isPlayerDealer(prev, player.seatIndex)) return prev;
  const currentTotal = getTotalBetsForPlayer(player.bets);
  const amount = Math.min(player.coins, Math.max(0, prev.roundMaxBet - currentTotal));
  if (amount <= 0) return prev;
  return applyBauCuaBet(prev, actorId, face, amount);
}

export function applyBauCuaUseCharm(
  prev: BauCuaGameState,
  actorId: string,
  charm: BauCuaCharmId,
  face?: BauCuaFace,
): BauCuaGameState {
  if (prev.phase !== 'betting') return prev;
  const cfg = BAUCUA_MODE_CONFIGS[prev.mode];
  if (!cfg.charms) return prev;
  const next = cloneBauCuaState(prev);
  const player = next.players.find((p) => p.id === actorId);
  if (!player || player.locked || isPlayerDealer(next, player.seatIndex)) return prev;
  if (player.activeCharm !== null) return prev;
  if ((player.charmsRemaining[charm] ?? 0) <= 0) return prev;
  if (charm === 'lucky_charm' && !face) return prev;

  player.charmsRemaining[charm] -= 1;
  player.activeCharm = charm;
  player.charmFace = charm === 'lucky_charm' ? (face ?? null) : null;
  return next;
}

function runAiBetsInPlace(state: BauCuaGameState): void {
  const modeCfg = BAUCUA_MODE_CONFIGS[state.mode];
  let rng = state.rngState;
  const hotStats = computeBauCuaHotColdStats(state.history);
  const hottestFace = hotStats.hottestFace ?? state.luckyMascot ?? 'bau';

  for (const bot of state.players) {
    if (!bot.isAi || bot.locked || isPlayerDealer(state, bot.seatIndex)) continue;
    if (bot.coins < state.minBet) {
      bot.locked = true;
      continue;
    }

    const styleIdx = bot.seatIndex % 4;
    const step1 = nextBauCuaRng(rng);
    rng = step1.rngState;
    const maxBudget = Math.min(bot.coins, state.roundMaxBet);
    const targetFrac =
      bot.aiDifficulty === 'hard'
        ? 0.45 + step1.value * 0.35
        : bot.aiDifficulty === 'easy'
          ? 0.25 + step1.value * 0.3
          : 0.35 + step1.value * 0.35;
    let budget = Math.max(
      state.minBet,
      Math.min(maxBudget, Math.floor((maxBudget * targetFrac) / 50) * 50),
    );

    const picks: BauCuaFace[] = [];
    if (styleIdx === 0 && state.luckyMascot) {
      picks.push(state.luckyMascot);
    } else if (styleIdx === 1) {
      picks.push(hottestFace);
    }
    const desiredCount = styleIdx === 2 ? 3 : styleIdx === 3 ? 1 : 2;
    while (picks.length < desiredCount) {
      const fStep = pickRandomFace(rng);
      rng = fStep.rngState;
      if (!picks.includes(fStep.face)) picks.push(fStep.face);
    }

    let placed = 0;
    let guard = 0;
    while (budget >= state.minBet && guard < 12) {
      guard += 1;
      const targetFace = picks[guard % picks.length];
      const chipIdx = Math.min(
        BAUCUA_CHIPS.length - 1,
        Math.floor(nextBauCuaRng(rng).value * BAUCUA_CHIPS.length),
      );
      rng = nextBauCuaRng(rng).rngState;
      let chip: number = BAUCUA_CHIPS[chipIdx];
      if (chip > budget) chip = state.minBet;
      if (placed + chip > state.roundMaxBet || chip > bot.coins) break;
      bot.coins -= chip;
      bot.bets[targetFace] += chip;
      budget -= chip;
      placed += chip;
    }

    // AI charm usage in Festival Chaos / Dealer Duel
    if (modeCfg.charms && bot.activeCharm === null && placed > 0) {
      const cStep = nextBauCuaRng(rng);
      rng = cStep.rngState;
      const isLateRound = state.round >= state.totalRounds - 1;
      if ((isLateRound || cStep.value < 0.28) && bot.charmsRemaining.double_kim_bai > 0) {
        bot.charmsRemaining.double_kim_bai -= 1;
        bot.activeCharm = 'double_kim_bai';
      } else if (cStep.value < 0.22 && bot.charmsRemaining.lucky_charm > 0) {
        bot.charmsRemaining.lucky_charm -= 1;
        bot.activeCharm = 'lucky_charm';
        bot.charmFace = picks[0] ?? 'bau';
      } else if (cStep.value < 0.18 && bot.charmsRemaining.lucky_shield > 0) {
        bot.charmsRemaining.lucky_shield -= 1;
        bot.activeCharm = 'lucky_shield';
      }
    }
    bot.locked = true;
  }

  state.rngState = rng;
}

export function startBauCuaShake(prev: BauCuaGameState, actorId?: string): BauCuaGameState {
  if (prev.phase !== 'betting') return prev;
  const next = cloneBauCuaState(prev);
  if (actorId) {
    const actor = next.players.find((p) => p.id === actorId);
    if (actor) actor.locked = true;
  }
  runAiBetsInPlace(next);

  let rng = next.rngState;
  const r0 = pickRandomFace(rng);
  rng = r0.rngState;
  const r1 = pickRandomFace(rng);
  rng = r1.rngState;
  const r2 = pickRandomFace(rng);
  rng = r2.rngState;

  next.rngState = rng;
  next.dice = [r0.face, r1.face, r2.face];
  next.isTriple = r0.face === r1.face && r1.face === r2.face;
  next.phase = 'shaking';
  return next;
}

export function transitionBauCuaToPeeking(prev: BauCuaGameState): BauCuaGameState {
  if (prev.phase !== 'shaking') return prev;
  return { ...prev, phase: 'peeking' };
}

export function revealAndSettleBauCuaRound(prev: BauCuaGameState): BauCuaGameState {
  if (prev.phase !== 'shaking' && prev.phase !== 'peeking') return prev;
  const next = cloneBauCuaState(prev);
  const modeCfg = BAUCUA_MODE_CONFIGS[next.mode];
  const [d0, d1, d2] = next.dice;
  const isTriple = d0 === d1 && d1 === d2;
  next.isTriple = isTriple;

  const hits: Record<BauCuaFace, number> = { bau: 0, cua: 0, tom: 0, ca: 0, ga: 0, nai: 0 };
  hits[d0] += 1;
  hits[d1] += 1;
  hits[d2] += 1;
  if (next.event === 'golden_die') {
    hits[d2] += 1;
  }

  const rainAmount =
    next.event === 'red_envelope_rain' ? (next.round >= 9 ? 200 : 150) : 0;

  let tableLostTotal = 0;
  let dealerNetBaseFlow = 0;
  const tripleBettors: Array<{ player: BauCuaPlayerState; stake: number }> = [];

  const settlementMap = new Map<string, BauCuaPlayerSettlement>();

  for (const player of next.players) {
    const dealer = isPlayerDealer(next, player.seatIndex);
    if (dealer) {
      settlementMap.set(player.id, {
        playerId: player.id,
        displayName: player.displayName,
        betTotal: 0,
        payoutTotal: 0,
        netDelta: 0,
        jackpotShare: 0,
        rainBonus: 0,
        shieldRefund: 0,
        streakBonus: 0,
        wasDealer: true,
      });
      continue;
    }

    const betTotal = getTotalBetsForPlayer(player.bets);
    player.lastBets = { ...player.bets };

    // Identify highest-staked winning face for double_kim_bai (tie-break: canonical face order)
    let kimBaiFace: BauCuaFace | null = null;
    if (player.activeCharm === 'double_kim_bai') {
      let bestStake = 0;
      for (const f of BAUCUA_FACES) {
        if (hits[f] > 0 && player.bets[f] > bestStake) {
          bestStake = player.bets[f];
          kimBaiFace = f;
        }
      }
    }

    let returnedStake = 0;
    let totalProfit = 0;
    let baseTableProfit = 0;
    let lostTotal = 0;
    let wonAnyFace = false;

    for (const f of BAUCUA_FACES) {
      const s = player.bets[f];
      if (s <= 0) continue;
      if (hits[f] > 0) {
        wonAnyFace = true;
        const baseHitProfit = s * hits[f];
        baseTableProfit += baseHitProfit;
        let profit = baseHitProfit;
        if (isTriple && f === d0) {
          profit += s * 2;
          player.tripleHits += 1;
          tripleBettors.push({ player, stake: s });
        }
        if (next.luckyMascot === f) {
          profit += s;
        }
        if (player.activeCharm === 'lucky_charm' && player.charmFace === f) {
          profit += s;
        }
        if (kimBaiFace === f) {
          profit *= 2;
        }
        if (next.event === 'super_finale') {
          profit *= 2;
        }
        returnedStake += s;
        totalProfit += profit;
      } else {
        lostTotal += s;
      }
    }

    tableLostTotal += lostTotal;
    dealerNetBaseFlow += lostTotal - baseTableProfit;

    const shieldRefund =
      player.activeCharm === 'lucky_shield' && lostTotal > 0
        ? Math.floor(lostTotal * 0.5)
        : 0;

    const rainBonus = rainAmount > 0 && wonAnyFace ? rainAmount : 0;

    // Hot streak evaluation based on round net delta before streak bonus
    const prelimPayout = returnedStake + totalProfit + shieldRefund;
    const prelimNetDelta = prelimPayout - betTotal;
    let streakBonus = 0;
    if (prelimNetDelta > 0) {
      player.roundStreak += 1;
      if (player.roundStreak > player.bestStreak) {
        player.bestStreak = player.roundStreak;
      }
      player.roundsWon += 1;
      const rate = getHotStreakRate(player.roundStreak);
      if (rate > 0 && totalProfit > 0) {
        streakBonus = Math.floor(totalProfit * rate);
      }
    } else if (betTotal > 0) {
      player.roundStreak = 0;
    }

    const payoutTotal = returnedStake + totalProfit + shieldRefund + streakBonus + rainBonus;
    player.coins += payoutTotal;
    const netDelta = payoutTotal - betTotal;
    player.lastRoundDelta = netDelta;

    settlementMap.set(player.id, {
      playerId: player.id,
      displayName: player.displayName,
      betTotal,
      payoutTotal,
      netDelta,
      jackpotShare: 0,
      rainBonus,
      shieldRefund,
      streakBonus,
      wasDealer: false,
    });
  }

  // Jackpot handling (festival_chaos)
  let jackpotWonAmount = 0;
  if (modeCfg.jackpot) {
    if (tableLostTotal > 0) {
      const potAdd = Math.max(20, Math.round((tableLostTotal * 0.1) / 10) * 10);
      next.jackpotPot += potAdd;
    }
    if (isTriple && tripleBettors.length > 0 && next.jackpotPot > 0) {
      const totalTripleStake = tripleBettors.reduce((sum, item) => sum + item.stake, 0);
      const potToDistribute = next.jackpotPot;
      let distributed = 0;
      for (let i = 0; i < tripleBettors.length; i += 1) {
        const entry = tripleBettors[i];
        const share =
          i === tripleBettors.length - 1
            ? Math.max(0, potToDistribute - distributed)
            : Math.floor((potToDistribute * entry.stake) / Math.max(1, totalTripleStake));
        distributed += share;
        if (share > 0) {
          entry.player.coins += share;
          entry.player.jackpotsWon += 1;
          entry.player.lastRoundDelta += share;
          const st = settlementMap.get(entry.player.id);
          if (st) {
            st.jackpotShare += share;
            st.payoutTotal += share;
            st.netDelta += share;
          }
        }
      }
      jackpotWonAmount = potToDistribute;
      next.jackpotPot = modeCfg.startPot;
    }
  }

  // Rotating dealer settlement (dealer_duel)
  if (modeCfg.rotatingDealer && next.dealerSeatIndex !== null) {
    const dealer = next.players[next.dealerSeatIndex];
    if (dealer) {
      const beforeCoins = dealer.coins;
      let afterCoins = Math.max(0, beforeCoins + dealerNetBaseFlow);
      const netBeforeStipend = afterCoins - beforeCoins;
      if (netBeforeStipend > 0) {
        afterCoins += 100;
        dealer.dealerWins += 1;
        dealer.roundsWon += 1;
        dealer.roundStreak += 1;
        if (dealer.roundStreak > dealer.bestStreak) {
          dealer.bestStreak = dealer.roundStreak;
        }
      } else if (netBeforeStipend < 0) {
        dealer.roundStreak = 0;
      }
      const dealerDelta = afterCoins - beforeCoins;
      dealer.coins = afterCoins;
      dealer.lastRoundDelta = dealerDelta;
      const st = settlementMap.get(dealer.id);
      if (st) {
        st.payoutTotal = Math.max(0, dealerDelta);
        st.netDelta = dealerDelta;
      }
    }
  }

  const settlements = next.players
    .map((p) => settlementMap.get(p.id))
    .filter((s): s is BauCuaPlayerSettlement => Boolean(s));

  next.history.push({
    round: next.round,
    dice: [...next.dice] as [BauCuaFace, BauCuaFace, BauCuaFace],
    luckyMascot: next.luckyMascot,
    event: next.event,
    isTriple,
    jackpotWonAmount,
    settlements,
  });

  next.phase = 'revealed';
  return next;
}

export function buildBauCuaStandings(state: BauCuaGameState): BauCuaStanding[] {
  const modeCfg = BAUCUA_MODE_CONFIGS[state.mode];
  const sorted = [...state.players].sort((a, b) => {
    if (b.coins !== a.coins) return b.coins - a.coins;
    const profitA = a.coins - a.startingCoins - a.rescuesUsed * 200;
    const profitB = b.coins - b.startingCoins - b.rescuesUsed * 200;
    if (profitB !== profitA) return profitB - profitA;
    if (b.tripleHits !== a.tripleHits) return b.tripleHits - a.tripleHits;
    if (b.roundsWon !== a.roundsWon) return b.roundsWon - a.roundsWon;
    return a.seatIndex - b.seatIndex;
  });

  return sorted.map((p, idx) => {
    const rank = idx + 1;
    const netProfit = p.coins - p.startingCoins - p.rescuesUsed * 200;
    const baseDelta = rank === 1 ? 24 : rank === 2 ? 6 : -12;
    const eloDelta =
      typeof p.eloDelta === 'number' && Number.isFinite(p.eloDelta)
        ? Math.round(p.eloDelta)
        : Math.round(baseDelta * modeCfg.eloMult);
    return {
      playerId: p.id,
      displayName: p.displayName,
      rank,
      finalCoins: p.coins,
      netProfit,
      tripleHits: p.tripleHits,
      jackpotsWon: p.jackpotsWon,
      dealerWins: p.dealerWins,
      roundsWon: p.roundsWon,
      rescuesUsed: p.rescuesUsed,
      eloDelta,
      isBot: p.isAi,
    };
  });
}

export function advanceBauCuaNextRound(prev: BauCuaGameState): BauCuaGameState {
  if (prev.phase !== 'revealed') return prev;
  const next = cloneBauCuaState(prev);
  const modeCfg = BAUCUA_MODE_CONFIGS[next.mode];

  if (next.round >= next.totalRounds) {
    next.standings = buildBauCuaStandings(next);
    next.winnerId = next.standings[0]?.playerId ?? null;
    next.phase = 'finished';
    next.finishedAt = new Date().toISOString();
    for (const s of next.standings) {
      const pl = next.players.find((p) => p.id === s.playerId);
      if (pl) {
        pl.rank = s.rank;
        pl.eloDelta = s.eloDelta;
      }
    }
    return next;
  }

  next.round += 1;
  next.event = getBauCuaRoundEvent(next.mode, next.round, next.totalRounds);
  next.roundMaxBet = getBauCuaRoundMaxBet(next.mode, next.round, next.totalRounds);
  next.dealerSeatIndex = modeCfg.rotatingDealer
    ? (next.round - 1) % next.players.length
    : null;
  next.isTriple = false;

  let rng = next.rngState;
  if (modeCfg.luckyMascot) {
    const picked = pickRandomFace(rng);
    next.luckyMascot = picked.face;
    rng = picked.rngState;
  } else {
    next.luckyMascot = null;
  }
  next.rngState = rng;

  // Rescue Stipend ("Phát Lộc Cứu Trợ") before non-final next rounds (or any next round < minBet)
  const isFinalRound = next.round === next.totalRounds;
  for (const p of next.players) {
    if (!isFinalRound && p.coins < next.minBet) {
      p.coins += 200;
      p.rescuesUsed += 1;
    }
    p.bets = createEmptyBets();
    p.locked = false;
    p.activeCharm = null;
    p.charmFace = null;
    p.lastRoundDelta = 0;
  }

  next.phase = 'betting';
  return next;
}

export function applyBauCuaAction(
  prev: BauCuaGameState,
  actorId: string,
  payload: BauCuaActionPayload,
): BauCuaGameState {
  switch (payload.type) {
    case 'bet':
      return applyBauCuaBet(prev, actorId, payload.face, payload.amount);
    case 'clear_bets':
      return applyBauCuaClearBets(prev, actorId);
    case 'repeat_bets':
      return applyBauCuaRepeatBets(prev, actorId);
    case 'use_charm':
      return applyBauCuaUseCharm(prev, actorId, payload.charm, payload.face);
    case 'lock_bets':
      return startBauCuaShake(prev, actorId);
    case 'shake_reveal':
      return prev.phase === 'betting'
        ? revealAndSettleBauCuaRound(startBauCuaShake(prev, actorId))
        : revealAndSettleBauCuaRound(prev);
    case 'next_round':
      return advanceBauCuaNextRound(prev);
  }
}

export interface BauCuaHotColdStats {
  counts: Record<BauCuaFace, number>;
  percents: Record<BauCuaFace, number>;
  totalDice: number;
  hottestFace: BauCuaFace | null;
  coldestFace: BauCuaFace | null;
}

export function computeBauCuaHotColdStats(
  history: readonly { dice: readonly BauCuaFace[] }[],
): BauCuaHotColdStats {
  const counts: Record<BauCuaFace, number> = { bau: 0, cua: 0, tom: 0, ca: 0, ga: 0, nai: 0 };
  let totalDice = 0;
  for (const h of history) {
    for (const d of h.dice) {
      counts[d] += 1;
      totalDice += 1;
    }
  }
  const percents: Record<BauCuaFace, number> = { bau: 0, cua: 0, tom: 0, ca: 0, ga: 0, nai: 0 };
  let hottestFace: BauCuaFace | null = null;
  let coldestFace: BauCuaFace | null = null;
  let maxC = -1;
  let minC = Number.MAX_SAFE_INTEGER;
  for (const f of BAUCUA_FACES) {
    percents[f] = totalDice > 0 ? Math.round((counts[f] / totalDice) * 100) : 0;
    if (totalDice > 0) {
      if (counts[f] > maxC) {
        maxC = counts[f];
        hottestFace = f;
      }
      if (counts[f] < minC) {
        minC = counts[f];
        coldestFace = f;
      }
    }
  }
  return { counts, percents, totalDice, hottestFace, coldestFace };
}

export function buildBauCuaScoreReport(
  state: BauCuaGameState,
  myActorId: string,
  isOfflineLocal: boolean,
  verifiedResult?: GameResultEnvelope | null,
): BauCuaOverlayScoreReport {
  const standings = state.standings.length > 0 ? state.standings : buildBauCuaStandings(state);
  const myStanding = standings.find((s) => s.playerId === myActorId) ?? standings[0];
  const won = verifiedResult
    ? verifiedResult.outcome === 'win'
    : Boolean(myStanding && myStanding.rank === 1);
  return {
    game: 'baucua',
    mode: state.mode,
    won,
    myRank: myStanding?.rank ?? state.players.length,
    coins: myStanding?.finalCoins ?? state.startingCoins,
    netProfit: myStanding?.netProfit ?? 0,
    tripleHits: myStanding?.tripleHits ?? 0,
    jackpotsWon: myStanding?.jackpotsWon ?? 0,
    dealerWins: myStanding?.dealerWins ?? 0,
    roundsWon: myStanding?.roundsWon ?? 0,
    eloDelta: myStanding?.eloDelta ?? 0,
    isOfflineLocal,
    ...(verifiedResult ? { dedupeKey: verifiedResult.dedupeKey, verifiedResult } : {}),
  };
}
