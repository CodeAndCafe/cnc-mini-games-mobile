import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

import { getBauCuaRoom, type BauCuaRoomSummary } from '../../api/baucuaMinigame';
import { getBoardRoom, type BoardRoomSummary } from '../../api/boardMinigame';
import { getBomberRoom, type BomberRoomSummary } from '../../api/bomberMinigame';
import { getGunnyRoom, type GunnyRoomSummary } from '../../api/gunnyMinigame';
import { getKittensRoom, type KittensRoomSummary } from '../../api/kittensMinigame';
import { getLudoRoom, type LudoRoomSummary } from '../../api/ludoMinigame';
import {
  createEmptyArcadeLobbySummary,
  fetchArcadeLobbySummary,
  type ArcadeLobbyMyRoomItem,
  type ArcadeLobbySummary,
} from '../../api/minigameLobbyShared';
import { getMonopolyRoom, type MonopolyRoomSummary } from '../../api/minigames';
import { getSkygardenRoom, type SkygardenRoomSummary } from '../../api/skygardenMinigame';
import { getUnoRoom, type UnoRoomSummary } from '../../api/unoMinigame';

export type PendingRejoinRoom =
  | { game: 'monopoly'; room: MonopolyRoomSummary }
  | { game: 'gunny'; room: GunnyRoomSummary }
  | { game: 'uno'; room: UnoRoomSummary }
  | { game: 'kittens'; room: KittensRoomSummary }
  | { game: 'bomber'; room: BomberRoomSummary }
  | { game: 'ludo'; room: LudoRoomSummary }
  | { game: 'baucua'; room: BauCuaRoomSummary }
  | { game: 'skygarden'; room: SkygardenRoomSummary }
  | { game: 'chess'; room: BoardRoomSummary }
  | { game: 'xiangqi'; room: BoardRoomSummary }
  | { game: 'domino'; room: BoardRoomSummary }
  | { game: 'go'; room: BoardRoomSummary };

export async function fetchRoomForRejoin(
  item: ArcadeLobbyMyRoomItem,
  authToken: string | null,
  guestToken: string | null,
): Promise<PendingRejoinRoom | null> {
  'background only';
  const idOrCode = item.roomId || item.roomCode;
  if (!idOrCode) return null;
  try {
    switch (item.game) {
      case 'monopoly':
        return { game: 'monopoly', room: await getMonopolyRoom(idOrCode, authToken, guestToken) };
      case 'gunny':
        return { game: 'gunny', room: await getGunnyRoom(idOrCode, authToken, guestToken) };
      case 'uno':
        return { game: 'uno', room: await getUnoRoom(idOrCode, authToken, guestToken) };
      case 'kittens':
        return { game: 'kittens', room: await getKittensRoom(idOrCode, authToken, guestToken) };
      case 'bomber':
        return { game: 'bomber', room: await getBomberRoom(idOrCode, authToken, guestToken) };
      case 'ludo':
        return { game: 'ludo', room: await getLudoRoom(idOrCode, authToken, guestToken) };
      case 'baucua':
        return { game: 'baucua', room: await getBauCuaRoom(idOrCode, authToken, guestToken) };
      case 'skygarden':
        return {
          game: 'skygarden',
          room: await getSkygardenRoom(idOrCode, authToken, guestToken),
        };
      case 'chess':
        return { game: 'chess', room: await getBoardRoom('chess', idOrCode, authToken, guestToken) };
      case 'xiangqi':
        return { game: 'xiangqi', room: await getBoardRoom('xiangqi', idOrCode, authToken, guestToken) };
      case 'domino':
        return { game: 'domino', room: await getBoardRoom('domino', idOrCode, authToken, guestToken) };
      case 'go':
        return { game: 'go', room: await getBoardRoom('go', idOrCode, authToken, guestToken) };
    }
  } catch {
    return null;
  }
}

export interface UseArcadeLobbySummaryParams {
  active: boolean;
  authToken: string | null;
  guestToken: string | null;
  pollIntervalMs?: number;
}

function isDocumentHidden(): boolean {
  try {
    return typeof document !== 'undefined' && Boolean(document.hidden);
  } catch {
    return false;
  }
}

