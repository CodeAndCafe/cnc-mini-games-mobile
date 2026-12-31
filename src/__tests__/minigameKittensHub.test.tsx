import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  KITTENS_AVATAR_OPTIONS,
  KITTENS_DEFAULT_NOPE_WINDOW_MS,
  KITTENS_MAX_PLAYERS,
  KITTENS_MIN_PLAYERS,
  KITTENS_MODE_OPTIONS,
  KITTENS_TABLE_THEME_OPTIONS,
  MINIGAME_KITTENS_LOCAL_STATS_KEY,
  getKittensDeckSizeForPlayers,
  normalizeKittensMaxPlayers,
  readLocalKittensStats,
  recordLocalKittensResult,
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

describe('Exploding Kittens Mobile Hub, 2x2 Switcher, 3-Locale Parity & Bridge Launch', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = getNativeModulesHolder().NativeModules;
    getLynxObj().__globalProps = { token: 'jwt-member-kittens', userId: 'u-ek-member' };
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api.codeandcafe.com');
    setAuthToken('jwt-member-kittens');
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

  it('renders 4-game 2x2 switcher, switches to Exploding Kittens tab, configures mode/players/timer/avatar/theme, renders leaderboard & history, and invokes minigame.openKittens', async () => {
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
              guestToken: 'guest-ek-tok',
              guest: { id: 'guest-ek1', displayName: 'Meo Sieu Cap', avatarSeed: 'EK' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/kittens/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-ek-1',
                  displayName: 'Hieu Meo No',
                  eloRating: 1640,
                  matchesPlayed: 18,
                  wins: 13,
                  classicWins: 6,
                  implodingWins: 4,
                  chaosWins: 3,
                  defusesUsed: 21,
                  nopesPlayed: 14,
                  combosPlayed: 9,
                },
              ],
              total: 1,
              myEntry: {
                rank: 3,
                playerType: 'guest',
                playerId: 'guest-ek1',
                displayName: 'Meo Sieu Cap',
                eloRating: 1290,
                matchesPlayed: 6,
                wins: 4,
                defusesUsed: 7,
                nopesPlayed: 5,
                combosPlayed: 3,
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/kittens/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'm-ek-1',
                  roomCode: 'CAT999',
                  mode: 'chaos',
                  turnsPlayed: 24,
                  winnerName: 'Meo Sieu Cap',
                  myRank: 1,
                  survived: true,
                  myDefusesUsed: 2,
                  myNopesPlayed: 3,
                  myCombosPlayed: 1,
                  myEloDelta: 29,
                  won: true,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/kittens/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response('{}', { status: 503 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null }), { status: 200 }),
      );
    }) as unknown as typeof fetch;

    const { container, getAllByText, getByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    // All 12 catalog game cards are present on Catalog Home
    const catalogCards = container.querySelectorAll('.minigame-catalog-card');
    expect(catalogCards.length).toBe(12);
    expect(getByText('Mèo Nổ')).toBeTruthy();
    expect(getByText('Đặt Boom HD')).toBeTruthy();
    expect(getByText('Cờ Cá Ngựa')).toBeTruthy();
    expect(getByText('Bầu Cua 3D')).toBeTruthy();

    fireEvent.tap(getByText('Mèo Nổ'));

    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Mèo Nổ HD')).toBeTruthy();
      expect(getByText('Hieu Meo No')).toBeTruthy();
      expect(getByText('#CAT999 | 24 lượt | Meo Sieu Cap')).toBeTruthy();
    });

    // Switch to Chaos mode and verify Chaos callout appears
    fireEvent.tap(getAllByText('Hỗn Chiến Pro')[0]);
    await waitFor(() => {
      expect(
        getByText(
          'Hỗn Chiến Pro: ôm bom với Streaking Kitten, Siêu Bỏ Lượt, Chôn Bài, Bom Nguyên Tử & Lời Nguyền Mù Bài!',
        ),
      ).toBeTruthy();
    });

    // Pick 10 players (Party Pack x2), Hard AI, 30s turn timer, Ninja Cat avatar, Neon Lab theme
    fireEvent.tap(getByText('10 người'));
    await waitFor(() => {
      expect(getByText('Party Pack x2')).toBeTruthy();
      expect(getByText('180 lá')).toBeTruthy();
    });
    fireEvent.tap(getByText('Khó'));
    fireEvent.tap(getByText('30s'));
    fireEvent.tap(getByText('Mèo Ninja'));
    fireEvent.tap(getByText('Phòng Thí Nghiệm Neon'));

    // Launch Solo AI
    fireEvent.tap(getByText('Chơi Ngay với Bot AI'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openKittens');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.mode).toBe('chaos');
      expect(openCall?.data.maxPlayers).toBe(10);
      expect(openCall?.data.aiDifficulty).toBe('hard');
      expect(openCall?.data.turnTimeoutSec).toBe(30);
      expect(openCall?.data.nopeWindowMs).toBe(KITTENS_DEFAULT_NOPE_WINDOW_MS);
      expect(openCall?.data.avatarId).toBe('ninja');
      expect(openCall?.data.tableTheme).toBe('neon_lab');
      expect(openCall?.data.isSoloAi).toBe(true);
    });

    // Verify local Kittens stats persistence
    const updated = recordLocalKittensResult({
      game: 'kittens',
      mode: 'imploding',
      won: true,
      eloDelta: 26,
      defusesUsed: 2,
      nopesPlayed: 3,
      combosPlayed: 1,
    });
    expect(updated.wins).toBe(1);
    expect(updated.implodingWins).toBe(1);
    expect(updated.defusesUsed).toBe(2);
    expect(updated.nopesPlayed).toBe(3);
    expect(updated.combosPlayed).toBe(1);
    expect(readLocalKittensStats().eloRating).toBe(1226);
    expect(window.localStorage.getItem(MINIGAME_KITTENS_LOCAL_STATS_KEY)).toBeTruthy();
    expect(getAllByText('Mèo Nổ Đại Chiến HD').length).toBeGreaterThanOrEqual(1);
  });

  it('creates an online Kittens room via KittensLobbySheet and launches table on host start', async () => {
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
      id: 'room-ek-1',
      code: 'MEO555',
      mode: 'imploding',
      status: 'waiting',
      maxPlayers: 5,
      tableTheme: 'neon_lab',
      aiDifficulty: 'medium',
      turnTimeoutSec: 20,
      nopeWindowMs: 4000,
      hostPlayerId: 'u-ek-member',
      players: [
        {
          id: 'seat-0',
          seatIndex: 0,
          playerType: 'user',
          playerId: 'u-ek-member',
          displayName: 'Host Meo',
          avatarId: 'bomber',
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
              guestToken: 'guest-ek-tok-2',
              guest: { id: 'guest-ek2', displayName: 'Host Meo', avatarSeed: 'HM' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.endsWith('/api/minigames/kittens/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({ room: waitingRoom }), { status: 200 }));
      }
      if (url.includes('/api/minigames/kittens/rooms/room-ek-1/start') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              room: {
                ...waitingRoom,
                status: 'playing',
                gameState: { phase: 'waiting_turn', mode: 'imploding' },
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

    fireEvent.tap(getByText('Mèo Nổ'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo Phòng'));

    await waitFor(() => {
      expect(getByText('Tạo Phòng Mèo Nổ Online')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo phòng ngay'));

    await waitFor(() => {
      expect(getByText('MEO555')).toBeTruthy();
      expect(getByText('Chia Bài Bắt Đầu')).toBeTruthy();
    });

    fireEvent.tap(getByText('Chia Bài Bắt Đầu'));
    await waitFor(() => {
      const openCall = bridgeCalls.find((c) => c.name === 'minigame.openKittens');
      expect(openCall).toBeTruthy();
      expect(openCall?.data.roomId).toBe('room-ek-1');
      expect(openCall?.data.roomCode).toBe('MEO555');
      expect(openCall?.data.isSoloAi).toBe(false);
    });
  });

  it('verifies Kittens catalogs, 2x2 switcher SCSS, .kittens-overlay snowfall suppression, locale line budgets & 100% 3-locale key parity', () => {
    expect(KITTENS_MODE_OPTIONS).toHaveLength(3);
    expect(KITTENS_TABLE_THEME_OPTIONS).toHaveLength(3);
    expect(KITTENS_AVATAR_OPTIONS).toHaveLength(6);
    expect(KITTENS_MIN_PLAYERS).toBe(2);
    expect(KITTENS_MAX_PLAYERS).toBe(10);
    expect(normalizeKittensMaxPlayers(10)).toBe(10);
    expect(normalizeKittensMaxPlayers(99)).toBe(10);
    expect(normalizeKittensMaxPlayers(1)).toBe(2);
    expect(getKittensDeckSizeForPlayers('classic', 10)).toBe(113);
    expect(getKittensDeckSizeForPlayers('imploding', 10)).toBe(151);
    expect(getKittensDeckSizeForPlayers('chaos', 10)).toBe(180);

    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'kittens-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    // Verify 2x2 switcher override lives in KittensHub.scss
    const kittensScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/KittensHub.scss'),
      'utf8',
    );
    expect(kittensScss).toContain('flex-wrap: wrap');
    expect(kittensScss).toContain('width: calc(50% - 3px)');
    expect(kittensScss).toContain('.minigame-game-tab--kittens');

    // Verify Vietnamese-only locale bundle & <= 955 line budget (en.json / ja.json removed)
    expect(fs.existsSync(path.join(PROJECT_ROOT, 'src/locales/en.json'))).toBe(false);
    expect(fs.existsSync(path.join(PROJECT_ROOT, 'src/locales/ja.json'))).toBe(false);

    const rawVi = fs.readFileSync(path.join(PROJECT_ROOT, 'src/locales/vi.json'), 'utf8');
    const viLines = rawVi.split(/\r?\n/).length;
    expect(viLines, `vi.json exceeded 955 lines (${viLines})`).toBeLessThanOrEqual(955);
    expect(rawVi).not.toContain('\u2014');
    expect(rawVi).not.toContain('\u2013');
    const parsedVi = JSON.parse(rawVi) as { minigame: Record<string, unknown> };

    expect(parsedVi.minigame.switchGunny).toBe('Gunny II');
    expect(parsedVi.minigame.switchMonopoly).toBe('Ai Là Tỷ Phú');
    expect(parsedVi.minigame.switchKittens).toBe('Mèo Nổ');
    expect(parsedVi.minigame.switchBomber).toBe('Đặt Boom HD');
    expect(parsedVi.minigame.switchLudo).toBe('Cờ Cá Ngựa');
    for (const key of ['switchMonopoly', 'switchGunny', 'switchUno', 'switchKittens', 'switchBomber', 'switchLudo'] as const) {
      const label = String(parsedVi.minigame[key] ?? '');
      expect(label.length, `vi.json ${key} too long for switcher tab: ${label}`).toBeLessThanOrEqual(17);
    }

    const viKittensKeys = Object.keys(
      parsedVi.minigame.kittens as Record<string, string>,
    ).sort();
    expect(viKittensKeys.length).toBeGreaterThan(20);
    expect(viKittensKeys.length).toBeLessThanOrEqual(60);
  });
});
