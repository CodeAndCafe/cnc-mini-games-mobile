import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import { isDocumentHidden, subscribeDocumentVisibility } from '../../lib/arcadeAudio';
import { hydrateGardenState } from './skygardenHydrate';
import {
  SKYGARDEN_COOP_GOAL_SCORE,
  SKYGARDEN_DEFAULT_MATCH_SEC,
  isValidSkygardenMode,
  type SkygardenActionPayload,
  type SkygardenActionResult,
  type SkygardenMode,
  type SkygardenNeighborInteractPayload,
  type SkygardenNeighborInteractResult,
  type SkygardenNeighborSummary,
  type SkygardenOverlayConfig,
  type SkygardenRoomLobby,
  type SkygardenRoomPlayerState,
  type SkygardenRoomSnapshot,
  type SkygardenRoomStanding,
  type SkygardenRoomState,
  type SkygardenState,
} from './skygardenTypes';

type AnyRec = Record<string, unknown>;

function asRec(v: unknown): AnyRec | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as AnyRec) : null;
}
function asStr(v: unknown, fb = ''): string {
  return typeof v === 'string' ? v : fb;
}
function asNum(v: unknown, fb = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fb;
}
function asBool(v: unknown, fb = false): boolean {
  return typeof v === 'boolean' ? v : fb;
}

function buildHeaders(cfg: SkygardenOverlayConfig, json = false): Record<string, string> {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  if (cfg.accessToken) h.Authorization = `Bearer ${cfg.accessToken}`;
  if (cfg.guestToken) h['X-Guest-Token'] = cfg.guestToken;
  return h;
}

function baseUrl(cfg: SkygardenOverlayConfig): string {
  return cfg.apiBaseUrl.replace(/\/+$/, '');
}

