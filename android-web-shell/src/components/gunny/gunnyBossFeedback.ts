import { GUNNY_WEAPONS, type GunnyUiStrings } from './gunnyCatalog';
import {
  GUNNY_WORLD,
  type BossId,
  type GunnyActor,
  type GunnyBossEvent,
  type GunnyGameState,
  type GunnyHazardZone,
  type GunnyProjectileHit,
  type GunnyScoreReport,
  type GunnyShotReplay,
  type GunnyStatusTickEvent,
} from './gunnyTypes';

export interface GunnyPopupSpec {
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  maxLife: number;
}

export function getBossShieldNameVi(bossId?: BossId | null): string {
  if (bossId === 'frost_empress') return 'Khiên Băng';
  if (bossId === 'sky_dragon') return 'Khiên Vảy Rồng';
  if (bossId === 'gulu_king') return 'Khiên Pha Lê';
  return 'Khiên Dung Nham';
}

export function getBossProximityThreshold(boss: GunnyActor): number {
  return boss.bossId === 'ant_queen' ? Math.max(120, boss.x - 1140) : 165;
}

export function isActorInProximityDanger(
  actor: GunnyActor | null,
  boss: GunnyActor | null,
): boolean {
  if (!actor || !actor.alive || !boss || !boss.alive || actor.team === boss.team) return false;
  if (boss.bossId === 'ant_queen') return actor.x > 1140;
  return Math.abs(actor.x - boss.x) < 165;
}

export function getHazardZonesContainingActor(
  actor: GunnyActor | null,
  zones: readonly GunnyHazardZone[] | undefined,
): GunnyHazardZone[] {
  if (!actor || !actor.alive || !zones || zones.length === 0) return [];
  const hits: GunnyHazardZone[] = [];
  for (const hz of zones) {
    const inside =
      hz.kind === 'flame_sweep'
        ? Math.abs(actor.x - hz.x) <= (hz.width ?? hz.radius * 2) * 0.5
        : Math.hypot(actor.x - hz.x, actor.y - hz.y) <= hz.radius + actor.hitboxHalfW;
    if (inside) hits.push(hz);
  }
  return hits;
}

export function getHazardTelegraphDetailVi(hz: GunnyHazardZone): string {
  const dmgTxt = hz.damage > 0 ? `-${hz.damage} HP` : '';
  if (hz.kind === 'frost_nova') return `${hz.label} (${dmgTxt} · Đóng Băng)`;
  if (hz.kind === 'flame_sweep') return `${hz.label} (${dmgTxt} · Thiêu Đốt)`;
  if (hz.kind === 'laser') return `${hz.label} (${dmgTxt})`;
  return `${hz.label} (${dmgTxt})`;
}

export function consumeTurnEndDebuffs(actor: GunnyActor): void {
  if (actor.status.sealTurns > 0) actor.status.sealTurns -= 1;
  if (actor.status.fatigueTurns > 0) actor.status.fatigueTurns -= 1;
}

export function getMinReplayDurationMs(rep: GunnyShotReplay): number {
  const events = rep.bossEvents ?? [];
  const ticks = rep.statusTicks ?? [];
  if (events.length > 0 && rep.projectiles.length === 0) {
    return 1250;
  }
  if (
    events.some(
      (ev) =>
        ev.intensity === 'heavy' ||
        ev.intensity === 'ultimate' ||
        ev.kind === 'laser_beam' ||
        ev.kind === 'meteor_impact' ||
        ev.kind === 'flame_sweep' ||
        ev.kind === 'frost_nova' ||
        ev.kind === 'rage_wipe',
    )
  ) {
    return 1200;
  }
  if (ticks.length > 0 && rep.projectiles.length === 0) {
    return 950;
  }
  return 550;
}

