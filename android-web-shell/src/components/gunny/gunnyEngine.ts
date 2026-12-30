import {
  generateFreshLocalMatchId,
  type GameResultEnvelope,
} from '../../lib/gameResultVerifier';
import {
  applyInterWaveRecovery,
  getBossWaveSequence,
  getPveModeModifiers,
  getSquadPlayerCount,
  hasActiveMutator,
  makeBossScaledStats,
  pickChaosMutators,
} from './gunnyBossModes';
import { GUNNY_BOSSES, GUNNY_ITEMS, GUNNY_MAPS, GUNNY_WEAPONS } from './gunnyCatalog';
import {
  getLaunchSpeed,
  getWorldLaunchAngleDeg,
  nextDeterministicRand,
  simulateProjectile,
} from './gunnyPhysics';
import { GunnyTerrain, rebuildTerrainFromState } from './gunnyTerrain';
import {
  GUNNY_WORLD,
  type AvatarId,
  type BossId,
  type BotDifficulty,
  type GunnyAction,
  type GunnyActor,
  type GunnyGameState,
  type GunnyLaunchConfig,
  type GunnyPveMode,
  type GunnyPvpFormat,
  type GunnyReplayProjectile,
  type GunnyScoreReport,
  type GunnyTeamId,
  type ItemId,
  type MapId,
  type WeaponId,
} from './gunnyTypes';
export { executeBossTurn } from './gunnyBossAi';

const BOT_NAMES = ['Gà Chiến Bão', 'Thiện Xạ Gulu', 'Đạn Thần Tốc', 'Lão Gà Rừng'];
const BOT_WEAPONS: readonly WeaponId[] = ['samset', 'luudan', 'phao', 'boomerang', 'tulanh', 'ronglua'];
const BOT_AVATARS: readonly AvatarId[] = ['mage', 'ranger', 'cyber', 'knight'];

function computeBaseDelay(agility: number, attack: number): number {
  return 1600 - Math.floor((1200 * agility) / (agility + 1200)) + Math.floor(attack / 10);
}

function computeMaxEnergy(agility: number): number {
  return 240 + Math.floor(agility / 30);
}

function defaultItemCharges(): Partial<Record<ItemId, number>> {
  return {
    frost: 2,
    heal: 2,
    hide: 2,
    guide: 2,
    pierce: 2,
    no_hole: 2,
    vane: 2,
  };
}

function createEmptyStatus() {
  return {
    frozenTurns: 0,
    stealthTurns: 0,
    noHoleTurns: 0,
    burnTurns: 0,
    burnDamage: 0,
    sealTurns: 0,
    fatigueTurns: 0,
  };
}

function resetTurnModifiers(actor: GunnyActor): void {
  const fatigue = actor.status.fatigueTurns > 0 ? 50 : 0;
  actor.energy = Math.max(80, actor.maxEnergy - fatigue);
  actor.turnItemsUsed = [];
  actor.turnShootCount = 1;
  actor.turnBallCount = 1;
  actor.turnDamagePlus = 1.0;
  actor.turnShootMinus = 1.0;
  actor.turnControlBall = false;
  actor.turnIgnoreArmor = false;
  actor.turnPowActive = false;
  actor.turnSpecialBall = 'normal';
}

export function buildGunnerActor(params: {
  id: string;
  name: string;
  kind: 'player' | 'bot';
  team: GunnyTeamId;
  weaponId: WeaponId;
  avatarId: AvatarId;
  x: number;
  y: number;
  facing: -1 | 1;
  botDifficulty?: BotDifficulty;
  initialDelay: number;
}): GunnyActor {
  const wpn = GUNNY_WEAPONS[params.weaponId];
  const attack = 120 + wpn.atkBonus;
  const defence = 90 + wpn.defBonus;
  const agility = 110 + wpn.agiBonus;
  const lucky = 100 + wpn.lukBonus;
  const maxEnergy = computeMaxEnergy(agility);
  const midAngle = Math.round((wpn.minAngle + wpn.maxAngle) / 2);

  return {
    id: params.id,
    name: params.name,
    kind: params.kind,
    team: params.team,
    alive: true,
    koReason: null,
    x: params.x,
    y: params.y,
    facing: params.facing,
    angle: midAngle,
    hp: 1650,
    maxHp: 1650,
    energy: maxEnergy,
    maxEnergy,
    dander: 0,
    delay: params.initialDelay,
    grade: 15,
    baseDamage: wpn.baseDamage,
    baseGuard: 95,
    attack,
    defence,
    agility,
    lucky,
    weaponId: params.weaponId,
    avatarId: params.avatarId,
    hitboxHalfW: 18,
    hitboxHeight: 38,
    status: createEmptyStatus(),
    flyCooldown: 0,
    itemCharges: defaultItemCharges(),
    turnItemsUsed: [],
    turnShootCount: 1,
    turnBallCount: 1,
    turnDamagePlus: 1.0,
    turnShootMinus: 1.0,
    turnControlBall: false,
    turnIgnoreArmor: false,
    turnPowActive: false,
    turnSpecialBall: 'normal',
    damageDealt: 0,
    kills: 0,
    pitKos: 0,
    bestHit: 0,
    ...(params.botDifficulty ? { botDifficulty: params.botDifficulty } : {}),
  };
}

