import { incrementSelfKillCount } from './bomberEasterEggs';
import {
  addBlastCell,
  applyPowerUpToPlayer,
  conveyorDirectionForTile,
  findPairedPortal,
  isSolidTileForBomb,
  isSolidTileForEnemy,
  isSolidTileForPlayer,
  isTileHardSolid,
  nextEntityId,
  nextRand,
  pushFx,
  revealCrateItem,
  spawnEnemy,
  triggerEasterEggInState,
} from './bomberGridHelpers';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  directionDelta,
  inBounds,
  tileIndex,
  tileKey,
  type BomberBlastCell,
  type BomberBlastKind,
  type BomberBombState,
  type BomberEnemyKind,
  type BomberEnemyState,
  type BomberGameState,
  type BomberPlayerState,
} from './bomberTypes';

export {
  addBlastCell,
  applyPowerUpToPlayer,
  conveyorDirectionForTile,
  findPairedPortal,
  isSolidTileForBomb,
  isSolidTileForEnemy,
  isSolidTileForPlayer,
  isTileHardSolid,
  nextEntityId,
  nextRand,
  pushFx,
  spawnEnemy,
  triggerEasterEggInState,
};

function resolveBombBlastKind(state: BomberGameState, bomb: BomberBombState): BomberBlastKind {
  if (bomb.kind === 'ice') return 'ice';
  if (bomb.kind === 'pierce') return 'pierce';
  if (bomb.kind === 'kitten') return 'kitten';
  const owner = state.players.find((p) => p.id === bomb.ownerId);
  if (state.rainbowTrail || owner?.characterId === 'golden') return 'rainbow';
  return 'fire';
}

