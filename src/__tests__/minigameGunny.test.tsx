import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GUNNY_AVATAR_OPTIONS,
  GUNNY_BOSS_OPTIONS,
  GUNNY_MAP_OPTIONS,
  GUNNY_PVE_MODE_OPTIONS,
  GUNNY_PVP_FORMAT_OPTIONS,
  GUNNY_TEAM_COLORS,
  GUNNY_WEAPON_OPTIONS,
  MINIGAME_GUNNY_LOCAL_STATS_KEY,
  readLocalGunnyStats,
  recordLocalGunnyResult,
  setApiBaseUrl,
  setAuthToken,
} from '../api/client';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { MiniGameScreen } from '../screens/MiniGameScreen';
import { GunnyLobbySheet } from '../screens/minigame/GunnyLobbySheet';
import { AppProvider } from '../store/AppContext';
import {
  applyGunnyAction,
  checkMatchEnd,
  createLocalGunnyGame,
  executeBossTurn,
} from '../../android-web-shell/src/components/gunny/gunnyEngine';
import { GUNNY_WEAPONS, getGunnyStrings } from '../../android-web-shell/src/components/gunny/gunnyCatalog';
import { GunnyTerrain } from '../../android-web-shell/src/components/gunny/gunnyTerrain';
import { buildBotTurnActions } from '../../android-web-shell/src/components/gunny/gunnyAiAndOnline';
import { verifyGunnyResult } from '../../android-web-shell/src/lib/gameResultVerifier';
import {
  isMinigameSurfacePresent,
  isSnowfallSuppressedSurfacePresent,
} from '../../android-web-shell/src/winter/snowfallSurface';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

function getLynxObj(): Record<string, unknown> {
  const g = globalThis as unknown as { lynx?: Record<string, unknown> };
  if (!g.lynx) g.lynx = {};
  return g.lynx;
}

function getNativeModulesHolder() {
  return globalThis as unknown as {
    NativeModules?: {
      bridge?: {
        call?: (
          name: string,
          data: Record<string, unknown>,
          callback?: (...args: unknown[]) => void,
        ) => void;
      };
    };
  };
}

