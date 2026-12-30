import { computeBotInput, stepEnemies } from './bomberAi';
import {
  applyBlastDamageNow,
  applyPowerUpToPlayer,
  nextRand,
  pushFx,
  spawnEnemy,
  stepEnvironmentalHazards,
  triggerEasterEggInState,
} from './bomberCombat';
import {
  detonateRemoteForPlayer,
  movePlayer,
  plantBombForPlayer,
  spawnNextSurvivalWave,
  stepBombs,
  stepSuddenDeath,
  throwBombForPlayer,
} from './bomberMovement';
import {
  generateFreshLocalMatchId,
  type BomberVerifiableState,
  type GameResultEnvelope,
} from '../../lib/gameResultVerifier';
import {
  ARENA_SPAWN_POINTS,
  getBomberMapSpec,
  getBomberStage,
  isSpawnSafeCell,
  parseBomberLayout,
} from './bomberStages';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  inBounds,
  tileIndex,
  tileKey,
  type BomberAiDifficulty,
  type BomberCharacterId,
  type BomberGameState,
  type BomberInputState,
  type BomberOverlayConfig,
  type BomberOverlayScoreReport,
  type BomberPlayerState,
  type BomberPowerUpKind,
} from './bomberTypes';

const SERVER_404_CRATE_TAGS = ['404', '500', 'NaN', 'TODO'] as const;
const ARENA_POWERUPS: readonly BomberPowerUpKind[] = [
  'bomb',
  'flame',
  'speed',
  'shield',
  'kick',
  'throw',
  'remote',
  'pierce',
  'ice_bomb',
  'star',
  'skull',
];

function createPlayer(params: {
  id: string;
  playerType: 'user' | 'guest' | 'bot';
  playerId?: string | null;
  displayName: string;
  characterId: BomberCharacterId;
  col: number;
  row: number;
  isBot: boolean;
  botDifficulty?: BomberAiDifficulty;
  hp?: number;
}): BomberPlayerState {
  return {
    id: params.id,
    playerType: params.playerType,
    playerId: params.playerId ?? null,
    displayName: params.displayName,
    characterId: params.characterId,
    x: params.col + 0.5,
    y: params.row + 0.5,
    col: params.col,
    row: params.row,
    facing: 'down',
    alive: true,
    hp: params.hp ?? 1,
    maxHp: params.hp ?? 1,
    isBot: params.isBot,
    botDifficulty: params.botDifficulty,
    bombsMax: 2,
    bombsPlaced: 0,
    flameRange: params.characterId === 'barista' ? 3 : 2,
    speed: params.characterId === 'ninja' ? 4.35 : 3.85,
    hasShield: params.characterId === 'golden',
    hasKick: params.characterId === 'glitch',
    hasThrow: false,
    hasRemote: params.characterId === 'cyber',
    hasPierce: false,
    hasIceBomb: false,
    invulnTimer: 0.6,
    caffeineTimer: 0,
    skullCurse: null,
    skullTimer: 0,
    duckFamiliar: false,
    nextBombKitten: false,
    nextThrowChicken: false,
    afkTimer: 0,
    afkNapTriggered: false,
    score: 0,
    kills: 0,
    monstersKilled: 0,
    cratesBroken: 0,
    powerupsCollected: 0,
    selfKills: 0,
    eliminatedOrder: 0,
    portalCooldown: 0,
    slideDir: null,
    lastTileKey: tileKey(params.col, params.row),
  };
}

