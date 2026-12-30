import { describe, expect, it } from 'vitest';

import { executeBossTurn } from '../../android-web-shell/src/components/gunny/gunnyBossAi';
import { applyGunnyAction, createLocalGunnyGame } from '../../android-web-shell/src/components/gunny/gunnyEngine';
import type { GunnyActor, GunnyGameState } from '../../android-web-shell/src/components/gunny/gunnyTypes';

type LocalConfig = Parameters<typeof createLocalGunnyGame>[0];

const BASE: LocalConfig = {
  mode: 'solo_pvp',
  mapId: 'bridge',
  weaponId: 'luudan',
  avatarId: 'knight',
  teamSize: 1,
  botDifficulty: 'medium',
  playerName: 'Tester',
  isGuest: true,
  apiBaseUrl: 'https://api.codeandcafe.com',
  myPlayerId: 'p-1',
  locale: 'vi',
  theme: 'dark',
  themePreset: 'apple-glass',
};

const BOSSES = ['ant_queen', 'gulu_king', 'mathias', 'frost_empress', 'sky_dragon'] as const;

function raid(bossId: (typeof BOSSES)[number], squad: 1 | 2 | 4, pveMode: 'campaign' | 'chaos_mutator' = 'campaign') {
  const state = createLocalGunnyGame({
    ...BASE,
    mode: 'boss_raid',
    bossId,
    pveMode,
    maxPlayers: squad,
    allyBotCount: (squad - 1) as 0 | 1 | 3,
  });
  expect(state.actors.filter((a) => a.team === 1)).toHaveLength(squad);
  return state;
}

function active(state: GunnyGameState): GunnyActor {
  return state.actors.find((a) => a.id === state.activeActorId)!;
}

function skip(state: GunnyGameState): GunnyGameState {
  const res = applyGunnyAction(state, state.activeActorId, { type: 'skip' });
  expect(res.ok).toBe(true);
  return res.state;
}

function step(state: GunnyGameState): GunnyGameState {
  return active(state).kind === 'boss' ? executeBossTurn(state, state.activeActorId) : skip(state);
}

const bossOf = (state: GunnyGameState) => state.actors.find((a) => a.kind === 'boss' && a.alive);
const isFrozen = (state: GunnyGameState) =>
  state.actors.some((a) => a.team === 1 && a.status.frozenTurns > 0);

describe('Gunny turn rules', () => {
  it('charges a full turn for skipping and grants 20 dander', () => {
    let state = createLocalGunnyGame(BASE);
    let last = '';
    for (let i = 0; i < 12; i += 1) {
      const me = active(state);
      expect(me.id).not.toBe(last);
      last = me.id;
      const before = me.dander;
      state = skip(state);
      expect(state.actors.find((a) => a.id === last)?.dander).toBe(Math.min(200, before + 20));
    }
  });

  it('keeps the delay of used items when skipping', () => {
    const delayAfter = (useItem: boolean): number => {
      let state = createLocalGunnyGame(BASE);
      const id = state.activeActorId;
      for (const a of state.actors) a.delay = 0;
      if (useItem) {
        const used = applyGunnyAction(state, id, { type: 'use_item', itemId: 'heal' });
        expect(used.ok).toBe(true);
        state = used.state;
      }
      return skip(state).actors.find((a) => a.id === id)!.delay;
    };
    expect(delayAfter(true)).toBeGreaterThan(delayAfter(false));
  });

  it('seals items during the turn of the victim, then expires', () => {
    let state = createLocalGunnyGame(BASE);
    const victimId = state.actors.find((a) => a.id !== state.activeActorId)!.id;
    state.actors.find((a) => a.id === victimId)!.status.sealTurns = 1;
    state = skip(state);
    expect(state.activeActorId).toBe(victimId);
    expect(applyGunnyAction(state, victimId, { type: 'use_item', itemId: 'add_one' }).ok).toBe(false);
    state = skip(state);
    expect(state.actors.find((a) => a.id === victimId)!.status.sealTurns).toBe(0);
  });

  it.each(['campaign', 'chaos_mutator'] as const)(
    'gives every player a turn before a telegraph lands (%s)',
    (pveMode) => {
      let checks = 0;
      for (const bossId of BOSSES) {
        for (const squad of [1, 2, 4] as const) {
          let state = raid(bossId, squad, pveMode);
          let waiting = new Set<string>();
          let pending = false;
          for (let i = 0; i < 70 && state.phase !== 'finished'; i += 1) {
            const actor = active(state);
            const isBoss = actor.kind === 'boss';
            if (!isBoss) {
              actor.hp = actor.maxHp;
              waiting.delete(actor.id);
            } else {
              if (pending) {
                checks += 1;
                const missed = state.actors.filter((a) => a.team === 1 && a.alive && waiting.has(a.id));
                expect(missed.map((a) => `${bossId} ${squad}P ${a.id}`)).toEqual([]);
              }
              if (i > 45) actor.hp = Math.round(actor.maxHp / 4);
              else if (i > 22) actor.hp = Math.round(actor.maxHp / 2);
            }
            state = step(state);
            if (isBoss) {
              pending = bossOf(state)?.rageState === 'charging' || (state.hazardZones ?? []).length > 0;
              waiting = new Set(state.actors.filter((a) => a.team === 1 && a.alive).map((a) => a.id));
            }
          }
        }
      }
      expect(checks).toBeGreaterThan(20);
    },
  );

  it('never shatters a solo player, but still threatens a squad', () => {
    let soloFrozen = 0;
    let squadShattered = 0;
    for (let round = 0; round < 12; round += 1) {
      for (const squad of [1, 2] as const) {
        let state = raid('gulu_king', squad);
        state.rngState = 1000 + round * 7919;
        bossOf(state)!.bossCycleIndex = 1;
        while (active(state).kind !== 'boss') state = step(state);
        state = step(state);
        const froze = state.lastShotReplay!.projectiles.some((p) => p.impact.hits.some((h) => h.froze));
        let freeAllyActed = false;
        while (active(state).kind !== 'boss') {
          freeAllyActed = true;
          state = step(state);
        }
        if (squad === 1) {
          if (froze) soloFrozen += 1;
          expect(isFrozen(state)).toBe(false);
        } else if (isFrozen(state)) {
          expect(freeAllyActed).toBe(true);
          squadShattered += 1;
        }
      }
    }
    expect(soloFrozen).toBeGreaterThan(0);
    expect(squadShattered).toBeGreaterThan(0);
  });

  it('lets boss shots through its own crystal wall', () => {
    const state = raid('gulu_king', 1);
    const boss = bossOf(state)!;
    boss.bossCycleIndex = 3;
    state.crystalWalls = [{ id: 'w', x: boss.x - 110, y: boss.y, width: 38, height: 190, hp: 450, maxHp: 450 }];
    state.activeActorId = boss.id;
    const after = executeBossTurn(state, boss.id);
    const shots = after.lastShotReplay!.projectiles;
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.every((p) => p.impact.hitType !== 'wall')).toBe(true);
    expect(after.crystalWalls[0]?.hp).toBe(450);
  });
});
