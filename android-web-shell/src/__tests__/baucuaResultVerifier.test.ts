import { describe, expect, it } from 'vitest';
import {
  advanceBauCuaNextRound,
  createLocalBauCuaMatch,
  revealAndSettleBauCuaRound,
  startBauCuaShake,
} from '../components/baucua/baucuaEngine';
import type { BauCuaOverlayConfig } from '../components/baucua/baucuaTypes';
import { resolveVerifiedBadgeMeta, verifyBauCuaResult } from '../lib/gameResultVerifier';

function makeFinishedLocalMatch(mode: 'classic_tet' | 'festival_chaos' | 'dealer_duel', seed: number) {
  const cfg: BauCuaOverlayConfig = {
    mode,
    maxPlayers: 4,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-self',
    playerName: 'Tet Hero',
    isGuest: true,
    accessToken: null,
    guestToken: null,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
  };
  let st = createLocalBauCuaMatch(cfg, seed);
  for (let r = 0; r < st.totalRounds; r += 1) {
    st = startBauCuaShake(st, 'p-self');
    st = revealAndSettleBauCuaRound(st);
    st = advanceBauCuaNextRound(st);
  }
  return st;
}

describe('baucuaResultVerifier: Canonical Digest, Integrity Bounds & Server Normalization', () => {
  it('verifies valid finished Bau Cua matches with deterministic SHA-256 digest and local_verified badge', () => {
    const st = makeFinishedLocalMatch('festival_chaos', 12345);
    const winnerId = st.winnerId!;

    const envWin = verifyBauCuaResult(st, { localActorId: winnerId, isOnline: false });
    expect(envWin.gameSlug).toBe('baucua');
    expect(envWin.integrityPassed).toBe(true);
    expect(envWin.outcome).toBe('win');
    expect(envWin.verificationSource).toBe('local_verified');
    expect(envWin.rankedEligible).toBe(false);
    expect(envWin.digest).toMatch(/^[a-f0-9]{64}$/);

    const loserId = st.standings[1].playerId;
    const envLoss = verifyBauCuaResult(st, { localActorId: loserId, isOnline: false });
    expect(envLoss.integrityPassed).toBe(true);
    expect(envLoss.outcome).toBe('loss');

    const badge = resolveVerifiedBadgeMeta(envWin, 'vi');
    expect(badge?.tone).toBe('local');
    expect(badge?.label).toBe('Đã xác thực cục bộ');
  });

  it('rejects tampered phase, incomplete rounds, negative coins, invalid player count, and winner mismatch', () => {
    const tampered = makeFinishedLocalMatch('classic_tet', 54321);
    tampered.phase = 'betting';
    tampered.history = tampered.history.slice(0, 3);
    tampered.players[0].coins = -100;
    tampered.winnerId = 'ghost-cheater';

    const env = verifyBauCuaResult(tampered, { localActorId: 'unknown-actor', isOnline: true });
    expect(env.integrityPassed).toBe(false);
    expect(env.rankedEligible).toBe(false);
    expect(env.violations.some((v) => v.includes('phase_terminal'))).toBe(true);
    expect(env.violations.some((v) => v.includes('rounds_completed'))).toBe(true);
    expect(env.violations.some((v) => v.includes('player_coins_non_negative'))).toBe(true);
    expect(env.violations.some((v) => v.includes('winner_matches_rank1'))).toBe(true);
    expect(env.violations.some((v) => v.includes('local_actor_bound'))).toBe(true);
  });

  it('preserves valid server_verified envelopes and derives viewer outcome from standings', () => {
    const st = makeFinishedLocalMatch('dealer_duel', 999);
    const serverPayload = {
      schemaVersion: 1,
      gameSlug: 'baucua',
      matchId: st.matchId,
      mode: 'dealer_duel',
      outcome: 'win',
      winnerId: 'u-winner',
      winnerTeam: null,
      isDraw: false,
      turns: 6,
      durationSec: 130,
      rankedEligible: true,
      integrityPassed: true,
      verificationSource: 'server_verified',
      digest: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
      verifiedAt: '2026-12-30T11:00:00Z',
      checks: [{ code: 'phase_terminal', passed: true, detail: 'ok' }],
      violations: [],
      standings: [
        { playerId: 'u-winner', displayName: 'Vua Tet', rank: 1, outcome: 'win', score: 3100, eloDelta: 24, isBot: false },
        { playerId: 'p-self', displayName: 'Tet Hero', rank: 2, outcome: 'loss', score: 1700, eloDelta: 6, isBot: false },
      ],
    };

    const env = verifyBauCuaResult(st, {
      localActorId: 'p-self',
      isOnline: true,
      serverVerifiedResult: serverPayload,
    });
    expect(env.verificationSource).toBe('server_verified');
    expect(env.outcome).toBe('loss');
    expect(env.rankedEligible).toBe(true);
    expect(resolveVerifiedBadgeMeta(env, 'vi')?.tone).toBe('server');

    // Wrong gameSlug falls back to local verifier safely
    const fallback = verifyBauCuaResult(st, {
      localActorId: 'p-self',
      isOnline: false,
      serverVerifiedResult: { ...serverPayload, gameSlug: 'ludo' },
    });
    expect(fallback.verificationSource).toBe('local_verified');
    expect(fallback.gameSlug).toBe('baucua');
  });
});