function buildBossActor(
  bossId: BossId,
  x: number,
  y: number,
  squadCount = 1,
  pveMode: GunnyPveMode = 'campaign',
  bossRushCount: 3 | 5 = 3,
): GunnyActor {
  const b = GUNNY_BOSSES[bossId];
  const scaled = makeBossScaledStats(bossId, squadCount, pveMode, bossRushCount);
  return {
    id: `boss-${bossId}`,
    name: b.nameVi,
    kind: 'boss',
    team: 2,
    alive: true,
    koReason: null,
    x,
    y,
    facing: -1,
    angle: 45,
    hp: scaled.maxHp,
    maxHp: scaled.maxHp,
    energy: 300,
    maxEnergy: 300,
    dander: 0,
    delay: 950,
    grade: 18,
    baseDamage: scaled.baseDamage,
    baseGuard: b.baseGuard,
    attack: b.attack,
    defence: b.defence,
    agility: b.agility,
    lucky: b.lucky,
    weaponId: 'phao',
    avatarId: 'knight',
    bossId,
    bossCycleIndex: 0,
    bossPhase: 1,
    bossMaxPhases: b.maxPhases,
    bossPhaseThresholds: scaled.thresholds,
    bossShieldHp: 0,
    bossShieldMaxHp: scaled.shieldMaxHp,
    bossRageThreshold: scaled.rageThreshold,
    bossEnraged: false,
    vulnerableTurns: 0,
    rageState: 'idle',
    rageDamageTaken: 0,
    sweepSide: -1,
    hitboxHalfW: b.hitboxHalfW,
    hitboxHeight: b.hitboxHeight,
    status: createEmptyStatus(),
    flyCooldown: 0,
    itemCharges: {},
    turnItemsUsed: [],
    turnShootCount: 1,
    turnBallCount: 1,
    turnDamagePlus: 1.0,
    turnShootMinus: 1.0,
    turnControlBall: false,
    turnIgnoreArmor: false,
    turnPowActive: false,
    turnSpecialBall: 'normal',
    damageDealt: 0,
    kills: 0,
    pitKos: 0,
    bestHit: 0,
  };
}

export function cloneGunnyState(state: GunnyGameState): GunnyGameState {
  return {
    ...state,
    ...(state.activeMutators ? { activeMutators: [...state.activeMutators] } : {}),
    ...(state.hazardZones ? { hazardZones: state.hazardZones.map((hz) => ({ ...hz })) } : {}),
    actors: state.actors.map((a) => ({
      ...a,
      ...(a.bossPhaseThresholds ? { bossPhaseThresholds: [...a.bossPhaseThresholds] } : {}),
      status: { ...a.status },
      itemCharges: { ...a.itemCharges },
      turnItemsUsed: [...a.turnItemsUsed],
    })),
    craters: state.craters.map((c) => ({ ...c })),
    crystalWalls: state.crystalWalls.map((w) => ({ ...w })),
    lastShotReplay: state.lastShotReplay
      ? {
          ...state.lastShotReplay,
          usedItems: [...state.lastShotReplay.usedItems],
          projectiles: state.lastShotReplay.projectiles.map((p) => ({
            ...p,
            points: p.points.map((pt) => ({ ...pt })),
            impact: { ...p.impact, hits: p.impact.hits.map((h) => ({ ...h })) },
          })),
          ...(state.lastShotReplay.bossEvents
            ? { bossEvents: state.lastShotReplay.bossEvents.map((e) => ({ ...e })) }
            : {}),
        }
      : null,
  };
}

