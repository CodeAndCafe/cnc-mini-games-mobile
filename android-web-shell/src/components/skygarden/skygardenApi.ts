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

export async function sendPersistentGardenAction(
  cfg: SkygardenOverlayConfig,
  payload: SkygardenActionPayload,
): Promise<{
  garden: SkygardenState | null;
  result?: SkygardenActionResult;
  hotDealItems?: string[];
  serverNowSec?: number;
} | null> {
  try {
    const res = await fetch(`${baseUrl(cfg)}/api/minigames/skygarden/garden/action`, {
      method: 'POST',
      headers: buildHeaders(cfg, true),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = asRec(await res.json());
    return {
      garden: data?.garden ? hydrateGardenState(data.garden) : null,
      result: (asRec(data?.result) as unknown as SkygardenActionResult | undefined) ?? undefined,
      hotDealItems: Array.isArray(data?.hotDealItems)
        ? data.hotDealItems.filter((x): x is string => typeof x === 'string')
        : undefined,
      serverNowSec: typeof data?.serverNowSec === 'number' ? data.serverNowSec : undefined,
    };
  } catch {
    return null;
  }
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
        won: true,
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

export async function fetchSkygardenRoom(cfg: SkygardenOverlayConfig): Promise<SkygardenRoomSnapshot | null> {
  if (!cfg.roomId) return null;
  const res = await fetch(
    `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}`,
    { method: 'GET', headers: buildHeaders(cfg), credentials: 'include' },
  );
  if (!res.ok) return null;
  const data = asRec(await res.json());
  const room = asRec(data?.room) ?? data;
  if (!room) return null;
  const rawStatus = asStr(room.status, 'playing');
  return {
    roomId: asStr(room.id, cfg.roomId),
    roomCode: asStr(room.roomCode ?? room.code, cfg.roomCode ?? ''),
    status: rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing',
    version: Math.max(0, Math.floor(asNum(room.version, 0))),
    myActorId: asStr(room.myActorId ?? data?.myActorId) || null,
    roomState: normalizeServerSkygardenRoomState(room),
    verifiedResult: data?.verifiedResult ?? room.verifiedResult,
  };
}

export async function sendSkygardenRoomAction(
  cfg: SkygardenOverlayConfig,
  payload: SkygardenActionPayload,
): Promise<SkygardenRoomSnapshot | null> {
  if (!cfg.roomId) return null;
  const res = await fetch(
    `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}/action`,
    {
      method: 'POST',
      headers: buildHeaders(cfg, true),
      credentials: 'include',
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) return null;
  const data = asRec(await res.json());
  const room = asRec(data?.room) ?? data;
  if (!room) return null;
  const rawStatus = asStr(room.status, 'playing');
  return {
    roomId: asStr(room.id, cfg.roomId),
    roomCode: asStr(room.roomCode ?? room.code, cfg.roomCode ?? ''),
    status: rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing',
    version: Math.max(0, Math.floor(asNum(room.version, 0))),
    myActorId: asStr(room.myActorId ?? data?.myActorId) || null,
    roomState: normalizeServerSkygardenRoomState(room),
    verifiedResult: data?.verifiedResult ?? room.verifiedResult,
  };
}

export async function requestSkygardenRematch(cfg: SkygardenOverlayConfig): Promise<SkygardenRoomSnapshot | null> {
  if (!cfg.roomId) return null;
  const res = await fetch(
    `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}/rematch`,
    { method: 'POST', headers: buildHeaders(cfg, true), credentials: 'include', body: '{}' },
  );
  if (!res.ok) return null;
  const data = asRec(await res.json());
  const room = asRec(data?.room) ?? data;
  if (!room) return null;
  return {
    roomId: asStr(room.id, cfg.roomId),
    roomCode: asStr(room.roomCode ?? room.code, cfg.roomCode ?? ''),
    status: 'playing',
    version: Math.max(0, Math.floor(asNum(room.version, 0))),
    myActorId: asStr(room.myActorId ?? data?.myActorId) || null,
    roomState: normalizeServerSkygardenRoomState(room),
  };
}

export async function leaveSkygardenRoom(cfg: SkygardenOverlayConfig): Promise<void> {
  if (!cfg.roomId) return;
  try {
    await fetch(
      `${baseUrl(cfg)}/api/minigames/skygarden/rooms/${encodeURIComponent(cfg.roomId)}/leave`,
      { method: 'POST', headers: buildHeaders(cfg, true), credentials: 'include', body: '{}' },
    );
  } catch {
    // Non-fatal teardown
  }
}

export function subscribeSkygardenRoomStream(
  cfg: SkygardenOverlayConfig,
  callbacks: {
    onSnapshot: (snap: SkygardenRoomSnapshot) => void;
    onError?: () => void;
    onRoomClosed?: (reason: string) => void;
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
      const rawStatus = asStr(room.status ?? data.status, 'playing');
      currentStatus =
        rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing';
      const actor = asStr(room.myActorId ?? data.myActorId);
      if (actor) dynamicActorId = actor;
      callbacks.onSnapshot({
        roomId: asStr(room.id, cfg.roomId ?? ''),
        roomCode: asStr(room.roomCode ?? room.code, cfg.roomCode ?? ''),
        status: currentStatus,
        version: Math.max(0, Math.floor(asNum(room.version, 0))),
        myActorId: dynamicActorId,
        roomState: normalizeServerSkygardenRoomState(data),
        verifiedResult: data.verifiedResult ?? room.verifiedResult,
      });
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