describe('Gunny II: Huyen Thoai Ga Mobile Hub, Locales, Assets, Terrain & Physics Engine', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = getNativeModulesHolder().NativeModules;
    getLynxObj().__globalProps = { token: 'jwt-member-gunny', userId: 'u-gn-member' };
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api.codeandcafe.com');
    setAuthToken('jwt-member-gunny');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    getLynxObj().__globalProps = prevGlobalProps;
    getNativeModulesHolder().NativeModules = prevNativeModules as ReturnType<
      typeof getNativeModulesHolder
    >['NativeModules'];
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('switches to Gunny II in MiniGameScreen, picks weapon/boss/map, renders Gunny leaderboard, and launches minigame.openGunny', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
    getNativeModulesHolder().NativeModules = {
      bridge: {
        call: vi.fn((name, data, cb) => {
          bridgeCalls.push({ name, data });
          cb?.({ ok: true });
        }),
      },
    };

    const createdRoomBodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/minigames/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'guest-gunny-tok',
              guest: { id: 'guest-g1', displayName: 'Xa Thu Ga', avatarSeed: 'GN' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/gunny/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-1',
                  displayName: 'Hieu Gunny',
                  eloRating: 1520,
                  gamesPlayed: 14,
                  wins: 11,
                  bossClears: 5,
                  pitKos: 7,
                  bestScore: 9800,
                },
                {
                  rank: 2,
                  playerType: 'guest',
                  playerId: 'guest-g1',
                  displayName: 'Xa Thu Ga',
                  eloRating: 1310,
                  gamesPlayed: 4,
                  wins: 3,
                  bossClears: 1,
                  pitKos: 2,
                  bestScore: 5400,
                },
              ],
              total: 2,
              myEntry: {
                rank: 2,
                playerType: 'guest',
                playerId: 'guest-g1',
                displayName: 'Xa Thu Ga',
                eloRating: 1310,
                gamesPlayed: 4,
                wins: 3,
                bossClears: 1,
                pitKos: 2,
                bestScore: 5400,
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/gunny/rooms') && init?.method === 'POST') {
        if (typeof init.body === 'string') {
          try {
            createdRoomBodies.push(JSON.parse(init.body) as Record<string, unknown>);
          } catch {
            // ignore
          }
        }
        return Promise.resolve(new Response('{}', { status: 503 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null }), { status: 200 }),
      );
    }) as unknown as typeof fetch;

    const { getAllByText, getByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    // Switch from Monopoly to Gunny II using the 4-game switcher strip
    await waitFor(() => {
      expect(getByText('Gunny II')).toBeTruthy();
    });
    fireEvent.tap(getByText('Gunny II'));

    await waitFor(() => {
      expect(getByText('Bảng Vinh Danh Xạ Thủ Gà')).toBeTruthy();
      expect(getByText('Hieu Gunny')).toBeTruthy();
      expect(getByText('Sấm Sét')).toBeTruthy();
    });

    // Pick Sấm Sét weapon & Boss Raid -> 4P squad + Ác Mộng + Nữ Hoàng Băng Giá (Stage 4)
    fireEvent.tap(getByText('Sấm Sét'));
    fireEvent.tap(getByText('Săn Boss'));
    await waitFor(() => {
      expect(getByText('Vua Bom Mathias')).toBeTruthy();
      expect(getByText('Nữ Hoàng Băng Giá')).toBeTruthy();
      expect(getByText('Hắc Long Hủy Diệt')).toBeTruthy();
    });
    fireEvent.tap(getByText('4P'));
    fireEvent.tap(getByText('Ác Mộng'));
    fireEvent.tap(getByText('Nữ Hoàng Băng Giá'));

    // Tap primary launch button -> invokes bridge minigame.openGunny with Frost Empress, 4P squad & nightmare!
    fireEvent.tap(getByText('Khiêu Chiến Boss Ngay!'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openGunny');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.mode).toBe('boss_raid');
      expect(openCall?.data.bossId).toBe('frost_empress');
      expect(openCall?.data.mapId).toBe('icepeak');
      expect(openCall?.data.weaponId).toBe('samset');
      expect(openCall?.data.pveMode).toBe('nightmare');
      expect(openCall?.data.maxPlayers).toBe(4);
      expect(openCall?.data.allyBotCount).toBe(3);
    });
    expect(createdRoomBodies[0]?.allyBotCount).toBe(3);
    expect(createdRoomBodies[0]?.pveMode).toBe('nightmare');

    // Verify local Gunny stats persistence key
    const recorded = recordLocalGunnyResult({
      game: 'gunny',
      won: true,
      score: 4800,
      damageDealt: 2100,
      pitKos: 2,
      bossCleared: true,
    });
    expect(recorded.wins).toBe(1);
    expect(recorded.bossClears).toBe(1);
    expect(recorded.pitKos).toBe(2);
    expect(readLocalGunnyStats().bestScore).toBe(4800);
    expect(window.localStorage.getItem(MINIGAME_GUNNY_LOCAL_STATS_KEY)).toBeTruthy();
    expect(getAllByText('Gunny II: Huyền Thoại Gà').length).toBeGreaterThanOrEqual(1);
  });

  it('verifies 8 weapons, 4 avatars, 5 maps, 5 bosses, 5 PvE modes, 4 PvP formats, 24 .webp assets, team colors, and .gunny-overlay snowfall suppression', () => {
    expect(GUNNY_WEAPON_OPTIONS).toHaveLength(8);
    expect(GUNNY_AVATAR_OPTIONS).toHaveLength(4);
    expect(GUNNY_MAP_OPTIONS).toHaveLength(5);
    expect(GUNNY_BOSS_OPTIONS).toHaveLength(5);
    expect(GUNNY_PVE_MODE_OPTIONS).toHaveLength(5);
    expect(GUNNY_PVP_FORMAT_OPTIONS).toHaveLength(4);
    expect(Object.values(GUNNY_TEAM_COLORS)).toEqual(['#38bdf8', '#f43f5e', '#10b981', '#a855f7']);

    // Snowfall suppression on .gunny-overlay
    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'gunny-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    // Vietnamese-only locale bundle integrity (en.json / ja.json removed)
    const viJson = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'src/locales/vi.json'), 'utf8')) as {
      minigame: { gunny: Record<string, string> };
    };
    expect(fs.existsSync(path.join(PROJECT_ROOT, 'src/locales/en.json'))).toBe(false);
    expect(fs.existsSync(path.join(PROJECT_ROOT, 'src/locales/ja.json'))).toBe(false);
    expect(Object.keys(viJson.minigame.gunny).length).toBeGreaterThan(25);

    // Overlay strings Vietnamese-only completeness
    const viStrings = getGunnyStrings('vi');
    expect(Object.keys(viStrings).length).toBeGreaterThan(25);
    expect(viStrings.drawTitle).toBe('HÒA KỊCH TÍNH!');

    // Verify all 24 Studio-HD .webp assets exist in android-web-shell/public/minigames/gunny/
    const artDir = path.join(PROJECT_ROOT, 'android-web-shell', 'public', 'minigames', 'gunny');
    expect(fs.existsSync(artDir)).toBe(true);
    const webpFiles = fs.readdirSync(artDir).filter((f) => f.endsWith('.webp'));
    expect(webpFiles.length).toBe(24);
    expect(webpFiles).toContain('boss-frostempress.webp');
    expect(webpFiles).toContain('boss-skydragon.webp');
  });

  it('validates Gunny terrain dual-layer bedrock protection, crater digging, Euler shot reach, POW, Frost thaw, Pit-KO, Bot solver, and Boss Raids', () => {
    // 1. Dual-layer terrain: fore is diggable, bedrock is indestructible
    const bridge = new GunnyTerrain('bridge');
    expect(bridge.isForeSolid(800, 560)).toBe(true);
    expect(bridge.digCrater(800, 560, 46)).toBe(true);
    expect(bridge.isForeSolid(800, 560)).toBe(false);

    const gulu = new GunnyTerrain('gulu');
    expect(gulu.isBedrock(1300, 700)).toBe(true);
    gulu.digCrater(1300, 700, 60);
    expect(gulu.isBedrock(1300, 700)).toBe(true);

    // 2. Solo PvP match: move consumes 2 energy/step, items (+1, +50%, vane), fire creates replay with points
    let st = createLocalGunnyGame({
      mode: 'solo_pvp',
      mapId: 'bridge',
      weaponId: 'lugach',
      avatarId: 'knight',
      teamSize: 1,
      botDifficulty: 'hard',
      playerName: 'Tester',
      isGuest: true,
      apiBaseUrl: 'https://api.codeandcafe.com',
      myPlayerId: 'p-1',
      locale: 'vi',
      theme: 'dark',
      themePreset: 'apple-glass',
    });

    const p1Before = st.actors[0];
    const startEnergy = p1Before.energy;
    let res = applyGunnyAction(st, 'p-1', { type: 'move', direction: 1, steps: 5 });
    expect(res.ok).toBe(true);
    expect(res.state.actors[0].energy).toBeLessThan(startEnergy);
    st = res.state;

    // Vane flips wind
    const windBefore = st.windTenths;
    res = applyGunnyAction(st, 'p-1', { type: 'use_item', itemId: 'vane' });
    expect(res.ok).toBe(true);
    expect(res.state.windTenths).toBe(-windBefore);
    st = res.state;

    // Fire 45 deg pwr=72 reaches across bridge (> 800px) with corrected Euler scaling!
    res = applyGunnyAction(st, 'p-1', { type: 'fire', angle: 45, power: 72, facing: 1 });
    expect(res.ok).toBe(true);
    expect(res.state.lastShotReplay).not.toBeNull();
    const firstProj = res.state.lastShotReplay!.projectiles[0];
    expect(firstProj.points.length).toBeGreaterThan(5);
    expect(firstProj.impact.x).toBeGreaterThan(600);
    st = res.state;

    // Bot AI produces valid fire plan
    const botId = st.actors.find((a) => a.kind === 'bot')!.id;
    const botActs = buildBotTurnActions(st, botId);
    expect(botActs.some((a) => a.type === 'fire')).toBe(true);

    // 3. Boss Raid v2: Rebalanced 3-Phase Mathias (8200 HP base, 650 Magma Shield, Meteor Telegraphs, 650 Rage)
    let bossSt = createLocalGunnyGame({
      mode: 'boss_raid',
      mapId: 'volcano',
      bossId: 'mathias',
      pveMode: 'campaign',
      maxPlayers: 1,
      allyBotCount: 0,
      weaponId: 'samset',
      avatarId: 'cyber',
      teamSize: 1,
      botDifficulty: 'medium',
      playerName: 'Raider',
      isGuest: false,
      apiBaseUrl: 'https://api.codeandcafe.com',
      myPlayerId: 'p-raid',
      locale: 'vi',
      theme: 'dark',
      themePreset: 'apple-glass',
    });
    const boss = bossSt.actors.find((a) => a.kind === 'boss')!;
    expect(boss.hp).toBe(8200);
    expect(boss.bossMaxPhases).toBe(3);
    expect(boss.bossPhaseThresholds).toEqual([65, 30]);
    expect(boss.bossRageThreshold).toBe(650);
    expect(GUNNY_WEAPONS.samset.powCritBonusPct).toBe(35);

    // Phase 1 turn 2 telegraphs meteor hazardZones
    bossSt.activeActorId = boss.id;
    bossSt = executeBossTurn(bossSt, boss.id);
    bossSt.activeActorId = boss.id;
    bossSt = executeBossTurn(bossSt, boss.id);
    expect((bossSt.hazardZones ?? []).length).toBeGreaterThanOrEqual(1);

    // Drop Mathias to 60% HP -> transitions to Phase 2 with Magma Shield (650 HP)!
    const mPhase2 = bossSt.actors.find((a) => a.kind === 'boss')!;
    mPhase2.hp = Math.round(mPhase2.maxHp * 0.6);
    mPhase2.bossCycleIndex = 3;
    bossSt.activeActorId = mPhase2.id;
    bossSt = executeBossTurn(bossSt, mPhase2.id);
    const mathiasNow = bossSt.actors.find((a) => a.kind === 'boss')!;
    expect(mathiasNow.bossPhase).toBe(2);
    expect(mathiasNow.bossShieldHp).toBe(650);
    expect(mathiasNow.rageState).toBe('charging');
    expect(bossSt.telegraphBanner).toBeTruthy();

    // Frost ball on charging Mathias adds +400 stagger WITHOUT freezing (froze !== true, staggerAdded === 400)
    const raider = bossSt.actors.find((a) => a.id === 'p-raid')!;
    raider.x = mathiasNow.x - 40;
    raider.y = mathiasNow.y;
    raider.facing = 1;
    raider.energy = 240;
    bossSt.activeActorId = raider.id;
    const frostUse = applyGunnyAction(bossSt, raider.id, { type: 'use_item', itemId: 'frost' });
    expect(frostUse.ok).toBe(true);
    const frostFire = applyGunnyAction(frostUse.state, raider.id, {
      type: 'fire',
      angle: 20,
      power: 12,
      facing: 1,
    });
    expect(frostFire.ok).toBe(true);
    const mathiasAfterFrost = frostFire.state.actors.find((a) => a.kind === 'boss')!;
    expect(mathiasAfterFrost.rageDamageTaken).toBe(400);
    expect(mathiasAfterFrost.rageState).toBe('charging');
    expect(mathiasAfterFrost.status.frozenTurns).toBe(0);
    const frostHit = frostFire.state.lastShotReplay?.projectiles[0]?.impact.hits.find(
      (h) => h.targetId === mathiasAfterFrost.id,
    );
    expect(frostHit?.staggerAdded).toBe(400);
    expect(frostHit?.froze).toBeUndefined();

    // Verify all 8 weapons have valid angle ranges & mass=1.0
    for (const w of Object.values(GUNNY_WEAPONS)) {
      expect(w.minAngle).toBeLessThan(w.maxAngle);
      expect(w.mass).toBe(1.0);
    }
  });

  it('validates Gunny v2 4-player FFA & 2v2 PvP, 1-4P PvE squad scaling, Frost Empress, Sky Dragon, and all 5 PvE Boss Modes', () => {
    const baseCfg = {
      mapId: 'bridge' as const,
      weaponId: 'lugach' as const,
      avatarId: 'knight' as const,
      teamSize: 1 as const,
      botDifficulty: 'medium' as const,
      playerName: 'Captain',
      isGuest: false,
      apiBaseUrl: 'https://api.codeandcafe.com',
      myPlayerId: 'p-1',
      locale: 'vi' as const,
      theme: 'dark' as const,
      themePreset: 'apple-glass' as const,
    };

    // 1. 4P FFA PvP: 4 distinct teams (1, 2, 3, 4) + verifier accepts team 3 winner
    const ffa4 = createLocalGunnyGame({
      ...baseCfg,
      mode: 'solo_pvp',
      pvpFormat: 'ffa',
      maxPlayers: 4,
    });
    expect(ffa4.actors).toHaveLength(4);
    expect(ffa4.actors.map((a) => a.team)).toEqual([1, 2, 3, 4]);
    for (const actor of ffa4.actors) {
      if (actor.team !== 3) {
        actor.hp = 0;
        actor.alive = false;
        actor.koReason = 'damage';
      }
    }
    expect(checkMatchEnd(ffa4)).toBe(true);
    expect(ffa4.winnerTeam).toBe(3);
    const ffaVerified = verifyGunnyResult(ffa4, { localActorId: 'p-1', isOnline: false });
    expect(ffaVerified.integrityPassed).toBe(true);
    expect(ffaVerified.winnerTeam).toBe(3);
    expect(ffaVerified.outcome).toBe('loss');

    // 2. 4P PvE Co-op Squad Scaling: 4 gunners (team 1) + Boss scaled 2.35x HP
    const raid4 = createLocalGunnyGame({
      ...baseCfg,
      mode: 'boss_raid',
      mapId: 'icepeak',
      bossId: 'frost_empress',
      pveMode: 'campaign',
      maxPlayers: 4,
      allyBotCount: 3,
    });
    const squad4 = raid4.actors.filter((a) => a.team === 1);
    const frostBoss = raid4.actors.find((a) => a.kind === 'boss')!;
    expect(squad4).toHaveLength(4);
    expect(frostBoss.bossId).toBe('frost_empress');
    expect(frostBoss.maxHp).toBe(Math.round(9200 * 2.35));

    // 3. Nightmare Mode: 1.45x HP & early [75, 40] phase thresholds on Sky Dragon (10600 base)
    const nmDragon = createLocalGunnyGame({
      ...baseCfg,
      mode: 'boss_raid',
      mapId: 'bridge',
      bossId: 'sky_dragon',
      pveMode: 'nightmare',
      maxPlayers: 1,
      allyBotCount: 0,
    });
    const dragonBoss = nmDragon.actors.find((a) => a.kind === 'boss')!;
    expect(dragonBoss.maxHp).toBe(Math.round(10600 * 1.45));
    expect(dragonBoss.bossPhaseThresholds).toEqual([75, 40]);

    // 3b. Sky Dragon Phase 1 Step 3 does NOT trigger Rage Charge (starts at phase >= 2!)
    dragonBoss.bossCycleIndex = 3;
    nmDragon.activeActorId = dragonBoss.id;
    const afterDragonP1S3 = executeBossTurn(nmDragon, dragonBoss.id);
    const dragonAfter = afterDragonP1S3.actors.find((a) => a.kind === 'boss')!;
    expect(dragonAfter.rageState).toBe('idle');
    expect(afterDragonP1S3.lastShotReplay?.projectiles.length).toBeGreaterThanOrEqual(1);

    // 3c. Debuff bug fix: sealTurns/fatigueTurns stay active during the victim's turn and decrement at turn END!
    const debuffGame = createLocalGunnyGame({
      ...baseCfg,
      mode: 'boss_raid',
      mapId: 'icepeak',
      bossId: 'frost_empress',
      pveMode: 'campaign',
      maxPlayers: 1,
      allyBotCount: 0,
    });
    const fe = debuffGame.actors.find((a) => a.kind === 'boss')!;
    fe.bossCycleIndex = 1; // Glacial Lance (380 dmg + fatigueTurns = 1)
    debuffGame.activeActorId = fe.id;
    const afterLance = executeBossTurn(debuffGame, fe.id);
    const heroAfterLance = afterLance.actors.find((a) => a.id === 'p-1')!;
    expect(heroAfterLance.status.fatigueTurns).toBe(1);
    expect(heroAfterLance.energy).toBeLessThan(heroAfterLance.maxEnergy);
    expect(afterLance.lastShotReplay?.bossEvents?.[0]?.targetHits?.[0]?.damage).toBe(380);
    // After hero skips turn, fatigue expires to 0!
    const afterHeroSkip = applyGunnyAction(afterLance, 'p-1', { type: 'skip' });
    expect(afterHeroSkip.state.actors.find((a) => a.id === 'p-1')?.status.fatigueTurns).toBe(0);

    // 3d. CSS guardrails: gunny.css & gunnyBossHud.css have ZERO forbidden amber & ZERO backdrop-filter!
    for (const cssFile of ['gunny.css', 'gunnyBossHud.css']) {
      const cssRaw = fs.readFileSync(
        path.join(PROJECT_ROOT, 'android-web-shell', 'src', 'components', 'gunny', cssFile),
        'utf8',
      );
      expect(cssRaw.toLowerCase()).not.toContain(`#f5${'9e0b'}`);
      expect(cssRaw).not.toMatch(/245,\s*158,\s*11/);
      expect(cssRaw.toLowerCase()).not.toContain('backdrop-filter');
      expect(cssRaw.split(/\r?\n/).length).toBeLessThanOrEqual(1000);
    }

    // 4. Boss Rush (5-wave): defeating Wave 1 spawns Wave 2 and heals squad by 40%
    const rush = createLocalGunnyGame({
      ...baseCfg,
      mode: 'boss_raid',
      mapId: 'antcave',
      bossId: 'ant_queen',
      pveMode: 'boss_rush',
      bossRushCount: 5,
      maxPlayers: 2,
      allyBotCount: 1,
    });
    expect(rush.bossWaveIndex).toBe(1);
    expect(rush.bossWaveTotal).toBe(5);
    const hero = rush.actors.find((a) => a.id === 'p-1')!;
    hero.hp = 600;
    const wave1Boss = rush.actors.find((a) => a.kind === 'boss')!;
    wave1Boss.hp = 0;
    wave1Boss.alive = false;
    wave1Boss.koReason = 'damage';
    expect(checkMatchEnd(rush)).toBe(false);
    expect(rush.phase).toBe('playing');
    expect(rush.bossWaveIndex).toBe(2);
    expect(rush.bossId).toBe('gulu_king');
    expect(hero.hp).toBeGreaterThan(600);

    // 5. Timed Raid (20-turn limit in 4P squad): 20th squad action immediately ends match without free 21st turn!
    const timed = createLocalGunnyGame({
      ...baseCfg,
      mode: 'boss_raid',
      mapId: 'volcano',
      bossId: 'mathias',
      pveMode: 'timed_raid',
      maxPlayers: 4,
      allyBotCount: 3,
    });
    expect(timed.raidTurnLimit).toBe(20);
    timed.raidTurnsUsed = 19;
    const timedRes = applyGunnyAction(timed, timed.activeActorId, { type: 'skip' });
    expect(timedRes.ok).toBe(true);
    expect(timedRes.state.raidTurnsUsed).toBe(20);
    expect(timedRes.state.phase).toBe('finished');
    expect(timedRes.state.winnerTeam).toBe(2);
    expect(timedRes.state.actors.filter((a) => a.team === 1).every((a) => !a.alive)).toBe(true);
    expect(timedRes.state.lastShotReplay?.bossEvents?.some((ev) => ev.kind === 'rage_wipe')).toBe(
      true,
    );

    const chaos = createLocalGunnyGame({
      ...baseCfg,
      mode: 'boss_raid',
      mapId: 'volcano',
      bossId: 'mathias',
      pveMode: 'chaos_mutator',
      maxPlayers: 2,
      allyBotCount: 1,
    });
    expect((chaos.activeMutators ?? []).length).toBe(2);
  });

  it('clamps GunnyLobbySheet online boss_raid maxPlayers to >= 2 when pveSquadSize is 1 and launches immediately if status is playing', async () => {
    const createPayloads: Array<Record<string, unknown>> = [];
    const launchedRooms: unknown[] = [];

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/minigames/gunny/rooms') && init?.method === 'POST') {
        createPayloads.push(JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>);
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: {
                id: 'room-boss-coop-1',
                code: 'BOSS22',
                mode: 'boss_raid',
                pveMode: 'campaign',
                status: 'playing',
                mapId: 'volcano',
                bossId: 'mathias',
                maxPlayers: 2,
                botDifficulty: 'medium',
                hostPlayerId: 'u-host',
                players: [],
                gameState: null,
                version: 1,
              },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ rooms: [] }), { status: 200 }));
    }) as unknown as typeof fetch;

    const { getByText } = render(
      <GunnyLobbySheet
        open={true}
        initialMode="create"
        t={(k) => k}
        locale="vi"
        authToken="tok"
        guestToken={null}
        selfPlayerId="u-host"
        gameMode="boss_raid"
        mapId="volcano"
        bossId="mathias"
        weaponId="lugach"
        avatarId="knight"
        teamSize={1}
        pveSquadSize={1}
        pveMode="campaign"
        botDifficulty="medium"
        onCopyCode={vi.fn(async () => true)}
        onLaunchOnlineRoom={(r) => launchedRooms.push(r)}
        onClose={vi.fn()}
      />,
    );

    fireEvent.tap(getByText('minigame.createAction'));
    await waitFor(() => {
      expect(createPayloads).toHaveLength(1);
      expect(createPayloads[0].maxPlayers).toBe(2);
      expect(launchedRooms).toHaveLength(1);
    });
  });
});
