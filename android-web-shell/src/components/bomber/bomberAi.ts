import {
  addBlastCell,
  applyBlastDamageNow,
  damagePlayer,
  findPairedPortal,
  isSolidTileForEnemy,
  isSolidTileForPlayer,
  isTileHardSolid,
  nextRand,
  pushFx,
} from './bomberCombat';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  directionDelta,
  inBounds,
  tileIndex,
  type BomberAiDifficulty,
  type BomberDirection,
  type BomberEnemyState,
  type BomberGameState,
  type BomberInputState,
  type BomberPlayerState,
} from './bomberTypes';

const ALL_DIRS: readonly BomberDirection[] = ['up', 'down', 'left', 'right'];

export function buildDangerMap(state: BomberGameState): Uint8Array {
  const danger = new Uint8Array(BOMBER_COLS * BOMBER_ROWS);

  for (const bl of state.blasts) {
    if (inBounds(bl.col, bl.row)) {
      danger[tileIndex(bl.col, bl.row)] = 2;
    }
  }

  for (const b of state.bombs) {
    if (b.thrown) {
      const tc = Math.floor(b.thrown.toX);
      const tr = Math.floor(b.thrown.toY);
      if (inBounds(tc, tr)) danger[tileIndex(tc, tr)] = 2;
      continue;
    }
    const markCross = (cc: number, rr: number, range: number) => {
      if (inBounds(cc, rr)) danger[tileIndex(cc, rr)] = 2;
      for (const dir of ALL_DIRS) {
        const { dx, dy } = directionDelta(dir);
        for (let s = 1; s <= range; s += 1) {
          const nc = cc + dx * s;
          const nr = rr + dy * s;
          if (!inBounds(nc, nr)) break;
          const t = state.grid[tileIndex(nc, nr)];
          if (isTileHardSolid(t) || (t === 'gate' && !state.gatesOpen)) break;
          danger[tileIndex(nc, nr)] = 2;
          if ((t === 'brick' || t === 'barrel') && b.kind !== 'pierce') break;
        }
      }
    };
    markCross(b.col, b.row, b.range);
    if (b.sliding) {
      for (let s = 1; s <= 4; s += 1) {
        const sc = b.col + b.sliding.dx * s;
        const sr = b.row + b.sliding.dy * s;
        if (!inBounds(sc, sr) || isTileHardSolid(state.grid[tileIndex(sc, sr)])) break;
        danger[tileIndex(sc, sr)] = Math.max(danger[tileIndex(sc, sr)], 1);
      }
    }
  }

  for (let r = 0; r < BOMBER_ROWS; r += 1) {
    for (let c = 0; c < BOMBER_COLS; c += 1) {
      const t = state.grid[tileIndex(c, r)];
      if (t === 'lava' || t === 'mine') {
        danger[tileIndex(c, r)] = 2;
      } else if (t === 'lava_vent' && (state.lavaTelegraph || state.lavaActive)) {
        danger[tileIndex(c, r)] = 2;
        for (const d of ALL_DIRS) {
          const { dx, dy } = directionDelta(d);
          if (inBounds(c + dx, r + dy)) danger[tileIndex(c + dx, r + dy)] = 2;
        }
      } else if ((t === 'laser_h' || t === 'laser_v') && (state.laserTelegraph || state.laserActive)) {
        const dirs =
          t === 'laser_h'
            ? [
                { dx: 1, dy: 0 },
                { dx: -1, dy: 0 },
              ]
            : [
                { dx: 0, dy: 1 },
                { dx: 0, dy: -1 },
              ];
        danger[tileIndex(c, r)] = 2;
        for (const d of dirs) {
          for (let s = 1; s < BOMBER_COLS; s += 1) {
            const nc = c + d.dx * s;
            const nr = r + d.dy * s;
            if (!inBounds(nc, nr)) break;
            const nt = state.grid[tileIndex(nc, nr)];
            if (isTileHardSolid(nt) || (nt === 'gate' && !state.gatesOpen)) break;
            danger[tileIndex(nc, nr)] = 2;
            if (nt === 'brick' || nt === 'barrel') break;
          }
        }
      }
    }
  }

  for (const e of state.enemies) {
    if (!e.alive || !e.bossTelegraph) continue;
    for (const cell of e.bossTelegraph.cells) {
      if (inBounds(cell.col, cell.row)) {
        danger[tileIndex(cell.col, cell.row)] = 2;
      }
    }
  }

  return danger;
}