export function createLocalBomberMatch(
  config: BomberOverlayConfig,
  seed?: number,
): BomberGameState {
  const isCampaignOrSurvival = config.mode === 'campaign' || config.mode === 'survival';
  const stageSpec = getBomberStage(config.stage || 1);
  const mapSpec = getBomberMapSpec(isCampaignOrSurvival ? stageSpec.mapId : config.mapId);
  const grid = parseBomberLayout(isCampaignOrSurvival ? stageSpec.layout : mapSpec.layout);

  const initialSeed =
    typeof seed === 'number' && Number.isFinite(seed) && seed !== 0
      ? Math.floor(seed)
      : Math.floor(Date.now() % 2147483647) || 1337;

  const state: BomberGameState = {
    matchId: generateFreshLocalMatchId('bomber'),
    mode: config.mode,
    mapId: isCampaignOrSurvival ? stageSpec.mapId : mapSpec.id,
    stageNumber: isCampaignOrSurvival ? stageSpec.stageNumber : 0,
    stageNameVi: isCampaignOrSurvival ? stageSpec.nameVi : mapSpec.nameVi,
    difficulty: config.aiDifficulty,
    phase: 'playing',
    tick: 0,
    elapsedSec: 0,
    timeLimitSec: isCampaignOrSurvival ? stageSpec.timeLimitSec : 180,
    survivalWave: 1,
    cols: BOMBER_COLS,
    rows: BOMBER_ROWS,
    grid,
    crateTags: {},
    hiddenItems: {},
    visibleItems: [],
    players: [],
    enemies: [],
    bombs: [],
    blasts: [],
    gatesOpen: false,
    hasLavaCycle: Boolean(isCampaignOrSurvival ? stageSpec.hasLavaCycle : mapSpec.hasLavaCycle),
    lavaCycleTimer: 0,
    lavaTelegraph: false,
    lavaActive: false,
    hasLaserCycle: Boolean(isCampaignOrSurvival ? stageSpec.hasLaserCycle : mapSpec.hasLaserCycle),
    laserCycleTimer: 0,
    laserTelegraph: false,
    laserActive: false,
    torchlightRadius: isCampaignOrSurvival ? (stageSpec.torchlightRadius ?? 0) : (mapSpec.torchlightRadius ?? 0),
    suddenDeathStarted: false,
    suddenDeathStep: 0,
    suddenDeathTimer: 0,
    maxChainThisMatch: 0,
    starsEarned: 0,
    winnerId: null,
    isDraw: false,
    bossKilled: false,
    easterEggsTriggered: [],
    bugShardsFound: 0,
    rainbowTrail: config.characterId === 'golden',
    eventSeq: 0,
    events: [],
    rngState: initialSeed,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    nextEntityId: 1,
    version: 1,
  };

  const clearSpawn = (col: number, row: number) => {
    for (const s of [
      { c: col, r: row },
      { c: col + 1, r: row },
      { c: col, r: row + 1 },
      { c: col - 1, r: row },
      { c: col, r: row - 1 },
    ]) {
      if (inBounds(s.c, s.r)) {
        const idx = tileIndex(s.c, s.r);
        if (state.grid[idx] === 'brick' || state.grid[idx] === 'barrel' || state.grid[idx] === 'mine') {
          state.grid[idx] = 'empty';
        }
      }
    }
  };

  const localId = config.myPlayerId || config.playerId || 'bomber-self';
  state.players.push(
    createPlayer({
      id: localId,
      playerType: config.playerType,
      playerId: config.playerId,
      displayName: config.playerName || 'Bomber Player',
      characterId: config.characterId,
      col: ARENA_SPAWN_POINTS[0].col,
      row: ARENA_SPAWN_POINTS[0].row,
      isBot: false,
      hp: config.mode === 'campaign' ? 2 : 1,
    }),
  );
  clearSpawn(ARENA_SPAWN_POINTS[0].col, ARENA_SPAWN_POINTS[0].row);

  if (config.mode === 'ai_battle' || config.mode === 'online_pvp') {
    const botChars: BomberCharacterId[] = ['cyber', 'ninja', 'barista'];
    const botNames = ['Bot Cyber', 'Bot Ninja', 'Bot Barista'];
    const total = Math.max(2, Math.min(4, config.maxPlayers));
    for (let i = 1; i < total; i += 1) {
      const sp = ARENA_SPAWN_POINTS[i] ?? ARENA_SPAWN_POINTS[1];
      clearSpawn(sp.col, sp.row);
      state.players.push(
        createPlayer({
          id: `bot_${i}`,
          playerType: 'bot',
          displayName: botNames[(i - 1) % botNames.length],
          characterId: botChars[(i - 1) % botChars.length],
          col: sp.col,
          row: sp.row,
          isBot: true,
          botDifficulty: config.aiDifficulty,
        }),
      );
    }
  } else {
    for (const esp of stageSpec.enemies) {
      spawnEnemy(state, esp.kind, esp.col, esp.row);
    }
  }

  const brickCells: Array<{ col: number; row: number }> = [];
  let tagCounter = 0;
  for (let r = 1; r < BOMBER_ROWS - 1; r += 1) {
    for (let c = 1; c < BOMBER_COLS - 1; c += 1) {
      if (state.grid[tileIndex(c, r)] === 'brick') {
        brickCells.push({ col: c, row: r });
        if (isCampaignOrSurvival && stageSpec.tagServerCrates) {
          state.crateTags[tileKey(c, r)] = SERVER_404_CRATE_TAGS[tagCounter % SERVER_404_CRATE_TAGS.length];
          tagCounter += 1;
        }
      }
    }
  }

  if (isCampaignOrSurvival) {
    for (const sc of stageSpec.secretCrates) {
      if (inBounds(sc.col, sc.row) && !isSpawnSafeCell(sc.col, sc.row)) {
        const idx = tileIndex(sc.col, sc.row);
        if (state.grid[idx] === 'empty' || state.grid[idx] === 'brick') {
          state.grid[idx] = 'brick';
          state.hiddenItems[tileKey(sc.col, sc.row)] = sc.item;
        }
      }
    }
    const available = brickCells.filter((b) => !(tileKey(b.col, b.row) in state.hiddenItems));
    for (let i = 0; i < stageSpec.guaranteedPowerUps.length && i < available.length; i += 1) {
      const pickIdx = Math.floor(nextRand(state) * available.length);
      const cell = available.splice(pickIdx, 1)[0];
      state.hiddenItems[tileKey(cell.col, cell.row)] = stageSpec.guaranteedPowerUps[i];
    }
  } else {
    for (const cell of brickCells) {
      if (nextRand(state) < 0.42) {
        const pick = ARENA_POWERUPS[Math.floor(nextRand(state) * ARENA_POWERUPS.length)] ?? 'bomb';
        state.hiddenItems[tileKey(cell.col, cell.row)] = pick;
      }
    }
  }

  return state;
}