export function detonateBomb(state: BomberGameState, bombId: string): number {
  const startIdx = state.bombs.findIndex((b) => b.id === bombId);
  if (startIdx < 0) return 0;

  type DetonationTask =
    | { kind: 'bomb'; bomb: BomberBombState }
    | { kind: 'barrel'; col: number; row: number; ownerId: string; kickedThroughPortal: boolean };

  const initialBomb = state.bombs.splice(startIdx, 1)[0];
  const owner0 = state.players.find((p) => p.id === initialBomb.ownerId);
  if (owner0) owner0.bombsPlaced = Math.max(0, owner0.bombsPlaced - 1);

  const queue: DetonationTask[] = [{ kind: 'bomb', bomb: initialBomb }];
  const queuedBarrels = new Set<string>();
  let chainCount = 0;
  let lastOwnerId = initialBomb.ownerId;
  let lastX = initialBomb.col + 0.5;
  let lastY = initialBomb.row + 0.5;

  const enqueueAtCell = (
    col: number,
    row: number,
    ownerId: string,
    kickedThroughPortal: boolean,
  ): void => {
    const idx = tileIndex(col, row);
    if (state.grid[idx] === 'barrel') {
      const k = tileKey(col, row);
      if (!queuedBarrels.has(k)) {
        queuedBarrels.add(k);
        state.grid[idx] = 'empty';
        revealCrateItem(state, col, row);
        queue.push({ kind: 'barrel', col, row, ownerId, kickedThroughPortal });
      }
    }
    for (let i = state.bombs.length - 1; i >= 0; i -= 1) {
      const other = state.bombs[i];
      if (!other.thrown && other.col === col && other.row === row) {
        state.bombs.splice(i, 1);
        const oPlayer = state.players.find((p) => p.id === other.ownerId);
        if (oPlayer) oPlayer.bombsPlaced = Math.max(0, oPlayer.bombsPlaced - 1);
        queue.push({ kind: 'bomb', bomb: other });
      }
    }
  };

  while (queue.length > 0) {
    const task = queue.shift()!;
    chainCount += 1;

    if (task.kind === 'barrel') {
      lastOwnerId = task.ownerId;
      lastX = task.col + 0.5;
      lastY = task.row + 0.5;
      const owner = state.players.find((p) => p.id === task.ownerId);
      if (owner) {
        owner.cratesBroken += 1;
        owner.score += 120;
      }
      pushFx(state, {
        type: 'barrel',
        x: task.col + 0.5,
        y: task.row + 0.5,
        text: 'THÙNG DẦU 3x3!',
        color: '#f97316',
      });
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const nc = task.col + dc;
          const nr = task.row + dr;
          if (!inBounds(nc, nr)) continue;
          const nIdx = tileIndex(nc, nr);
          const nTile = state.grid[nIdx];
          if (isTileHardSolid(nTile)) continue;
          if (nTile === 'brick') {
            state.grid[nIdx] = 'empty';
            revealCrateItem(state, nc, nr);
            if (owner) {
              owner.cratesBroken += 1;
              owner.score += 50;
            }
          } else if (nTile === 'cracked') {
            state.grid[nIdx] = 'lava';
          } else if (nTile === 'switch') {
            state.gatesOpen = !state.gatesOpen;
            pushFx(state, {
              type: 'switch',
              x: nc + 0.5,
              y: nr + 0.5,
              text: state.gatesOpen ? 'CỔNG MỞ!' : 'CỔNG ĐÓNG!',
            });
          } else if (nTile === 'mine') {
            state.grid[nIdx] = 'empty';
          }
          enqueueAtCell(nc, nr, task.ownerId, task.kickedThroughPortal);
          addBlastCell(
            state,
            nc,
            nr,
            task.ownerId,
            'fire',
            dc === 0 && dr === 0,
            task.kickedThroughPortal,
            Math.sign(dc),
            Math.sign(dr),
          );
        }
      }
      continue;
    }

    const bomb = task.bomb;
    lastOwnerId = bomb.ownerId;
    lastX = bomb.col + 0.5;
    lastY = bomb.row + 0.5;
    const owner = state.players.find((p) => p.id === bomb.ownerId) ?? null;
    const blastKind = resolveBombBlastKind(state, bomb);
    const isPortalBomb = Boolean(bomb.kickedThroughPortal || bomb.sliding?.kickedThroughPortal);
    const effectiveRange = bomb.kind === 'kitten' ? bomb.range + 1 : bomb.range;

    if (bomb.kind === 'kitten') {
      pushFx(state, { type: 'kitten_meow', x: lastX, y: lastY, text: 'MEOW BOOM!', color: '#f97316' });
    } else if (bomb.kind === 'ice') {
      pushFx(state, { type: 'ice', x: lastX, y: lastY, text: 'BĂNG GIÁ!', color: '#38bdf8' });
    } else {
      pushFx(state, { type: 'boom', x: lastX, y: lastY });
    }

    addBlastCell(state, bomb.col, bomb.row, bomb.ownerId, blastKind, true, isPortalBomb, 0, 0);
    if (state.grid[tileIndex(bomb.col, bomb.row)] === 'cracked') {
      state.grid[tileIndex(bomb.col, bomb.row)] = 'lava';
    }
    enqueueAtCell(bomb.col, bomb.row, bomb.ownerId, isPortalBomb);

    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];
    for (const d of dirs) {
      for (let step = 1; step <= effectiveRange; step += 1) {
        const nc = bomb.col + d.dx * step;
        const nr = bomb.row + d.dy * step;
        if (!inBounds(nc, nr)) break;
        const nIdx = tileIndex(nc, nr);
        const tile = state.grid[nIdx];
        if (isTileHardSolid(tile) || (tile === 'gate' && !state.gatesOpen)) break;

        if (tile === 'brick') {
          state.grid[nIdx] = 'empty';
          revealCrateItem(state, nc, nr);
          if (owner) {
            owner.cratesBroken += 1;
            owner.score += 50;
          }
          addBlastCell(state, nc, nr, bomb.ownerId, blastKind, false, isPortalBomb, d.dx, d.dy);
          if (bomb.kind !== 'pierce') break;
          continue;
        }
        if (tile === 'barrel') {
          enqueueAtCell(nc, nr, bomb.ownerId, isPortalBomb);
          addBlastCell(state, nc, nr, bomb.ownerId, blastKind, false, isPortalBomb, d.dx, d.dy);
          if (bomb.kind !== 'pierce') break;
          continue;
        }
        if (tile === 'cracked') {
          state.grid[nIdx] = 'lava';
        } else if (tile === 'switch') {
          state.gatesOpen = !state.gatesOpen;
          pushFx(state, {
            type: 'switch',
            x: nc + 0.5,
            y: nr + 0.5,
            text: state.gatesOpen ? 'CỔNG MỞ!' : 'CỔNG ĐÓNG!',
            color: '#22d3ee',
          });
        } else if (tile === 'mine') {
          state.grid[nIdx] = 'empty';
        }
        addBlastCell(state, nc, nr, bomb.ownerId, blastKind, false, isPortalBomb, d.dx, d.dy);
        enqueueAtCell(nc, nr, bomb.ownerId, isPortalBomb);
      }
    }
  }

  if (chainCount > state.maxChainThisMatch) state.maxChainThisMatch = chainCount;
  const chainOwner = state.players.find((p) => p.id === lastOwnerId) ?? null;
  if (chainCount >= 2) {
    if (chainOwner) chainOwner.score += chainCount * 100;
    pushFx(state, {
      type: 'chain',
      x: lastX,
      y: lastY,
      chainCount,
      text: `x${chainCount} LIÊN HOÀN!`,
      color: '#facc15',
    });
  }
  if (chainCount >= 5) {
    triggerEasterEggInState(
      state,
      'domino_oppenheimer',
      chainOwner,
      `x${chainCount} DOMINO OPPENHEIMER!`,
    );
  }
  applyBlastDamageNow(state);
  return chainCount;
}

