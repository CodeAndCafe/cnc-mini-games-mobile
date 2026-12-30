import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDangerMap, computeBotInput } from '../components/bomber/bomberAi';
import {
  addBlastCell,
  applyBlastDamageNow,
  applyPowerUpToPlayer,
  damagePlayer,
  detonateBomb,
} from '../components/bomber/bomberCombat';
import {
  advanceKonamiBuffer,
  BOMBER_EASTER_EGGS,
  BOMBER_EGGS_STORAGE_KEY,
  isStage11Unlocked,
  KONAMI_SEQUENCE,
  readBomberEggProgress,
} from '../components/bomber/bomberEasterEggs';
import {
  applyBomberInput,
  buildBomberScoreReport,
  createLocalBomberMatch,
  stepBomberMatch,
  toVerifiableBomberState,
  triggerDontPressRed,
  triggerKonamiGold,
} from '../components/bomber/bomberEngine';
import {
  completeBomberRun,
  normalizeServerBomberSnapshot,
  startBomberRun,
  subscribeBomberRoomStream,
} from '../components/bomber/bomberOnlineClient';
import {
  BOMBER_MAP_LIST,
  BOMBER_STAGES,
  parseBomberLayout,
} from '../components/bomber/bomberStages';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  tileIndex,
  tileKey,
  type BomberEasterEggId,
  type BomberOverlayConfig,
} from '../components/bomber/bomberTypes';
import { verifyBomberResult } from '../lib/gameResultVerifier';

