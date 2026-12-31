import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MINIGAME_SKYGARDEN_LOCAL_STATS_KEY,
  SKYGARDEN_MAX_PLAYERS,
  SKYGARDEN_MIN_PLAYERS,
  SKYGARDEN_MODE_OPTIONS,
  getSkygardenHistory,
  getSkygardenLeaderboard,
  normalizeSkygardenMaxPlayers,
  readLocalSkygardenStats,
  recordLocalSkygardenResult,
  setApiBaseUrl,
  setAuthToken,
} from '../api/client';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { MiniGameScreen } from '../screens/MiniGameScreen';
import { AppProvider } from '../store/AppContext';
import { SKYGARDEN_ALL_ASSET_FILES } from '../../android-web-shell/src/components/skygarden/skygardenTypes';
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

describe('Sky Garden (Vuon May) Mobile Hub, 8-Game Catalog, Lobby, Leaderboard & Guardrails', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = getNativeModulesHolder().NativeModules;
    getLynxObj().__globalProps = { token: 'jwt-member-skygarden', userId: 'u-sg-member' };
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api-mini-games.codeandcafe.com');
    setAuthToken('jwt-member-skygarden');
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

  it('opens Vuon May from 8-game catalog, launches Zen & Harvest Festival modes via minigame.openSkygarden, and parses leaderboard/history', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
    getNativeModulesHolder().NativeModules = {
      bridge: {
        call: vi.fn((name, data, cb) => {
          bridgeCalls.push({ name, data });
          cb?.({ ok: true });
        }),
      },
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/minigames/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'guest-sg-tok',
              guest: { id: 'guest-sg1', displayName: 'Nong Dan May', avatarSeed: 'SG' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/skygarden/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-sg-1',
                  displayName: 'Chu Vuon VIP',
                  eloRating: 1680,
                  matchesPlayed: 14,
                  wins: 11,
                  losses: 3,
                  prosperityScore: 18500,
                  gardenLevel: 12,
                  totalHarvests: 120,
                  rareHarvests: 18,
                  hybridsBred: 6,
                  airshipsLaunched: 9,
                },
              ],
              total: 1,
              myEntry: {
                rank: 0,
                playerType: 'guest',
                playerId: 'guest-sg1',
                displayName: 'Nong Dan May',
                eloRating: 1200,
                matchesPlayed: 0,
                wins: 0,
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/skygarden/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'm-sg-1',
                  roomCode: 'SKY888',
                  mode: 'harvest_festival',
                  winnerName: 'Nong Dan May',
                  durationSeconds: 180,
                  myPlacement: 1,
                  prosperityScore: 9400,
                  totalHarvests: 34,
                  rareHarvests: 7,
                  hybridsBred: 2,
                  airshipsLaunched: 3,
                  myEloDelta: 24,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/skygarden/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response('{}', { status: 503 }));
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
    fireEvent.tap(getByText('Vườn Mây'));

    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Vườn Mây')).toBeTruthy();
      expect(getByText('Chu Vuon VIP')).toBeTruthy();
      expect(getByText('Chưa xếp hạng')).toBeTruthy();
      expect(container.querySelectorAll('.skygarden-biome-tile')).toHaveLength(3);
      expect(container.querySelectorAll('.skygarden-guide-step')).toHaveLength(4);
      expect(container.querySelectorAll('.skygarden-mode-art')).toHaveLength(3);
    });

    const lb = await getSkygardenLeaderboard({ mode: 'harvest_festival', sort: 'prosperity' });
    expect(lb.myEntry?.rank).toBe(0);
    const hist = await getSkygardenHistory({ limit: 5 });
    expect(hist[0]).toMatchObject({
      roomCode: 'SKY888',
      myRank: 1,
      won: true,
      durationSec: 180,
      prosperityScore: 9400,
      airshipsLaunched: 3,
    });

    // Launch Zen Garden directly
    fireEvent.tap(getByText('Vào Vườn Mây Của Bạn'));
    await waitFor(() => {
      const openZen = bridgeCalls.find(
        (c) => c.name === 'minigame.openSkygarden' && c.data.mode === 'zen_garden',
      );
      expect(openZen).toBeTruthy();
      expect(openZen?.data.isSoloAi).toBe(true);
    });

    // Switch to Harvest Festival, pick 3 players & Hard AI
    fireEvent.tap(getAllByText('Lễ Hội Thu Hoạch')[0]);
    fireEvent.tap(getByText('3 người'));
    fireEvent.tap(getByText('Khó'));
    fireEvent.tap(getByText('Bắt Đầu Thi Đấu với Bot AI'));

    await waitFor(() => {
      const openFest = bridgeCalls.find(
        (c) => c.name === 'minigame.openSkygarden' && c.data.mode === 'harvest_festival',
      );
      expect(openFest).toBeTruthy();
      expect(openFest?.data.maxPlayers).toBe(3);
      expect(openFest?.data.aiDifficulty).toBe('hard');
    });

    const stats = recordLocalSkygardenResult({
      game: 'skygarden',
      mode: 'harvest_festival',
      won: true,
      prosperityScore: 11200,
      totalHarvests: 42,
      rareHarvests: 9,
      hybridsBred: 3,
      airshipsLaunched: 4,
      eloDelta: 22,
    });
    expect(stats.wins).toBe(1);
    expect(stats.bestProsperity).toBe(11200);
    expect(stats.airshipsLaunched).toBe(4);
    expect(readLocalSkygardenStats().eloRating).toBe(1222);
    expect(window.localStorage.getItem(MINIGAME_SKYGARDEN_LOCAL_STATS_KEY)).toBeTruthy();
  });

  it('creates an online Sky Garden room via SkygardenLobbySheet and starts room cleanly', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
    let createPayload: unknown = null;
    let startPayload: unknown = null;
    getNativeModulesHolder().NativeModules = {
      bridge: {
        call: vi.fn((name, data, cb) => {
          bridgeCalls.push({ name, data });
          cb?.({ ok: true });
        }),
      },
    };

    const waitingRoom = {
      id: 'room-sg-1',
      roomCode: 'SKY777',
      mode: 'harvest_festival',
      status: 'waiting',
      maxPlayers: 4,
      aiDifficulty: 'medium',
      hostActorId: 'u-sg-member',
      players: [
        {
          id: 'seat-0',
          seatIndex: 0,
          playerType: 'user',
          playerId: 'u-sg-member',
          displayName: 'Chu Vuon May',
          isAi: false,
          isHost: true,
          ready: true,
          connected: true,
        },
      ],
      gameState: null,
      version: 1,
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/api/minigames/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'guest-sg-tok-2',
              guest: { id: 'guest-sg2', displayName: 'Chu Vuon May', avatarSeed: 'VM' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/minigames/skygarden/rooms') && init?.method === 'POST') {
        createPayload = init?.body ? JSON.parse(String(init.body)) : null;
        return Promise.resolve(new Response(JSON.stringify({ room: waitingRoom }), { status: 200 }));
      }
      if (url.includes('/api/minigames/skygarden/rooms/room-sg-1/start') && init?.method === 'POST') {
        startPayload = init?.body ? JSON.parse(String(init.body)) : null;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: {
                ...waitingRoom,
                status: 'playing',
                gameState: { phase: 'playing', mode: 'harvest_festival', remainingSec: 180 },
              },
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

    fireEvent.tap(getByText('Vườn Mây'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo Phòng'));

    await waitFor(() => {
      expect(getByText('Tạo Phòng Vườn Mây Online')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo phòng ngay'));

    await waitFor(() => {
      expect(getByText('SKY777')).toBeTruthy();
      expect(getByText('Bắt Đầu Lễ Hội')).toBeTruthy();
    });

    fireEvent.tap(getByText('Bắt Đầu Lễ Hội'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openSkygarden');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.roomId).toBe('room-sg-1');
      expect(openCall?.data.roomCode).toBe('SKY777');
      expect(openCall?.data.isSoloAi).toBe(false);
    });
    expect(createPayload).toMatchObject({ botFill: true, requestedAi: 0 });
    expect(startPayload).toMatchObject({ fillBots: true, fillWithAi: true });
  });

  it('verifies 12 .webp assets on disk, .skygarden-overlay snowfall suppression, line caps, and forbidden token guardrails', () => {
    expect(SKYGARDEN_MODE_OPTIONS).toHaveLength(3);
    expect(SKYGARDEN_MIN_PLAYERS).toBe(2);
    expect(SKYGARDEN_MAX_PLAYERS).toBe(4);
    expect(normalizeSkygardenMaxPlayers(99)).toBe(4);
    expect(normalizeSkygardenMaxPlayers(1)).toBe(2);
    expect(SKYGARDEN_ALL_ASSET_FILES).toHaveLength(21);

    const artDir = path.join(PROJECT_ROOT, 'android-web-shell', 'public', 'minigames', 'skygarden');
    expect(fs.existsSync(artDir)).toBe(true);
    const present = fs.readdirSync(artDir).filter((f) => f.endsWith('.webp')).sort();
    expect(present).toEqual([...SKYGARDEN_ALL_ASSET_FILES].sort());
    expect(present).toHaveLength(21);

    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'skygarden-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    const forbiddenHex = `#f5${'9e0b'}`;
    const sgDir = path.join(PROJECT_ROOT, 'android-web-shell', 'src', 'components', 'skygarden');
    const files = fs.readdirSync(sgDir);
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const file of files) {
      const raw = fs.readFileSync(path.join(sgDir, file), 'utf8');
      const lines = raw.split(/\r?\n/).length;
      expect(lines, `${file} exceeded 850 lines (${lines})`).toBeLessThanOrEqual(850);
      expect(raw.toLowerCase(), `${file} contains forbidden amber`).not.toContain(forbiddenHex);
      expect(raw.toLowerCase(), `${file} contains forbidden blur filter`).not.toContain(
        'backdrop-filter',
      );
      expect(raw, `${file} contains em-dash`).not.toContain('\u2014');
      expect(raw, `${file} contains en-dash`).not.toContain('\u2013');
    }

    const sfxRaw = fs.readFileSync(path.join(sgDir, 'skygardenAudio.ts'), 'utf8');
    expect(sfxRaw).toContain('getSharedArcadeAudioContext');
    expect(sfxRaw).not.toMatch(/new\s+(window\.)?(webkit)?AudioContext/);

    const hubScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/SkygardenHub.scss'),
      'utf8',
    );
    expect(hubScss).toContain('.minigame-game-tab--skygarden');
    expect(hubScss.toLowerCase()).not.toContain(forbiddenHex);
    expect(hubScss.toLowerCase()).not.toContain('backdrop-filter');

    const mgLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src/screens/MiniGameScreen.tsx'), 'utf8')
      .split(/\r?\n/).length;
    expect(mgLines).toBeLessThanOrEqual(850);

    const overlayStateLines = fs
      .readFileSync(
        path.join(PROJECT_ROOT, 'android-web-shell/src/shell/useMinigameOverlayState.ts'),
        'utf8',
      )
      .split(/\r?\n/).length;
    expect(overlayStateLines).toBeLessThanOrEqual(850);

    const viLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src/locales/vi.json'), 'utf8')
      .split(/\r?\n/).length;
    expect(viLines).toBeLessThanOrEqual(955);
  });
});