/** Wind random walk (fixing BaseGunnyII Bug #3: re-rolls immediately on reaching/crossing target). */
export function advanceWind(state: GunnyGameState): void {
  const spread = GUNNY_MAPS[state.mapId].windSpread;
  const step = Math.floor(nextDeterministicRand(state) * 11); // 0..10 tenths
  const targetWind = state.nextWindTenths ?? state.windTenths;
  let nextW = state.windTenths;
  if (state.windTenths < targetWind) {
    nextW = state.windTenths + step;
    if (nextW >= targetWind) {
      nextW = targetWind;
      state.nextWindTenths = Math.round((nextDeterministicRand(state) * 2 - 1) * spread);
    }
  } else {
    nextW = state.windTenths - step;
    if (nextW <= targetWind) {
      nextW = targetWind;
      state.nextWindTenths = Math.round((nextDeterministicRand(state) * 2 - 1) * spread);
    }
  }
  state.windTenths = Math.max(-40, Math.min(40, Math.round(nextW)));
}

export function createLocalGunnyGame(config: GunnyLaunchConfig): GunnyGameState {
  const pveMode: GunnyPveMode = config.pveMode ?? 'campaign';
  const bossRushCount: 3 | 5 = config.bossRushCount === 5 ? 5 : 3;
  const requestedBoss: BossId | null =
    config.mode === 'boss_raid' ? (config.bossId ?? 'ant_queen') : null;
  const waveSeq = requestedBoss ? getBossWaveSequence(requestedBoss, pveMode, bossRushCount) : [];
  const bossId: BossId | null = waveSeq[0] ?? requestedBoss;
  const mapId: MapId = bossId ? GUNNY_BOSSES[bossId].mapId : config.mapId;
  const mapSpec = GUNNY_MAPS[mapId];
  const terrain = new GunnyTerrain(mapId);

  const seed = Math.max(1, (Date.now() ^ 0x5f3759df) >>> 0);
  const actors: GunnyActor[] = [];
  const placeY = (wx: number, hintY: number) =>
    terrain.findGroundY(wx, Math.max(40, hintY - 140)) ?? hintY;
  const myId = config.myPlayerId || 'player-self';

  const maxPlayers = Math.max(
    bossId ? 1 : 2,
    Math.min(
      4,
      config.maxPlayers ?? (bossId ? config.teamSize : config.teamSize === 2 ? 4 : 2),
    ),
  ) as 1 | 2 | 3 | 4;
  const pvpFormat: GunnyPvpFormat = bossId
    ? 'teams'
    : (config.pvpFormat ?? (maxPlayers === 3 ? 'ffa' : 'teams'));

  if (bossId) {
    const allyCount = Math.max(
      0,
      Math.min(
        3,
        config.allyBotCount ??
          (config.includeAllyBot ? 1 : Math.max(0, maxPlayers - 1)),
      ),
    );
    const squadCount = Math.max(1, Math.min(4, 1 + allyCount));
    const p1Spawn = mapSpec.team1Spawns[0];
    actors.push(
      buildGunnerActor({
        id: myId,
        name: config.playerName || 'Xạ Thủ Gà',
        kind: 'player',
        team: 1,
        weaponId: config.weaponId,
        avatarId: config.avatarId,
        x: p1Spawn.x,
        y: placeY(p1Spawn.x, p1Spawn.y),
        facing: 1,
        initialDelay: 0,
      }),
    );
    for (let i = 0; i < allyCount; i += 1) {
      const sp = mapSpec.team1Spawns[(i + 1) % mapSpec.team1Spawns.length];
      actors.push(
        buildGunnerActor({
          id: `bot-ally-${i + 1}`,
          name: `Đồng Đội Gà ${i + 1}`,
          kind: 'bot',
          team: 1,
          weaponId: BOT_WEAPONS[(seed + i) % BOT_WEAPONS.length],
          avatarId: BOT_AVATARS[(seed + i + 1) % BOT_AVATARS.length],
          x: sp.x,
          y: placeY(sp.x, sp.y),
          facing: 1,
          botDifficulty: config.botDifficulty,
          initialDelay: 120 + i * 110,
        }),
      );
    }
    const bs = mapSpec.bossSpawn;
    actors.push(
      buildBossActor(bossId, bs.x, placeY(bs.x, bs.y), squadCount, pveMode, bossRushCount),
    );
  } else if (pvpFormat === 'ffa') {
    const totalSeats = Math.max(2, Math.min(4, maxPlayers));
    for (let i = 0; i < totalSeats; i += 1) {
      const sp = mapSpec.ffaSpawns[i % mapSpec.ffaSpawns.length];
      const team = (i + 1) as GunnyTeamId;
      const facing: -1 | 1 = sp.x < GUNNY_WORLD.WIDTH / 2 ? 1 : -1;
      if (i === 0) {
        actors.push(
          buildGunnerActor({
            id: myId,
            name: config.playerName || 'Xạ Thủ Gà',
            kind: 'player',
            team,
            weaponId: config.weaponId,
            avatarId: config.avatarId,
            x: sp.x,
            y: placeY(sp.x, sp.y),
            facing,
            initialDelay: 0,
          }),
        );
      } else {
        actors.push(
          buildGunnerActor({
            id: `bot-ffa-${i}`,
            name: BOT_NAMES[(i - 1) % BOT_NAMES.length],
            kind: 'bot',
            team,
            weaponId: BOT_WEAPONS[(seed + i + 1) % BOT_WEAPONS.length],
            avatarId: BOT_AVATARS[(seed + i) % BOT_AVATARS.length],
            x: sp.x,
            y: placeY(sp.x, sp.y),
            facing,
            botDifficulty: config.botDifficulty,
            initialDelay: 100 + i * 110,
          }),
        );
      }
    }
  } else {
    // Teams PvP: 1v1 (2P) or 2v2 (4P)
    const perTeam = maxPlayers >= 4 || config.teamSize === 2 ? 2 : 1;
    const p1Spawn = mapSpec.team1Spawns[0];
    actors.push(
      buildGunnerActor({
        id: myId,
        name: config.playerName || 'Xạ Thủ Gà',
        kind: 'player',
        team: 1,
        weaponId: config.weaponId,
        avatarId: config.avatarId,
        x: p1Spawn.x,
        y: placeY(p1Spawn.x, p1Spawn.y),
        facing: 1,
        initialDelay: 0,
      }),
    );
    if (perTeam >= 2) {
      const allySpawn = mapSpec.team1Spawns[1];
      actors.push(
        buildGunnerActor({
          id: 'bot-ally-1',
          name: 'Đồng Đội Gà',
          kind: 'bot',
          team: 1,
          weaponId: BOT_WEAPONS[seed % BOT_WEAPONS.length],
          avatarId: BOT_AVATARS[(seed + 1) % BOT_AVATARS.length],
          x: allySpawn.x,
          y: placeY(allySpawn.x, allySpawn.y),
          facing: 1,
          botDifficulty: config.botDifficulty,
          initialDelay: 180,
        }),
      );
    }
    for (let i = 0; i < perTeam; i += 1) {
      const sp = mapSpec.team2Spawns[i % mapSpec.team2Spawns.length];
      actors.push(
        buildGunnerActor({
          id: `bot-enemy-${i + 1}`,
          name: BOT_NAMES[i % BOT_NAMES.length],
          kind: 'bot',
          team: 2,
          weaponId: BOT_WEAPONS[(seed + i + 2) % BOT_WEAPONS.length],
          avatarId: BOT_AVATARS[(seed + i) % BOT_AVATARS.length],
          x: sp.x,
          y: placeY(sp.x, sp.y),
          facing: -1,
          botDifficulty: config.botDifficulty,
          initialDelay: 120 + i * 160,
        }),
      );
    }
  }

  const initWind = Math.round((((seed % 41) - 20) / 20) * Math.min(25, mapSpec.windSpread));
  const nextWind = Math.round(((((seed >> 4) % 41) - 20) / 20) * mapSpec.windSpread);
  const modeMods = getPveModeModifiers(pveMode, bossRushCount);
  const activeMutators = bossId && pveMode === 'chaos_mutator' ? pickChaosMutators(seed, 0) : [];

  const state: GunnyGameState = {
    matchId: generateFreshLocalMatchId('gunny-local'),
    mode: config.mode,
    pvpFormat,
    pveMode: bossId ? pveMode : 'campaign',
    ...(bossId && pveMode === 'boss_rush' ? { bossRushCount } : {}),
    activeMutators,
    hazardZones: [],
    ...(bossId && waveSeq.length > 1
      ? { bossWaveIndex: 1, bossWaveTotal: waveSeq.length }
      : {}),
    ...(bossId && modeMods.raidTurnLimit
      ? { raidTurnLimit: modeMods.raidTurnLimit, raidTurnsUsed: 0 }
      : {}),
    mapId,
    bossId,
    terrainSeed: seed,
    phase: 'playing',
    turnNumber: 1,
    activeActorId: actors[0].id,
    windTenths: initWind,
    nextWindTenths: nextWind,
    actors,
    craters: [],
    crystalWalls: [],
    lastShotReplay: null,
    telegraphBanner: null,
    winnerTeam: null,
    bossCleared: false,
    version: 1,
    rngState: seed,
  };
  resetTurnModifiers(state.actors[0]);
  return state;
}

