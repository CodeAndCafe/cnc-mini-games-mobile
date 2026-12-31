import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BAUCUA_MAX_PLAYERS,
  BAUCUA_MIN_PLAYERS,
  BAUCUA_MODE_OPTIONS,
  MINIGAME_BAUCUA_LOCAL_STATS_KEY,
  getBauCuaHistory,
  getBauCuaLeaderboard,
  normalizeBauCuaMaxPlayers,
  readLocalBauCuaStats,
  recordLocalBauCuaResult,
  setApiBaseUrl,
  setAuthToken,
} from '../api/client';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { MiniGameScreen } from '../screens/MiniGameScreen';
import { AppProvider } from '../store/AppContext';
import { BAUCUA_ALL_ASSET_FILES } from '../../android-web-shell/src/components/baucua/baucuaTypes';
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

describe('Bau Cua Tom Ca 3D Mobile Hub, 7-Game Catalog, Lobby, Leaderboard & Guardrails', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = getNativeModulesHolder().NativeModules;
    getLynxObj().__globalProps = { token: 'jwt-member-baucua', userId: 'u-bc-member' };
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api-mini-games.codeandcafe.com');
    setAuthToken('jwt-member-baucua');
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

  it('switches to Bau Cua 3D from 7-game catalog, configures mode/players/AI, renders leaderboard & history, and invokes minigame.openBauCua', async () => {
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
              guestToken: 'guest-bc-tok',
              guest: { id: 'guest-bc1', displayName: 'Vua Bau Cua', avatarSeed: 'BC' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/baucua/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-bc-1',
                  displayName: 'Hieu Bau Cua',
                  eloRating: 1710,
                  matchesPlayed: 20,
                  wins: 15,
                  losses: 5,
                  bestCoins: 6800,
                  totalProfit: 14200,
                  tripleHits: 4,
                  jackpotsWon: 2,
                },
              ],
              total: 1,
              myEntry: {
                rank: 0,
                playerType: 'guest',
                playerId: 'guest-bc1',
                displayName: 'Vua Bau Cua',
                eloRating: 1200,
                matchesPlayed: 0,
                wins: 0,
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/baucua/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'm-bc-1',
                  roomCode: 'TET888',
                  mode: 'festival_chaos',
                  winnerName: 'Vua Bau Cua',
                  roundsPlayed: 10,
                  durationSeconds: 185,
                  myPlacement: 1,
                  finalCoins: 5400,
                  netProfit: 4200,
                  tripleHits: 2,
                  jackpotsWon: 1,
                  myEloDelta: 28,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/baucua/rooms') && init?.method === 'POST') {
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
    fireEvent.tap(getByText('Bầu Cua 3D'));

    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Bầu Cua 3D')).toBeTruthy();
      expect(getByText('Hieu Bau Cua')).toBeTruthy();
      expect(getByText('Chưa xếp hạng')).toBeTruthy();
    });

    // Verify Go wire normalization (rank=0 preserved, myPlacement + durationSeconds mapped)
    const lb = await getBauCuaLeaderboard({ mode: 'festival_chaos', sort: 'jackpots_won' });
    expect(lb.myEntry?.rank).toBe(0);
    const hist = await getBauCuaHistory({ limit: 5 });
    expect(hist[0]).toMatchObject({
      roomCode: 'TET888',
      myRank: 1,
      won: true,
      durationSec: 185,
      tripleHits: 2,
      jackpotsWon: 1,
    });

    // Pick Dealer Duel mode, 8 players, Hard AI and launch Solo AI
    fireEvent.tap(getAllByText('Làm Cái Tranh Tài')[0]);
    fireEvent.tap(getByText('8 người'));
    fireEvent.tap(getByText('Khó'));
    fireEvent.tap(getByText('Lắc Bát Ngay với Bot AI'));

    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openBauCua');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.mode).toBe('dealer_duel');
      expect(openCall?.data.maxPlayers).toBe(8);
      expect(openCall?.data.aiDifficulty).toBe('hard');
      expect(openCall?.data.isSoloAi).toBe(true);
    });

    const stats = recordLocalBauCuaResult({
      game: 'baucua',
      mode: 'festival_chaos',
      won: true,
      coins: 5200,
      netProfit: 4000,
      tripleHits: 2,
      jackpotsWon: 1,
      dealerWins: 0,
      eloDelta: 26,
    });
    expect(stats.wins).toBe(1);
    expect(stats.bestCoins).toBe(5200);
    expect(stats.tripleHits).toBe(2);
    expect(stats.jackpotsWon).toBe(1);
    expect(readLocalBauCuaStats().eloRating).toBe(1226);
    expect(window.localStorage.getItem(MINIGAME_BAUCUA_LOCAL_STATS_KEY)).toBeTruthy();
  });

  it('creates an online Bau Cua room via BaucuaLobbySheet and starts room cleanly', async () => {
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
      id: 'room-bc-1',
      code: 'BC888',
      mode: 'festival_chaos',
      status: 'waiting',
      maxPlayers: 6,
      aiDifficulty: 'medium',
      hostPlayerId: 'u-bc-member',
      players: [
        {
          id: 'seat-0',
          seatIndex: 0,
          playerType: 'user',
          playerId: 'u-bc-member',
          displayName: 'Chu Phong Tet',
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
              guestToken: 'guest-bc-tok-2',
              guest: { id: 'guest-bc2', displayName: 'Chu Phong Tet', avatarSeed: 'CP' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/minigames/baucua/rooms') && init?.method === 'POST') {
        createPayload = init?.body ? JSON.parse(String(init.body)) : null;
        return Promise.resolve(new Response(JSON.stringify({ room: waitingRoom }), { status: 200 }));
      }
      if (url.includes('/api/minigames/baucua/rooms/room-bc-1/start') && init?.method === 'POST') {
        startPayload = init?.body ? JSON.parse(String(init.body)) : null;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: {
                ...waitingRoom,
                status: 'playing',
                gameState: { phase: 'betting', mode: 'festival_chaos', round: 1, totalRounds: 10 },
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

    fireEvent.tap(getByText('Bầu Cua 3D'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo Phòng'));

    await waitFor(() => {
      expect(getByText('Tạo Phòng Bầu Cua 3D Online')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo phòng ngay'));

    await waitFor(() => {
      expect(getByText('BC888')).toBeTruthy();
      expect(getByText('Lắc Bát Bắt Đầu')).toBeTruthy();
    });

    fireEvent.tap(getByText('Lắc Bát Bắt Đầu'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openBauCua');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.roomId).toBe('room-bc-1');
      expect(openCall?.data.roomCode).toBe('BC888');
      expect(openCall?.data.isSoloAi).toBe(false);
    });
    expect(createPayload).toMatchObject({ botFill: true, requestedAi: 0 });
    expect(startPayload).toMatchObject({ fillWithAi: true, fillWithBots: true });
  });

  it('verifies 12 .webp assets on disk, .baucua-overlay snowfall suppression, line limits, and forbidden token guardrails', () => {
    expect(BAUCUA_MODE_OPTIONS).toHaveLength(3);
    expect(BAUCUA_MIN_PLAYERS).toBe(2);
    expect(BAUCUA_MAX_PLAYERS).toBe(8);
    expect(normalizeBauCuaMaxPlayers(99)).toBe(8);
    expect(normalizeBauCuaMaxPlayers(1)).toBe(2);
    expect(BAUCUA_ALL_ASSET_FILES).toHaveLength(12);

    const artDir = path.join(PROJECT_ROOT, 'android-web-shell', 'public', 'minigames', 'baucua');
    expect(fs.existsSync(artDir)).toBe(true);
    const present = fs.readdirSync(artDir).filter((f) => f.endsWith('.webp')).sort();
    expect(present).toEqual([...BAUCUA_ALL_ASSET_FILES].sort());
    expect(present).toHaveLength(12);

    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'baucua-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    const forbiddenHex = `#f5${'9e0b'}`;
    const baucuaDir = path.join(PROJECT_ROOT, 'android-web-shell', 'src', 'components', 'baucua');
    const files = fs.readdirSync(baucuaDir);
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const file of files) {
      const raw = fs.readFileSync(path.join(baucuaDir, file), 'utf8');
      const lines = raw.split(/\r?\n/).length;
      expect(lines, `${file} exceeded 850 lines (${lines})`).toBeLessThanOrEqual(850);
      expect(raw.toLowerCase(), `${file} contains forbidden amber`).not.toContain(forbiddenHex);
      expect(raw.toLowerCase(), `${file} contains forbidden blur filter`).not.toContain('backdrop-filter');
      expect(raw, `${file} contains em-dash`).not.toContain('\u2014');
      expect(raw, `${file} contains en-dash`).not.toContain('\u2013');
    }

    const sfxRaw = fs.readFileSync(path.join(baucuaDir, 'baucuaSoundFx.ts'), 'utf8');
    expect(sfxRaw).toContain('getSharedArcadeAudioContext');
    expect(sfxRaw).not.toMatch(/new\s+(window\.)?(webkit)?AudioContext/);

    const hubScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/BaucuaHub.scss'),
      'utf8',
    );
    expect(hubScss).toContain('.minigame-game-tab--baucua');
    expect(hubScss.toLowerCase()).not.toContain(forbiddenHex);
    expect(hubScss.toLowerCase()).not.toContain('backdrop-filter');

    const mgLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src/screens/MiniGameScreen.tsx'), 'utf8')
      .split(/\r?\n/).length;
    expect(mgLines).toBeLessThanOrEqual(850);

    const viLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src/locales/vi.json'), 'utf8')
      .split(/\r?\n/).length;
    expect(viLines).toBeLessThanOrEqual(955);
  });
});
