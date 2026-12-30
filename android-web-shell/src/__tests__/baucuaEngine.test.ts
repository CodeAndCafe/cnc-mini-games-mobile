import { describe, expect, it } from 'vitest';
import {
  advanceBauCuaNextRound,
  applyBauCuaAllIn,
  applyBauCuaBet,
  applyBauCuaClearBets,
  applyBauCuaRepeatBets,
  applyBauCuaUseCharm,
  buildBauCuaScoreReport,
  buildBauCuaStandings,
  computeBauCuaHotColdStats,
  createLocalBauCuaMatch,
  getBauCuaRoundEvent,
  getBauCuaRoundMaxBet,
  getHotStreakRate,
  revealAndSettleBauCuaRound,
  startBauCuaShake,
  transitionBauCuaToPeeking,
} from '../components/baucua/baucuaEngine';
import { normalizeServerBauCuaSnapshot } from '../components/baucua/baucuaOnlineClient';
import type { BauCuaMode, BauCuaOverlayConfig, BauCuaPlayerCount } from '../components/baucua/baucuaTypes';
import { verifyBauCuaResult } from '../lib/gameResultVerifier';

function makeConfig(mode: BauCuaMode = 'festival_chaos', maxPlayers: BauCuaPlayerCount = 4): BauCuaOverlayConfig {
  return {
    mode,
    maxPlayers,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-self',
    playerName: 'Chu Ban Tet',
    isGuest: true,
    accessToken: null,
    guestToken: null,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
  };
}

