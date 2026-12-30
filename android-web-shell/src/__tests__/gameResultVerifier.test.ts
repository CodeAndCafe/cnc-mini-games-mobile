import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLocalGunnyGame } from '../components/gunny/gunnyEngine';
import type { GunnyLaunchConfig } from '../components/gunny/gunnyTypes';
import {
  createLocalKittensMatchFromOverlay,
  syncDerivedKittensState,
} from '../components/kittens/kittensEngine';
import type { KittensOverlayConfig } from '../components/kittens/kittensTypes';
import {
  buildSoloBotRoster,
  computeFinalStandings,
  createLocalMonopolyGame,
} from '../components/monopoly/MonopolyEngine';
import { createLocalUnoMatchFromOverlay } from '../components/uno/unoEngine';
import type { UnoOverlayConfig } from '../components/uno/unoTypes';
import {
  acquireArcadeAudio,
  getSharedArcadeAudioContext,
  resetArcadeAudioForTests,
} from '../lib/arcadeAudio';
import {
  buildMatchDedupeKey,
  generateFreshLocalMatchId,
  normalizeServerVerifiedResult,
  resolveVerifiedBadgeMeta,
  sha256Hex,
  verifyBomberResult,
  verifyGunnyResult,
  verifyKittensResult,
  verifyLudoResult,
  verifyMonopolyResult,
  verifyUnoResult,
} from '../lib/gameResultVerifier';

function makeGunnyConfig(): GunnyLaunchConfig {
  return {
    mode: 'solo_pvp',
    mapId: 'bridge',
    weaponId: 'lugach',
    avatarId: 'knight',
    teamSize: 1,
    botDifficulty: 'medium',
    playerName: 'Xa Thu',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-gunny',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
  };
}

function makeUnoConfig(): UnoOverlayConfig {
  return {
    mode: 'classic',
    rules: {
      mode: 'classic',
      stackDraw2: false,
      stackDraw4: false,
      crossTierStacking: false,
      sevenZeroSwap: false,
      jumpIn: false,
      drawUntilPlayable: false,
      wild4Challenge: true,
      forcePlay: false,
      mercyLimit: 0,
      targetScore: 0,
      turnTimeoutSec: 20,
    },
    maxPlayers: 2,
    targetScore: 0,
    turnTimeoutSec: 20,
    aiDifficulty: 'medium',
    tableTheme: 'emerald',
    avatarId: 'fox',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-uno',
    playerName: 'Cao Thu UNO',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-uno',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
  };
}

function makeKittensConfig(): KittensOverlayConfig {
  return {
    mode: 'classic',
    maxPlayers: 2,
    turnTimeoutSec: 20,
    nopeWindowMs: 4000,
    aiDifficulty: 'medium',
    tableTheme: 'cat_cafe',
    avatarId: 'bomber',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-ek',
    playerName: 'Meo No',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-ek',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
  };
}