export function getBossReplayCameraTarget(
  rep: GunnyShotReplay,
  state: GunnyGameState,
): { x: number; y: number } | null {
  const events = rep.bossEvents ?? [];
  if (events.length === 0) {
    const tick = (rep.statusTicks ?? [])[0];
    return tick ? { x: tick.x, y: Math.max(220, tick.y - 60) } : null;
  }
  const primary =
    events.find((e) => e.kind === 'rage_wipe') ??
    events.find((e) => e.kind === 'laser_beam') ??
    events.find(
      (e) =>
        e.kind === 'meteor_impact' ||
        e.kind === 'flame_sweep' ||
        e.kind === 'frost_nova' ||
        e.kind === 'shatter' ||
        e.kind === 'proximity_slam' ||
        e.kind === 'bombling_explode' ||
        e.kind === 'minion_melee',
    ) ??
    events[0];
  if (!primary) return null;
  if (primary.kind === 'rage_wipe') return { x: GUNNY_WORLD.WIDTH * 0.5, y: 470 };
  if (
    primary.kind === 'laser_beam' &&
    typeof primary.x === 'number' &&
    typeof primary.targetX === 'number'
  ) {
    return {
      x: (primary.x + primary.targetX) * 0.5,
      y: ((primary.y ?? 480) + (primary.targetY ?? 520)) * 0.5,
    };
  }
  if (primary.targetHits && primary.targetHits.length > 0) {
    const avgX =
      primary.targetHits.reduce((sum, h) => sum + h.newX, 0) / primary.targetHits.length;
    const avgY =
      primary.targetHits.reduce((sum, h) => sum + Math.min(GUNNY_WORLD.HEIGHT - 90, h.newY), 0) /
      primary.targetHits.length;
    return { x: avgX, y: Math.max(220, avgY - 60) };
  }
  if (primary.targetIds && primary.targetIds.length > 0) {
    const targets = state.actors.filter((a) => primary.targetIds?.includes(a.id));
    if (targets.length > 0) {
      const avgX = targets.reduce((s, a) => s + a.x, 0) / targets.length;
      const avgY = targets.reduce((s, a) => s + a.y, 0) / targets.length;
      return { x: avgX, y: Math.max(220, avgY - 60) };
    }
  }
  if (typeof primary.x === 'number' && typeof primary.y === 'number') {
    return { x: primary.x, y: Math.max(220, primary.y - 40) };
  }
  return null;
}

export function getBossEventShortReason(ev: GunnyBossEvent): string {
  if (ev.sourceLabelVi) return ev.sourceLabelVi;
  switch (ev.kind) {
    case 'flame_sweep':
      return 'Quét Biển Lửa';
    case 'meteor_impact':
      return 'Thiên Thạch';
    case 'laser_beam':
      return ev.label.includes('Băng')
        ? 'Thương Băng'
        : ev.label.includes('Rồng')
          ? 'Hơi Thở Rồng'
          : 'Laser Dung Nham';
    case 'frost_nova':
    case 'shatter':
      return 'Bão Tuyết';
    case 'proximity_slam':
      return 'Cận Chiến';
    case 'bombling_explode':
      return 'Bombling Nổ';
    case 'minion_melee':
      return 'Quái Cận Chiến';
    case 'rage_wipe':
      return 'Đòn Hủy Diệt';
    case 'quake':
      return 'Địa Chấn';
    default:
      return ev.label;
  }
}

