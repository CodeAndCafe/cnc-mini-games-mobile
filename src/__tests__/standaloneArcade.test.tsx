import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import { act, createEvent, fireEvent, render, waitFor } from '@lynx-js/react/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveStoredGuestToken, setApiBaseUrl, setAuthToken } from '../api/client';
import { MONOPOLY_RULE_PRESETS } from '../api/minigames';
import { App } from '../App';
import { resetNativeStorageForTest } from '../lib/nativeStorage';
import { resetSnowfallSuppressionCountForTest } from '../lib/snowfallSurface';
import { AppearanceLanguageSheet } from '../screens/auth/AppearanceLanguageSheet';
import { RAUTHY_ACCOUNT_PORTAL_URL } from '../screens/auth/authValidation';
import { BaucuaLobbySheet } from '../screens/minigame/BaucuaLobbySheet';
import { BomberLobbySheet } from '../screens/minigame/BomberLobbySheet';
import { GunnyLobbySheet } from '../screens/minigame/GunnyLobbySheet';
import { KittensLobbySheet } from '../screens/minigame/KittensLobbySheet';
import { LudoLobbySheet } from '../screens/minigame/LudoLobbySheet';
import { RoomLobbySheet } from '../screens/minigame/RoomLobbySheet';
import { SkygardenLobbySheet } from '../screens/minigame/SkygardenLobbySheet';
import { UnoLobbySheet } from '../screens/minigame/UnoLobbySheet';
import { AppProvider } from '../store/AppContext';

function getLynxObj(): Record<string, unknown> {
  const g = globalThis as unknown as { lynx?: Record<string, unknown> };
  if (!g.lynx) g.lynx = {};
  return g.lynx;
}

const mockT = (key: string, params?: Record<string, string | number>) => {
  if (!params) return key;
  return `${key}:${JSON.stringify(params)}`;
};

