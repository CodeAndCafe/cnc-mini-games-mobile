import { useEffect, useRef } from 'react';
import {
  resolveVerifiedBadgeMeta,
  type GameResultEnvelope,
} from '../../lib/gameResultVerifier';
import type { LocaleCode } from '../../shell/shellTypes';
import {
  deriveDefeatCauseVi,
  deriveLastCombatSummary,
  getBossShieldNameVi,
  getHazardZonesContainingActor,
  isActorInProximityDanger,
} from './gunnyBossFeedback';
import {
  GUNNY_ITEM_LIST,
  GUNNY_WEAPONS,
  type GunnyUiStrings,
} from './gunnyCatalog';
import {
  GUNNY_WORLD,
  getGunnyTeamColor,
  type GunnyActor,
  type GunnyGameState,
  type GunnyScoreReport,
  type ItemId,
} from './gunnyTypes';

export interface GunnyHudProps {
  state: GunnyGameState;
  myActor: GunnyActor | null;
  isMyTurn: boolean;
  isReplaying: boolean;
  turnSecondsLeft: number;
  aimAngle: number;
  aimFacing: -1 | 1;
  chargePower: number;
  lastPower: number | null;
  isCharging: boolean;
  muted: boolean;
  overviewZoom: boolean;
  locale?: LocaleCode;
  strings: GunnyUiStrings;
  showLeaveConfirm: boolean;
  scoreReport: GunnyScoreReport | null;
  verifiedResult?: GameResultEnvelope | null;
  rematchPending?: boolean;
  waitingRematch?: { roomId: string; roomCode?: string } | null;
  onMoveStep: (dir: -1 | 1) => void;
  onAdjustAngle: (delta: number) => void;
  onUseItem: (itemId: ItemId) => void;
  onTogglePow: () => void;
  onStartCharge: () => void;
  onReleaseFire: () => void;
  onSkipTurn: () => void;
  onToggleMute: () => void;
  onToggleZoom: () => void;
  onRecenter: () => void;
  onRequestLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onRematch: () => void;
}

