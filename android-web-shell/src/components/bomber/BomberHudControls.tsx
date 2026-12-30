import { playBomberSound } from './bomberAudio';
import type {
  BomberDirection,
  BomberEasterEggId,
  BomberEnemyState,
  BomberGameState,
  BomberPlayerState,
} from './bomberTypes';

export function dispatchBomberFxAudio(
  state: BomberGameState,
  lastSeq: number,
  muted: boolean,
  onEgg: (eggId: BomberEasterEggId, text?: string) => void,
): number {
  let latest = lastSeq;
  for (const evt of state.events) {
    if (evt.seq <= latest) continue;
    latest = evt.seq;
    switch (evt.type) {
      case 'plant':
        playBomberSound('plant', muted);
        break;
      case 'boom':
        playBomberSound('boom', muted);
        break;
      case 'barrel':
        playBomberSound('barrel', muted);
        break;
      case 'chain':
        playBomberSound('chain', muted);
        break;
      case 'kick':
        playBomberSound('kick', muted);
        break;
      case 'throw':
      case 'chicken_toss':
        playBomberSound('throw', muted);
        break;
      case 'portal':
        playBomberSound('portal', muted);
        break;
      case 'ice':
        playBomberSound('ice', muted);
        break;
      case 'pickup':
      case 'shard':
      case 'monopoly_jackpot':
        playBomberSound('pickup', muted);
        break;
      case 'shield_break':
        playBomberSound('shield_break', muted);
        break;
      case 'duck_save':
        playBomberSound('duck', muted);
        break;
      case 'kitten_meow':
        playBomberSound('meow', muted);
        break;
      case 'boss_warn':
      case 'sudden_death':
        playBomberSound('boss_warn', muted);
        break;
      case 'boss_hit':
        playBomberSound('boss_hit', muted);
        break;
      case 'laser':
        playBomberSound('laser', muted);
        break;
      case 'switch':
        playBomberSound('switch', muted);
        break;
      case 'egg':
        playBomberSound('egg', muted);
        if (evt.eggId) onEgg(evt.eggId, evt.text);
        break;
      case 'victory':
        playBomberSound('victory', muted);
        break;
      case 'defeat':
        playBomberSound(state.isDraw ? 'draw' : 'defeat', muted);
        break;
      default:
        break;
    }
  }
  return latest;
}

/** Everything the HUD shows, so React only re-renders when one of these changes. */
export function buildBomberHudKey(state: BomberGameState, localPlayer: BomberPlayerState | undefined): string {
  const boss = state.enemies.find((e) => e.alive && e.isBoss);
  const p = localPlayer;
  return [
    state.matchId,
    state.phase,
    state.mapId,
    Math.max(0, Math.ceil(state.timeLimitSec - state.elapsedSec)),
    state.stageNameVi,
    boss ? `${boss.id}:${boss.hp}:${boss.maxHp}:${boss.bossPhase}` : '',
    p
      ? [
          p.id,
          p.score,
          p.hp,
          p.bombsMax,
          p.bombsPlaced,
          p.flameRange,
          p.hasShield,
          p.hasKick,
          p.hasThrow,
          p.hasRemote,
          p.hasPierce,
          p.hasIceBomb,
          p.duckFamiliar,
        ].join(',')
      : '',
  ].join('|');
}

export interface BomberTopBarProps {
  stageNameVi: string;
  roomCode?: string;
  timeLeftSec: number;
  localPlayer: BomberPlayerState | undefined;
  redBombTaps: number;
  codexOpen: boolean;
  muted: boolean;
  onPause: () => void;
  onRedBombTap: () => void;
  onToggleCodex: () => void;
  onToggleMute: () => void;
}

