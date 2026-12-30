import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type MutableRefObject,
} from 'react';
import { acquireArcadeAudio, isDocumentHidden } from '../../lib/arcadeAudio';
import {
  verifyLudoResult,
  type GameResultEnvelope,
} from '../../lib/gameResultVerifier';
import { chooseLudoBotMove } from './ludoAi';
import {
  createLudoVisualTimeline,
  ingestLudoEvents,
  isLudoTimelineBusy,
  stepLudoVisualTimeline,
  syncTimelineMatchState,
} from './ludoAnimations';
import {
  playLudoSound,
  readLudoAnimSpeed,
  readLudoMuted,
  writeLudoAnimSpeed,
  writeLudoMuted,
} from './ludoAudio';
import {
  computeBoardMetrics,
  getNextBoardTheme,
  hitTestLudoBoard,
  type LudoBoardMetrics,
} from './ludoBoardLayout';
import {
  applyLudoMove,
  buildLudoScoreReport,
  createLocalLudoMatch,
  passLudoTurn,
  rollLudoDice,
  toVerifiableLudoState,
} from './ludoEngine';
import {
  LudoBottomDock,
  LudoPlayersStrip,
  LudoTopBar,
} from './LudoHudControls';
import {
  LudoLeaveModal,
  LudoPauseModal,
  LudoResultModal,
  LudoRulesModal,
} from './LudoModals';
import {
  normalizeServerLudoSnapshot,
  postLudoAction,
  postLudoLeaveRoom,
  postLudoRematch,
  postLudoStepAi,
  subscribeLudoRoomStream,
} from './ludoOnlineClient';
import { renderLudoFrame } from './ludoRenderer';
import {
  LUDO_EMOTE_LIST,
  type LudoAnimSpeed,
  type LudoBoardTheme,
  type LudoEmoteId,
  type LudoGameState,
  type LudoLegalMove,
  type LudoOverlayConfig,
  type LudoOverlayScoreReport,
} from './ludoTypes';
import './LudoGameOverlay.css';

export interface LudoGameOverlayProps {
  config: LudoOverlayConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: LudoOverlayScoreReport) => void;
  onClose: () => void;
}

const CANVAS_LOGICAL_SIZE = 720;

const EXTRA_WEB_EMOTES: Partial<Record<LudoEmoteId, { icon: string; labelVi: string }>> = {
  oops: { icon: '😅', labelVi: 'Ối trời!' },
  crown: { icon: '👑', labelVi: 'Vương miện!' },
};

function resolveEmoteSpec(id: LudoEmoteId): { icon: string; labelVi: string } | undefined {
  return LUDO_EMOTE_LIST.find((e) => e.id === id) ?? EXTRA_WEB_EMOTES[id];
}

function detectReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

function initMatchState(config: LudoOverlayConfig): {
  state: LudoGameState;
  isOnline: boolean;
  serverVerified: GameResultEnvelope | null;
  myActorId: string | null;
} {
  const snap = normalizeServerLudoSnapshot(config.initialState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      serverVerified: snap.verifiedResult ?? null,
      myActorId: snap.myActorId ?? null,
    };
  }
  return {
    state: createLocalLudoMatch(config),
    isOnline: Boolean(config.roomId),
    serverVerified: null,
    myActorId: null,
  };
}

function resolveLocalActorId(
  state: LudoGameState,
  config: LudoOverlayConfig,
  serverMyActorId?: string | null,
): string {
  if (serverMyActorId && state.players.some((p) => p.id === serverMyActorId)) {
    return serverMyActorId;
  }
  if (config.myPlayerId) {
    const byMyId = state.players.find(
      (p) => p.id === config.myPlayerId || p.playerId === config.myPlayerId,
    );
    if (byMyId) return byMyId.id;
  }
  if (config.playerId) {
    const prefixed = `${config.playerType}:${config.playerId}`;
    const byPlayer = state.players.find(
      (p) => p.id === prefixed || p.id === config.playerId || p.playerId === config.playerId,
    );
    if (byPlayer) return byPlayer.id;
  }
  const human = state.players.find((p) => !p.isBot);
  return human?.id ?? state.players[0]?.id ?? 'ludo-self';
}