describe('Standalone CNC Mini Games Mobile App (3-Tab Arcade, Lobby Leave Cleanup & Visibility Polling Pause)', () => {
  const originalFetch = globalThis.fetch;
  let prevGlobalProps: unknown;
  let prevNativeModules: unknown;

  beforeEach(() => {
    prevGlobalProps = getLynxObj().__globalProps;
    prevNativeModules = (globalThis as unknown as Record<string, unknown>).NativeModules;
    getLynxObj().__globalProps = {};
    window.localStorage.clear();
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setApiBaseUrl('https://api-mini-games.codeandcafe.com');
    setAuthToken(null);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    getLynxObj().__globalProps = prevGlobalProps;
    (globalThis as unknown as Record<string, unknown>).NativeModules = prevNativeModules;
    resetNativeStorageForTest();
    resetSnowfallSuppressionCountForTest();
    setAuthToken(null);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('launches directly into MiniGameScreen with 3 Arcade tabs (Mini Game, Rankings, Account) and navigates cleanly without blog tabs', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/minigames/guest-session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              guestToken: 'guest-tok-arcade',
              guest: { id: 'g-1', displayName: 'Arcade Guest', avatarSeed: 'AG' },
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/leaderboard')) {
        return Promise.resolve(
          new Response(JSON.stringify({ entries: [], total: 0, myEntry: null }), { status: 200 }),
        );
      }
      if (url.includes('/history')) {
        return Promise.resolve(new Response(JSON.stringify({ matches: [] }), { status: 200 }));
      }
      return Promise.resolve(new Response('{}', { status: 200 }));
    }) as unknown as typeof fetch;

    const guestView = render(<App />);

    // Exactly 3 standalone tabs; blog/chat/write tabs are completely gone
    expect(guestView.container.querySelectorAll('.bottom-tab-item')).toHaveLength(3);
    expect(guestView.getByText('Mini Game')).toBeTruthy();
    expect(guestView.getByText('Xếp hạng')).toBeTruthy();
    expect(guestView.getByText('Tài khoản')).toBeTruthy();
    expect(guestView.queryByText('Trang chủ')).toBeNull();
    expect(guestView.queryByText('Tin nhắn')).toBeNull();
    expect(guestView.queryByText('Viết bài')).toBeNull();

    // Unauthenticated Guest sees ONLY the 5 public traditional games + neutral member unlock prompt
    await waitFor(() => {
      expect(guestView.container.querySelectorAll('.minigame-catalog-card')).toHaveLength(5);
      expect(guestView.getByText('Danh Sách Mini Games')).toBeTruthy();
      expect(guestView.getByText('Cờ Cá Ngựa')).toBeTruthy();
      expect(guestView.getByText('Cờ Vua')).toBeTruthy();
      expect(guestView.getByText('Cờ Tướng')).toBeTruthy();
      expect(guestView.getByText('Cờ Domino')).toBeTruthy();
      expect(guestView.getByText('Cờ Vây')).toBeTruthy();
      expect(guestView.getByText('Kho trò chơi mở rộng cho thành viên')).toBeTruthy();
      expect(guestView.getByText('Đăng nhập để mở khóa')).toBeTruthy();
      expect(guestView.queryByText('Ai Là Tỷ Phú')).toBeNull();
      expect(guestView.queryByText('Gunny II')).toBeNull();
      expect(guestView.queryByText('UNO HD')).toBeNull();
      expect(guestView.queryByText('Mèo Nổ')).toBeNull();
      expect(guestView.queryByText('Đặt Boom HD')).toBeNull();
      expect(guestView.queryByText('Bầu Cua 3D')).toBeNull();
      expect(guestView.queryByText('Vườn Mây')).toBeNull();
    });
    expect(guestView.queryByText('Bảng Xếp Hạng Tỷ Phú')).toBeNull();

    // Guest Rankings tab shows Global Hall of Fame + 5 public games (6 total)
    fireEvent.tap(guestView.getByText('Xếp hạng'));
    await waitFor(() => {
      expect(guestView.container.querySelectorAll('.minigame-game-tab')).toHaveLength(6);
      expect(guestView.queryByText('Bầu Cua 3D')).toBeNull();
      expect(guestView.queryByText('Ai Là Tỷ Phú')).toBeNull();
    });

    // Switch to Account tab -> renders Guest Login/Profile & Theme/Language Settings
    fireEvent.tap(guestView.getByText('Tài khoản'));
    await waitFor(() => {
      expect(guestView.getAllByText('Đăng nhập').length).toBeGreaterThanOrEqual(1);
    });
    guestView.unmount();

    // Signed-in Member unlocks full 12-game Catalog Home & 13 leaderboard tabs
    getLynxObj().__globalProps = { token: 'jwt-member-arcade', userId: 'u-arcade-1' };
    setAuthToken('jwt-member-arcade');
    const { container, getAllByText, getByText, queryByText } = render(<App />);

    await waitFor(() => {
      expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(12);
      expect(getByText('Danh Sách Mini Games')).toBeTruthy();
      expect(getByText('Ai Là Tỷ Phú')).toBeTruthy();
      expect(getByText('Gunny II')).toBeTruthy();
      expect(getByText('UNO HD')).toBeTruthy();
      expect(getByText('Mèo Nổ')).toBeTruthy();
      expect(getByText('Đặt Boom HD')).toBeTruthy();
      expect(getByText('Cờ Cá Ngựa')).toBeTruthy();
      expect(getByText('Bầu Cua 3D')).toBeTruthy();
      expect(getByText('Vườn Mây')).toBeTruthy();
      expect(getByText('Cờ Vua')).toBeTruthy();
      expect(getByText('Cờ Tướng')).toBeTruthy();
      expect(getByText('Cờ Domino')).toBeTruthy();
      expect(getByText('Cờ Vây')).toBeTruthy();
    });
    expect(queryByText('Bảng Xếp Hạng Tỷ Phú')).toBeNull();

    // Category filter filters cards cleanly
    fireEvent.tap(getAllByText('Bài & Tiệc')[0]);
    await waitFor(() => {
      expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(2);
    });
    fireEvent.tap(getAllByText('Tất cả')[0]);
    await waitFor(() => {
      expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(12);
    });

    // Tapping a game opens ONLY its dedicated hub with "Danh sách game" Back CTA & "Đổi game" quick switch
    fireEvent.tap(getByText('Ai Là Tỷ Phú'));
    await waitFor(() => {
      expect(getByText('Ai Là Tỷ Phú?')).toBeTruthy();
      expect(getByText('Danh sách game')).toBeTruthy();
      expect(getByText('Đổi game')).toBeTruthy();
      expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(0);
    });

    // Quick-switch directly from Monopoly -> UNO HD
    fireEvent.tap(getByText('Đổi game'));
    await waitFor(() => {
      expect(getByText('UNO HD')).toBeTruthy();
    });
    fireEvent.tap(getByText('UNO HD'));
    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng UNO Đại Chiến')).toBeTruthy();
    });

    // Tapping "Danh sách game" Back returns cleanly to the 8-game Catalog Home
    fireEvent.tap(getByText('Danh sách game'));
    await waitFor(() => {
      expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(12);
      expect(queryByText('Bảng Xếp Hạng UNO Đại Chiến')).toBeNull();
    });

    // Android hardware Back priority: closes open Lobby Sheet first (prio 45), then returns Game Detail -> Catalog Home (prio 30)
    fireEvent.tap(getByText('Ai Là Tỷ Phú'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng')).toBeTruthy();
    });
    fireEvent.tap(getByText('Tạo Phòng'));
    await waitFor(() => {
      expect(getByText('Tạo Phòng Online')).toBeTruthy();
    });
    const emitter = (
      getLynxObj().getJSModule as ((name: string) => { emit?: (ev: string, data: unknown[]) => void })
    )('GlobalEventEmitter');
    act(() => {
      emitter.emit?.('androidBack', []);
    });
    await waitFor(() => {
      expect(queryByText('Tạo Phòng Online')).toBeNull();
      expect(getByText('Ai Là Tỷ Phú?')).toBeTruthy();
    });
    act(() => {
      emitter.emit?.('androidBack', []);
    });
    await waitFor(() => {
      expect(container.querySelectorAll('.minigame-catalog-card')).toHaveLength(12);
    });

    // Switch to Rankings tab -> renders ArcadeLeaderboardScreen with Global Hall of Fame + 12 game tabs (13 total)
    fireEvent.tap(getByText('Xếp hạng'));
    await waitFor(() => {
      expect(container.querySelectorAll('.minigame-game-tab')).toHaveLength(13);
      expect(getByText('Bảng Vàng Tổng')).toBeTruthy();
      expect(getByText('Bảng Vàng Tổng Arcade')).toBeTruthy();
      expect(getAllByText('Ai Là Tỷ Phú').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Gunny II').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('UNO HD').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Mèo Nổ').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Đặt Boom HD').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Cờ Cá Ngựa').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Bầu Cua 3D').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Vườn Mây').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Cờ Vua').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Cờ Tướng').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Cờ Domino').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('Cờ Vây').length).toBeGreaterThanOrEqual(1);
    });
    // Switch from Global Hall of Fame -> Monopoly leaderboard
    fireEvent.tap(getAllByText('Ai Là Tỷ Phú')[0]);
    await waitFor(() => {
      expect(getByText('Bảng Xếp Hạng Tỷ Phú')).toBeTruthy();
    });

    // Switch to Account tab -> renders Signed-In Member Profile & Logout button
    fireEvent.tap(getByText('Tài khoản'));
    await waitFor(() => {
      expect(getAllByText('Đăng xuất').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('calls leave*Room() on backdrop/close dismissal for ALL 4 Lobby Sheets and pauses 3s waiting-room polling when document.hidden === true', async () => {
    vi.useFakeTimers();

    const calls: Array<{ url: string; method: string }> = [];
    const makeWaitingRoom = (id: string, code: string) => ({
      id,
      code,
      status: 'waiting',
      mode: 'online_mixed',
      maxPlayers: 4,
      hostPlayerId: 'self-1',
      players: [
        {
          id: 'p-1',
          playerId: 'self-1',
          displayName: 'Host',
          playerType: 'guest',
          isHost: true,
          isAi: false,
          ready: true,
          connected: true,
          team: 1,
          seatIndex: 0,
        },
      ],
      gameState: null,
      version: 1,
    });

    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method });

      if (url.endsWith('/api/minigames/monopoly/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('mp-room-1', 'MP111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/gunny/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('gn-room-1', 'GN111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/uno/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('un-room-1', 'UN111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/kittens/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('ek-room-1', 'EK111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/bomber/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('bm-room-1', 'BM111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/ludo/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('ld-room-1', 'LD111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/baucua/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('bc-room-1', 'BC111') }), {
            status: 200,
          }),
        );
      }
      if (url.endsWith('/api/minigames/skygarden/rooms') && method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('sg-room-1', 'SG111') }), {
            status: 200,
          }),
        );
      }
      if (url.includes('/rooms/mp-room-1') && method === 'GET') {
        return Promise.resolve(
          new Response(JSON.stringify({ room: makeWaitingRoom('mp-room-1', 'MP111') }), {
            status: 200,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true, rooms: [] }), { status: 200 }));
    }) as unknown as typeof fetch;

    const flush = async () => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });
    };

    // 1. Monopoly RoomLobbySheet: create waiting room -> verify polling pauses when hidden -> dismiss via backdrop calls /leave
    const mpOnClose = vi.fn();
    const mpView = render(
      <RoomLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        selectedToken="nonla"
        maxPlayers={4}
        botDifficulty="medium"
        rules={MONOPOLY_RULE_PRESETS.official}
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={mpOnClose}
      />,
    );

    fireEvent.tap(mpView.getByText('minigame.createAction'));
    await flush();
    expect(mpView.getByText('MP111')).toBeTruthy();

    // Foreground poll ticks once after 3s
    const getCountBefore = calls.filter((c) => c.method === 'GET' && c.url.includes('mp-room-1')).length;
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
    });
    const getCountAfterFg = calls.filter((c) => c.method === 'GET' && c.url.includes('mp-room-1')).length;
    expect(getCountAfterFg).toBe(getCountBefore + 1);

    // Backgrounding pauses polling completely
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {
      vi.advanceTimersByTime(9500);
      await Promise.resolve();
    });
    const getCountAfterBg = calls.filter((c) => c.method === 'GET' && c.url.includes('mp-room-1')).length;
    expect(getCountAfterBg).toBe(getCountAfterFg);

    // Restore foreground & tap backdrop -> MUST call POST /api/minigames/monopoly/rooms/mp-room-1/leave
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    const mpBackdrop = mpView.container.querySelector('.minigame-lobby-backdrop')!;
    fireEvent.tap(mpBackdrop);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/monopoly/rooms/mp-room-1/leave'),
      ),
    ).toBe(true);
    expect(mpOnClose).toHaveBeenCalledTimes(1);
    mpView.unmount();

    // 2. GunnyLobbySheet: create waiting room -> tap close icon calls /leave
    const gnOnClose = vi.fn();
    const gnView = render(
      <GunnyLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        gameMode="online_pvp"
        mapId="bridge"
        bossId="ant_queen"
        weaponId="lugach"
        avatarId="knight"
        teamSize={1}
        botDifficulty="medium"
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={gnOnClose}
      />,
    );
    fireEvent.tap(gnView.getByText('minigame.createAction'));
    await flush();
    expect(gnView.getByText('GN111')).toBeTruthy();
    fireEvent.tap(gnView.container.querySelector('.minigame-icon-btn')!);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/gunny/rooms/gn-room-1/leave'),
      ),
    ).toBe(true);
    expect(gnOnClose).toHaveBeenCalledTimes(1);
    gnView.unmount();

    // 3. UnoLobbySheet: create waiting room -> tap backdrop calls /leave
    const unOnClose = vi.fn();
    const unView = render(
      <UnoLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        mode="classic"
        maxPlayers={4}
        targetScore={0}
        turnTimeoutSec={20}
        aiDifficulty="medium"
        avatarId="fox"
        tableTheme="emerald"
        rules={{
          mode: 'classic',
          stackDraw2: false,
          stackDraw4: false,
          crossTierStacking: false,
          sevenZeroSwap: false,
          jumpIn: false,
          drawUntilPlayable: false,
          wild4Challenge: true,
          forcePlay: false,
          mercyLimit: 0,
          targetScore: 0,
          turnTimeoutSec: 20,
        }}
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={unOnClose}
      />,
    );
    fireEvent.tap(unView.getByText('minigame.createAction'));
    await flush();
    expect(unView.getByText('UN111')).toBeTruthy();
    fireEvent.tap(unView.container.querySelector('.minigame-lobby-backdrop')!);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/uno/rooms/un-room-1/leave'),
      ),
    ).toBe(true);
    expect(unOnClose).toHaveBeenCalledTimes(1);
    unView.unmount();

    // 4. KittensLobbySheet: create waiting room -> tap close icon calls /leave
    const ekOnClose = vi.fn();
    const ekView = render(
      <KittensLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        mode="classic"
        maxPlayers={4}
        turnTimeoutSec={20}
        aiDifficulty="medium"
        avatarId="bomber"
        tableTheme="cat_cafe"
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={ekOnClose}
      />,
    );
    fireEvent.tap(ekView.getByText('minigame.createAction'));
    await flush();
    expect(ekView.getByText('EK111')).toBeTruthy();
    fireEvent.tap(ekView.container.querySelector('.minigame-icon-btn')!);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/kittens/rooms/ek-room-1/leave'),
      ),
    ).toBe(true);
    // Leave active room works for KittensLobbySheet too
    expect(ekOnClose).toHaveBeenCalledTimes(1);
    ekView.unmount();

    // 5. BomberLobbySheet: create waiting room -> tap backdrop calls /leave
    const bmOnClose = vi.fn();
    const bmView = render(
      <BomberLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        mapId="cafe_plaza"
        characterId="classic"
        maxPlayers={4}
        aiDifficulty="medium"
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={bmOnClose}
      />,
    );
    fireEvent.tap(bmView.getByText('minigame.createAction'));
    await flush();
    expect(bmView.getByText('BM111')).toBeTruthy();
    fireEvent.tap(bmView.container.querySelector('.minigame-lobby-backdrop')!);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/bomber/rooms/bm-room-1/leave'),
      ),
    ).toBe(true);
    expect(bmOnClose).toHaveBeenCalledTimes(1);
    bmView.unmount();

    // 6. LudoLobbySheet: create waiting room -> tap backdrop calls /leave
    const ldOnClose = vi.fn();
    const ldView = render(
      <LudoLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        mode="classic_vn"
        boardTheme="royal_wood"
        maxPlayers={4}
        aiDifficulty="medium"
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={ldOnClose}
      />,
    );
    fireEvent.tap(ldView.getByText('minigame.createAction'));
    await flush();
    expect(ldView.getByText('LD111')).toBeTruthy();
    fireEvent.tap(ldView.container.querySelector('.minigame-lobby-backdrop')!);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/ludo/rooms/ld-room-1/leave'),
      ),
    ).toBe(true);
    expect(ldOnClose).toHaveBeenCalledTimes(1);
    ldView.unmount();

    // 7. BaucuaLobbySheet: create waiting room -> tap backdrop calls /leave
    const bcOnClose = vi.fn();
    const bcView = render(
      <BaucuaLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        mode="classic_tet"
        maxPlayers={4}
        aiDifficulty="medium"
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={bcOnClose}
      />,
    );
    fireEvent.tap(bcView.getByText('minigame.createAction'));
    await flush();
    expect(bcView.getByText('BC111')).toBeTruthy();
    fireEvent.tap(bcView.container.querySelector('.minigame-lobby-backdrop')!);
    await flush();
    expect(
      calls.some(
        (c) => c.method === 'POST' && c.url.endsWith('/api/minigames/baucua/rooms/bc-room-1/leave'),
      ),
    ).toBe(true);
    expect(bcOnClose).toHaveBeenCalledTimes(1);
    bcView.unmount();

    // 8. SkygardenLobbySheet: create waiting room -> tap backdrop calls /leave
    const sgOnClose = vi.fn();
    const sgView = render(
      <SkygardenLobbySheet
        open={true}
        initialMode="create"
        t={mockT}
        locale="vi"
        authToken={null}
        guestToken="g-tok"
        selfPlayerId="self-1"
        mode="harvest_festival"
        maxPlayers={4}
        aiDifficulty="medium"
        onCopyCode={async () => true}
        onLaunchOnlineRoom={vi.fn()}
        onClose={sgOnClose}
      />,
    );
    fireEvent.tap(sgView.getByText('minigame.createAction'));
    await flush();
    expect(sgView.getByText('SG111')).toBeTruthy();
    fireEvent.tap(sgView.container.querySelector('.minigame-lobby-backdrop')!);
    await flush();
    expect(
      calls.some(
        (c) =>
          c.method === 'POST' && c.url.endsWith('/api/minigames/skygarden/rooms/sg-room-1/leave'),
      ),
    ).toBe(true);
    expect(sgOnClose).toHaveBeenCalledTimes(1);
    sgView.unmount();
  });

  it('launches Rauthy OIDC SSO from ProfileScreen to api-mini-games.codeandcafe.com/auth/rauthy, hydrates session via ssoSession event, claims guest stats, and logs out', async () => {
    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];

    (globalThis as unknown as Record<string, unknown>).NativeModules = {
      bridge: {
        call: vi.fn((name: string, data: Record<string, unknown>, cb?: (res: unknown) => void) => {
          bridgeCalls.push({ name, data });
          cb?.({ launched: true, ok: true });
        }),
      },
    };

    saveStoredGuestToken('guest-claim-sso-tok');
    const fetchUrls: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      fetchUrls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.includes('/api/users/profile')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'sso-user-1',
              username: 'hieusso',
              fullName: 'Hieu SSO',
              email: 'hieu@codeandcafe.com',
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/minigames/guest-session/claim')) {
        return Promise.resolve(new Response(JSON.stringify({ claimed: true }), { status: 200 }));
      }
      if (url.includes('/auth/logout')) {
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ entries: [], total: 0, myEntry: null, matches: [] }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const { getByText } = render(<App />);

    // Open Account tab -> tap 1-click Rauthy SSO button
    fireEvent.tap(getByText('Tài khoản'));
    await waitFor(() => {
      expect(getByText('Đăng nhập bằng CNC SSO')).toBeTruthy();
    });
    fireEvent.tap(getByText('Đăng nhập bằng CNC SSO'));
    await waitFor(() => {
      expect(
        bridgeCalls.some(
          (c) =>
            c.name === 'auth.openSso' &&
            c.data.url === 'https://api-mini-games.codeandcafe.com/auth/rauthy',
        ),
      ).toBe(true);
    });

    // Native Android RauthySsoDialogController intercepts /auth/sso-callback and dispatches ssoSession
    const emitter = (
      getLynxObj().getJSModule as ((name: string) => { emit?: (ev: string, data: unknown[]) => void })
    )('GlobalEventEmitter');
    act(() => {
      emitter.emit?.('ssoSession', [{ token: 'rauthy-jwt-1', userId: 'sso-user-1' }]);
    });

    await waitFor(() => {
      expect(getByText('Hieu SSO')).toBeTruthy();
      expect(getByText('@hieusso')).toBeTruthy();
    });
    expect(fetchUrls.some((u) => u.includes('/api/users/profile'))).toBe(true);

    // Claim Guest Stats into the newly signed-in Rauthy SSO account
    await waitFor(() => {
      expect(getByText('Gộp thành tích Khách')).toBeTruthy();
    });
    fireEvent.tap(getByText('Gộp thành tích Khách'));
    await waitFor(() => {
      expect(fetchUrls.some((u) => u.includes('/api/minigames/guest-session/claim'))).toBe(true);
    });

    // Logout calls GET /auth/logout and clears session cleanly
    fireEvent.tap(getByText('Đăng xuất'));
    await waitFor(() => {
      expect(fetchUrls.some((u) => u.includes('/auth/logout'))).toBe(true);
      expect(getByText('Đăng nhập bằng CNC SSO')).toBeTruthy();
    });
  });

  it('supports cnc-blog username/email + password login (POST /api/users/login) from ProfileScreen -> LoginScreen and uses clean https://sso.codeandcafe.com/ portal URL', async () => {
    expect(RAUTHY_ACCOUNT_PORTAL_URL).toBe('https://sso.codeandcafe.com/');

    const bridgeCalls: Array<{ name: string; data: Record<string, unknown> }> = [];
    (globalThis as unknown as Record<string, unknown>).NativeModules = {
      bridge: {
        call: vi.fn((name: string, data: Record<string, unknown>, cb?: (res: unknown) => void) => {
          bridgeCalls.push({ name, data });
          cb?.({ opened: true, ok: true });
        }),
      },
    };

    const requests: Array<{ method: string; url: string; body?: string }> = [];
    globalThis.fetch = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      requests.push({
        method,
        url,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      if (url.endsWith('/api/users/login') && method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              token: 'blog-jwt-123',
              userId: 'blog-user-1',
              userRole: 'user',
              username: 'hieublog',
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/users/profile') && method === 'GET') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'blog-user-1',
              username: 'hieublog',
              fullName: 'Hieu Blog Member',
              email: 'hieu@codeandcafe.com',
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

    const { container, getAllByText, getByText } = render(<App />);

    // Open Account tab -> tap primary Đăng nhập -> opens LoginScreen with username/password + SSO
    fireEvent.tap(getByText('Tài khoản'));
    await waitFor(() => {
      expect(getAllByText('Đăng nhập').length).toBeGreaterThanOrEqual(2);
    });
    const signInMatches = getAllByText('Đăng nhập');
    fireEvent.tap(signInMatches[signInMatches.length - 1]);

    await waitFor(() => {
      expect(container.querySelectorAll('input').length).toBeGreaterThanOrEqual(2);
      expect(getByText('Đăng nhập bằng CNC SSO')).toBeTruthy();
    });

    // Tapping Account Portal opens clean https://sso.codeandcafe.com/
    fireEvent.tap(getByText('Cổng tài khoản CNC SSO'));
    expect(
      bridgeCalls.some(
        (c) => c.name === 'browser.openUrl' && c.data.url === 'https://sso.codeandcafe.com/',
      ),
    ).toBe(true);

    // Fill cnc-blog username & password and submit -> POST /api/users/login
    const inputs = container.querySelectorAll('input');
    expect(inputs.length).toBeGreaterThanOrEqual(2);
    const userEvt = createEvent('bindEvent:input', inputs[0], {});
    Object.assign(userEvt, { detail: { value: 'hieublog' } });
    const passEvt = createEvent('bindEvent:input', inputs[1], {});
    Object.assign(passEvt, { detail: { value: 'BlogPass123!' } });
    act(() => {
      inputs[0].dispatchEvent(userEvt);
      inputs[1].dispatchEvent(passEvt);
    });

    const loginButtons = getAllByText('Đăng nhập');
    fireEvent.tap(loginButtons[loginButtons.length - 1]);

    await waitFor(() => {
      expect(getByText('Hieu Blog Member')).toBeTruthy();
      expect(getByText('@hieublog')).toBeTruthy();
    });

    const loginReq = requests.find((r) => r.method === 'POST' && r.url.endsWith('/api/users/login'));
    expect(loginReq).toBeDefined();
    expect(loginReq?.url).toBe('https://api-mini-games.codeandcafe.com/api/users/login');
    expect(JSON.parse(loginReq?.body ?? '{}')).toEqual({
      username: 'hieublog',
      password: 'BlogPass123!',
    });
  });

  it('enforces Vietnamese-only locale: removes en/ja bundles and hides language picker in AppearanceLanguageSheet while keeping theme controls', () => {
    const projectRoot = path.resolve(__dirname, '../..');
    expect(fs.existsSync(path.join(projectRoot, 'src/locales/vi.json'))).toBe(true);
    expect(fs.existsSync(path.join(projectRoot, 'src/locales/en.json'))).toBe(false);
    expect(fs.existsSync(path.join(projectRoot, 'src/locales/ja.json'))).toBe(false);

    const view = render(
      <AppProvider initialTheme="dark" initialLocale="vi">
        <AppearanceLanguageSheet open={true} onClose={vi.fn()} />
      </AppProvider>,
    );

    // Theme mode controls and palette presets remain intact in Vietnamese
    expect(view.getByText('Giao diện')).toBeTruthy();
    expect(view.getByText('Hệ thống')).toBeTruthy();
    expect(view.getByText('Sáng')).toBeTruthy();
    expect(view.getByText('Tối')).toBeTruthy();

    // Zero multi-language switcher labels
    expect(view.queryByText('EN')).toBeNull();
    expect(view.queryByText('JA')).toBeNull();
    expect(view.queryByText('Tiếng Anh')).toBeNull();
    expect(view.queryByText('Tiếng Nhật')).toBeNull();
    expect(view.queryByText('Ngôn ngữ')).toBeNull();
    view.unmount();
  });
});
