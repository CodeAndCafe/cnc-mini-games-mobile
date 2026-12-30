import {
  BOMBER_EASTER_EGG_BY_ID,
  recordBugShardFound,
  unlockBomberEgg,
} from './bomberEasterEggs';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  directionDelta,
  inBounds,
  tileIndex,
  tileKey,
  type BomberBlastKind,
  type BomberDirection,
  type BomberEasterEggId,
  type BomberEnemyKind,
  type BomberEnemyState,
  type BomberFxEvent,
  type BomberGameState,
  type BomberPlayerState,
  type BomberPowerUpItem,
  type BomberPowerUpKind,
  type BomberSkullCurse,
  type BomberTileKind,
} from './bomberTypes';

export function nextRand(state: BomberGameState): number {
  let x = state.rngState | 0;
  if (x === 0) x = 123456789;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngState = x;
  return ((x >>> 0) % 100000) / 100000;
}

export function nextEntityId(state: BomberGameState, prefix: string): string {
  state.nextEntityId += 1;
  return `${prefix}_${state.nextEntityId}`;
}

export function pushFx(state: BomberGameState, event: Omit<BomberFxEvent, 'seq'>): void {
  state.eventSeq += 1;
  state.events.push({ seq: state.eventSeq, ...event });
  if (state.events.length > 48) {
    state.events.splice(0, state.events.length - 48);
  }
}

export function isTileHardSolid(tile: BomberTileKind): boolean {
  return tile === 'wall' || tile === 'crush';
}

export function isSolidTileForPlayer(
  state: BomberGameState,
  col: number,
  row: number,
  moveDir?: BomberDirection | null,
): boolean {
  if (!inBounds(col, row)) return true;
  const tile = state.grid[tileIndex(col, row)];
  if (tile === 'wall' || tile === 'brick' || tile === 'barrel' || tile === 'crush') return true;
  if (tile === 'gate' && !state.gatesOpen) return true;
  if (tile === 'lava') return false;
  if (moveDir) {
    if (tile === 'oneway_u' && moveDir !== 'up') return true;
    if (tile === 'oneway_d' && moveDir !== 'down') return true;
    if (tile === 'oneway_l' && moveDir !== 'left') return true;
    if (tile === 'oneway_r' && moveDir !== 'right') return true;
  }
  return false;
}

export function isSolidTileForEnemy(
  state: BomberGameState,
  enemy: BomberEnemyState,
  col: number,
  row: number,
): boolean {
  if (!inBounds(col, row)) return true;
  const tile = state.grid[tileIndex(col, row)];
  if (tile === 'wall' || tile === 'crush' || tile === 'barrel') return true;
  if (tile === 'gate' && !state.gatesOpen) return true;
  if (tile === 'lava' && !enemy.isBoss && enemy.kind !== 'ghost') return true;
  if (tile === 'brick') return enemy.kind !== 'ghost';
  return false;
}

export function isSolidTileForBomb(state: BomberGameState, col: number, row: number): boolean {
  if (!inBounds(col, row)) return true;
  const tile = state.grid[tileIndex(col, row)];
  if (
    tile === 'wall' ||
    tile === 'brick' ||
    tile === 'barrel' ||
    tile === 'crush' ||
    tile === 'lava'
  ) {
    return true;
  }
  return tile === 'gate' && !state.gatesOpen;
}

export function conveyorDirectionForTile(tile: BomberTileKind): BomberDirection | null {
  if (tile === 'conveyor_u') return 'up';
  if (tile === 'conveyor_d') return 'down';
  if (tile === 'conveyor_l') return 'left';
  if (tile === 'conveyor_r') return 'right';
  return null;
}

/**
 * Bots choose again every frame from the tile they stand on. Walking on to the
 * center of that tile first keeps them from flipping back and forth on its edge.
 */
export function commitBotDirection(
  bot: { x: number; y: number; col: number; row: number },
  facing: BomberDirection,
  wanted: BomberDirection | null,
): BomberDirection | null {
  if (!wanted) return null;
  const { dx, dy } = directionDelta(facing);
  const remaining = (bot.col + 0.5 - bot.x) * dx + (bot.row + 0.5 - bot.y) * dy;
  return remaining > 0.02 ? facing : wanted;
}

export function findPairedPortal(
  state: BomberGameState,
  fromCol: number,
  fromRow: number,
): { col: number; row: number } | null {
  const fromTile = state.grid[tileIndex(fromCol, fromRow)];
  const targetTile: BomberTileKind | null =
    fromTile === 'portal_a' ? 'portal_b' : fromTile === 'portal_b' ? 'portal_a' : null;
  if (!targetTile) return null;

  let best: { col: number; row: number; dist: number } | null = null;
  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      if (c === fromCol && r === fromRow) continue;
      if (state.grid[tileIndex(c, r)] === targetTile) {
        const dist = Math.abs(c - fromCol) + Math.abs(r - fromRow);
        if (!best || dist < best.dist) best = { col: c, row: r, dist };
      }
    }
  }
  return best ? { col: best.col, row: best.row } : null;
}

