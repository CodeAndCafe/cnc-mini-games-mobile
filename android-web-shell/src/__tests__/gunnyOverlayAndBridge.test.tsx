import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GunnyGameOverlay } from '../components/gunny/GunnyGameOverlay';
import {
  buildProjectileHitPopups,
  getMinReplayDurationMs,
} from '../components/gunny/gunnyBossFeedback';
import { getGunnyStrings } from '../components/gunny/gunnyCatalog';
import { createLocalGunnyGame } from '../components/gunny/gunnyEngine';
import {
  normalizeServerGunnyState,
  subscribeGunnyRoomStream,
} from '../components/gunny/gunnyAiAndOnline';
import { useLynxHostBridge, type LynxHostBridgeBaseProps } from '../shell/useLynxHostBridge';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULT_HOST_PROPS: LynxHostBridgeBaseProps = {
  theme: 'dark',
  themePreference: 'dark',
  themePreset: 'apple-glass',
  systemTheme: 'dark',
  locale: 'vi',
  safeAreaTop: 24,
  safeAreaBottom: 16,
  snowfallEnabled: true,
  keyboardHeightDp: 0,
  keyboardVisible: false,
};

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('GunnyGameOverlay & useLynxHostBridge Gunny bridge wiring', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  let origGetContext: typeof HTMLCanvasElement.prototype.getContext;
  let rafSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    container.remove();
    document.body.innerHTML = '';
    HTMLCanvasElement.prototype.getContext = origGetContext;
    rafSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('opens and closes Gunny overlay via bridge, suppresses snowfall, blocks Android back, and emits game=gunny GlobalEvents', async () => {
    let latestHost: ReturnType<typeof useLynxHostBridge> | null = null;
    let lastCanGoBack = false;
    const emitted: Array<{ name: string; params: unknown[] }> = [];
    const lynxEl = document.createElement('lynx-view') as unknown as LynxViewElement;
    lynxEl.sendGlobalEvent = vi.fn((name: string, params: unknown[]) => {
      emitted.push({ name, params });
    });
    const sr = (lynxEl as unknown as HTMLElement).attachShadow({ mode: 'open' });
    const home = document.createElement('div');
    home.className = 'home-screen';
    sr.appendChild(home);
    document.body.appendChild(lynxEl as unknown as HTMLElement);

    function Harness() {
      const host = useLynxHostBridge({
        reloadKey: 0,
        initialProps: DEFAULT_HOST_PROPS,
        preferElementWidth: false,
        applyThemeToDocument: false,
        syncGlobalPropsOnSnowfallStorage: false,
        getBridge: () => undefined,
        resolveResource: (src) => src,
        onCanGoBackChange: (v) => {
          lastCanGoBack = v;
        },
      });
      host.lynxViewRef.current = lynxEl;
      useEffect(() => {
        latestHost = host;
      });
      return null;
    }

    act(() => {
      root!.render(<Harness />);
    });
    await flushMicrotasks();

    expect(latestHost!.gunnyConfig).toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(false);
    expect(lastCanGoBack).toBe(false);

    // Open Gunny II overlay via NativeModules bridge
    act(() => {
      const res = lynxEl.onNativeModulesCall?.(
        'minigame.openGunny',
        {
          mode: 'boss_raid',
          mapId: 'gulu',
          bossId: 'gulu_king',
          weaponId: 'ronglua',
          avatarId: 'mage',
          teamSize: 2,
          botDifficulty: 'hard',
          playerName: 'Xa Thu VIP',
          isGuest: false,
        },
        'bridge',
      );
      expect(res).toEqual({ ok: true });
    });

    expect(latestHost!.gunnyConfig).not.toBeNull();
    expect(latestHost!.gunnyConfig?.bossId).toBe('gulu_king');
    expect(latestHost!.gunnyConfig?.weaponId).toBe('ronglua');
    expect(latestHost!.snowfallSuppressed).toBe(true);
    expect(lastCanGoBack).toBe(true);

    // Score emission carries game: 'gunny'
    act(() => {
      latestHost!.handleGunnyScoreUpdated({
        game: 'gunny',
        won: true,
        score: 7200,
        damageDealt: 3400,
        pitKos: 1,
        bossCleared: true,
        mode: 'boss_raid',
        eloDelta: 32,
      });
    });
    const scoreEvt = emitted.find((e) => e.name === 'minigameScoreUpdated');
    expect(scoreEvt).toBeTruthy();
    expect((scoreEvt?.params[0] as Record<string, unknown>)?.game).toBe('gunny');
    expect((scoreEvt?.params[0] as Record<string, unknown>)?.bossCleared).toBe(true);

    // Hardware Android Back closes Gunny overlay and emits minigameClosed with game: 'gunny'
    act(() => {
      window.__cncAndroidBack?.();
    });
    expect(latestHost!.gunnyConfig).toBeNull();
    expect(latestHost!.snowfallSuppressed).toBe(false);
    const closeEvt = emitted.find((e) => e.name === 'minigameClosed');
    expect((closeEvt?.params[0] as Record<string, unknown>)?.game).toBe('gunny');
  });

  it('mounts GunnyGameOverlay with Canvas2D, Wind/Turn HUD, 16-item dock, angle/skip/back-confirm, and Go/Web wire DTO + SSE stream sync', async () => {
    const onClose = vi.fn();
    const backRef = { current: null as (() => boolean) | null };

    act(() => {
      root!.render(
        <GunnyGameOverlay
          key="defeat-modal"
          config={{
            mode: 'solo_pvp',
            mapId: 'bridge',
            weaponId: 'lugach',
            avatarId: 'knight',
            teamSize: 1,
            botDifficulty: 'medium',
            playerName: 'Minh Gunny',
            isGuest: true,
            apiBaseUrl: 'https://api.codeandcafe.com',
            myPlayerId: 'player-self',
            locale: 'vi',
            theme: 'dark',
            themePreset: 'apple-glass',
          }}
          backHandlerRef={backRef}
          onClose={onClose}
        />,
      );
    });
    await flushMicrotasks();

    // Arena canvas + Wind + Turn + 16 Battle Items + POW + FIRE button mounted
    expect(container.querySelector('[data-testid="gunny-arena-canvas"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="gunny-wind-indicator"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="gunny-turn-banner"]')).not.toBeNull();
    expect(container.querySelectorAll('.gunny-item-btn').length).toBe(16);
    expect(container.querySelector('[data-testid="gunny-fire-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="gunny-pow-btn"]')).not.toBeNull();

    // Adjust angle +1 deg
    const angleUpBtn = container.querySelector('[aria-label="Angle Up"]') as HTMLButtonElement;
    expect(angleUpBtn).not.toBeNull();
    act(() => {
      angleUpBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      angleUpBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
    });
    expect(container.textContent).toContain('41°');

    // Use +10% combat prop
    const dmg10Btn = container.querySelector('[data-item-id="dmg_10"]') as HTMLButtonElement;
    act(() => {
      dmg10Btn.click();
    });
    expect(dmg10Btn.className).toContain('gunny-item-btn--active');

    // Back handler opens LeaveConfirm modal on 1st back, dismisses on 2nd back
    let handled1 = false;
    act(() => {
      handled1 = Boolean(backRef.current?.());
    });
    expect(handled1).toBe(true);
    expect(container.querySelector('[data-testid="gunny-leave-modal"]')).not.toBeNull();

    act(() => {
      backRef.current?.();
    });
    expect(container.querySelector('[data-testid="gunny-leave-modal"]')).toBeNull();

    // Verify Go/Web wire DTO normalization (statuses.hideTurns, turnBuffs, bossBannerAlert, wind)
    const normalized = normalizeServerGunnyState({
      room: {
        gameState: {
          matchId: 'srv-1',
          mode: 'boss_raid',
          mapId: 'volcano',
          bossId: 'mathias',
          phase: 'aiming',
          turnNumber: 4,
          activeActorId: 'u-1',
          wind: -2.4,
          bossBannerAlert: 'Ngắt chiêu ngay!',
          actors: [
            {
              id: 'u-1',
              playerType: 'user',
              displayName: 'Alpha',
              team: 1,
              alive: true,
              x: 240,
              y: 520,
              facing: 1,
              angle: 45,
              hp: 1500,
              maxHp: 1650,
              energy: 240,
              maxEnergy: 240,
              dander: 200,
              powActive: true,
              weaponId: 'ronglua',
              avatarId: 'cyber',
              statuses: { hideTurns: 2, frozenTurns: 0, vulnerableTurns: 1 },
              turnBuffs: { shootCount: 3, ballCount: 1, damagePlus: 1.5, usedItems: ['add_two', 'dmg_50'] },
            },
          ],
          craters: [{ x: 800, y: 550, radius: 40 }],
          crystalWalls: [],
        },
      },
    });
    expect(normalized).not.toBeNull();
    expect(normalized!.windTenths).toBe(-24);
    expect(normalized!.telegraphBanner).toBe('Ngắt chiêu ngay!');
    expect(normalized!.actors[0].status.stealthTurns).toBe(2);
    expect(normalized!.actors[0].vulnerableTurns).toBe(1);
    expect(normalized!.actors[0].turnShootCount).toBe(3);
    expect(normalized!.actors[0].turnPowActive).toBe(true);

    // Verify SSE stream subscribes to /api/minigames/gunny/rooms/{id}/stream
    const listeners: Record<string, Array<(evt: MessageEvent) => void>> = {};
    let openedUrl = '';
    const origES = globalThis.EventSource;
    class MockES {
      constructor(url: string) {
        openedUrl = url;
      }
      addEventListener(type: string, fn: (evt: MessageEvent) => void) {
        listeners[type] = [...(listeners[type] ?? []), fn];
      }
      close() {}
    }
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockES;

    const received: number[] = [];
    const unsub = subscribeGunnyRoomStream(
      {
        mode: 'online_pvp',
        roomId: 'room-g1',
        mapId: 'bridge',
        weaponId: 'lugach',
        avatarId: 'knight',
        teamSize: 1,
        botDifficulty: 'medium',
        playerName: 'Alpha',
        isGuest: false,
        accessToken: 'jwt-1',
        apiBaseUrl: 'https://api.codeandcafe.com',
        locale: 'vi',
        theme: 'dark',
        themePreset: 'apple-glass',
      },
      (st) => received.push(st.turnNumber),
    );
    expect(openedUrl).toContain('/api/minigames/gunny/rooms/room-g1/stream?token=jwt-1');
    listeners.state_update?.forEach((fn) =>
      fn({
        data: JSON.stringify({
          room: {
            gameState: {
              matchId: 'srv-1',
              mode: 'online_pvp',
              mapId: 'bridge',
              turnNumber: 7,
              actors: [{ id: 'u-1', name: 'Alpha', team: 1 }],
            },
          },
        }),
      } as MessageEvent),
    );
    expect(received).toContain(7);
    unsub();
    (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
  });

  it('renders Gunny v2 Boss Status Bar (phase/shield/mode chips) and 4-player Squad Strip in Boss Raid HUD', async () => {
    act(() => {
      root!.render(
        <GunnyGameOverlay
          key="defeat-modal"
          config={{
            mode: 'boss_raid',
            mapId: 'volcano',
            bossId: 'mathias',
            pveMode: 'boss_rush',
            bossRushCount: 5,
            maxPlayers: 4,
            allyBotCount: 3,
            weaponId: 'ronglua',
            avatarId: 'mage',
            teamSize: 1,
            botDifficulty: 'hard',
            playerName: 'Leader',
            isGuest: false,
            apiBaseUrl: 'https://api.codeandcafe.com',
            myPlayerId: 'player-self',
            locale: 'vi',
            theme: 'dark',
            themePreset: 'apple-glass',
          }}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const bossBar = container.querySelector('[data-testid="gunny-boss-status-bar"]');
    expect(bossBar).not.toBeNull();
    expect(bossBar?.textContent).toContain('Đợt 1/5');
    expect(bossBar?.textContent).toContain('Liên Đấu Boss');

    const squadStrip = container.querySelector('[data-testid="gunny-squad-strip"]');
    expect(squadStrip).not.toBeNull();
    expect(squadStrip?.querySelectorAll('.gunny-squad-pill').length).toBe(4);
  });

  it('renders Boss Mechanic Reason Pill, Named Shield/WindLock/Vulnerable chips, Player Debuff/Danger Strip, Defeat Cause & >=1150ms non-projectile boss replay timing', async () => {
    const st = createLocalGunnyGame({
      mode: 'boss_raid',
      mapId: 'icepeak',
      bossId: 'frost_empress',
      pveMode: 'campaign',
      maxPlayers: 1,
      allyBotCount: 0,
      weaponId: 'samset',
      avatarId: 'cyber',
      teamSize: 1,
      botDifficulty: 'medium',
      playerName: 'IceBreaker',
      isGuest: true,
      apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
      myPlayerId: 'player-self',
      locale: 'vi',
      theme: 'dark',
      themePreset: 'apple-glass',
    });
    const hero = st.actors.find((a) => a.id === 'player-self')!;
    const boss = st.actors.find((a) => a.kind === 'boss')!;
    boss.bossPhase = 2;
    boss.bossShieldHp = 720;
    boss.bossShieldMaxHp = 720;
    boss.vulnerableTurns = 1;
    boss.rageState = 'charging';
    boss.rageDamageTaken = 400;
    hero.status.burnTurns = 2;
    hero.status.burnDamage = 85;
    hero.status.fatigueTurns = 1;
    st.hazardZones = [
      {
        id: 'hz-fn-1',
        kind: 'frost_nova',
        x: hero.x,
        y: hero.y,
        radius: 110,
        turnsLeft: 1,
        damage: 400,
        ownerId: boss.id,
        label: 'Bão Tuyết Cực Hàn',
      },
    ];
    st.lastBossMechanic = 'Thương Băng Laser xuyên thấu IceBreaker (-380 HP + Mệt Mỏi)!';

    act(() => {
      root!.render(
        <GunnyGameOverlay
          key="active-boss"
          config={{
            mode: 'boss_raid',
            mapId: 'icepeak',
            bossId: 'frost_empress',
            weaponId: 'samset',
            avatarId: 'cyber',
            teamSize: 1,
            botDifficulty: 'medium',
            playerName: 'IceBreaker',
            isGuest: true,
            apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
            myPlayerId: 'player-self',
            initialState: st as unknown as Record<string, unknown>,
            locale: 'vi',
            theme: 'dark',
            themePreset: 'apple-glass',
          }}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const bossBar = container.querySelector('[data-testid="gunny-boss-status-bar"]');
    expect(bossBar?.textContent).toContain('Khiên Băng 720');
    expect(bossBar?.textContent).toContain('Yếu Thế +25% ST');
    expect(bossBar?.textContent).toContain('Khóa Gió ±4.0');
    expect(bossBar?.textContent).toContain('Bắn trúng điểm yếu hoặc đóng Băng để tích phá nộ!');

    const reasonPill = container.querySelector('[data-testid="gunny-boss-reason-pill"]');
    expect(reasonPill?.textContent).toContain('Thương Băng Laser');

    const statusStrip = container.querySelector('[data-testid="gunny-player-status-strip"]');
    expect(statusStrip?.textContent).toContain('NÉ NGAY!');
    expect(statusStrip?.textContent).toContain('Thiêu Đốt');
    expect(statusStrip?.textContent).toContain('Mệt Mỏi');

    // Non-projectile boss replay duration >= 1150ms & crisp popup formatting
    const nonProjBossReplay = {
      seq: 2,
      shooterId: boss.id,
      shooterName: boss.name,
      weaponId: 'phao' as const,
      usedItems: [],
      isPow: false,
      isFly: false,
      isFrost: false,
      angle: 45,
      power: 50,
      facing: -1 as const,
      windBefore: -4,
      projectiles: [],
      bossEvents: [{ kind: 'laser_beam' as const, label: 'Thương Băng (-380 HP)', intensity: 'heavy' as const }],
    };
    expect(getMinReplayDurationMs(nonProjBossReplay)).toBeGreaterThanOrEqual(1150);

    const pops = buildProjectileHitPopups(
      {
        targetId: boss.id,
        damage: 0,
        isCrit: false,
        shieldAbsorbed: 250,
        shieldBroken: true,
        weakPointHit: true,
        staggerAdded: 400,
        rageInterrupted: true,
        newHp: 8000,
        newX: 1300,
        newY: 460,
      },
      nonProjBossReplay,
      getGunnyStrings('vi'),
    );
    const texts = pops.map((p) => p.text);
    expect(texts).toContain('ĐIỂM YẾU x1.6!');
    expect(texts).toContain('+400 PHÁ NỘ!');
    expect(texts).toContain('NGẮT CHIÊU BOSS!');
    expect(texts).toContain('KHIÊN -250');
    expect(texts).toContain('VỠ KHIÊN!');
    expect(texts).not.toContain('ĐÓNG BĂNG!');

    // Defeat modal renders clear KO cause
    const defeatState = structuredClone(st);
    const dHero = defeatState.actors.find((a) => a.id === 'player-self')!;
    dHero.hp = 0;
    dHero.alive = false;
    dHero.koReason = 'damage';
    dHero.lastHitReason = 'Bão Tuyết Cực Hàn (-400 HP)';
    defeatState.phase = 'finished';
    defeatState.winnerTeam = 2;
    act(() => {
      root!.render(
        <GunnyGameOverlay
          key="defeat-modal"
          config={{
            mode: 'boss_raid',
            mapId: 'icepeak',
            bossId: 'frost_empress',
            weaponId: 'samset',
            avatarId: 'cyber',
            teamSize: 1,
            botDifficulty: 'medium',
            playerName: 'IceBreaker',
            isGuest: true,
            apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
            myPlayerId: 'player-self',
            initialState: defeatState as unknown as Record<string, unknown>,
            locale: 'vi',
            theme: 'dark',
            themePreset: 'apple-glass',
          }}
          onClose={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();
    const koCause = container.querySelector('[data-testid="gunny-ko-cause"]');
    expect(koCause?.textContent).toContain('Bão Tuyết Cực Hàn (-400 HP)');
  });
});
