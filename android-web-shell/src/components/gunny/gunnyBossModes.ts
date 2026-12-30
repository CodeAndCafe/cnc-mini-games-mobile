import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import { GUNNY_BOSS_ORDER, GUNNY_BOSSES } from './gunnyCatalog';
import type {
  BossId,
  GunnyActor,
  GunnyBossEvent,
  GunnyGameState,
  GunnyMutatorId,
  GunnyPveMode,
  GunnyScoreReport,
  ItemId,
} from './gunnyTypes';

export interface BossSquadScaling {
  hpMult: number;
  shieldMult: number;
  rageThresholdMult: number;
  delayMult: number;
  maxMinions: number;
}

const HP_MULTS = [1.0, 1.45, 1.9, 2.35] as const;
const SHIELD_MULTS = [1.0, 1.4, 1.8, 2.2] as const;
const RAGE_MULTS = [1.0, 1.45, 1.85, 2.25] as const;
const DELAY_MULTS = [1.0, 0.94, 0.88, 0.82] as const;
const MINION_CAPS = [4, 4, 5, 6] as const;

export function getBossSquadScaling(squadCount: number): BossSquadScaling {
  const idx = Math.max(0, Math.min(3, Math.round(squadCount) - 1));
  return {
    hpMult: HP_MULTS[idx],
    shieldMult: SHIELD_MULTS[idx],
    rageThresholdMult: RAGE_MULTS[idx],
    delayMult: DELAY_MULTS[idx],
    maxMinions: MINION_CAPS[idx],
  };
}

export interface PveModeModifiers {
  id: GunnyPveMode;
  labelVi: string;
  hpMult: number;
  damageMult: number;
  delayMult: number;
  extraTelegraphs: number;
  scoreMult: number;
  raidTurnLimit?: number;
}

export function getPveModeModifiers(
  pveMode: GunnyPveMode | undefined,
  bossRushCount: 3 | 5 = 3,
): PveModeModifiers {
  switch (pveMode) {
    case 'nightmare':
      return {
        id: 'nightmare',
        labelVi: 'Ác Mộng',
        hpMult: 1.45,
        damageMult: 1.25,
        delayMult: 0.85,
        extraTelegraphs: 1,
        scoreMult: 1.65,
      };
    case 'boss_rush':
      return {
        id: 'boss_rush',
        labelVi: bossRushCount === 5 ? 'Liên Hoàn 5 Boss' : 'Liên Hoàn 3 Boss',
        hpMult: 0.92,
        damageMult: 1.0,
        delayMult: 0.96,
        extraTelegraphs: 0,
        scoreMult: bossRushCount === 5 ? 1.85 : 1.55,
      };
    case 'timed_raid':
      return {
        id: 'timed_raid',
        labelVi: 'Đua 20 Lượt',
        hpMult: 1.05,
        damageMult: 1.05,
        delayMult: 0.95,
        extraTelegraphs: 0,
        scoreMult: 1.45,
        raidTurnLimit: 20,
      };
    case 'chaos_mutator':
      return {
        id: 'chaos_mutator',
        labelVi: 'Biến Dị Hỗn Loạn',
        hpMult: 1.12,
        damageMult: 1.1,
        delayMult: 0.94,
        extraTelegraphs: 0,
        scoreMult: 1.5,
      };
    default:
      return {
        id: 'campaign',
        labelVi: 'Chiến Dịch',
        hpMult: 1.0,
        damageMult: 1.0,
        delayMult: 1.0,
        extraTelegraphs: 0,
        scoreMult: 1.0,
      };
  }
}

export const ALL_GUNNY_MUTATORS: readonly GunnyMutatorId[] = [
  'gale_force',
  'fragile_earth',
  'glass_cannon',
  'overcharge_dander',
  'meteor_shower',
];

export const GUNNY_MUTATOR_LABELS_VI: Record<GunnyMutatorId, string> = {
  gale_force: 'Gió Bão Cực Đại',
  fragile_earth: 'Địa Hình Giòn (+35% Hố)',
  glass_cannon: 'Pháo Thủy Tinh (+35% DMG)',
  overcharge_dander: 'Quá Tải Nộ (+50% POW)',
  meteor_shower: 'Mưa Thiên Thạch',
};

export function pickChaosMutators(seed: number, roundBucket: number): GunnyMutatorId[] {
  const len = ALL_GUNNY_MUTATORS.length;
  const firstIdx = Math.abs(seed + roundBucket * 3) % len;
  let secondIdx = Math.abs(seed * 7 + roundBucket * 5 + 2) % len;
  if (secondIdx === firstIdx) {
    secondIdx = (firstIdx + 1) % len;
  }
  return [ALL_GUNNY_MUTATORS[firstIdx], ALL_GUNNY_MUTATORS[secondIdx]];
}