export function triggerMineAt(state: BomberGameState, col: number, row: number): void {
  const idx = tileIndex(col, row);
  if (state.grid[idx] !== 'mine') return;
  state.grid[idx] = 'empty';
  const tempBomb: BomberBombState = {
    id: nextEntityId(state, 'mine_b'),
    ownerId: 'env_mine',
    col,
    row,
    x: col + 0.5,
    y: row + 0.5,
    fuse: 0,
    maxFuse: 0.1,
    range: 2,
    kind: 'normal',
    sliding: null,
    thrown: null,
    portalCooldown: 0,
    passableByOwner: false,
  };
  state.bombs.push(tempBomb);
  detonateBomb(state, tempBomb.id);
}

export function damagePlayer(
  state: BomberGameState,
  player: BomberPlayerState,
  attackerId: string | null,
  kickedThroughPortal = false,
): void {
  if (!player.alive || player.invulnTimer > 0) return;

  if (player.duckFamiliar) {
    player.duckFamiliar = false;
    player.invulnTimer = 2.0;
    pushFx(state, { type: 'duck_save', x: player.x, y: player.y, text: 'QUÁC! VỊT ĐỠ ĐẠN!', color: '#facc15' });
    return;
  }
  if (player.hasShield) {
    player.hasShield = false;
    player.invulnTimer = 1.6;
    pushFx(state, { type: 'shield_break', x: player.x, y: player.y, text: 'VỠ KHIÊN!', color: '#38bdf8' });
    return;
  }

  player.hp = Math.max(0, player.hp - 1);
  if (player.hp > 0) {
    player.invulnTimer = 1.5;
    return;
  }

  player.alive = false;
  player.eliminatedOrder = state.players.filter((p) => !p.alive).length;

  if (attackerId && attackerId === player.id) {
    player.selfKills += 1;
    const { triggeredFridayEgg } = incrementSelfKillCount();
    if (triggeredFridayEgg || player.selfKills >= 3) {
      pushFx(state, { type: 'self_deploy', x: player.x, y: player.y, text: 'DEPLOY CHIỀU THỨ 6!', color: '#be123c' });
      triggerEasterEggInState(state, 'self_deploy_friday', player);
    }
  } else if (attackerId) {
    const killer = state.players.find((p) => p.id === attackerId);
    if (killer && killer.id !== player.id) {
      killer.kills += 1;
      killer.score += 600;
      if (kickedThroughPortal) {
        triggerEasterEggInState(state, 'portal_trickshot', killer, 'PORTAL TRICKSHOT!');
      }
    }
  }
}

