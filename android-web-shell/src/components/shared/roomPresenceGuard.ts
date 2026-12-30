/**
 * Shared WebView presence cleanup & kick-event guard used by all 7 mini-game
 * online clients inside android-web-shell.
 *
 * - Attaches `pagehide` + `beforeunload` listeners that dispatch a single
 *   best-effort `POST /leave` with `keepalive: true` so abrupt WebView closes
 *   release waiting/playing rooms cleanly without leaving ghosts on the server.
 * - Parses and handles `room_kicked` SSE events, matching against the local
 *   player's actor/player IDs and formatting clear Vietnamese notices.
 */

export const ROOM_KICKED_REASON = 'room_kicked';
export const ROOM_KICKED_NOTICE_VI = 'Chủ phòng đã mời bạn rời phòng.';

export interface RoomKickedEventPayload {
  roomId?: string;
  kickedActorId?: string;
  kickedPlayerId?: string;
  reason?: string;
}

export function formatRoomClosedNotice(reason?: string | null): string {
  const normalized = typeof reason === 'string' ? reason.trim().toLowerCase() : '';
  if (
    normalized === ROOM_KICKED_REASON ||
    normalized === 'kicked' ||
    normalized.includes('kick') ||
    normalized.includes('mời bạn rời phòng')
  ) {
    return ROOM_KICKED_NOTICE_VI;
  }
  if (normalized === 'room_not_found' || normalized === 'not_found') {
    return 'Phòng trực tuyến không còn tồn tại hoặc đã đóng.';
  }
  return 'Phòng trực tuyến đã đóng.';
}

export function parseRoomKickedEvent(rawData: unknown): RoomKickedEventPayload | null {
  try {
    const parsed =
      typeof rawData === 'string'
        ? (JSON.parse(rawData || '{}') as unknown)
        : rawData;
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    const roomId = typeof rec.roomId === 'string' ? rec.roomId.trim() : undefined;
    const kickedActorId =
      typeof rec.kickedActorId === 'string'
        ? rec.kickedActorId.trim()
        : typeof rec.actorId === 'string'
          ? rec.actorId.trim()
          : undefined;
    const kickedPlayerId =
      typeof rec.kickedPlayerId === 'string'
        ? rec.kickedPlayerId.trim()
        : typeof rec.playerId === 'string'
          ? rec.playerId.trim()
          : undefined;
    const reason = typeof rec.reason === 'string' ? rec.reason.trim() : undefined;
    return { roomId, kickedActorId, kickedPlayerId, reason };
  } catch {
    return null;
  }
}

function stripActorPrefix(id: string): string {
  return id.replace(/^(user|guest):/i, '').trim();
}

export function isSelfKickedPayload(
  payload: RoomKickedEventPayload | null,
  selfCandidates: ReadonlyArray<string | null | undefined>,
): boolean {
  if (!payload) return false;
  const targets = [payload.kickedActorId, payload.kickedPlayerId]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
  // If server emitted a targeted event without an ID, assume self was kicked.
  if (targets.length === 0) return true;
  const normalizedSelf = selfCandidates
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
  if (normalizedSelf.length === 0) return false;
  const strippedSelf = new Set(normalizedSelf.map(stripActorPrefix));
  return targets.some(
    (t) => normalizedSelf.includes(t) || strippedSelf.has(stripActorPrefix(t)),
  );
}

export function attachRoomKickedSseListener(
  es: EventSource,
  selfCandidates:
    | ReadonlyArray<string | null | undefined>
    | (() => ReadonlyArray<string | null | undefined>),
  onKicked: (reason: string) => void,
): () => void {
  const handleKicked = (evt: MessageEvent) => {
    const payload = parseRoomKickedEvent(evt.data);
    const candidates = typeof selfCandidates === 'function' ? selfCandidates() : selfCandidates;
    if (!isSelfKickedPayload(payload, candidates)) return;
    onKicked(ROOM_KICKED_REASON);
  };
  es.addEventListener('room_kicked', handleKicked as EventListener);
  return () => {
    try {
      es.removeEventListener('room_kicked', handleKicked as EventListener);
    } catch {
      // Ignore teardown errors
    }
  };
}

export interface RoomPagehideLeaveOptions {
  url: string;
  headers?: Record<string, string>;
  enabled?: boolean;
  shouldLeave?: () => boolean;
}

export function attachRoomPagehideLeave(options: RoomPagehideLeaveOptions): () => void {
  const { url, headers, enabled = true, shouldLeave } = options;
  if (!enabled || !url || typeof window === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let sent = false;

  const fireKeepaliveLeave = () => {
    if (disposed || sent) return;
    if (shouldLeave && !shouldLeave()) return;
    sent = true;
    try {
      if (typeof fetch === 'function') {
        void fetch(url, {
          method: 'POST',
          headers: headers ?? { 'Content-Type': 'application/json' },
          body: '{}',
          credentials: 'include',
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Best-effort presence cleanup
    }
  };

  window.addEventListener('pagehide', fireKeepaliveLeave);
  window.addEventListener('beforeunload', fireKeepaliveLeave);

  return () => {
    disposed = true;
    window.removeEventListener('pagehide', fireKeepaliveLeave);
    window.removeEventListener('beforeunload', fireKeepaliveLeave);
  };
}
