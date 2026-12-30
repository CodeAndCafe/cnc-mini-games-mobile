import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GunnyGameOverlay } from '../components/gunny/GunnyGameOverlay';
import type { GunnyLaunchConfig } from '../components/gunny/gunnyTypes';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const actor = (id: string, playerType: string, team: number, x: number) => ({
  id,
  playerType,
  displayName: id,
  team,
  alive: true,
  x,
  y: 520,
  hp: 1000,
  maxHp: 1000,
  weaponId: 'luudan',
  avatarId: 'knight',
  ...(playerType === 'boss' ? { bossId: 'mathias' } : {}),
  ...(playerType === 'minion' ? { minionKind: 'bombling' } : {}),
});

const room = (activeActorId: string, turnNumber: number) => ({
  room: {
    id: 'room-1',
    status: 'playing',
    gameState: {
      matchId: 'srv-1',
      mode: 'boss_raid',
      mapId: 'volcano',
      bossId: 'mathias',
      phase: 'aiming',
      turnNumber,
      activeActorId,
      actors: [actor('me', 'user', 1, 200), actor('boss', 'boss', 2, 1280), actor('bomb', 'minion', 2, 960)],
      craters: [],
      crystalWalls: [],
    },
  },
});

describe('Gunny minion turns online', () => {
  let container: HTMLDivElement;
  let root: Root;
  const origGetContext = HTMLCanvasElement.prototype.getContext;

  beforeEach(() => {
    vi.useFakeTimers();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof origGetContext;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    HTMLCanvasElement.prototype.getContext = origGetContext;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const mount = (fetchMock: () => Promise<unknown>) => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      urls.push(url);
      return fetchMock();
    });
    act(() => {
      root.render(
        <GunnyGameOverlay
          config={
            {
              mode: 'boss_raid',
              mapId: 'volcano',
              bossId: 'mathias',
              weaponId: 'luudan',
              avatarId: 'knight',
              teamSize: 1,
              botDifficulty: 'medium',
              playerName: 'me',
              myPlayerId: 'me',
              isGuest: true,
              roomId: 'room-1',
              apiBaseUrl: 'https://api.test',
              locale: 'vi',
              theme: 'dark',
              themePreset: 'apple-glass',
              initialState: room('bomb', 5),
            } as unknown as GunnyLaunchConfig
          }
          onClose={() => {}}
        />,
      );
    });
    return () => urls.filter((u) => u.endsWith('/step-ai')).length;
  };
  const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body });
  const canFire = () =>
    !(container.querySelector('[data-testid="gunny-fire-btn"]') as HTMLButtonElement).disabled;

  it('asks the server to play a minion turn, then gives control back', async () => {
    const steps = mount(() => ok(room('me', 6)));
    expect(canFire()).toBe(false);
    await advance(900);
    expect(steps()).toBe(1);
    expect(canFire()).toBe(true);
  });

  it('asks again when the server refused the step', async () => {
    let calls = 0;
    const steps = mount(() => {
      calls += 1;
      if (calls === 1) return Promise.resolve({ ok: false, status: 429, json: async () => ({}) });
      return ok(calls === 2 ? room('bomb', 5) : room('me', 6));
    });
    await advance(900);
    await advance(1600);
    expect(steps()).toBe(2);
    expect(canFire()).toBe(true);
  });

  it('does not stay on the minion when the connection is lost', async () => {
    mount(() => Promise.reject(new TypeError('offline')));
    await advance(900);
    await advance(900);
    expect(canFire()).toBe(true);
  });
});