describe('gameResultVerifier: SHA-256, 4-game valid/tampered verification, server normalization, badges & shared arcadeAudio', () => {
  afterEach(() => {
    resetArcadeAudioForTests();
    vi.restoreAllMocks();
  });

  it('computes RFC 6234 SHA-256 digests and collision-free match/dedupe identifiers', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    const id1 = generateFreshLocalMatchId('kittens-local');
    const id2 = generateFreshLocalMatchId('kittens-local');
    expect(id1).not.toBe(id2);
    expect(buildMatchDedupeKey('uno', 'm1', 0)).not.toBe(buildMatchDedupeKey('uno', 'm1', 1));
  });

  it('verifies Monopoly valid win & loss and rejects tampered bank/cash/winner/phase states', () => {
    const roster = buildSoloBotRoster({
      playerId: 'p-hero',
      playerType: 'user',
      playerName: 'Ty Phu',
      tokenId: 'nonla',
      maxPlayers: 2,
      botDifficulty: 'easy',
    });
    const winState = createLocalMonopolyGame({ gameId: 'mp-v1', players: roster });
    const bot = winState.players.find((p) => p.playerType === 'bot')!;
    bot.bankrupt = true;
    bot.cash = 0;
    bot.bankruptOrder = 1;
    winState.phase = 'game_over';
    winState.winnerId = 'p-hero';
    winState.finishedAt = '2026-12-30T00:05:00Z';
    winState.standings = computeFinalStandings(winState, 'p-hero');

    const okWin = verifyMonopolyResult(winState, { localActorId: 'p-hero', isOnline: false });
    expect(okWin.integrityPassed).toBe(true);
    expect(okWin.outcome).toBe('win');
    expect(okWin.verificationSource).toBe('local_verified');
    expect(okWin.rankedEligible).toBe(false);
    expect(okWin.digest).toHaveLength(64);

    // Valid loss when bot wins (resolve by id/type, never index, because roll-off shuffles players)
    const lossState = createLocalMonopolyGame({ gameId: 'mp-v2', players: roster });
    const hero = lossState.players.find((p) => p.id === 'p-hero')!;
    const winnerBot = lossState.players.find((p) => p.playerType === 'bot')!;
    hero.bankrupt = true;
    hero.cash = 0;
    hero.bankruptOrder = 1;
    lossState.phase = 'game_over';
    lossState.winnerId = winnerBot.id;
    lossState.standings = computeFinalStandings(lossState, winnerBot.id);
    const okLoss = verifyMonopolyResult(lossState, { localActorId: 'p-hero', isOnline: false });
    expect(okLoss.integrityPassed).toBe(true);
    expect(okLoss.outcome).toBe('loss');

    // Tampered: negative cash + impossible house conservation + wrong phase
    const tampered = structuredClone(winState);
    tampered.phase = 'pre_roll';
    const tamperedHero = tampered.players.find((p) => p.id === 'p-hero')!;
    tamperedHero.cash = -500;
    tampered.bankHousesRemaining = 99;
    tampered.winnerId = bot.id; // bankrupt winner mismatch!
    const bad = verifyMonopolyResult(tampered, { localActorId: 'p-hero', isOnline: false });
    expect(bad.integrityPassed).toBe(false);
    expect(bad.violations.length).toBeGreaterThanOrEqual(3);
  });

  it('verifies Gunny II valid win, loss, Mutual-KO Draw, and rejects tampered HP/team-KO states', () => {
    // 1. Valid win
    const winState = createLocalGunnyGame(makeGunnyConfig());
    winState.phase = 'finished';
    winState.winnerTeam = 1;
    const enemy = winState.actors.find((a) => a.team === 2)!;
    enemy.hp = 0;
    enemy.alive = false;
    enemy.koReason = 'damage';

    const okWin = verifyGunnyResult(winState, { localActorId: 'p-gunny', isOnline: false });
    expect(okWin.integrityPassed).toBe(true);
    expect(okWin.outcome).toBe('win');
    expect(okWin.isDraw).toBe(false);

    // 2. Valid loss
    const lossState = createLocalGunnyGame(makeGunnyConfig());
    lossState.phase = 'finished';
    lossState.winnerTeam = 2;
    const hero = lossState.actors.find((a) => a.id === 'p-gunny')!;
    hero.hp = 0;
    hero.alive = false;
    hero.koReason = 'abyss';

    const okLoss = verifyGunnyResult(lossState, { localActorId: 'p-gunny', isOnline: false });
    expect(okLoss.integrityPassed).toBe(true);
    expect(okLoss.outcome).toBe('loss');
    expect(okLoss.isDraw).toBe(false);

    // 3. Valid Mutual-KO Draw (winnerTeam === null, both teams KO'd)
    const drawState = createLocalGunnyGame(makeGunnyConfig());
    drawState.phase = 'finished';
    drawState.winnerTeam = null;
    for (const a of drawState.actors) {
      a.hp = 0;
      a.alive = false;
      a.koReason = 'damage';
    }
    const okDraw = verifyGunnyResult(drawState, { localActorId: 'p-gunny', isOnline: false });
    expect(okDraw.integrityPassed).toBe(true);
    expect(okDraw.outcome).toBe('draw');
    expect(okDraw.isDraw).toBe(true);
    expect(okDraw.winnerTeam).toBeNull();

    // 4. Tampered: HP exceeds maxHp AND enemy team still alive while team 1 declared winner
    const tampered = createLocalGunnyGame(makeGunnyConfig());
    tampered.phase = 'finished';
    tampered.winnerTeam = 1;
    tampered.actors[0].hp = tampered.actors[0].maxHp + 500;
    const bad = verifyGunnyResult(tampered, { localActorId: 'p-gunny', isOnline: false });
    expect(bad.integrityPassed).toBe(false);
    expect(bad.violations.length).toBeGreaterThanOrEqual(2);
  });

  it('verifies UNO HD valid win & loss and rejects tampered deck conservation or mismatched winner', () => {
    const cfg = makeUnoConfig();
    const state = createLocalUnoMatchFromOverlay(cfg, 1001);
    // Move p-uno's hand into discardPile to conserve all 108 cards
    const emptied = state.players[0].hand.splice(0, state.players[0].hand.length);
    state.discardPile.push(...emptied);
    state.players[0].cardCount = 0;
    state.phase = 'match_over';
    state.matchWinnerId = 'p-uno';
    state.roundWinnerId = 'p-uno';
    state.standings = [
      {
        playerId: 'p-uno',
        displayName: 'Cao Thu UNO',
        avatarId: 'fox',
        rank: 1,
        score: 140,
        roundScore: 140,
        cardsRemaining: 0,
        eliminated: false,
        isAi: false,
      },
      {
        playerId: state.players[1].id,
        displayName: state.players[1].displayName,
        avatarId: state.players[1].avatarId,
        rank: 2,
        score: 0,
        roundScore: 0,
        cardsRemaining: state.players[1].hand.length,
        eliminated: false,
        isAi: true,
      },
    ];

    const okWin = verifyUnoResult(state, { localActorId: 'p-uno', isOnline: false });
    expect(okWin.integrityPassed).toBe(true);
    expect(okWin.outcome).toBe('win');

    // Valid loss when bot empties its hand and wins (conserving 108 cards!)
    const lossState = createLocalUnoMatchFromOverlay(cfg, 1002);
    const botId = lossState.players[1].id;
    const botEmptied = lossState.players[1].hand.splice(0, lossState.players[1].hand.length);
    lossState.discardPile.push(...botEmptied);
    lossState.players[1].cardCount = 0;
    lossState.phase = 'match_over';
    lossState.matchWinnerId = botId;
    lossState.roundWinnerId = botId;
    lossState.standings = [
      {
        playerId: botId,
        displayName: lossState.players[1].displayName,
        avatarId: lossState.players[1].avatarId,
        rank: 1,
        score: 120,
        roundScore: 120,
        cardsRemaining: 0,
        eliminated: false,
        isAi: true,
      },
      {
        playerId: 'p-uno',
        displayName: 'Cao Thu UNO',
        avatarId: 'fox',
        rank: 2,
        score: 0,
        roundScore: 0,
        cardsRemaining: lossState.players[0].hand.length,
        eliminated: false,
        isAi: false,
      },
    ];
    const okLoss = verifyUnoResult(lossState, { localActorId: 'p-uno', isOnline: false });
    expect(okLoss.integrityPassed).toBe(true);
    expect(okLoss.outcome).toBe('loss');

    // Tampered: duplicate/extra cards breaking 108-card conservation + negative score + bad winner
    const tampered = structuredClone(state);
    tampered.drawPile.splice(0, 10);
    tampered.drawPileCount = tampered.drawPile.length;
    tampered.standings[0].score = -25;
    tampered.matchWinnerId = 'non-existent-cheater';
    const bad = verifyUnoResult(tampered, { localActorId: 'p-uno', isOnline: false });
    expect(bad.integrityPassed).toBe(false);
    expect(bad.violations.length).toBeGreaterThanOrEqual(2);
  });

  it('verifies Exploding Kittens HD valid win & loss and rejects tampered deck conservation or dead winner', () => {
    const cfg = makeKittensConfig();
    const state = createLocalKittensMatchFromOverlay(cfg, 2002);
    const bot = state.players[1];
    bot.alive = false;
    bot.eliminated = true;
    state.phase = 'match_over';
    state.winnerId = 'p-ek';
    state.standings = [
      {
        seatIndex: 0,
        playerId: 'p-ek',
        playerType: 'guest',
        displayName: 'Meo No',
        avatarId: 'bomber',
        isAi: false,
        rank: 1,
        finalRank: 1,
        survived: true,
        eliminated: false,
        defusesUsed: 1,
        nopesPlayed: 1,
        combosPlayed: 0,
        cardsDrawn: 4,
        eloBefore: 1200,
        eloAfter: 1220,
        eloDelta: 20,
      },
      {
        seatIndex: 1,
        playerId: bot.id,
        playerType: 'bot',
        displayName: bot.displayName,
        avatarId: bot.avatarId,
        isAi: true,
        rank: 2,
        finalRank: 2,
        survived: false,
        eliminated: true,
        defusesUsed: 0,
        nopesPlayed: 0,
        combosPlayed: 0,
        cardsDrawn: 3,
        eloBefore: 1200,
        eloAfter: 1185,
        eloDelta: -15,
      },
    ];
    syncDerivedKittensState(state);

    const okWin = verifyKittensResult(state, { localActorId: 'p-ek', isOnline: false });
    expect(okWin.integrityPassed).toBe(true);
    expect(okWin.outcome).toBe('win');

    // Valid loss when bot survives and human explodes
    const lossState = structuredClone(state);
    lossState.players[0].alive = false;
    lossState.players[0].eliminated = true;
    lossState.players[1].alive = true;
    lossState.players[1].eliminated = false;
    lossState.winnerId = bot.id;
    lossState.standings = [
      { ...state.standings[1], rank: 1, finalRank: 1, survived: true, eliminated: false },
      { ...state.standings[0], rank: 2, finalRank: 2, survived: false, eliminated: true },
    ];
    const okLoss = verifyKittensResult(lossState, { localActorId: 'p-ek', isOnline: false });
    expect(okLoss.integrityPassed).toBe(true);
    expect(okLoss.outcome).toBe('loss');

    // Tampered: both players still alive AND missing 15 cards AND negative defusesUsed
    const tampered = structuredClone(state);
    tampered.players[1].alive = true;
    tampered.players[1].eliminated = false;
    tampered.players[0].defusesUsed = -2;
    tampered.drawPile.splice(0, 15);
    tampered.drawPileCount = tampered.drawPile.length;
    const bad = verifyKittensResult(tampered, { localActorId: 'p-ek', isOnline: false });
    expect(bad.integrityPassed).toBe(false);
    expect(bad.violations.length).toBeGreaterThanOrEqual(2);
  });

  it('verifies Bomber HD valid campaign victory, PvP draw/loss, and rejects tampered stage/stats/phase states', () => {
    const winEnv = verifyBomberResult(
      {
        matchId: 'bm-local-1',
        mode: 'campaign',
        stage: 5,
        phase: 'victory',
        winnerId: 'p-bm',
        isDraw: false,
        ticks: 1800,
        durationSec: 45,
        bossKilled: true,
        easterEggsFound: ['phin_coffee_rush', 'domino_oppenheimer'],
        players: [
          {
            id: 'p-bm',
            displayName: 'Bomber Hero',
            isBot: false,
            alive: true,
            score: 4200,
            kills: 0,
            monstersKilled: 9,
            cratesBroken: 18,
            powerupsCollected: 5,
          },
        ],
      },
      { localActorId: 'p-bm', isOnline: false },
    );
    expect(winEnv.integrityPassed).toBe(true);
    expect(winEnv.gameSlug).toBe('bomber');
    expect(winEnv.outcome).toBe('win');
    expect(winEnv.digest).toHaveLength(64);

    const drawEnv = verifyBomberResult(
      {
        matchId: 'bm-pvp-draw',
        mode: 'ai_battle',
        stage: 0,
        phase: 'draw',
        winnerId: null,
        isDraw: true,
        ticks: 2400,
        durationSec: 60,
        players: [
          {
            id: 'p-bm',
            displayName: 'Bomber Hero',
            isBot: false,
            alive: false,
            score: 1200,
            kills: 1,
            monstersKilled: 0,
            cratesBroken: 8,
            powerupsCollected: 2,
          },
          {
            id: 'bot-1',
            displayName: 'Bot 1',
            isBot: true,
            alive: false,
            score: 1200,
            kills: 1,
            monstersKilled: 0,
            cratesBroken: 6,
            powerupsCollected: 2,
          },
        ],
      },
      { localActorId: 'p-bm', isOnline: false },
    );
    expect(drawEnv.integrityPassed).toBe(true);
    expect(drawEnv.isDraw).toBe(true);
    expect(drawEnv.outcome).toBe('draw');

    const badEnv = verifyBomberResult(
      {
        matchId: 'bm-tampered',
        mode: 'campaign',
        stage: 99,
        phase: 'playing',
        winnerId: 'p-bm',
        isDraw: false,
        ticks: -5,
        durationSec: -10,
        players: [
          {
            id: 'p-bm',
            displayName: 'Cheater',
            isBot: false,
            alive: false,
            score: -50,
            kills: -1,
            monstersKilled: 0,
            cratesBroken: 0,
            powerupsCollected: 0,
          },
        ],
      },
      { localActorId: 'p-bm', isOnline: false },
    );
    expect(badEnv.integrityPassed).toBe(false);
    expect(badEnv.violations.length).toBeGreaterThanOrEqual(4);

    // Solo Campaign /runs/{id}/complete serverVerifiedResult must be preserved even with isOnline: false
    const srvRunEnv = verifyBomberResult(
      {
        matchId: 'bm-run-1',
        mode: 'campaign',
        stage: 3,
        phase: 'victory',
        winnerId: 'p-bm',
        isDraw: false,
        ticks: 1200,
        durationSec: 30,
        players: [
          {
            id: 'p-bm',
            displayName: 'Bomber Hero',
            isBot: false,
            alive: true,
            score: 2600,
            kills: 0,
            monstersKilled: 7,
            cratesBroken: 14,
            powerupsCollected: 4,
          },
        ],
      },
      {
        localActorId: 'p-bm',
        isOnline: false,
        serverVerifiedResult: {
          schemaVersion: 1,
          gameSlug: 'bomber',
          matchId: 'bm-run-1',
          mode: 'campaign',
          outcome: 'win',
          winnerId: 'p-bm',
          winnerTeam: null,
          isDraw: false,
          turns: 30,
          durationSec: 30,
          rankedEligible: true,
          integrityPassed: true,
          verificationSource: 'server_verified',
          digest: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
          verifiedAt: '2026-12-30T01:00:00Z',
          checks: [{ code: 'duration_plausible', passed: true, detail: 'ok' }],
          violations: [],
          standings: [
            {
              playerId: 'p-bm',
              displayName: 'Bomber Hero',
              rank: 1,
              outcome: 'win',
              score: 2600,
              eloDelta: 15,
              isBot: false,
            },
          ],
        },
      },
    );
    expect(srvRunEnv.verificationSource).toBe('server_verified');
    expect(srvRunEnv.rankedEligible).toBe(true);
    expect(srvRunEnv.digest).toBe(
      'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
    );
  });

  it('normalizes server_verified envelopes safely and resolves vi/en/ja badge metadata', () => {
    const rawServer = {
      schemaVersion: 1,
      gameSlug: 'gunny',
      matchId: 'srv-match-42',
      mode: 'online_pvp',
      outcome: 'win',
      winnerId: 'p-1',
      winnerTeam: 1,
      isDraw: false,
      turns: 7,
      durationSec: 54,
      rankedEligible: true,
      integrityPassed: true,
      verificationSource: 'server_verified',
      digest: 'deadbeef1234567890abcdef1234567890abcdef1234567890abcdef12345678',
      verifiedAt: '2026-12-30T00:00:00Z',
      checks: [{ code: 'phase_finished', passed: true, detail: 'ok' }],
      violations: [],
      standings: [
        { playerId: 'p-1', displayName: 'A', rank: 1, outcome: 'win', score: 1500, eloDelta: 24, isBot: false },
        { playerId: 'p-2', displayName: 'B', rank: 2, outcome: 'loss', score: 700, eloDelta: -18, isBot: false },
      ],
    };

    // Viewer p-2 sees outcome === 'loss' derived from standings
    const normLoss = normalizeServerVerifiedResult(rawServer, {
      expectedGameSlug: 'gunny',
      localActorId: 'p-2',
      dedupeKey: 'gunny:srv-match-42:r0',
    });
    expect(normLoss).not.toBeNull();
    expect(normLoss?.outcome).toBe('loss');
    expect(normLoss?.verificationSource).toBe('server_verified');

    // Wrong gameSlug rejected
    expect(
      normalizeServerVerifiedResult(rawServer, {
        expectedGameSlug: 'uno',
        localActorId: 'p-1',
        dedupeKey: 'uno:x:r0',
      }),
    ).toBeNull();

    // Missing digest rejected
    expect(
      normalizeServerVerifiedResult({ ...rawServer, digest: '' }, {
        expectedGameSlug: 'gunny',
        localActorId: 'p-1',
        dedupeKey: 'gunny:x:r0',
      }),
    ).toBeNull();

    // Vietnamese-only badge metadata across all 3 tones
    const serverBadgeVi = resolveVerifiedBadgeMeta(normLoss, 'vi');
    expect(serverBadgeVi).toMatchObject({
      tone: 'server',
      label: 'Máy chủ đã xác thực',
      shortDigest: 'DEADBEEF',
    });

    const localBadgeVi = resolveVerifiedBadgeMeta(
      { ...normLoss!, verificationSource: 'local_verified', rankedEligible: false },
      'vi',
    );
    expect(localBadgeVi).toMatchObject({ tone: 'local', label: 'Đã xác thực cục bộ' });

    const warnBadgeVi = resolveVerifiedBadgeMeta(
      { ...normLoss!, integrityPassed: false, violations: ['deck_card_conservation: bad'] },
      'vi',
    );
    expect(warnBadgeVi).toMatchObject({ tone: 'warning', label: 'Cảnh báo xác thực' });
  });

  it('consolidates all 4 games into one shared AudioContext that suspends when hidden and closes on final release', () => {
    const suspendSpy = vi.fn().mockResolvedValue(undefined);
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    let constructedCount = 0;

    const origAudio = window.AudioContext;
    class MockAudioContext {
      state: AudioContextState = 'running';
      suspend = vi.fn(async () => {
        this.state = 'suspended';
        await suspendSpy();
      });
      resume = vi.fn(async () => {
        this.state = 'running';
        await resumeSpy();
      });
      close = vi.fn(async () => {
        this.state = 'closed';
        await closeSpy();
      });
      constructor() {
        constructedCount += 1;
      }
    }
    (window as unknown as { AudioContext: unknown }).AudioContext = MockAudioContext;

    try {
      const releaseA = acquireArcadeAudio();
      const releaseB = acquireArcadeAudio();

      const ctx1 = getSharedArcadeAudioContext();
      const ctx2 = getSharedArcadeAudioContext();
      expect(ctx1).toBe(ctx2);
      expect(constructedCount).toBe(1);

      // Backgrounding suspends the single shared AudioContext
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(suspendSpy).toHaveBeenCalledTimes(1);

      // Restoring foreground resumes it
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(resumeSpy).toHaveBeenCalledTimes(1);

      // Releasing 1 of 2 consumers keeps context alive; releasing final consumer closes it cleanly
      releaseA();
      expect(closeSpy).not.toHaveBeenCalled();
      releaseB();
      expect(closeSpy).toHaveBeenCalledTimes(1);
    } finally {
      (window as unknown as { AudioContext: unknown }).AudioContext = origAudio;
    }
  });

  it('verifies Ludo (Co Ca Ngua HD) local wins, rejects inconsistent winners, and preserves server_verified envelopes', () => {
    const validLocal = verifyLudoResult(
      {
        matchId: 'ludo-local-1',
        mode: 'classic_vn',
        boardTheme: 'royal_wood',
        phase: 'finished',
        winnerId: 'p-1',
        isDraw: false,
        turns: 42,
        totalCaptures: 4,
        durationSec: 210,
        players: [
          {
            id: 'p-1',
            displayName: 'Ky Si 1',
            seatColor: 'red',
            isBot: false,
            horsesFinished: 4,
            captures: 3,
            score: 4800,
            eloDelta: 20,
          },
          {
            id: 'bot-1',
            displayName: 'Bot AI',
            seatColor: 'green',
            isBot: true,
            horsesFinished: 2,
            captures: 1,
            score: 2100,
            eloDelta: -12,
          },
        ],
      },
      { localActorId: 'p-1', isOnline: false },
    );

    expect(validLocal.gameSlug).toBe('ludo');
    expect(validLocal.integrityPassed).toBe(true);
    expect(validLocal.outcome).toBe('win');
    expect(validLocal.verificationSource).toBe('local_verified');
    expect(validLocal.rankedEligible).toBe(false);
    expect(validLocal.digest).toMatch(/^[a-f0-9]{64}$/);

    // Tampered winner with fewer finished horses fails winner_consistent
    const tampered = verifyLudoResult(
      {
        matchId: 'ludo-local-2',
        mode: 'turbo_arcade',
        phase: 'finished',
        winnerId: 'p-1',
        turns: 30,
        durationSec: 120,
        players: [
          {
            id: 'p-1',
            displayName: 'Ky Si 1',
            seatColor: 'red',
            isBot: false,
            horsesFinished: 1,
            captures: 0,
            score: 500,
          },
          {
            id: 'bot-1',
            displayName: 'Bot AI',
            seatColor: 'green',
            isBot: true,
            horsesFinished: 4,
            captures: 2,
            score: 4200,
          },
        ],
      },
      { localActorId: 'p-1', isOnline: false },
    );
    expect(tampered.integrityPassed).toBe(false);
    expect(tampered.violations.some((v) => v.includes('winner_consistent'))).toBe(true);

    // Server-verified envelope preserved cleanly
    const serverEnv = verifyLudoResult(
      {
        matchId: 'ludo-srv-99',
        mode: 'classic_vn',
        phase: 'finished',
        winnerId: 'p-1',
        turns: 50,
        durationSec: 300,
        players: [
          {
            id: 'p-1',
            displayName: 'Ky Si 1',
            seatColor: 'red',
            isBot: false,
            horsesFinished: 4,
            captures: 4,
            score: 5200,
          },
          {
            id: 'p-2',
            displayName: 'Ky Si 2',
            seatColor: 'green',
            isBot: false,
            horsesFinished: 3,
            captures: 2,
            score: 3600,
          },
        ],
      },
      {
        localActorId: 'p-1',
        isOnline: true,
        serverVerifiedResult: {
          schemaVersion: 1,
          gameSlug: 'ludo',
          matchId: 'ludo-srv-99',
          mode: 'online',
          outcome: 'win',
          winnerId: 'p-1',
          winnerTeam: null,
          isDraw: false,
          turns: 50,
          durationSec: 300,
          rankedEligible: true,
          integrityPassed: true,
          verificationSource: 'server_verified',
          digest: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
          verifiedAt: '2026-12-30T02:00:00Z',
          checks: [{ code: 'phase_terminal', passed: true, detail: 'finished' }],
          violations: [],
          standings: [
            { playerId: 'p-1', displayName: 'Ky Si 1', rank: 1, outcome: 'win', score: 5200, eloDelta: 24, isBot: false },
            { playerId: 'p-2', displayName: 'Ky Si 2', rank: 2, outcome: 'loss', score: 3600, eloDelta: -24, isBot: false },
          ],
        },
      },
    );
    expect(serverEnv.verificationSource).toBe('server_verified');
    expect(serverEnv.rankedEligible).toBe(true);
    expect(serverEnv.outcome).toBe('win');
  });
});