function hasBlockingBombAt(state: BomberGameState, col: number, row: number): boolean {
  return state.bombs.some((b) => !b.thrown && b.col === col && b.row === row);
}

function findPathDirectionToPredicate(
  state: BomberGameState,
  startCol: number,
  startRow: number,
  maxDepth: number,
  avoidDanger: Uint8Array | null,
  goal: (col: number, row: number) => boolean,
): BomberDirection | null {
  interface Node {
    col: number;
    row: number;
    firstDir: BomberDirection;
    depth: number;
  }
  const visited = new Uint8Array(BOMBER_COLS * BOMBER_ROWS);
  visited[tileIndex(startCol, startRow)] = 1;
  const queue: Node[] = [];

  for (const dir of ALL_DIRS) {
    const { dx, dy } = directionDelta(dir);
    const nc = startCol + dx;
    const nr = startRow + dy;
    if (isSolidTileForPlayer(state, nc, nr, dir) || hasBlockingBombAt(state, nc, nr)) continue;
    if (avoidDanger && avoidDanger[tileIndex(nc, nr)] >= 2) continue;
    if (goal(nc, nr)) return dir;
    visited[tileIndex(nc, nr)] = 1;
    queue.push({ col: nc, row: nr, firstDir: dir, depth: 1 });
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= maxDepth) continue;
    for (const dir of ALL_DIRS) {
      const { dx, dy } = directionDelta(dir);
      const nc = cur.col + dx;
      const nr = cur.row + dy;
      if (!inBounds(nc, nr)) continue;
      const idx = tileIndex(nc, nr);
      if (visited[idx]) continue;
      if (isSolidTileForPlayer(state, nc, nr, dir) || hasBlockingBombAt(state, nc, nr)) continue;
      if (avoidDanger && avoidDanger[idx] >= 2) continue;
      if (goal(nc, nr)) return cur.firstDir;
      visited[idx] = 1;
      queue.push({ col: nc, row: nr, firstDir: cur.firstDir, depth: cur.depth + 1 });
    }
  }
  return null;
}

function canEscapeIfPlantHere(
  state: BomberGameState,
  bot: BomberPlayerState,
  baseDanger: Uint8Array,
): boolean {
  const simDanger = new Uint8Array(baseDanger);
  simDanger[tileIndex(bot.col, bot.row)] = 2;
  for (const dir of ALL_DIRS) {
    const { dx, dy } = directionDelta(dir);
    for (let s = 1; s <= bot.flameRange; s += 1) {
      const nc = bot.col + dx * s;
      const nr = bot.row + dy * s;
      if (!inBounds(nc, nr)) break;
      const t = state.grid[tileIndex(nc, nr)];
      if (isTileHardSolid(t) || (t === 'gate' && !state.gatesOpen)) break;
      simDanger[tileIndex(nc, nr)] = 2;
      if ((t === 'brick' || t === 'barrel') && !bot.hasPierce) break;
    }
  }
  // BFS allowing stepping through our own freshly-planted cross to reach a safe tile
  const escape = findPathDirectionToPredicate(
    state,
    bot.col,
    bot.row,
    6,
    null,
    (c, r) => simDanger[tileIndex(c, r)] === 0,
  );
  return escape !== null;
}

