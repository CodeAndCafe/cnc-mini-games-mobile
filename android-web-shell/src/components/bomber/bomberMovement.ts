import {
  conveyorDirectionForTile,
  damagePlayer,
  detonateBomb,
  findPairedPortal,
  isSolidTileForBomb,
  isSolidTileForPlayer,
  nextEntityId,
  pushFx,
  spawnEnemy,
  triggerEasterEggInState,
  triggerMineAt,
} from './bomberCombat';
import { commitBotDirection } from './bomberGridHelpers';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  directionDelta,
  oppositeDirection,
  tileIndex,
  tileKey,
  type BomberBombKind,
  type BomberBombState,
  type BomberDirection,
  type BomberEnemyKind,
  type BomberGameState,
  type BomberPlayerState,
} from './bomberTypes';

function buildSpiralCrushCells(): Array<{ col: number; row: number }> {
  const cells: Array<{ col: number; row: number }> = [];
  let left = 1;
  let right = BOMBER_COLS - 2;
  let top = 1;
  let bottom = BOMBER_ROWS - 2;
  while (left <= right && top <= bottom) {
    for (let c = left; c <= right; c += 1) cells.push({ col: c, row: top });
    top += 1;
    for (let r = top; r <= bottom; r += 1) cells.push({ col: right, row: r });
    right -= 1;
    if (top <= bottom) {
      for (let c = right; c >= left; c -= 1) cells.push({ col: c, row: bottom });
      bottom -= 1;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r -= 1) cells.push({ col: left, row: r });
      left += 1;
    }
  }
  return cells;
}

const SPIRAL_CRUSH_ORDER = buildSpiralCrushCells();

export function plantBombForPlayer(
  state: BomberGameState,
  player: BomberPlayerState,
): BomberBombState | null {
  if (!player.alive || player.skullCurse === 'no_bomb') return null;
  if (player.bombsPlaced >= player.bombsMax) return null;
  const occupied = state.bombs.some((b) => !b.thrown && b.col === player.col && b.row === player.row);
  if (occupied) return null;

  let kind: BomberBombKind = 'normal';
  if (player.nextBombKitten) {
    kind = 'kitten';
    player.nextBombKitten = false;
  } else if (player.hasRemote) {
    kind = 'remote';
  } else if (player.hasIceBomb) {
    kind = 'ice';
  } else if (player.hasPierce) {
    kind = 'pierce';
  }

  const maxFuse = kind === 'remote' ? 8.5 : 2.35;
  const bomb: BomberBombState = {
    id: nextEntityId(state, 'bm'),
    ownerId: player.id,
    col: player.col,
    row: player.row,
    x: player.col + 0.5,
    y: player.row + 0.5,
    fuse: maxFuse,
    maxFuse,
    range: player.flameRange,
    kind,
    sliding: null,
    thrown: null,
    portalCooldown: 0,
    passableByOwner: true,
  };
  state.bombs.push(bomb);
  player.bombsPlaced += 1;
  pushFx(state, { type: 'plant', x: bomb.x, y: bomb.y });
  return bomb;
}

export function throwBombForPlayer(state: BomberGameState, player: BomberPlayerState): boolean {
  if (!player.alive) return false;
  if (!player.hasThrow && !player.nextThrowChicken) return false;

  const { dx, dy } = directionDelta(player.facing);
  let bomb =
    state.bombs.find((b) => !b.thrown && b.col === player.col && b.row === player.row) ??
    state.bombs.find((b) => !b.thrown && b.col === player.col + dx && b.row === player.row + dy) ??
    null;

  if (!bomb) bomb = plantBombForPlayer(state, player);
  if (!bomb) return false;

  let destCol = Math.max(1, Math.min(BOMBER_COLS - 2, bomb.col + dx * 3));
  let destRow = Math.max(1, Math.min(BOMBER_ROWS - 2, bomb.row + dy * 3));
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (!isSolidTileForBomb(state, destCol, destRow)) break;
    destCol = Math.max(1, Math.min(BOMBER_COLS - 2, destCol + dx));
    destRow = Math.max(1, Math.min(BOMBER_ROWS - 2, destRow + dy));
  }
  if (isSolidTileForBomb(state, destCol, destRow)) {
    destCol = player.col;
    destRow = player.row;
  }

  const isChicken = Boolean(
    player.nextThrowChicken || !state.easterEggsTriggered.includes('gunny_chicken_toss'),
  );
  player.nextThrowChicken = false;
  bomb.sliding = null;
  bomb.thrown = {
    fromX: bomb.x,
    fromY: bomb.y,
    toX: destCol + 0.5,
    toY: destRow + 0.5,
    progress: 0,
    duration: 0.35,
    isChicken,
  };
  pushFx(state, {
    type: isChicken ? 'chicken_toss' : 'throw',
    x: bomb.x,
    y: bomb.y,
    text: isChicken ? 'PHÁO GÀ BAY CẦU VỒNG!' : 'NÉM BOM!',
    color: '#0284c7',
  });
  if (isChicken) triggerEasterEggInState(state, 'gunny_chicken_toss', player);
  return true;
}

