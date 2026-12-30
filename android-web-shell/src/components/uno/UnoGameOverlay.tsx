import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from 'react';
import { acquireArcadeAudio } from '../../lib/arcadeAudio';
import { verifyUnoResult, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import { RoomClosedNoticeBar } from '../shared/RoomClosedNoticeBar';
import { formatRoomClosedNotice } from '../shared/roomPresenceGuard';
import {
  chooseUnoAiColor,
  fetchUnoRoomSnapshot,
  normalizeServerUnoSnapshot,
  postUnoLeaveRoom,
  postUnoOnlineAction,
  postUnoRematch,
  postUnoStepAi,
  stepUnoAiTurn,
  subscribeUnoRoomStream,
  UnoOnlineHttpError,
} from './unoAiAndOnline';
import { buildUnoScoreReport } from './unoDecks';
import {
  applyUnoAction,
  createLocalUnoMatchFromOverlay,
  getJumpInCardIds,
  getPlayableCardIds,
  sortUnoHand,
} from './unoEngine';
import { UnoModals, type UnoPendingRematchBanner } from './UnoModals';
import { playUnoSound } from './unoSoundFx';
import { getUnoStrings } from './unoStrings';
import { UnoTableStage } from './UnoTableStage';
import type {
  UnoActionPayload,
  UnoActiveColor,
  UnoCard,
  UnoChallengeResult,
  UnoEmoteId,
  UnoMatchState,
  UnoOverlayConfig,
  UnoOverlayScoreReport,
  UnoSortMode,
} from './unoTypes';
import './uno.css';
import './unoCardsModals.css';
import './unoResponsive.css';

export interface UnoGameOverlayProps {
  config: UnoOverlayConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: UnoOverlayScoreReport) => void;
  onClose: () => void;
}

function resolveUnoViewerActorId(
  state: UnoMatchState,
  snapActorId: string | null,
  config: UnoOverlayConfig,
): string | null {
  if (snapActorId && state.players.some((p) => p.id === snapActorId)) {
    return snapActorId;
  }
  const candidates = [config.myPlayerId, config.playerId].filter(
    (id): id is string => Boolean(id && id.trim()),
  );
  for (const cid of candidates) {
    const exact = state.players.find(
      (p) => p.id === cid || p.playerId === cid || p.id.endsWith(`:${cid}`),
    );
    if (exact) return exact.id;
  }
  const trimmedName = config.playerName?.trim();
  if (trimmedName) {
    const byName = state.players.find((p) => !p.isAi && p.displayName === trimmedName);
    if (byName) return byName.id;
  }
  const withHand = state.players.find((p) => !p.isAi && p.hand.length > 0);
  if (withHand) return withHand.id;
  const firstHuman = state.players.find((p) => !p.isAi);
  return firstHuman?.id ?? null;
}

function initOverlayMatch(config: UnoOverlayConfig): {
  state: UnoMatchState;
  isOnline: boolean;
  myActorId: string;
  serverVersion: number;
  hostActorId: string;
  verifiedResult: unknown;
} {
  const snap = normalizeServerUnoSnapshot(config.initialState);
  if (snap?.gameState) {
    const resolvedId = resolveUnoViewerActorId(snap.gameState, snap.myActorId, config);
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      myActorId: resolvedId ?? '',
      serverVersion: snap.version,
      hostActorId: snap.hostActorId,
      verifiedResult: snap.verifiedResult ?? null,
    };
  }
  const local = createLocalUnoMatchFromOverlay(config);
  const myId = resolveUnoViewerActorId(local, null, config);
  return {
    state: local,
    isOnline: false,
    myActorId: myId ?? '',
    serverVersion: 0,
    hostActorId: local.players.find((p) => p.isHost)?.id ?? '',
    verifiedResult: null,
  };
}