export function BomberTopBar({
  stageNameVi,
  roomCode,
  timeLeftSec,
  localPlayer,
  redBombTaps,
  codexOpen,
  muted,
  onPause,
  onRedBombTap,
  onToggleCodex,
  onToggleMute,
}: BomberTopBarProps) {
  const mins = Math.floor(timeLeftSec / 60);
  const secs = String(timeLeftSec % 60).padStart(2, '0');
  const bombsAvail = Math.max(0, (localPlayer?.bombsMax ?? 1) - (localPlayer?.bombsPlaced ?? 0));

  return (
    <header className="bm-topbar">
      <div className="bm-topbar-left">
        <button
          type="button"
          className="bm-orb-btn"
          onClick={onPause}
          aria-label="Tạm dừng"
          data-testid="bomber-pause-btn"
        >
          ⏸
        </button>
        <button
          type="button"
          className={`bm-red-bomb-btn ${redBombTaps > 0 ? 'bm-red-bomb-btn--hot' : ''}`}
          onClick={onRedBombTap}
          aria-label="Quả bom đỏ bí ẩn"
          data-testid="bomber-red-bomb-btn"
          title="Đừng bấm!"
        >
          💣
        </button>
      </div>

      <div className="bm-topbar-center">
        <div className="bm-title-pill">
          <span className="bm-stage-label">{stageNameVi}</span>
          {roomCode && <span className="bm-room-tag">#{roomCode}</span>}
        </div>
        <div className="bm-hud-strip">
          <span className="bm-hud-chip">⏱ {mins}:{secs}</span>
          <span className="bm-hud-chip">★ {localPlayer?.score ?? 0}</span>
          <span className="bm-hud-chip">❤ {localPlayer?.hp ?? 0}</span>
          <span className="bm-hud-chip">
            💣 {bombsAvail}/{localPlayer?.bombsMax ?? 1}
          </span>
          <span className="bm-hud-chip">🔥 {localPlayer?.flameRange ?? 2}</span>
        </div>
      </div>

      <div className="bm-topbar-right">
        <button
          type="button"
          className={`bm-orb-btn ${codexOpen ? 'bm-orb-btn--active' : ''}`}
          data-testid="bomber-codex-btn"
          onClick={onToggleCodex}
          aria-label="Sổ tay Easter Egg"
        >
          🥚
        </button>
        <button
          type="button"
          className={`bm-orb-btn ${muted ? 'bm-orb-btn--muted' : ''}`}
          data-testid="bomber-mute-btn"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
    </header>
  );
}

export function BomberBossBar({ boss }: { boss: BomberEnemyState | null }) {
  if (!boss) return null;
  const pct = Math.max(0, (boss.hp / Math.max(1, boss.maxHp)) * 100);
  return (
    <div className="bm-boss-bar" data-testid="bomber-boss-bar">
      <span className="bm-boss-name">
        BOSS: {boss.nameVi} (Pha {boss.bossPhase})
      </span>
      <div className="bm-boss-track">
        <div className="bm-boss-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="bm-boss-hp">
        {boss.hp}/{boss.maxHp}
      </span>
    </div>
  );
}

export interface BomberTouchControlsProps {
  localPlayer: BomberPlayerState | undefined;
  onMoveDir: (dir: BomberDirection | null) => void;
  onReleaseDir: (dir: BomberDirection) => void;
  onPlant: () => void;
  onThrow: () => void;
  onDetonate: () => void;
}

export function BomberTouchControls({
  localPlayer,
  onMoveDir,
  onReleaseDir,
  onPlant,
  onThrow,
  onDetonate,
}: BomberTouchControlsProps) {
  const dpadProps = (dir: BomberDirection) => ({
    onPointerDown: () => onMoveDir(dir),
    onPointerUp: () => onReleaseDir(dir),
    onPointerLeave: () => onReleaseDir(dir),
    onPointerCancel: () => onReleaseDir(dir),
  });

  return (
    <section className="bm-controls" aria-label="Điều khiển cảm ứng">
      <div className="bm-dpad">
        <button
          type="button"
          className="bm-dpad-btn bm-dpad-up"
          data-testid="bomber-dpad-up"
          aria-label="Đi lên"
          {...dpadProps('up')}
        >
          ▲
        </button>
        <button
          type="button"
          className="bm-dpad-btn bm-dpad-left"
          data-testid="bomber-dpad-left"
          aria-label="Sang trái"
          {...dpadProps('left')}
        >
          ◀
        </button>
        <button
          type="button"
          className="bm-dpad-btn bm-dpad-right"
          data-testid="bomber-dpad-right"
          aria-label="Sang phải"
          {...dpadProps('right')}
        >
          ▶
        </button>
        <button
          type="button"
          className="bm-dpad-btn bm-dpad-down"
          data-testid="bomber-dpad-down"
          aria-label="Đi xuống"
          {...dpadProps('down')}
        >
          ▼
        </button>
      </div>

      <div className="bm-perk-strip">
        {localPlayer?.hasShield && <span className="bm-perk-tag">Khiên</span>}
        {localPlayer?.hasKick && <span className="bm-perk-tag">Đá Bom</span>}
        {localPlayer?.hasThrow && <span className="bm-perk-tag">Ném Bom</span>}
        {localPlayer?.hasRemote && <span className="bm-perk-tag">Kích Nổ E</span>}
        {localPlayer?.hasPierce && <span className="bm-perk-tag">Xuyên Gạch</span>}
        {localPlayer?.hasIceBomb && <span className="bm-perk-tag">Bom Băng</span>}
        {localPlayer?.duckFamiliar && <span className="bm-perk-tag">Vịt Debug</span>}
      </div>

      <div className="bm-action-pad">
        <button
          type="button"
          className="bm-act-btn bm-act-btn--throw"
          data-testid="bomber-btn-throw"
          onClick={onThrow}
        >
          NÉM (F)
        </button>
        <button
          type="button"
          className="bm-act-btn bm-act-btn--detonate"
          data-testid="bomber-btn-detonate"
          onClick={onDetonate}
        >
          NỔ (E)
        </button>
        <button
          type="button"
          className="bm-act-btn bm-act-btn--bomb"
          data-testid="bomber-btn-bomb"
          onClick={onPlant}
        >
          ĐẶT BOM
        </button>
      </div>
    </section>
  );
}
