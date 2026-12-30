import {
  computeTargetBossPhase,
  getBossSquadScaling,
  getPhaseTransitionShieldEvent,
  getPveModeModifiers,
  getSquadPlayerCount,
  GUNNY_MUTATOR_LABELS_VI,
  hasActiveMutator,
  pickChaosMutators,
} from './gunnyBossModes';
import { GUNNY_BOSSES, GUNNY_WEAPONS } from './gunnyCatalog';
import {
  advanceTurnQueue,
  buildGunnerActor,
  checkMatchEnd,
  cloneGunnyState,
} from './gunnyEngine';
import {
  getLaunchSpeed,
  getWorldLaunchAngleDeg,
  nextDeterministicRand,
  simulateProjectile,
} from './gunnyPhysics';
import { type GunnyTerrain, rebuildTerrainFromState } from './gunnyTerrain';
import {
  GUNNY_WORLD,
  type GunnyActor,
  type GunnyBossEvent,
  type GunnyGameState,
  type GunnyHazardZone,
  type GunnyReplayProjectile,
  type MinionKind,
} from './gunnyTypes';

function applyDirectDamage(target: GunnyActor, rawDamage: number): number {
  const dmg = Math.max(1, Math.round(rawDamage));
  target.hp = Math.max(0, target.hp - dmg);
  if (target.hp <= 0) {
    target.alive = false;
    target.koReason = 'damage';
  }
  return dmg;
}

/** Wind-compensated ballistic solver for bosses so Mathias, Frost Empress & Sky Dragon aim accurately. */
function solveBossLaunchPower(
  state: GunnyGameState,
  terrain: GunnyTerrain,
  boss: GunnyActor,
  target: GunnyActor,
  angleDeg: number,
): number {
  const weapon = GUNNY_WEAPONS.phao;
  const worldAngle = getWorldLaunchAngleDeg(angleDeg, -1);
  let bestPower = 55;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let pwr = 20; pwr <= 96; pwr += 4) {
    const res = simulateProjectile({
      state,
      terrain,
      shooter: { ...boss, facing: -1 },
      weapon,
      speed: getLaunchSpeed(pwr),
      worldAngleDeg: worldAngle,
      ballIndex: 0,
      delayMs: 0,
      ballStyle: 'boss_cannon',
      isPow: false,
      isFly: false,
      isFrost: false,
      controlBall: false,
      ignoreArmor: false,
      damagePlus: 1,
      shootMinus: 1,
      dryRun: true,
    });
    const d = Math.hypot(res.impact.x - target.x, res.impact.y - (target.y - target.hitboxHeight * 0.45));
    if (d < bestDist) {
      bestDist = d;
      bestPower = pwr;
    }
  }
  return bestPower;
}

function spawnBossMinions(
  state: GunnyGameState,
  terrain: GunnyTerrain,
  boss: GunnyActor,
  count: number,
  maxMinions: number,
  kind: MinionKind,
  label: string,
  bossEvents: GunnyBossEvent[],
): void {
  const activeMinions = state.actors.filter((a) => a.alive && a.kind === 'minion').length;
  const toSpawn = Math.max(0, Math.min(count, maxMinions - activeMinions));
  if (toSpawn <= 0 || !boss.bossId) return;
  const spec = GUNNY_BOSSES[boss.bossId];
  const minionNames: Record<MinionKind, string> = {
    worker_ant: 'Kiến Thợ',
    gulu_guard: 'Lính Gà Gulu',
    bombling: 'Bombling',
    ice_golem: 'Người Đá Băng',
    flame_imp: 'Tiểu Quỷ Lửa',
  };
  for (let i = 0; i < toSpawn; i += 1) {
    const sx = Math.max(760, boss.x - 160 - i * 95);
    const sy = terrain.findGroundY(sx, 340) ?? 560;
    state.actors.push({
      ...buildGunnerActor({
        id: `minion-${kind}-${state.turnNumber}-${i}`,
        name: minionNames[kind],
        kind: 'bot',
        team: 2,
        weaponId: kind === 'bombling' ? 'luudan' : 'lugach',
        avatarId: kind === 'bombling' || kind === 'flame_imp' ? 'mage' : 'knight',
        x: sx,
        y: sy,
        facing: -1,
        initialDelay: 9999,
      }),
      kind: 'minion',
      minionKind: kind,
      hp: spec.minionHp,
      maxHp: spec.minionHp,
    });
  }
  bossEvents.push({
    kind: 'summon',
    label,
    x: boss.x - 140,
    y: boss.y - 40,
    intensity: 'normal',
    sfxCue: 'boss_warn',
  });
}

