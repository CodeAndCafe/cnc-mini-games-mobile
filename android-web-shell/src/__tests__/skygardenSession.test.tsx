// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SkygardenGameOverlay from '../components/skygarden/SkygardenGameOverlay';
import { cloneGardenState, createNewGarden, saveLocalGarden } from '../components/skygarden/skygardenEngine';
import {
  applyLocalMatchAction,
  createLocalMatch,
  finishLocalMatch,
  tickLocalMatch,
} from '../components/skygarden/skygardenLocalMatch';
import {
  SKYGARDEN_DEFAULT_MATCH_SEC,
  type SkygardenOverlayConfig,
  type SkygardenOverlayScoreReport,
} from '../components/skygarden/skygardenTypes';
import { useSkygardenOverlaySession } from '../components/skygarden/useSkygardenOverlaySession';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const T0 = 1_762_000_000;
const SAVE_KEY = 'cnc_skygarden_state_v1_p1';
const config = (over: Partial<SkygardenOverlayConfig> = {}): SkygardenOverlayConfig => ({
  mode: 'zen_garden',
  maxPlayers: 3,
  aiDifficulty: 'medium',
  isSoloAi: true,
  playerType: 'guest',
  playerId: 'p1',
  playerName: 'Hieu',
  isGuest: true,
  apiBaseUrl: 'http://test.local',
  locale: 'vi',
  theme: 'light',
  themePreset: 'apple-glass',
  ...over,
});

type Reply = { status?: number; body: unknown };
let calls: Array<{ url: string; body: Record<string, unknown> | null }>;
let server: (url: string, body: Record<string, unknown> | null) => Reply | null;

describe('Sky Garden session', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0 * 1000);
    window.localStorage.clear();
    calls = [];
    server = () => null;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      calls.push({ url, body });
      const reply = server(url, body);
      if (!reply) throw new Error('offline');
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  type Session = ReturnType<typeof useSkygardenOverlaySession>;
  type Params = Parameters<typeof useSkygardenOverlaySession>[0];
  function mount(cfg: SkygardenOverlayConfig, over: Partial<Params> = {}): { now: () => Session; toasts: string[] } {
    let latest: Session | null = null;
    const toasts: string[] = [];
    function Probe() {
      latest = useSkygardenOverlaySession({
        config: cfg,
        showToast: (m) => toasts.push(m),
        playCue: () => {},
        onClose: () => {},
        onFollowRoom: () => {},
        onNewRound: () => {},
        ...over,
      });
      return null;
    }
    act(() => root.render(<Probe />));
    return { now: () => latest as unknown as Session, toasts };
  }
  const pass = (sec: number) => act(async () => void (await vi.advanceTimersByTimeAsync(sec * 1000)));

  it('reports a finished match once, with its real result, and leaves the home garden alone', async () => {
    const home = createNewGarden('p1', 'Hieu', 'zen_garden', 5, T0);
    home.gold = 4321;
    saveLocalGarden('p1', home);
    const saved = window.localStorage.getItem(SAVE_KEY);
    const reports: SkygardenOverlayScoreReport[] = [];
    const s = mount(config({ mode: 'harvest_festival' }), { onScoreUpdated: (r) => reports.push(r) });
    await pass(SKYGARDEN_DEFAULT_MATCH_SEC + 30);

    expect(s.now().match?.phase).toBe('finished');
    expect(reports).toHaveLength(1);
    // The player never did anything, so the bots must win.
    expect(reports[0].won).toBe(false);
    expect(reports[0].myRank).toBeGreaterThan(1);
    const solo = calls.filter((c) => c.url.endsWith('/solo'));
    expect(solo).toHaveLength(1);
    expect(solo[0].body?.won).toBe(false);
    expect(window.localStorage.getItem(SAVE_KEY)).toBe(saved);
  }, 60_000);

  it('sends campaign stars to the server and never saves the stage garden as the home garden', async () => {
    const home = createNewGarden('p1', 'Hieu', 'zen_garden', 5, T0);
    const srv = cloneGardenState(home);
    server = (url) =>
      url.endsWith('/garden') || url.endsWith('/garden/action')
        ? { body: { garden: srv, result: { success: true, messageVi: 'ok', actionType: 'x' } } }
        : null;
    saveLocalGarden('p1', home);
    const s = mount(config());
    await pass(1);
    const goldBefore = s.now().garden?.gold;
    act(() => void s.now().startCampaignStage('1-1'));
    const run = s.now().campaignRun!;
    act(() => s.now().setCampaignRun({ ...run, earnedStars: 2, metrics: { ...run.metrics, harvests: 999 } }));
    act(() => s.now().finishCampaignEarly());
    await pass(1);

    expect(s.now().campaignRun?.committed).toBe(true);
    const sent = calls.filter((c) => c.body?.type === 'complete_campaign_stage');
    expect(sent).toHaveLength(1);
    expect(sent[0].body?.stageId).toBe('1-1');
    act(() => s.now().setCampaignRun(null));
    expect(s.now().garden?.gold).toBe(goldBefore);
  });

  it('does not claim a score was saved when the server cannot be reached', async () => {
    const s = mount(config());
    await act(async () => s.now().saveZenScore());
    expect(s.toasts.join(' ')).toContain('Chưa gửi được');
  });

  it('keeps actions made offline and sends them after a restart', async () => {
    const s = mount(config());
    act(() => void s.now().act({ actionId: 'w1', type: 'water', plotIndex: 0 }));
    act(() => root.unmount());
    expect(window.localStorage.getItem(`${SAVE_KEY}:queue`)).toContain('w1');

    root = createRoot(host);
    const srv = createNewGarden('p1', 'Hieu', 'zen_garden', 5, T0);
    server = (url) =>
      url.includes('/garden') ? { body: { garden: srv, result: { success: true, messageVi: 'ok' } } } : null;
    calls = [];
    mount(config());
    await pass(1);
    expect(calls.find((c) => c.url.endsWith('/garden/action'))?.body?.actionId).toBe('w1');
    expect(window.localStorage.getItem(`${SAVE_KEY}:queue`)).toBeNull();
  });

  it('refuses actions until the online room has arrived', () => {
    const s = mount(config({ roomId: 'r1', mode: 'harvest_festival' }));
    expect(s.now().garden).toBeNull();
    expect(s.now().act({ type: 'water', plotIndex: 0 }).ok).toBe(false);
  });

  it('follows a rematch into the new room', async () => {
    const followed: string[] = [];
    server = (url) => (url.endsWith('/rematch') ? { body: { rematchRoomId: 'r2', room: { id: 'r2', status: 'waiting' } } } : null);
    const s = mount(config({ roomId: 'r1', mode: 'harvest_festival' }), { onFollowRoom: (id) => followed.push(id) });
    await act(async () => s.now().rematch());
    expect(followed).toEqual(['r2']);
  });

  it('Back closes the plot tray before anything else and lets the game close when nothing is open', async () => {
    const back = { current: null as (() => boolean) | null };
    act(() =>
      root.render(
        <SkygardenGameOverlay config={config()} containerMode="contained" backHandlerRef={back} onClose={() => {}} />,
      ),
    );
    await pass(1);
    const keys = host.querySelectorAll<HTMLButtonElement>('.sg-plot-keys button');
    expect(keys).toHaveLength(8);
    act(() => void keys[7].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    expect(host.querySelector('.sg-tray')).not.toBeNull();
    act(() => expect(back.current?.()).toBe(true));
    expect(host.querySelector('.sg-tray')).toBeNull();
    act(() => expect(back.current?.()).toBe(false));
  });
});