export function checkMatchEnd(state: GunnyGameState): boolean {
  if (state.bossId) {
    const team1Alive = state.actors.some((a) => a.alive && a.team === 1);
    const boss = state.actors.find((a) => a.kind === 'boss' && a.alive);
    if (!boss && team1Alive) {
      // Boss Rush multi-wave continuation!
      const waveIdx = state.bossWaveIndex ?? 1;
      const waveTotal = state.bossWaveTotal ?? 1;
      if (state.pveMode === 'boss_rush' && waveIdx < waveTotal) {
        const waveSeq = getBossWaveSequence(state.bossId, state.pveMode, state.bossRushCount ?? 3);
        const nextBossId = waveSeq[waveIdx];
        if (nextBossId) {
          applyInterWaveRecovery(state);
          const nextWave = waveIdx + 1;
          const mapSpec = GUNNY_MAPS[state.mapId];
          const terrain = rebuildTerrainFromState(state.mapId, state.craters);
          const bs = mapSpec.bossSpawn;
          const by = terrain.findGroundY(bs.x, Math.max(40, bs.y - 140)) ?? bs.y;
          const nextBoss = buildBossActor(
            nextBossId,
            bs.x,
            by,
            getSquadPlayerCount(state),
            state.pveMode,
            state.bossRushCount ?? 3,
          );
          // Replace defeated boss entry
          state.actors = state.actors.filter((a) => a.kind !== 'boss');
          state.actors.push(nextBoss);
          state.bossId = nextBossId;
          state.bossWaveIndex = nextWave;
          state.telegraphBanner = `ĐỢT ${nextWave}/${waveTotal}: ${nextBoss.name} XUẤT TRẬN! (+40% HP & +1 Đạo Cụ)`;
          if (state.lastShotReplay) {
            state.lastShotReplay.bossEvents = [
              ...(state.lastShotReplay.bossEvents ?? []),
              {
                kind: 'boss_wave_spawn',
                label: `ĐỢT ${nextWave}/${waveTotal}: ${nextBoss.name} XUẤT HIỆN!`,
                x: nextBoss.x,
                y: nextBoss.y - nextBoss.hitboxHeight,
                intensity: 'ultimate',
                sfxCue: 'boss_wave_fanfare',
              },
            ];
          }
          return false;
        }
      }
      state.phase = 'finished';
      state.winnerTeam = 1;
      state.bossCleared = true;
      return true;
    }
    if (!team1Alive && !boss) {
      state.phase = 'finished';
      state.winnerTeam = null;
      state.bossCleared = false;
      return true;
    }
    if (!team1Alive) {
      state.phase = 'finished';
      state.winnerTeam = 2;
      state.bossCleared = false;
      return true;
    }
    const turnLimit = state.raidTurnLimit ?? 20;
    if (state.pveMode === 'timed_raid' && turnLimit > 0 && (state.raidTurnsUsed ?? 0) >= turnLimit && boss) {
      const victims = state.actors
        .filter((a) => a.alive && a.team === 1)
        .map((a) => {
          a.hp = 0;
          a.alive = false;
          a.koReason = 'damage';
          return a.id;
        });
      const wipeEv = {
        kind: 'rage_wipe' as const,
        label: `HẾT ${turnLimit} LƯỢT! ${boss.name} CUỒNG NỘ HỦY DIỆT TOÀN ĐỘI!`,
        x: boss.x,
        y: boss.y - 80,
        radius: 950,
        damage: 9999,
        targetIds: victims,
        intensity: 'ultimate' as const,
        sfxCue: 'boss_quake_heavy',
      };
      state.lastShotReplay = state.lastShotReplay
        ? { ...state.lastShotReplay, bossEvents: [...(state.lastShotReplay.bossEvents ?? []), wipeEv] }
        : {
            seq: (state.version ?? 0) + 1,
            shooterId: boss.id,
            shooterName: boss.name,
            weaponId: boss.weaponId,
            usedItems: [],
            isPow: false,
            isFly: false,
            isFrost: false,
            angle: 45,
            power: 0,
            facing: boss.facing,
            windBefore: state.windTenths / 10,
            projectiles: [],
            bossEvents: [wipeEv],
          };
      state.telegraphBanner = wipeEv.label;
      state.phase = 'finished';
      state.winnerTeam = 2;
      state.bossCleared = false;
      return true;
    }
    return false;
  }

  // Generalized Multi-Team (1..4) / FFA victory & mutual-KO draw check
  const livingTeams = new Set<number>();
  for (const actor of state.actors) {
    if (actor.alive && actor.kind !== 'minion') {
      livingTeams.add(actor.team);
    }
  }
  if (livingTeams.size === 0) {
    state.phase = 'finished';
    state.winnerTeam = null;
    state.bossCleared = false;
    return true;
  }
  if (livingTeams.size === 1) {
    state.phase = 'finished';
    state.winnerTeam = Array.from(livingTeams)[0] ?? null;
    state.bossCleared = false;
    return true;
  }
  return false;
}

