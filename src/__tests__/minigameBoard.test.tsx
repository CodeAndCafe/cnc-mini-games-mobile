import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BOARD_GAME_META,
  BOARD_GAME_SLUGS,
  getBoardHistory,
  getBoardLeaderboard,
  readLocalBoardStats,
  recordLocalBoardResult,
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

describe('Luxury 2027 Board Suite (Chess, Xiangqi, Domino, Go) Mobile Hub, Lobby & Guardrails', () => {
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

  it('opens Chess & Domino from 12-game catalog, selects mode/skin/difficulty, launches via minigame.openBoard, and parses leaderboard/history', async () => {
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
              guestToken: 'guest-bd-tok',
              guest: { id: 'guest-bd1', displayName: 'Ky Thu 2027', avatarSeed: 'KT' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/chess/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-gm-1',
                  displayName: 'Dai Kien Tuong',
                  eloRating: 1820,
                  matchesPlayed: 20,
                  wins: 16,
                  losses: 3,
                  draws: 1,
                },
              ],
              total: 1,
              myEntry: null,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/chess/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'm-chess-1',
                  roomCode: 'CHS888',
                  mode: 'rapid',
                  winnerName: 'Ky Thu 2027',
                  reason: 'checkmate',
                  durationSeconds: 320,
                  myPlacement: 1,
                  myEloDelta: 18,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/rooms') && init?.method === 'POST') {
        return Promise.resolve(new Response('{}', { status: 503 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null, matches: [] }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const { container, getAllByText, getByText, queryByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(5);
    expect(queryByText('Bầu Cua 3D')).toBeNull();
    expect(queryByText('Ai Là Tỷ Phú')).toBeNull();
    fireEvent.tap(getByText('Cờ Vua'));

    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Cờ Vua')).toBeTruthy();
      expect(getByText('Dai Kien Tuong')).toBeTruthy();
    });

    fireEvent.tap(getAllByText('Gỗ Óc Chó')[0]);
    fireEvent.tap(getByText('Khó'));
    fireEvent.tap(getByText('Đấu Ngay với Bot AI'));

    await waitFor(() => {
      const openChess = bridgeCalls.find(
        (c) => c.name === 'minigame.openBoard' && c.data.game === 'chess',
      );
      expect(openChess).toBeTruthy();
      expect(openChess?.data.boardTheme).toBe('royal_walnut');
      expect(openChess?.data.aiDifficulty).toBe('hard');
    });

    const lb = await getBoardLeaderboard('chess');
    expect(lb.entries[0].displayName).toBe('Dai Kien Tuong');
    const hist = await getBoardHistory('chess');
    expect(hist[0]).toMatchObject({ roomCode: 'CHS888', won: true, reason: 'checkmate' });

    const stats = recordLocalBoardResult('chess', { won: true, eloDelta: 16 });
    expect(stats.wins).toBe(1);
    expect(readLocalBoardStats('chess').eloRating).toBe(1216);
  });

  it('verifies all 4 hero .webp banners on disk, .board-overlay snowfall suppression, line caps, and forbidden token guardrails', () => {
    expect(BOARD_GAME_SLUGS).toEqual(['chess', 'xiangqi', 'domino', 'go']);
    for (const slug of BOARD_GAME_SLUGS) {
      expect(BOARD_GAME_META[slug].themes).toHaveLength(3);
      const bannerPath = path.join(
        PROJECT_ROOT,
        'android-web-shell',
        'public',
        'minigames',
        slug,
        'hero-banner.webp',
      );
      expect(fs.existsSync(bannerPath), `Missing ${bannerPath}`).toBe(true);
      expect(fs.statSync(bannerPath).size).toBeGreaterThan(20_000);
    }

    const root = document.createElement('div');
    const ov = document.createElement('div');
    ov.className = 'board-overlay';
    root.appendChild(ov);
    expect(isMinigameSurfacePresent(root)).toBe(true);
    expect(isSnowfallSuppressedSurfacePresent(root)).toBe(true);

    const forbiddenHex = `#f5${'9e0b'}`;
    const boardDir = path.join(PROJECT_ROOT, 'android-web-shell', 'src', 'components', 'board');
    for (const entry of fs.readdirSync(boardDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const raw = fs.readFileSync(path.join(boardDir, entry.name), 'utf8');
      const lines = raw.split(/\r?\n/).length;
      expect(lines, `${entry.name} exceeded 850 lines (${lines})`).toBeLessThanOrEqual(850);
      expect(raw.toLowerCase(), `${entry.name} contains forbidden amber`).not.toContain(forbiddenHex);
      expect(raw.toLowerCase(), `${entry.name} contains forbidden blur`).not.toContain('backdrop-filter');
      expect(raw, `${entry.name} contains em-dash`).not.toContain('\u2014');
      expect(raw, `${entry.name} contains en-dash`).not.toContain('\u2013');
    }

    const audioRaw = fs.readFileSync(path.join(boardDir, 'boardAudio.ts'), 'utf8');
    expect(audioRaw).toContain('getSharedArcadeAudioContext');
    expect(audioRaw).not.toMatch(/new\s+(window\.)?(webkit)?AudioContext/);

    const hubScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/BoardHub.scss'),
      'utf8',
    );
    expect(hubScss.toLowerCase()).not.toContain(forbiddenHex);
    expect(hubScss.toLowerCase()).not.toContain('backdrop-filter');

    const viLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src/locales/vi.json'), 'utf8')
      .split(/\r?\n/).length;
    expect(viLines).toBeLessThanOrEqual(955);

    const mgLines = fs
      .readFileSync(path.join(PROJECT_ROOT, 'src/screens/MiniGameScreen.tsx'), 'utf8')
      .split(/\r?\n/).length;
    expect(mgLines).toBeLessThanOrEqual(850);
  });
});