function handleBossPhaseTransition(state: BomberGameState, boss: BomberEnemyState): void {
  if (!boss.isBoss || !boss.alive) return;

  const spawnNear = (kind: BomberEnemyKind, dc: number, dr: number) => {
    const spots = [
      { col: boss.col + dc, row: boss.row + dr },
      { col: boss.col - dc, row: boss.row - dr },
      { col: BOMBER_COLS - 2, row: 1 },
      { col: BOMBER_COLS - 2, row: BOMBER_ROWS - 2 },
    ];
    for (const c of spots) {
      if (inBounds(c.col, c.row) && !isSolidTileForEnemy(state, boss, c.col, c.row)) {
        spawnEnemy(state, kind, c.col, c.row);
        return;
      }
    }
  };

  if (boss.kind === 'boss_golem' && boss.bossPhase === 1 && boss.hp <= 3) {
    boss.bossPhase = 2;
    boss.speed = 2.4;
    pushFx(state, { type: 'boss_warn', x: boss.x, y: boss.y, text: 'GOLEM PHA 2: TRIỆU HỒI SLIME!', color: '#ef4444' });
    spawnNear('slime', 1, 0);
    spawnNear('slime', -1, 0);
  } else if (boss.kind === 'boss_king') {
    if (boss.bossPhase === 1 && boss.hp <= 7) {
      boss.bossPhase = 2;
      boss.speed = 2.6;
      pushFx(state, { type: 'boss_warn', x: boss.x, y: boss.y, text: 'VUA BOM PHA 2: MƯA CỔNG DỊCH CHUYỂN!', color: '#a855f7' });
    } else if (boss.bossPhase < 3 && boss.hp <= 4) {
      boss.bossPhase = 3;
      boss.speed = 2.95;
      state.suddenDeathStarted = true;
      pushFx(state, { type: 'sudden_death', x: boss.x, y: boss.y, text: 'VUA BOM PHA 3: CO VÒNG SÂN ĐẤU!', color: '#e11d48' });
    }
  } else if (boss.kind === 'boss_friday') {
    if (boss.bossPhase === 1 && boss.hp <= 7) {
      boss.bossPhase = 2;
      boss.speed = 2.75;
      pushFx(state, { type: 'boss_warn', x: boss.x, y: boss.y, text: 'HOTFIX THẤT BẠI! TRIỆU HỒI RED BUG!', color: '#10b981' });
      spawnNear('bug_red', 0, -1);
      spawnNear('bug_red', 0, 1);
    } else if (boss.bossPhase < 3 && boss.hp <= 4) {
      boss.bossPhase = 3;
      boss.speed = 3.1;
      state.suddenDeathStarted = true;
      pushFx(state, { type: 'sudden_death', x: boss.x, y: boss.y, text: 'PRODUCTION OUTAGE PHA 3!', color: '#e11d48' });
      spawnNear('mem_leak', -1, 0);
    }
  }
}

export function damageEnemy(
  state: BomberGameState,
  enemy: BomberEnemyState,
  blast: BomberBlastCell,
): void {
  if (!enemy.alive || enemy.invulnTimer > 0) return;

  if (enemy.shieldFront && blast.kind !== 'pierce' && !blast.isCenter) {
    const face = directionDelta(enemy.facing);
    const hitFromFront =
      (blast.dirDx !== undefined && blast.dirDx === -face.dx && face.dx !== 0) ||
      (blast.dirDy !== undefined && blast.dirDy === -face.dy && face.dy !== 0);
    if (hitFromFront) {
      enemy.invulnTimer = 0.25;
      pushFx(state, { type: 'shield_break', x: enemy.x, y: enemy.y, text: 'KHIÊN CHẮN!', color: '#94a3b8' });
      return;
    }
  }

  if (blast.kind === 'ice') enemy.freezeTimer = Math.max(enemy.freezeTimer, 3.5);
  enemy.hp = Math.max(0, enemy.hp - 1);
  enemy.invulnTimer = enemy.isBoss ? 0.55 : 0.35;

  if (enemy.isBoss) {
    pushFx(state, { type: 'boss_hit', x: enemy.x, y: enemy.y, text: `${enemy.nameVi}: ${enemy.hp}/${enemy.maxHp} HP`, color: '#ef4444' });
  }
  if (enemy.hp > 0) {
    handleBossPhaseTransition(state, enemy);
    return;
  }

  enemy.alive = false;
  const killer = state.players.find((p) => p.id === blast.ownerId) ?? null;
  if (killer) {
    killer.monstersKilled += 1;
    killer.score += enemy.scoreValue;
    if (blast.kickedThroughPortal) {
      triggerEasterEggInState(state, 'portal_trickshot', killer, 'PORTAL TRICKSHOT!');
    }
  }
  if (enemy.isBoss) state.bossKilled = true;

  if (enemy.kind === 'mem_leak' && (enemy.splitsRemaining ?? 0) > 0) {
    let spawned = 0;
    for (const o of [
      { dc: 1, dr: 0 },
      { dc: -1, dr: 0 },
      { dc: 0, dr: 1 },
      { dc: 0, dr: -1 },
    ]) {
      if (spawned >= 2) break;
      const nc = enemy.col + o.dc;
      const nr = enemy.row + o.dr;
      if (inBounds(nc, nr) && !isSolidTileForEnemy(state, enemy, nc, nr)) {
        const child = spawnEnemy(state, 'mem_leak', nc, nr);
        child.splitsRemaining = 0;
        child.nameVi = 'Leak Con';
        child.scoreValue = 220;
        spawned += 1;
      }
    }
  }
}