describe('baucuaEngine: Canonical 3-Mode Tet Settlement, Charms, Events, Jackpot, Dealer & Ranking', () => {
  it('initializes all 3 modes with exact round count, starting coins, maxBet, jackpot, and rotating dealer', () => {
    const classic = createLocalBauCuaMatch(makeConfig('classic_tet', 4), 101);
    expect(classic.totalRounds).toBe(8);
    expect(classic.startingCoins).toBe(1000);
    expect(classic.maxBetPerRound).toBe(500);
    expect(classic.jackpotPot).toBe(0);
    expect(classic.dealerSeatIndex).toBeNull();
    expect(classic.luckyMascot).not.toBeNull();
    expect(classic.players[0].charmsRemaining.double_kim_bai).toBe(0);

    const fest = createLocalBauCuaMatch(makeConfig('festival_chaos', 8), 202);
    expect(fest.totalRounds).toBe(10);
    expect(fest.startingCoins).toBe(1200);
    expect(fest.maxBetPerRound).toBe(600);
    expect(fest.jackpotPot).toBe(500);
    expect(fest.players).toHaveLength(8);
    expect(fest.players[0].charmsRemaining).toEqual({
      double_kim_bai: 1,
      lucky_shield: 1,
      lucky_charm: 1,
    });

    const duel = createLocalBauCuaMatch(makeConfig('dealer_duel', 3), 303);
    expect(duel.totalRounds).toBe(6);
    expect(duel.startingCoins).toBe(1500);
    expect(duel.maxBetPerRound).toBe(500);
    expect(duel.dealerSeatIndex).toBe(0);
    expect(duel.luckyMascot).not.toBeNull();
    expect(duel.players[0].charmsRemaining.double_kim_bai).toBe(1);
  });

  it('computes exact hit payouts, Tam Bao +2x, Lucky Mascot +1x, and all 3 Tactical Tet Charms', () => {
    // 1. Standard 1-hit + Lucky Mascot (+1x) + lucky_charm (+1x)
    let st = createLocalBauCuaMatch(makeConfig('festival_chaos', 2), 42);
    st.luckyMascot = 'bau';
    st = applyBauCuaBet(st, 'p-self', 'bau', 200);
    st = applyBauCuaUseCharm(st, 'p-self', 'lucky_charm', 'bau');
    st = startBauCuaShake(st, 'p-self');
    st.dice = ['bau', 'cua', 'tom']; // 1 hit on bau
    st.isTriple = false;
    // Expected profit on bau: base(200*1) + lucky(200) + charm(200) = 600; stake back 200 => payout 800, net +600
    const settled1 = revealAndSettleBauCuaRound(st);
    const me1 = settled1.players[0];
    expect(me1.coins).toBe(1200 + 600);
    expect(me1.lastRoundDelta).toBe(600);

    // 2. Tam Bao (+2x bonus) + double_kim_bai (x2 profit on highest winning face) + Jackpot share
    let st2 = createLocalBauCuaMatch(makeConfig('festival_chaos', 2), 43);
    st2.luckyMascot = 'cua';
    st2.jackpotPot = 600;
    st2.players[1].locked = true; // Bot places no bet so human wins 100% of jackpot
    st2 = applyBauCuaBet(st2, 'p-self', 'bau', 100);
    st2 = applyBauCuaUseCharm(st2, 'p-self', 'double_kim_bai');
    st2 = startBauCuaShake(st2, 'p-self');
    st2.dice = ['bau', 'bau', 'bau'];
    st2.isTriple = true;
    // base hits=3 -> 300; Tam Bao +2x -> +200 = 500; double_kim_bai x2 -> 1000 profit + 100 stake + 600 jackpot => net +1600
    const settled2 = revealAndSettleBauCuaRound(st2);
    expect(settled2.players[0].tripleHits).toBe(1);
    expect(settled2.players[0].jackpotsWon).toBe(1);
    expect(settled2.players[0].coins).toBe(1200 + 1600);
    expect(settled2.jackpotPot).toBe(500); // Resets to startPot=500

    // 3. lucky_shield refunds 50% of lost bets
    let st3 = createLocalBauCuaMatch(makeConfig('festival_chaos', 2), 44);
    st3.luckyMascot = null;
    st3 = applyBauCuaBet(st3, 'p-self', 'nai', 300);
    st3 = applyBauCuaUseCharm(st3, 'p-self', 'lucky_shield');
    st3 = startBauCuaShake(st3, 'p-self');
    st3.dice = ['bau', 'cua', 'tom']; // nai misses!
    st3.isTriple = false;
    const settled3 = revealAndSettleBauCuaRound(st3);
    // Lost 300 -> shield refunds 150 -> net -150 -> 1050 coins
    expect(settled3.players[0].coins).toBe(1050);
    expect(settled3.players[0].lastRoundDelta).toBe(-150);
  });

  it('enforces all 4 Special Round Events (Red Envelope Rain R3/R9, Golden Die R6, Super Finale R10) and Hot Streak scaling', () => {
    expect(getBauCuaRoundEvent('festival_chaos', 1, 10)).toBe('none');
    expect(getBauCuaRoundEvent('festival_chaos', 3, 10)).toBe('red_envelope_rain');
    expect(getBauCuaRoundEvent('festival_chaos', 6, 10)).toBe('golden_die');
    expect(getBauCuaRoundEvent('festival_chaos', 9, 10)).toBe('red_envelope_rain');
    expect(getBauCuaRoundEvent('festival_chaos', 10, 10)).toBe('super_finale');
    expect(getBauCuaRoundMaxBet('festival_chaos', 10, 10)).toBe(1200); // x2 of 600
    expect(getHotStreakRate(1)).toBe(0);
    expect(getHotStreakRate(2)).toBe(0.1);
    expect(getHotStreakRate(3)).toBe(0.2);
    expect(getHotStreakRate(4)).toBe(0.35);

    // Golden Die (R6): Die #3 counts twice!
    let stGold = createLocalBauCuaMatch(makeConfig('festival_chaos', 2), 55);
    stGold.round = 6;
    stGold.event = 'golden_die';
    stGold.luckyMascot = null;
    stGold = applyBauCuaBet(stGold, 'p-self', 'ga', 100);
    stGold = startBauCuaShake(stGold, 'p-self');
    stGold.dice = ['bau', 'cua', 'ga']; // Die #3 is ga -> counts as 2 hits!
    const settledGold = revealAndSettleBauCuaRound(stGold);
    expect(settledGold.players[0].lastRoundDelta).toBe(200);

    // Red Envelope Rain (R9 -> +200 Xu for winners) + Hot Streak 3 (+20% profit)
    let stRain = createLocalBauCuaMatch(makeConfig('festival_chaos', 2), 56);
    stRain.round = 9;
    stRain.event = 'red_envelope_rain';
    stRain.luckyMascot = null;
    stRain.players[0].roundStreak = 2; // Will become streak 3 -> +20% profit
    stRain = applyBauCuaBet(stRain, 'p-self', 'ca', 100);
    stRain = startBauCuaShake(stRain, 'p-self');
    stRain.dice = ['ca', 'bau', 'cua']; // 1 hit = 100 profit + 20 streak + 200 rain = +320
    const settledRain = revealAndSettleBauCuaRound(stRain);
    expect(settledRain.players[0].roundStreak).toBe(3);
    expect(settledRain.players[0].lastRoundDelta).toBe(320);

    // Super Finale (R10): x2 profit & x2 roundMaxBet (1200)
    let stFin = createLocalBauCuaMatch(makeConfig('festival_chaos', 2), 57);
    stFin.round = 10;
    stFin.event = 'super_finale';
    stFin.roundMaxBet = 1200;
    stFin.luckyMascot = null;
    stFin = applyBauCuaAllIn(stFin, 'p-self', 'tom');
    expect(stFin.players[0].bets.tom).toBe(1200);
    stFin = startBauCuaShake(stFin, 'p-self');
    stFin.dice = ['tom', 'bau', 'cua']; // 1 hit = 1200 * 2 (super_finale) = 2400 profit
    const settledFin = revealAndSettleBauCuaRound(stFin);
    expect(settledFin.players[0].lastRoundDelta).toBe(2400);
  });

  it('handles Jackpot growth & proportional split, Dealer Duel rotation + 100 Xu stipend, Rescue Stipend, and 5-key ranking tie-break', () => {
    // 1. Proportional Jackpot Split between 2 bettors (200 vs 100 -> 2/3 & 1/3 of 600 pot)
    let stJp = createLocalBauCuaMatch(makeConfig('festival_chaos', 3), 71);
    stJp.luckyMascot = null;
    stJp.jackpotPot = 600;
    stJp = applyBauCuaBet(stJp, 'p-self', 'bau', 200);
    stJp.players[1].coins -= 100;
    stJp.players[1].bets.bau = 100;
    stJp.players[1].locked = true;
    stJp.players[2].locked = true;
    stJp = startBauCuaShake(stJp, 'p-self');
    stJp.dice = ['bau', 'bau', 'bau'];
    stJp.isTriple = true;
    const settledJp = revealAndSettleBauCuaRound(stJp);
    const s0 = settledJp.history[0].settlements.find((s) => s.playerId === 'p-self')!;
    const s1 = settledJp.history[0].settlements.find((s) => s.playerId === stJp.players[1].id)!;
    expect(s0.jackpotShare).toBe(400);
    expect(s1.jackpotShare).toBe(200);

    // 2. Dealer Duel: seat 0 is dealer (cannot bet), wins table losses + 100 stipend, rotates to seat 1 on R2
    let stDuel = createLocalBauCuaMatch(makeConfig('dealer_duel', 3), 72);
    expect(stDuel.dealerSeatIndex).toBe(0);
    const afterDealerAttempt = applyBauCuaBet(stDuel, 'p-self', 'bau', 100);
    expect(afterDealerAttempt.players[0].bets.bau).toBe(0); // Dealer cannot bet!
    stDuel.players[1].coins -= 200;
    stDuel.players[1].bets.nai = 200;
    stDuel.players[1].locked = true;
    stDuel.players[2].locked = true;
    stDuel = startBauCuaShake(stDuel, 'p-self');
    stDuel.dice = ['bau', 'cua', 'tom']; // Player 1 loses 200 -> Dealer wins 200 + 100 stipend = +300
    const settledDuel = revealAndSettleBauCuaRound(stDuel);
    expect(settledDuel.players[0].coins).toBe(1800);
    expect(settledDuel.players[0].dealerWins).toBe(1);
    const round2Duel = advanceBauCuaNextRound(settledDuel);
    expect(round2Duel.dealerSeatIndex).toBe(1);

    // 3. Rescue Stipend (+200 Xu when < 50 Xu on non-final next round, NOT on final round)
    let stRes = createLocalBauCuaMatch(makeConfig('classic_tet', 2), 73);
    stRes.round = 2; // Advancing to Round 3 (non-final of 8)
    stRes.phase = 'revealed';
    stRes.players[0].coins = 20;
    const afterR3 = advanceBauCuaNextRound(stRes);
    expect(afterR3.players[0].coins).toBe(220);
    expect(afterR3.players[0].rescuesUsed).toBe(1);

    // Advancing to FINAL round (Round 8 of 8): NO rescue stipend!
    afterR3.round = 7;
    afterR3.phase = 'revealed';
    afterR3.players[0].coins = 0;
    const afterFinal = advanceBauCuaNextRound(afterR3);
    expect(afterFinal.round).toBe(8);
    expect(afterFinal.players[0].coins).toBe(0);
    expect(afterFinal.players[0].rescuesUsed).toBe(1);

    // 4. 5-key Ranking Tie-break (coins -> netProfit excl. rescues -> tripleHits -> roundsWon -> seatIndex)
    const tieState = createLocalBauCuaMatch(makeConfig('classic_tet', 3), 74);
    tieState.players[0].coins = 1200;
    tieState.players[0].rescuesUsed = 1; // netProfit = 0 (1200 - 1000 - 200)
    tieState.players[1].coins = 1200;
    tieState.players[1].rescuesUsed = 0; // netProfit = +200
    tieState.players[1].tripleHits = 0;
    tieState.players[2].coins = 1200;
    tieState.players[2].rescuesUsed = 0; // netProfit = +200
    tieState.players[2].tripleHits = 1; // Higher tripleHits wins #1!
    const standings = buildBauCuaStandings(tieState);
    expect(standings.map((s) => s.playerId)).toEqual([
      tieState.players[2].id,
      tieState.players[1].id,
      tieState.players[0].id,
    ]);
  });

  it('simulates full matches across all 3 modes cleanly with clear/repeat bets, hot/cold stats, and passing result verification', () => {
    for (const mode of ['classic_tet', 'festival_chaos', 'dealer_duel'] as const) {
      let st = createLocalBauCuaMatch(makeConfig(mode, 4), 900 + mode.length);
      for (let r = 1; r <= st.totalRounds; r += 1) {
        if (st.dealerSeatIndex !== 0) {
          st = applyBauCuaBet(st, 'p-self', 'bau', 100);
          st = applyBauCuaClearBets(st, 'p-self');
          expect(st.players[0].bets.bau).toBe(0);
          st = applyBauCuaBet(st, 'p-self', r % 2 === 0 ? 'cua' : 'bau', 100);
          if (r > 1) {
            st = applyBauCuaRepeatBets(st, 'p-self');
          }
        }
        st = startBauCuaShake(st, 'p-self');
        st = transitionBauCuaToPeeking(st);
        expect(st.phase).toBe('peeking');
        st = revealAndSettleBauCuaRound(st);
        expect(st.phase).toBe('revealed');
        st = advanceBauCuaNextRound(st);
      }

      expect(st.phase).toBe('finished');
      expect(st.history).toHaveLength(st.totalRounds);
      expect(st.standings).toHaveLength(4);
      expect(st.winnerId).toBe(st.standings[0].playerId);

      const hotCold = computeBauCuaHotColdStats(st.history);
      expect(hotCold.totalDice).toBe(st.totalRounds * 3);

      const verified = verifyBauCuaResult(st, { localActorId: 'p-self', isOnline: false });
      expect(verified.integrityPassed).toBe(true);
      const report = buildBauCuaScoreReport(st, 'p-self', true, verified);
      expect(report.game).toBe('baucua');
      expect(report.mode).toBe(mode);
      expect(report.verifiedResult?.digest).toHaveLength(64);
    }
  });

  it('normalizes verbatim Go Bau Cua room snapshot (hostActorId, phase reveal, jackpotTriggered, charmsLeft, lastRoundBets, lastRoundNet)', () => {
    const snap = normalizeServerBauCuaSnapshot({
      room: {
        id: 'room-go-1',
        roomCode: 'TET999',
        status: 'playing',
        mode: 'festival_chaos',
        maxPlayers: 4,
        aiDifficulty: 'hard',
        hostActorId: 'user:host-1',
        myActorId: 'user:guest-2',
        players: [
          { id: 'user:host-1', isHost: true },
          { id: 'user:guest-2', isHost: false },
        ],
        gameState: {
          matchId: 'match-go-1',
          mode: 'festival_chaos',
          phase: 'reveal',
          round: 4,
          totalRounds: 10,
          maxBetForRound: 600,
          luckyMascot: 'cua',
          event: 'none',
          dealerSeat: -1,
          jackpotPot: 500,
          currentDice: ['bau', 'bau', 'bau'],
          hasRolled: true,
          players: [
            {
              id: 'user:host-1',
              seatIndex: 0,
              playerType: 'user',
              displayName: 'Host',
              isBot: false,
              coins: 2100,
              startingCoins: 1200,
              bets: { bau: 200 },
              lastRoundBets: { bau: 200 },
              locked: true,
              charmsLeft: { double_kim_bai: 0, lucky_shield: 1, lucky_charm: 1 },
              lastRoundNet: 1500,
            },
            {
              id: 'user:guest-2',
              seatIndex: 1,
              playerType: 'guest',
              displayName: 'Guest Two',
              isBot: false,
              coins: 1000,
              startingCoins: 1200,
              bets: { cua: 100 },
              lastRoundBets: { cua: 100 },
              locked: true,
              charmsLeft: { double_kim_bai: 1, lucky_shield: 1, lucky_charm: 1 },
              lastRoundNet: -100,
            },
          ],
          rollHistory: [
            {
              round: 4,
              dice: ['bau', 'bau', 'bau'],
              isTriple: true,
              luckyMascot: 'cua',
              event: 'none',
              dealerSeat: -1,
              jackpotPotBefore: 640,
              jackpotPotAfter: 500,
              jackpotTriggered: true,
              settlements: [
                {
                  playerId: 'user:host-1',
                  displayName: 'Host',
                  isDealer: false,
                  totalBet: 200,
                  returned: 1700,
                  netDelta: 1500,
                  jackpotShare: 640,
                  redEnvelopeBonus: 0,
                  shieldRefund: 0,
                  streakBonus: 0,
                },
              ],
            },
          ],
        },
      },
    });

    expect(snap).not.toBeNull();
    expect(snap?.gameState?.phase).toBe('revealed');
    expect(snap?.gameState?.dealerSeatIndex).toBeNull();
    expect(snap?.gameState?.players[0]?.isHost).toBe(true);
    expect(snap?.gameState?.players[1]?.isHost).toBe(false);
    expect(snap?.gameState?.players[0]?.charmsRemaining.double_kim_bai).toBe(0);
    expect(snap?.gameState?.players[0]?.lastBets.bau).toBe(200);
    expect(snap?.gameState?.players[0]?.lastRoundDelta).toBe(1500);
    expect(snap?.gameState?.history[0]?.jackpotWonAmount).toBe(640);
  });
});