export function getPhaseThresholdsForMode(bossId: BossId, pveMode?: GunnyPveMode): number[] {
  const spec = GUNNY_BOSSES[bossId];
  if (pveMode === 'nightmare') {
    return spec.maxPhases === 3 ? [75, 40] : [60];
  }
  return [...spec.phaseThresholds];
}

export function getBossWaveSequence(
  bossId: BossId,
  pveMode: GunnyPveMode | undefined,
  bossRushCount: 3 | 5 = 3,
): BossId[] {
  if (pveMode !== 'boss_rush') return [bossId];
  return bossRushCount === 5 ? [...GUNNY_BOSS_ORDER] : ['ant_queen', 'gulu_king', 'mathias'];
}

export function computeTargetBossPhase(boss: GunnyActor): number {
  const thresholds = boss.bossPhaseThresholds ?? [];
  const hpPct = (boss.hp / Math.max(1, boss.maxHp)) * 100;
  let phase = 1;
  for (const th of thresholds) {
    if (hpPct <= th) phase += 1;
  }
  return Math.min(boss.bossMaxPhases ?? thresholds.length + 1, phase);
}

export function hasActiveMutator(state: GunnyGameState, id: GunnyMutatorId): boolean {
  return Boolean(state.activeMutators?.includes(id));
}

export function getSquadPlayerCount(state: GunnyGameState): number {
  const count = state.actors.filter((a) => a.team === 1 && a.kind !== 'minion').length;
  return Math.max(1, Math.min(4, count));
}

export function applyInterWaveRecovery(state: GunnyGameState): void {
  const utilItems: readonly ItemId[] = ['frost', 'heal', 'hide', 'guide', 'pierce', 'no_hole', 'vane'];
  for (const actor of state.actors) {
    if (actor.team !== 1 || actor.kind === 'minion' || !actor.alive) continue;
    const healAmt = Math.round(actor.maxHp * 0.4);
    actor.hp = Math.min(actor.maxHp, actor.hp + healAmt);
    actor.status.burnTurns = 0;
    actor.status.sealTurns = 0;
    actor.status.frozenTurns = 0;
    for (const itemId of utilItems) {
      const cur = actor.itemCharges[itemId] ?? 0;
      actor.itemCharges[itemId] = Math.min(3, cur + 1);
    }
  }
  state.hazardZones = [];
  state.crystalWalls = [];
  // Clear lingering minions from the previous wave
  for (const actor of state.actors) {
    if (actor.kind === 'minion') {
      actor.alive = false;
      actor.hp = 0;
    }
  }
}

export function makeBossScaledStats(
  bossId: BossId,
  squadCount: number,
  pveMode?: GunnyPveMode,
  bossRushCount: 3 | 5 = 3,
): {
  maxHp: number;
  baseDamage: number;
  shieldMaxHp: number;
  rageThreshold: number;
  delay: number;
  thresholds: number[];
  maxMinions: number;
} {
  const spec = GUNNY_BOSSES[bossId];
  const squad = getBossSquadScaling(squadCount);
  const mode = getPveModeModifiers(pveMode, bossRushCount);
  return {
    maxHp: Math.round(spec.maxHp * squad.hpMult * mode.hpMult),
    baseDamage: Math.round(spec.baseDamage * mode.damageMult),
    shieldMaxHp: Math.round(spec.baseShieldHp * squad.shieldMult * (pveMode === 'nightmare' ? 1.2 : 1.0)),
    rageThreshold: Math.round(spec.baseRageThreshold * squad.rageThresholdMult * (pveMode === 'nightmare' ? 1.2 : 1.0)),
    delay: Math.max(760, Math.round(spec.delay * squad.delayMult * mode.delayMult)),
    thresholds: getPhaseThresholdsForMode(bossId, pveMode),
    maxMinions: squad.maxMinions,
  };
}

export function getPhaseTransitionShieldEvent(boss: GunnyActor, nextPhase: number): GunnyBossEvent {
  const shieldMax = boss.bossShieldMaxHp ?? 650;
  boss.bossShieldHp = shieldMax;
  const isFrost = boss.bossId === 'frost_empress';
  const isDragon = boss.bossId === 'sky_dragon';
  const kind = isFrost ? 'cryo_shield' : isDragon ? 'dragon_shield' : 'magma_shield';
  const label = isFrost
    ? `${boss.name} kích hoạt Khiên Băng Pha ${nextPhase} (${shieldMax} HP)!`
    : isDragon
      ? `${boss.name} dựng Khiên Vảy Rồng Pha ${nextPhase} (${shieldMax} HP)!`
      : `${boss.name} kích hoạt Khiên Dung Nham Pha ${nextPhase} (${shieldMax} HP)!`;
  return {
    kind,
    label,
    mechanicSummaryVi: label,
    x: boss.x,
    y: boss.y - boss.hitboxHeight * 0.5,
    radius: Math.max(boss.hitboxHalfW + 32, 86),
    phase: nextPhase,
    intensity: 'heavy',
    sfxCue: 'boss_phase_roar',
  };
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