export function buildBossEventPopups(
  events: readonly GunnyBossEvent[],
  state: GunnyGameState,
): GunnyPopupSpec[] {
  const out: GunnyPopupSpec[] = [];
  for (let idx = 0; idx < events.length; idx += 1) {
    const ev = events[idx];
    const reasonTag = getBossEventShortReason(ev);

    // 1. Per-victim labeled HP-loss popups directly over EVERY hit victim!
    if (ev.targetHits && ev.targetHits.length > 0) {
      for (const h of ev.targetHits) {
        const py = Math.min(GUNNY_WORLD.HEIGHT - 76, h.newY - 52);
        const tag = h.sourceLabelVi || reasonTag;
        if (h.abyssKo) {
          out.push({
            x: h.newX,
            y: py,
            text: `ĐÀO HỐ KO! · ${tag}`,
            color: '#f43f5e',
            scale: 1.28,
            maxLife: 1.85,
          });
        } else if (h.thawed) {
          out.push({
            x: h.newX,
            y: py,
            text: `PHÁ BĂNG (0 ST)`,
            color: '#38bdf8',
            scale: 1.15,
            maxLife: 1.6,
          });
        } else if (h.damage > 0) {
          out.push({
            x: h.newX,
            y: py,
            text: `-${h.damage} · ${tag}`,
            color: ev.kind === 'frost_nova' || ev.kind === 'shatter' ? '#7dd3fc' : '#fca5a5',
            scale: ev.intensity === 'ultimate' ? 1.26 : 1.14,
            maxLife: 1.85,
          });
        }
      }
    } else if (ev.targetIds && ev.targetIds.length > 0 && (ev.damage ?? 0) > 0) {
      for (const tid of ev.targetIds) {
        const victim = state.actors.find((a) => a.id === tid);
        if (!victim) continue;
        out.push({
          x: victim.x,
          y: Math.min(GUNNY_WORLD.HEIGHT - 76, victim.y - victim.hitboxHeight - 24),
          text: `-${ev.damage} · ${reasonTag}`,
          color: ev.kind === 'frost_nova' || ev.kind === 'shatter' ? '#7dd3fc' : '#fca5a5',
          scale: ev.intensity === 'ultimate' ? 1.26 : 1.14,
          maxLife: 1.85,
        });
      }
    }

    // 2. Boss event mechanic headline popup (for non-damage or phase/shield/telegraph/interrupt events)
    const evColor =
      ev.kind === 'phase_transition' || ev.kind === 'rage_wipe'
        ? '#f43f5e'
        : ev.kind === 'cryo_shield' ||
            ev.kind === 'frost_nova' ||
            ev.kind === 'boss_wave_spawn' ||
            ev.kind === 'rage_interrupt'
          ? '#38bdf8'
          : ev.kind === 'dragon_shield'
            ? '#c084fc'
            : '#fde047';
    out.push({
      x: ev.x ?? 800,
      y: Math.max(85, (ev.y ?? 380) - 54 - idx * 30),
      text: ev.label,
      color: evColor,
      scale: ev.kind === 'phase_transition' || ev.kind === 'rage_wipe' ? 1.28 : 1.08,
      maxLife: 2.0,
    });
  }
  return out;
}

export function buildProjectileHitPopups(
  hit: GunnyProjectileHit,
  rep: GunnyShotReplay,
  strings: GunnyUiStrings,
): GunnyPopupSpec[] {
  const out: GunnyPopupSpec[] = [];
  const baseY = Math.min(GUNNY_WORLD.HEIGHT - 74, hit.newY - 48);
  let stackOffset = 0;
  const pushLine = (text: string, color: string, scale = 1.08, maxLife = 1.65) => {
    out.push({ x: hit.newX, y: Math.max(60, baseY - stackOffset), text, color, scale, maxLife });
    stackOffset += 26;
  };

  if (hit.abyssKo) {
    pushLine(strings.pitKoPopup, '#f43f5e', 1.32, 1.85);
    return out;
  }
  if (hit.thawed) {
    pushLine(`${strings.thawedPopup} (0 ST)`, '#38bdf8', 1.15, 1.6);
    return out;
  }
  if (hit.weakPointHit) {
    pushLine('ĐIỂM YẾU x1.6!', '#fde047', 1.22, 1.75);
  }
  if ((hit.staggerAdded ?? 0) > 0) {
    pushLine(`+${hit.staggerAdded} PHÁ NỘ!`, '#38bdf8', 1.22, 1.8);
  }
  if (hit.rageInterrupted) {
    pushLine('NGẮT CHIÊU BOSS!', '#4ade80', 1.3, 1.9);
  }
  if (hit.froze) {
    pushLine(strings.frozenPopup, '#38bdf8', 1.18, 1.65);
  }
  if ((hit.shieldAbsorbed ?? 0) > 0) {
    pushLine(`${strings.shieldAbsorbedPopup} -${hit.shieldAbsorbed}`, '#38bdf8', 1.12, 1.65);
  }
  if (hit.shieldBroken) {
    pushLine('VỠ KHIÊN!', '#fde047', 1.28, 1.85);
  }
  if (hit.damage > 0) {
    const src =
      hit.sourceLabelVi ||
      (rep.shooterId.startsWith('boss-') ? rep.shooterName : GUNNY_WEAPONS[rep.weaponId]?.nameVi);
    const dmgLabel = hit.isCrit
      ? `${strings.critPopup} -${hit.damage}`
      : src && rep.shooterId.startsWith('boss-')
        ? `-${hit.damage} · ${src}`
        : `-${hit.damage}`;
    pushLine(dmgLabel, hit.isCrit ? '#fde047' : '#ffffff', hit.isCrit ? 1.28 : 1.08, 1.65);
  }
  if (hit.burned) {
    pushLine('THIÊU ĐỐT!', '#fb923c', 1.05, 1.5);
  }
  return out;
}