export function triggerKonamiGold(state: BomberGameState, playerId: string): boolean {
  const player = state.players.find((p) => p.id === playerId) ?? state.players[0] ?? null;
  if (!player) return false;
  player.characterId = 'golden';
  player.hasShield = true;
  state.rainbowTrail = true;
  return triggerEasterEggInState(state, 'konami_gold', player, 'KONAMI GOLDEN BOMBER!');
}

export function triggerDontPressRed(state: BomberGameState, playerId: string): boolean {
  const player = state.players.find((p) => p.id === playerId) ?? state.players[0] ?? null;
  return triggerEasterEggInState(state, 'dont_press_red', player, 'BÙM! MỞ CỔNG SERVER 404!');
}

export function applyBomberInput(
  state: BomberGameState,
  playerId: string,
  input: BomberInputState,
  dt = 1 / 60,
): BomberGameState {
  if (state.phase !== 'playing') return state;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive) return state;

  if (input.moveDir || input.plantBomb || input.detonateRemote || input.throwBomb) {
    player.afkTimer = 0;
  }
  movePlayer(state, player, input.moveDir, dt);
  if (input.throwBomb) throwBombForPlayer(state, player);
  if (input.plantBomb) plantBombForPlayer(state, player);
  if (input.detonateRemote) detonateRemoteForPlayer(state, player);
  return state;
}

