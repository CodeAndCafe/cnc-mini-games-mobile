import {
  getBossProximityThreshold,
  getHazardTelegraphDetailVi,
  getHazardZonesContainingActor,
} from './gunnyBossFeedback';
import {
  GUNNY_WORLD,
  type BossId,
  type GunnyActor,
  type GunnyBossEvent,
  type GunnyGameState,
  type GunnyHazardZone,
} from './gunnyTypes';
import type { GunnySfxKind } from './gunnySoundFx';

export type BossVfxKind =
  | 'shockwave'
  | 'flame_sweep'
  | 'meteor_impact'
  | 'laser_beam'
  | 'wave_beam'
  | 'charge_vortex'
  | 'shield_pulse';

export interface GunnyBossVfxItem {
  kind: BossVfxKind;
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  radius: number;
  width: number;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
}

export interface GunnyBossVfxState {
  effects: GunnyBossVfxItem[];
  tintColor: string | null;
  tintAlpha: number;
}

const VALID_BOSS_SFX: ReadonlySet<string> = new Set<GunnySfxKind>([
  'boss_warn',
  'boss_phase_roar',
  'boss_laser',
  'boss_meteor',
  'boss_shield_break',
  'boss_quake_heavy',
  'boss_wave_fanfare',
  'boss_telegraph',
  'frost',
  'heal',
  'explosion',
]);

export function createBossVfxState(): GunnyBossVfxState {
  return {
    effects: [],
    tintColor: null,
    tintAlpha: 0,
  };
}

export function resetBossVfxState(vfx: GunnyBossVfxState): void {
  vfx.effects = [];
  vfx.tintColor = null;
  vfx.tintAlpha = 0;
}

function resolveBossPalette(bossId?: BossId): { primary: string; secondary: string; tint: string } {
  if (bossId === 'frost_empress') {
    return { primary: '#38bdf8', secondary: '#e0f2fe', tint: 'rgba(56, 189, 248, 0.28)' };
  }
  if (bossId === 'sky_dragon') {
    return { primary: '#a855f7', secondary: '#fde047', tint: 'rgba(168, 85, 247, 0.28)' };
  }
  if (bossId === 'mathias') {
    return { primary: '#ef4444', secondary: '#fb923c', tint: 'rgba(220, 38, 38, 0.30)' };
  }
  if (bossId === 'gulu_king') {
    return { primary: '#38bdf8', secondary: '#facc15', tint: 'rgba(14, 165, 233, 0.24)' };
  }
  return { primary: '#84cc16', secondary: '#fde047', tint: 'rgba(132, 204, 22, 0.22)' };
}

