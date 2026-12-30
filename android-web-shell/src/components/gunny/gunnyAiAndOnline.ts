import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import { GUNNY_WEAPONS } from './gunnyCatalog';
import { getLaunchSpeed, getWorldLaunchAngleDeg, simulateProjectile } from './gunnyPhysics';
import { rebuildTerrainFromState } from './gunnyTerrain';
import {
  GUNNY_WORLD,
  normalizeGunnyTeamId,
  parseGunnyBossId,
  parseGunnyPveMode,
  parseGunnyPvpFormat,
  type BotDifficulty,
  type GunnyAction,
  type GunnyActor,
  type GunnyGameState,
  type GunnyHazardZone,
  type GunnyLaunchConfig,
  type GunnyMutatorId,
  type ItemId,
} from './gunnyTypes';

/** Wind-aware ballistic solver evaluating candidate angles & speeds against live destructible terrain. */
export function solveBotShot(
  state: GunnyGameState,
  bot: GunnyActor,
  target: GunnyActor,
  diff: BotDifficulty,
): { angle: number; power: number; facing: -1 | 1; items: ItemId[]; usePow: boolean } {
  const weapon = GUNNY_WEAPONS[bot.weaponId];
  const terrain = rebuildTerrainFromState(state.mapId, state.craters);
  const facing: -1 | 1 = target.x >= bot.x ? 1 : -1;

  // Target aim point (aim for Boss weak-point during rage charge!)
  const isWeakPointBoss =
    (target.bossId === 'mathias' ||
      target.bossId === 'frost_empress' ||
      target.bossId === 'sky_dragon') &&
    target.rageState === 'charging';
  const aimX = isWeakPointBoss ? target.x + (target.facing === -1 ? -44 : 14) : target.x;
  const aimY = isWeakPointBoss ? target.y - target.hitboxHeight - 40 : target.y - target.hitboxHeight * 0.45;

  // Candidate angles: test mid arcs + high-angle lobs for obstacle clearance
  const candidateAngles: number[] = [];
  const stepA = diff === 'easy' ? 12 : diff === 'medium' ? 8 : 6;
  for (let a = weapon.minAngle; a <= weapon.maxAngle; a += stepA) {
    candidateAngles.push(a);
  }
  if (!candidateAngles.includes(weapon.maxAngle)) {
    candidateAngles.push(weapon.maxAngle);
  }

  let bestDist = Number.POSITIVE_INFINITY;
  let bestAngle = Math.round((weapon.minAngle + weapon.maxAngle) / 2);
  let bestPower = 55;

  // Easy bot under-compensates wind; Hard bot uses exact wind
  const windCompFactor = diff === 'easy' ? 0.45 : diff === 'medium' ? 0.85 : 1.0;
  const simState: GunnyGameState = {
    ...state,
    windTenths: Math.round(state.windTenths * windCompFactor),
  };

  for (const ang of candidateAngles) {
    const worldAngle = getWorldLaunchAngleDeg(ang, facing);
    for (let pwr = 18; pwr <= 98; pwr += 6) {
      const res = simulateProjectile({
        state: simState,
        terrain,
        shooter: { ...bot, facing },
        weapon,
        speed: getLaunchSpeed(pwr),
        worldAngleDeg: worldAngle,
        ballIndex: 0,
        delayMs: 0,
        ballStyle: 'normal',
        isPow: false,
        isFly: false,
        isFrost: false,
        controlBall: false,
        ignoreArmor: false,
        damagePlus: 1,
        shootMinus: 1,
        dryRun: true,
      });
      const dist = Math.hypot(res.impact.x - aimX, res.impact.y - aimY);
      if (dist < bestDist) {
        bestDist = dist;
        bestAngle = ang;
        bestPower = pwr;
      }
    }
  }

  // Refine power +-5 in 1-unit steps around best candidate
  const refineWorld = getWorldLaunchAngleDeg(bestAngle, facing);
  for (let pwr = Math.max(10, bestPower - 5); pwr <= Math.min(100, bestPower + 5); pwr += 1) {
    const res = simulateProjectile({
      state: simState,
      terrain,
      shooter: { ...bot, facing },
      weapon,
      speed: getLaunchSpeed(pwr),
      worldAngleDeg: refineWorld,
      ballIndex: 0,
      delayMs: 0,
      ballStyle: 'normal',
      isPow: false,
      isFly: false,
      isFrost: false,
      controlBall: false,
      ignoreArmor: false,
      damagePlus: 1,
      shootMinus: 1,
      dryRun: true,
    });
    const dist = Math.hypot(res.impact.x - aimX, res.impact.y - aimY);
    if (dist < bestDist) {
      bestDist = dist;
      bestPower = pwr;
    }
  }

  // Difficulty scatter
  const scatter = diff === 'easy' ? 7 : diff === 'medium' ? 3 : 0.8;
  const jitter = ((state.turnNumber * 17 + Math.round(bot.x)) % 11 - 5) / 5;
  const finalPower = Math.max(10, Math.min(100, Math.round(bestPower + jitter * scatter)));

  // Tactical item selection
  const items: ItemId[] = [];
  let remEnergy = bot.energy;
  const usePow = bot.dander >= GUNNY_WORLD.MAX_DANDER && diff !== 'easy';

  if (bot.status.sealTurns <= 0) {
    if (bot.hp < bot.maxHp * 0.42 && (bot.itemCharges.heal ?? 0) > 0 && remEnergy >= 85) {
      items.push('heal');
      remEnergy -= 85;
    }
    const groundInfo = terrain.measureGroundDepth(target.x, target.y);
    const wantsBury = !groundInfo.hitsBedrock && groundInfo.totalDepth > 0 && groundInfo.totalDepth <= 115;

    if (diff === 'hard' && !usePow && wantsBury && remEnergy >= 110) {
      items.push('triple');
      remEnergy -= 110;
      if (remEnergy >= 65) {
        items.push('add_one');
        remEnergy -= 65;
      }
    } else if (diff === 'hard' && !usePow && remEnergy >= 110) {
      items.push('add_two');
      remEnergy -= 110;
      if (remEnergy >= 85) {
        items.push('dmg_50');
        remEnergy -= 85;
      }
    } else if (diff === 'medium' && !usePow && remEnergy >= 65) {
      items.push('add_one');
      remEnergy -= 65;
      if (remEnergy >= 55) {
        items.push('dmg_20');
        remEnergy -= 55;
      }
    }
  }

  return { angle: bestAngle, power: finalPower, facing, items, usePow };
}