export function triggerEasterEggInState(
  state: BomberGameState,
  eggId: BomberEasterEggId,
  player: BomberPlayerState | null,
  customText?: string,
): boolean {
  const spec = BOMBER_EASTER_EGG_BY_ID[eggId];
  const alreadyThisMatch = state.easterEggsTriggered.includes(eggId);
  const { newlyUnlocked } = unlockBomberEgg(eggId);

  if (!alreadyThisMatch) {
    state.easterEggsTriggered.push(eggId);
    if (player && spec) player.score += spec.bonusPoints;
  }

  pushFx(state, {
    type: 'egg',
    eggId,
    x: player?.x ?? Math.floor(BOMBER_COLS / 2) + 0.5,
    y: player?.y ?? Math.floor(BOMBER_ROWS / 2) + 0.5,
    text: customText ?? (spec ? `${spec.badgeText}: ${spec.titleVi}` : eggId),
    color: spec?.accentHex ?? '#eab308',
  });
  return !alreadyThisMatch || newlyUnlocked;
}

export function spawnEnemy(
  state: BomberGameState,
  kind: BomberEnemyKind,
  col: number,
  row: number,
): BomberEnemyState {
  const specs: Record<
    BomberEnemyKind,
    { nameVi: string; hp: number; speed: number; isBoss: boolean; shieldFront: boolean; score: number }
  > = {
    slime: { nameVi: 'Slime Đỏ', hp: 1, speed: 2.0, isBoss: false, shieldFront: false, score: 200 },
    frost_slime: { nameVi: 'Slime Băng', hp: 1, speed: 2.4, isBoss: false, shieldFront: false, score: 250 },
    ghost: { nameVi: 'Bóng Ma', hp: 1, speed: 2.2, isBoss: false, shieldFront: false, score: 320 },
    gremlin: { nameVi: 'Quỷ Đá Bom', hp: 1, speed: 2.6, isBoss: false, shieldFront: false, score: 350 },
    knight: { nameVi: 'Hiệp Sĩ Khiên', hp: 2, speed: 2.0, isBoss: false, shieldFront: true, score: 450 },
    drone: { nameVi: 'Drone Laser', hp: 1, speed: 2.8, isBoss: false, shieldFront: false, score: 420 },
    hunter: { nameVi: 'Thợ Săn AI', hp: 2, speed: 2.9, isBoss: false, shieldFront: false, score: 520 },
    bug_red: { nameVi: 'Red Bug 500', hp: 1, speed: 3.0, isBoss: false, shieldFront: false, score: 404 },
    mem_leak: { nameVi: 'Memory Leak', hp: 1, speed: 2.3, isBoss: false, shieldFront: false, score: 380 },
    boss_golem: { nameVi: 'Golem Dung Nham', hp: 6, speed: 1.85, isBoss: true, shieldFront: false, score: 2500 },
    boss_king: { nameVi: 'Vua Bom CNC', hp: 10, speed: 2.25, isBoss: true, shieldFront: false, score: 5000 },
    boss_friday: { nameVi: 'Boss Deploy Thứ 6', hp: 10, speed: 2.4, isBoss: true, shieldFront: false, score: 6404 },
  };
  const s = specs[kind];
  const dirs: BomberDirection[] = ['left', 'right', 'up', 'down'];
  const initialDir = dirs[Math.floor(nextRand(state) * dirs.length)] ?? 'left';

  const enemy: BomberEnemyState = {
    id: nextEntityId(state, 'en'),
    kind,
    nameVi: s.nameVi,
    x: col + 0.5,
    y: row + 0.5,
    col,
    row,
    facing: initialDir,
    hp: s.hp,
    maxHp: s.hp,
    speed: s.speed,
    alive: true,
    isBoss: s.isBoss,
    bossPhase: 1,
    bossActionTimer: s.isBoss ? 3.5 : 0,
    bossTelegraph: null,
    freezeTimer: 0,
    panicTimer: 0,
    shieldFront: s.shieldFront,
    moveDir: initialDir,
    aiTimer: 0.4 + nextRand(state) * 0.6,
    invulnTimer: 0,
    scoreValue: s.score,
    portalCooldown: 0,
    ...(kind === 'mem_leak' ? { splitsRemaining: 1 } : {}),
  };
  state.enemies.push(enemy);
  return enemy;
}

export function revealCrateItem(state: BomberGameState, col: number, row: number): void {
  const key = tileKey(col, row);
  delete state.crateTags[key];
  const hidden = state.hiddenItems[key];
  if (!hidden) return;
  delete state.hiddenItems[key];
  const item: BomberPowerUpItem = {
    id: nextEntityId(state, 'pu'),
    col,
    row,
    kind: hidden,
    ttl: 25,
  };
  state.visibleItems.push(item);
}

