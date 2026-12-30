import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import type {
  BoardActionDispatch,
  BoardGameSlug,
  BoardMatchOutcome,
  BoardOverlayConfig,
  BoardRoomSnapshotDTO,
  BoardSeatPlayer,
} from './boardTypes';

function apiRoot(config: Pick<BoardOverlayConfig, 'apiBaseUrl'>): string {
  return (config.apiBaseUrl || 'https://api-mini-games.codeandcafe.com').replace(/\/+$/, '');
}

function authHeaders(
  config: Pick<BoardOverlayConfig, 'accessToken' | 'guestToken'>,
): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.accessToken) h.Authorization = `Bearer ${config.accessToken}`;
  if (config.guestToken) h['X-Guest-Token'] = config.guestToken;
  return h;
}

function streamQuery(config: Pick<BoardOverlayConfig, 'accessToken' | 'guestToken'>): string {
  const params = new URLSearchParams();
  if (config.accessToken) params.set('token', config.accessToken);
  if (config.guestToken) params.set('guestToken', config.guestToken);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
}

function asStr(v: unknown, fb = ''): string {
  return typeof v === 'string' ? v.trim() : fb;
}

function asNum(v: unknown, fb = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fb;
}

export function normalizeBoardRoomSnapshot(
  game: BoardGameSlug,
  raw: unknown,
): BoardRoomSnapshotDTO | null {
  const root = asRecord(raw);
  const rec = asRecord(root?.room) ?? root;
  if (!rec) return null;
  const id = asStr(rec.id || rec.roomId);
  if (!id) return null;

  const rawPlayers = Array.isArray(rec.players) ? rec.players : [];
  const players: BoardSeatPlayer[] = rawPlayers
    .map((row, idx): BoardSeatPlayer | null => {
      const p = asRecord(row);
      if (!p) return null;
      const actorId = asStr(p.actorId || p.playerId || p.id, `seat-${idx}`);
      const isBot = Boolean(p.isBot ?? p.isAi ?? p.playerType === 'bot');
      return {
        actorId,
        displayName: asStr(p.displayName, isBot ? `Bot ${idx + 1}` : `Kỳ Thủ ${idx + 1}`),
        avatarUrl: asStr(p.avatarUrl) || undefined,
        playerType: isBot ? 'bot' : p.playerType === 'user' ? 'user' : 'guest',
        isHost: Boolean(p.isHost ?? idx === 0),
        isBot,
        isReady: Boolean(p.isReady ?? p.ready ?? isBot),
        seatIndex: Math.max(0, Math.round(asNum(p.seatIndex, idx))),
        seatSide: asStr(p.seatSide),
        timeLeftMs: Math.max(0, Math.round(asNum(p.timeLeftMs, 0))),
        score: Math.round(asNum(p.score, 0)),
        connected: p.connected !== false,
      };
    })
    .filter((p): p is BoardSeatPlayer => p !== null);

  const rawStatus = asStr(rec.status, 'playing');
  const status: BoardRoomSnapshotDTO['status'] =
    rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing';

  const rawState = asRecord(rec.state) ?? asRecord(rec.gameState);
  const rawOutcome = asRecord(rec.outcome) ?? asRecord(rawState?.outcome);
  const outcome: BoardMatchOutcome | null =
    rawOutcome && Boolean(rawOutcome.finished)
      ? {
          finished: true,
          winnerSeat: Math.round(asNum(rawOutcome.winnerSeat, -1)),
          winnerSide: asStr(rawOutcome.winnerSide, 'draw'),
          reason: asStr(rawOutcome.reason, 'finished'),
          scores: Array.isArray(rawOutcome.scores)
            ? rawOutcome.scores.map((s) => Math.round(asNum(s, 0)))
            : [],
          summaryText: asStr(rawOutcome.summaryText),
        }
      : null;

  return {
    game,
    id,
    roomCode: asStr(rec.roomCode || rec.code, id.slice(0, 6)).toUpperCase(),
    roomName: asStr(rec.roomName || rec.name),
    status,
    hostActorId: asStr(rec.hostActorId || rec.hostPlayerId),
    myActorId: asStr(rec.myActorId) || asStr(root?.myActorId) || undefined,
    mySeatIndex:
      typeof rec.mySeatIndex === 'number'
        ? rec.mySeatIndex
        : typeof root?.mySeatIndex === 'number'
          ? root.mySeatIndex
          : undefined,
    hasPassword: Boolean(rec.hasPassword),
    mode: asStr(rec.mode, 'rapid'),
    boardTheme: asStr(rec.boardTheme),
    aiDifficulty:
      rec.aiDifficulty === 'easy' || rec.aiDifficulty === 'hard' ? rec.aiDifficulty : 'medium',
    maxPlayers: Math.max(2, Math.round(asNum(rec.maxPlayers, 2))),
    timeControlSec: Math.max(0, Math.round(asNum(rec.timeControlSec, 600))),
    incrementSec: Math.max(0, Math.round(asNum(rec.incrementSec, 5))),
    boardSize: Math.round(asNum(rec.boardSize, 9)),
    komi: asNum(rec.komi, 6.5),
    targetScore: Math.round(asNum(rec.targetScore, 100)),
    dominoMode: rec.dominoMode === 'block' ? 'block' : 'draw',
    version: Math.max(1, Math.round(asNum(rec.version, 1))),
    players,
    state: rawState,
    outcome,
    updatedAt: asStr(rec.updatedAt) || undefined,
  };
}

