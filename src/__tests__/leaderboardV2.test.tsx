import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  computeArcadePower,
  computeRankTier,
  getArcadeLeaderboard,
  getArcadeProfileRanks,
  getBomberLeaderboard,
  getGunnyHistory,
  getGunnyLeaderboard,
  getKittensLeaderboard,
  getLudoLeaderboard,
  getMonopolyHistory,
  getMonopolyLeaderboard,
  getUnoLeaderboard,
  normalizeLeaderboardRank,
  saveStoredGuestToken,
  setApiBaseUrl,
  setAuthToken,
} from '../api/client';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { isWinterSnowSeason } from '../lib/winterSeason';
import { ArcadeLeaderboardScreen } from '../screens/ArcadeLeaderboardScreen';
import { MiniGameScreen } from '../screens/MiniGameScreen';
import { AppearanceLanguageSheet } from '../screens/auth/AppearanceLanguageSheet';
import { ProfileScreen } from '../screens/auth/ProfileScreen';
import { AppProvider } from '../store/AppContext';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

function getLynxObj(): Record<string, unknown> {
  const g = globalThis as unknown as { lynx?: Record<string, unknown> };
  if (!g.lynx) g.lynx = {};
  return g.lynx;
}

describe('Leaderboard & Ranking v2: Canonical 7-Tier ELO, Global Hall of Fame, 6-Game Parity & Guardrails', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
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
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('computes exact 7-tier ELO thresholds, progressPct, rank-0 safety, and Arcade Power formula', () => {
    expect(computeRankTier(0)).toEqual({
      id: 'bronze',
      labelVi: 'Đồng',
      minElo: 0,
      nextTierElo: 1150,
      progressPct: 0,
    });
    expect(computeRankTier(1149)).toMatchObject({ id: 'bronze', progressPct: 99 });
    expect(computeRankTier(1150)).toEqual({
      id: 'silver',
      labelVi: 'Bạc',
      minElo: 1150,
      nextTierElo: 1300,
      progressPct: 0,
    });
    expect(computeRankTier(1299)).toMatchObject({ id: 'silver', progressPct: 99 });
    expect(computeRankTier(1300)).toMatchObject({ id: 'gold', labelVi: 'Vàng', nextTierElo: 1450, progressPct: 0 });
    expect(computeRankTier(1450)).toMatchObject({ id: 'platinum', labelVi: 'Bạch Kim', nextTierElo: 1600, progressPct: 0 });
    expect(computeRankTier(1600)).toMatchObject({ id: 'diamond', labelVi: 'Kim Cương', nextTierElo: 1800, progressPct: 0 });
    expect(computeRankTier(1800)).toMatchObject({ id: 'master', labelVi: 'Cao Thủ', nextTierElo: 2000, progressPct: 0 });
    expect(computeRankTier(2000)).toEqual({
      id: 'challenger',
      labelVi: 'Thách Đấu',
      minElo: 2000,
      nextTierElo: null,
      progressPct: 100,
    });
    expect(computeRankTier(2650)).toMatchObject({ id: 'challenger', progressPct: 100 });

    // Unranked myEntry rank 0 is NEVER coerced to 1
    expect(normalizeLeaderboardRank(0, 0)).toBe(0);
    expect(normalizeLeaderboardRank(undefined, 0)).toBe(0);
    expect(normalizeLeaderboardRank(-2, 0)).toBe(0);
    expect(normalizeLeaderboardRank(undefined, 4)).toBe(4);
    expect(normalizeLeaderboardRank(7, 0)).toBe(7);

    // Canonical global Arcade Power formula
    const p1 = computeArcadePower([1400, 1600, 1500], 20);
    // avgElo = 1500, bestElo = 1600, round(1500*0.65 + 1600*0.35)=1535, + 2*45 (=90) + min(150, 40) = 1665
    expect(p1).toEqual({ avgElo: 1500, bestElo: 1600, arcadePower: 1665 });
    // Cap totalWins bonus at 150
    const pCap = computeArcadePower([1200], 500);
    expect(pCap).toEqual({ avgElo: 1200, bestElo: 1200, arcadePower: 1350 });
  });

  it('preserves rank 0 on unranked myEntry and sends full v2 query params across all 6 games + global APIs', async () => {
    const requestedUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);

      if (url.includes('/api/minigames/profile/ranks')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              overall: {
                rank: 0,
                playerType: 'guest',
                playerId: 'g-unranked',
                displayName: 'Newbie',
                arcadePower: 1200,
                avgElo: 1200,
                bestElo: 1200,
                totalMatches: 0,
                totalWins: 0,
                gamesPlayedCount: 0,
              },
              totalArcadePlayers: 42,
              games: {
                monopoly: { game: 'monopoly', ranked: false, rank: 0, elo: 1200, matches: 0, wins: 0 },
              },
            }),
            { status: 200 },
          ),
        );
      }

      if (url.includes('/monopoly/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  id: 'mp-h1',
                  roomCode: 'MP001',
                  mode: 'solo_ai',
                  ruleMode: 'official',
                  winnerName: 'Ty Phu',
                  totalTurns: 42,
                  durationSeconds: 240,
                  myPlacement: 1,
                  myScore: 9500,
                  myNetWorth: 24500,
                  myEloDelta: 22,
                },
                {
                  id: 'mp-h2',
                  roomCode: 'MP002',
                  mode: 'online_pvp',
                  ruleMode: 'official',
                  winnerName: 'Boss',
                  totalTurns: 55,
                  durationSeconds: 180,
                  myPlacement: 3,
                  myScore: 4100,
                  myNetWorth: 8000,
                  myEloDelta: -14,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }

      if (url.includes('/gunny/history')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              matches: [
                {
                  id: 'gn-h1',
                  roomCode: 'GN999',
                  mode: 'boss_raid',
                  pveMode: 'nightmare',
                  winnerName: 'Xa Thu',
                  durationSeconds: 120,
                  myRank: 1,
                  score: 8800,
                  damageDealt: 4200,
                  pitKos: 2,
                  bossKilled: true,
                  myEloDelta: 28,
                  won: true,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            entries: [
              {
                rank: 1,
                playerType: 'user',
                playerId: 'top-1',
                displayName: 'Top Master',
                elo: 1850,
                eloRating: 1850,
                arcadePower: 1920,
                avgElo: 1810,
                bestElo: 1900,
                totalMatches: 40,
                totalWins: 30,
                gamesPlayed: 40,
                matchesPlayed: 40,
                wins: 30,
                gamesPlayedCount: 4,
                bestGame: 'gunny',
              },
            ],
            total: 50,
            myEntry: {
              rank: 0,
              playerType: 'guest',
              playerId: 'g-unranked',
              displayName: 'Newbie',
              elo: 1200,
              eloRating: 1200,
              arcadePower: 1200,
              gamesPlayed: 0,
              matchesPlayed: 0,
              wins: 0,
            },
          }),
          { status: 200 },
        ),
      );
    }) as unknown as typeof fetch;

    const [mp, gn, un, ek, bm, ld, gl, pr, mpHist, gnHist] = await Promise.all([
      getMonopolyLeaderboard({ filter: 'member', mode: 'online_pvp', sort: 'best_streak', search: 'hieu', offset: 10 }),
      getGunnyLeaderboard({ filter: 'member', mode: 'nightmare', sort: 'total_kills', search: 'ga' }),
      getUnoLeaderboard({ filter: 'member', mode: 'no_mercy', sort: 'mercy_kos', search: 'uno' }),
      getKittensLeaderboard({ filter: 'guest', mode: 'chaos', sort: 'combos_played', search: 'meo' }),
      getBomberLeaderboard({ filter: 'member', mode: 'ai_battle', sort: 'boss_kills', search: 'boom' }),
      getLudoLeaderboard({ filter: 'member', mode: 'turbo_arcade', sort: 'captures', search: 'ngua' }),
      getArcadeLeaderboard({ filter: 'member', game: 'gunny', sort: 'avg_elo', search: 'pro', limit: 25, offset: 5 }),
      getArcadeProfileRanks({ guestToken: 'g-tok' }),
      getMonopolyHistory({ limit: 6 }),
      getGunnyHistory({ limit: 6 }),
    ]);

    expect(mp.myEntry?.rank).toBe(0);
    expect(gn.myEntry?.rank).toBe(0);
    expect(un.myEntry?.rank).toBe(0);
    expect(ek.myEntry?.rank).toBe(0);
    expect(bm.myEntry?.rank).toBe(0);
    expect(ld.myEntry?.rank).toBe(0);
    expect(gl.myEntry?.rank).toBe(0);
    expect(pr.overall?.rank).toBe(0);
    expect(pr.games.monopoly.rank).toBe(0);

    expect(mp.entries[0].rankTier.id).toBe('master');
    expect(gl.entries[0].rankTier.id).toBe('master');
    expect(mpHist).toHaveLength(2);
    expect(mpHist[0]).toMatchObject({ roomCode: 'MP001', myRank: 1, won: true, durationSec: 240 });
    expect(mpHist[1]).toMatchObject({ roomCode: 'MP002', myRank: 3, won: false, durationSec: 180 });
    expect(gnHist).toHaveLength(1);
    expect(gnHist[0]).toMatchObject({ roomCode: 'GN999', bossCleared: true, durationSec: 120 });

    expect(requestedUrls.some((u) => u.includes('/monopoly/leaderboard') && u.includes('mode=online_pvp') && u.includes('search=hieu'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/gunny/leaderboard') && u.includes('mode=nightmare') && u.includes('sort=total_kills'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/uno/leaderboard') && u.includes('filter=member') && u.includes('sort=mercy_kos'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/kittens/leaderboard') && u.includes('filter=guest') && u.includes('sort=combos_played'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/bomber/leaderboard') && u.includes('mode=ai_battle') && u.includes('sort=boss_kills'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/ludo/leaderboard') && u.includes('filter=member') && u.includes('sort=captures'))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/api/minigames/leaderboard?') && u.includes('game=gunny') && u.includes('sort=avg_elo'))).toBe(true);
  });

  it('renders Global Hall of Fame, jumps to Bomber & Ludo with clean classes/metrics, and shows ProfileScreen live + offline fallback ranks', async () => {
    getLynxObj().__globalProps = { token: 'jwt-member-lbv2', userId: 'u-lbv2' };
    setAuthToken('jwt-member-lbv2');
    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'g-tok-v2',
              guest: { id: 'g-v2', displayName: 'Khach Pro', avatarSeed: 'KP' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/leaderboard?')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'u-king',
                  displayName: 'Vua Arcade',
                  arcadePower: 2050,
                  avgElo: 1850,
                  bestElo: 1960,
                  totalMatches: 80,
                  totalWins: 62,
                  gamesPlayedCount: 6,
                  bestGame: 'bomber',
                },
                {
                  rank: 2,
                  playerType: 'user',
                  playerId: 'u-2',
                  displayName: 'A Quan',
                  arcadePower: 1850,
                  avgElo: 1700,
                  bestElo: 1800,
                  totalMatches: 50,
                  totalWins: 35,
                  gamesPlayedCount: 4,
                  bestGame: 'gunny',
                },
                {
                  rank: 3,
                  playerType: 'user',
                  playerId: 'u-3',
                  displayName: 'Quy Quan',
                  arcadePower: 1650,
                  avgElo: 1550,
                  bestElo: 1620,
                  totalMatches: 40,
                  totalWins: 24,
                  gamesPlayedCount: 3,
                  bestGame: 'uno',
                },
                {
                  rank: 4,
                  playerType: 'user',
                  playerId: 'u-4',
                  displayName: 'Top Four Pro',
                  arcadePower: 1500,
                  avgElo: 1450,
                  bestElo: 1500,
                  totalMatches: 30,
                  totalWins: 20,
                  winRate: 67,
                  gamesPlayedCount: 3,
                  bestGame: 'ludo',
                },
              ],
              myEntry: {
                rank: 0,
                playerType: 'guest',
                playerId: 'g-v2',
                displayName: 'Khach Pro',
                arcadePower: 1200,
                avgElo: 1200,
                bestElo: 1200,
                totalMatches: 0,
                totalWins: 0,
                gamesPlayedCount: 0,
              },
              total: 35,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/profile/ranks')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              overall: {
                rank: 3,
                playerType: 'guest',
                playerId: 'g-v2',
                displayName: 'Khach Pro',
                arcadePower: 1640,
                avgElo: 1500,
                bestElo: 1620,
                totalMatches: 20,
                totalWins: 14,
                gamesPlayedCount: 3,
                bestGame: 'uno',
              },
              totalArcadePlayers: 35,
              games: {
                monopoly: { game: 'monopoly', ranked: true, rank: 5, elo: 1460, matches: 6, wins: 4 },
                gunny: { game: 'gunny', ranked: false, rank: 0, elo: 1200, matches: 0, wins: 0 },
                uno: { game: 'uno', ranked: true, rank: 2, elo: 1620, matches: 10, wins: 8 },
                kittens: { game: 'kittens', ranked: true, rank: 7, elo: 1420, matches: 4, wins: 2 },
                bomber: { game: 'bomber', ranked: false, rank: 0, elo: 1200, matches: 0, wins: 0 },
                ludo: { game: 'ludo', ranked: false, rank: 0, elo: 1200, matches: 0, wins: 0 },
              },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/bomber/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                {
                  rank: 1,
                  playerType: 'user',
                  playerId: 'b-1',
                  displayName: 'Bomber King',
                  eloRating: 1520,
                  matchesPlayed: 15,
                  wins: 12,
                  campaignBestStage: 11,
                  survivalBestScore: 9800,
                  totalKills: 44,
                  bossKills: 6,
                  easterEggsTotal: 9,
                },
              ],
              myEntry: null,
              total: 1,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/ludo/leaderboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              entries: [
                { rank: 1, playerType: 'user', playerId: 'l-1', displayName: 'Ky Si 1', eloRating: 1650, matchesPlayed: 10, wins: 8, totalCaptures: 20, totalHorsesFinished: 36 },
                { rank: 2, playerType: 'user', playerId: 'l-2', displayName: 'Ky Si 2', eloRating: 1500, matchesPlayed: 8, wins: 5, totalCaptures: 14, totalHorsesFinished: 24 },
                { rank: 3, playerType: 'user', playerId: 'l-3', displayName: 'Ky Si 3', eloRating: 1380, matchesPlayed: 7, wins: 4, totalCaptures: 9, totalHorsesFinished: 18 },
                { rank: 4, playerType: 'guest', playerId: 'l-4', displayName: 'Ky Si 4', eloRating: 1260, matchesPlayed: 6, wins: 3, totalCaptures: 7, totalHorsesFinished: 14 },
              ],
              myEntry: null,
              total: 4,
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ entries: [], matches: [], total: 0 }), { status: 200 }));
    }) as unknown as typeof fetch;

    const { container, getAllByText, getByText } = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'leaderboard' }}>
        <ArcadeLeaderboardScreen />
      </AppProvider>,
    );

    await waitFor(() => {
      expect(getByText('Bảng Vàng Tổng Arcade')).toBeTruthy();
      expect(getByText('Vua Arcade')).toBeTruthy();
      expect(getByText('Thách Đấu')).toBeTruthy();
      expect(getByText('Chưa xếp hạng')).toBeTruthy();
      expect(getByText('Top Four Pro')).toBeTruthy();
      expect(getByText('Thắng 67%')).toBeTruthy();
    });

    // Reorganized layout assertions: single-row horizontal game rail, Olympic/hero podium,
    // dedicated name/badge lines, expandable search toggle, and 7-game breakdown BELOW rankings
    expect(container.querySelector('.lb-game-rail-scroll')).not.toBeNull();
    expect(container.querySelectorAll('.lb-rail-tab')).toHaveLength(13);
    expect(container.querySelector('.lb-search-toggle-btn')).not.toBeNull();
    expect(container.querySelector('.lb-podium-grid')).not.toBeNull();
    expect(container.querySelector('.lb-podium-slot--gold')).not.toBeNull();
    expect(container.querySelector('.lb-row-name-line')).not.toBeNull();
    expect(container.querySelector('.lb-row-badges-line')).not.toBeNull();
    const lbContentNode = container.querySelector('.minigame-lb-content');
    const sixGameNode = container.querySelector('.lb-six-game-section');
    expect(lbContentNode).not.toBeNull();
    expect(sixGameNode).not.toBeNull();
    expect(
      Boolean(
        lbContentNode &&
          sixGameNode &&
          (lbContentNode.compareDocumentPosition(sixGameNode) & Node.DOCUMENT_POSITION_FOLLOWING),
      ),
    ).toBe(true);

    // Jump to Bomber via game tab -> verify mode-aware metric & zero .kittens-history-* classes
    fireEvent.tap(getAllByText('Đặt Boom HD')[0]);
    await waitFor(() => {
      expect(getByText('Bomber King')).toBeTruthy();
    });
    expect(container.querySelectorAll('.kittens-history-section')).toHaveLength(0);
    fireEvent.tap(getByText('Chiến Dịch'));
    await waitFor(() => {
      expect(getAllByText('Màn 11').length).toBeGreaterThanOrEqual(1);
    });

    // Jump to Ludo -> verify fixed CSS classes (no legacy broken classes) + #4 row has avatar & role pill
    fireEvent.tap(getAllByText('Cờ Cá Ngựa')[0]);
    await waitFor(() => {
      expect(getByText('Ky Si 4')).toBeTruthy();
    });
    expect(container.querySelectorAll('.minigame-lb-rank')).toHaveLength(0);
    expect(container.querySelectorAll('.minigame-podium-stat')).toHaveLength(0);
    expect(container.querySelectorAll('.minigame-lb-row-avatar').length).toBeGreaterThanOrEqual(1);

    // ProfileScreen shows live server rank (#3, Kim Cương)
    const prof = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'profile' }}>
        <ProfileScreen />
      </AppProvider>,
    );
    await waitFor(() => {
      expect(prof.getByText('Thứ Hạng Arcade Tổng')).toBeTruthy();
      expect(prof.getByText('#3')).toBeTruthy();
      expect(prof.getAllByText('Kim Cương').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('refreshes non-Monopoly active game leaderboard after guest claim in MiniGameScreen and falls back offline in ProfileScreen', async () => {
    saveStoredGuestToken('guest-claim-tok');
    getLynxObj().__globalProps = { token: 'jwt-member-1', userId: 'u-1' };
    setAuthToken('jwt-member-1');
    let unoLbCalls = 0;

    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/users/profile')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ id: 'u-1', username: 'hieu', fullName: 'Hieu', email: 'h@c.com' }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/uno/leaderboard')) {
        unoLbCalls += 1;
        return Promise.resolve(new Response(JSON.stringify({ entries: [], total: 0, myEntry: null }), { status: 200 }));
      }
      if (url.includes('/guest-session/claim') && init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({ claimed: true }), { status: 200 }));
      }
      if (url.includes('/api/minigames/profile/ranks')) {
        return Promise.reject(new Error('offline'));
      }
      return Promise.resolve(new Response(JSON.stringify({ entries: [], matches: [], total: 0 }), { status: 200 }));
    }) as unknown as typeof fetch;

    const mg = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'minigame' }}>
        <MiniGameScreen />
      </AppProvider>,
    );

    await waitFor(() => {
      expect(mg.getByText('UNO HD')).toBeTruthy();
    });
    fireEvent.tap(mg.getByText('UNO HD'));
    await waitFor(() => {
      expect(unoLbCalls).toBeGreaterThanOrEqual(1);
    });
    const beforeClaim = unoLbCalls;
    fireEvent.tap(mg.getByText('Gộp thành tích Khách'));
    await waitFor(() => {
      expect(unoLbCalls).toBeGreaterThan(beforeClaim);
    });

    // Offline ProfileScreen fallback
    const profOffline = render(
      <AppProvider initialLocale="vi" initialRoute={{ name: 'profile' }}>
        <ProfileScreen />
      </AppProvider>,
    );
    await waitFor(() => {
      expect(profOffline.getByText('Thứ Hạng Arcade Tổng')).toBeTruthy();
      expect(
        profOffline.getByText('Đang hiển thị thống kê cục bộ (tự đồng bộ khi có mạng).'),
      ).toBeTruthy();
    });
  });

  it('enforces all mobile line caps and zero forbidden hex/dashes/backdrop-filter on leaderboard v2 files', () => {
    const legacyAmber = `#f5${'9e0b'}`;
    const filesToAudit = [
      'src/lib/rankTier.ts',
      'src/api/arcadeLeaderboard.ts',
      'src/api/minigames.ts',
      'src/api/gunnyCatalogData.ts',
      'src/api/gunnyMinigame.ts',
      'src/api/unoMinigame.ts',
      'src/api/kittensMinigame.ts',
      'src/api/bomberMinigame.ts',
      'src/api/ludoMinigame.ts',
      'src/api/baucuaMinigame.ts',
      'src/api/skygardenMinigame.ts',
      'src/screens/MiniGameScreen.tsx',
      'src/screens/ArcadeLeaderboardScreen.tsx',
      'src/screens/auth/ProfileScreen.tsx',
      'src/screens/minigame/ArcadeLeaderboard.scss',
      'src/screens/minigame/LeaderboardPrimitives.tsx',
      'src/screens/minigame/GlobalLeaderboardSection.tsx',
      'src/screens/minigame/LeaderboardSection.tsx',
      'src/screens/minigame/GunnyLeaderboardSection.tsx',
      'src/screens/minigame/UnoLeaderboardSection.tsx',
      'src/screens/minigame/KittensLeaderboardSection.tsx',
      'src/screens/minigame/BomberLeaderboardSection.tsx',
      'src/screens/minigame/LudoLeaderboardSection.tsx',
      'src/screens/minigame/SkygardenLeaderboardSection.tsx',
      'src/locales/vi.json',
    ];

    for (const rel of filesToAudit) {
      const raw = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
      const lines = raw.split(/\r?\n/).length;
      const maxCap = rel === 'src/screens/MiniGameScreen.tsx' ? 850 : rel === 'src/locales/vi.json' ? 955 : 1000;
      expect(lines, `${rel} exceeded line cap (${lines} > ${maxCap})`).toBeLessThanOrEqual(maxCap);
      expect(raw.toLowerCase(), `${rel} contains forbidden legacy amber`).not.toContain(legacyAmber);
      expect(raw, `${rel} contains Unicode em-dash`).not.toContain('\u2014');
      expect(raw, `${rel} contains Unicode en-dash`).not.toContain('\u2013');
    }

    const lbScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/ArcadeLeaderboard.scss'),
      'utf8',
    );
    expect(lbScss.toLowerCase()).not.toContain('backdrop-filter');
  });

  it('guarantees Light Mode contrast tokens (--accent, separated --surface-elevated, active pills) and year-round Snowfall toggle', () => {
    const tokensScss = fs.readFileSync(path.join(PROJECT_ROOT, 'src/styles/_tokens.scss'), 'utf8');
    // Default .theme-light MUST define --accent and separate --surface-elevated from --surface-card
    const lightBlock = tokensScss.slice(
      tokensScss.indexOf('.theme-light {'),
      tokensScss.indexOf('.theme-dark {'),
    );
    expect(lightBlock).toContain('--surface-card: #ffffff;');
    expect(lightBlock).toContain('--surface-elevated: #f3f4f8;');
    expect(lightBlock).toContain('--accent: #0071e3;');

    // Every --prominent-fill definition across all 14 light/dark presets pairs with --accent
    const prominentCount = (tokensScss.match(/--prominent-fill:/g) ?? []).length;
    const accentCount = (tokensScss.match(/--accent:/g) ?? []).length;
    expect(accentCount).toBe(prominentCount);

    // Active catalog/lobby/monopoly pills never fall back to white-on-white
    const catalogScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/ArcadeCatalog.scss'),
      'utf8',
    );
    expect(catalogScss).toContain('var(--accent, var(--prominent-fill');
    expect(catalogScss).not.toMatch(/\.arcade-quick-chip--active\s*\{[^}]*var\(--surface-card\)/);

    const lobbyScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/UnifiedLobbySheet.scss'),
      'utf8',
    );
    expect(lobbyScss).toContain('.minigame-preset-chip--active');
    expect(lobbyScss).toContain('.minigame-preset-text--active');

    const gunnyHubScss = fs.readFileSync(
      path.join(PROJECT_ROOT, 'src/screens/minigame/GunnyHub.scss'),
      'utf8',
    );
    expect(gunnyHubScss).not.toMatch(/\.minigame-game-tab--active\s*\{[^}]*var\(--surface-card\)/);

    // Year-round snowfall season + always-visible toggle in AppearanceLanguageSheet
    expect(isWinterSnowSeason(new Date(2026, 6, 15))).toBe(true);
    expect(isWinterSnowSeason(new Date(2026, 11, 25))).toBe(true);

    const sheet = render(
      <AppProvider initialTheme="light" initialLocale="vi">
        <AppearanceLanguageSheet open={true} onClose={() => {}} />
      </AppProvider>,
    );
    expect(sheet.container.querySelector('.account-snowfall-switch')).not.toBeNull();
    sheet.unmount();
  });
});