export function advanceTurnQueue(state: GunnyGameState): void {
  if (checkMatchEnd(state)) return;

  for (let guard = 0; guard < 12; guard += 1) {
    const living = state.actors.filter((a) => a.alive && a.kind !== 'minion');
    if (living.length === 0) {
      checkMatchEnd(state);
      return;
    }
    living.sort((a, b) => a.delay - b.delay);
    const nextActor = living[0];
    const minDelay = nextActor.delay;
    for (const a of living) {
      a.delay = Math.max(0, a.delay - minDelay);
    }

    state.activeActorId = nextActor.id;
    state.turnNumber += 1;
    advanceWind(state);

    // Tick status effects at start of actor turn
    if (nextActor.flyCooldown > 0) nextActor.flyCooldown -= 1;
    if (nextActor.status.stealthTurns > 0) nextActor.status.stealthTurns -= 1;
    if (nextActor.status.noHoleTurns > 0) nextActor.status.noHoleTurns -= 1;
    if (nextActor.status.sealTurns > 0) nextActor.status.sealTurns -= 1;
    if (nextActor.status.fatigueTurns > 0) nextActor.status.fatigueTurns -= 1;

    if (nextActor.status.burnTurns > 0) {
      const burnDmg = Math.min(Math.max(0, nextActor.hp - 2), nextActor.status.burnDamage || 95);
      nextActor.hp = Math.max(2, nextActor.hp - burnDmg);
      nextActor.status.burnTurns -= 1;
    }

    // Frozen actor automatically skips turn & adds baseDelay
    if (nextActor.status.frozenTurns > 0) {
      nextActor.status.frozenTurns -= 1;
      nextActor.delay += computeBaseDelay(nextActor.agility, nextActor.attack);
      continue;
    }

    resetTurnModifiers(nextActor);
    return;
  }
}

