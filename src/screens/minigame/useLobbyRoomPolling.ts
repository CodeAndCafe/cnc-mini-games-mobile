import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

export type LobbySheetTabMode = 'create' | 'join';

export interface LobbyRoomPlayerBase {
  id?: string;
  actorId?: string | null;
  playerId?: string | null;
}

export interface LobbyRoomBase {
  id: string;
  code: string;
  status: string;
  players?: LobbyRoomPlayerBase[];
}

export interface UseLobbyRoomControllerParams<TRoom extends LobbyRoomBase> {
  open: boolean;
  initialMode: LobbySheetTabMode;
  initialRoom?: TRoom | null;
  selfPlayerId?: string;
  kickedMessage?: string;
  listRooms: () => Promise<TRoom[]>;
  getRoom: (roomId: string) => Promise<TRoom>;
  leaveRoom: (roomId: string) => Promise<unknown>;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: TRoom) => void;
  onClose: () => void;
  pollIntervalMs?: number;
}

function isHiddenOrBackgrounded(): boolean {
  try {
    return typeof document !== 'undefined' && Boolean(document.hidden);
  } catch {
    return false;
  }
}

function stripActorPrefix(id: string): string {
  return id.replace(/^(user|guest):/i, '').trim();
}

function playerMatchesSelf(player: LobbyRoomPlayerBase, selfPlayerId: string): boolean {
  const norm = selfPlayerId.trim();
  if (!norm) return false;
  const strippedSelf = stripActorPrefix(norm);
  const candidates = [player.id, player.playerId, player.actorId]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
  return candidates.some((c) => c === norm || stripActorPrefix(c) === strippedSelf);
}

/**
 * Shared parameterized lobby state & polling controller used by all 7 mini-game lobby sheets.
 * - Supports quick-rejoin via `initialRoom`, custom create metadata (name, privacy, password),
 *   invite link copying, password-gated join prompt, and manual refresh.
 * - Pauses 3s waiting-room polling automatically when the app/document is backgrounded.
 * - Detects when the host kicks the current player out of the waiting room.
 * - Guarantees `leaveRoom()` is called whenever the sheet is dismissed via backdrop, X button,
 *   or programmatic close while holding a waiting room (preventing orphan rooms on the server).
 */