export function detonateRemoteForPlayer(state: BomberGameState, player: BomberPlayerState): boolean {
  if (!player.alive || !player.hasRemote) return false;
  const target =
    state.bombs.find((b) => b.ownerId === player.id && b.kind === 'remote' && !b.thrown) ??
    state.bombs.find((b) => b.ownerId === player.id && !b.thrown);
  if (!target) return false;
  detonateBomb(state, target.id);
  return true;
}

function onPlayerEnteredTile(
  state: BomberGameState,
  player: BomberPlayerState,
  col: number,
  row: number,
): void {
  player.lastTileKey = tileKey(col, row);
  const tile = state.grid[tileIndex(col, row)];

  if (tile === 'switch') {
    state.gatesOpen = !state.gatesOpen;
    pushFx(state, {
      type: 'switch',
      x: col + 0.5,
      y: row + 0.5,
      text: state.gatesOpen ? 'CÔNG TẮC: MỞ CỔNG!' : 'CÔNG TẮC: ĐÓNG CỔNG!',
      color: '#22d3ee',
    });
  } else if (tile === 'mine') {
    triggerMineAt(state, col, row);
  } else if ((tile === 'portal_a' || tile === 'portal_b') && player.portalCooldown <= 0) {
    const dest = findPairedPortal(state, col, row);
    if (dest) {
      player.col = dest.col;
      player.row = dest.row;
      player.x = dest.col + 0.5;
      player.y = dest.row + 0.5;
      player.portalCooldown = 0.7;
      pushFx(state, { type: 'portal', x: player.x, y: player.y, text: 'DỊCH CHUYỂN!', color: '#c084fc' });
    }
  }
}