function resolveHazardZones(
  state: GunnyGameState,
  terrain: GunnyTerrain,
  players: GunnyActor[],
  bossEvents: GunnyBossEvent[],
  dmgMult: number,
): void {
  const remaining: GunnyHazardZone[] = [];
  for (const hz of state.hazardZones ?? []) {
    const nextTurns = hz.turnsLeft - 1;
    if (nextTurns > 0) {
      remaining.push({ ...hz, turnsLeft: nextTurns });
      continue;
    }

    const hitIds: string[] = [];
    const effDmg = Math.round(hz.damage * dmgMult);
    for (const p of players) {
      if (!p.alive) continue;
      const hit =
        hz.kind === 'flame_sweep'
          ? Math.abs(p.x - hz.x) <= (hz.width ?? hz.radius * 2) * 0.5
          : Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.radius + p.hitboxHalfW;
      if (!hit) continue;
      applyDirectDamage(p, effDmg);
      hitIds.push(p.id);
      if (hz.kind === 'frost_nova' && p.alive) {
        p.status.frozenTurns = 1;
        p.status.fatigueTurns = 1;
      } else if (hz.kind === 'flame_sweep' && p.alive) {
        p.status.burnTurns = 2;
        p.status.burnDamage = 110;
      }
    }

    if (hz.kind === 'meteor') {
      const craterR = hasActiveMutator(state, 'fragile_earth') ? 56 : 42;
      if (terrain.digCrater(hz.x, hz.y, craterR)) {
        state.craters.push({ x: Math.round(hz.x), y: Math.round(hz.y), radius: craterR });
      }
      for (const p of players) {
        if (!p.alive) continue;
        if (Math.abs(p.x - hz.x) <= craterR + 28) {
          const gY = terrain.findGroundY(p.x, Math.max(20, p.y - 16));
          if (gY === null || gY >= GUNNY_WORLD.ABYSS_Y) {
            p.hp = 0;
            p.alive = false;
            p.koReason = 'abyss';
          } else {
            p.y = gY;
          }
        }
      }
      bossEvents.push({
        kind: 'meteor_impact',
        label: `Thiên thạch giáng xuống (${effDmg} DMG)!`,
        x: hz.x,
        y: hz.y,
        radius: hz.radius,
        damage: effDmg,
        targetIds: hitIds,
        intensity: 'heavy',
        sfxCue: 'boss_meteor',
      });
    } else if (hz.kind === 'laser') {
      bossEvents.push({
        kind: 'laser_beam',
        label: `${hz.label} (-${effDmg} HP)!`,
        x: hz.x,
        y: hz.y,
        targetX: hz.x,
        targetY: hz.y,
        radius: hz.radius,
        damage: effDmg,
        targetIds: hitIds,
        intensity: 'heavy',
        sfxCue: 'boss_laser',
      });
    } else if (hz.kind === 'frost_nova') {
      bossEvents.push({
        kind: 'shatter',
        label: `Bão Tuyết Cực Hàn nổ tung (-${effDmg} HP)!`,
        x: hz.x,
        y: hz.y,
        radius: hz.radius,
        damage: effDmg,
        targetIds: hitIds,
        intensity: 'heavy',
        sfxCue: 'boss_quake_heavy',
      });
    }
  }
  state.hazardZones = remaining;
}

function addTelegraphZones(
  state: GunnyGameState,
  boss: GunnyActor,
  players: GunnyActor[],
  kind: GunnyHazardZone['kind'],
  count: number,
  radius: number,
  damage: number,
  label: string,
  bossEvents: GunnyBossEvent[],
): void {
  const living = players.filter((p) => p.alive);
  if (living.length === 0) return;
  const zones = state.hazardZones ?? [];
  for (let i = 0; i < count; i += 1) {
    const pick = living[i % living.length];
    const jitter = i >= living.length ? ((i % 2 === 0 ? 1 : -1) * 95) : 0;
    const zx = Math.max(140, Math.min(1180, Math.round(pick.x + jitter)));
    const zy = Math.round(pick.y);
    zones.push({
      id: `hz-${kind}-${state.turnNumber}-${i}`,
      kind,
      x: zx,
      y: zy,
      radius,
      turnsLeft: 1,
      damage,
      ownerId: boss.id,
      label,
    });
    bossEvents.push({
      kind: 'telegraph',
      label: `Cảnh báo: ${label}! Di chuyển hoặc Bay để né!`,
      x: zx,
      y: zy,
      radius,
      intensity: 'normal',
      sfxCue: 'boss_telegraph',
    });
  }
  state.hazardZones = zones;
  state.telegraphBanner = `Cảnh báo: ${label} sẽ giáng xuống lượt sau!`;
}