export function computeBotInput(
  state: BomberGameState,
  bot: BomberPlayerState,
  difficulty: BomberAiDifficulty,
): BomberInputState {
  const empty: BomberInputState = {
    moveDir: null,
    plantBomb: false,
    detonateRemote: false,
    throwBomb: false,
  };
  if (!bot.alive) return empty;

  const danger = buildDangerMap(state);
  const myDanger = danger[tileIndex(bot.col, bot.row)];

  // 1. Escape danger immediately
  if (myDanger > 0) {
    const safeDir = findPathDirectionToPredicate(
      state,
      bot.col,
      bot.row,
      difficulty === 'easy' ? 4 : 8,
      null,
      (c, r) => danger[tileIndex(c, r)] === 0,
    );
    return { ...empty, moveDir: safeDir };
  }

  // 2. Detonate remote bomb when a foe is within blast range and bot is safe
  if (bot.hasRemote) {
    const myRemote = state.bombs.find((b) => b.ownerId === bot.id && b.kind === 'remote');
    if (myRemote) {
      const foeInRange = state.players.some(
        (p) =>
          p.alive &&
          p.id !== bot.id &&
          ((p.col === myRemote.col && Math.abs(p.row - myRemote.row) <= myRemote.range) ||
            (p.row === myRemote.row && Math.abs(p.col - myRemote.col) <= myRemote.range)),
      );
      if (foeInRange) {
        return { ...empty, detonateRemote: true };
      }
    }
  }

  // 3. Opportunistic safe bomb plant near opponent, enemy, or crate/barrel
  const canPlant = bot.bombsPlaced < bot.bombsMax && bot.skullCurse !== 'no_bomb';
  if (canPlant) {
    const adjacentTarget = ALL_DIRS.some((dir) => {
      const { dx, dy } = directionDelta(dir);
      const nc = bot.col + dx;
      const nr = bot.row + dy;
      if (!inBounds(nc, nr)) return false;
      const t = state.grid[tileIndex(nc, nr)];
      if (t === 'brick' || t === 'barrel') return true;
      return state.players.some(
        (p) =>
          p.alive &&
          p.id !== bot.id &&
          Math.abs(p.col - bot.col) + Math.abs(p.row - bot.row) <= Math.min(3, bot.flameRange),
      );
    });
    const plantChance = difficulty === 'hard' ? 0.92 : difficulty === 'medium' ? 0.65 : 0.35;
    if (adjacentTarget && canEscapeIfPlantHere(state, bot, danger) && nextRand(state) < plantChance) {
      return { ...empty, plantBomb: true };
    }
  }

  // 4. Seek nearest safe power-up
  const searchDepth = difficulty === 'hard' ? 11 : difficulty === 'medium' ? 8 : 5;
  if (state.visibleItems.length > 0) {
    const itemDir = findPathDirectionToPredicate(
      state,
      bot.col,
      bot.row,
      searchDepth,
      danger,
      (c, r) => state.visibleItems.some((it) => it.col === c && it.row === r && it.kind !== 'skull'),
    );
    if (itemDir) return { ...empty, moveDir: itemDir };
  }

  // 5. Hunt opponent player or destructible crate
  const huntDir = findPathDirectionToPredicate(
    state,
    bot.col,
    bot.row,
    searchDepth,
    danger,
    (c, r) =>
      state.players.some(
        (p) => p.alive && p.id !== bot.id && Math.abs(p.col - c) + Math.abs(p.row - r) <= 1,
      ) ||
      ALL_DIRS.some((d) => {
        const { dx, dy } = directionDelta(d);
        const tc = c + dx;
        const tr = r + dy;
        if (!inBounds(tc, tr)) return false;
        const tile = state.grid[tileIndex(tc, tr)];
        return tile === 'brick' || tile === 'barrel';
      }),
  );
  if (huntDir) return { ...empty, moveDir: huntDir };

  // 6. Safe patrol
  const safeMoves = ALL_DIRS.filter((dir) => {
    const { dx, dy } = directionDelta(dir);
    const nc = bot.col + dx;
    const nr = bot.row + dy;
    return (
      !isSolidTileForPlayer(state, nc, nr, dir) &&
      !hasBlockingBombAt(state, nc, nr) &&
      danger[tileIndex(nc, nr)] === 0
    );
  });
  if (safeMoves.length > 0) {
    const chosen = safeMoves.includes(bot.facing)
      ? bot.facing
      : safeMoves[Math.floor(nextRand(state) * safeMoves.length)];
    return { ...empty, moveDir: chosen };
  }
  return empty;
}

