import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BOMBER_CHARACTER_OPTIONS,
  BOMBER_MAP_OPTIONS,
  BOMBER_STAGE_OPTIONS,
  MINIGAME_BOMBER_EGGS_KEY,
  MINIGAME_BOMBER_LOCAL_STATS_KEY,
  getBomberLeaderboard,
  readLocalBomberStats,
  readUnlockedBomberEggs,
  recordLocalBomberResult,
  setApiBaseUrl,
  setAuthToken,
} from '../api/client';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { MiniGameScreen } from '../screens/MiniGameScreen';
import { AppProvider } from '../store/AppContext';
import {
  BOMBER_ALL_ASSET_FILES,
} from '../../android-web-shell/src/components/bomber/bomberSpriteAtlas';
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

describe('Bomber HD Mobile Hub, 5-Game Switcher, Secret Stage #11, Lobby & Snowfall Suppression', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = getNativeModulesHolder().NativeModules;
    getLynxObj().__globalProps = { token: 'jwt-member-bomber', userId: 'u-bm-member' };
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api-mini-games.codeandcafe.com');
    setAuthToken('jwt-member-bomber');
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

  it('switches to Đặt Boom HD, unlocks secret stage #11 via 7x badge tap, picks character/free stage, renders leaderboard & history, and invokes minigame.openBomber', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
    getNativeModulesHolder().NativeModules = {
      bridge: {
        call: vi.fn((name, data, cb) => {
          bridgeCalls.push({ name, data });
          cb?.({ ok: true });
        }),
      },
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/minigames/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'guest-bm-tok',
              guest: { id: 'guest-bm1', displayName: 'Vua Dat Boom', avatarSeed: 'BM' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/bomber/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-bm-1',
                  displayName: 'Hieu Bomber',
                  eloRating: 1680,
                  matchesPlayed: 22,
                  wins: 17,
                  campaignBestStage: 11,
                  bossKills: 6,
                  totalKills: 95,
                  easterEggsTotal: 10,
                },
              ],
              total: 1,
              myEntry: {
                rank: 2,
                playerType: 'guest',
                playerId: 'guest-bm1',
                displayName: 'Vua Dat Boom',
                eloRating: 1320,
                matchesPlayed: 8,
                wins: 5,
                campaignBestStage: 5,
                bossKills: 1,
                totalKills: 28,
                easterEggsTotal: 3,
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/bomber/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'm-bm-1',
                  mode: 'campaign',
                  mapId: 'lava_forge',
                  stageReached: 5,
                  winnerName: 'Vua Dat Boom',
                  myRank: 1,
                  score: 4850,
                  kills: 0,
                  monstersKilled: 11,
                  bossKilled: true,
                  easterEggsFound: 2,
                  myEloDelta: 24,
                  won: true,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null, matches: [] }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const { container, getAllByText, getByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(12);
    fireEvent.tap(getByText('Đặt Boom HD'));

    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Đặt Boom HD')).toBeTruthy();
      expect(getByText('Hieu Bomber')).toBeTruthy();
      expect(getByText('4850 điểm | 11 hạ')).toBeTruthy();
    });

    // Character picker renders real 2D character portraits (char_*.webp)
    const charPortraits = container.querySelectorAll('.bomber-char-portrait');
    expect(charPortraits).toHaveLength(6);
    expect(charPortraits[0]?.getAttribute('src')).toBe('./minigames/bomber/char_classic.webp');

    // Enable Free Stage Mode -> select Stage 5 (Boss)
    fireEvent.tap(getByText('Chế Độ Tự Do (Chọn mọi màn 1-10)'));
    fireEvent.tap(getByText('5'));
    await waitFor(() => {
      expect(getByText('Màn 5: Hầm Mỏ Dung Nham')).toBeTruthy();
    });

    // Tap hero badge 7x to unlock Secret Stage #11 and persist dont_press_red + stage11DirectUnlock
    const heroBadge = getByText('ĐẶT BOOM ARCADE HD');
    for (let i = 0; i < 7; i += 1) {
      fireEvent.tap(heroBadge);
    }
    await waitFor(() => {
      expect(getByText('Đã mở khóa Màn Bí Mật #11: Phòng Server 404!')).toBeTruthy();
    });
    const afterHeroTapEggs = JSON.parse(window.localStorage.getItem(MINIGAME_BOMBER_EGGS_KEY) || '{}');
    expect(afterHeroTapEggs).toMatchObject({
      unlocked: ['dont_press_red'],
      stage11DirectUnlock: true,
    });
    fireEvent.tap(getByText('#11'));
    await waitFor(() => {
      expect(getByText('Màn Bí Mật #11: Server 404')).toBeTruthy();
    });

    // Pick Glitch secret agent + Hard AI and launch Campaign Stage #11
    fireEvent.tap(getByText('Đặc Vụ 404'));
    fireEvent.tap(getByText('Khó'));
    fireEvent.tap(getByText('Chơi Màn 11 Ngay'));

    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openBomber');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.mode).toBe('campaign');
      expect(openCall?.data.stage).toBe(11);
      expect(openCall?.data.mapId).toBe('server_404');
      expect(openCall?.data.characterId).toBe('glitch');
      expect(openCall?.data.aiDifficulty).toBe('hard');
    });

    // Seed structured egg progress (as written by bomberEasterEggs.ts) before calling recordLocalBomberResult
    window.localStorage.setItem(
      MINIGAME_BOMBER_EGGS_KEY,
      JSON.stringify({
        unlocked: ['rubber_duck'],
        selfKills: 2,
        bugShards: 2,
        stage11DirectUnlock: true,
      }),
    );

    // Verify local Bomber stats + Easter Eggs persistence under cnc_ keys without clobbering fields
    const stats = recordLocalBomberResult({
      game: 'bomber',
      mode: 'campaign',
      stage: 5,
      won: true,
      score: 4200,
      eloDelta: 22,
      monstersKilled: 9,
      bossKilled: true,
      easterEggsFound: ['phin_coffee_rush', 'domino_oppenheimer'],
    });
    expect(stats.wins).toBe(1);
    expect(stats.campaignBestStage).toBe(6);
    expect(stats.bossKills).toBe(1);
    expect(readLocalBomberStats().eloRating).toBe(1222);
    expect(readUnlockedBomberEggs()).toEqual([
      'rubber_duck',
      'phin_coffee_rush',
      'domino_oppenheimer',
    ]);
    const persistedEggObj = JSON.parse(window.localStorage.getItem(MINIGAME_BOMBER_EGGS_KEY) || '{}');
    expect(persistedEggObj).toMatchObject({
      selfKills: 2,
      bugShards: 2,
      stage11DirectUnlock: true,
      unlocked: ['rubber_duck', 'phin_coffee_rush', 'domino_oppenheimer'],
    });
    expect(window.localStorage.getItem(MINIGAME_BOMBER_LOCAL_STATS_KEY)).toBeTruthy();
    expect(getAllByText('Đặt Boom Đại Chiến HD').length).toBeGreaterThanOrEqual(1);
  });

  it('creates an online Bomber room via BomberLobbySheet and launches arena on host start', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
    getNativeModulesHolder().NativeModules = {
      bridge: {
        call: vi.fn((name, data, cb) => {
          bridgeCalls.push({ name, data });
          cb?.({ ok: true });
        }),
      },
    };

    const waitingRoom = {
      id: 'room-bm-1',
      code: 'BOM777',
      mode: 'online_pvp',
      mapId: 'portal_lab',
      status: 'waiting',
      maxPlayers: 4,
      aiDifficulty: 'medium',
      hostPlayerId: 'u-bm-member',
      players: [
        {
          id: 'seat-0',
          seatIndex: 0,
          playerType: 'user',
          playerId: 'u-bm-member',
          displayName: 'Host Bomber',
          characterId: 'classic',
          isAi: false,
          isHost: true,
          ready: true,
          connected: true,
        },
      ],
      gameState: null,
      version: 1,
    };

    let startPayload: Record<string, unknown> | null = null;
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/minigames/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'guest-bm-tok-2',
              guest: { id: 'guest-bm2', displayName: 'Host Bomber', avatarSeed: 'HB' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/minigames/bomber/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({ room: waitingRoom }), { status: 200 }));
      }
      if (url.includes('/api/minigames/bomber/rooms/room-bm-1/start') && init?.method === 'POST') {
        startPayload = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: {
                ...waitingRoom,
                status: 'playing',
                gameState: { phase: 'playing', mapId: 'portal_lab' },
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/bomber/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-pvp-only',
                  displayName: 'PvP Only',
                  eloRating: 1450,
                  campaignBestStage: 0,
                },
              ],
              total: 1,
              myEntry: null,
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null, matches: [] }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const { getByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    fireEvent.tap(getByText('Đặt Boom HD'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo Phòng'));

    await waitFor(() => {
      expect(getByText('Tạo Phòng Đặt Boom Online')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo phòng ngay'));

    await waitFor(() => {
      expect(getByText('BOM777')).toBeTruthy();
      expect(getByText('Nổ Súng Bắt Đầu')).toBeTruthy();
    });

    fireEvent.tap(getByText('Nổ Súng Bắt Đầu'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openBomber');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.roomId).toBe('room-bm-1');
      expect(openCall?.data.roomCode).toBe('BOM777');
      expect(openCall?.data.isSoloAi).toBe(false);
    });
    expect(startPayload).toEqual({ fillWithBots: true });
    const pvpLb = await getBomberLeaderboard({ mode: 'pvp' });
    expect(pvpLb.entries[0]?.campaignBestStage).toBe(0);
  });

  it('verifies Bomber catalogs, 27 .webp assets on disk, .bomber-overlay snowfall suppression, and strict file guardrails', () => {
    expect(BOMBER_STAGE_OPTIONS).toHaveLength(11);
    expect(BOMBER_STAGE_OPTIONS.find((s) => s.stage === 7)?.mapId).toBe('portal_lab');
    expect(BOMBER_MAP_OPTIONS).toHaveLength(7);
    expect(BOMBER_CHARACTER_OPTIONS).toHaveLength(6);
    expect(BOMBER_ALL_ASSET_FILES).toHaveLength(27);

    // All 27 Bomber .webp assets (2 hub + 6 chars + 9 enemies + 3 bosses + 7 backdrops) exist on disk
    const bomberArtDir = path.join(PROJECT_ROOT, 'android-web-shell', 'public', 'minigames', 'bomber');
    expect(fs.existsSync(bomberArtDir)).toBe(true);
    const present = fs.readdirSync(bomberArtDir).filter((f) => f.endsWith('.webp')).sort();
    expect(present).toEqual([...BOMBER_ALL_ASSET_FILES].sort());
    expect(present).toHaveLength(27);

    // Every non-test file in android-web-shell/src/components/bomber/ <= 850 lines, 0 forbidden amber hex, 0 em/en-dashes
    const forbiddenHex = `#f5${'9e0b'}`;
    const bomberCompDir = path.join(PROJECT_ROOT, 'android-web-shell', 'src', 'components', 'bomber');
    const bomberFiles = fs.readdirSync(bomberCompDir);
    expect(bomberFiles.length).toBeGreaterThanOrEqual(16);
    for (const file of bomberFiles) {
      const raw = fs.readFileSync(path.join(bomberCompDir, file), 'utf8');
      const lines = raw.split(/\r?\n/).length;
      expect(lines, `${file} has ${lines} lines (> 850)`).toBeLessThanOrEqual(850);
      expect(raw.toLowerCase(), `${file} contains forbidden amber hex`).not.toContain(forbiddenHex);
      expect(raw, `${file} contains em-dash`).not.toContain('\u2014');
      expect(raw, `${file} contains en-dash`).not.toContain('\u2013');
    }

    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'bomber-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    const bomberScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/BomberHub.scss'),
      'utf8',
    );
    expect(bomberScss).toContain('.minigame-game-tab--bomber');
    expect(bomberScss).toContain('.bomber-char-portrait');
    expect(bomberScss).not.toContain(forbiddenHex);
    expect(bomberScss).not.toContain('\u2014');
    expect(bomberScss).not.toContain('\u2013');

    const miniGameScreen = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/MiniGameScreen.tsx'),
      'utf8',
    );
    expect(miniGameScreen.split(/\r?\n/).length).toBeLessThanOrEqual(1000);
  });
});