export function normalizeServerSkygardenRoomState(raw: unknown): SkygardenRoomState | null {
  const root = asRec(raw);
  if (!root) return null;
  const room = asRec(root.room);
  const g = asRec(root.gameState) ?? asRec(room?.gameState) ?? asRec(root.state) ?? root;
  if (!Array.isArray(g.players)) return null;

  const mode: SkygardenMode = isValidSkygardenMode(g.mode ?? room?.mode)
    ? ((g.mode ?? room?.mode) as SkygardenMode)
    : 'harvest_festival';
  const phase = asStr(g.phase, 'playing') === 'finished' ? 'finished' : 'playing';
  const players: SkygardenRoomPlayerState[] = g.players.map((p, idx) => {
    const rec = asRec(p) ?? {};
    const ptRaw = asStr(rec.playerType).toLowerCase();
    const isBot = asBool(rec.isBot ?? rec.isAi, ptRaw === 'bot' || ptRaw === 'ai');
    const garden = rec.garden ? hydrateGardenState(rec.garden) : null;
    return {
      id: asStr(rec.id, `seat_${idx}`),
      seatIndex: Math.max(0, Math.floor(asNum(rec.seatIndex, idx))),
      playerType: isBot ? 'bot' : ptRaw === 'guest' ? 'guest' : 'user',
      playerId: typeof rec.playerId === 'string' && rec.playerId ? rec.playerId : null,
      displayName: asStr(rec.displayName, `Người chơi ${idx + 1}`),
      isBot,
      connected: asBool(rec.connected, true),
      isHost: asBool(rec.isHost, idx === 0),
      prosperityScore: Math.max(
        0,
        Math.floor(asNum(rec.prosperityScore ?? garden?.prosperityScore, 0)),
      ),
      ...(garden ? { garden } : {}),
    };
  });

  const rawStandings = Array.isArray(g.finalStandings ?? g.standings)
    ? ((g.finalStandings ?? g.standings) as unknown[])
    : [];
  const finalStandings: SkygardenRoomStanding[] = rawStandings.map((item, idx) => {
    const s = asRec(item) ?? {};
    return {
      playerId: asStr(s.playerId),
      displayName: asStr(s.displayName, `Hạng ${idx + 1}`),
      placement: Math.max(1, Math.floor(asNum(s.placement ?? s.rank, idx + 1))),
      prosperityScore: Math.max(0, Math.floor(asNum(s.prosperityScore ?? s.score, 0))),
      totalHarvests: Math.max(0, Math.floor(asNum(s.totalHarvests, 0))),
      rareHarvests: Math.max(0, Math.floor(asNum(s.rareHarvests, 0))),
      airshipsLaunched: Math.max(0, Math.floor(asNum(s.airshipsLaunched, 0))),
      eloDelta: Math.round(asNum(s.eloDelta, 0)),
      isBot: asBool(s.isBot ?? s.isAi, false),
    };
  });

  const durationSec = Math.max(
    30,
    Math.floor(asNum(g.matchDurationSec ?? g.durationSec, SKYGARDEN_DEFAULT_MATCH_SEC)),
  );
  const startedAtSec = Math.floor(asNum(g.startedAtSec, 0));
  const endsAtSec = Math.floor(asNum(g.endsAtSec, 0));
  const lastTickSec = Math.floor(asNum(g.lastTickSec, 0));
  const finishedAtSec = Math.floor(
    asNum(g.finishedAtSec, phase === 'finished' ? lastTickSec || endsAtSec : 0),
  );
  const hasExplicitRem =
    g.remainingSec !== undefined &&
    g.remainingSec !== null &&
    Number.isFinite(Number(g.remainingSec));
  const nowSec = Math.floor(Date.now() / 1000);
  const refNowSec = Math.max(lastTickSec, nowSec);
  const remainingSec =
    phase === 'finished'
      ? 0
      : hasExplicitRem
        ? Math.max(0, Math.floor(asNum(g.remainingSec, durationSec)))
        : endsAtSec > 0
          ? Math.max(0, endsAtSec - refNowSec)
          : durationSec;

  return {
    matchId: asStr(g.matchId ?? room?.id, 'sg-match'),
    mode,
    phase,
    durationSec,
    remainingSec,
    startedAtSec,
    ...(endsAtSec > 0 ? { endsAtSec } : {}),
    ...(lastTickSec > 0 ? { lastTickSec } : {}),
    finishedAtSec,
    coopScore: Math.max(0, Math.floor(asNum(g.coopTotalScore ?? g.coopScore, 0))),
    coopGoal: Math.max(
      1000,
      Math.floor(asNum(g.coopGoalScore ?? g.coopGoal, SKYGARDEN_COOP_GOAL_SCORE)),
    ),
    coopWon: asBool(g.coopCleared ?? g.coopWon, false),
    winnerId: asStr(g.winnerId) || null,
    players,
    finalStandings,
  };
}

/** The lobby of a room that has not started yet. */
function readLobby(room: AnyRec, myActorId: string | null): SkygardenRoomLobby | null {
  if (asStr(room.status) !== 'waiting') return null;
  const players = Array.isArray(room.players) ? room.players.map((p) => asRec(p) ?? {}) : [];
  const me = stripActorPrefix(myActorId);
  return {
    names: players.map((p, i) => asStr(p.displayName, `Người chơi ${i + 1}`)),
    maxPlayers: Math.max(2, Math.floor(asNum(room.maxPlayers, 4))),
    iAmHost: players.some((p) => asBool(p.isHost) && stripActorPrefix(asStr(p.id)) === me && me !== ''),
  };
}

