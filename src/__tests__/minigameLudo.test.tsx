import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LUDO_MODE_OPTIONS,
  LUDO_THEME_OPTIONS,
  MINIGAME_LUDO_LOCAL_STATS_KEY,
  normalizeLudoSeatColor,
  readLocalLudoStats,
  recordLocalLudoResult,
  setApiBaseUrl,
  setAuthToken,
} from '../api/client';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { MiniGameScreen } from '../screens/MiniGameScreen';
import { AppProvider } from '../store/AppContext';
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

describe('Ludo (Co Ca Ngua HD) Mobile Hub, 6-Game 3x2 Switcher & Bridge Launch', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = getNativeModulesHolder().NativeModules;
    getLynxObj().__globalProps = {};
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api-mini-games.codeandcafe.com');
    setAuthToken(null);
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

  it('switches to Cờ Cá Ngựa tab, configures Turbo mode/players/AI/theme, renders leaderboard & history, and invokes minigame.openLudo', async () => {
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
              guestToken: 'guest-ludo-tok',
              guest: { id: 'guest-ld1', displayName: 'Ky Si Ca Ngua', avatarSeed: 'LD' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/ludo/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-ld-1',
                  displayName: 'Hieu Ca Ngua',
                  eloRating: 1625,
                  matchesPlayed: 14,
                  wins: 10,
                  losses: 4,
                  totalCaptures: 32,
                  totalHorsesFinished: 49,
                  bestScore: 5400,
                },
              ],
              total: 1,
              myEntry: {
                rank: 2,
                playerType: 'guest',
                playerId: 'guest-ld1',
                displayName: 'Ky Si Ca Ngua',
                eloRating: 1280,
                matchesPlayed: 4,
                wins: 3,
                totalCaptures: 9,
                totalHorsesFinished: 14,
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/ludo/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'm-ld-1',
                  mode: 'classic_vn',
                  boardTheme: 'jade_cafe',
                  winnerName: 'Ky Si Ca Ngua',
                  totalTurns: 38,
                  totalCaptures: 5,
                  myRank: 1,
                  horsesFinished: 4,
                  captures: 3,
                  score: 3900,
                  myEloDelta: 22,
                  won: true,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/ludo/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response('{}', { status: 503 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null, matches: [] }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const { container, getByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(12);
    fireEvent.tap(getByText('Cờ Cá Ngựa'));

    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Cờ Cá Ngựa HD')).toBeTruthy();
      expect(getByText('Hieu Ca Ngua')).toBeTruthy();
      expect(getByText('Truyền Thống VN | 4/4 ngựa | 3 đá | 38 lượt')).toBeTruthy();
    });

    fireEvent.tap(getByText('Turbo Siêu Tốc'));
    fireEvent.tap(getByText('2 người'));
    fireEvent.tap(getByText('Khó'));
    fireEvent.tap(getByText('Neon Đêm Đô Thị'));
    fireEvent.tap(getByText('Chơi Ngay với Bot AI'));

    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openLudo');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.mode).toBe('turbo_arcade');
      expect(openCall?.data.maxPlayers).toBe(2);
      expect(openCall?.data.aiDifficulty).toBe('hard');
      expect(openCall?.data.boardTheme).toBe('neon_arcade');
      expect(openCall?.data.isSoloAi).toBe(true);
    });

    const stats = recordLocalLudoResult({
      game: 'ludo',
      mode: 'turbo_arcade',
      won: true,
      score: 4100,
      eloDelta: 24,
      horsesFinished: 4,
      captures: 3,
    });
    expect(stats.wins).toBe(1);
    expect(stats.totalCaptures).toBe(3);
    expect(stats.totalHorsesFinished).toBe(4);
    expect(readLocalLudoStats().eloRating).toBe(1224);
    expect(window.localStorage.getItem(MINIGAME_LUDO_LOCAL_STATS_KEY)).toBeTruthy();
  });

  it('creates an online Ludo room via LudoLobbySheet and posts fillWithBots on host start', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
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
      id: 'room-ld-1',
      code: 'LUD888',
      mode: 'classic_vn',
      boardTheme: 'royal_wood',
      status: 'waiting',
      maxPlayers: 4,
      aiDifficulty: 'medium',
      hostPlayerId: 'guest-ld2',
      players: [
        {
          id: 'seat-0',
          seatIndex: 0,
          seatColor: 'red',
          playerType: 'guest',
          playerId: 'guest-ld2',
          displayName: 'Host Ca Ngua',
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
              guestToken: 'guest-ld-tok-2',
              guest: { id: 'guest-ld2', displayName: 'Host Ca Ngua', avatarSeed: 'HC' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/minigames/ludo/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({ room: waitingRoom }), { status: 200 }));
      }
      if (url.includes('/api/minigames/ludo/rooms/room-ld-1/start') && init?.method === 'POST') {
        startPayload = init?.body ? JSON.parse(String(init.body)) : null;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: {
                ...waitingRoom,
                status: 'playing',
                gameState: { phase: 'rolling', mode: 'classic_vn' },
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

    fireEvent.tap(getByText('Cờ Cá Ngựa'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo Phòng'));

    await waitFor(() => {
      expect(getByText('Tạo Phòng Cờ Cá Ngựa Online')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo phòng ngay'));

    await waitFor(() => {
      expect(getByText('LUD888')).toBeTruthy();
      expect(getByText('Tung Xúc Xắc Bắt Đầu')).toBeTruthy();
    });

    fireEvent.tap(getByText('Tung Xúc Xắc Bắt Đầu'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openLudo');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.roomId).toBe('room-ld-1');
      expect(openCall?.data.roomCode).toBe('LUD888');
      expect(openCall?.data.isSoloAi).toBe(false);
    });
    expect(startPayload).toEqual({ fillWithBots: true });
  });

  it('verifies Ludo catalogs, canonical CCW seat fallback, .ludo-overlay snowfall suppression, LudoHub.scss, and line limits', () => {
    expect(LUDO_MODE_OPTIONS).toHaveLength(2);
    expect(LUDO_THEME_OPTIONS).toHaveLength(4);
    expect([0, 1, 2, 3].map((i) => normalizeLudoSeatColor('', i))).toEqual([
      'red',
      'blue',
      'yellow',
      'green',
    ]);

    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'ludo-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    const ludoScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/LudoHub.scss'),
      'utf8',
    );
    expect(ludoScss).toContain('.minigame-game-tab--ludo');
    expect(ludoScss).not.toContain('#f59e0b');

    const miniGameScreen = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/MiniGameScreen.tsx'),
      'utf8',
    );
    expect(miniGameScreen.split(/\r?\n/).length).toBeLessThanOrEqual(850);
  });
});