export function buildBotTurnActions(state: GunnyGameState, botId: string): GunnyAction[] {
  const bot = state.actors.find((a) => a.id === botId && a.alive);
  if (!bot) return [{ type: 'skip' }];

  const enemies = state.actors.filter((a) => a.alive && a.team !== bot.team && a.status.stealthTurns <= 0);
  const pool = enemies.length > 0 ? enemies : state.actors.filter((a) => a.alive && a.team !== bot.team);
  if (pool.length === 0) return [{ type: 'skip' }];

  // Prioritize low-HP targets (<25%) like BaseGunnyII MonstrousHumanoid
  pool.sort((a, b) => {
    const lowA = a.hp / a.maxHp < 0.25 ? 0 : 1;
    const lowB = b.hp / b.maxHp < 0.25 ? 0 : 1;
    if (lowA !== lowB) return lowA - lowB;
    return Math.abs(a.x - bot.x) - Math.abs(b.x - bot.x);
  });

  const target = pool[0];
  const diff: BotDifficulty = bot.botDifficulty ?? 'medium';
  const plan = solveBotShot(state, bot, target, diff);
  const actions: GunnyAction[] = [];

  for (const itemId of plan.items) {
    actions.push({ type: 'use_item', itemId });
  }
  if (plan.usePow) {
    actions.push({ type: 'toggle_pow' });
  }
  actions.push({
    type: 'fire',
    angle: plan.angle,
    power: plan.power,
    facing: plan.facing,
    turnSecondsUsed: 4,
  });
  return actions;
}