function checkTerminalConditions(state: BomberGameState): void {
  if (state.phase !== 'playing') return;

  const finalize = (phase: 'victory' | 'defeat' | 'draw', winnerId: string | null, isDraw: boolean) => {
    state.phase = phase;
    state.winnerId = winnerId;
    state.isDraw = isDraw;
    state.finishedAt = new Date().toISOString();
    if (phase === 'victory') {
      const hero = state.players.find((p) => p.id === winnerId);
      const timeBonus = Math.max(0, Math.round((state.timeLimitSec - state.elapsedSec) * 5));
      if (hero) hero.score += 500 + timeBonus;
      const ratio = state.elapsedSec / Math.max(1, state.timeLimitSec);
      state.starsEarned = ratio <= 0.45 ? 3 : ratio <= 0.75 ? 2 : 1;
      pushFx(state, { type: 'victory', text: 'CHIẾN THẮNG!', color: '#facc15' });
    } else if (phase === 'draw') {
      pushFx(state, { type: 'defeat', text: 'HÒA NHAU!', color: '#94a3b8' });
    } else {
      pushFx(state, { type: 'defeat', text: 'THẤT BẠI!', color: '#e11d48' });
    }
  };

  if (state.mode === 'campaign') {
    const hero = state.players[0];
    if (!hero || !hero.alive) return finalize('defeat', null, false);
    if (!state.enemies.some((e) => e.alive)) return finalize('victory', hero.id, false);
    if (state.elapsedSec >= state.timeLimitSec) finalize('defeat', null, false);
    return;
  }

  if (state.mode === 'survival') {
    const hero = state.players[0];
    if (!hero || !hero.alive) return finalize('defeat', null, false);
    if (!state.enemies.some((e) => e.alive)) spawnNextSurvivalWave(state);
    if (state.elapsedSec >= state.timeLimitSec) finalize('victory', hero.id, false);
    return;
  }

  const alivePlayers = state.players.filter((p) => p.alive);
  if (alivePlayers.length === 1) {
    const winner = alivePlayers[0];
    return finalize(winner.isBot ? 'defeat' : 'victory', winner.id, false);
  }
  if (alivePlayers.length === 0 || state.elapsedSec >= state.timeLimitSec) {
    finalize('draw', null, true);
  }
}

export function stepBomberMatch(
  state: BomberGameState,
  rawDt: number,
  inputs?: Record<string, BomberInputState>,
): BomberGameState {
  if (state.phase !== 'playing') return state;
  const dt = Math.max(0.001, Math.min(0.05, rawDt));

  state.tick += 1;
  state.elapsedSec += dt;
  state.version += 1;

  for (const p of state.players) {
    if (!p.alive) continue;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.caffeineTimer > 0) p.caffeineTimer = Math.max(0, p.caffeineTimer - dt);
    if (p.portalCooldown > 0) p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    if (p.skullTimer > 0) {
      p.skullTimer = Math.max(0, p.skullTimer - dt);
      if (p.skullCurse === 'auto_bomb') plantBombForPlayer(state, p);
      if (p.skullTimer <= 0) p.skullCurse = null;
    }

    const input = inputs?.[p.id];
    if (p.isBot) {
      applyBomberInput(state, p.id, input ?? computeBotInput(state, p, p.botDifficulty ?? state.difficulty), dt);
    } else if (input) {
      applyBomberInput(state, p.id, input, dt);
      if (!input.moveDir && !input.plantBomb && !input.detonateRemote && !input.throwBomb) {
        p.afkTimer += dt;
      }
    } else {
      movePlayer(state, p, null, dt);
      p.afkTimer += dt;
    }

    if (!p.isBot && !p.afkNapTriggered && p.afkTimer >= 15.0) {
      p.afkNapTriggered = true;
      pushFx(state, { type: 'afk_nap', x: p.x, y: p.y, text: 'Zzz... Ngủ gật cà phê!', color: '#6366f1' });
      triggerEasterEggInState(state, 'afk_coffee_nap', p);
    }
  }

  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i];
    if (!a.alive || !a.skullCurse) continue;
    for (let j = 0; j < state.players.length; j += 1) {
      if (i === j) continue;
      const b = state.players[j];
      if (b.alive && !b.skullCurse && Math.hypot(a.x - b.x, a.y - b.y) < 0.65) {
        b.skullCurse = a.skullCurse;
        b.skullTimer = Math.max(4.0, a.skullTimer);
        a.skullCurse = null;
        a.skullTimer = 0;
        pushFx(state, { type: 'pickup', x: b.x, y: b.y, text: 'TRUYỀN LỜI NGUYỀN!', color: '#a855f7' });
        break;
      }
    }
  }

  for (let i = state.visibleItems.length - 1; i >= 0; i -= 1) {
    const item = state.visibleItems[i];
    item.ttl -= dt;
    if (item.ttl <= 0) {
      state.visibleItems.splice(i, 1);
      continue;
    }
    const picker = state.players.find((p) => p.alive && p.col === item.col && p.row === item.row);
    if (picker) {
      state.visibleItems.splice(i, 1);
      applyPowerUpToPlayer(state, picker, item.kind);
    }
  }

  stepBombs(state, dt);
  for (let i = state.blasts.length - 1; i >= 0; i -= 1) {
    state.blasts[i].timer -= dt;
    if (state.blasts[i].timer <= 0) state.blasts.splice(i, 1);
  }

  stepEnvironmentalHazards(state, dt);
  applyBlastDamageNow(state);
  stepEnemies(state, dt);
  stepSuddenDeath(state, dt);
  checkTerminalConditions(state);
  return state;
}