export function UnoGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: UnoGameOverlayProps) {
  const strings = useMemo(() => getUnoStrings(config.locale), [config.locale]);
  const initial = useMemo(() => initOverlayMatch(config), [config]);

  const [gameState, setGameState] = useState<UnoMatchState>(initial.state);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(config.roomCode);
  const [hostActorId, setHostActorId] = useState<string>(initial.hostActorId);
  const [myActorId, setMyActorId] = useState<string>(initial.myActorId);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [nextRoundBusy, setNextRoundBusy] = useState<boolean>(false);
  const [rematchBusy, setRematchBusy] = useState<boolean>(false);
  const [pendingRematchRoom, setPendingRematchRoom] = useState<UnoPendingRematchBanner | null>(
    null,
  );
  const [serverVerifiedResult, setServerVerifiedResult] = useState<unknown>(
    initial.verifiedResult,
  );
  const [sortMode, setSortMode] = useState<UnoSortMode>('color');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showEmoteBar, setShowEmoteBar] = useState<boolean>(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [roomClosedNotice, setRoomClosedNotice] = useState<string | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(config.turnTimeoutSec || 20);
  const [activeCallout, setActiveCallout] = useState<{ text: string; color: string | null } | null>(
    null,
  );
  const [activeEmote, setActiveEmote] = useState<{ playerId: string; emoteId: UnoEmoteId } | null>(
    null,
  );
  const [activeProof, setActiveProof] = useState<UnoChallengeResult | null>(null);

  const serverVersionRef = useRef<number>(initial.serverVersion);
  const emittedDedupeKeyRef = useRef<string | null>(null);
  const lastCalloutSeqRef = useRef<number>(initial.state.lastCallout?.seq ?? 0);
  const lastEmoteSeqRef = useRef<number>(initial.state.lastEmote?.seq ?? 0);
  const lastProofSeqRef = useRef<number>(initial.state.lastChallengeResult?.seq ?? 0);
  const turnStartMsRef = useRef<number>(Date.now());
  const nextRoundBusyRef = useRef<boolean>(false);
  const rematchBusyRef = useRef<boolean>(false);
  const waitingRematchRoomRef = useRef<boolean>(false);
  waitingRematchRoomRef.current = pendingRematchRoom?.status === 'waiting';

  // Acquire shared arcade Web Audio lifecycle while overlay is mounted
  useEffect(() => acquireArcadeAudio(), []);

  const activeOnlineConfig = useMemo<UnoOverlayConfig>(
    () => ({
      ...config,
      roomId: activeRoomId,
      roomCode: activeRoomCode,
    }),
    [config, activeRoomId, activeRoomCode],
  );

  const myPlayer = useMemo(
    () => (myActorId ? (gameState.players.find((p) => p.id === myActorId) ?? null) : null),
    [gameState.players, myActorId],
  );

  const canAdvanceRound = useMemo(() => {
    if (!isOnline || config.isSoloAi) return true;
    if (!myPlayer || myPlayer.eliminated) return false;
    if (hostActorId) return hostActorId === myActorId;
    return Boolean(myPlayer.isHost);
  }, [isOnline, config.isSoloAi, myPlayer, hostActorId, myActorId]);

  const sortedMyHand = useMemo(
    () => sortUnoHand(myPlayer?.hand ?? [], sortMode),
    [myPlayer?.hand, sortMode],
  );

  const playableIds = useMemo(
    () => new Set(myActorId ? getPlayableCardIds(gameState, myActorId) : []),
    [gameState, myActorId],
  );

  const jumpInIds = useMemo(
    () => new Set(myActorId ? getJumpInCardIds(gameState, myActorId) : []),
    [gameState, myActorId],
  );

  const stackableChallengeCardId = useMemo(() => {
    if (!myActorId || gameState.phase !== 'awaiting_challenge') return null;
    if (gameState.pendingChallenge?.challengerId !== myActorId) return null;
    const ids = getPlayableCardIds(gameState, myActorId);
    return ids[0] ?? null;
  }, [gameState, myActorId]);

  const verifiedResult = useMemo<GameResultEnvelope | null>(() => {
    if (gameState.phase !== 'match_over') return null;
    return verifyUnoResult(gameState, {
      localActorId: myActorId || null,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [gameState, myActorId, isOnline, rematchKey, serverVerifiedResult]);

  // Keep fresh refs for timer & async callbacks without re-creating intervals on every state change
  const gameStateRef = useRef<UnoMatchState>(gameState);
  gameStateRef.current = gameState;
  const myPlayerRef = useRef(myPlayer);
  myPlayerRef.current = myPlayer;
  const myActorIdRef = useRef(myActorId);
  myActorIdRef.current = myActorId;

  // Reset turn timer whenever active turn / phase changes
  useEffect(() => {
    turnStartMsRef.current = Date.now();
    setTurnSecondsLeft(gameState.rules.turnTimeoutSec || 20);
  }, [gameState.turnNumber, gameState.currentPlayerId, gameState.phase, gameState.rules.turnTimeoutSec]);

  // Kinetic Callout banner + Sound FX
  useEffect(() => {
    const c = gameState.lastCallout;
    if (!c || c.seq <= lastCalloutSeqRef.current) return;
    lastCalloutSeqRef.current = c.seq;
    setActiveCallout({ text: c.label, color: c.color ?? null });

    if (c.kind === 'mercy') playUnoSound('mercy_ko', muted);
    else if (c.kind === 'uno') playUnoSound('uno_fanfare', muted);
    else if (c.kind === 'catch') playUnoSound('catch_alarm', muted);
    else if (c.kind === 'challenge') playUnoSound('bluff_caught', muted);
    else if (c.kind === 'stack') playUnoSound('stack_charge', muted);
    else if (c.label.includes('REVERSE')) playUnoSound('reverse_chime', muted);
    else if (c.label.includes('SKIP')) playUnoSound('skip_whoosh', muted);

    const timer = window.setTimeout(() => setActiveCallout(null), 1550);
    return () => window.clearTimeout(timer);
  }, [gameState.lastCallout, muted]);

  // Emote bubble auto-dismiss
  useEffect(() => {
    const em = gameState.lastEmote;
    if (!em || em.seq <= lastEmoteSeqRef.current) return;
    lastEmoteSeqRef.current = em.seq;
    setActiveEmote({ playerId: em.playerId, emoteId: em.emoteId });
    playUnoSound('emote_pop', muted);
    const timer = window.setTimeout(() => setActiveEmote(null), 2200);
    return () => window.clearTimeout(timer);
  }, [gameState.lastEmote, muted]);

  // Bluff Challenge Proof banner auto-dismiss
  useEffect(() => {
    const res = gameState.lastChallengeResult;
    if (!res || res.seq <= lastProofSeqRef.current) return;
    lastProofSeqRef.current = res.seq;
    setActiveProof(res);
    const timer = window.setTimeout(() => setActiveProof(null), 3200);
    return () => window.clearTimeout(timer);
  }, [gameState.lastChallengeResult]);

  const resyncOnlineRoom = useCallback(async () => {
    if (!activeOnlineConfig.roomId) return;
    try {
      const fresh = await fetchUnoRoomSnapshot(activeOnlineConfig);
      if (fresh?.gameState) {
        serverVersionRef.current = fresh.version;
        if (fresh.hostActorId) setHostActorId(fresh.hostActorId);
        if (fresh.verifiedResult !== undefined) {
          setServerVerifiedResult(fresh.verifiedResult);
        } else if (fresh.gameState.phase !== 'match_over') {
          setServerVerifiedResult(null);
        }
        const resolved = resolveUnoViewerActorId(fresh.gameState, fresh.myActorId, config);
        if (resolved) setMyActorId(resolved);
        setGameState(fresh.gameState);
      }
    } catch {
      // Non-fatal resync attempt; keep online session attached
    }
  }, [activeOnlineConfig, config]);

  // Online SSE stream subscription (including rematch transitions)
  useEffect(() => {
    if (!isOnline || !activeOnlineConfig.roomId) return;
    return subscribeUnoRoomStream(
      activeOnlineConfig,
      (snap) => {
        if (!snap.gameState) return;
        if (snap.version >= serverVersionRef.current) {
          serverVersionRef.current = snap.version;
          if (snap.hostActorId) setHostActorId(snap.hostActorId);
          if (snap.verifiedResult !== undefined) {
            setServerVerifiedResult(snap.verifiedResult);
          } else if (snap.gameState.phase !== 'match_over') {
            setServerVerifiedResult(null);
          }
          const resolved = resolveUnoViewerActorId(snap.gameState, snap.myActorId, config);
          if (resolved) setMyActorId(resolved);
          if (snap.status === 'playing' || snap.gameState.phase !== 'match_over') {
            if (waitingRematchRoomRef.current) {
              waitingRematchRoomRef.current = false;
              lastCalloutSeqRef.current = 0;
              lastEmoteSeqRef.current = 0;
              lastProofSeqRef.current = 0;
              turnStartMsRef.current = Date.now();
              setTurnSecondsLeft(snap.gameState.rules.turnTimeoutSec || config.turnTimeoutSec || 20);
              setRematchKey((k) => k + 1);
            }
            setPendingRematchRoom(null);
          }
          setGameState(snap.gameState);
        }
      },
      (evt) => {
        if (!evt.rematchRoomId || evt.rematchRoomId === activeOnlineConfig.roomId) return;
        setPendingRematchRoom({
          roomId: evt.rematchRoomId,
          roomCode: evt.room?.roomCode || evt.rematchRoomId.slice(0, 6).toUpperCase(),
          status: 'offered',
        });
      },
      (reason) => {
        setIsOnline(false);
        setRoomClosedNotice(formatRoomClosedNotice(reason));
      },
    );
  }, [isOnline, activeOnlineConfig, config]);

  // Dispatch player action (Online with 4xx resync guard, never corrupting viewer-projected drawPile:[])
  const submitAction = useCallback(
    async (payload: UnoActionPayload) => {
      if (payload.action === 'next_round' && !canAdvanceRound) {
        return;
      }
      if (isOnline && activeOnlineConfig.roomId) {
        try {
          const snap = await postUnoOnlineAction(activeOnlineConfig, payload);
          if (snap?.gameState) {
            serverVersionRef.current = Math.max(serverVersionRef.current, snap.version);
            if (snap.hostActorId) setHostActorId(snap.hostActorId);
            if (snap.verifiedResult !== undefined) {
              setServerVerifiedResult(snap.verifiedResult);
            } else if (snap.gameState.phase !== 'match_over') {
              setServerVerifiedResult(null);
            }
            const resolved = resolveUnoViewerActorId(snap.gameState, snap.myActorId, config);
            if (resolved) setMyActorId(resolved);
            setGameState(snap.gameState);
            return;
          }
        } catch (err) {
          // NEVER detach online room or mutate viewer-projected state on HTTP 4xx; resync instead!
          if (err instanceof UnoOnlineHttpError && err.status >= 400 && err.status < 500) {
            void resyncOnlineRoom();
            return;
          }
          setIsOnline(false);
          // Do not run local engine against viewer-projected empty drawPile
          const latest = gameStateRef.current;
          if (latest.drawPile.length === 0 && latest.drawPileCount > 0) {
            return;
          }
        }
      }
      if (!myActorId && payload.action !== 'next_round') return;
      setGameState((prev) => {
        const res = applyUnoAction(prev, myActorId, payload);
        return res.ok ? res.state : prev;
      });
    },
    [isOnline, activeOnlineConfig, canAdvanceRound, config, myActorId, resyncOnlineRoom],
  );

  const submitActionRef = useRef(submitAction);
  submitActionRef.current = submitAction;

  // Turn countdown timer & auto-fallback on timeout during local human turn (strict dep array!)
  useEffect(() => {
    if (gameState.phase === 'round_over' || gameState.phase === 'match_over') return;
    const id = window.setInterval(() => {
      const st = gameStateRef.current;
      const limit = st.rules.turnTimeoutSec || 20;
      const elapsed = Math.floor((Date.now() - turnStartMsRef.current) / 1000);
      const rem = Math.max(0, limit - elapsed);
      setTurnSecondsLeft(rem);

      const actorId = myActorIdRef.current;
      if (rem === 0 && !isOnline && actorId && st.currentPlayerId === actorId) {
        if (st.phase === 'waiting_turn') {
          void submitActionRef.current({ action: 'draw_card' });
        } else if (st.phase === 'awaiting_color') {
          const color = chooseUnoAiColor(myPlayerRef.current?.hand ?? [], 'medium', st);
          void submitActionRef.current({ action: 'select_color', chosenColor: color });
        } else if (st.phase === 'awaiting_drawn_decision') {
          void submitActionRef.current({ action: 'keep_and_pass' });
        } else if (st.phase === 'awaiting_challenge') {
          void submitActionRef.current({ action: 'accept_draw4' });
        } else if (st.phase === 'awaiting_swap_target') {
          const opp = st.players.find((p) => !p.eliminated && p.id !== actorId);
          if (opp) {
            void submitActionRef.current({ action: 'select_swap_target', swapTargetId: opp.id });
          }
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [gameState.phase, gameState.turnNumber, gameState.currentPlayerId, isOnline]);

  // Autonomous Bot AI Turn Loop (online step-ai with 4xx resync OR deterministic local step)
  useEffect(() => {
    if (gameState.phase === 'round_over' || gameState.phase === 'match_over') return;

    const currentPlayer = gameState.players.find((p) => p.id === gameState.currentPlayerId);
    const hasVulnerablePlayer = gameState.players.some((p) => !p.eliminated && p.unoVulnerable);
    const isBotTurn = Boolean(currentPlayer?.isAi && !currentPlayer.eliminated);

    if (!isBotTurn && !hasVulnerablePlayer) return;

    const delayMs = isBotTurn
      ? gameState.phase === 'waiting_turn'
        ? 680
        : 460
      : 1450;

    const timer = window.setTimeout(() => {
      if (isOnline && activeOnlineConfig.roomId) {
        if (isBotTurn) {
          void postUnoStepAi(activeOnlineConfig)
            .then((snap) => {
              if (snap?.gameState && snap.version >= serverVersionRef.current) {
                serverVersionRef.current = snap.version;
                if (snap.hostActorId) setHostActorId(snap.hostActorId);
                if (snap.verifiedResult !== undefined) {
                  setServerVerifiedResult(snap.verifiedResult);
                }
                setGameState(snap.gameState);
              }
            })
            .catch((err) => {
              if (err instanceof UnoOnlineHttpError && err.status >= 400 && err.status < 500) {
                void resyncOnlineRoom();
              }
            });
        }
        return;
      }

      setGameState((prev) => {
        const res = stepUnoAiTurn(prev, undefined, Date.now());
        if (res.acted) {
          if (res.decision?.payload.action === 'play_card') {
            playUnoSound('card_slap', muted);
          } else if (res.decision?.payload.action === 'draw_card') {
            playUnoSound('card_slide', muted);
          }
          return res.state;
        }
        return prev;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    gameState.phase,
    gameState.turnNumber,
    gameState.currentPlayerId,
    gameState.discardVersion,
    gameState.players,
    isOnline,
    activeOnlineConfig,
    muted,
    resyncOnlineRoom,
  ]);

  // Emit verified match score report once per unique dedupeKey when match finishes
  useEffect(() => {
    if (gameState.phase !== 'match_over' || !verifiedResult) return;
    if (pendingRematchRoom?.status === 'waiting') return;
    if (emittedDedupeKeyRef.current === verifiedResult.dedupeKey) return;
    emittedDedupeKeyRef.current = verifiedResult.dedupeKey;
    const report = buildUnoScoreReport(gameState, myActorId, !isOnline, verifiedResult);
    playUnoSound(report.won ? 'victory' : 'defeat', muted);
    onScoreUpdated?.(report);
  }, [gameState, myActorId, isOnline, muted, onScoreUpdated, pendingRematchRoom?.status, verifiedResult]);

  const handleConfirmLeave = useCallback(() => {
    if (isOnline && activeOnlineConfig.roomId) {
      void postUnoLeaveRoom(activeOnlineConfig);
    }
    onClose();
  }, [isOnline, activeOnlineConfig, onClose]);

  // Android Hardware Back interception
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (showRules) {
        setShowRules(false);
        return true;
      }
      if (showEmoteBar) {
        setShowEmoteBar(false);
        return true;
      }
      if (gameState.phase === 'match_over') {
        handleConfirmLeave();
        return true;
      }
      if (showLeaveConfirm) {
        setShowLeaveConfirm(false);
        return true;
      }
      setShowLeaveConfirm(true);
      return true;
    };
    return () => {
      if (backHandlerRef.current) backHandlerRef.current = null;
    };
  }, [backHandlerRef, showRules, showEmoteBar, showLeaveConfirm, gameState.phase, handleConfirmLeave]);

  const handleCardClick = useCallback(
    (card: UnoCard) => {
      const isJump = jumpInIds.has(card.id);
      const isPlayable = playableIds.has(card.id);
      if (!isPlayable && !isJump) {
        setSelectedCardId((prev) => (prev === card.id ? null : card.id));
        playUnoSound('card_slide', muted);
        return;
      }
      setSelectedCardId(null);
      if (card.color === 'W') {
        playUnoSound('wild_prism', muted);
      } else {
        playUnoSound('card_slap', muted);
      }
      if (isJump) {
        void submitAction({
          action: 'jump_in',
          cardId: card.id,
          expectedDiscardVersion: gameState.discardVersion,
        });
        return;
      }
      if (gameState.phase === 'awaiting_drawn_decision') {
        void submitAction({ action: 'play_drawn_card' });
        return;
      }
      void submitAction({ action: 'play_card', cardId: card.id });
    },
    [jumpInIds, playableIds, gameState.discardVersion, gameState.phase, muted, submitAction],
  );

  const handleDrawClick = useCallback(() => {
    setSelectedCardId(null);
    playUnoSound('card_slide', muted);
    void submitAction({ action: 'draw_card' });
  }, [muted, submitAction]);

  const handleCallUno = useCallback(() => {
    playUnoSound('uno_fanfare', muted);
    void submitAction({ action: 'call_uno' });
  }, [muted, submitAction]);

  const handleCatchUno = useCallback(
    (targetPlayerId: string) => {
      playUnoSound('catch_alarm', muted);
      void submitAction({ action: 'catch_uno', targetPlayerId });
    },
    [muted, submitAction],
  );

  const handleSelectColor = useCallback(
    (color: UnoActiveColor) => {
      playUnoSound('wild_prism', muted);
      void submitAction({ action: 'select_color', chosenColor: color });
    },
    [muted, submitAction],
  );

  const handleNextRound = useCallback(async () => {
    if (!canAdvanceRound || nextRoundBusyRef.current) return;
    if (gameStateRef.current.phase !== 'round_over') return;
    nextRoundBusyRef.current = true;
    setNextRoundBusy(true);
    try {
      await submitAction({ action: 'next_round' });
    } finally {
      nextRoundBusyRef.current = false;
      setNextRoundBusy(false);
    }
  }, [canAdvanceRound, submitAction]);

  const handlePlayAgain = useCallback(async () => {
    if (rematchBusyRef.current) return;
    rematchBusyRef.current = true;
    setRematchBusy(true);

    const resetReplayRefsAndUi = (startNewMatchNow: boolean) => {
      serverVersionRef.current = 0;
      lastCalloutSeqRef.current = 0;
      lastEmoteSeqRef.current = 0;
      lastProofSeqRef.current = 0;
      turnStartMsRef.current = Date.now();
      nextRoundBusyRef.current = false;
      setNextRoundBusy(false);
      setTurnSecondsLeft(config.turnTimeoutSec || 20);
      setShowRules(false);
      setShowEmoteBar(false);
      setShowLeaveConfirm(false);
      setActiveCallout(null);
      setActiveEmote(null);
      setActiveProof(null);
      setSelectedCardId(null);
      if (startNewMatchNow) {
        setServerVerifiedResult(null);
        setRematchKey((k) => k + 1);
      }
    };

    try {
      if (isOnline && activeOnlineConfig.roomId) {
        try {
          const rematch = await postUnoRematch(activeOnlineConfig);
          if (rematch?.rematchRoomId) {
            const startsImmediately = Boolean(
              rematch.room?.status === 'playing' && rematch.room.gameState,
            );
            resetReplayRefsAndUi(startsImmediately);
            setActiveRoomId(rematch.rematchRoomId);
            if (rematch.room?.roomCode) {
              setActiveRoomCode(rematch.room.roomCode);
            }
            if (rematch.room?.hostActorId) {
              setHostActorId(rematch.room.hostActorId);
            }
            if (startsImmediately && rematch.room?.gameState) {
              serverVersionRef.current = rematch.room.version;
              if (rematch.room.verifiedResult !== undefined) {
                setServerVerifiedResult(rematch.room.verifiedResult);
              }
              setPendingRematchRoom(null);
              const nextActor = resolveUnoViewerActorId(
                rematch.room.gameState,
                rematch.room.myActorId,
                config,
              );
              setMyActorId(nextActor ?? '');
              setGameState(rematch.room.gameState);
            } else {
              setPendingRematchRoom({
                roomId: rematch.rematchRoomId,
                roomCode:
                  rematch.room?.roomCode ||
                  rematch.rematchRoomId.slice(0, 6).toUpperCase(),
                status: 'waiting',
              });
            }
            return;
          }
        } catch (err) {
          if (err instanceof UnoOnlineHttpError && err.status >= 400 && err.status < 500) {
            void resyncOnlineRoom();
            return;
          }
          // Network/5xx error falls back cleanly to a fresh local match
        }
      }

      resetReplayRefsAndUi(true);
      setIsOnline(false);
      setActiveRoomId(undefined);
      setActiveRoomCode(undefined);
      setHostActorId('');
      setPendingRematchRoom(null);
      const fresh = createLocalUnoMatchFromOverlay(config);
      const nextActor = resolveUnoViewerActorId(fresh, null, config);
      setMyActorId(nextActor ?? '');
      setGameState(fresh);
    } finally {
      rematchBusyRef.current = false;
      setRematchBusy(false);
    }
  }, [isOnline, activeOnlineConfig, config, resyncOnlineRoom]);

  const rootStyle = {
    '--uno-safe-top': `${safeAreaTop}px`,
    '--uno-safe-bottom': `${safeAreaBottom}px`,
  } as CSSProperties;

  return (
    <div
      className={`uno-overlay uno-overlay--${config.theme}${
        containerMode === 'contained' ? ' uno-overlay--contained' : ''
      }`}
      style={rootStyle}
      data-testid="uno-game-overlay"
    >
      <UnoTableStage
        state={gameState}
        myActorId={myActorId}
        myHand={sortedMyHand}
        playableIds={playableIds}
        jumpInIds={jumpInIds}
        selectedCardId={selectedCardId}
        sortMode={sortMode}
        turnSecondsLeft={turnSecondsLeft}
        muted={muted}
        isOnline={isOnline}
        showEmoteBar={showEmoteBar}
        activeCalloutText={activeCallout?.text ?? null}
        activeCalloutColor={activeCallout?.color ?? null}
        activeEmote={activeEmote}
        strings={strings}
        onCardClick={handleCardClick}
        onDrawClick={handleDrawClick}
        onCallUno={handleCallUno}
        onCatchUno={handleCatchUno}
        onToggleSort={() => setSortMode((m) => (m === 'color' ? 'value' : 'color'))}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleRules={() => setShowRules((v) => !v)}
        onToggleEmotes={() => setShowEmoteBar((v) => !v)}
        onSendEmote={(emoteId) => {
          setShowEmoteBar(false);
          void submitAction({ action: 'send_emote', emoteId });
        }}
        onRequestLeave={() => setShowLeaveConfirm(true)}
      />

      <UnoModals
        state={gameState}
        locale={config.locale}
        myActorId={myActorId}
        strings={strings}
        showRules={showRules}
        showLeaveConfirm={showLeaveConfirm}
        activeChallengeProof={activeProof}
        stackableChallengeCardId={stackableChallengeCardId}
        canAdvanceRound={canAdvanceRound}
        nextRoundBusy={nextRoundBusy}
        rematchBusy={rematchBusy}
        verifiedResult={verifiedResult}
        pendingRematchRoom={pendingRematchRoom}
        onSelectColor={handleSelectColor}
        onChallengeBluff={() => void submitAction({ action: 'challenge_wild4' })}
        onAcceptDraw4={() => void submitAction({ action: 'accept_draw4' })}
        onStackWild4={(cardId) => void submitAction({ action: 'play_card', cardId })}
        onSelectSwapTarget={(swapTargetId) =>
          void submitAction({ action: 'select_swap_target', swapTargetId })
        }
        onPlayDrawnCard={() => void submitAction({ action: 'play_drawn_card' })}
        onKeepAndPass={() => void submitAction({ action: 'keep_and_pass' })}
        onDismissProof={() => setActiveProof(null)}
        onCloseRules={() => setShowRules(false)}
        onCancelLeave={() => setShowLeaveConfirm(false)}
        onConfirmLeave={handleConfirmLeave}
        onNextRound={() => void handleNextRound()}
        onPlayAgain={() => void handlePlayAgain()}
        onBackToHub={handleConfirmLeave}
      />
      <RoomClosedNoticeBar notice={roomClosedNotice} onExit={handleConfirmLeave} />
    </div>
  );
}

export default UnoGameOverlay;