export function buildStatusTickPopups(ticks: readonly GunnyStatusTickEvent[]): GunnyPopupSpec[] {
  return ticks.map((t) => ({
    x: t.x,
    y: Math.min(GUNNY_WORLD.HEIGHT - 74, Math.max(70, t.y - 54)),
    text: t.labelVi,
    color: t.kind === 'frozen_skip' ? '#38bdf8' : t.kind === 'abyss_walk' ? '#f43f5e' : '#fb923c',
    scale: t.kind === 'abyss_walk' ? 1.28 : 1.15,
    maxLife: 1.8,
  }));
}

export function deriveLastCombatSummary(
  state: GunnyGameState,
  myActor: GunnyActor | null,
): string | null {
  const rep = state.lastShotReplay;
  if (rep?.statusTicks && rep.statusTicks.length > 0) {
    const mine = myActor ? rep.statusTicks.find((t) => t.actorId === myActor.id) : rep.statusTicks[0];
    if (mine) return `${mine.actorName}: ${mine.labelVi}`;
  }
  if (rep?.bossEvents && rep.bossEvents.length > 0) {
    const primary =
      rep.bossEvents.find((e) => (e.targetHits?.length ?? 0) > 0 || (e.damage ?? 0) > 0) ??
      rep.bossEvents[rep.bossEvents.length - 1];
    if (primary) return primary.mechanicSummaryVi || primary.label;
  }
  if (state.statusTicks && state.statusTicks.length > 0) {
    const t = state.statusTicks[state.statusTicks.length - 1];
    return `${t.actorName}: ${t.labelVi}`;
  }
  if (state.lastBossMechanic) return state.lastBossMechanic;
  if (myActor?.lastHitReason) return `Mất máu gần nhất: ${myActor.lastHitReason}`;
  return null;
}

export function deriveDefeatCauseVi(
  state: GunnyGameState,
  myActor: GunnyActor | null,
  scoreReport: GunnyScoreReport | null,
): string | null {
  if (!scoreReport || scoreReport.won) return null;
  if (
    state.pveMode === 'timed_raid' &&
    (state.raidTurnLimit ?? 20) > 0 &&
    (state.raidTurnsUsed ?? 0) >= (state.raidTurnLimit ?? 20)
  ) {
    return `Hết ${state.raidTurnLimit ?? 20} lượt Đột Kích - Boss Cuồng Nộ quét sạch đội hình!`;
  }
  if (myActor?.lastHitReason) {
    return `Nguyên nhân hạ gục: ${myActor.lastHitReason}`;
  }
  if (myActor?.koReason === 'abyss') {
    return 'Nguyên nhân hạ gục: Rơi xuống vực thẳm!';
  }
  const summary = deriveLastCombatSummary(state, myActor);
  if (summary) return `Đòn kết liễu: ${summary}`;
  return 'Toàn đội đã bị hạ gục!';
}