export function useLobbyRoomController<TRoom extends LobbyRoomBase>({
  open,
  initialMode,
  initialRoom = null,
  selfPlayerId = '',
  kickedMessage = 'Chủ phòng đã mời bạn rời phòng.',
  listRooms,
  getRoom,
  leaveRoom,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
  pollIntervalMs = 3000,
}: UseLobbyRoomControllerParams<TRoom>) {
  const [sheetMode, setSheetMode] = useState<LobbySheetTabMode>(initialMode);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordRequiredCode, setPasswordRequiredCode] = useState<string | null>(null);
  const [roomNameInput, setRoomNameInput] = useState('');
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [createPasswordInput, setCreatePasswordInput] = useState('');
  const [openRooms, setOpenRooms] = useState<TRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [activeRoom, setActiveRoom] = useState<TRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const activeRoomRef = useRef<TRoom | null>(activeRoom);
  activeRoomRef.current = activeRoom;
  const seenSelfInRoomRef = useRef<boolean>(false);
  const leavingRoomIdRef = useRef<string | null>(null);
  const launchedRoomIdRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const linkCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const listRoomsRef = useRef(listRooms);
  listRoomsRef.current = listRooms;
  const getRoomRef = useRef(getRoom);
  getRoomRef.current = getRoom;
  const leaveRoomRef = useRef(leaveRoom);
  leaveRoomRef.current = leaveRoom;
  const onLaunchRef = useRef(onLaunchOnlineRoom);
  onLaunchRef.current = onLaunchOnlineRoom;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const selfPlayerIdRef = useRef(selfPlayerId);
  selfPlayerIdRef.current = selfPlayerId;
  const kickedMessageRef = useRef(kickedMessage);
  kickedMessageRef.current = kickedMessage;

  const leaveWaitingRoomIfNeeded = useCallback(async (room: TRoom | null) => {
    'background only';
    if (!room || room.status !== 'waiting') return;
    if (launchedRoomIdRef.current === room.id || leavingRoomIdRef.current === room.id) return;
    leavingRoomIdRef.current = room.id;
    try {
      await leaveRoomRef.current(room.id);
    } catch {
      // Best-effort cleanup
    } finally {
      if (leavingRoomIdRef.current === room.id) {
        leavingRoomIdRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    if (open) {
      launchedRoomIdRef.current = null;
      seenSelfInRoomRef.current = false;
      setSheetMode(initialMode);
      setErrorMsg('');
      setInfoMsg('');
      setCodeCopied(false);
      setLinkCopied(false);
      setPasswordInput('');
      setPasswordRequiredCode(null);
      setRoomNameInput('');
      setIsPrivateRoom(false);
      setCreatePasswordInput('');
      if (initialRoom) {
        setActiveRoom(initialRoom);
      }
    } else {
      const pendingRoom = activeRoomRef.current;
      if (pendingRoom && pendingRoom.status === 'waiting') {
        void leaveWaitingRoomIfNeeded(pendingRoom);
      }
      setActiveRoom(null);
      setRoomCodeInput('');
      setPasswordInput('');
      setPasswordRequiredCode(null);
      setRoomNameInput('');
      setIsPrivateRoom(false);
      setCreatePasswordInput('');
      setErrorMsg('');
      setInfoMsg('');
    }
  }, [open, initialMode, initialRoom, leaveWaitingRoomIfNeeded]);

  useEffect(() => {
    if (!activeRoom || !selfPlayerIdRef.current) {
      seenSelfInRoomRef.current = false;
      return;
    }
    const players = activeRoom.players ?? [];
    if (players.some((p) => playerMatchesSelf(p, selfPlayerIdRef.current))) {
      seenSelfInRoomRef.current = true;
    }
  }, [activeRoom]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (linkCopyTimerRef.current !== null) {
        clearTimeout(linkCopyTimerRef.current);
        linkCopyTimerRef.current = null;
      }
      const pendingRoom = activeRoomRef.current;
      if (pendingRoom && pendingRoom.status === 'waiting') {
        void leaveWaitingRoomIfNeeded(pendingRoom);
      }
    };
  }, [leaveWaitingRoomIfNeeded]);

  const loadOpenRooms = useCallback(async () => {
    'background only';
    setLoadingRooms(true);
    try {
      const list = await listRoomsRef.current();
      setOpenRooms(list.filter((r) => r.status === 'waiting'));
    } catch {
      setOpenRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (!open || sheetMode !== 'join' || activeRoom) return;
    void loadOpenRooms();
  }, [open, sheetMode, activeRoom, loadOpenRooms]);

  const launchRoom = useCallback((room: TRoom) => {
    launchedRoomIdRef.current = room.id;
    setActiveRoom(room);
    onLaunchRef.current(room);
  }, []);

  // Poll waiting room every 3s, pausing automatically when backgrounded/hidden.
  useEffect(() => {
    if (!open || !activeRoom || activeRoom.status !== 'waiting') return;
    const roomId = activeRoom.id;
    let cancelled = false;
    let paused = isHiddenOrBackgrounded();

    const pollOnce = () => {
      if (cancelled || paused || isHiddenOrBackgrounded()) return;
      void getRoomRef
        .current(roomId)
        .then((fresh) => {
          if (cancelled) return;
          const selfId = selfPlayerIdRef.current;
          const players = fresh.players ?? [];
          if (
            selfId &&
            seenSelfInRoomRef.current &&
            players.length > 0 &&
            !players.some((p) => playerMatchesSelf(p, selfId))
          ) {
            cancelled = true;
            setActiveRoom(null);
            activeRoomRef.current = null;
            setSheetMode('join');
            setErrorMsg(kickedMessageRef.current);
            return;
          }
          setActiveRoom(fresh);
          if (fresh.status === 'playing') {
            launchedRoomIdRef.current = fresh.id;
            onLaunchRef.current(fresh);
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const status =
            err && typeof err === 'object' && 'status' in err
              ? Number((err as { status?: unknown }).status)
              : 0;
          if (status === 404 || status === 410) {
            cancelled = true;
            setActiveRoom(null);
            activeRoomRef.current = null;
            onCloseRef.current();
          }
        });
    };

    const timer = setInterval(pollOnce, pollIntervalMs);

    const onVisibilityChange = () => {
      const nowHidden = isHiddenOrBackgrounded();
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
  }, [open, activeRoom?.id, activeRoom?.status, pollIntervalMs]);

  const handleLeaveAndClose = useCallback(async () => {
    'background only';
    const room = activeRoomRef.current;
    setActiveRoom(null);
    activeRoomRef.current = null;
    if (room && room.status === 'waiting') {
      await leaveWaitingRoomIfNeeded(room);
    }
    onClose();
  }, [leaveWaitingRoomIfNeeded, onClose]);

  const handleCopy = useCallback(async () => {
    'background only';
    const room = activeRoomRef.current;
    if (!room) return;
    const ok = await onCopyCode(room.code);
    if (ok) {
      setCodeCopied(true);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCodeCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    }
  }, [onCopyCode]);

  const handleCopyLink = useCallback(
    async (inviteUrl: string) => {
      'background only';
      if (!inviteUrl) return;
      const ok = await onCopyCode(inviteUrl);
      if (ok) {
        setLinkCopied(true);
        if (linkCopyTimerRef.current !== null) clearTimeout(linkCopyTimerRef.current);
        linkCopyTimerRef.current = setTimeout(() => {
          setLinkCopied(false);
          linkCopyTimerRef.current = null;
        }, 1800);
      }
    },
    [onCopyCode],
  );

  return {
    sheetMode,
    setSheetMode,
    roomCodeInput,
    setRoomCodeInput,
    passwordInput,
    setPasswordInput,
    passwordRequiredCode,
    setPasswordRequiredCode,
    roomNameInput,
    setRoomNameInput,
    isPrivateRoom,
    setIsPrivateRoom,
    createPasswordInput,
    setCreatePasswordInput,
    openRooms,
    loadingRooms,
    refreshOpenRooms: loadOpenRooms,
    activeRoom,
    setActiveRoom,
    busy,
    setBusy,
    errorMsg,
    setErrorMsg,
    infoMsg,
    setInfoMsg,
    codeCopied,
    linkCopied,
    launchRoom,
    handleLeaveAndClose,
    handleCopy,
    handleCopyLink,
  };
}