function stepBossSkills(state: BomberGameState, boss: BomberEnemyState, dt: number): void {
  if (boss.bossTelegraph) {
    boss.bossTelegraph.remaining -= dt;
    if (boss.bossTelegraph.remaining <= 0) {
      const cells = boss.bossTelegraph.cells;
      const blastKind =
        boss.bossTelegraph.kind === 'outage_cross'
          ? 'laser'
          : boss.bossTelegraph.kind === 'portal_barrage'
            ? 'rainbow'
            : 'lava';
      for (const cell of cells) {
        if (inBounds(cell.col, cell.row) && !isTileHardSolid(state.grid[tileIndex(cell.col, cell.row)])) {
          addBlastCell(state, cell.col, cell.row, boss.id, blastKind, true);
        }
      }
      boss.bossTelegraph = null;
      applyBlastDamageNow(state);
    }
    return;
  }

  boss.bossActionTimer -= dt;
  if (boss.bossActionTimer > 0) return;

  const target = state.players.find((p) => p.alive);
  const cells: Array<{ col: number; row: number }> = [];
  let kind: 'flame_slam' | 'portal_barrage' | 'outage_cross' = 'flame_slam';

  if (boss.kind === 'boss_golem') {
    kind = 'flame_slam';
    const radius = boss.bossPhase >= 2 ? 2 : 1;
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (Math.abs(dc) + Math.abs(dr) <= radius + 1) {
          const nc = boss.col + dc;
          const nr = boss.row + dr;
          if (inBounds(nc, nr) && !isTileHardSolid(state.grid[tileIndex(nc, nr)])) {
            cells.push({ col: nc, row: nr });
          }
        }
      }
    }
    boss.bossActionTimer = boss.bossPhase >= 2 ? 3.2 : 4.2;
  } else if (boss.kind === 'boss_king') {
    kind = boss.bossPhase >= 2 ? 'portal_barrage' : 'flame_slam';
    if (target) {
      for (let s = -2; s <= 2; s += 1) {
        if (inBounds(target.col + s, target.row)) cells.push({ col: target.col + s, row: target.row });
        if (inBounds(target.col, target.row + s)) cells.push({ col: target.col, row: target.row + s });
      }
    }
    boss.bossActionTimer = boss.bossPhase >= 3 ? 2.6 : 3.5;
  } else {
    kind = 'outage_cross';
    if (target) {
      for (let c = 1; c < BOMBER_COLS - 1; c += 2) {
        cells.push({ col: c, row: target.row });
      }
      for (let r = 1; r < BOMBER_ROWS - 1; r += 2) {
        cells.push({ col: target.col, row: r });
      }
    }
    boss.bossActionTimer = boss.bossPhase >= 3 ? 2.5 : 3.4;
  }

  boss.bossTelegraph = {
    kind,
    cells,
    remaining: 1.25,
    maxDuration: 1.25,
  };
  pushFx(state, {
    type: 'boss_warn',
    x: boss.x,
    y: boss.y,
    text: `${boss.nameVi} TỤ LỰC!`,
    color: '#e11d48',
  });
}