// ---------------------------------------------------------------------------
// Online REST & SSE Sync Client (/api/minigames/gunny/rooms/{id}...)
// ---------------------------------------------------------------------------
function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
}

function asNum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

function asStr(v: unknown, fb = ''): string {
  return typeof v === 'string' ? v : fb;
}

export function normalizeServerGunnyState(raw: unknown): GunnyGameState | null {
  const root = asRecord(raw);
  if (!root) return null;
  const room = asRecord(root.room);
  const st = asRecord(room?.gameState) ?? asRecord(root.gameState) ?? root;
  if (!Array.isArray(st.actors) || st.actors.length === 0) return null;

  const actors: GunnyActor[] = st.actors
    .map((entry): GunnyActor | null => {
      const a = asRecord(entry);
      if (!a) return null;
      const stObj = asRecord(a.statuses) ?? asRecord(a.status);
      const tbObj = asRecord(a.turnBuffs);
      const weaponId = asStr(a.weaponId, 'lugach') as GunnyActor['weaponId'];
      const wSpec = GUNNY_WEAPONS[weaponId] ?? GUNNY_WEAPONS.lugach;
      const rawKind = asStr(a.kind || a.playerType, 'player');
      const kind: GunnyActor['kind'] =
        rawKind === 'boss' || rawKind === 'minion' || rawKind === 'bot' ? rawKind : 'player';
      const ballMode = asStr(tbObj?.ballMode ?? a.turnSpecialBall, 'normal');
      return {
        id: asStr(a.id),
        name: asStr(a.name || a.displayName, 'Gunner'),
        kind,
        team: normalizeGunnyTeamId(a.team),
        alive: a.alive !== false,
        koReason: a.koReason === 'abyss' || a.koReason === 'damage' ? a.koReason : null,
        x: asNum(a.x, 240),
        y: asNum(a.y, 500),
        facing: a.facing === -1 ? -1 : 1,
        angle: asNum(a.angle, 45),
        hp: asNum(a.hp, 1650),
        maxHp: Math.max(1, asNum(a.maxHp, 1650)),
        energy: asNum(a.energy, 240),
        maxEnergy: Math.max(1, asNum(a.maxEnergy, 240)),
        dander: asNum(a.dander, 0),
        delay: asNum(a.delay, 0),
        grade: asNum(a.grade, 15),
        baseDamage: asNum(a.baseDamage, wSpec.baseDamage),
        baseGuard: asNum(a.baseGuard, 95),
        attack: asNum(a.attack, 120 + wSpec.atkBonus),
        defence: asNum(a.defence, 90 + wSpec.defBonus),
        agility: asNum(a.agility, 110 + wSpec.agiBonus),
        lucky: asNum(a.lucky, 100 + wSpec.lukBonus),
        weaponId: wSpec.id,
        avatarId: asStr(a.avatarId, 'knight') as GunnyActor['avatarId'],
        bossId: parseGunnyBossId(a.bossId),
        minionKind: (asStr(a.minionKind) || undefined) as GunnyActor['minionKind'],
        bossCycleIndex: asNum(a.bossCycleIndex, 0),
        ...(typeof a.bossPhase === 'number' ? { bossPhase: a.bossPhase } : {}),
        ...(typeof a.bossMaxPhases === 'number' ? { bossMaxPhases: a.bossMaxPhases } : {}),
        ...(Array.isArray(a.bossPhaseThresholds)
          ? { bossPhaseThresholds: a.bossPhaseThresholds.filter((n): n is number => typeof n === 'number') }
          : {}),
        ...(typeof (a.bossShieldHp ?? a.bossShieldHP) === 'number'
          ? { bossShieldHp: (a.bossShieldHp ?? a.bossShieldHP) as number }
          : {}),
        ...(typeof (a.bossShieldMaxHp ?? a.bossShieldMaxHP) === 'number'
          ? { bossShieldMaxHp: (a.bossShieldMaxHp ?? a.bossShieldMaxHP) as number }
          : {}),
        ...(typeof a.bossRageThreshold === 'number' ? { bossRageThreshold: a.bossRageThreshold } : {}),
        ...(typeof a.bossEnraged === 'boolean' ? { bossEnraged: a.bossEnraged } : {}),
        ...(typeof (stObj?.vulnerableTurns ?? a.vulnerableTurns) === 'number'
          ? { vulnerableTurns: (stObj?.vulnerableTurns ?? a.vulnerableTurns) as number }
          : {}),
        rageState: (() => {
          const rawRage = asStr(a.bossRageState || a.rageState, 'idle');
          if (rawRage === 'interrupted' || rawRage === 'stunned') return 'stunned';
          if (rawRage === 'charging') return 'charging';
          return 'idle';
        })(),
        rageDamageTaken: asNum(a.bossRageDamageTaken ?? a.rageDamageTaken, 0),
        hitboxHalfW: asNum(a.hitboxHalfW, kind === 'boss' ? 50 : 18),
        hitboxHeight: asNum(a.hitboxHeight, kind === 'boss' ? 120 : 38),
        status: {
          frozenTurns: asNum(stObj?.frozenTurns, 0),
          stealthTurns: asNum(stObj?.hideTurns ?? stObj?.stealthTurns, 0),
          noHoleTurns: asNum(stObj?.noHoleTurns, 0),
          burnTurns: asNum(stObj?.burnTurns, 0),
          burnDamage: asNum(stObj?.burnDamage, 95),
          sealTurns: asNum(stObj?.sealTurns, 0),
          fatigueTurns: asNum(stObj?.fatigueTurns, 0),
        },
        flyCooldown: asNum(a.flyCooldown, 0),
        itemCharges: (asRecord(a.itemCharges) as Partial<Record<ItemId, number>>) ?? {
          frost: 2,
          heal: 2,
          hide: 2,
          guide: 2,
          pierce: 2,
          no_hole: 2,
          vane: 2,
        },
        turnItemsUsed: Array.isArray(tbObj?.usedItems)
          ? (tbObj.usedItems as ItemId[])
          : Array.isArray(a.turnItemsUsed)
            ? (a.turnItemsUsed as ItemId[])
            : [],
        turnShootCount: asNum(tbObj?.shootCount ?? a.turnShootCount, 1),
        turnBallCount: asNum(tbObj?.ballCount ?? a.turnBallCount, 1),
        turnDamagePlus: asNum(tbObj?.damagePlus ?? a.turnDamagePlus, 1),
        turnShootMinus: asNum(tbObj?.shootMinus ?? a.turnShootMinus, 1),
        turnControlBall: Boolean(tbObj?.controlBall ?? a.turnControlBall),
        turnIgnoreArmor: Boolean(tbObj?.ignoreArmor ?? a.turnIgnoreArmor),
        turnPowActive: Boolean(a.powActive ?? a.turnPowActive ?? ballMode === 'pow'),
        turnSpecialBall:
          ballMode === 'fly' || ballMode === 'frost' ? ballMode : 'normal',
        damageDealt: asNum(a.damageDealt, 0),
        kills: asNum(a.kills, 0),
        pitKos: asNum(a.pitKos, 0),
        bestHit: asNum(a.bestHit, 0),
        ...(typeof a.lastHitReason === 'string' ? { lastHitReason: a.lastHitReason } : {}),
      };
    })
    .filter((a): a is GunnyActor => a !== null);

  if (actors.length === 0) return null;

  const rawWindTenths =
    typeof st.windTenths === 'number'
      ? st.windTenths
      : typeof st.wind === 'number'
        ? Math.round(st.wind * 10)
        : 0;

  const rawWinner = typeof st.winnerTeam === 'number' && st.winnerTeam >= 1 && st.winnerTeam <= 4
    ? st.winnerTeam
    : null;
  const nonMinionCount = actors.filter((a) => a.kind !== 'minion').length;

  const normStatusTicks = (rawTicks: unknown): GunnyGameState['statusTicks'] => {
    if (!Array.isArray(rawTicks)) return undefined;
    return rawTicks
      .map((item) => {
        const t = asRecord(item);
        if (!t) return null;
        const actorId = asStr(t.actorId);
        const matched = actors.find((a) => a.id === actorId);
        const rawKind = asStr(t.kind, 'burn');
        const kind =
          rawKind === 'frozen_skip' || rawKind === 'abyss_walk' ? rawKind : 'burn';
        return {
          kind,
          actorId,
          actorName: asStr(t.displayName || t.actorName, matched?.name ?? 'Gunner'),
          x: asNum(t.x, matched?.x ?? 800),
          y: asNum(t.y, matched?.y ?? 480),
          damage: Math.max(0, Math.round(asNum(t.damage, 0))),
          newHp: Math.max(0, Math.round(asNum(t.newHp, matched?.hp ?? 0))),
          labelVi: asStr(t.labelVi, kind === 'frozen_skip' ? 'Đóng Băng - Mất Lượt!' : 'Thiêu Đốt'),
        };
      })
      .filter((x): x is NonNullable<GunnyGameState['statusTicks']>[number] => x !== null);
  };

  const rawReplay = asRecord(st.lastShotReplay) as GunnyGameState['lastShotReplay'];
  const normalizedReplay = rawReplay
    ? {
        ...rawReplay,
        ...(Array.isArray((rawReplay as unknown as Record<string, unknown>).statusTicks)
          ? { statusTicks: normStatusTicks((rawReplay as unknown as Record<string, unknown>).statusTicks) }
          : {}),
      }
    : null;
  const normalizedTicks = normStatusTicks(st.statusTicks);

  return {
    matchId: asStr(st.matchId, 'gunny-online'),
    mode: asStr(st.mode, 'online_pvp') as GunnyGameState['mode'],
    pvpFormat: parseGunnyPvpFormat(st.pvpFormat, nonMinionCount),
    pveMode: parseGunnyPveMode(st.pveMode),
    ...(st.bossRushCount === 5 || st.bossRushCount === 3 ? { bossRushCount: st.bossRushCount } : {}),
    activeMutators: Array.isArray(st.activeMutators)
      ? (st.activeMutators.filter((m): m is GunnyMutatorId => typeof m === 'string') as GunnyMutatorId[])
      : [],
    hazardZones: Array.isArray(st.hazardZones)
      ? st.hazardZones
          .map((hz) => {
            const h = asRecord(hz);
            if (!h) return null;
            const rawKind = asStr(h.kind, 'meteor');
            const kind: GunnyHazardZone['kind'] =
              rawKind === 'laser_line' || rawKind === 'laser'
                ? 'laser'
                : rawKind === 'flame_sweep'
                  ? 'flame_sweep'
                  : rawKind === 'frost_nova'
                    ? 'frost_nova'
                    : 'meteor';
            return {
              id: asStr(h.id, 'hz'),
              kind,
              x: asNum(h.x, 800),
              y: asNum(h.y, 520),
              radius: asNum(h.radius, 90),
              ...(typeof h.width === 'number' ? { width: h.width } : {}),
              turnsLeft: asNum(h.turnsLeft, 1),
              damage: asNum(h.damage, 420),
              ownerId: asStr(h.ownerId, 'boss'),
              label: asStr(h.label, 'Vùng nguy hiểm'),
            } as GunnyHazardZone;
          })
          .filter((z): z is GunnyHazardZone => z !== null)
      : [],
    ...(typeof st.bossWaveIndex === 'number' ? { bossWaveIndex: st.bossWaveIndex } : {}),
    ...(typeof st.bossWaveTotal === 'number' ? { bossWaveTotal: st.bossWaveTotal } : {}),
    ...(typeof st.raidTurnLimit === 'number' ? { raidTurnLimit: st.raidTurnLimit } : {}),
    ...(typeof st.raidTurnsUsed === 'number' ? { raidTurnsUsed: st.raidTurnsUsed } : {}),
    mapId: asStr(st.mapId, 'bridge') as GunnyGameState['mapId'],
    bossId: parseGunnyBossId(st.bossId) ?? null,
    terrainSeed: asNum(st.terrainSeed, 1),
    phase: st.phase === 'finished' ? 'finished' : 'playing',
    turnNumber: asNum(st.turnNumber, 1),
    activeActorId: asStr(st.activeActorId, actors[0].id),
    windTenths: rawWindTenths,
    ...(typeof st.nextWindTenths === 'number' && Number.isFinite(st.nextWindTenths)
      ? { nextWindTenths: st.nextWindTenths }
      : {}),
    actors,
    craters: Array.isArray(st.craters) ? (st.craters as GunnyGameState['craters']) : [],
    crystalWalls: Array.isArray(st.crystalWalls)
      ? (st.crystalWalls as GunnyGameState['crystalWalls'])
      : [],
    lastShotReplay: normalizedReplay,
    ...(normalizedTicks ? { statusTicks: normalizedTicks } : {}),
    ...(typeof st.lastBossMechanic === 'string' ? { lastBossMechanic: st.lastBossMechanic } : {}),
    telegraphBanner: asStr(st.bossBannerAlert || st.telegraphBanner) || null,
    winnerTeam: rawWinner,
    bossCleared: Boolean(
      st.bossCleared ||
        (st.bossId && st.phase === 'finished' && rawWinner === 1),
    ),
    version: asNum(st.version, asNum(st.turnNumber, 1)),
    ...(typeof st.rngState === 'number' && Number.isFinite(st.rngState)
      ? { rngState: st.rngState }
      : {}),
  };
}