/** Executes Gunny v2 Boss Raid AI across all 5 Bosses, 3-Phase Escalation, & 5 PvE Modes. */
export function executeBossTurn(
  prevState: GunnyGameState,
  bossIdActor: string,
  existingTerrain?: GunnyTerrain,
): GunnyGameState {
  if (prevState.phase === 'finished') return prevState;
  const state = cloneGunnyState(prevState);
  const boss = state.actors.find((a) => a.id === bossIdActor && a.kind === 'boss' && a.alive);
  if (!boss || !boss.bossId) return prevState;

  const terrain = existingTerrain ?? rebuildTerrainFromState(state.mapId, state.craters);
  const players = state.actors.filter((a) => a.alive && a.team === 1);
  if (players.length === 0) {
    checkMatchEnd(state);
    return state;
  }

  const bossSpec = GUNNY_BOSSES[boss.bossId];
  const squadCount = getSquadPlayerCount(state);
  const squadScaling = getBossSquadScaling(squadCount);
  const modeMods = getPveModeModifiers(state.pveMode, state.bossRushCount ?? 3);
  const projectiles: GunnyReplayProjectile[] = [];
  const bossEvents: GunnyBossEvent[] = [];
  const cycle = boss.bossCycleIndex ?? 0;
  const weapon = GUNNY_WEAPONS.phao;
  state.telegraphBanner = null;
  if ((boss.vulnerableTurns ?? 0) > 0) boss.vulnerableTurns = (boss.vulnerableTurns ?? 1) - 1;

  // Timed Raid expiry -> Boss Berserk Wipe!
  if (state.pveMode === 'timed_raid' && (state.raidTurnLimit ?? 20) > 0) {
    if ((state.raidTurnsUsed ?? 0) >= (state.raidTurnLimit ?? 20)) {
      for (const p of players) applyDirectDamage(p, 9999);
      bossEvents.push({
        kind: 'rage_wipe',
        label: 'HẾT 20 LƯỢT! Boss Cuồng Nộ Quét Sạch Chiến Trường!',
        x: boss.x,
        y: boss.y - 60,
        damage: 9999,
        targetIds: players.map((p) => p.id),
        intensity: 'ultimate',
        sfxCue: 'boss_quake_heavy',
      });
      state.lastShotReplay = {
        seq: (prevState.lastShotReplay?.seq ?? 0) + 1,
        shooterId: boss.id,
        shooterName: boss.name,
        weaponId: 'phao',
        usedItems: [],
        isPow: false,
        isFly: false,
        isFrost: false,
        angle: 48,
        power: 60,
        facing: -1,
        windBefore: state.windTenths / 10,
        projectiles,
        bossEvents,
      };
      checkMatchEnd(state);
      state.version += 1;
      return state;
    }
  }

  // Chaos Mutator rotation every 3 boss rounds
  if (state.pveMode === 'chaos_mutator' && cycle > 0 && cycle % 3 === 0) {
    const nextMuts = pickChaosMutators(state.terrainSeed, Math.floor(cycle / 3));
    state.activeMutators = nextMuts;
    bossEvents.push({
      kind: 'mutator_trigger',
      label: `Biến Dị mới: ${nextMuts.map((m) => GUNNY_MUTATOR_LABELS_VI[m]).join(' + ')}`,
      x: 800,
      y: 260,
      intensity: 'heavy',
      sfxCue: 'boss_telegraph',
    });
  }
  if (hasActiveMutator(state, 'gale_force')) {
    state.windTenths = state.windTenths >= 0 ? 38 : -38;
  }

  // Phase transition check (100% -> 65% -> 30%, or Nightmare 75% -> 40%)
  const currentPhase = boss.bossPhase ?? 1;
  const targetPhase = computeTargetBossPhase(boss);
  if (targetPhase > currentPhase) {
    boss.bossPhase = targetPhase;
    const isFinalPhase = targetPhase >= (boss.bossMaxPhases ?? 3);
    if (isFinalPhase) boss.bossEnraged = true;
    state.windTenths = state.windTenths >= 0 ? -32 : 32;
    bossEvents.push({
      kind: 'phase_transition',
      label: isFinalPhase
        ? `${boss.name} bước vào PHA ${targetPhase} - CUỒNG NỘ HỦY DIỆT!`
        : `${boss.name} chuyển sang PHA ${targetPhase} - TĂNG TỐC & GIÁP NĂNG LƯỢNG!`,
      x: boss.x,
      y: boss.y - boss.hitboxHeight,
      phase: targetPhase,
      intensity: 'ultimate',
      sfxCue: 'boss_phase_roar',
    });
    bossEvents.push(getPhaseTransitionShieldEvent(boss, targetPhase));
  }

  const phase = boss.bossPhase ?? 1;
  const enrageDmgMult = boss.bossEnraged ? 1.2 : 1.0;
  const dmgMult = modeMods.damageMult * enrageDmgMult * (hasActiveMutator(state, 'glass_cannon') ? 1.35 : 1.0);

  // Resolve active telegraphed hazard zones before boss's main action
  resolveHazardZones(state, terrain, players, bossEvents, dmgMult);

  // Chaos Mutator meteor shower extra hazard
  if (hasActiveMutator(state, 'meteor_shower') && cycle % 2 === 0) {
    addTelegraphZones(state, boss, players, 'meteor', 1, 86, 360, 'Mưa Thiên Thạch Hỗn Loạn', bossEvents);
  }

  // Step active minions first
  const livingPlayers = players.filter((p) => p.alive);
  for (const m of state.actors) {
    if (!m.alive || m.kind !== 'minion') continue;
    const nearest = [...livingPlayers].sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0];
    if (!nearest) continue;
    const dir: -1 | 1 = nearest.x < m.x ? -1 : 1;
    m.facing = dir;
    for (let s = 0; s < 24; s += 1) {
      const step = terrain.stepWalk(m.x, m.y, dir);
      if (!step.moved || step.fellToAbyss) break;
      m.x = step.x;
      m.y = step.y;
    }
    if (Math.abs(nearest.x - m.x) <= 115) {
      const baseMinionDmg = m.minionKind === 'bombling' ? 360 : m.minionKind === 'ice_golem' ? 210 : 145;
      const dmg = applyDirectDamage(nearest, baseMinionDmg * dmgMult);
      if (m.minionKind === 'bombling') {
        m.hp = 0;
        m.alive = false;
        bossEvents.push({
          kind: 'bombling_explode',
          label: `Bombling phát nổ (-${dmg} HP)!`,
          x: m.x,
          y: m.y,
          radius: 90,
          damage: dmg,
          targetIds: [nearest.id],
          intensity: 'heavy',
          sfxCue: 'explosion',
        });
      }
    }
  }

  const stillAlive = players.filter((p) => p.alive);
  if (stillAlive.length === 0) {
    checkMatchEnd(state);
    state.version += 1;
    return state;
  }

  const target = stillAlive[Math.floor(nextDeterministicRand(state) * stillAlive.length)];
  const fireBossVolley = (
    shots: number,
    ballStyle: GunnyReplayProjectile['ballStyle'],
    dmgScale: number,
    craterR: number,
    isFrost = false,
  ) => {
    const baseAngle = boss.bossId === 'sky_dragon' ? 42 : 48;
    const solvedPower = solveBossLaunchPower(state, terrain, boss, target, baseAngle);
    for (let i = 0; i < shots; i += 1) {
      const spread = shots === 1 ? 0 : (i - (shots - 1) / 2) * 3;
      projectiles.push(
        simulateProjectile({
          state,
          terrain,
          shooter: boss,
          weapon,
          speed: getLaunchSpeed(Math.max(18, Math.min(98, solvedPower + spread))),
          worldAngleDeg: getWorldLaunchAngleDeg(baseAngle + (i % 2 === 0 ? 0 : 3), -1),
          ballIndex: projectiles.length,
          delayMs: projectiles.length * 220,
          ballStyle,
          isPow: false,
          isFly: false,
          isFrost,
          controlBall: isFrost,
          ignoreArmor: false,
          damagePlus: dmgScale * dmgMult,
          shootMinus: 1,
          overrideCraterRadius: craterR,
          overrideBlastRadius: 68,
        }),
      );
    }
  };

  // Anti-cheese proximity punish slam
  const closePlayer = stillAlive.find((p) =>
    boss.bossId === 'ant_queen' ? p.x > 1140 : Math.abs(p.x - boss.x) < 165,
  );
  if (closePlayer) {
    const slamDmg = applyDirectDamage(closePlayer, 560 * dmgMult);
    bossEvents.push({
      kind: 'proximity_slam',
      label: `${boss.name} đập cận chiến (-${slamDmg} HP)!`,
      x: closePlayer.x,
      y: closePlayer.y,
      radius: 140,
      damage: slamDmg,
      targetIds: [closePlayer.id],
      intensity: 'heavy',
      sfxCue: 'boss_quake_heavy',
    });
  } else if (boss.bossId === 'ant_queen') {
    const step = cycle % 3;
    if (step === 0) {
      spawnBossMinions(state, terrain, boss, phase >= 2 ? 3 : 2, squadScaling.maxMinions, 'worker_ant', 'Kiến Chúa triệu hồi bầy Kiến Thợ!', bossEvents);
    } else if (step === 1) {
      fireBossVolley(phase >= 2 ? 3 : 2, 'acid', 0.95, 26);
    } else {
      boss.hp = Math.min(boss.maxHp, boss.hp + Math.round(320 * squadScaling.hpMult));
      bossEvents.push({ kind: 'heal', label: 'Kiến Chúa hồi phục sinh lực!', x: boss.x, y: boss.y - 60, intensity: 'normal', sfxCue: 'heal' });
      if (phase >= 2) fireBossVolley(1, 'acid', 0.85, 24);
    }
  } else if (boss.bossId === 'gulu_king') {
    const step = cycle % 4;
    if (step === 0) {
      state.crystalWalls = [];
      const qDmg = Math.round(180 * dmgMult);
      for (const p of stillAlive) applyDirectDamage(p, qDmg);
      bossEvents.push({ kind: 'quake', label: `Vua Gà Gulu tung Địa Chấn Hoàng Gia (-${qDmg} HP)!`, x: boss.x, y: boss.y, radius: 420, damage: qDmg, targetIds: stillAlive.map((p) => p.id), intensity: 'heavy', sfxCue: 'boss_quake_heavy' });
    } else if (step === 1) {
      fireBossVolley(1, 'frost', 1.0, 14, true);
      const wallX = boss.x - 110;
      const wallY = terrain.findGroundY(wallX, 380) ?? boss.y;
      state.crystalWalls.push({ id: `ice-wall-${state.turnNumber}`, x: wallX, y: wallY, width: 38, height: 190, hp: Math.round(450 * squadScaling.shieldMult), maxHp: Math.round(450 * squadScaling.shieldMult) });
      state.telegraphBanner = 'Cảnh báo: Vua Gà Gulu chuẩn bị Phá Băng 3x lượt sau!';
      bossEvents.push({ kind: 'crystal_wall', label: 'Vua Gà dựng Tường Băng Pha Lê & bắn Đạn Băng!', x: wallX, y: wallY, intensity: 'heavy', sfxCue: 'frost' });
    } else if (step === 2) {
      const frozen = stillAlive.filter((p) => p.status.frozenTurns > 0);
      if (frozen.length > 0) {
        const sDmg = Math.round(660 * dmgMult);
        for (const fp of frozen) {
          fp.status.frozenTurns = 0;
          applyDirectDamage(fp, sDmg);
        }
        bossEvents.push({ kind: 'shatter', label: `PHÁ BĂNG 3x (-${sDmg} HP)!`, x: frozen[0].x, y: frozen[0].y, radius: 140, damage: sDmg, targetIds: frozen.map((f) => f.id), intensity: 'ultimate', sfxCue: 'boss_quake_heavy' });
      } else {
        spawnBossMinions(state, terrain, boss, phase >= 2 ? 2 : 1, squadScaling.maxMinions, 'gulu_guard', 'Vua Gà triệu hồi Lính Gà Hộ Vệ!', bossEvents);
      }
    } else {
      boss.hp = Math.min(boss.maxHp, boss.hp + Math.round(380 * squadScaling.hpMult));
      fireBossVolley(phase >= 2 ? 3 : 2, 'boss_cannon', 0.98, 28);
      bossEvents.push({ kind: 'heal', label: 'Vua Gà hồi phục & khai hỏa pháo hoàng gia!', x: boss.x, y: boss.y - 60, intensity: 'normal', sfxCue: 'heal' });
    }
  } else if (boss.bossId === 'mathias') {
    // HEAVILY BUFFED STAGE 3 VUA BOM MATHIAS (3 Phases: 100% -> 65% -> 30%)
    if (boss.rageState === 'charging' || boss.rageState === 'stunned') {
      if (boss.rageState === 'stunned') {
        boss.rageState = 'idle';
        boss.vulnerableTurns = 1;
        const recoil = 450;
        boss.hp = Math.max(0, boss.hp - recoil);
        if (boss.hp <= 0) {
          boss.alive = false;
          boss.koReason = 'damage';
        }
        bossEvents.push({ kind: 'rage_interrupt', label: `NGẮT CHIÊU THÀNH CÔNG! Mathias choáng (-${recoil} HP, +25% ST nhận)!`, x: boss.x, y: boss.y - 70, damage: recoil, intensity: 'heavy', sfxCue: 'boss_shield_break' });
      } else {
        boss.rageState = 'idle';
        const wipeDmg = Math.round(1350 * dmgMult);
        for (const p of stillAlive) {
          applyDirectDamage(p, wipeDmg);
          if (terrain.digCrater(p.x, p.y, 44)) {
            state.craters.push({ x: Math.round(p.x), y: Math.round(p.y), radius: 44 });
          }
        }
        bossEvents.push({ kind: 'rage_wipe', label: `VƯƠNG MIỆN BOM HỦY DIỆT! Mathias gây -${wipeDmg} HP toàn bản đồ!`, x: boss.x, y: boss.y - 90, radius: 900, damage: wipeDmg, targetIds: stillAlive.map((p) => p.id), intensity: 'ultimate', sfxCue: 'boss_quake_heavy' });
      }
    } else if (phase === 3) {
      // Phase 3 Enrage (<30% HP): Double-Action turns + Cataclysm Charge every 3 turns
      const p3Step = cycle % 3;
      if (p3Step === 2) {
        boss.rageState = 'charging';
        boss.rageDamageTaken = 0;
        state.telegraphBanner = `NGUY HIỂM: Mathias tụ Vương Miện Bom (cần ${boss.bossRageThreshold ?? 750} ST phá chiêu)!`;
        bossEvents.push({ kind: 'rage_charge', label: 'Mathias Cuồng Nộ tụ Vương Miện Bom!', x: boss.x, y: boss.y - boss.hitboxHeight, intensity: 'ultimate', sfxCue: 'boss_phase_roar' });
        addTelegraphZones(state, boss, stillAlive, 'meteor', 2 + modeMods.extraTelegraphs, 96, 520, 'Mưa Thiên Thạch Cuồng Nộ', bossEvents);
      } else if (p3Step === 0) {
        addTelegraphZones(state, boss, stillAlive, 'meteor', 2 + modeMods.extraTelegraphs, 96, 520, 'Mưa Thiên Thạch Dung Nham', bossEvents);
        fireBossVolley(3, 'boss_cannon', 1.08, 34);
      } else {
        spawnBossMinions(state, terrain, boss, 3, squadScaling.maxMinions, 'bombling', 'Mathias Cuồng Nộ thả 3 Bombling!', bossEvents);
        const laserDmg = Math.round(460 * dmgMult);
        applyDirectDamage(target, laserDmg);
        bossEvents.push({ kind: 'laser_beam', label: `Tia Laser Dung Nham thiêu đốt ${target.name} (-${laserDmg} HP)!`, x: boss.x - 40, y: boss.y - 80, targetX: target.x, targetY: target.y - 22, width: 34, damage: laserDmg, targetIds: [target.id], intensity: 'heavy', sfxCue: 'boss_laser' });
      }
    } else if (phase === 2) {
      // Phase 2 (65%-30% HP): Magma Laser, Triple Magma Barrage, Meteor Telegraph, Scaled Calamity Charge
      const p2Step = cycle % 4;
      if (p2Step === 0) {
        const laserDmg = Math.round(460 * dmgMult);
        applyDirectDamage(target, laserDmg);
        bossEvents.push({ kind: 'laser_beam', label: `Mathias phóng Tia Laser Dung Nham (-${laserDmg} HP)!`, x: boss.x - 40, y: boss.y - 80, targetX: target.x, targetY: target.y - 22, width: 32, damage: laserDmg, targetIds: [target.id], intensity: 'heavy', sfxCue: 'boss_laser' });
      } else if (p2Step === 1) {
        fireBossVolley(3, 'boss_cannon', 1.02, 32);
        addTelegraphZones(state, boss, stillAlive, 'meteor', 1 + modeMods.extraTelegraphs, 92, 520, 'Thiên Thạch Dung Nham', bossEvents);
      } else if (p2Step === 2) {
        spawnBossMinions(state, terrain, boss, 2, squadScaling.maxMinions, 'bombling', 'Mathias thả 2 Bombling cảm tử!', bossEvents);
        target.status.sealTurns = 1;
        bossEvents.push({ kind: 'seal_curse', label: `Mathias nguyền Phong Ấn ${target.name}!`, x: target.x, y: target.y - 30, targetIds: [target.id], intensity: 'normal', sfxCue: 'boss_warn' });
      } else {
        boss.rageState = 'charging';
        boss.rageDamageTaken = 0;
        state.telegraphBanner = `NGUY HIỂM: Bắn điểm yếu (cần ${boss.bossRageThreshold ?? 750} ST phá chiêu)!`;
        bossEvents.push({ kind: 'rage_charge', label: 'Mathias tụ năng lượng Vương Miện Bom! Phá chiêu ngay!', x: boss.x, y: boss.y - boss.hitboxHeight, intensity: 'ultimate', sfxCue: 'boss_phase_roar' });
      }
    } else {
      // Phase 1 (100%-65% HP): Smart Player-Seeking Flame Sweep, Meteor Telegraph, Seal + Twin Magma Bombs, Bomblings
      const p1Step = cycle % 4;
      if (p1Step === 0) {
        const sweepCenter = target.x;
        const sweepWidth = 420;
        const sweepDmg = Math.round(380 * dmgMult);
        const hitPlayers = stillAlive.filter((p) => Math.abs(p.x - sweepCenter) <= sweepWidth * 0.5);
        for (const hp of hitPlayers) {
          applyDirectDamage(hp, sweepDmg);
          if (hp.alive) {
            hp.status.burnTurns = 2;
            hp.status.burnDamage = 110;
          }
        }
        bossEvents.push({ kind: 'flame_sweep', label: `Biển Lửa Mathias quét trúng mục tiêu (-${sweepDmg} HP + Thiêu Đốt)!`, x: sweepCenter, y: target.y, width: sweepWidth, damage: sweepDmg, targetIds: hitPlayers.map((p) => p.id), intensity: 'heavy', sfxCue: 'boss_laser' });
      } else if (p1Step === 1) {
        addTelegraphZones(state, boss, stillAlive, 'meteor', Math.min(2, stillAlive.length) + modeMods.extraTelegraphs, 92, 520, 'Thiên Thạch Dung Nham', bossEvents);
      } else if (p1Step === 2) {
        target.status.sealTurns = 1;
        fireBossVolley(2, 'boss_cannon', 0.98, 30);
        bossEvents.push({ kind: 'seal_curse', label: `Mathias nguyền Phong Ấn ${target.name} & bắn pháo dung nham kép!`, x: target.x, y: target.y - 30, targetIds: [target.id], intensity: 'normal', sfxCue: 'boss_warn' });
      } else {
        spawnBossMinions(state, terrain, boss, squadCount >= 3 ? 3 : 2, squadScaling.maxMinions, 'bombling', 'Mathias thả đội Bombling cảm tử!', bossEvents);
      }
    }
  } else if (boss.bossId === 'frost_empress') {
    // STAGE 4: NỮ HOÀNG BĂNG GIÁ (3 Phases, Blizzard Wind Lock, Subzero Nova, Glacial Lance, Absolute Zero)
    state.windTenths = cycle % 2 === 0 ? -40 : 40;
    if (boss.rageState === 'charging' || boss.rageState === 'stunned') {
      if (boss.rageState === 'stunned') {
        boss.rageState = 'idle';
        boss.vulnerableTurns = 1;
        boss.hp = Math.max(0, boss.hp - 480);
        if (boss.hp <= 0) { boss.alive = false; boss.koReason = 'damage'; }
        bossEvents.push({ kind: 'rage_interrupt', label: 'PHÁ VỠ ĐỘ KHÔNG TUYỆT ĐỐI! Nữ Hoàng Băng choáng (-480 HP)!', x: boss.x, y: boss.y - 70, damage: 480, intensity: 'heavy', sfxCue: 'boss_shield_break' });
      } else {
        boss.rageState = 'idle';
        const wipeDmg = Math.round(1380 * dmgMult);
        for (const p of stillAlive) {
          applyDirectDamage(p, wipeDmg);
          if (p.alive) p.status.frozenTurns = 1;
        }
        bossEvents.push({ kind: 'rage_wipe', label: `ĐỘ KHÔNG TUYỆT ĐỐI! Nữ Hoàng Băng gây -${wipeDmg} HP & Đóng Băng!`, x: boss.x, y: boss.y - 80, radius: 900, damage: wipeDmg, targetIds: stillAlive.map((p) => p.id), intensity: 'ultimate', sfxCue: 'boss_quake_heavy' });
      }
    } else {
      const step = cycle % 4;
      if (step === 0) {
        addTelegraphZones(state, boss, stillAlive, 'frost_nova', (phase >= 2 ? 2 : 1) + modeMods.extraTelegraphs, 110, 500, 'Bão Tuyết Cực Hàn', bossEvents);
        if (phase >= 3) fireBossVolley(2, 'frost', 0.9, 16, true);
      } else if (step === 1) {
        const lanceDmg = Math.round(480 * dmgMult);
        applyDirectDamage(target, lanceDmg);
        if (target.alive) target.status.fatigueTurns = 1;
        bossEvents.push({ kind: 'laser_beam', label: `Thương Băng Laser xuyên thấu ${target.name} (-${lanceDmg} HP)!`, x: boss.x - 42, y: boss.y - 84, targetX: target.x, targetY: target.y - 22, width: 30, damage: lanceDmg, targetIds: [target.id], intensity: 'heavy', sfxCue: 'boss_laser' });
      } else if (step === 2) {
        spawnBossMinions(state, terrain, boss, phase >= 3 ? 3 : 2, squadScaling.maxMinions, 'ice_golem', 'Nữ Hoàng Băng triệu hồi Người Đá Băng!', bossEvents);
      } else if (phase >= 2) {
        boss.rageState = 'charging';
        boss.rageDamageTaken = 0;
        state.telegraphBanner = `NGUY HIỂM: Nữ Hoàng Băng tụ Độ Không Tuyệt Đối (cần ${boss.bossRageThreshold ?? 820} ST)!`;
        bossEvents.push({ kind: 'rage_charge', label: 'Nữ Hoàng Băng tụ Độ Không Tuyệt Đối! Phá chiêu ngay!', x: boss.x, y: boss.y - boss.hitboxHeight, intensity: 'ultimate', sfxCue: 'boss_phase_roar' });
      } else {
        fireBossVolley(2, 'frost', 0.95, 16, true);
      }
    }
  } else if (boss.bossId === 'sky_dragon') {
    // STAGE 5: HẮC LONG HỦY DIỆT (3 Phases, Bridge-Breaker Fireballs, Sky Meteor Barrage, Crimson Dragon Breath, Apocalypse Dive)
    if (boss.rageState === 'charging' || boss.rageState === 'stunned') {
      if (boss.rageState === 'stunned') {
        boss.rageState = 'idle';
        boss.vulnerableTurns = 1;
        boss.hp = Math.max(0, boss.hp - 520);
        if (boss.hp <= 0) { boss.alive = false; boss.koReason = 'damage'; }
        bossEvents.push({ kind: 'rage_interrupt', label: 'NGẮT HƠI THỞ TẬN THẾ! Hắc Long choáng (-520 HP)!', x: boss.x, y: boss.y - 75, damage: 520, intensity: 'heavy', sfxCue: 'boss_shield_break' });
      } else {
        boss.rageState = 'idle';
        const wipeDmg = Math.round(1480 * dmgMult);
        for (const p of stillAlive) {
          applyDirectDamage(p, wipeDmg);
          if (terrain.digCrater(p.x, p.y, 52)) {
            state.craters.push({ x: Math.round(p.x), y: Math.round(p.y), radius: 52 });
          }
        }
        bossEvents.push({ kind: 'rage_wipe', label: `TẬN THẾ HẮC LONG! Gây -${wipeDmg} HP & phá sập cầu treo!`, x: boss.x, y: boss.y - 90, radius: 950, damage: wipeDmg, targetIds: stillAlive.map((p) => p.id), intensity: 'ultimate', sfxCue: 'boss_quake_heavy' });
      }
    } else {
      const step = cycle % 4;
      if (step === 0) {
        fireBossVolley(phase >= 3 ? 3 : 2, 'boss_cannon', 1.12, 48);
        if (phase >= 3) {
          addTelegraphZones(state, boss, stillAlive, 'meteor', 2 + modeMods.extraTelegraphs, 96, 540, 'Mưa Sao Băng Hắc Long', bossEvents);
        }
      } else if (step === 1) {
        addTelegraphZones(state, boss, stillAlive, 'meteor', (phase >= 2 ? 3 : 2) + modeMods.extraTelegraphs, 96, 540, 'Mưa Thiên Thạch Hắc Long', bossEvents);
      } else if (step === 2) {
        const breathDmg = Math.round(520 * dmgMult);
        applyDirectDamage(target, breathDmg);
        if (target.alive) {
          target.status.burnTurns = 2;
          target.status.burnDamage = 125;
        }
        bossEvents.push({ kind: 'laser_beam', label: `Hơi Thở Rồng Lửa thiêu rụi ${target.name} (-${breathDmg} HP)!`, x: boss.x - 46, y: boss.y - 90, targetX: target.x, targetY: target.y - 24, width: 38, damage: breathDmg, targetIds: [target.id], intensity: 'ultimate', sfxCue: 'boss_laser' });
        if (phase >= 2) {
          spawnBossMinions(state, terrain, boss, 2, squadScaling.maxMinions, 'flame_imp', 'Hắc Long triệu hồi Tiểu Quỷ Lửa!', bossEvents);
        }
      } else {
        boss.rageState = 'charging';
        boss.rageDamageTaken = 0;
        state.telegraphBanner = `NGUY HIỂM: Hắc Long tụ Tận Thế (cần ${boss.bossRageThreshold ?? 920} ST phá chiêu)!`;
        bossEvents.push({ kind: 'rage_charge', label: 'Hắc Long tụ Hơi Thở Tận Thế! Tập trung hỏa lực ngay!', x: boss.x, y: boss.y - boss.hitboxHeight, intensity: 'ultimate', sfxCue: 'boss_phase_roar' });
      }
    }
  }

  boss.bossCycleIndex = cycle + 1;
  const effDelay = Math.max(
    740,
    Math.round(
      bossSpec.delay *
        squadScaling.delayMult *
        modeMods.delayMult *
        (boss.bossEnraged ? 0.85 : 1.0),
    ),
  );
  boss.delay += effDelay;
  state.lastShotReplay = {
    seq: (prevState.lastShotReplay?.seq ?? 0) + 1,
    shooterId: boss.id,
    shooterName: boss.name,
    weaponId: 'phao',
    usedItems: [],
    isPow: false,
    isFly: false,
    isFrost: false,
    angle: 48,
    power: 60,
    facing: -1,
    windBefore: state.windTenths / 10,
    projectiles,
    bossEvents,
  };

  advanceTurnQueue(state);
  state.version += 1;
  return state;
}
