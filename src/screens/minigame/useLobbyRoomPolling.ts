import { useCallback, useEffect, useRef, useState } from '@lynx-js/react';

export type LobbySheetTabMode = 'create' | 'join';

export interface LobbyRoomBase {
  id: string;
  code: string;
  status: string;
}

export interface UseLobbyRoomControllerParams<TRoom extends LobbyRoomBase> {
  open: boolean;
  initialMode: LobbySheetTabMode;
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

/**
 * Shared parameterized lobby state & polling controller used by all 4 mini-game lobby sheets.
 * - Pauses 3s waiting-room polling automatically when the app/document is backgrounded.
 * - Guarantees `leaveRoom()` is called whenever the sheet is dismissed via backdrop, X button,
 *   or programmatic close while holding a waiting room (preventing orphan rooms on the server).
 */
export function useLobbyRoomController<TRoom extends LobbyRoomBase>({
  open,
  initialMode,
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
  const [openRooms, setOpenRooms] = useState<TRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [activeRoom, setActiveRoom] = useState<TRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [codeCopied, setCodeCopied] = useState(false);

  const activeRoomRef = useRef<TRoom | null>(activeRoom);
  activeRoomRef.current = activeRoom;
  const leavingRoomIdRef = useRef<string | null>(null);
  const launchedRoomIdRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      setSheetMode(initialMode);
      setErrorMsg('');
      setInfoMsg('');
      setCodeCopied(false);
    } else {
      const pendingRoom = activeRoomRef.current;
      if (pendingRoom && pendingRoom.status === 'waiting') {
        void leaveWaitingRoomIfNeeded(pendingRoom);
      }
      setActiveRoom(null);
      setRoomCodeInput('');
      setErrorMsg('');
      setInfoMsg('');
    }
  }, [open, initialMode, leaveWaitingRoomIfNeeded]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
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

  return {
    sheetMode,
    setSheetMode,
    roomCodeInput,
    setRoomCodeInput,
    openRooms,
    loadingRooms,
    activeRoom,
    setActiveRoom,
    busy,
    setBusy,
    errorMsg,
    setErrorMsg,
    infoMsg,
    setInfoMsg,
    codeCopied,
    launchRoom,
    handleLeaveAndClose,
    handleCopy,
  };
}