export class OnlineHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'OnlineHttpError';
    this.status = status;
  }
}

export interface GunnyRoomSnapshot {
  roomId?: string;
  roomCode?: string;
  status?: string;
  myActorId?: string;
  gameState: GunnyGameState | null;
  verifiedResult?: unknown;
  rematchRoomId?: string;
}

export interface GunnyRematchPayload {
  rematchRoomId: string;
  room: GunnyRoomSnapshot;
}

export function extractGunnyRoomSnapshot(raw: unknown): GunnyRoomSnapshot | null {
  const root = asRecord(raw);
  if (!root) return null;
  const room = asRecord(root.room) ?? root;
  const gameState = normalizeServerGunnyState(raw);
  const roomId = asStr(room.id || root.roomId) || undefined;
  const roomCode = asStr(room.roomCode || root.roomCode) || undefined;
  const status = asStr(room.status || root.status) || undefined;
  const myActorId = asStr(room.myActorId || root.myActorId) || undefined;
  const verifiedResult = room.verifiedResult ?? root.verifiedResult ?? undefined;
  const rematchRoomId = asStr(room.rematchRoomId || root.rematchRoomId) || undefined;
  if (!gameState && !roomId && !status && !rematchRoomId) return null;
  return {
    ...(roomId ? { roomId } : {}),
    ...(roomCode ? { roomCode } : {}),
    ...(status ? { status } : {}),
    ...(myActorId ? { myActorId } : {}),
    gameState,
    ...(verifiedResult !== undefined ? { verifiedResult } : {}),
    ...(rematchRoomId ? { rematchRoomId } : {}),
  };
}