export function applyBlastDamageNow(state: BomberGameState): void {
  for (const blast of state.blasts) {
    for (const p of state.players) {
      if (p.alive && Math.floor(p.x) === blast.col && Math.floor(p.y) === blast.row) {
        damagePlayer(state, p, blast.ownerId, Boolean(blast.kickedThroughPortal));
      }
    }
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const hitRadius = e.isBoss ? 0.92 : 0.6;
      if (Math.hypot(e.x - (blast.col + 0.5), e.y - (blast.row + 0.5)) <= hitRadius) {
        damageEnemy(state, e, blast);
      }
    }
  }
}

export function stepEnvironmentalHazards(state: BomberGameState, dt: number): void {
  if (state.hasLavaCycle) {
    const prevActive = state.lavaActive;
    state.lavaCycleTimer = (state.lavaCycleTimer + dt) % 7.0;
    state.lavaTelegraph = state.lavaCycleTimer >= 4.2 && state.lavaCycleTimer < 5.5;
    state.lavaActive = state.lavaCycleTimer >= 5.5;
    if (state.lavaActive && !prevActive) {
      for (let r = 0; r < BOMBER_ROWS; r += 1) {
        for (let c = 0; c < BOMBER_COLS; c += 1) {
          if (state.grid[tileIndex(c, r)] === 'lava_vent') {
            addBlastCell(state, c, r, 'env_lava', 'lava', true);
            for (const d of [
              { dc: 1, dr: 0 },
              { dc: -1, dr: 0 },
              { dc: 0, dr: 1 },
              { dc: 0, dr: -1 },
            ]) {
              const nc = c + d.dc;
              const nr = r + d.dr;
              if (inBounds(nc, nr) && !isTileHardSolid(state.grid[tileIndex(nc, nr)])) {
                addBlastCell(state, nc, nr, 'env_lava', 'lava', false, false, d.dc, d.dr);
              }
            }
          }
        }
      }
    }
  }

  if (state.hasLaserCycle) {
    const prevActive = state.laserActive;
    state.laserCycleTimer = (state.laserCycleTimer + dt) % 6.5;
    state.laserTelegraph = state.laserCycleTimer >= 3.8 && state.laserCycleTimer < 5.0;
    state.laserActive = state.laserCycleTimer >= 5.0;
    if (state.laserActive && !prevActive) {
      pushFx(state, { type: 'laser', text: 'TIA LASER!', color: '#22d3ee' });
      for (let r = 0; r < BOMBER_ROWS; r += 1) {
        for (let c = 0; c < BOMBER_COLS; c += 1) {
          const tile = state.grid[tileIndex(c, r)];
          if (tile === 'laser_h' || tile === 'laser_v') {
            const dirs =
              tile === 'laser_h'
                ? [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }]
                : [{ dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
            addBlastCell(state, c, r, 'env_laser', 'laser', true);
            for (const d of dirs) {
              for (let s = 1; s < BOMBER_COLS; s += 1) {
                const nc = c + d.dx * s;
                const nr = r + d.dy * s;
                if (!inBounds(nc, nr)) break;
                const t = state.grid[tileIndex(nc, nr)];
                if (isTileHardSolid(t) || (t === 'gate' && !state.gatesOpen)) break;
                addBlastCell(state, nc, nr, 'env_laser', 'laser', false, false, d.dx, d.dy);
                if (t === 'brick' || t === 'barrel') break;
              }
            }
          }
        }
      }
    }
  }

  for (const p of state.players) {
    if (p.alive && state.grid[tileIndex(p.col, p.row)] === 'lava') {
      damagePlayer(state, p, 'env_lava', false);
    }
  }
}
