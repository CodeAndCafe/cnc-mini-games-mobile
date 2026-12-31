/** A timed match played on the device against bots, with the same rules as an online room. */
import {
  advanceGarden,
  applyGardenAction,
  cloneGardenState,
  createNewGarden,
  seedFromString,
} from './skygardenEngine';
import {
  SKYGARDEN_COOP_GOAL_SCORE,
  SKYGARDEN_DEFAULT_MATCH_SEC,
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenActionPayload,
  type SkygardenActionResult,
  type SkygardenAiDifficulty,
  type SkygardenMode,
  type SkygardenRoomPlayerState,
  type SkygardenRoomState,
  type SkygardenState,
} from './skygardenTypes';

const BOT_NAMES = ['Bot Mây Trắng', 'Bot Tinh Vân', 'Bot Nắng Mai'] as const;
const BOT_MOVES: Record<SkygardenAiDifficulty, number> = { easy: 1, medium: 2, hard: 4 };

export function createLocalMatch(params: {
  matchId: string;
  mode: SkygardenMode;
  playerId: string;
  playerName: string;
  playerType: 'user' | 'guest';
  playerCount: number;
  nowSec: number;
}): SkygardenRoomState {
  const { matchId, mode, nowSec } = params;
  const count = Math.max(2, Math.min(4, Math.floor(params.playerCount) || 3));
  const players: SkygardenRoomPlayerState[] = Array.from({ length: count }, (_, i) => {
    const human = i === 0;
    const id = human ? params.playerId : `bot-${i}`;
    const displayName = human ? params.playerName : BOT_NAMES[i - 1];
    const garden = createNewGarden(id, displayName, mode, seedFromString(`${matchId}:${id}:${i}`), nowSec);
    return {
      id,
      seatIndex: i,
      playerType: human ? params.playerType : 'bot',
      playerId: human ? params.playerId : null,
      displayName,
      isBot: !human,
      connected: true,
      isHost: human,
      prosperityScore: garden.prosperityScore,
      garden,
    };
  });
  const coop = mode === 'coop_beanstalk';
  return {
    matchId,
    mode,
    phase: 'playing',
    durationSec: SKYGARDEN_DEFAULT_MATCH_SEC,
    remainingSec: SKYGARDEN_DEFAULT_MATCH_SEC,
    startedAtSec: nowSec,
    endsAtSec: nowSec + SKYGARDEN_DEFAULT_MATCH_SEC,
    lastTickSec: nowSec,
    finishedAtSec: 0,
    coopScore: coop ? players.reduce((sum, p) => sum + p.prosperityScore, 0) : 0,
    coopGoal: coop ? Math.floor((SKYGARDEN_COOP_GOAL_SCORE * count) / 2) : SKYGARDEN_COOP_GOAL_SCORE,
    coopWon: false,
    winnerId: null,
    players,
    finalStandings: [],
  };
}

export function cloneMatch(m: SkygardenRoomState): SkygardenRoomState {
  return {
    ...m,
    players: m.players.map((p) => ({ ...p, ...(p.garden ? { garden: cloneGardenState(p.garden) } : {}) })),
  };
}

/** Players from first to last. */
export function rankPlayers(m: SkygardenRoomState): SkygardenRoomPlayerState[] {
  return [...m.players].sort(
    (a, b) =>
      b.prosperityScore - a.prosperityScore ||
      (b.garden?.gold ?? 0) - (a.garden?.gold ?? 0) ||
      (b.garden?.stats.totalHarvests ?? 0) - (a.garden?.stats.totalHarvests ?? 0) ||
      a.seatIndex - b.seatIndex,
  );
}