export async function fetchBoardRoom(
  config: BoardOverlayConfig,
): Promise<BoardRoomSnapshotDTO | null> {
  if (!config.roomId) return null;
  try {
    const res = await fetch(
      `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}`,
      { headers: authHeaders(config), credentials: 'include' },
    );
    if (!res.ok) return null;
    return normalizeBoardRoomSnapshot(config.game, await res.json());
  } catch {
    return null;
  }
}

export async function sendBoardAction(
  config: BoardOverlayConfig,
  action: BoardActionDispatch,
): Promise<{ ok: boolean; snapshot?: BoardRoomSnapshotDTO | null; error?: string }> {
  if (!config.roomId) return { ok: false, error: 'offline' };
  try {
    const res = await fetch(
      `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}/action`,
      {
        method: 'POST',
        headers: authHeaders(config),
        credentials: 'include',
        body: JSON.stringify({ type: action.type, payload: action.payload ?? {} }),
      },
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const rec = asRecord(json);
      return { ok: false, error: asStr(rec?.error || rec?.message, 'Nước đi không hợp lệ') };
    }
    return { ok: true, snapshot: normalizeBoardRoomSnapshot(config.game, json) };
  } catch {
    return { ok: false, error: 'Mất kết nối máy chủ' };
  }
}

export async function requestBoardStepAi(
  config: BoardOverlayConfig,
): Promise<BoardRoomSnapshotDTO | null> {
  if (!config.roomId) return null;
  try {
    const res = await fetch(
      `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}/step-ai`,
      {
        method: 'POST',
        headers: authHeaders(config),
        credentials: 'include',
        body: '{}',
      },
    );
    if (!res.ok) return null;
    return normalizeBoardRoomSnapshot(config.game, await res.json());
  } catch {
    return null;
  }
}

export async function requestBoardRematch(
  config: BoardOverlayConfig,
): Promise<BoardRoomSnapshotDTO | null> {
  if (!config.roomId) return null;
  try {
    const res = await fetch(
      `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}/rematch`,
      {
        method: 'POST',
        headers: authHeaders(config),
        credentials: 'include',
        body: '{}',
      },
    );
    if (!res.ok) return null;
    return normalizeBoardRoomSnapshot(config.game, await res.json());
  } catch {
    return null;
  }
}