/**
 * Visibility-aware 15s polling of GET /api/minigames/lobby for live open-room
 * counts across all 7 games plus the current player's active myRooms strip.
 */
export function useArcadeLobbySummary({
  active,
  authToken,
  guestToken,
  pollIntervalMs = 15_000,
}: UseArcadeLobbySummaryParams) {
  const [summary, setSummary] = useState<ArcadeLobbySummary>(() =>
    createEmptyArcadeLobbySummary(),
  );
  const [loading, setLoading] = useState(false);

  const authRef = useRef(authToken);
  authRef.current = authToken;
  const guestRef = useRef(guestToken);
  guestRef.current = guestToken;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    'background only';
    setLoading(true);
    try {
      const next = await fetchArcadeLobbySummary(authRef.current, guestRef.current);
      if (mountedRef.current) {
        setSummary(next);
      }
    } catch {
      // Keep previous summary on transient failure
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let paused = isDocumentHidden();

    const pollOnce = () => {
      if (cancelled || paused || isDocumentHidden()) return;
      void fetchArcadeLobbySummary(authRef.current, guestRef.current)
        .then((next) => {
          if (!cancelled && mountedRef.current) {
            setSummary(next);
          }
        })
        .catch(() => {});
    };

    if (!paused) {
      pollOnce();
    }

    const timer = setInterval(pollOnce, pollIntervalMs);

    const onVisibilityChange = () => {
      const nowHidden = isDocumentHidden();
      const wasPaused = paused;
      paused = nowHidden;
      if (wasPaused && !nowHidden) {
        pollOnce();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      cancelled = true;
      clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [active, authToken, guestToken, pollIntervalMs]);

  return { summary, loading, refresh };
}

export interface RejoinHubEntry {
  setLobbyMode: (mode: 'create' | 'join') => void;
  setLobbyOpen: (open: boolean) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handleLaunchOnlineRoom: (room: any) => Promise<void> | void;
}

export interface UseQuickRejoinParams {
  mountedRef: { current: boolean };
  authToken: string | null;
  guestToken: string | null;
  notFoundText: string;
  onSelectGame: (game: PendingRejoinRoom['game']) => void;
  onStatusError: (text: string) => void;
  onRefreshSummary: () => Promise<void> | void;
  hubs: Record<PendingRejoinRoom['game'], RejoinHubEntry>;
}

export function useQuickRejoinRoom({
  mountedRef,
  authToken,
  guestToken,
  notFoundText,
  onSelectGame,
  onStatusError,
  onRefreshSummary,
  hubs,
}: UseQuickRejoinParams) {
  const [pendingRejoin, setPendingRejoin] = useState<PendingRejoinRoom | null>(null);
  const [rejoiningRoomId, setRejoiningRoomId] = useState<string | null>(null);
  const hubsRef = useRef(hubs);
  hubsRef.current = hubs;

  const handleQuickRejoin = useCallback(
    async (item: ArcadeLobbyMyRoomItem) => {
      'background only';
      if (rejoiningRoomId) return;
      setRejoiningRoomId(item.roomId);
      try {
        const fetched = await fetchRoomForRejoin(item, authToken, guestToken);
        if (!mountedRef.current) return;
        if (!fetched) {
          onStatusError(notFoundText);
          void onRefreshSummary();
          return;
        }
        onSelectGame(fetched.game);
        const hub = hubsRef.current[fetched.game];
        if (fetched.room.status === 'playing') {
          void hub.handleLaunchOnlineRoom(fetched.room);
        } else {
          setPendingRejoin(fetched);
          hub.setLobbyMode('join');
          hub.setLobbyOpen(true);
        }
      } finally {
        if (mountedRef.current) setRejoiningRoomId(null);
      }
    },
    [
      rejoiningRoomId,
      authToken,
      guestToken,
      mountedRef,
      notFoundText,
      onSelectGame,
      onStatusError,
      onRefreshSummary,
    ],
  );

  const clearPendingRejoin = useCallback(() => setPendingRejoin(null), []);

  return { pendingRejoin, rejoiningRoomId, handleQuickRejoin, clearPendingRejoin };
}