export function applyGunnyAction(
  prevState: GunnyGameState,
  actorId: string,
  action: GunnyAction,
  existingTerrain?: GunnyTerrain,
): { ok: boolean; error?: string; state: GunnyGameState } {
  if (prevState.phase === 'finished') {
    return { ok: false, error: 'match_finished', state: prevState };
  }
  const state = cloneGunnyState(prevState);
  const actor = state.actors.find((a) => a.id === actorId);
  if (!actor || !actor.alive) {
    return { ok: false, error: 'invalid_actor', state: prevState };
  }
  if (state.activeActorId !== actorId) {
    return { ok: false, error: 'not_your_turn', state: prevState };
  }

  const terrain = existingTerrain ?? rebuildTerrainFromState(state.mapId, state.craters);

  if (action.type === 'move') {
    const dir: -1 | 1 = action.direction < 0 ? -1 : 1;
    actor.facing = dir;
    const maxSteps = Math.max(1, Math.min(40, Math.round(action.steps || 1)));
    let movedAny = false;
    for (let i = 0; i < maxSteps; i += 1) {
      if (actor.energy < GUNNY_WORLD.WALK_ENERGY_PER_STEP) break;
      const step = terrain.stepWalk(actor.x, actor.y, dir);
      if (!step.moved) break;
      actor.x = step.x;
      actor.y = step.y;
      actor.energy -= GUNNY_WORLD.WALK_ENERGY_PER_STEP;
      movedAny = true;
      if (step.fellToAbyss) {
        actor.hp = 0;
        actor.alive = false;
        actor.koReason = 'abyss';
        advanceTurnQueue(state);
        state.version += 1;
        return { ok: true, state };
      }
    }
    if (movedAny || actor.facing === dir) {
      state.version += 1;
    }
    return { ok: true, state };
  }

  if (action.type === 'use_item') {
    const item = GUNNY_ITEMS[action.itemId];
    if (!item) return { ok: false, error: 'unknown_item', state: prevState };
    if (actor.status.sealTurns > 0) return { ok: false, error: 'sealed', state: prevState };
    if (actor.energy < item.energyCost) return { ok: false, error: 'not_enough_energy', state: prevState };

    if (item.id === 'fly') {
      if (actor.flyCooldown > 0) return { ok: false, error: 'fly_cooldown', state: prevState };
      actor.flyCooldown = 2;
      actor.turnSpecialBall = 'fly';
      actor.turnShootCount = 1;
      actor.turnBallCount = 1;
    } else if (item.maxCharges) {
      const rem = actor.itemCharges[item.id] ?? 0;
      if (rem <= 0) return { ok: false, error: 'no_charges', state: prevState };
      actor.itemCharges[item.id] = rem - 1;
    }

    actor.energy -= item.energyCost;
    actor.delay += item.delayCost;
    actor.turnItemsUsed.push(item.id);

    switch (item.id) {
      case 'add_two':
        if (actor.turnSpecialBall === 'normal') {
          actor.turnShootCount += 2;
          actor.turnShootMinus *= 0.6;
        }
        break;
      case 'add_one':
        if (actor.turnSpecialBall === 'normal') {
          actor.turnShootCount += 1;
          actor.turnShootMinus *= 0.9;
        }
        break;
      case 'triple':
        if (actor.turnSpecialBall === 'normal' && !actor.turnPowActive) {
          actor.turnBallCount = 3;
          actor.turnDamagePlus *= 0.5;
        }
        break;
      case 'dmg_50':
        actor.turnDamagePlus += 0.5;
        break;
      case 'dmg_40':
        actor.turnDamagePlus += 0.4;
        break;
      case 'dmg_30':
        actor.turnDamagePlus += 0.3;
        break;
      case 'dmg_20':
        actor.turnDamagePlus += 0.2;
        break;
      case 'dmg_10':
        actor.turnDamagePlus += 0.1;
        break;
      case 'frost':
        actor.turnSpecialBall = 'frost';
        actor.turnShootCount = 1;
        actor.turnBallCount = 1;
        break;
      case 'heal':
        actor.hp = Math.min(actor.maxHp, actor.hp + 380);
        for (const ally of state.actors) {
          if (ally.alive && ally.team === actor.team && ally.id !== actor.id) {
            if (Math.hypot(ally.x - actor.x, ally.y - actor.y) <= 260) {
              ally.hp = Math.min(ally.maxHp, ally.hp + 280);
            }
          }
        }
        break;
      case 'hide':
        actor.status.stealthTurns = 2;
        break;
      case 'guide':
        actor.turnControlBall = true;
        actor.turnShootMinus *= 0.55;
        break;
      case 'pierce':
        actor.turnIgnoreArmor = true;
        break;
      case 'no_hole':
        actor.status.noHoleTurns = 2;
        break;
      case 'vane':
        state.windTenths = -state.windTenths;
        break;
      case 'fly':
        break;
    }

    state.version += 1;
    return { ok: true, state };
  }

  if (action.type === 'toggle_pow') {
    if (actor.dander < GUNNY_WORLD.MAX_DANDER && !actor.turnPowActive) {
      return { ok: false, error: 'dander_not_full', state: prevState };
    }
    if (!actor.turnPowActive) {
      actor.turnPowActive = true;
      actor.dander = 0;
      actor.turnSpecialBall = 'normal';
    }
    state.version += 1;
    return { ok: true, state };
  }

  if (action.type === 'skip') {
    actor.delay += 100;
    const danderGain = hasActiveMutator(state, 'overcharge_dander') ? 60 : 40;
    actor.dander = Math.min(GUNNY_WORLD.MAX_DANDER, actor.dander + danderGain);
    if (state.pveMode === 'timed_raid' && actor.team === 1) {
      state.raidTurnsUsed = (state.raidTurnsUsed ?? 0) + 1;
    }
    state.lastShotReplay = null;
    if (!checkMatchEnd(state)) {
      advanceTurnQueue(state);
    }
    state.version += 1;
    return { ok: true, state };
  }

  // FIRE action
  const weapon = GUNNY_WEAPONS[actor.weaponId];
  const facing: -1 | 1 = action.facing === -1 || action.facing === 1 ? action.facing : actor.facing;
  actor.facing = facing;
  const clampedAngle = Math.max(weapon.minAngle, Math.min(weapon.maxAngle, Math.round(action.angle)));
  const clampedPower = Math.max(5, Math.min(100, Math.round(action.power)));
  actor.angle = clampedAngle;

  const isFly = actor.turnSpecialBall === 'fly';
  const isFrost = actor.turnSpecialBall === 'frost';
  const isPow = actor.turnPowActive && !isFly && !isFrost;
  const baseSpeed = getLaunchSpeed(clampedPower);
  const baseWorldAngle = getWorldLaunchAngleDeg(clampedAngle, facing);
  const windBefore = state.windTenths / 10;

  const shootCount = isFly || isFrost ? 1 : isPow ? Math.max(1, weapon.powExtraShots) : actor.turnShootCount;
  const ballCount = isFly || isFrost || isPow ? 1 : actor.turnBallCount;
  const powMult = isPow ? weapon.powMultiplier / Math.max(1, shootCount * 0.72) : 1.0;

  const projectiles: GunnyReplayProjectile[] = [];
  let pIdx = 0;
  for (let salvo = 0; salvo < shootCount; salvo += 1) {
    const spreads: ReadonlyArray<{ speedScale: number; angleDelta: number }> =
      ballCount === 3
        ? [
            { speedScale: 1.0, angleDelta: 0 },
            { speedScale: 0.9, angleDelta: -5 },
            { speedScale: 1.1, angleDelta: 5 },
          ]
        : [{ speedScale: 1.0, angleDelta: salvo === 0 ? 0 : (salvo % 2 === 1 ? 2 : -2) }];

    for (const sp of spreads) {
      const proj = simulateProjectile({
        state,
        terrain,
        shooter: actor,
        weapon,
        speed: baseSpeed * sp.speedScale,
        worldAngleDeg: baseWorldAngle + sp.angleDelta * facing,
        ballIndex: pIdx,
        delayMs: salvo * 260,
        ballStyle: isFly ? 'fly' : isFrost ? 'frost' : isPow ? 'pow' : 'normal',
        isPow,
        isFly,
        isFrost,
        controlBall: actor.turnControlBall,
        ignoreArmor: actor.turnIgnoreArmor,
        damagePlus: actor.turnDamagePlus,
        shootMinus: actor.turnShootMinus * powMult,
      });
      projectiles.push(proj);
      pIdx += 1;
    }
  }

  // Turn-end Dander + Delay calculation
  if (!isPow) {
    const turnDander = hasActiveMutator(state, 'overcharge_dander') ? 38 : 25;
    actor.dander = Math.min(GUNNY_WORLD.MAX_DANDER, actor.dander + turnDander);
  }
  if (state.pveMode === 'timed_raid' && actor.team === 1) {
    state.raidTurnsUsed = (state.raidTurnsUsed ?? 0) + 1;
  }
  const secsUsed = Math.max(0, Math.min(20, Math.round(action.turnSecondsUsed ?? 5)));
  actor.delay += computeBaseDelay(actor.agility, actor.attack) + weapon.delay + secsUsed * 15;

  state.lastShotReplay = {
    seq: (prevState.lastShotReplay?.seq ?? 0) + 1,
    shooterId: actor.id,
    shooterName: actor.name,
    weaponId: actor.weaponId,
    usedItems: [...actor.turnItemsUsed],
    isPow,
    isFly,
    isFrost,
    angle: clampedAngle,
    power: clampedPower,
    facing,
    windBefore,
    projectiles,
  };

  advanceTurnQueue(state);
  state.version += 1;
  return { ok: true, state };
}