export function addBlastCell(
  state: BomberGameState,
  col: number,
  row: number,
  ownerId: string,
  kind: BomberBlastKind,
  isCenter: boolean,
  kickedThroughPortal = false,
  dirDx = 0,
  dirDy = 0,
): void {
  if (!inBounds(col, row)) return;
  const duration = kind === 'laser' ? 0.35 : 0.52;
  state.blasts.push({
    id: nextEntityId(state, 'bl'),
    col,
    row,
    timer: duration,
    maxTimer: duration,
    ownerId,
    kind,
    isCenter,
    kickedThroughPortal,
    dirDx,
    dirDy,
  });
}

export function applyPowerUpToPlayer(
  state: BomberGameState,
  player: BomberPlayerState,
  kind: BomberPowerUpKind,
): void {
  player.powerupsCollected += 1;
  player.score += 120;

  switch (kind) {
    case 'bomb':
      player.bombsMax = Math.min(8, player.bombsMax + 1);
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: '+1 BOM', color: '#38bdf8' });
      break;
    case 'flame':
      player.flameRange = Math.min(8, player.flameRange + 1);
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: '+1 LỬA', color: '#f97316' });
      break;
    case 'speed':
      player.speed = Math.min(6.4, Number((player.speed + 0.45).toFixed(2)));
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: '+TỐC ĐỘ', color: '#22d3ee' });
      break;
    case 'shield':
      player.hasShield = true;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'KHIÊN BẢO VỆ', color: '#10b981' });
      break;
    case 'kick':
      player.hasKick = true;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'GIÀY ĐÁ BOM', color: '#a855f7' });
      break;
    case 'throw':
      player.hasThrow = true;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'GĂNG NÉM BOM', color: '#ec4899' });
      break;
    case 'remote':
      player.hasRemote = true;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'KÍCH NỔ TỪ XA', color: '#eab308' });
      break;
    case 'pierce':
      player.hasPierce = true;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'BOM XUYÊN GẠCH', color: '#e11d48' });
      break;
    case 'ice_bomb':
      player.hasIceBomb = true;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'BOM BĂNG', color: '#38bdf8' });
      break;
    case 'star':
      player.invulnTimer = Math.max(player.invulnTimer, 6.0);
      player.score += 500;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'BẤT TỬ 6s!', color: '#facc15' });
      break;
    case 'skull': {
      const curses: BomberSkullCurse[] = ['slow', 'reverse', 'auto_bomb', 'no_bomb'];
      player.skullCurse = curses[Math.floor(nextRand(state) * curses.length)] ?? 'slow';
      player.skullTimer = 8.0;
      pushFx(state, { type: 'pickup', x: player.x, y: player.y, text: 'NGUYỀN SỌ!', color: '#a855f7' });
      break;
    }
    case 'bug_shard':
      state.bugShardsFound += 1;
      recordBugShardFound(1);
      player.score += 404;
      pushFx(state, { type: 'shard', x: player.x, y: player.y, text: 'MẢNH BUG 404!', color: '#10b981' });
      break;
    case 'phin_coffee':
      player.caffeineTimer = 8.0;
      triggerEasterEggInState(state, 'phin_coffee_rush', player, 'PHIN CÀ PHÊ RUSH!');
      break;
    case 'rubber_duck':
      player.duckFamiliar = true;
      triggerEasterEggInState(state, 'rubber_duck', player, 'VỊT CAO SU HỘ MỆNH!');
      break;
    case 'kitten_bomb':
      player.nextBombKitten = true;
      triggerEasterEggInState(state, 'exploding_kitten_bomb', player, 'BOM MÈO NỔ SẴN SÀNG!');
      break;
    case 'uno_reverse':
      for (const e of state.enemies) {
        if (e.alive) e.panicTimer = 6.0;
      }
      pushFx(state, { type: 'uno_panic', x: player.x, y: player.y, text: 'UNO REVERSE! QUÁI BỎ CHẠY!', color: '#e11d48' });
      triggerEasterEggInState(state, 'uno_reverse_panic', player);
      break;
    case 'monopoly_box':
      player.hasShield = true;
      pushFx(state, { type: 'monopoly_jackpot', x: player.x, y: player.y, text: 'QUA Ô BẮT ĐẦU +200K!', color: '#10b981' });
      triggerEasterEggInState(state, 'monopoly_jackpot', player);
      break;
    case 'gunny_chicken':
      player.hasThrow = true;
      player.nextThrowChicken = true;
      pushFx(state, { type: 'chicken_toss', x: player.x, y: player.y, text: 'PHÁO GÀ GUNNY II!', color: '#0284c7' });
      triggerEasterEggInState(state, 'gunny_chicken_toss', player);
      break;
  }
}