export function stepEnemies(state: BomberGameState, dt: number): void {
  const livingPlayer = state.players.find((p) => p.alive) ?? null;

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    if (enemy.invulnTimer > 0) enemy.invulnTimer = Math.max(0, enemy.invulnTimer - dt);
    if (enemy.portalCooldown > 0) enemy.portalCooldown = Math.max(0, enemy.portalCooldown - dt);
    if (enemy.panicTimer > 0) enemy.panicTimer = Math.max(0, enemy.panicTimer - dt);
    if (enemy.freezeTimer > 0) {
      enemy.freezeTimer = Math.max(0, enemy.freezeTimer - dt);
      continue;
    }

    if (enemy.isBoss) {
      stepBossSkills(state, enemy, dt);
    }

    // Gremlin kicks nearby bombs!
    if (enemy.kind === 'gremlin') {
      for (const b of state.bombs) {
        if (b.thrown || b.sliding) continue;
        if (Math.hypot(b.x - enemy.x, b.y - enemy.y) < 1.05) {
          const d = directionDelta(enemy.moveDir);
          b.sliding = {
            dx: d.dx,
            dy: d.dy,
            speed: 6.8,
            kickedBy: enemy.id,
            kickedThroughPortal: false,
          };
          pushFx(state, { type: 'kick', x: b.x, y: b.y, text: 'QUỶ ĐÁ BOM!', color: '#f97316' });
        }
      }
    }

    enemy.aiTimer -= dt;
    const chooseDir = (): BomberDirection | null => {
      const valid = ALL_DIRS.filter((dir) => {
        const { dx, dy } = directionDelta(dir);
        const nc = enemy.col + dx;
        const nr = enemy.row + dy;
        if (isSolidTileForEnemy(state, enemy, nc, nr)) return false;
        if (hasBlockingBombAt(state, nc, nr) && enemy.kind !== 'gremlin') return false;
        return true;
      });
      if (valid.length === 0) return null;

      if (livingPlayer && enemy.panicTimer > 0) {
        // UNO Reverse panic: flee away from player!
        return valid.reduce((best, dir) => {
          const bD = directionDelta(best);
          const cD = directionDelta(dir);
          const bestDist = Math.hypot(enemy.col + bD.dx - livingPlayer.col, enemy.row + bD.dy - livingPlayer.row);
          const curDist = Math.hypot(enemy.col + cD.dx - livingPlayer.col, enemy.row + cD.dy - livingPlayer.row);
          return curDist > bestDist ? dir : best;
        }, valid[0]);
      }

      if (
        livingPlayer &&
        (enemy.kind === 'hunter' || enemy.kind === 'knight' || enemy.kind === 'ghost' || enemy.isBoss)
      ) {
        if (nextRand(state) < 0.72) {
          return valid.reduce((best, dir) => {
            const bD = directionDelta(best);
            const cD = directionDelta(dir);
            const bestDist = Math.hypot(enemy.col + bD.dx - livingPlayer.col, enemy.row + bD.dy - livingPlayer.row);
            const curDist = Math.hypot(enemy.col + cD.dx - livingPlayer.col, enemy.row + cD.dy - livingPlayer.row);
            return curDist < bestDist ? dir : best;
          }, valid[0]);
        }
      }

      if (valid.includes(enemy.moveDir) && nextRand(state) < 0.55) {
        return enemy.moveDir;
      }
      return valid[Math.floor(nextRand(state) * valid.length)] ?? valid[0];
    };

    if (enemy.aiTimer <= 0) {
      enemy.moveDir = chooseDir() ?? enemy.moveDir;
      enemy.facing = enemy.moveDir;
      enemy.aiTimer = enemy.panicTimer > 0 ? 0.32 : 0.65 + nextRand(state) * 0.65;
    }

    const { dx, dy } = directionDelta(enemy.moveDir);
    const speedMult = enemy.panicTimer > 0 ? 1.25 : 1.0;
    const step = enemy.speed * speedMult * dt;
    const nx = enemy.x + dx * step;
    const ny = enemy.y + dy * step;
    const checkCol = Math.floor(nx + dx * 0.34);
    const checkRow = Math.floor(ny + dy * 0.34);

    if (
      !isSolidTileForEnemy(state, enemy, checkCol, checkRow) &&
      (!hasBlockingBombAt(state, checkCol, checkRow) || enemy.kind === 'gremlin')
    ) {
      // Ease toward the lane center so turns never clip or snap past a wall.
      const align = (from: number, center: number): number =>
        from + Math.sign(center - from) * Math.min(Math.abs(center - from), step * 1.35);
      enemy.x = dx !== 0 ? nx : align(enemy.x, enemy.col + 0.5);
      enemy.y = dy !== 0 ? ny : align(enemy.y, enemy.row + 0.5);
      enemy.col = Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(enemy.x)));
      enemy.row = Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(enemy.y)));
    } else {
      // Stay where the wall stopped it and turn, instead of snapping to the center.
      const turn = chooseDir();
      if (turn) {
        enemy.moveDir = turn;
        enemy.facing = turn;
      }
    }

    // Portal teleport for enemies
    const curTile = state.grid[tileIndex(enemy.col, enemy.row)];
    if ((curTile === 'portal_a' || curTile === 'portal_b') && enemy.portalCooldown <= 0) {
      const dest = findPairedPortal(state, enemy.col, enemy.row);
      if (dest) {
        enemy.col = dest.col;
        enemy.row = dest.row;
        enemy.x = dest.col + 0.5;
        enemy.y = dest.row + 0.5;
        enemy.portalCooldown = 1.0;
      }
    }

    // Contact damage with players (skipped if enemy is panicked or frozen)
    if (enemy.panicTimer <= 0 && enemy.freezeTimer <= 0) {
      for (const p of state.players) {
        if (!p.alive) continue;
        const hitDist = enemy.isBoss ? 0.8 : 0.62;
        if (Math.hypot(p.x - enemy.x, p.y - enemy.y) < hitDist) {
          damagePlayer(state, p, enemy.id, false);
        }
      }
    }
  }
}