export async function leaveBoardRoom(config: BoardOverlayConfig): Promise<void> {
  if (!config.roomId) return;
  try {
    await fetch(
      `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}/leave`,
      {
        method: 'POST',
        headers: authHeaders(config),
        credentials: 'include',
        body: '{}',
      },
    );
  } catch {
    // Non-fatal leave error
  }
}

export async function submitSoloBoardRecord(
  config: BoardOverlayConfig,
  payload: {
    won: boolean;
    isDraw: boolean;
    score: number;
    durationSec: number;
    reason: string;
  },
): Promise<{ eloDelta?: number; verifiedResult?: unknown } | null> {
  try {
    const res = await fetch(
      `${apiRoot(config)}/api/minigames/${config.game}/solo/record`,
      {
        method: 'POST',
        headers: authHeaders(config),
        credentials: 'include',
        body: JSON.stringify({
          mode: config.mode,
          boardTheme: config.boardTheme,
          aiDifficulty: config.aiDifficulty,
          outcome: payload.won ? 'win' : payload.isDraw ? 'draw' : 'loss',
          won: payload.won,
          draw: payload.isDraw,
          isDraw: payload.isDraw,
          score: payload.score,
          durationSeconds: payload.durationSec,
          reason: payload.reason,
        }),
      },
    );
    if (!res.ok) return null;
    return (await res.json()) as { eloDelta?: number; verifiedResult?: unknown };
  } catch {
    return null;
  }
}

export function subscribeBoardRoomStream(
  config: Pick<
    BoardOverlayConfig,
    'game' | 'roomId' | 'apiBaseUrl' | 'accessToken' | 'guestToken' | 'playerId' | 'myPlayerId'
  >,
  callbacks: {
    onSnapshot: (snap: BoardRoomSnapshotDTO) => void;
    onRoomClosed?: (reason: string) => void;
  },
): () => void {
  if (!config.roomId || typeof EventSource === 'undefined') return () => {};
  const url = `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}/stream${streamQuery(config)}`;
  const es = new EventSource(url, { withCredentials: true });
  let closed = false;
  let roomStatus: 'waiting' | 'playing' | 'finished' = 'playing';
  let dynamicActorId: string | null = config.myPlayerId ?? config.playerId ?? null;

  const detachLeave = attachRoomPagehideLeave({
    url: `${apiRoot(config)}/api/minigames/${config.game}/rooms/${encodeURIComponent(config.roomId)}/leave`,
    headers: authHeaders(config),
    shouldLeave: () => roomStatus === 'waiting',
  });

  const handleSnap = (evt: MessageEvent) => {
    try {
      const parsed = JSON.parse(evt.data || '{}') as unknown;
      const snap = normalizeBoardRoomSnapshot(config.game, parsed);
      if (!snap) return;
      roomStatus = snap.status;
      if (snap.myActorId) dynamicActorId = snap.myActorId;
      callbacks.onSnapshot(snap);
    } catch {
      // Ignore malformed SSE event
    }
  };

  const handleClosed = (evt: MessageEvent) => {
    if (closed) return;
    closed = true;
    es.close();
    let reason = 'room_closed';
    try {
      const rec = JSON.parse(evt.data || '{}') as { reason?: string };
      if (typeof rec.reason === 'string' && rec.reason.trim()) reason = rec.reason.trim();
    } catch {
      // Default reason
    }
    callbacks.onRoomClosed?.(reason);
  };

  es.addEventListener('room_snapshot', handleSnap as EventListener);
  es.addEventListener('state_update', handleSnap as EventListener);
  es.addEventListener('room_closed', handleClosed as EventListener);

  const detachKick = attachRoomKickedSseListener(
    es,
    () => [dynamicActorId, config.myPlayerId, config.playerId],
    (reason) => {
      if (closed) return;
      closed = true;
      es.close();
      callbacks.onRoomClosed?.(reason);
    },
  );

  return () => {
    closed = true;
    detachLeave();
    detachKick();
    es.close();
  };
}