export function ingestBossVfxEvents(
  vfx: GunnyBossVfxState,
  events: GunnyBossEvent[],
  state: GunnyGameState,
): { maxShake: number; sfxCues: GunnySfxKind[] } {
  const livingBoss = state.actors.find((a) => a.kind === 'boss' && a.alive);
  const bossX = livingBoss?.x ?? 1260;
  const bossY = livingBoss ? livingBoss.y - livingBoss.hitboxHeight * 0.55 : 440;
  const palette = resolveBossPalette(livingBoss?.bossId ?? state.bossId ?? undefined);

  let maxShake = 0;
  const sfxCues: GunnySfxKind[] = [];
  const pushCue = (cue: GunnySfxKind) => {
    if (!sfxCues.includes(cue) && sfxCues.length < 2) {
      sfxCues.push(cue);
    }
  };

  for (const ev of events) {
    const x = ev.x ?? bossX;
    const y = ev.y ?? bossY;

    if (ev.sfxCue && VALID_BOSS_SFX.has(ev.sfxCue)) {
      pushCue(ev.sfxCue as GunnySfxKind);
    }

    switch (ev.kind) {
      case 'phase_transition':
        vfx.effects.push({
          kind: 'shockwave',
          x,
          y,
          radius: 360,
          width: 12,
          color: palette.primary,
          secondaryColor: palette.secondary,
          life: 0,
          maxLife: 1.05,
        });
        vfx.effects.push({
          kind: 'wave_beam',
          x,
          y: GUNNY_WORLD.HEIGHT,
          radius: 110,
          width: 130,
          color: palette.secondary,
          secondaryColor: palette.primary,
          life: 0,
          maxLife: 0.95,
        });
        vfx.tintColor = palette.tint;
        vfx.tintAlpha = 0.95;
        maxShake = Math.max(maxShake, 22);
        pushCue('boss_phase_roar');
        break;

      case 'flame_sweep': {
        const hasSpan = typeof ev.targetX === 'number' && Number.isFinite(ev.targetX);
        const sweepCenterX = hasSpan ? (x + (ev.targetX as number)) * 0.5 : x;
        const sweepW = hasSpan
          ? Math.max(220, Math.min(1180, Math.abs((ev.targetX as number) - x)))
          : (ev.width ?? 240);
        vfx.effects.push({
          kind: 'flame_sweep',
          x: sweepCenterX,
          y: ev.y ?? 620,
          radius: ev.radius ?? 140,
          width: sweepW,
          color: '#ef4444',
          secondaryColor: '#fde047',
          life: 0,
          maxLife: 0.95,
        });
        vfx.tintColor = 'rgba(234, 88, 12, 0.25)';
        vfx.tintAlpha = Math.max(vfx.tintAlpha, 0.72);
        maxShake = Math.max(maxShake, 16);
        pushCue('boss_quake_heavy');
        break;
      }

      case 'meteor_impact':
        vfx.effects.push({
          kind: 'meteor_impact',
          x,
          y,
          radius: ev.radius ?? 115,
          width: 44,
          color: '#f97316',
          secondaryColor: '#fef08a',
          life: 0,
          maxLife: 0.85,
        });
        vfx.effects.push({
          kind: 'shockwave',
          x,
          y,
          radius: (ev.radius ?? 115) * 1.45,
          width: 8,
          color: '#ef4444',
          secondaryColor: '#fde047',
          life: 0,
          maxLife: 0.65,
        });
        maxShake = Math.max(maxShake, 19);
        pushCue('boss_meteor');
        break;

      case 'laser_beam':
        vfx.effects.push({
          kind: 'laser_beam',
          x: ev.x ?? bossX,
          y: ev.y ?? bossY,
          targetX: ev.targetX ?? 340,
          targetY: ev.targetY ?? 520,
          radius: ev.radius ?? 90,
          width: ev.width ?? 38,
          color: palette.primary,
          secondaryColor: '#ffffff',
          life: 0,
          maxLife: 0.8,
        });
        vfx.tintColor = palette.tint;
        vfx.tintAlpha = Math.max(vfx.tintAlpha, 0.65);
        maxShake = Math.max(maxShake, 17);
        pushCue('boss_laser');
        break;

      case 'magma_shield':
      case 'cryo_shield':
      case 'dragon_shield':
        vfx.effects.push({
          kind: 'shield_pulse',
          x,
          y,
          radius: 135,
          width: 9,
          color: ev.kind === 'cryo_shield' ? '#38bdf8' : ev.kind === 'dragon_shield' ? '#a855f7' : palette.primary,
          secondaryColor: ev.kind === 'cryo_shield' ? '#e0f2fe' : palette.secondary,
          life: 0,
          maxLife: 0.95,
        });
        maxShake = Math.max(maxShake, 10);
        pushCue('boss_telegraph');
        break;

      case 'shield_break':
      case 'rage_interrupt':
        vfx.effects.push({
          kind: 'shockwave',
          x,
          y,
          radius: 230,
          width: 10,
          color: '#38bdf8',
          secondaryColor: '#fef08a',
          life: 0,
          maxLife: 0.85,
        });
        maxShake = Math.max(maxShake, 13);
        pushCue('boss_shield_break');
        break;

      case 'rage_charge':
        vfx.effects.push({
          kind: 'charge_vortex',
          x,
          y,
          radius: 210,
          width: 6,
          color: palette.primary,
          secondaryColor: '#fde047',
          life: 0,
          maxLife: 1.15,
        });
        vfx.tintColor = 'rgba(185, 28, 28, 0.28)';
        vfx.tintAlpha = Math.max(vfx.tintAlpha, 0.78);
        maxShake = Math.max(maxShake, 14);
        pushCue('boss_warn');
        break;

      case 'rage_wipe':
      case 'quake':
      case 'frost_nova':
      case 'shatter':
      case 'proximity_slam':
      case 'bombling_explode':
      case 'minion_melee':
        vfx.effects.push({
          kind: 'shockwave',
          x,
          y,
          radius:
            ev.kind === 'rage_wipe'
              ? 540
              : ev.kind === 'minion_melee'
                ? 135
                : 280,
          width: ev.kind === 'rage_wipe' ? 16 : 9,
          color: ev.kind === 'shatter' || ev.kind === 'frost_nova' ? '#38bdf8' : palette.primary,
          secondaryColor: ev.kind === 'frost_nova' ? '#e0f2fe' : '#fef08a',
          life: 0,
          maxLife: ev.kind === 'rage_wipe' ? 1.15 : 0.85,
        });
        if (ev.kind === 'rage_wipe') {
          vfx.tintColor = 'rgba(220, 38, 38, 0.42)';
          vfx.tintAlpha = 1.0;
        }
        maxShake = Math.max(maxShake, ev.kind === 'rage_wipe' ? 24 : ev.kind === 'minion_melee' ? 8 : 16);
        pushCue(ev.kind === 'minion_melee' ? 'explosion' : 'boss_quake_heavy');
        break;

      case 'boss_wave_spawn':
        vfx.effects.push({
          kind: 'wave_beam',
          x,
          y: GUNNY_WORLD.HEIGHT,
          radius: 140,
          width: 150,
          color: '#fde047',
          secondaryColor: '#38bdf8',
          life: 0,
          maxLife: 1.1,
        });
        vfx.tintColor = 'rgba(253, 224, 71, 0.22)';
        vfx.tintAlpha = Math.max(vfx.tintAlpha, 0.7);
        maxShake = Math.max(maxShake, 14);
        pushCue('boss_wave_fanfare');
        break;

      case 'telegraph':
      case 'seal_curse':
      case 'crystal_wall':
      case 'summon':
      case 'mutator_trigger':
        vfx.effects.push({
          kind: 'shockwave',
          x,
          y,
          radius: 150,
          width: 5,
          color: '#fde047',
          secondaryColor: palette.primary,
          life: 0,
          maxLife: 0.65,
        });
        pushCue('boss_telegraph');
        break;

      case 'heal':
        vfx.effects.push({
          kind: 'shield_pulse',
          x,
          y,
          radius: 110,
          width: 6,
          color: '#22c55e',
          secondaryColor: '#bbf7d0',
          life: 0,
          maxLife: 0.7,
        });
        pushCue('heal');
        break;

      default:
        break;
    }
  }

  return { maxShake, sfxCues };
}