function nextAnimSpeed(cur: LudoAnimSpeed): LudoAnimSpeed {
  return cur === 1 ? 1.5 : cur === 1.5 ? 2 : 1;
}

export function LudoGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: LudoGameOverlayProps) {
  const initial = useMemo(() => initMatchState(config), [config]);

  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(config.roomCode);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [serverMyActorId, setServerMyActorId] = useState<string | null>(initial.myActorId);
  const [boardTheme, setBoardTheme] = useState<LudoBoardTheme>(initial.state.boardTheme);
  const [speed, setSpeed] = useState<LudoAnimSpeed>(() => readLudoAnimSpeed());
  const [muted, setMuted] = useState<boolean>(() => readLudoMuted());
  const [pauseOpen, setPauseOpen] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [leaveOpen, setLeaveOpen] = useState<boolean>(false);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [rematchPending, setRematchPending] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [selectedMoveId, setSelectedMoveId] = useState<string | null>(null);
  const [hoveredHorseIndex, setHoveredHorseIndex] = useState<number | null>(null);
  const [roomClosedBanner, setRoomClosedBanner] = useState<string | null>(null);
  const [emoteBanner, setEmoteBanner] = useState<string | null>(null);
  const [serverVerifiedResult, setServerVerifiedResult] = useState<GameResultEnvelope | null>(
    initial.serverVerified,
  );
  const [hudTick, setHudTick] = useState<number>(0);

  const streamConfig = useMemo<LudoOverlayConfig>(
    () => ({ ...config, roomId: activeRoomId, roomCode: activeRoomCode }),
    [config, activeRoomId, activeRoomCode],
  );

  const activeConfig = useMemo<LudoOverlayConfig>(
    () => ({ ...streamConfig, boardTheme }),
    [streamConfig, boardTheme],
  );

  const stateRef = useRef<LudoGameState>(initial.state);
  const timelineRef = useRef(createLudoVisualTimeline(initial.state.eventSeq));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<LudoBoardMetrics>(
    computeBoardMetrics(CANVAS_LOGICAL_SIZE, CANVAS_LOGICAL_SIZE),
  );
  const speedRef = useRef<LudoAnimSpeed>(speed);
  speedRef.current = speed;
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const selectedMoveRef = useRef<string | null>(selectedMoveId);
  selectedMoveRef.current = selectedMoveId;
  const hoveredHorseRef = useRef<number | null>(hoveredHorseIndex);
  hoveredHorseRef.current = hoveredHorseIndex;
  const reducedMotionRef = useRef<boolean>(detectReducedMotion());
  const emittedDedupeKeyRef = useRef<string | null>(null);
  const onlineStepInFlightRef = useRef<boolean>(false);
  const lastEmoteSeqRef = useRef<number>(initial.state.lastEmote?.seq ?? 0);

  const serverMyActorIdRef = useRef<string | null>(serverMyActorId);
  serverMyActorIdRef.current = serverMyActorId;

  const gameState = stateRef.current;
  const localActorId = resolveLocalActorId(gameState, activeConfig, serverMyActorId);
  const currentPlayer = gameState.players[gameState.currentPlayerIndex] ?? gameState.players[0];
  const isMyTurn = gameState.phase !== 'finished' && currentPlayer?.id === localActorId;
  const terminal = gameState.phase === 'finished';

  useEffect(() => acquireArcadeAudio(), []);

  const syncFromState = useCallback((next: LudoGameState) => {
    next.boardTheme = stateRef.current.boardTheme;
    stateRef.current = next;
    ingestLudoEvents(timelineRef.current, next.lastEvents);
    syncTimelineMatchState(timelineRef.current, next);
    if (next.lastEmote && next.lastEmote.seq > lastEmoteSeqRef.current) {
      lastEmoteSeqRef.current = next.lastEmote.seq;
      const spec = resolveEmoteSpec(next.lastEmote.emoteId);
      const sender = next.lastEmote.displayName || 'Đối thủ';
      if (spec) setEmoteBanner(`${sender}: ${spec.icon} ${spec.labelVi}`);
    }
    setSelectedMoveId((prev) =>
      prev && next.legalMoves.some((m) => m.id === prev)
        ? prev
        : next.legalMoves.length === 1
          ? next.legalMoves[0].id
          : null,
    );
    setHudTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!emoteBanner || typeof window === 'undefined') return;
    const id = window.setTimeout(() => setEmoteBanner(null), 2600);
    return () => window.clearTimeout(id);
  }, [emoteBanner]);

  const resetLocalMatch = useCallback(() => {
    const fresh = createLocalLudoMatch({ ...activeConfig, boardTheme });
    stateRef.current = fresh;
    timelineRef.current = createLudoVisualTimeline(fresh.eventSeq);
    emittedDedupeKeyRef.current = null;
    setServerVerifiedResult(null);
    setSelectedMoveId(null);
    setHoveredHorseIndex(null);
    setPauseOpen(false);
    setRulesOpen(false);
    setLeaveOpen(false);
    setRematchKey((k) => k + 1);
    setHudTick((t) => t + 1);
  }, [activeConfig, boardTheme]);

  const handleSelectTheme = useCallback((nextTheme: LudoBoardTheme) => {
    setBoardTheme(nextTheme);
    stateRef.current.boardTheme = nextTheme;
    setHudTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!isOnline || !streamConfig.roomId) return;
    return subscribeLudoRoomStream(
      streamConfig,
      (snap) => {
        if (snap.myActorId) setServerMyActorId(snap.myActorId);
        if (!snap.gameState) return;
        if (snap.verifiedResult) setServerVerifiedResult(snap.verifiedResult);
        if (
          snap.gameState.version >= stateRef.current.version ||
          snap.gameState.matchId !== stateRef.current.matchId
        ) {
          syncFromState(snap.gameState);
        }
      },
      (rematchEvt) => {
        if (!rematchEvt.rematchRoomId) return;
        setActiveRoomId(rematchEvt.rematchRoomId);
        if (rematchEvt.room?.roomCode) setActiveRoomCode(rematchEvt.room.roomCode);
        if (rematchEvt.room?.myActorId) setServerMyActorId(rematchEvt.room.myActorId);
        if (rematchEvt.room?.gameState) {
          stateRef.current = rematchEvt.room.gameState;
          timelineRef.current = createLudoVisualTimeline(rematchEvt.room.gameState.eventSeq);
          emittedDedupeKeyRef.current = null;
          setServerVerifiedResult(rematchEvt.room.verifiedResult ?? null);
          setSelectedMoveId(null);
          setRematchKey((k) => k + 1);
          setHudTick((t) => t + 1);
        }
      },
      (reason) => {
        setRoomClosedBanner(
          reason ? `Phòng trực tuyến đã đóng (${reason}).` : 'Phòng trực tuyến đã đóng.',
        );
        setIsOnline(false);
      },
    );
  }, [streamConfig, isOnline, syncFromState]);

  // Online AI stepping: strictly ONLY when current turn player isBot === true and animations settle
  useEffect(() => {
    if (!isOnline || !streamConfig.roomId || terminal || pauseOpen || leaveOpen) return;
    if (!currentPlayer || currentPlayer.isBot !== true) return;

    const timer = window.setTimeout(() => {
      const latest = stateRef.current;
      const cur = latest.players[latest.currentPlayerIndex];
      if (!cur || cur.isBot !== true || latest.phase === 'finished') return;
      if (isLudoTimelineBusy(timelineRef.current)) {
        setHudTick((t) => t + 1);
        return;
      }
      if (onlineStepInFlightRef.current || isDocumentHidden()) return;
      onlineStepInFlightRef.current = true;
      void postLudoStepAi(streamConfig)
        .then((snap) => {
          if (snap?.myActorId) setServerMyActorId(snap.myActorId);
          if (snap?.verifiedResult) setServerVerifiedResult(snap.verifiedResult);
          if (snap?.gameState) syncFromState(snap.gameState);
        })
        .catch(() => {})
        .finally(() => {
          onlineStepInFlightRef.current = false;
        });
    }, Math.round(520 / speedRef.current));

    return () => window.clearTimeout(timer);
  }, [streamConfig, currentPlayer, hudTick, isOnline, leaveOpen, pauseOpen, syncFromState, terminal]);

  // Local Solo Bot AI driver
  useEffect(() => {
    if (isOnline || terminal || pauseOpen || leaveOpen || rulesOpen) return;
    if (!currentPlayer || !currentPlayer.isBot) return;

    const timer = window.setTimeout(() => {
      const st = stateRef.current;
      const cur = st.players[st.currentPlayerIndex];
      if (!cur || !cur.isBot || st.phase === 'finished') return;
      if (isLudoTimelineBusy(timelineRef.current)) {
        setHudTick((t) => t + 1);
        return;
      }
      if (st.phase === 'rolling') {
        rollLudoDice(st);
        syncFromState(st);
      } else if (st.phase === 'selecting') {
        const mv = chooseLudoBotMove(st, st.aiDifficulty);
        if (mv) applyLudoMove(st, { moveId: mv.id });
        else passLudoTurn(st);
        syncFromState(st);
      }
    }, Math.max(180, Math.round(460 / speed)));

    return () => window.clearTimeout(timer);
  }, [currentPlayer, hudTick, isOnline, leaveOpen, pauseOpen, rulesOpen, speed, syncFromState, terminal]);

  // 60fps Canvas Loop (zero per-frame React re-renders)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (isDocumentHidden()) {
        lastTs = ts;
        return;
      }
      const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const st = stateRef.current;

      const wasDiceActive = Boolean(timelineRef.current.activeDice);
      stepLudoVisualTimeline(
        timelineRef.current,
        dt,
        speedRef.current,
        metricsRef.current,
        mutedRef.current,
        reducedMotionRef.current,
      );
      if (wasDiceActive !== Boolean(timelineRef.current.activeDice)) {
        setHudTick((t) => t + 1);
      }

      if (canvas && ctx) {
        metricsRef.current = renderLudoFrame(
          ctx,
          st,
          timelineRef.current,
          canvas.width,
          canvas.height,
          {
            localActorId: resolveLocalActorId(st, streamConfig, serverMyActorIdRef.current),
            selectedMoveId: selectedMoveRef.current,
            hoveredHorseIndex: hoveredHorseRef.current,
            reducedMotion: reducedMotionRef.current,
          },
        );
      }
    };
    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [streamConfig]);

  const verifiedResult = useMemo<GameResultEnvelope | null>(() => {
    if (!terminal) return null;
    return verifyLudoResult(toVerifiableLudoState(gameState), {
      localActorId,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [terminal, gameState, localActorId, isOnline, rematchKey, serverVerifiedResult, hudTick]);

  useEffect(() => {
    if (!terminal || !verifiedResult) return;
    if (emittedDedupeKeyRef.current === verifiedResult.dedupeKey) return;
    emittedDedupeKeyRef.current = verifiedResult.dedupeKey;
    onScoreUpdated?.(
      buildLudoScoreReport(gameState, activeConfig, verifiedResult, localActorId, !isOnline),
    );
  }, [terminal, verifiedResult, gameState, activeConfig, localActorId, isOnline, onScoreUpdated]);

  const handleRollDice = useCallback(async () => {
    const st = stateRef.current;
    if (
      st.phase !== 'rolling' ||
      st.currentPlayerId !== localActorId ||
      actionBusy ||
      timelineRef.current.activeDice
    ) {
      return;
    }
    if (isOnline) {
      setActionBusy(true);
      try {
        const snap = await postLudoAction(streamConfig, { action: 'roll' });
        if (snap?.myActorId) setServerMyActorId(snap.myActorId);
        if (snap?.verifiedResult) setServerVerifiedResult(snap.verifiedResult);
        if (snap?.gameState) syncFromState(snap.gameState);
      } catch {
        // SSE resync handles recovery
      } finally {
        setActionBusy(false);
      }
      return;
    }
    rollLudoDice(st);
    syncFromState(st);
  }, [actionBusy, streamConfig, isOnline, localActorId, syncFromState]);

  const handleExecuteMove = useCallback(
    async (move: LudoLegalMove) => {
      const st = stateRef.current;
      if (
        st.phase !== 'selecting' ||
        st.currentPlayerId !== localActorId ||
        actionBusy ||
        timelineRef.current.activeDice
      ) {
        return;
      }
      if (isOnline) {
        setActionBusy(true);
        try {
          const snap = await postLudoAction(streamConfig, {
            action: 'move',
            moveId: move.id,
            horseIndex: move.horseIndex,
            dieIndex: move.dieIndex,
          });
          if (snap?.myActorId) setServerMyActorId(snap.myActorId);
          if (snap?.verifiedResult) setServerVerifiedResult(snap.verifiedResult);
          if (snap?.gameState) syncFromState(snap.gameState);
        } catch {
          // Non-fatal
        } finally {
          setActionBusy(false);
        }
        return;
      }
      applyLudoMove(st, { moveId: move.id });
      syncFromState(st);
    },
    [actionBusy, streamConfig, isOnline, localActorId, syncFromState],
  );

  const handlePassTurn = useCallback(async () => {
    const st = stateRef.current;
    if (st.phase !== 'selecting' || st.currentPlayerId !== localActorId || actionBusy) return;
    if (isOnline) {
      setActionBusy(true);
      try {
        const snap = await postLudoAction(streamConfig, { action: 'pass' });
        if (snap?.gameState) syncFromState(snap.gameState);
      } catch {
        // Non-fatal
      } finally {
        setActionBusy(false);
      }
      return;
    }
    passLudoTurn(st);
    syncFromState(st);
  }, [actionBusy, streamConfig, isOnline, localActorId, syncFromState]);

  const handleSendEmote = useCallback(
    (emoteId: LudoEmoteId) => {
      playLudoSound('click', muted);
      const spec = resolveEmoteSpec(emoteId);
      if (spec) setEmoteBanner(`${streamConfig.playerName}: ${spec.icon} ${spec.labelVi}`);
      if (isOnline) void postLudoAction(streamConfig, { action: 'send_emote', emoteId }).catch(() => {});
    },
    [streamConfig, isOnline, muted],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      writeLudoMuted(next);
      return next;
    });
  }, []);

  const handleCycleSpeed = useCallback(() => {
    playLudoSound('click', muted);
    setSpeed((prev) => {
      const next = nextAnimSpeed(prev);
      writeLudoAnimSpeed(next);
      return next;
    });
  }, [muted]);

  const resolveCanvasCoords = (e: MouseEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleCanvasMove = useCallback(
    (e: MouseEvent<HTMLCanvasElement>) => {
      const pt = resolveCanvasCoords(e);
      if (!pt) return;
      const hit = hitTestLudoBoard(
        pt.x,
        pt.y,
        stateRef.current,
        localActorId,
        selectedMoveRef.current,
        metricsRef.current,
      );
      setHoveredHorseIndex(hit?.kind === 'horse' ? hit.horseIndex : null);
    },
    [localActorId],
  );

  const handleCanvasClick = useCallback(
    (e: MouseEvent<HTMLCanvasElement>) => {
      const pt = resolveCanvasCoords(e);
      if (!pt) return;
      const st = stateRef.current;
      const hit = hitTestLudoBoard(
        pt.x,
        pt.y,
        st,
        localActorId,
        selectedMoveRef.current,
        metricsRef.current,
      );
      if (!hit) return;
      if (hit.kind === 'dice') {
        void handleRollDice();
      } else if (hit.kind === 'move_target') {
        const mv = st.legalMoves.find((m) => m.id === hit.moveId);
        if (mv) void handleExecuteMove(mv);
      } else if (hit.kind === 'horse') {
        const horseMoves = st.legalMoves.filter((m) => m.horseIndex === hit.horseIndex);
        if (horseMoves.length === 1) {
          void handleExecuteMove(horseMoves[0]);
        } else if (horseMoves.length > 1) {
          const already = horseMoves.find((m) => m.id === selectedMoveRef.current);
          if (already) void handleExecuteMove(already);
          else {
            playLudoSound('click', muted);
            setSelectedMoveId(horseMoves[0].id);
          }
        }
      }
    },
    [handleExecuteMove, handleRollDice, localActorId, muted],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'p' || e.key === 'P') return setPauseOpen((v) => !v);
      if (e.key === 'm' || e.key === 'M') return handleToggleMute();
      if (pauseOpen || leaveOpen || rulesOpen || terminal) return;
      const st = stateRef.current;
      if (st.currentPlayerId !== localActorId) return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (st.phase === 'rolling') void handleRollDice();
        else if (st.phase === 'selecting' && st.legalMoves.length > 0) {
          const chosen = st.legalMoves.find((m) => m.id === selectedMoveRef.current) ?? st.legalMoves[0];
          if (chosen) void handleExecuteMove(chosen);
        }
      } else if (e.key === 'Tab' && st.phase === 'selecting' && st.legalMoves.length > 1) {
        e.preventDefault();
        const curIdx = st.legalMoves.findIndex((m) => m.id === selectedMoveRef.current);
        const nextMv = st.legalMoves[(curIdx + 1) % st.legalMoves.length];
        if (nextMv) setSelectedMoveId(nextMv.id);
      } else if (e.key >= '1' && e.key <= '4' && st.phase === 'selecting') {
        const mv = st.legalMoves.find((m) => m.horseIndex === Number(e.key) - 1);
        if (mv) setSelectedMoveId(mv.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExecuteMove, handleRollDice, handleToggleMute, leaveOpen, localActorId, pauseOpen, rulesOpen, terminal]);

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (rulesOpen) {
        setRulesOpen(false);
        return true;
      }
      if (pauseOpen) {
        setPauseOpen(false);
        return true;
      }
      setLeaveOpen((prev) => !prev);
      return true;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, pauseOpen, rulesOpen]);

  const handleConfirmLeave = useCallback(() => {
    if (isOnline && streamConfig.roomId) void postLudoLeaveRoom(streamConfig);
    onClose();
  }, [streamConfig, isOnline, onClose]);

  const handleRematch = useCallback(async () => {
    if (isOnline && streamConfig.roomId) {
      setRematchPending(true);
      try {
        const res = await postLudoRematch(streamConfig);
        if (res?.rematchRoomId) {
          setActiveRoomId(res.rematchRoomId);
          if (res.room?.myActorId) setServerMyActorId(res.room.myActorId);
          if (res.room?.gameState) {
            stateRef.current = res.room.gameState;
            timelineRef.current = createLudoVisualTimeline(res.room.gameState.eventSeq);
            emittedDedupeKeyRef.current = null;
            setServerVerifiedResult(res.room.verifiedResult ?? null);
            setSelectedMoveId(null);
            setRematchKey((k) => k + 1);
            setHudTick((t) => t + 1);
          }
        }
      } catch {
        resetLocalMatch();
      } finally {
        setRematchPending(false);
      }
      return;
    }
    resetLocalMatch();
  }, [streamConfig, isOnline, resetLocalMatch]);

  const rootStyle = {
    '--ludo-safe-top': `${Math.max(0, safeAreaTop)}px`,
    '--ludo-safe-bottom': `${Math.max(0, safeAreaBottom)}px`,
  } as CSSProperties;

  return (
    <div
      className={`ludo-overlay ${containerMode === 'contained' ? 'ludo-overlay--contained' : ''}`}
      data-testid="ludo-game-overlay"
      style={rootStyle}
    >
      <div className="ld-shell">
        <LudoTopBar
          mode={gameState.mode}
          turnNumber={gameState.turnNumber}
          totalCaptures={gameState.totalCaptures}
          boardTheme={boardTheme}
          roomCode={activeRoomCode}
          speed={speed}
          muted={muted}
          onPause={() => setPauseOpen(true)}
          onCycleTheme={() => handleSelectTheme(getNextBoardTheme(boardTheme))}
          onCycleSpeed={handleCycleSpeed}
          onToggleMute={handleToggleMute}
          onOpenRules={() => setRulesOpen(true)}
        />

        <LudoPlayersStrip
          players={gameState.players}
          currentPlayerId={gameState.currentPlayerId}
          terminal={terminal}
        />

        {roomClosedBanner && <div className="ld-banner ld-banner--danger">{roomClosedBanner}</div>}
        {emoteBanner && <div className="ld-banner ld-banner--emote">{emoteBanner}</div>}

        <main className="ld-board-stage">
          <canvas
            ref={canvasRef}
            width={CANVAS_LOGICAL_SIZE}
            height={CANVAS_LOGICAL_SIZE}
            className="ld-canvas"
            data-testid="ludo-canvas"
            onMouseMove={handleCanvasMove}
            onMouseLeave={() => setHoveredHorseIndex(null)}
            onClick={handleCanvasClick}
          />
        </main>

        <LudoBottomDock
          terminal={terminal}
          canRollNow={
            isMyTurn &&
            gameState.phase === 'rolling' &&
            !actionBusy &&
            !timelineRef.current.activeDice
          }
          canSelectNow={
            isMyTurn &&
            gameState.phase === 'selecting' &&
            !actionBusy &&
            !timelineRef.current.activeDice
          }
          isOnline={isOnline}
          dice={gameState.dice}
          currentPlayer={currentPlayer}
          legalMoves={gameState.legalMoves}
          selectedMoveId={selectedMoveId}
          onRoll={() => void handleRollDice()}
          onPass={() => void handlePassTurn()}
          onSelectMove={setSelectedMoveId}
          onExecuteMove={(mv) => void handleExecuteMove(mv)}
          onSendEmote={handleSendEmote}
        />

        <LudoPauseModal
          open={pauseOpen}
          isOnline={isOnline}
          muted={muted}
          speed={speed}
          boardTheme={boardTheme}
          onResume={() => setPauseOpen(false)}
          onRestart={resetLocalMatch}
          onToggleMute={handleToggleMute}
          onCycleSpeed={handleCycleSpeed}
          onSelectTheme={handleSelectTheme}
          onOpenRules={() => {
            setPauseOpen(false);
            setRulesOpen(true);
          }}
          onRequestLeave={() => {
            setPauseOpen(false);
            setLeaveOpen(true);
          }}
        />

        <LudoRulesModal
          open={rulesOpen}
          mode={gameState.mode}
          onClose={() => setRulesOpen(false)}
        />

        <LudoLeaveModal
          open={leaveOpen}
          isOnline={isOnline}
          onCancel={() => setLeaveOpen(false)}
          onConfirm={handleConfirmLeave}
        />

        {terminal && (
          <LudoResultModal
            state={gameState}
            localActorId={localActorId}
            verifiedResult={verifiedResult}
            rematchPending={rematchPending}
            onRematch={() => void handleRematch()}
            onClose={handleConfirmLeave}
          />
        )}
      </div>
    </div>
  );
}

export default LudoGameOverlay;