function buildAuthHeaders(config: GunnyLaunchConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.accessToken) headers.Authorization = `Bearer ${config.accessToken}`;
  if (config.guestToken) headers['X-Guest-Token'] = config.guestToken;
  return headers;
}

export async function postGunnyOnlineActionSnapshot(
  config: GunnyLaunchConfig,
  action: GunnyAction,
): Promise<GunnyRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}/action`,
    {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify(action),
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `gunny_action_http_${res.status}`);
  const data = (await res.json()) as unknown;
  return extractGunnyRoomSnapshot(data);
}

export async function postGunnyOnlineAction(
  config: GunnyLaunchConfig,
  action: GunnyAction,
): Promise<GunnyGameState | null> {
  const snap = await postGunnyOnlineActionSnapshot(config, action);
  return snap?.gameState ?? null;
}

export async function postGunnyStepAiSnapshot(
  config: GunnyLaunchConfig,
): Promise<GunnyRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}/step-ai`,
    {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: '{}',
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `gunny_step_ai_http_${res.status}`);
  const data = (await res.json()) as unknown;
  return extractGunnyRoomSnapshot(data);
}

export async function postGunnyStepAi(config: GunnyLaunchConfig): Promise<GunnyGameState | null> {
  try {
    const snap = await postGunnyStepAiSnapshot(config);
    return snap?.gameState ?? null;
  } catch {
    return null;
  }
}