export function movePlayer(
  state: BomberGameState,
  player: BomberPlayerState,
  rawDir: BomberDirection | null,
  dt: number,
): boolean {
  let effectiveDir = rawDir;
  if (effectiveDir && player.skullCurse === 'reverse') {
    effectiveDir = oppositeDirection(effectiveDir);
  }
  if (player.isBot) effectiveDir = commitBotDirection(player, player.facing, effectiveDir);

  const curTile = state.grid[tileIndex(player.col, player.row)];
  if (curTile === 'ice') {
    if (effectiveDir) player.slideDir = effectiveDir;
    else if (player.slideDir) effectiveDir = player.slideDir;
  } else {
    player.slideDir = null;
  }

  const convDir = conveyorDirectionForTile(curTile);
  let moved = false;

  const applyMotion = (dir: BomberDirection, speed: number): boolean => {
    const { dx, dy } = directionDelta(dir);
    const step = speed * dt;
    let nx = player.x + dx * step;
    let ny = player.y + dy * step;

    const centerX = player.col + 0.5;
    const centerY = player.row + 0.5;
    if (dx !== 0) {
      const diffY = centerY - ny;
      if (Math.abs(diffY) <= 0.38) ny += Math.sign(diffY) * Math.min(Math.abs(diffY), step * 1.35);
    } else if (dy !== 0) {
      const diffX = centerX - nx;
      if (Math.abs(diffX) <= 0.38) nx += Math.sign(diffX) * Math.min(Math.abs(diffX), step * 1.35);
    }

    const probeCol = Math.floor(nx + dx * 0.34);
    const probeRow = Math.floor(ny + dy * 0.34);

    if (probeCol !== player.col || probeRow !== player.row) {
      if (isSolidTileForPlayer(state, probeCol, probeRow, dir)) {
        player.slideDir = null;
        // Stop at the wall face. Never pull the player back, which would jitter.
        if (dx > 0) nx = Math.max(player.x, player.col + 0.65);
        if (dx < 0) nx = Math.min(player.x, player.col + 0.35);
        if (dy > 0) ny = Math.max(player.y, player.row + 0.65);
        if (dy < 0) ny = Math.min(player.y, player.row + 0.35);
        player.x = nx;
        player.y = ny;
        return false;
      }
      const bomb = state.bombs.find((b) => !b.thrown && b.col === probeCol && b.row === probeRow);
      if (bomb) {
        if (player.hasKick && !bomb.sliding) {
          bomb.sliding = {
            dx,
            dy,
            speed: 7.8,
            kickedBy: player.id,
            kickedThroughPortal: false,
          };
          bomb.passableByOwner = false;
          pushFx(state, { type: 'kick', x: bomb.x, y: bomb.y, text: 'ĐÁ BOM!', color: '#a855f7' });
        }
        player.slideDir = null;
        return false;
      }
    }

    player.x = Math.max(0.5, Math.min(BOMBER_COLS - 0.5, nx));
    player.y = Math.max(0.5, Math.min(BOMBER_ROWS - 0.5, ny));
    const nextCol = Math.floor(player.x);
    const nextRow = Math.floor(player.y);

    if (nextCol !== player.col || nextRow !== player.row) {
      if (state.grid[tileIndex(player.col, player.row)] === 'cracked') {
        state.grid[tileIndex(player.col, player.row)] = 'lava';
      }
      for (const b of state.bombs) {
        if (b.ownerId === player.id && b.col === player.col && b.row === player.row) {
          b.passableByOwner = false;
        }
      }
      player.col = nextCol;
      player.row = nextRow;
      onPlayerEnteredTile(state, player, nextCol, nextRow);
    }
    return true;
  };

  if (effectiveDir) {
    // Belts push without turning: only walking changes where the player faces.
    player.facing = effectiveDir;
    let effSpeed = player.speed;
    if (player.caffeineTimer > 0) effSpeed *= 1.45;
    if (player.skullCurse === 'slow') effSpeed *= 0.55;
    if (curTile === 'ice') effSpeed *= 1.25;
    moved = applyMotion(effectiveDir, effSpeed) || moved;
  }
  if (convDir) moved = applyMotion(convDir, 2.35) || moved;
  return moved;
}