export function toVerifiableBomberState(state: BomberGameState): BomberVerifiableState {
  const sorted = [...state.players].sort((a, b) => {
    const aWin = !state.isDraw && state.winnerId === a.id ? 1 : 0;
    const bWin = !state.isDraw && state.winnerId === b.id ? 1 : 0;
    if (aWin !== bWin) return bWin - aWin;
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    return b.score - a.score;
  });
  const rankById = new Map<string, number>();
  sorted.forEach((p, idx) => rankById.set(p.id, state.isDraw ? 1 : idx + 1));

  return {
    matchId: state.matchId,
    mode: state.mode,
    stage: state.mode === 'campaign' || state.mode === 'survival' ? Math.max(1, state.stageNumber) : state.stageNumber,
    phase: state.phase,
    winnerId: state.isDraw ? null : state.winnerId,
    isDraw: state.isDraw,
    ticks: Math.max(0, Math.round(state.tick)),
    durationSec: Math.max(0, Math.round(state.elapsedSec)),
    bossKilled: state.bossKilled,
    easterEggsFound: [...state.easterEggsTriggered],
    players: state.players.map((p) => {
      const won = !state.isDraw && state.winnerId === p.id;
      const eloDelta = state.isDraw
        ? 0
        : won
          ? state.mode === 'campaign'
            ? 14
            : 20
          : state.mode === 'campaign'
            ? 0
            : -10;
      return {
        id: p.id,
        displayName: p.displayName,
        isBot: p.isBot,
        alive: p.alive,
        rank: rankById.get(p.id) ?? 1,
        score: Math.max(0, Math.round(p.score)),
        kills: Math.max(0, p.kills),
        monstersKilled: Math.max(0, p.monstersKilled),
        cratesBroken: Math.max(0, p.cratesBroken),
        powerupsCollected: Math.max(0, p.powerupsCollected),
        eloDelta,
      };
    }),
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
  };
}

export function buildBomberScoreReport(
  state: BomberGameState,
  config: BomberOverlayConfig,
  verifiedResult: GameResultEnvelope,
  isOfflineLocal: boolean,
): BomberOverlayScoreReport {
  const localId = verifiedResult.localActorId ?? config.myPlayerId ?? config.playerId;
  const me = state.players.find((p) => p.id === localId) ?? state.players[0];
  const standing = verifiedResult.standings.find((s) => s.playerId === me?.id);
  const won = verifiedResult.outcome === 'win';

  return {
    game: 'bomber',
    mode: state.mode,
    stage: state.stageNumber,
    won,
    isDraw: verifiedResult.isDraw,
    myRank: standing?.rank ?? (won ? 1 : 2),
    score: standing?.score ?? Math.max(0, Math.round(me?.score ?? 0)),
    eloDelta: standing?.eloDelta ?? (verifiedResult.isDraw ? 0 : won ? 18 : -8),
    kills: me?.kills ?? 0,
    monstersKilled: me?.monstersKilled ?? 0,
    cratesBroken: me?.cratesBroken ?? 0,
    powerupsCollected: me?.powerupsCollected ?? 0,
    bossKilled: state.bossKilled,
    easterEggsFound: [...state.easterEggsTriggered],
    isOfflineLocal,
    dedupeKey: verifiedResult.dedupeKey,
    verifiedResult,
  };
}