export async function fetchGunnyRoomSnapshotDetail(
  config: GunnyLaunchConfig,
): Promise<GunnyRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}`,
    {
      method: 'GET',
      headers: buildAuthHeaders(config),
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `gunny_room_http_${res.status}`);
  const data = (await res.json()) as unknown;
  return extractGunnyRoomSnapshot(data);
}

export async function fetchGunnyRoomSnapshot(
  config: GunnyLaunchConfig,
): Promise<GunnyGameState | null> {
  try {
    const snap = await fetchGunnyRoomSnapshotDetail(config);
    return snap?.gameState ?? null;
  } catch {
    return null;
  }
}

export async function postGunnyRematch(
  config: GunnyLaunchConfig,
): Promise<GunnyRematchPayload | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}/rematch`,
    {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: '{}',
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `gunny_rematch_http_${res.status}`);
  const data = (await res.json()) as unknown;
  const root = asRecord(data);
  if (!root) return null;
  const roomSnap = extractGunnyRoomSnapshot(root.room ?? root) ?? { gameState: null };
  const rematchRoomId = asStr(root.rematchRoomId || roomSnap.roomId);
  if (!rematchRoomId) return null;
  return {
    rematchRoomId,
    room: {
      ...roomSnap,
      roomId: roomSnap.roomId ?? rematchRoomId,
    },
  };
}