export function GunnyHud({
  state,
  myActor,
  isMyTurn,
  isReplaying,
  turnSecondsLeft,
  aimAngle,
  aimFacing,
  chargePower,
  lastPower,
  isCharging,
  muted,
  overviewZoom,
  locale = 'vi',
  strings,
  showLeaveConfirm,
  scoreReport,
  verifiedResult = null,
  rematchPending = false,
  waitingRematch = null,
  onMoveStep,
  onAdjustAngle,
  onUseItem,
  onTogglePow,
  onStartCharge,
  onReleaseFire,
  onSkipTurn,
  onToggleMute,
  onToggleZoom,
  onRecenter,
  onRequestLeave,
  onCancelLeave,
  onConfirmLeave,
  onRematch,
}: GunnyHudProps) {
  const holdTimerRef = useRef<number | null>(null);

  const stopHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const startHold = (fn: () => void, intervalMs: number) => {
    stopHold();
    fn();
    holdTimerRef.current = window.setInterval(fn, intervalMs);
  };

  const activeActor = state.actors.find((a) => a.id === state.activeActorId);
  const windVal = Math.abs(state.windTenths / 10).toFixed(1);
  const windDirLabel =
    state.windTenths < 0 ? `<-- ${windVal}` : state.windTenths > 0 ? `${windVal} -->` : '0.0';

  const canAct = isMyTurn && !isReplaying && state.phase === 'playing' && Boolean(myActor?.alive);
  const danderPct = Math.min(100, Math.round(((myActor?.dander ?? 0) / GUNNY_WORLD.MAX_DANDER) * 100));
  const powReady = Boolean(myActor && myActor.dander >= GUNNY_WORLD.MAX_DANDER);
  const powActive = Boolean(myActor?.turnPowActive);
  const energyPct = myActor
    ? Math.max(0, Math.min(100, Math.round((myActor.energy / Math.max(1, myActor.maxEnergy)) * 100)))
    : 0;
  const hpPct = myActor
    ? Math.max(0, Math.min(100, Math.round((myActor.hp / Math.max(1, myActor.maxHp)) * 100)))
    : 0;
  const myWeapon = myActor ? GUNNY_WEAPONS[myActor.weaponId] : GUNNY_WEAPONS.lugach;
  const activeBoss = state.actors.find((a) => a.kind === 'boss' && a.alive) ?? null;
  const combatantRoster = state.actors.filter((a) => a.kind === 'player' || a.kind === 'bot');
  const showSquadStrip =
    combatantRoster.length > 2 || (state.mode === 'boss_raid' && combatantRoster.length >= 2);
  const bossHpPct = activeBoss
    ? Math.max(0, Math.min(100, Math.round((activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)))
    : 0;
  const bossShieldHp = activeBoss?.bossShieldHp ?? 0;
  const bossShieldMax = Math.max(1, activeBoss?.bossShieldMaxHp ?? bossShieldHp);
  const bossShieldPct = bossShieldHp > 0 ? Math.max(4, Math.min(100, Math.round((bossShieldHp / bossShieldMax) * 100))) : 0;
  const bossRageThreshold = Math.max(1, activeBoss?.bossRageThreshold ?? 750);
  const bossRageTaken = Math.max(0, activeBoss?.rageDamageTaken ?? 0);
  const bossRagePct = Math.max(0, Math.min(100, Math.round((bossRageTaken / bossRageThreshold) * 100)));
  const activeMutators = state.activeMutators ?? [];
  const pveModeName = state.pveMode ? strings.pveModeNames[state.pveMode] : null;
  const bossShieldName = getBossShieldNameVi(activeBoss?.bossId);
  const bossWindLocked =
    activeBoss?.bossId === 'frost_empress' || activeMutators.includes('gale_force');
  const lastCombatSummary = deriveLastCombatSummary(state, myActor);
  const defeatCauseVi = deriveDefeatCauseVi(state, myActor, scoreReport);
  const myHazardWarnings = getHazardZonesContainingActor(myActor, state.hazardZones);
  const inProximityDanger = isActorInProximityDanger(myActor, activeBoss);
  const hasPlayerStatusPills = Boolean(
    myActor &&
      myActor.alive &&
      (myActor.status.burnTurns > 0 ||
        myActor.status.frozenTurns > 0 ||
        myActor.status.sealTurns > 0 ||
        myActor.status.fatigueTurns > 0 ||
        myHazardWarnings.length > 0 ||
        inProximityDanger),
  );
  const showStandings = combatantRoster.length > 2;
  const sortedStandings = showStandings
    ? [...combatantRoster].sort((a, b) => {
        const aWin = state.winnerTeam !== null && a.team === state.winnerTeam ? 1 : 0;
        const bWin = state.winnerTeam !== null && b.team === state.winnerTeam ? 1 : 0;
        if (bWin !== aWin) return bWin - aWin;
        if (a.alive !== b.alive) return a.alive ? -1 : 1;
        return b.damageDealt - a.damageDealt;
      })
    : [];

  return (
    <>
      {/* Top Battle Header: Exit, Wind Vane, Turn & Timer, Camera/Audio */}
      <div className="gunny-topbar">
        <button
          type="button"
          className="gunny-orb-btn"
          aria-label={strings.exitArena}
          onClick={onRequestLeave}
        >
          ✕
        </button>

        <div className="gunny-wind-pill" data-testid="gunny-wind-indicator">
          <span className="gunny-wind-eyebrow">{strings.windLabel}</span>
          <span className="gunny-wind-val">{windDirLabel}</span>
        </div>

        <div className="gunny-turn-pill" data-testid="gunny-turn-banner">
          <span className="gunny-turn-who">
            {isMyTurn ? strings.yourTurn : activeActor?.name ?? strings.enemyTurn}
          </span>
          <span className="gunny-turn-timer">
            {strings.turnLabel} {state.turnNumber} | {turnSecondsLeft}s
          </span>
        </div>

        <div className="gunny-topbar-right">
          <button
            type="button"
            className="gunny-orb-btn"
            aria-label={strings.recenterBtn}
            onClick={onToggleZoom}
            onDoubleClick={onRecenter}
          >
            {overviewZoom ? '1x' : 'ALL'}
          </button>
          <button
            type="button"
            className="gunny-orb-btn"
            aria-label={muted ? strings.unmuteBtn : strings.muteBtn}
            onClick={onToggleMute}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      {/* Top Alert Stack: Boss Status Bar + Telegraph Banners (zero overlap) */}
      <div className="gunny-top-stack">
        {activeBoss && (
          <div
            className={`gunny-boss-bar${activeBoss.bossEnraged ? ' gunny-boss-bar--enraged' : ''}`}
            data-testid="gunny-boss-status-bar"
          >
            <div className="gunny-boss-bar-head">
              <div className="gunny-boss-bar-title">
                <strong className="gunny-boss-name">{activeBoss.name}</strong>
                <span
                  className={
                    activeBoss.bossEnraged
                      ? 'gunny-boss-phase-chip gunny-boss-phase-chip--enraged'
                      : 'gunny-boss-phase-chip'
                  }
                >
                  {activeBoss.bossEnraged
                    ? `P${activeBoss.bossPhase ?? 3}/${activeBoss.bossMaxPhases ?? 3} · ${strings.bossEnragedBadge}`
                    : `P${activeBoss.bossPhase ?? 1}/${activeBoss.bossMaxPhases ?? 2}`}
                </span>
              </div>
              <div className="gunny-boss-meta-chips">
                {bossShieldHp > 0 && (
                  <span className="gunny-meta-chip gunny-boss-mech-chip--shield">
                    {bossShieldName} {bossShieldHp}
                  </span>
                )}
                {(activeBoss.vulnerableTurns ?? 0) > 0 && (
                  <span className="gunny-meta-chip gunny-boss-mech-chip--vuln">
                    Yếu Thế +25% ST ({activeBoss.vulnerableTurns}T)
                  </span>
                )}
                {bossWindLocked && (
                  <span className="gunny-meta-chip gunny-boss-mech-chip--wind">
                    Khóa Gió ±4.0
                  </span>
                )}
                {state.bossWaveTotal && state.bossWaveTotal > 1 && (
                  <span className="gunny-meta-chip">
                    {strings.bossWaveLabel} {state.bossWaveIndex ?? 1}/{state.bossWaveTotal}
                  </span>
                )}
                {state.raidTurnLimit && state.raidTurnLimit > 0 && (
                  <span className="gunny-meta-chip gunny-meta-chip--warn">
                    {state.raidTurnsUsed ?? 0}/{state.raidTurnLimit}T
                  </span>
                )}
                {pveModeName && state.pveMode && state.pveMode !== 'campaign' && (
                  <span className="gunny-meta-chip">{pveModeName}</span>
                )}
                {activeMutators.map((m) => (
                  <span key={m} className="gunny-meta-chip gunny-meta-chip--mutator">
                    {strings.mutatorNames[m]}
                  </span>
                ))}
              </div>
            </div>

            <div className="gunny-boss-hp-track">
              <div className="gunny-boss-hp-fill" style={{ width: `${bossHpPct}%` }} />
              {bossShieldPct > 0 && (
                <div className="gunny-boss-shield-fill" style={{ width: `${bossShieldPct}%` }} />
              )}
              {(activeBoss.bossPhaseThresholds ?? []).map((pct) => (
                <div
                  key={pct}
                  className="gunny-boss-phase-notch"
                  style={{ left: `${Math.max(4, Math.min(96, pct))}%` }}
                />
              ))}
              <span className="gunny-boss-hp-text">
                {activeBoss.hp.toLocaleString('en-US')} / {activeBoss.maxHp.toLocaleString('en-US')}
                {bossShieldHp > 0 ? ` | ${strings.bossShieldLabel} ${bossShieldHp}` : ''}
              </span>
            </div>

            {activeBoss.rageState === 'charging' && (
              <>
                <div className="gunny-boss-rage-row" data-testid="gunny-boss-rage-bar">
                  <div className="gunny-boss-rage-fill" style={{ width: `${bossRagePct}%` }} />
                  <span className="gunny-boss-rage-text">
                    {strings.bossRageBreakLabel}: {bossRageTaken}/{bossRageThreshold}
                  </span>
                </div>
                <div className="gunny-boss-rage-hint">
                  {strings.weakPointWarn} (Điểm Yếu x1.6 · Đạn Băng +400)
                </div>
              </>
            )}
          </div>
        )}

        {lastCombatSummary && (
          <div className="gunny-boss-reason-pill" data-testid="gunny-boss-reason-pill">
            {lastCombatSummary}
          </div>
        )}
        {state.telegraphBanner && (
          <div className="gunny-telegraph-banner" data-testid="gunny-boss-telegraph">
            ⚠ {state.telegraphBanner}
          </div>
        )}
        {myActor && myActor.status.frozenTurns > 0 && (
          <div className="gunny-telegraph-banner">{strings.frozenNotice}</div>
        )}
        {myActor && myActor.status.sealTurns > 0 && isMyTurn && (
          <div className="gunny-telegraph-banner">{strings.sealedNotice}</div>
        )}
      </div>

      {/* Bottom Thumb-Friendly Mobile Artillery Cockpit */}
      <div className="gunny-cockpit">
        {/* Player Active Status & Danger Strip */}
        {hasPlayerStatusPills && myActor && (
          <div className="gunny-player-status-strip" data-testid="gunny-player-status-strip">
            {myHazardWarnings.length > 0 && (
              <span className="gunny-status-pill gunny-status-pill--danger">
                ⚠ TRONG VÙNG NGUY HIỂM - NÉ NGAY!
              </span>
            )}
            {inProximityDanger && (
              <span className="gunny-status-pill gunny-status-pill--danger">
                ⚠ QUÁ GẦN BOSS - CẬN CHIẾN!
              </span>
            )}
            {myActor.status.burnTurns > 0 && (
              <span className="gunny-status-pill gunny-status-pill--burn">
                🔥 Thiêu Đốt -{myActor.status.burnDamage || 85}/T ({myActor.status.burnTurns}T)
              </span>
            )}
            {myActor.status.frozenTurns > 0 && (
              <span className="gunny-status-pill gunny-status-pill--freeze">
                ❄ Đóng Băng ({myActor.status.frozenTurns}T)
              </span>
            )}
            {myActor.status.sealTurns > 0 && (
              <span className="gunny-status-pill gunny-status-pill--seal">
                🔒 Phong Ấn ({myActor.status.sealTurns}T)
              </span>
            )}
            {myActor.status.fatigueTurns > 0 && (
              <span className="gunny-status-pill gunny-status-pill--fatigue">
                ⚡ Mệt Mỏi -50E ({myActor.status.fatigueTurns}T)
              </span>
            )}
          </div>
        )}
        {/* Compact 4-Player Squad / Multi-Team Strip */}
        {showSquadStrip && (
          <div className="gunny-squad-strip" data-testid="gunny-squad-strip">
            {combatantRoster.slice(0, 4).map((member) => {
              const memberHpPct = Math.max(
                0,
                Math.min(100, Math.round((member.hp / Math.max(1, member.maxHp)) * 100)),
              );
              const teamColor = getGunnyTeamColor(member.team);
              const isActiveMember = member.id === state.activeActorId && member.alive;
              return (
                <div
                  key={member.id}
                  className={`gunny-squad-pill${isActiveMember ? ' gunny-squad-pill--active' : ''}${
                    !member.alive ? ' gunny-squad-pill--ko' : ''
                  }`}
                >
                  <span className="gunny-squad-dot" style={{ backgroundColor: teamColor }} />
                  <span className="gunny-squad-name">{member.name}</span>
                  <div className="gunny-squad-hp-track">
                    <div
                      className="gunny-squad-hp-fill"
                      style={{ width: `${memberHpPct}%`, backgroundColor: teamColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {/* Compact Status & Power Gauge Bar */}
        <div className="gunny-meter-row">
          <div className="gunny-actor-mini">
            <div className="gunny-mini-bar gunny-mini-bar--hp">
              <div className="gunny-mini-fill gunny-mini-fill--hp" style={{ width: `${hpPct}%` }} />
              <span className="gunny-mini-label">
                HP {myActor?.hp ?? 0}/{myActor?.maxHp ?? 0}
              </span>
            </div>
            <div className="gunny-mini-bar gunny-mini-bar--en">
              <div className="gunny-mini-fill gunny-mini-fill--en" style={{ width: `${energyPct}%` }} />
              <span className="gunny-mini-label">
                {strings.energyLabel} {myActor?.energy ?? 0}
              </span>
            </div>
          </div>

          <div className="gunny-power-wrap" data-testid="gunny-power-gauge">
            <div className="gunny-power-header">
              <span>
                {strings.angleLabel} {aimAngle}° ({aimFacing === 1 ? 'R' : 'L'}) [{myWeapon.minAngle}-{myWeapon.maxAngle}°]
              </span>
              <strong>{Math.round(chargePower)}%</strong>
            </div>
            <div className="gunny-power-track">
              <div
                className="gunny-power-fill"
                style={{ width: `${Math.max(0, Math.min(100, chargePower))}%` }}
              />
              {lastPower !== null && (
                <div
                  className="gunny-power-last-tick"
                  style={{ left: `${Math.max(0, Math.min(100, lastPower))}%` }}
                  data-testid="gunny-prev-shot-tick"
                />
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Compact 1-8 Combat + Utility Skill Bar */}
        <div className="gunny-item-dock" role="toolbar" aria-label="Battle Items">
          {GUNNY_ITEM_LIST.map((item) => {
            const isFly = item.id === 'fly';
            const remCharges = isFly ? null : item.maxCharges ? (myActor?.itemCharges[item.id] ?? 0) : null;
            const onCd = isFly && (myActor?.flyCooldown ?? 0) > 0;
            const isUsedThisTurn = Boolean(myActor?.turnItemsUsed.includes(item.id));
            const enoughEnergy = (myActor?.energy ?? 0) >= item.energyCost;
            const disabled =
              !canAct ||
              Boolean(myActor?.status.sealTurns) ||
              !enoughEnergy ||
              onCd ||
              (remCharges !== null && remCharges <= 0);
            return (
              <button
                key={item.id}
                type="button"
                className={
                  isUsedThisTurn
                    ? 'gunny-item-btn gunny-item-btn--active'
                    : item.row === 2
                      ? 'gunny-item-btn gunny-item-btn--util'
                      : 'gunny-item-btn'
                }
                disabled={disabled}
                onClick={() => onUseItem(item.id)}
                data-item-id={item.id}
              >
                <span className="gunny-item-short">{item.shortLabel}</span>
                <span className="gunny-item-cost">
                  {onCd
                    ? `CD${myActor?.flyCooldown}`
                    : remCharges !== null
                      ? `x${remCharges}`
                      : `${item.energyCost}E`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Thumb Action Controls (>= 44x44px touch targets) */}
        <div className="gunny-thumb-row">
          <div className="gunny-dpad-cluster">
            <button
              type="button"
              className="gunny-ctrl-btn"
              disabled={!canAct}
              aria-label="Move Left"
              onPointerDown={() => canAct && startHold(() => onMoveStep(-1), 95)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
            >
              ◀
            </button>
            <button
              type="button"
              className="gunny-ctrl-btn"
              disabled={!canAct}
              aria-label="Move Right"
              onPointerDown={() => canAct && startHold(() => onMoveStep(1), 95)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
            >
              ▶
            </button>
            <button
              type="button"
              className="gunny-ctrl-btn gunny-ctrl-btn--angle"
              disabled={!canAct}
              aria-label="Angle Down"
              onPointerDown={() => canAct && startHold(() => onAdjustAngle(-1), 75)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
            >
              -1°
            </button>
            <button
              type="button"
              className="gunny-ctrl-btn gunny-ctrl-btn--angle"
              disabled={!canAct}
              aria-label="Angle Up"
              onPointerDown={() => canAct && startHold(() => onAdjustAngle(1), 75)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
            >
              +1°
            </button>
          </div>

          <div className="gunny-mid-cluster">
            <button
              type="button"
              className={
                powActive
                  ? 'gunny-pow-orb gunny-pow-orb--active'
                  : powReady
                    ? 'gunny-pow-orb gunny-pow-orb--ready'
                    : 'gunny-pow-orb'
              }
              disabled={!canAct || (!powReady && !powActive)}
              onClick={onTogglePow}
              data-testid="gunny-pow-btn"
            >
              <span className="gunny-pow-text">POW</span>
              <span className="gunny-pow-pct">{powActive ? 'ON' : `${danderPct}%`}</span>
            </button>

            <button
              type="button"
              className="gunny-skip-btn"
              disabled={!canAct}
              onClick={onSkipTurn}
              data-testid="gunny-skip-btn"
            >
              {strings.skipBtn}
            </button>
          </div>

          <button
            type="button"
            className={isCharging ? 'gunny-fire-btn gunny-fire-btn--charging' : 'gunny-fire-btn'}
            disabled={!canAct}
            data-testid="gunny-fire-btn"
            onPointerDown={(e) => {
              if (!canAct) return;
              try {
                e.currentTarget.setPointerCapture?.(e.pointerId);
              } catch {
                // Synthetic pointer events (e.g. jsdom 31+) may not have an active pointer id
              }
              onStartCharge();
            }}
            onPointerUp={() => {
              if (isCharging) onReleaseFire();
            }}
            onPointerCancel={() => {
              if (isCharging) onReleaseFire();
            }}
          >
            <span className="gunny-fire-label">
              {isCharging ? strings.charging : strings.fireHold}
            </span>
          </button>
        </div>
      </div>

      {/* Leave Confirmation Modal */}
      {showLeaveConfirm && (
        <div className="gunny-modal-backdrop" data-testid="gunny-leave-modal">
          <div className="gunny-modal-card">
            <h3 className="gunny-modal-title">{strings.leaveTitle}</h3>
            <p className="gunny-modal-desc">{strings.leaveDesc}</p>
            <div className="gunny-modal-actions">
              <button type="button" className="gunny-btn-ghost" onClick={onCancelLeave}>
                {strings.stayBtn}
              </button>
              <button type="button" className="gunny-btn-danger" onClick={onConfirmLeave}>
                {strings.leaveBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Waiting for Online PvP Rematch Banner */}
      {waitingRematch && (
        <div className="gunny-modal-backdrop" data-testid="gunny-waiting-rematch-banner">
          <div className="gunny-modal-card gunny-modal-card--waiting">
            <div className="gunny-result-trophy">⏳</div>
            <h3 className="gunny-modal-title">{strings.waitingRematchTitle}</h3>
            {waitingRematch.roomCode && (
              <p className="gunny-modal-desc">
                {strings.waitingRematchRoom}: <strong>#{waitingRematch.roomCode}</strong>
              </p>
            )}
            <div className="gunny-modal-actions">
              <button type="button" className="gunny-btn-ghost" onClick={onConfirmLeave}>
                {strings.exitArena}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat / Mutual-KO Draw Summary Modal (gated on !isReplaying!) */}
      {state.phase === 'finished' && !isReplaying && !waitingRematch && scoreReport && (() => {
        const isDraw = Boolean(scoreReport.isDraw || state.winnerTeam === null);
        const badge = resolveVerifiedBadgeMeta(verifiedResult ?? scoreReport.verifiedResult, locale);
        return (
          <div
            className="gunny-modal-backdrop"
            data-testid="gunny-victory-modal"
            data-result-outcome={isDraw ? 'draw' : scoreReport.won ? 'win' : 'loss'}
          >
            <div
              className={`gunny-modal-card gunny-modal-card--result${
                isDraw ? ' gunny-modal-card--draw' : ''
              }`}
            >
              <div className="gunny-result-trophy">
                {isDraw ? '🤝' : scoreReport.won ? '🏆' : '💥'}
              </div>
              <h3 className="gunny-modal-title">
                {isDraw
                  ? strings.drawTitle
                  : scoreReport.won
                    ? strings.victoryTitle
                    : strings.defeatTitle}
              </h3>
              {defeatCauseVi && (
                <div className="gunny-ko-cause" data-testid="gunny-ko-cause">
                  {defeatCauseVi}
                </div>
              )}
              {badge && (
                <div
                  className={`gunny-verified-badge gunny-verified-badge--${badge.tone}`}
                  data-testid="gunny-verified-badge"
                  data-verification-tone={badge.tone}
                >
                  <span className="gunny-verified-badge-label">{badge.label}</span>
                  <span className="gunny-verified-badge-detail">{badge.detail}</span>
                </div>
              )}
              <div className="gunny-result-grid">
                <div className="gunny-result-stat">
                  <span>{strings.damageStat}</span>
                  <strong>{scoreReport.damageDealt.toLocaleString('en-US')}</strong>
                </div>
                <div className="gunny-result-stat">
                  <span>{strings.pitKoStat}</span>
                  <strong>{scoreReport.pitKos}</strong>
                </div>
                <div className="gunny-result-stat">
                  <span>{strings.scoreStat}</span>
                  <strong>{scoreReport.score.toLocaleString('en-US')}</strong>
                </div>
              </div>
              {showStandings && (
                <div className="gunny-standings-list" data-testid="gunny-standings-list">
                  <div className="gunny-standings-heading">{strings.standingsTitle}</div>
                  {sortedStandings.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className={`gunny-standings-row${
                        entry.id === myActor?.id ? ' gunny-standings-row--me' : ''
                      }`}
                    >
                      <span className="gunny-standings-rank">#{idx + 1}</span>
                      <span
                        className="gunny-squad-dot"
                        style={{ backgroundColor: getGunnyTeamColor(entry.team) }}
                      />
                      <span className="gunny-standings-name">{entry.name}</span>
                      <span className="gunny-standings-dmg">
                        {entry.damageDealt.toLocaleString('en-US')} DMG
                      </span>
                      <span
                        className={`gunny-standings-state${
                          entry.alive ? ' gunny-standings-state--alive' : ''
                        }`}
                      >
                        {entry.alive ? strings.aliveBadge : strings.koBadge}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="gunny-modal-actions">
                <button
                  type="button"
                  className="gunny-btn-primary"
                  disabled={rematchPending}
                  data-testid="gunny-rematch-btn"
                  onClick={onRematch}
                >
                  {rematchPending ? strings.rematchPending : strings.playAgain}
                </button>
                <button type="button" className="gunny-btn-ghost" onClick={onConfirmLeave}>
                  {strings.exitArena}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