function botActOnce(g: SkygardenState, nowSec: number): boolean {
  const unlocked = g.unlockedTiers * SKYGARDEN_PLOTS_PER_TIER;
  for (let i = 0; i < unlocked; i += 1) {
    if (g.plots[i].plantId && g.plots[i].progress >= SKYGARDEN_PROGRESS_MAX) {
      if (applyGardenAction(g, { type: 'harvest', plotIndex: i }, nowSec).ok) return true;
    }
  }
  for (let i = 0; i < unlocked; i += 1) {
    if (g.plots[i].pest !== 'none') {
      if (applyGardenAction(g, { type: 'clear_pest', plotIndex: i }, nowSec).ok) return true;
    }
  }
  for (let i = 0; i < g.airship.crates.length; i += 1) {
    const c = g.airship.crates[i];
    if (c.fulfilled) continue;
    const have = c.itemKind === 'product' ? (g.products[c.itemId] ?? 0) : (g.crops[c.itemId] ?? 0);
    if (have >= c.quantity) {
      if (applyGardenAction(g, { type: 'fulfill_airship', crateIndex: i }, nowSec).ok) return true;
    }
  }
  for (let i = 0; i < unlocked; i += 1) {
    if (g.plots[i].potId && !g.plots[i].plantId) {
      const plantId = (g.seeds.sun_rose ?? 0) > 0 ? 'sun_rose' : (g.seeds.dew_fern ?? 0) > 0 ? 'dew_fern' : 'sunflower';
      if (applyGardenAction(g, { type: 'plant', plotIndex: i, plantId }, nowSec).ok) return true;
    }
  }
  for (let i = 0; i < unlocked; i += 1) {
    if (g.plots[i].plantId && !g.plots[i].watered && g.plots[i].progress < SKYGARDEN_PROGRESS_MAX) {
      if (applyGardenAction(g, { type: 'water', plotIndex: i }, nowSec).ok) return true;
    }
  }
  for (const [id, cnt] of Object.entries(g.crops)) {
    if (cnt >= 4) {
      if (applyGardenAction(g, { type: 'sell_market', itemId: id, itemKind: 'crop', quantity: cnt - 2 }, nowSec).ok) {
        return true;
      }
    }
  }
  return false;
}

function syncScores(m: SkygardenRoomState): void {
  for (const p of m.players) if (p.garden) p.prosperityScore = p.garden.prosperityScore;
  if (m.mode === 'coop_beanstalk') m.coopScore = m.players.reduce((sum, p) => sum + p.prosperityScore, 0);
}

export function finishLocalMatch(m: SkygardenRoomState, nowSec: number): void {
  if (m.phase === 'finished') return;
  syncScores(m);
  m.phase = 'finished';
  m.finishedAtSec = nowSec;
  m.remainingSec = 0;
  const ranked = rankPlayers(m);
  m.finalStandings = ranked.map((p, i) => ({
    playerId: p.id,
    displayName: p.displayName,
    placement: i + 1,
    prosperityScore: p.prosperityScore,
    totalHarvests: p.garden?.stats.totalHarvests ?? 0,
    rareHarvests: p.garden?.stats.rareHarvests ?? 0,
    airshipsLaunched: p.garden?.stats.airshipsLaunched ?? 0,
    eloDelta: 0,
    isBot: p.isBot,
  }));
  const [first, second] = ranked;
  const draw =
    m.mode === 'harvest_festival' &&
    first.prosperityScore === second?.prosperityScore &&
    first.garden?.gold === second.garden?.gold &&
    first.garden?.stats.totalHarvests === second.garden?.stats.totalHarvests;
  m.winnerId = draw ? null : first.id;
}

function checkCoopGoal(m: SkygardenRoomState, nowSec: number): boolean {
  if (m.mode !== 'coop_beanstalk' || m.coopScore < m.coopGoal) return false;
  m.coopWon = true;
  finishLocalMatch(m, nowSec);
  return true;
}

/** Changes the match in place. Returns true when this step ended it. */
export function tickLocalMatch(
  m: SkygardenRoomState,
  difficulty: SkygardenAiDifficulty,
  nowSec: number,
): boolean {
  if (m.phase === 'finished') return false;
  const endsAt = m.endsAtSec ?? nowSec;
  const until = Math.min(Math.max(m.lastTickSec ?? nowSec, nowSec), endsAt);
  for (const p of m.players) {
    const g = p.garden;
    if (!g) continue;
    advanceGarden(g, g.lastTickSec, until);
    if (!p.isBot) continue;
    for (let i = 0; i < BOT_MOVES[difficulty]; i += 1) if (!botActOnce(g, until)) break;
  }
  m.lastTickSec = until;
  m.remainingSec = Math.max(0, endsAt - until);
  syncScores(m);
  if (checkCoopGoal(m, until)) return true;
  if (until < endsAt) return false;
  finishLocalMatch(m, until);
  return true;
}

export function applyLocalMatchAction(
  m: SkygardenRoomState,
  playerId: string,
  difficulty: SkygardenAiDifficulty,
  action: SkygardenActionPayload,
  nowSec: number,
): { ok: true; result: SkygardenActionResult } | { ok: false; error: string } {
  const over = { ok: false as const, error: 'Ván đấu Vườn Mây đã kết thúc' };
  if (m.phase === 'finished' || nowSec >= (m.endsAtSec ?? nowSec + 1)) {
    tickLocalMatch(m, difficulty, nowSec);
    return over;
  }
  const garden = m.players.find((p) => p.id === playerId)?.garden;
  if (!garden) return over;
  const res = applyGardenAction(garden, action, nowSec);
  if (!res.ok) return res;
  syncScores(m);
  checkCoopGoal(m, nowSec);
  return res;
}