function readSnapshot(
  data: AnyRec,
  cfg: SkygardenOverlayConfig,
  fallbackActorId: string | null,
): SkygardenRoomSnapshot {
  const room = asRec(data.room) ?? data;
  const status = asStr(room.status ?? data.status, 'playing');
  const myActorId = asStr(room.myActorId ?? data.myActorId) || fallbackActorId;
  const waiting = status === 'waiting';
  return {
    roomId: asStr(room.id, cfg.roomId ?? ''),
    roomCode: asStr(room.roomCode ?? room.code, cfg.roomCode ?? ''),
    status: waiting ? 'waiting' : status === 'finished' ? 'finished' : 'playing',
    version: Math.max(0, Math.floor(asNum(room.version, 0))),
    myActorId,
    roomState: waiting ? null : normalizeServerSkygardenRoomState(data),
    lobby: waiting ? readLobby(room, myActorId) : null,
    verifiedResult: data.verifiedResult ?? room.verifiedResult,
  };
}

export function stripActorPrefix(id: string | null | undefined): string {
  return (id ?? '').replace(/^(user|guest):/i, '').trim();
}

export async function fetchPersistentGarden(cfg: SkygardenOverlayConfig): Promise<SkygardenState | null> {
  try {
    const res = await fetch(`${baseUrl(cfg)}/api/minigames/skygarden/garden`, {
      method: 'GET',
      headers: buildHeaders(cfg),
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = asRec(await res.json());
    return hydrateGardenState(data?.garden ?? data);
  } catch {
    return null;
  }
}

export type SkygardenReply<G> =
  | { status: 'ok'; garden: G; result: SkygardenActionResult | null; body: AnyRec }
  | { status: 'rejected'; error: string }
  | { status: 'offline' };

/** Failures worth trying again are 'offline'; anything else is a real refusal. */
async function postAction<G>(
  cfg: SkygardenOverlayConfig,
  path: string,
  payload: SkygardenActionPayload,
  read: (body: AnyRec) => G | null,
): Promise<SkygardenReply<G>> {
  try {
    const res = await fetch(`${baseUrl(cfg)}/api/minigames/skygarden/${path}`, {
      method: 'POST',
      headers: buildHeaders(cfg, true),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (res.status === 401 || res.status === 408 || res.status === 429 || res.status >= 500) {
      return { status: 'offline' };
    }
    const body = asRec(await res.json().catch(() => null)) ?? {};
    if (!res.ok) {
      return {
        status: 'rejected',
        error: asStr(body.message) || asStr(body.error) || 'Máy chủ không nhận thao tác này',
      };
    }
    const garden = read(body);
    if (!garden) return { status: 'offline' };
    return {
      status: 'ok',
      garden,
      result: asRec(body.result) as unknown as SkygardenActionResult | null,
      body,
    };
  } catch {
    return { status: 'offline' };
  }
}

export function sendPersistentGardenAction(
  cfg: SkygardenOverlayConfig,
  payload: SkygardenActionPayload,
): Promise<SkygardenReply<SkygardenState>> {
  return postAction(cfg, 'garden/action', payload, (body) => hydrateGardenState(body.garden));
}

export function sendSkygardenRoomAction(
  cfg: SkygardenOverlayConfig,
  payload: SkygardenActionPayload,
): Promise<SkygardenReply<SkygardenRoomState>> {
  return postAction(cfg, `rooms/${encodeURIComponent(cfg.roomId ?? '')}/action`, payload, (body) =>
    normalizeServerSkygardenRoomState(asRec(body.room) ?? body),
  );
}

export async function fetchNeighborsList(cfg: SkygardenOverlayConfig): Promise<SkygardenNeighborSummary[] | null> {
  try {
    const res = await fetch(`${baseUrl(cfg)}/api/minigames/skygarden/neighbors`, {
      method: 'GET',
      headers: buildHeaders(cfg),
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = asRec(await res.json());
    const arr = Array.isArray(data?.neighbors) ? data.neighbors : Array.isArray(data) ? data : null;
    return arr as SkygardenNeighborSummary[] | null;
  } catch {
    return null;
  }
}

export async function fetchNeighborGarden(
  cfg: SkygardenOverlayConfig,
  targetId: string,
): Promise<SkygardenState | null> {
  try {
    const res = await fetch(
      `${baseUrl(cfg)}/api/minigames/skygarden/neighbors/${encodeURIComponent(targetId)}`,
      { method: 'GET', headers: buildHeaders(cfg), credentials: 'include' },
    );
    if (!res.ok) return null;
    const data = asRec(await res.json());
    return hydrateGardenState(data?.garden ?? data);
  } catch {
    return null;
  }
}

export async function sendNeighborInteraction(
  cfg: SkygardenOverlayConfig,
  targetId: string,
  payload: SkygardenNeighborInteractPayload,
): Promise<{
  visitor?: SkygardenState;
  target?: SkygardenState;
  result?: SkygardenNeighborInteractResult;
} | null> {
  try {
    const res = await fetch(
      `${baseUrl(cfg)}/api/minigames/skygarden/neighbors/${encodeURIComponent(targetId)}/interact`,
      {
        method: 'POST',
        headers: buildHeaders(cfg, true),
        credentials: 'include',
        body: JSON.stringify(payload),
      },
    );
    if (!res.ok) return null;
    const data = asRec(await res.json());
    const visitor = hydrateGardenState(data?.visitorGarden ?? data?.visitor ?? data?.garden) ?? undefined;
    const target = hydrateGardenState(data?.neighborGarden ?? data?.target) ?? undefined;
    return {
      visitor,
      target,
      result: (asRec(data?.result) as unknown as SkygardenNeighborInteractResult | undefined) ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function submitSoloSkygardenSession(
  cfg: SkygardenOverlayConfig,
  garden: SkygardenState,
  durationSec: number,
  match: { matchId: string; won: boolean },
): Promise<{ verifiedResult?: unknown; eloDelta?: number } | null> {
  try {
    let peakPotLevel = 0;
    for (const pl of garden.plots) {
      if (pl.potLevel > peakPotLevel) peakPotLevel = pl.potLevel;
    }
    const res = await fetch(`${baseUrl(cfg)}/api/minigames/skygarden/solo`, {
      method: 'POST',
      headers: buildHeaders(cfg, true),
      credentials: 'include',
      body: JSON.stringify({
        matchId: match.matchId,
        mode: garden.mode,
        durationSec: Math.max(1, Math.floor(durationSec)),
        prosperityScore: garden.prosperityScore,
        gold: garden.gold,
        level: garden.level,
        totalHarvests: garden.stats.totalHarvests,
        rareHarvests: garden.stats.rareHarvests,
        hybridsBred: garden.stats.hybridsBred,
        productsCrafted: garden.stats.productsCrafted,
        airshipsLaunched: garden.stats.airshipsLaunched,
        peakPotLevel: Math.max(peakPotLevel, garden.stats.peakPotLevel),
        won: match.won,
      }),
    });
    if (!res.ok) return null;
    const data = asRec(await res.json());
    return {
      verifiedResult: data?.verifiedResult,
      eloDelta: typeof data?.eloDelta === 'number' ? data.eloDelta : undefined,
    };
  } catch {
    return null;
  }
}

async function roomCall(
  cfg: SkygardenOverlayConfig,
  path: string,
  method: 'GET' | 'POST',
): Promise<AnyRec | null> {
  if (!cfg.roomId) return null;
  try {
    const res = await fetch(
      `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}${path}`,
      {
        method,
        headers: buildHeaders(cfg, method === 'POST'),
        credentials: 'include',
        ...(method === 'POST' ? { body: '{}' } : {}),
      },
    );
    return res.ok ? asRec(await res.json()) : null;
  } catch {
    return null;
  }
}

export async function fetchSkygardenRoom(cfg: SkygardenOverlayConfig): Promise<SkygardenRoomSnapshot | null> {
  const data = await roomCall(cfg, '', 'GET');
  return data ? readSnapshot(data, cfg, cfg.myPlayerId ?? null) : null;
}

export async function startSkygardenRoom(cfg: SkygardenOverlayConfig): Promise<SkygardenRoomSnapshot | null> {
  const data = await roomCall(cfg, '/start', 'POST');
  return data ? readSnapshot(data, cfg, cfg.myPlayerId ?? null) : null;
}

/** A rematch is a new room. Returns its id, or null when the server did not make one. */
export async function requestSkygardenRematch(cfg: SkygardenOverlayConfig): Promise<string | null> {
  const data = await roomCall(cfg, '/rematch', 'POST');
  if (!data) return null;
  return asStr(data.rematchRoomId) || asStr(asRec(data.room)?.id) || null;
}

export async function leaveSkygardenRoom(cfg: SkygardenOverlayConfig): Promise<void> {
  await roomCall(cfg, '/leave', 'POST');
}

export function subscribeSkygardenRoomStream(
  cfg: SkygardenOverlayConfig,
  callbacks: {
    onSnapshot: (snap: SkygardenRoomSnapshot) => void;
    onError?: () => void;
    onRoomClosed?: (reason: string) => void;
    onRematch?: (roomId: string) => void;
  },
): () => void {
  if (!cfg.roomId || typeof EventSource === 'undefined') return () => {};
  const qs = new URLSearchParams();
  if (cfg.accessToken) qs.set('token', cfg.accessToken);
  if (cfg.guestToken) qs.set('guestToken', cfg.guestToken);
  const query = qs.toString();
  const url = `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}/stream${
    query ? `?${query}` : ''
  }`;

  let closed = false;
  let roomClosedNotified = false;
  let currentStatus: 'waiting' | 'playing' | 'finished' = 'playing';
  let dynamicActorId: string | null = cfg.myPlayerId || cfg.playerId || null;
  let es: EventSource | null = null;
  let detachKicked: (() => void) | null = null;
  let reconnectTimer: number | null = null;

  const notifyRoomClosed = (reason: string) => {
    if (roomClosedNotified) return;
    roomClosedNotified = true;
    closed = true;
    detachKicked?.();
    detachKicked = null;
    es?.close();
    es = null;
    callbacks.onRoomClosed?.(reason);
  };

  const detachPagehide = attachRoomPagehideLeave({
    url: `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}/leave`,
    headers: buildHeaders(cfg, true),
    shouldLeave: () => currentStatus === 'waiting',
  });

  const handlePayload = (rawStr: string) => {
    if (closed) return;
    try {
      const data = asRec(JSON.parse(rawStr));
      if (!data) return;
      const room = asRec(data.room) ?? data;
      const nextRoom = asStr(data.rematchRoomId ?? room.rematchRoomId);
      if (nextRoom && nextRoom !== cfg.roomId) callbacks.onRematch?.(nextRoom);
      const snap = readSnapshot(data, cfg, dynamicActorId);
      currentStatus = snap.status;
      dynamicActorId = snap.myActorId ?? dynamicActorId;
      callbacks.onSnapshot(snap);
    } catch {
      // Ignore malformed SSE payload
    }
  };

  const connect = () => {
    if (closed || isDocumentHidden()) return;
    es = new EventSource(url);
    es.addEventListener('state_update', (ev) => handlePayload((ev as MessageEvent).data));
    es.addEventListener('snapshot', (ev) => handlePayload((ev as MessageEvent).data));
    es.addEventListener('room_closed', () => notifyRoomClosed('room_closed'));
    es.onmessage = (ev) => handlePayload(ev.data);
    detachKicked = attachRoomKickedSseListener(
      es,
      () => [dynamicActorId, cfg.myPlayerId, cfg.playerId],
      (reason) => notifyRoomClosed(reason),
    );
    es.onerror = () => {
      if (closed) return;
      callbacks.onError?.();
      es?.close();
      es = null;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        if (!closed) connect();
      }, 2500);
    };
  };

  connect();
  const unsubVis = subscribeDocumentVisibility((hidden) => {
    if (!hidden && !closed && !es) connect();
  });

  return () => {
    closed = true;
    detachPagehide();
    detachKicked?.();
    unsubVis();
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    es?.close();
    es = null;
  };
}