export function buildGunnyScoreReport(
  state: GunnyGameState,
  myActorId: string | null,
  verifiedResult?: GameResultEnvelope | null,
): GunnyScoreReport {
  const me = myActorId ? state.actors.find((a) => a.id === myActorId) ?? null : null;
  const isDraw = verifiedResult ? verifiedResult.isDraw : state.winnerTeam === null;
  const won = isDraw
    ? false
    : verifiedResult
      ? verifiedResult.outcome === 'win'
      : Boolean(me && state.winnerTeam === me.team);
  const damageDealt = me?.damageDealt ?? 0;
  const pitKos = me?.pitKos ?? 0;
  const bossCleared = Boolean(state.bossCleared && won);
  const myStanding =
    verifiedResult && myActorId
      ? verifiedResult.standings.find((s) => s.playerId === myActorId) ?? null
      : null;
  const modeMods = getPveModeModifiers(state.pveMode, state.bossRushCount ?? 3);
  const speedBonus =
    bossCleared && state.pveMode === 'timed_raid' && (state.raidTurnLimit ?? 20) > 0
      ? Math.max(0, (state.raidTurnLimit ?? 20) - (state.raidTurnsUsed ?? 0)) * 120
      : 0;
  const score =
    myStanding?.score ??
    Math.round(
      (Math.round(damageDealt * 1.4) +
        pitKos * 600 +
        (bossCleared ? 1800 : 0) +
        (won ? 900 : isDraw ? 500 : 200) +
        speedBonus) *
        (state.mode === 'boss_raid' ? modeMods.scoreMult : 1.0),
    );
  const eloDelta =
    myStanding?.eloDelta ??
    (isDraw
      ? 0
      : won
        ? bossCleared
          ? state.pveMode === 'nightmare'
            ? 42
            : 32
          : 24
        : -14);

  return {
    game: 'gunny',
    won,
    isDraw,
    score,
    damageDealt,
    pitKos,
    bossCleared,
    mode: state.mode,
    ...(state.pveMode ? { pveMode: state.pveMode } : {}),
    ...(state.pvpFormat ? { pvpFormat: state.pvpFormat } : {}),
    eloDelta,
    ...(verifiedResult ? { verifiedResult, dedupeKey: verifiedResult.dedupeKey } : {}),
  };
}