export function stepBombs(state: BomberGameState, dt: number): void {
  const readyIds: string[] = [];

  for (const bomb of state.bombs) {
    if (bomb.portalCooldown > 0) bomb.portalCooldown = Math.max(0, bomb.portalCooldown - dt);

    if (bomb.thrown) {
      bomb.thrown.progress = Math.min(1, bomb.thrown.progress + dt / bomb.thrown.duration);
      const t = bomb.thrown.progress;
      bomb.x = bomb.thrown.fromX + (bomb.thrown.toX - bomb.thrown.fromX) * t;
      bomb.y = bomb.thrown.fromY + (bomb.thrown.toY - bomb.thrown.fromY) * t;
      bomb.col = Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(bomb.x)));
      bomb.row = Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(bomb.y)));
      if (bomb.thrown.progress >= 1) {
        bomb.x = bomb.col + 0.5;
        bomb.y = bomb.row + 0.5;
        bomb.thrown = null;
        bomb.passableByOwner = false;
      }
      continue;
    }

    const underTile = state.grid[tileIndex(bomb.col, bomb.row)];
    const convDir = conveyorDirectionForTile(underTile);
    if (!bomb.sliding && convDir) {
      const d = directionDelta(convDir);
      bomb.sliding = {
        dx: d.dx,
        dy: d.dy,
        speed: 3.4,
        kickedBy: bomb.ownerId,
        kickedThroughPortal: Boolean(bomb.kickedThroughPortal),
      };
    }

    if (bomb.sliding) {
      const step = bomb.sliding.speed * (underTile === 'ice' ? 1.35 : 1.0) * dt;
      const nx = bomb.x + bomb.sliding.dx * step;
      const ny = bomb.y + bomb.sliding.dy * step;
      const nextCol = Math.floor(nx + bomb.sliding.dx * 0.42);
      const nextRow = Math.floor(ny + bomb.sliding.dy * 0.42);

      const hitOther = state.bombs.some(
        (other) => other.id !== bomb.id && !other.thrown && other.col === nextCol && other.row === nextRow,
      );
      const hitEnemy = state.enemies.some((e) => e.alive && Math.hypot(e.x - nx, e.y - ny) < 0.55);

      if (
        (nextCol !== bomb.col || nextRow !== bomb.row) &&
        (isSolidTileForBomb(state, nextCol, nextRow) || hitOther || hitEnemy)
      ) {
        bomb.x = bomb.col + 0.5;
        bomb.y = bomb.row + 0.5;
        bomb.sliding = null;
      } else {
        bomb.x = nx;
        bomb.y = ny;
        const curCol = Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(bomb.x)));
        const curRow = Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(bomb.y)));
        if (curCol !== bomb.col || curRow !== bomb.row) {
          bomb.col = curCol;
          bomb.row = curRow;
          const tileNow = state.grid[tileIndex(curCol, curRow)];
          if ((tileNow === 'portal_a' || tileNow === 'portal_b') && bomb.portalCooldown <= 0) {
            const dest = findPairedPortal(state, curCol, curRow);
            if (dest) {
              bomb.col = dest.col;
              bomb.row = dest.row;
              bomb.x = dest.col + 0.5;
              bomb.y = dest.row + 0.5;
              bomb.portalCooldown = 0.45;
              bomb.kickedThroughPortal = true;
              bomb.sliding.kickedThroughPortal = true;
              pushFx(state, { type: 'portal', x: bomb.x, y: bomb.y, text: 'BOM XUYÊN CỔNG!', color: '#c084fc' });
            }
          }
        }
      }
    }

    bomb.fuse -= dt;
    if (bomb.fuse <= 0) readyIds.push(bomb.id);
  }

  for (const id of readyIds) detonateBomb(state, id);
}

export function stepSuddenDeath(state: BomberGameState, dt: number): void {
  const timeLeft = state.timeLimitSec - state.elapsedSec;
  if (!state.suddenDeathStarted && state.mode !== 'campaign' && timeLeft <= 45) {
    state.suddenDeathStarted = true;
    pushFx(state, { type: 'sudden_death', text: 'SUDDEN DEATH! TƯỜNG ÉP CO VÒNG!', color: '#e11d48' });
  }
  if (!state.suddenDeathStarted) return;

  state.suddenDeathTimer += dt;
  while (state.suddenDeathTimer >= 0.65 && state.suddenDeathStep < SPIRAL_CRUSH_ORDER.length - 6) {
    state.suddenDeathTimer -= 0.65;
    const cell = SPIRAL_CRUSH_ORDER[state.suddenDeathStep];
    state.suddenDeathStep += 1;
    if (!cell) break;
    state.grid[tileIndex(cell.col, cell.row)] = 'crush';
    for (const p of state.players) {
      if (p.alive && p.col === cell.col && p.row === cell.row) {
        p.hasShield = false;
        p.duckFamiliar = false;
        p.invulnTimer = 0;
        p.hp = 1;
        damagePlayer(state, p, 'env_crush', false);
      }
    }
  }
}

export function spawnNextSurvivalWave(state: BomberGameState): void {
  state.survivalWave += 1;
  const hero = state.players[0];
  if (hero) hero.score += state.survivalWave * 400;
  const waveKinds: BomberEnemyKind[] = ['slime', 'frost_slime', 'ghost', 'gremlin', 'knight', 'drone', 'bug_red'];
  const count = Math.min(7, 3 + state.survivalWave);
  const anchors = [
    { col: 13, row: 1 },
    { col: 13, row: 9 },
    { col: 1, row: 9 },
    { col: 7, row: 5 },
    { col: 11, row: 3 },
    { col: 11, row: 7 },
    { col: 5, row: 9 },
  ];
  for (let i = 0; i < count; i += 1) {
    const a = anchors[i % anchors.length];
    spawnEnemy(state, waveKinds[(state.survivalWave + i) % waveKinds.length], a.col, a.row);
  }
  pushFx(state, { type: 'boss_warn', text: `ĐỢT SINH TỒN #${state.survivalWave}!`, color: '#22d3ee' });
}