export async function postGunnyLeaveRoom(config: GunnyLaunchConfig): Promise<void> {
  if (!config.roomId || !config.apiBaseUrl) return;
  try {
    await fetch(
      `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}/leave`,
      {
        method: 'POST',
        headers: buildAuthHeaders(config),
        body: '{}',
        keepalive: true,
      },
    );
  } catch {
    // Non-fatal leave error
  }
}

export interface GunnyRoomStreamCallbacks {
  onState: (
    state: GunnyGameState,
    meta?: { verifiedResult?: unknown; status?: string; roomCode?: string },
  ) => void;
  onRematch?: (payload: GunnyRematchPayload) => void;
  onWaitingRoom?: (snapshot: GunnyRoomSnapshot) => void;
  onRoomClosed?: (reason?: string) => void;
}

export function subscribeGunnyRoomStream(
  config: GunnyLaunchConfig,
  onStateOrCallbacks: ((state: GunnyGameState) => void) | GunnyRoomStreamCallbacks,
): () => void {
  if (!config.roomId || !config.apiBaseUrl || typeof EventSource !== 'function') {
    return () => {};
  }
  const callbacks: GunnyRoomStreamCallbacks =
    typeof onStateOrCallbacks === 'function'
      ? { onState: onStateOrCallbacks }
      : onStateOrCallbacks;

  const qs = new URLSearchParams();
  if (config.accessToken) qs.set('token', config.accessToken);
  if (config.guestToken) qs.set('guestToken', config.guestToken);
  const query = qs.toString();
  const url = `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}/stream${query ? `?${query}` : ''}`;

  let closed = false;
  let es: EventSource | null = null;
  let currentStatus = 'playing';
  let latestMyActorId: string | null = null;
  const detachPagehide = attachRoomPagehideLeave({
    url: `${config.apiBaseUrl}/api/minigames/gunny/rooms/${encodeURIComponent(config.roomId)}/leave`,
    headers: buildAuthHeaders(config),
    shouldLeave: () => currentStatus === 'waiting',
  });
  const dispatchSnapshot = (snap: GunnyRoomSnapshot | null): boolean => {
    if (closed || !snap) return false;
    if (snap.status) currentStatus = snap.status;
    if (snap.myActorId) latestMyActorId = snap.myActorId;
    if (snap.gameState) {
      callbacks.onState(snap.gameState, {
        verifiedResult: snap.verifiedResult,
        status: snap.status,
        roomCode: snap.roomCode,
      });
      return true;
    }
    if (snap.status === 'waiting') {
      callbacks.onWaitingRoom?.(snap);
      return true;
    }
    return false;
  };
  const handleData = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
      dispatchSnapshot(extractGunnyRoomSnapshot(parsed));
    } catch {
      // Ignore malformed SSE packet
    }
  };
  const handleResync = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
      if (dispatchSnapshot(extractGunnyRoomSnapshot(parsed))) {
        return;
      }
    } catch {
      // Fallback to snapshot fetch
    }
    void fetchGunnyRoomSnapshotDetail(config)
      .then((snap) => {
        dispatchSnapshot(snap);
      })
      .catch(() => {});
  };
  const handleRematch = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
      const root = asRecord(parsed);
      if (!root) return;
      const roomSnap = extractGunnyRoomSnapshot(root.room ?? root) ?? { gameState: null };
      const rematchRoomId = asStr(root.rematchRoomId || roomSnap.rematchRoomId);
      if (rematchRoomId) {
        callbacks.onRematch?.({
          rematchRoomId,
          room: roomSnap,
        });
      }
    } catch {
      // Ignore malformed rematch packet
    }
  };

  const handleRoomClosed = (evt: MessageEvent) => {
    if (closed) return;
    closed = true;
    detachPagehide();
    let reason: string | undefined;
    try {
      const parsed = asRecord(JSON.parse(String(evt.data ?? '{}')) as unknown);
      if (parsed && typeof parsed.reason === 'string' && parsed.reason.trim()) {
        reason = parsed.reason.trim();
      }
    } catch {
      // Ignore malformed room_closed packet
    }
    try {
      es?.close();
    } catch {
      // Ignore teardown errors
    }
    callbacks.onRoomClosed?.(reason);
  };

  try {
    es = new EventSource(url);
    es.addEventListener('connected', handleData);
    es.addEventListener('state_update', handleData);
    es.addEventListener('resync', handleResync);
    es.addEventListener('rematch', handleRematch);
    es.addEventListener('room_closed', handleRoomClosed);
    attachRoomKickedSseListener(
      es,
      () => [latestMyActorId, config.myPlayerId],
      (reason) => {
        if (closed) return;
        closed = true;
        detachPagehide();
        try {
          es?.close();
        } catch {
          // Ignore teardown errors
        }
        callbacks.onRoomClosed?.(reason);
      },
    );
  } catch {
    es = null;
  }

  return () => {
    closed = true;
    detachPagehide();
    try {
      es?.close();
    } catch {
      // Ignore teardown errors
    }
  };
}