function makeConfig(overrides?: Partial<BomberOverlayConfig>): BomberOverlayConfig {
  return {
    mode: 'campaign',
    stage: 1,
    mapId: 'cafe_plaza',
    characterId: 'classic',
    maxPlayers: 4,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-hero',
    playerName: 'Bomber Hero',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-hero',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

describe('Bomber HD Engine: 11 Stages, 7 Maps, Mechanics, Bosses, AI, SSE & All 12 Easter Eggs', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates all 11 campaign stages and 7 arena maps for 15x11 dimensions, safe spawns, and destructible paths', () => {
    expect(BOMBER_STAGES).toHaveLength(11);
    expect(BOMBER_MAP_LIST).toHaveLength(7);

    for (const stage of BOMBER_STAGES) {
      expect(stage.layout).toHaveLength(BOMBER_ROWS);
      for (const row of stage.layout) {
        expect(row).toHaveLength(BOMBER_COLS);
      }
      const st = createLocalBomberMatch(makeConfig({ mode: 'campaign', stage: stage.stageNumber }), 4242);
      expect(st.cols).toBe(BOMBER_COLS);
      expect(st.rows).toBe(BOMBER_ROWS);
      expect(st.grid).toHaveLength(BOMBER_COLS * BOMBER_ROWS);
      // Spawn (1,1) and at least one adjacent cell must be non-solid
      expect(st.grid[tileIndex(1, 1)]).not.toBe('wall');
      const rightClear = st.grid[tileIndex(2, 1)] !== 'wall' && st.grid[tileIndex(2, 1)] !== 'brick';
      const downClear = st.grid[tileIndex(1, 2)] !== 'wall' && st.grid[tileIndex(1, 2)] !== 'brick';
      expect(rightClear || downClear).toBe(true);
      expect(st.enemies.length).toBeGreaterThan(0);

      // BFS reachability across walkable + destructible tiles from (1,1) reaches at least one enemy
      const seen = new Set<string>(['1,1']);
      const q: Array<{ c: number; r: number }> = [{ c: 1, r: 1 }];
      while (q.length > 0) {
        const cur = q.shift()!;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nc = cur.c + dc;
          const nr = cur.r + dr;
          if (nc < 0 || nc >= BOMBER_COLS || nr < 0 || nr >= BOMBER_ROWS) continue;
          const k = tileKey(nc, nr);
          if (seen.has(k)) continue;
          const t = st.grid[tileIndex(nc, nr)];
          if (t === 'wall' || t === 'crush') continue;
          seen.add(k);
          q.push({ c: nc, r: nr });
        }
      }
      expect(st.enemies.some((e) => seen.has(tileKey(e.col, e.row)))).toBe(true);
    }

    // Stage 11 crates carry 404/500/NaN/TODO tags
    const s11 = createLocalBomberMatch(makeConfig({ stage: 11 }), 404);
    const tags = Object.values(s11.crateTags);
    expect(tags.length).toBeGreaterThan(0);
    expect(tags).toEqual(expect.arrayContaining(['404', '500', 'NaN', 'TODO']));

    // All 7 arena maps parse cleanly with 4-player spawns
    for (const m of BOMBER_MAP_LIST) {
      const parsed = parseBomberLayout(m.layout);
      expect(parsed).toHaveLength(BOMBER_COLS * BOMBER_ROWS);
      const arena = createLocalBomberMatch(
        makeConfig({ mode: 'ai_battle', mapId: m.id, maxPlayers: 4 }),
        777,
      );
      expect(arena.players).toHaveLength(4);
    }
  });

  it('triggers 3x3 barrel blasts and 5+ chain domino explosions unlocking domino_oppenheimer', () => {
    const st = createLocalBomberMatch(makeConfig({ stage: 1 }), 100);
    const hero = st.players[0];
    hero.invulnTimer = 0;
    hero.flameRange = 3;

    // Clear row 5 and place 4 barrels + 1 player bomb in a tight line for 5+ chain
    for (let c = 2; c <= 10; c += 1) st.grid[tileIndex(c, 5)] = 'empty';
    st.grid[tileIndex(3, 5)] = 'barrel';
    st.grid[tileIndex(4, 5)] = 'barrel';
    st.grid[tileIndex(5, 5)] = 'barrel';
    st.grid[tileIndex(6, 5)] = 'barrel';
    st.grid[tileIndex(3, 4)] = 'brick'; // diagonal/adjacent cell destroyed by 3x3 barrel blast

    hero.x = 2.5;
    hero.y = 5.5;
    hero.col = 2;
    hero.row = 5;
    applyBomberInput(st, hero.id, {
      moveDir: null,
      plantBomb: true,
      detonateRemote: false,
      throwBomb: false,
    });
    expect(st.bombs).toHaveLength(1);
    const bombId = st.bombs[0].id;
    const chainCount = detonateBomb(st, bombId);

    expect(chainCount).toBeGreaterThanOrEqual(5);
    expect(st.maxChainThisMatch).toBeGreaterThanOrEqual(5);
    expect(st.grid[tileIndex(3, 4)]).toBe('empty'); // 3x3 barrel explosion broke brick!
    expect(st.easterEggsTriggered).toContain('domino_oppenheimer');
  });

  it('supports bomb kick sliding across floor/ice/conveyors, portal A<->B teleportation, and portal_trickshot kill', () => {
    const st = createLocalBomberMatch(makeConfig({ stage: 4 }), 200);
    const hero = st.players[0];
    hero.hasKick = true;
    hero.bombsMax = 3;

    // Build clean test corridor on row 5: hero at (2,5), bomb at (3,5), portal_a at (5,5), portal_b at (11,5), enemy at (12,5)
    for (let c = 1; c <= 13; c += 1) st.grid[tileIndex(c, 5)] = 'empty';
    st.grid[tileIndex(4, 5)] = 'ice';
    st.grid[tileIndex(5, 5)] = 'portal_a';
    st.grid[tileIndex(11, 5)] = 'portal_b';
    // Clear other portals so pairing is deterministic
    for (let r = 0; r < BOMBER_ROWS; r += 1) {
      for (let c = 0; c < BOMBER_COLS; c += 1) {
        if ((c === 5 && r === 5) || (c === 11 && r === 5)) continue;
        const idx = tileIndex(c, r);
        if (st.grid[idx] === 'portal_a' || st.grid[idx] === 'portal_b') st.grid[idx] = 'empty';
      }
    }

    st.enemies = st.enemies.slice(0, 1);
    const target = st.enemies[0];
    target.kind = 'slime';
    target.hp = 1;
    target.x = 12.5;
    target.y = 5.5;
    target.col = 12;
    target.row = 5;
    target.speed = 0;

    // Plant bomb at (3,5)
    hero.x = 3.5;
    hero.y = 5.5;
    hero.col = 3;
    hero.row = 5;
    applyBomberInput(st, hero.id, { moveDir: null, plantBomb: true, detonateRemote: false, throwBomb: false });
    expect(st.bombs).toHaveLength(1);
    st.bombs[0].passableByOwner = false;

    // Move hero to (2,5) and walk right into bomb to kick it
    hero.x = 2.68;
    hero.y = 5.5;
    hero.col = 2;
    hero.row = 5;
    stepBomberMatch(st, 0.05, {
      [hero.id]: { moveDir: 'right', plantBomb: false, detonateRemote: false, throwBomb: false },
    });
    expect(st.bombs[0].sliding).not.toBeNull();

    // Advance simulation until bomb teleports through portal_a -> portal_b
    let teleported = false;
    for (let i = 0; i < 40; i += 1) {
      stepBomberMatch(st, 0.03, {
        [hero.id]: { moveDir: null, plantBomb: false, detonateRemote: false, throwBomb: false },
      });
      if (st.bombs[0]?.kickedThroughPortal) {
        teleported = true;
        break;
      }
    }
    expect(teleported).toBe(true);
    expect(st.bombs[0].col).toBeGreaterThanOrEqual(11);

    // Detonate teleported bomb right next to enemy -> triggers portal_trickshot!
    detonateBomb(st, st.bombs[0].id);
    expect(target.alive).toBe(false);
    expect(st.easterEggsTriggered).toContain('portal_trickshot');
  });

  it('handles conveyors, ice slide, cracked->lava collapse, switch/gate toggle, laser cycle, pierce, ice freeze, remote detonate & throw', () => {
    // 1. Conveyor + Switch + Gate (Stage 3)
    const st3 = createLocalBomberMatch(makeConfig({ stage: 3 }), 301);
    const p3 = st3.players[0];
    expect(st3.gatesOpen).toBe(false);
    // Walk onto switch at (6,3)
    st3.grid[tileIndex(5, 3)] = 'empty';
    st3.grid[tileIndex(6, 3)] = 'switch';
    p3.x = 5.7;
    p3.y = 3.5;
    p3.col = 5;
    p3.row = 3;
    for (let i = 0; i < 8; i += 1) {
      stepBomberMatch(st3, 0.04, {
        [p3.id]: { moveDir: 'right', plantBomb: false, detonateRemote: false, throwBomb: false },
      });
    }
    expect(st3.gatesOpen).toBe(true);

    // Conveyor pushes resting bomb
    st3.grid[tileIndex(4, 1)] = 'conveyor_r';
    st3.grid[tileIndex(5, 1)] = 'conveyor_r';
    st3.grid[tileIndex(6, 1)] = 'empty';
    p3.x = 4.5;
    p3.y = 1.5;
    p3.col = 4;
    p3.row = 1;
    applyBomberInput(st3, p3.id, { moveDir: null, plantBomb: true, detonateRemote: false, throwBomb: false });
    const startX = st3.bombs[0].x;
    for (let i = 0; i < 12; i += 1) stepBomberMatch(st3, 0.04);
    expect(st3.bombs[0].x).toBeGreaterThan(startX + 0.5);

    // 2. Ice floor sliding momentum
    const st2 = createLocalBomberMatch(makeConfig({ stage: 2 }), 302);
    const p2 = st2.players[0];
    for (let c = 2; c <= 6; c += 1) st2.grid[tileIndex(c, 3)] = 'ice';
    p2.x = 2.5;
    p2.y = 3.5;
    p2.col = 2;
    p2.row = 3;
    stepBomberMatch(st2, 0.04, {
      [p2.id]: { moveDir: 'right', plantBomb: false, detonateRemote: false, throwBomb: false },
    });
    const xAfterTap = p2.x;
    // Release input; player keeps sliding on ice!
    stepBomberMatch(st2, 0.05, {
      [p2.id]: { moveDir: null, plantBomb: false, detonateRemote: false, throwBomb: false },
    });
    expect(p2.x).toBeGreaterThan(xAfterTap);

    // 3. Cracked floor -> Lava collapse + Lava vent cycle
    const st5 = createLocalBomberMatch(makeConfig({ stage: 5 }), 305);
    const p5 = st5.players[0];
    st5.grid[tileIndex(2, 1)] = 'cracked';
    st5.grid[tileIndex(3, 1)] = 'empty';
    p5.x = 2.6;
    p5.y = 1.5;
    p5.col = 2;
    p5.row = 1;
    for (let i = 0; i < 10; i += 1) {
      stepBomberMatch(st5, 0.04, {
        [p5.id]: { moveDir: 'right', plantBomb: false, detonateRemote: false, throwBomb: false },
      });
    }
    expect(st5.grid[tileIndex(2, 1)]).toBe('lava');

    // 4. Laser cycle in Stage 8 + Pierce bomb piercing through bricks
    const st8 = createLocalBomberMatch(makeConfig({ stage: 8 }), 308);
    st8.laserCycleTimer = 4.95;
    stepBomberMatch(st8, 0.05);
    stepBomberMatch(st8, 0.05);
    expect(st8.laserActive).toBe(true);
    expect(st8.blasts.some((b) => b.kind === 'laser')).toBe(true);

    const p8 = st8.players[0];
    p8.hasPierce = true;
    p8.flameRange = 4;
    st8.grid[tileIndex(3, 5)] = 'empty';
    st8.grid[tileIndex(4, 5)] = 'brick';
    st8.grid[tileIndex(5, 5)] = 'brick';
    p8.x = 3.5;
    p8.y = 5.5;
    p8.col = 3;
    p8.row = 5;
    applyBomberInput(st8, p8.id, { moveDir: null, plantBomb: true, detonateRemote: false, throwBomb: false });
    detonateBomb(st8, st8.bombs[0].id);
    expect(st8.grid[tileIndex(4, 5)]).toBe('empty');
    expect(st8.grid[tileIndex(5, 5)]).toBe('empty'); // pierced through both bricks!

    // 5. Ice bomb freezes enemy for 3.5s
    const stIce = createLocalBomberMatch(makeConfig({ stage: 2 }), 309);
    const pIce = stIce.players[0];
    pIce.hasIceBomb = true;
    const bossOrTough = stIce.enemies[0];
    bossOrTough.hp = 3;
    bossOrTough.x = 3.5;
    bossOrTough.y = 1.5;
    bossOrTough.col = 3;
    bossOrTough.row = 1;
    stIce.grid[tileIndex(2, 1)] = 'empty';
    stIce.grid[tileIndex(3, 1)] = 'empty';
    pIce.x = 2.5;
    pIce.y = 1.5;
    pIce.col = 2;
    pIce.row = 1;
    applyBomberInput(stIce, pIce.id, { moveDir: null, plantBomb: true, detonateRemote: false, throwBomb: false });
    detonateBomb(stIce, stIce.bombs[0].id);
    expect(bossOrTough.freezeTimer).toBeGreaterThanOrEqual(3.4);

    // 6. Remote detonate (E) & Throw bomb (F) arcing over wall
    const st9 = createLocalBomberMatch(makeConfig({ stage: 9 }), 310);
    const p9 = st9.players[0];
    p9.hasRemote = true;
    p9.hasThrow = true;
    p9.facing = 'right';
    st9.grid[tileIndex(2, 1)] = 'empty';
    st9.grid[tileIndex(3, 1)] = 'wall';
    st9.grid[tileIndex(5, 1)] = 'empty';
    p9.x = 2.5;
    p9.y = 1.5;
    p9.col = 2;
    p9.row = 1;
    applyBomberInput(st9, p9.id, { moveDir: null, plantBomb: false, detonateRemote: false, throwBomb: true });
    expect(st9.bombs).toHaveLength(1);
    expect(st9.bombs[0].thrown).not.toBeNull();
    // Advance flight until landed over wall
    for (let i = 0; i < 12; i += 1) stepBomberMatch(st9, 0.04);
    expect(st9.bombs[0].thrown).toBeNull();
    expect(st9.bombs[0].col).toBe(5);
    // Remote detonate immediately
    applyBomberInput(st9, p9.id, { moveDir: null, plantBomb: false, detonateRemote: true, throwBomb: false });
    expect(st9.bombs).toHaveLength(0);
    expect(st9.blasts.length).toBeGreaterThan(0);
  });

  it('enforces Shielded Knight frontal armor and Boss phase transitions (Golem 6HP, King 10HP, Friday Boss)', () => {
    // Shielded Knight (Stage 7) blocks frontal blast and takes rear blast
    const st7 = createLocalBomberMatch(makeConfig({ stage: 7 }), 407);
    const knight = st7.enemies.find((e) => e.kind === 'knight')!;
    knight.hp = 2;
    knight.facing = 'left'; // facing left (-1, 0)
    knight.x = 7.5;
    knight.y = 5.5;
    knight.col = 7;
    knight.row = 5;
    knight.invulnTimer = 0;

    // Blast traveling right (+1, 0) hits the knight's left-facing front -> BLOCKED!
    addBlastCell(st7, 7, 5, st7.players[0].id, 'fire', false, false, 1, 0);
    applyBlastDamageNow(st7);
    expect(knight.hp).toBe(2);

    // Clear invuln & hit from rear (blast traveling left -1, 0) -> DAMAGES!
    knight.invulnTimer = 0;
    st7.blasts = [];
    addBlastCell(st7, 7, 5, st7.players[0].id, 'fire', false, false, -1, 0);
    applyBlastDamageNow(st7);
    expect(knight.hp).toBe(1);

    // Mid-Boss Golem (Stage 5): 6 HP -> Phase 2 at 50% HP spawns minions
    const st5 = createLocalBomberMatch(makeConfig({ stage: 5 }), 405);
    const golem = st5.enemies.find((e) => e.kind === 'boss_golem')!;
    expect(golem.maxHp).toBe(6);
    const initialEnemies = st5.enemies.length;
    for (let hit = 0; hit < 3; hit += 1) {
      golem.invulnTimer = 0;
      st5.blasts = [];
      addBlastCell(st5, golem.col, golem.row, st5.players[0].id, 'fire', true);
      applyBlastDamageNow(st5);
    }
    expect(golem.hp).toBe(3);
    expect(golem.bossPhase).toBe(2);
    expect(st5.enemies.length).toBeGreaterThan(initialEnemies);

    // Final Boss Vua Bom CNC (Stage 10): 10 HP -> Phase 2 & Phase 3 shrinking arena
    const st10 = createLocalBomberMatch(makeConfig({ stage: 10 }), 410);
    const king = st10.enemies.find((e) => e.kind === 'boss_king')!;
    expect(king.maxHp).toBe(10);
    for (let hit = 0; hit < 6; hit += 1) {
      king.invulnTimer = 0;
      st10.blasts = [];
      addBlastCell(st10, king.col, king.row, st10.players[0].id, 'fire', true);
      applyBlastDamageNow(st10);
    }
    expect(king.hp).toBe(4);
    expect(king.bossPhase).toBe(3);
    expect(st10.suddenDeathStarted).toBe(true);

    // Stage 11 Memory Leak splits on death + Boss Deploy Thu 6 exists
    const st11 = createLocalBomberMatch(makeConfig({ stage: 11 }), 411);
    const friday = st11.enemies.find((e) => e.kind === 'boss_friday')!;
    expect(friday.maxHp).toBe(10);
    const leak = st11.enemies.find((e) => e.kind === 'mem_leak')!;
    const beforeSplit = st11.enemies.length;
    addBlastCell(st11, leak.col, leak.row, st11.players[0].id, 'fire', true);
    applyBlastDamageNow(st11);
    expect(leak.alive).toBe(false);
    expect(st11.enemies.length).toBeGreaterThan(beforeSplit);
  });

  it('guides AI bots safely away from bomb danger maps across difficulties', () => {
    const st = createLocalBomberMatch(
      makeConfig({ mode: 'ai_battle', mapId: 'cafe_plaza', maxPlayers: 2, aiDifficulty: 'hard' }),
      500,
    );
    const bot = st.players.find((p) => p.isBot)!;
    // Clear around bot at (13, 9) and drop a ticking bomb right under bot
    st.grid[tileIndex(12, 9)] = 'empty';
    st.grid[tileIndex(13, 8)] = 'empty';
    st.grid[tileIndex(12, 8)] = 'empty';
    bot.x = 13.5;
    bot.y = 9.5;
    bot.col = 13;
    bot.row = 9;
    applyBomberInput(st, bot.id, { moveDir: null, plantBomb: true, detonateRemote: false, throwBomb: false });

    const danger = buildDangerMap(st);
    expect(danger[tileIndex(13, 9)]).toBe(2);
    expect(danger[tileIndex(12, 8)]).toBe(0);

    const decision = computeBotInput(st, bot, 'hard');
    expect(decision.moveDir).not.toBeNull();
    expect(decision.plantBomb).toBe(false);
  });

  it('triggers ALL 12 Easter Eggs in-engine and persists them in cnc_minigame_bomber_eggs', () => {
    const st = createLocalBomberMatch(makeConfig({ stage: 1 }), 600);
    const hero = st.players[0];

    // 1. konami_gold (verify sequence helper + trigger)
    let buf: string[] = [];
    let matched = false;
    for (const k of KONAMI_SEQUENCE) {
      const res = advanceKonamiBuffer(buf, k);
      buf = res.nextBuffer;
      if (res.matched) matched = true;
    }
    expect(matched).toBe(true);
    triggerKonamiGold(st, hero.id);
    expect(hero.characterId).toBe('golden');
    expect(st.rainbowTrail).toBe(true);

    // 2. dont_press_red
    triggerDontPressRed(st, hero.id);

    // 3. phin_coffee_rush
    applyPowerUpToPlayer(st, hero, 'phin_coffee');
    expect(hero.caffeineTimer).toBeGreaterThan(0);

    // 4. rubber_duck
    applyPowerUpToPlayer(st, hero, 'rubber_duck');
    expect(hero.duckFamiliar).toBe(true);

    // 5. exploding_kitten_bomb
    applyPowerUpToPlayer(st, hero, 'kitten_bomb');
    expect(hero.nextBombKitten).toBe(true);

    // 6. uno_reverse_panic
    applyPowerUpToPlayer(st, hero, 'uno_reverse');
    expect(st.enemies.every((e) => e.panicTimer > 0)).toBe(true);

    // 7. monopoly_jackpot
    const scoreBefore = hero.score;
    applyPowerUpToPlayer(st, hero, 'monopoly_box');
    expect(hero.score).toBeGreaterThanOrEqual(scoreBefore + 2000);
    expect(hero.hasShield).toBe(true);

    // 8. gunny_chicken_toss
    applyPowerUpToPlayer(st, hero, 'gunny_chicken');
    expect(hero.hasThrow).toBe(true);

    // 9. domino_oppenheimer (chain 5+)
    for (let c = 2; c <= 7; c += 1) st.grid[tileIndex(c, 5)] = 'empty';
    st.grid[tileIndex(3, 5)] = 'barrel';
    st.grid[tileIndex(4, 5)] = 'barrel';
    st.grid[tileIndex(5, 5)] = 'barrel';
    st.grid[tileIndex(6, 5)] = 'barrel';
    hero.x = 2.5;
    hero.y = 5.5;
    hero.col = 2;
    hero.row = 5;
    applyBomberInput(st, hero.id, { moveDir: null, plantBomb: true, detonateRemote: false, throwBomb: false });
    detonateBomb(st, st.bombs[0].id);

    // 10. portal_trickshot
    const enemy = st.enemies[0];
    enemy.alive = true;
    enemy.hp = 1;
    enemy.invulnTimer = 0;
    addBlastCell(st, enemy.col, enemy.row, hero.id, 'fire', true, true);
    applyBlastDamageNow(st);

    // 11. afk_coffee_nap (15s idle)
    hero.alive = true;
    hero.invulnTimer = 99;
    hero.afkTimer = 14.98;
    stepBomberMatch(st, 0.05, {
      [hero.id]: { moveDir: null, plantBomb: false, detonateRemote: false, throwBomb: false },
    });
    expect(hero.afkNapTriggered).toBe(true);

    // 12. self_deploy_friday (3 self-KOs)
    for (let k = 0; k < 3; k += 1) {
      hero.alive = true;
      hero.hp = 1;
      hero.hasShield = false;
      hero.duckFamiliar = false;
      hero.invulnTimer = 0;
      damagePlayer(st, hero, hero.id, false);
    }

    const expectedIds: BomberEasterEggId[] = BOMBER_EASTER_EGGS.map((e) => e.id);
    expect(expectedIds).toHaveLength(12);
    for (const id of expectedIds) {
      expect(st.easterEggsTriggered).toContain(id);
    }

    const persisted = readBomberEggProgress();
    expect(persisted.unlocked).toHaveLength(12);
    expect(isStage11Unlocked(persisted)).toBe(true);
    expect(window.localStorage.getItem(BOMBER_EGGS_STORAGE_KEY)).toBeTruthy();
  });

  it('passes verifyBomberResult cleanly for campaign victory, defeat, and arena draw', () => {
    const cfg = makeConfig({ mode: 'campaign', stage: 1 });
    const st = createLocalBomberMatch(cfg, 888);
    // Eliminate all enemies -> campaign victory
    for (const e of st.enemies) e.alive = false;
    stepBomberMatch(st, 0.04);
    expect(st.phase).toBe('victory');

    const env = verifyBomberResult(toVerifiableBomberState(st), {
      localActorId: cfg.myPlayerId ?? null,
      isOnline: false,
      rematchKey: 0,
    });
    expect(env.integrityPassed).toBe(true);
    expect(env.outcome).toBe('win');

    const report = buildBomberScoreReport(st, cfg, env, true);
    expect(report.game).toBe('bomber');
    expect(report.won).toBe(true);
    expect(report.dedupeKey).toBe(env.dedupeKey);
    expect(report.verifiedResult).toBe(env);

    // Arena mutual KO -> valid draw
    const arenaCfg = makeConfig({ mode: 'ai_battle', maxPlayers: 2 });
    const arena = createLocalBomberMatch(arenaCfg, 889);
    for (const p of arena.players) p.alive = false;
    stepBomberMatch(arena, 0.04);
    expect(arena.phase).toBe('draw');
    const drawEnv = verifyBomberResult(toVerifiableBomberState(arena), {
      localActorId: arenaCfg.myPlayerId ?? null,
      isOnline: false,
    });
    expect(drawEnv.integrityPassed).toBe(true);
    expect(drawEnv.isDraw).toBe(true);
  });

  it('subscribes to Bomber SSE stream, handles room_closed cleanly, and supports graceful Campaign run fallback', async () => {
    const listeners = new Map<string, Array<(evt: MessageEvent) => void>>();
    const closeSpy = vi.fn();

    class MockEventSource {
      url: string;
      constructor(url: string) {
        this.url = url;
      }
      addEventListener(type: string, cb: (evt: MessageEvent) => void) {
        const list = listeners.get(type) ?? [];
        list.push(cb);
        listeners.set(type, list);
      }
      close = closeSpy;
    }

    const origES = globalThis.EventSource;
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockEventSource;

    try {
      const onSnapshot = vi.fn();
      const onRematch = vi.fn();
      const onRoomClosed = vi.fn();
      const cfg = makeConfig({
        mode: 'online_pvp',
        roomId: 'room-bm-42',
        accessToken: 'tok-123',
      });

      const unsub = subscribeBomberRoomStream(cfg, onSnapshot, onRematch, onRoomClosed);

      // Emit state_update
      const sampleState = createLocalBomberMatch(cfg, 900);
      const stateEvt = {
        data: JSON.stringify({
          id: 'room-bm-42',
          roomCode: 'BM42',
          status: 'playing',
          version: 5,
          gameState: sampleState,
        }),
      } as MessageEvent;
      for (const cb of listeners.get('state_update') ?? []) cb(stateEvt);
      expect(onSnapshot).toHaveBeenCalledTimes(1);

      // Emit room_closed -> closes EventSource immediately and triggers onRoomClosed
      const closedEvt = { data: JSON.stringify({ reason: 'host_left' }) } as MessageEvent;
      for (const cb of listeners.get('room_closed') ?? []) cb(closedEvt);
      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(onRoomClosed).toHaveBeenCalledWith('host_left');

      // Further packets after room_closed are ignored
      for (const cb of listeners.get('state_update') ?? []) cb(stateEvt);
      expect(onSnapshot).toHaveBeenCalledTimes(1);

      unsub();
    } finally {
      (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
    }

    // Campaign run sync offline fallback returns null cleanly without throwing
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network_offline'));
    const startRes = await startBomberRun(makeConfig({ mode: 'campaign', stage: 1 }));
    expect(startRes).toBeNull();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ matchId: 'run-1', score: 1500, eloDelta: 14, verifiedResult: null }), {
        status: 200,
      }),
    );
    const doneRes = await completeBomberRun(makeConfig({ mode: 'campaign', stage: 1 }), 'run-1', {
      victory: true,
      won: true,
      stageReached: 1,
      stageCleared: 1,
      bossKilled: false,
      monstersKilled: 4,
      cratesBroken: 6,
      powerupsCollected: 3,
      easterEggsFound: 1,
      easterEggIds: ['phin_coffee_rush'],
      comboMax: 3,
      survivalTimeSec: 45,
      durationSec: 45,
      clientScore: 1500,
    });
    expect(doneRes).toMatchObject({ matchId: 'run-1', score: 1500, eloDelta: 14 });

    // Normalize Go backend 2D ProjectedGameState (crate -> brick, explosions, powerUps, match_over)
    const grid2d = Array.from({ length: BOMBER_ROWS }, (_, r) =>
      Array.from({ length: BOMBER_COLS }, (__, c) =>
        r === 0 || r === BOMBER_ROWS - 1 || c === 0 || c === BOMBER_COLS - 1
          ? 'wall'
          : r === 1 && c === 3
            ? 'crate'
            : 'empty',
      ),
    );
    const goSnap = normalizeServerBomberSnapshot({
      room: {
        id: 'rm-go-1',
        roomCode: 'GO42',
        status: 'playing',
        mode: 'online_pvp',
        mapId: 'cafe_plaza',
        maxPlayers: 2,
        aiDifficulty: 'medium',
        hostActorId: 'p-1',
        version: 7,
        gameState: {
          matchId: 'rm-go-1',
          mode: 'online_pvp',
          mapId: 'cafe_plaza',
          phase: 'playing',
          tick: 24,
          cols: 15,
          rows: 11,
          grid: grid2d,
          players: [
            { id: 'p-1', playerType: 'guest', displayName: 'Hero', characterId: 'classic', x: 1, y: 1, alive: true, maxBombs: 3, flameRange: 2, speed: 3, canKick: true, canThrow: true, score: 500, kills: 1, cratesBroken: 2, powerupsCollected: 1 },
            { id: 'bot-1', playerType: 'bot', displayName: 'Bot', characterId: 'ninja', isBot: true, x: 13, y: 9, alive: true, maxBombs: 2, flameRange: 2, speed: 3, score: 100, kills: 0, cratesBroken: 0, powerupsCollected: 0 },
          ],
          bombs: [{ id: 1, ownerId: 'p-1', x: 2, y: 1, range: 2, fuseTicks: 18, iceBomb: true }],
          explosions: [{ x: 4, y: 1, ownerId: 'p-1', ttl: 4, iceBomb: true }],
          powerUps: [{ id: 9, x: 5, y: 1, kind: 'kick' }],
          suddenDeathActive: false,
          comboMax: 3,
        },
      },
    });
    expect(goSnap).not.toBeNull();
    expect(goSnap?.gameState?.grid[tileIndex(3, 1)]).toBe('brick');
    expect(goSnap?.gameState?.players[0].hasKick).toBe(true);
    expect(goSnap?.gameState?.players[0].bombsMax).toBe(3);
    expect(goSnap?.gameState?.bombs[0].kind).toBe('ice');
    expect(goSnap?.gameState?.blasts[0].kind).toBe('ice');
    expect(goSnap?.gameState?.visibleItems[0].kind).toBe('kick');
  });
});