export function drawHazardZones(
  ctx: CanvasRenderingContext2D,
  zones: GunnyHazardZone[] | undefined,
  nowSec: number,
  myActor?: GunnyActor | null,
  boss?: GunnyActor | null,
): void {
  const pulse = 0.55 + 0.45 * Math.sin(nowSec * 7.5);

  // Pulsing Proximity Slam danger line when player nears Boss
  if (boss && boss.alive && myActor && myActor.alive && Math.abs(myActor.x - boss.x) <= 290) {
    const lineX = boss.bossId === 'ant_queen' ? 1140 : boss.x - getBossProximityThreshold(boss);
    ctx.save();
    ctx.strokeStyle = `rgba(244, 63, 94, ${(0.55 + pulse * 0.45).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(lineX, Math.max(80, boss.y - 220));
    ctx.lineTo(lineX, boss.y + 30);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fda4af';
    ctx.fillText('VÙNG CẬN CHIẾN', lineX, Math.max(96, boss.y - 226));
    ctx.restore();
  }

  if (!zones || zones.length === 0) return;
  const dangerSet = new Set(getHazardZonesContainingActor(myActor ?? null, zones).map((z) => z.id));

  for (const zone of zones) {
    ctx.save();
    const isIce = zone.kind === 'frost_nova' || (boss?.bossId === 'frost_empress' && zone.kind === 'laser');
    const isLaser = zone.kind === 'laser' && !isIce;
    const playerInside = dangerSet.has(zone.id);
    const strokeHex = playerInside ? '#fb7185' : isIce ? '#38bdf8' : isLaser ? '#c084fc' : '#ef4444';
    const fillRgba = isIce
      ? `rgba(56, 189, 248, ${(0.16 + pulse * 0.16).toFixed(3)})`
      : isLaser
        ? `rgba(192, 132, 252, ${(0.16 + pulse * 0.16).toFixed(3)})`
        : `rgba(239, 68, 68, ${(0.18 + pulse * 0.18).toFixed(3)})`;

    if (zone.kind === 'flame_sweep' || zone.kind === 'laser') {
      const halfW = Math.max(48, (zone.width ?? zone.radius * 2) / 2);
      const topY = Math.max(0, zone.y - 320);
      const grad = ctx.createLinearGradient(zone.x, topY, zone.x, zone.y + 40);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, fillRgba);
      ctx.fillStyle = grad;
      ctx.fillRect(zone.x - halfW, topY, halfW * 2, zone.y + 40 - topY);

      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = playerInside ? 4.5 : 3;
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(zone.x - halfW, zone.y - 16, halfW * 2, 32);
      ctx.setLineDash([]);
    } else {
      // Meteor / Frost Nova vertical warning beacon + ground ring
      const beamW = Math.max(24, zone.radius * 0.55);
      const beamGrad = ctx.createLinearGradient(zone.x, 0, zone.x, zone.y);
      beamGrad.addColorStop(0, 'rgba(0,0,0,0)');
      beamGrad.addColorStop(1, fillRgba);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(zone.x - beamW / 2, 0, beamW, zone.y);

      ctx.fillStyle = fillRgba;
      ctx.beginPath();
      ctx.ellipse(zone.x, zone.y, zone.radius, Math.max(20, zone.radius * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = playerInside ? 4.5 : 3;
      ctx.setLineDash([9, 6]);
      ctx.beginPath();
      ctx.ellipse(zone.x, zone.y, zone.radius, Math.max(20, zone.radius * 0.28), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Full Vietnamese telegraph damage & debuff badge (+ NÉ NGAY! alert if player stands inside)
    const badgeY = Math.max(54, zone.y - 52);
    const detailText = `${getHazardTelegraphDetailVi(zone)} · ${zone.turnsLeft}T`;
    ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = Math.max(96, Math.min(240, detailText.length * 6.4 + 20));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = strokeHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect?.(zone.x - textW / 2, badgeY - 12, textW, 22, 11);
    if (!ctx.roundRect) {
      ctx.rect(zone.x - textW / 2, badgeY - 12, textW, 22);
    }
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(detailText, zone.x, badgeY + 3);

    if (playerInside) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect?.(zone.x - 46, badgeY - 38, 92, 22, 11);
      if (!ctx.roundRect) ctx.rect(zone.x - 46, badgeY - 38, 92, 22);
      ctx.fill();
      ctx.font = '900 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('⚠ NÉ NGAY!', zone.x, badgeY - 23);
    }
    ctx.restore();
  }
}

export function drawOffscreenWeakPointArrow(
  ctx: CanvasRenderingContext2D,
  boss: GunnyActor | null,
  camX: number,
  camY: number,
  zoom: number,
  cw: number,
  ch: number,
  nowSec: number,
): void {
  if (!boss || !boss.alive || boss.rageState !== 'charging') return;
  const wpX = boss.x + (boss.facing === -1 ? -46 : 12);
  const wpY = boss.y - boss.hitboxHeight - 44;
  const screenX = (wpX - camX) * zoom + cw / 2;
  const screenY = (wpY - camY) * zoom + ch / 2;
  if (screenX >= 24 && screenX <= cw - 24 && screenY >= 24 && screenY <= ch - 24) return;

  const isRight = screenX > cw / 2;
  const clampedY = Math.max(88, Math.min(ch - 96, screenY));
  const pillX = isRight ? cw - 122 : 12;
  const pulse = 0.78 + 0.22 * Math.sin(nowSec * 10);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#b91c1c';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect?.(pillX, clampedY - 14, 110, 28, 14);
  if (!ctx.roundRect) ctx.rect(pillX, clampedY - 14, 110, 28);
  ctx.fill();
  ctx.stroke();
  ctx.font = '900 11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(isRight ? 'ĐIỂM YẾU x1.6 →' : '← ĐIỂM YẾU x1.6', pillX + 55, clampedY + 4);
  ctx.restore();
}

export function drawBossAurasAndShields(
  ctx: CanvasRenderingContext2D,
  actor: GunnyActor,
  nowSec: number,
): void {
  if (actor.kind !== 'boss' || !actor.alive) return;
  const cx = actor.x;
  const cy = actor.y - actor.hitboxHeight * 0.52;
  const baseRad = Math.max(actor.hitboxHalfW, actor.hitboxHeight * 0.55) + 18;
  const palette = resolveBossPalette(actor.bossId);

  // 1. Distinct Elemental Auras across Phase 1, 2, 3 & Enrage
  const phase = actor.bossPhase ?? 1;
  {
    const pulse = 1 + Math.sin(nowSec * (actor.bossEnraged ? 11 : phase >= 2 ? 6.5 : 3.4)) * (phase >= 2 ? 0.09 : 0.05);
    const auraScale = actor.bossEnraged ? 1.52 : phase >= 2 ? 1.38 : 1.15;
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, baseRad * 0.25, cx, cy, baseRad * auraScale * pulse);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.65, actor.bossEnraged ? 'rgba(239, 68, 68, 0.34)' : palette.tint);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, baseRad * auraScale * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting elemental motes (P1: 3 subtle, P2: 6 bright, P3 Enraged: 9 intense)
    const moteCount = actor.bossEnraged ? 9 : phase >= 2 ? 6 : 3;
    for (let i = 0; i < moteCount; i += 1) {
      const ang = nowSec * (actor.bossEnraged ? 3.5 : phase >= 2 ? 2.2 : 1.2) + (i * Math.PI * 2) / moteCount;
      const mx = cx + Math.cos(ang) * (baseRad * (phase >= 2 ? 1.1 : 0.96));
      const my = cy + Math.sin(ang) * (baseRad * 0.72);
      ctx.fillStyle = i % 2 === 0 ? palette.primary : palette.secondary;
      ctx.beginPath();
      ctx.arc(mx, my, actor.bossEnraged ? 5.2 : phase >= 2 ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Boss Shield Dome
  if ((actor.bossShieldHp ?? 0) > 0) {
    const shieldRad = baseRad + 10;
    const shieldRatio = Math.max(
      0,
      Math.min(1, (actor.bossShieldHp ?? 0) / Math.max(1, actor.bossShieldMaxHp ?? actor.bossShieldHp ?? 1)),
    );
    ctx.save();
    ctx.fillStyle = actor.bossId === 'frost_empress'
      ? 'rgba(56, 189, 248, 0.22)'
      : actor.bossId === 'sky_dragon'
        ? 'rgba(168, 85, 247, 0.22)'
        : 'rgba(251, 146, 60, 0.22)';
    ctx.strokeStyle = palette.secondary;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, shieldRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Active shield integrity arc
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, shieldRad + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shieldRatio);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Weak-Point Reticle during Rage Charge (Mathias / Frost Empress / Sky Dragon)
  if (
    (actor.bossId === 'mathias' ||
      actor.bossId === 'frost_empress' ||
      actor.bossId === 'sky_dragon') &&
    actor.rageState === 'charging'
  ) {
    const wpX = actor.x + (actor.facing === -1 ? -46 : 12);
    const wpY = actor.y - actor.hitboxHeight - 44;
    const pulse = 1 + Math.sin(nowSec * 12) * 0.16;
    const r = 27 * pulse;
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
    ctx.beginPath();
    ctx.arc(wpX, wpY, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(wpX, wpY, r, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair lines
    ctx.beginPath();
    ctx.moveTo(wpX - r - 8, wpY);
    ctx.lineTo(wpX + r + 8, wpY);
    ctx.moveTo(wpX, wpY - r - 8);
    ctx.lineTo(wpX, wpY + r + 8);
    ctx.stroke();

    ctx.font = '800 10px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('ĐIỂM YẾU', wpX, wpY - r - 10);
    ctx.restore();
  }

  // 4. Vulnerable Break Indicator
  if ((actor.vulnerableTurns ?? 0) > 0) {
    ctx.save();
    ctx.font = '900 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`SÁT THƯƠNG +25% (${actor.vulnerableTurns}T)`, cx, actor.y - actor.hitboxHeight - 42);
    ctx.restore();
  }
}

export function stepAndDrawActiveBossVfx(
  ctx: CanvasRenderingContext2D | null,
  vfx: GunnyBossVfxState,
  dt: number,
): void {
  if (vfx.tintAlpha > 0) {
    vfx.tintAlpha = Math.max(0, vfx.tintAlpha - dt * 1.45);
    if (vfx.tintAlpha <= 0) vfx.tintColor = null;
  }

  const remaining: GunnyBossVfxItem[] = [];
  for (const fx of vfx.effects) {
    fx.life += dt;
    if (fx.life >= fx.maxLife) continue;
    remaining.push(fx);
    if (!ctx) continue;

    const t = Math.max(0, Math.min(1, fx.life / fx.maxLife));
    const fade = 1 - t;
    ctx.save();

    if (fx.kind === 'shockwave') {
      const r = 24 + fx.radius * t;
      ctx.globalAlpha = fade * 0.9;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = Math.max(2, fx.width * fade);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = fx.secondaryColor;
      ctx.lineWidth = Math.max(1.5, fx.width * 0.5 * fade);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'flame_sweep') {
      const halfW = fx.width / 2;
      const height = 280 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5);
      ctx.globalAlpha = fade * 0.88;
      const grad = ctx.createLinearGradient(fx.x, fx.y - height, fx.x, fx.y + 30);
      grad.addColorStop(0, 'rgba(253, 224, 71, 0)');
      grad.addColorStop(0.45, fx.secondaryColor);
      grad.addColorStop(1, fx.color);
      ctx.fillStyle = grad;
      ctx.fillRect(fx.x - halfW, fx.y - height, fx.width, height + 30);

      // Flame pillars
      for (let i = -2; i <= 2; i += 1) {
        const px = fx.x + (i * halfW) / 2.2;
        const ph = height * (0.75 + 0.25 * Math.sin(t * 24 + i * 2));
        ctx.fillStyle = fx.secondaryColor;
        ctx.beginPath();
        ctx.moveTo(px - 18, fx.y + 15);
        ctx.lineTo(px, fx.y - ph);
        ctx.lineTo(px + 18, fx.y + 15);
        ctx.closePath();
        ctx.fill();
      }
    } else if (fx.kind === 'meteor_impact') {
      const fallT = Math.min(1, t * 2.4);
      const startX = fx.x + 180;
      const startY = -80;
      const curX = startX + (fx.x - startX) * fallT;
      const curY = startY + (fx.y - startY) * fallT;
      ctx.globalAlpha = fade;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = fx.width * 0.55;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.fillStyle = fx.secondaryColor;
      ctx.beginPath();
      ctx.arc(curX, curY, 22 * (1 - fallT * 0.35), 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'laser_beam') {
      const tx = fx.targetX ?? 340;
      const ty = fx.targetY ?? 520;
      ctx.globalAlpha = fade * 0.95;
      ctx.lineCap = 'round';
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = fx.width * (0.7 + 0.4 * Math.sin(t * 30));
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.strokeStyle = fx.secondaryColor;
      ctx.lineWidth = Math.max(4, fx.width * 0.36);
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.fillStyle = fx.secondaryColor;
      ctx.beginPath();
      ctx.arc(tx, ty, fx.width * 0.9 * fade, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'wave_beam') {
      const beamW = fx.width * (1 - t * 0.45);
      ctx.globalAlpha = fade * 0.72;
      const grad = ctx.createLinearGradient(fx.x - beamW / 2, 0, fx.x + beamW / 2, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, fx.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(fx.x - beamW / 2, 0, beamW, GUNNY_WORLD.HEIGHT);
    } else if (fx.kind === 'charge_vortex') {
      const r = fx.radius * (1 - t * 0.65);
      ctx.globalAlpha = fade * 0.85;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = fx.width;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, t * 8, t * 8 + Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = fx.secondaryColor;
      ctx.lineWidth = fx.width * 0.6;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.68, -t * 10, -t * 10 + Math.PI * 1.25);
      ctx.stroke();
    } else if (fx.kind === 'shield_pulse') {
      const r = fx.radius * (0.75 + t * 0.55);
      ctx.globalAlpha = fade * 0.8;
      ctx.strokeStyle = fx.secondaryColor;
      ctx.lineWidth = fx.width * fade;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
  vfx.effects = remaining;
}

export function drawBossScreenTint(
  ctx: CanvasRenderingContext2D,
  vfx: GunnyBossVfxState,
  cw: number,
  ch: number,
): void {
  if (!vfx.tintColor || vfx.tintAlpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, vfx.tintAlpha);
  ctx.fillStyle = vfx.tintColor;
  ctx.fillRect(0, 0, cw, ch);
  ctx.restore();
}