describe('Sky Garden match against bots', () => {
  const start = (mode: 'harvest_festival' | 'coop_beanstalk') =>
    createLocalMatch({ matchId: 'm1', mode, playerId: 'p1', playerName: 'A', playerType: 'guest', playerCount: 3, nowSec: T0 });

  it('harder bots score more', () => {
    const score = (difficulty: 'easy' | 'hard') => {
      const m = start('harvest_festival');
      for (let t = 1; t <= SKYGARDEN_DEFAULT_MATCH_SEC; t += 1) tickLocalMatch(m, difficulty, T0 + t);
      expect(m.phase).toBe('finished');
      expect(m.finalStandings.map((s) => s.placement)).toEqual([1, 2, 3]);
      return m.players.filter((p) => p.isBot).reduce((sum, p) => sum + p.prosperityScore, 0);
    };
    expect(score('hard')).toBeGreaterThan(score('easy'));
  }, 60_000);

  it('ends a co-op match as soon as the team reaches the goal', () => {
    const m = start('coop_beanstalk');
    m.coopGoal = 1;
    expect(tickLocalMatch(m, 'easy', T0 + 1)).toBe(true);
    expect(m.coopWon).toBe(true);
  });

  it('accepts nothing after the end', () => {
    const m = start('harvest_festival');
    finishLocalMatch(m, T0 + 5);
    expect(applyLocalMatchAction(m, 'p1', 'easy', { type: 'water', plotIndex: 0 }, T0 + 6).ok).toBe(false);
  });
});

const WEB = resolve(__dirname, '../../../../cnc-mini-games-web/src');
describe.skipIf(!existsSync(WEB))('files shared with the web client', () => {
  it.each([
    ['skyLayout.ts', 'components/minigame/skygarden'],
    ['skyScene.ts', 'components/minigame/skygarden'],
    ['skyEffects.ts', 'components/minigame/skygarden'],
    ['skyStage.ts', 'components/minigame/skygarden'],
    ['gardenSync.ts', 'lib/minigame/skygarden'],
  ])('%s is identical', (file, dir) => {
    const text = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    expect(text(resolve(__dirname, '../components/skygarden', file))).toBe(text(resolve(WEB, dir, file)));
  });
});
