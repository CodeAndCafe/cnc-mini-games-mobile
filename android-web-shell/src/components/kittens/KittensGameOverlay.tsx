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
import { verifyKittensResult, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import { RoomClosedNoticeBar } from '../shared/RoomClosedNoticeBar';
import { formatRoomClosedNotice } from '../shared/roomPresenceGuard';
import { stepKittensAiTurn } from './kittensAi';
import {
  buildKittensScoreReport,
  detectValidCombo,
  isHazardCard,
  requiresTarget,
  sortKittensHand,
} from './kittensDecks';
import {
  applyKittensAction,
  canActorPassNope,
  canActorPlayNope,
  getPlayableCardIds,
} from './kittensEngine';
import {
  KittensModals,
  type KittensPendingRematchBanner,
  type KittensTargetPickerContext,
} from './KittensModals';
import {
  fetchKittensRoomSnapshot,
  KittensOnlineHttpError,
  postKittensLeaveRoom,
  postKittensOnlineAction,
  postKittensStepAi,
  subscribeKittensRoomStream,
} from './kittensOnlineClient';
import {
  computeKittensTimeoutAction,
  initKittensOverlayMatch as initOverlayMatch,
  resolveKittensCalloutSound,
  resolveKittensCardPlaySound,
  resolveKittensRematchTransition,
  resolveKittensViewerActorId as resolveViewerActorId,
  shouldKittensBotAct,
} from './kittensOverlayHelpers';
import { playKittensSound } from './kittensSoundFx';
import { getKittensStrings } from './kittensStrings';
import { KittensTableStage } from './KittensTableStage';
import type {
  KittensActionPayload,
  KittensCard,
  KittensCardCode,
  KittensEmoteId,
  KittensMatchState,
  KittensOverlayConfig,
  KittensOverlayScoreReport,
  KittensSortMode,
} from './kittensTypes';
import './kittens.css';
import './kittensCardsModals.css';
import './kittensResponsive.css';

export interface KittensGameOverlayProps {
  config: KittensOverlayConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: KittensOverlayScoreReport) => void;
  onClose: () => void;
}

export function KittensGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: KittensGameOverlayProps) {
  const strings = useMemo(() => getKittensStrings(config.locale), [config.locale]);
  const initial = useMemo(() => initOverlayMatch(config), [config]);

  const [gameState, setGameState] = useState<KittensMatchState>(initial.state);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(config.roomCode);
  const [myActorId, setMyActorId] = useState<string>(initial.myActorId);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [rematchBusy, setRematchBusy] = useState<boolean>(false);
  const [pendingRematchRoom, setPendingRematchRoom] = useState<KittensPendingRematchBanner | null>(
    null,
  );
  const [serverVerifiedResult, setServerVerifiedResult] = useState<unknown>(
    initial.verifiedResult,
  );
  const [sortMode, setSortMode] = useState<KittensSortMode>('category');
  const [comboMode, setComboMode] = useState<boolean>(false);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [muted, setMuted] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showEmoteBar, setShowEmoteBar] = useState<boolean>(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [roomClosedNotice, setRoomClosedNotice] = useState<string | null>(null);
  const [showDiscardInspector, setShowDiscardInspector] = useState<boolean>(false);
  const [targetPicker, setTargetPicker] = useState<KittensTargetPickerContext | null>(null);
  const [tripleCodePicker, setTripleCodePicker] = useState<{
    cardIds: string[];
    targetPlayerId: string;
  } | null>(null);
  const [fiveDiscardPicker, setFiveDiscardPicker] = useState<{ cardIds: string[] } | null>(null);

  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(config.turnTimeoutSec || 20);
  const [activeCallout, setActiveCallout] = useState<{ text: string; accent: string } | null>(null);
  const [activeEmote, setActiveEmote] = useState<{
    playerId: string;
    emoteId: KittensEmoteId;
  } | null>(null);

  const serverVersionRef = useRef<number>(initial.serverVersion);
  const emittedDedupeKeyRef = useRef<string | null>(null);
  const lastCalloutSeqRef = useRef<number>(initial.state.lastCallout?.seq ?? 0);
  const lastEmoteSeqRef = useRef<number>(initial.state.lastEmote?.seq ?? 0);
  const turnStartMsRef = useRef<number>(Date.now());
  const resolveTriggeredForRef = useRef<number>(0);
  const rematchBusyRef = useRef<boolean>(false);
  const waitingRematchRoomRef = useRef<boolean>(false);
  waitingRematchRoomRef.current = pendingRematchRoom?.status === 'waiting';

  // Acquire shared arcade Web Audio lifecycle while overlay is mounted
  useEffect(() => acquireArcadeAudio(), []);

  const activeOnlineConfig = useMemo<KittensOverlayConfig>(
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

  const sortedMyHand = useMemo(() => {
    const hand = myPlayer?.hand ?? [];
    if (myPlayer?.isBlind) return hand;
    return sortKittensHand(hand, sortMode);
  }, [myPlayer?.hand, myPlayer?.isBlind, sortMode]);

  const playableIds = useMemo(() => {
    if (!myActorId) return new Set<string>();
    if (isOnline && gameState.drawPile.length === 0) {
      return new Set(gameState.playableCardIds);
    }
    return new Set(getPlayableCardIds(gameState, myActorId));
  }, [isOnline, gameState, myActorId]);

  const selectedCards = useMemo(() => {
    const handMap = new Map((myPlayer?.hand ?? []).map((c) => [c.id, c]));
    return selectedCardIds
      .map((id) => handMap.get(id))
      .filter((c): c is KittensCard => Boolean(c));
  }, [myPlayer?.hand, selectedCardIds]);

  const detectedCombo = useMemo(() => detectValidCombo(selectedCards), [selectedCards]);

  const canViewerNope = useMemo(() => {
    if (!myActorId || gameState.phase !== 'nope_window' || !gameState.pendingAction) return false;
    if (isOnline && typeof gameState.pendingAction.canViewerNope === 'boolean') {
      return gameState.pendingAction.canViewerNope;
    }
    return canActorPlayNope(gameState, myActorId);
  }, [gameState, isOnline, myActorId]);

  const canViewerPassNope = useMemo(() => {
    if (!myActorId || gameState.phase !== 'nope_window' || !gameState.pendingAction) return false;
    if (isOnline && typeof gameState.pendingAction.canViewerPass === 'boolean') {
      return gameState.pendingAction.canViewerPass;
    }
    return canActorPassNope(gameState, myActorId);
  }, [gameState, isOnline, myActorId]);

  const verifiedResult = useMemo<GameResultEnvelope | null>(() => {
    if (gameState.phase !== 'match_over') return null;
    return verifyKittensResult(gameState, {
      localActorId: myActorId || null,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [gameState, myActorId, isOnline, rematchKey, serverVerifiedResult]);

  // Keep fresh refs for timer & single-shot Nope auto-resolve callbacks
  const gameStateRef = useRef<KittensMatchState>(gameState);
  gameStateRef.current = gameState;
  const myPlayerRef = useRef(myPlayer);
  myPlayerRef.current = myPlayer;
  const myActorIdRef = useRef(myActorId);
  myActorIdRef.current = myActorId;

  // Clear stale card selections when hand or phase changes
  useEffect(() => {
    if (gameState.phase !== 'waiting_turn' || gameState.currentPlayerId !== myActorId) {
      setSelectedCardIds([]);
      setComboMode(false);
      setTargetPicker(null);
      setTripleCodePicker(null);
      setFiveDiscardPicker(null);
      return;
    }
    const idsInHand = new Set((myPlayer?.hand ?? []).map((c) => c.id));
    setSelectedCardIds((prev) => prev.filter((id) => idsInHand.has(id)));
  }, [gameState.phase, gameState.currentPlayerId, myActorId, myPlayer?.hand]);

  // Reset turn timer on turn/phase change
  useEffect(() => {
    turnStartMsRef.current = Date.now();
    setTurnSecondsLeft(gameState.turnTimeoutSec || 20);
  }, [gameState.turnNumber, gameState.currentPlayerId, gameState.phase, gameState.turnTimeoutSec]);

  // Kinetic Callout banner + Sound FX cues
  useEffect(() => {
    const c = gameState.lastCallout;
    if (!c || c.seq <= lastCalloutSeqRef.current) return;
    lastCalloutSeqRef.current = c.seq;
    setActiveCallout({ text: c.label, accent: c.accent ?? 'orange' });
    const sfx = resolveKittensCalloutSound(c.kind);
    if (sfx) playKittensSound(sfx, muted);
    const timer = window.setTimeout(() => setActiveCallout(null), 1650);
    return () => window.clearTimeout(timer);
  }, [gameState.lastCallout, muted]);

  // Emote bubble auto-dismiss
  useEffect(() => {
    const em = gameState.lastEmote;
    if (!em || em.seq <= lastEmoteSeqRef.current) return;
    lastEmoteSeqRef.current = em.seq;
    setActiveEmote({ playerId: em.playerId, emoteId: em.emoteId });
    playKittensSound('emote_pop', muted);
    const timer = window.setTimeout(() => setActiveEmote(null), 2200);
    return () => window.clearTimeout(timer);
  }, [gameState.lastEmote, muted]);

  const resyncOnlineRoom = useCallback(async () => {
    if (!activeOnlineConfig.roomId) return;
    try {
      const fresh = await fetchKittensRoomSnapshot(activeOnlineConfig);
      if (fresh?.gameState) {
        serverVersionRef.current = fresh.version;
        if (fresh.verifiedResult !== undefined) {
          setServerVerifiedResult(fresh.verifiedResult);
        } else if (fresh.gameState.phase !== 'match_over') {
          setServerVerifiedResult(null);
        }
        const resolved = resolveViewerActorId(fresh.gameState, fresh.myActorId, config);
        if (resolved) setMyActorId(resolved);
        setGameState(fresh.gameState);
      }
    } catch {
      // Keep online room attached on transient resync errors
    }
  }, [activeOnlineConfig, config]);

  // Online SSE stream subscription (including rematch transitions)
  useEffect(() => {
    if (!isOnline || !activeOnlineConfig.roomId) return;
    return subscribeKittensRoomStream(
      activeOnlineConfig,
      (snap) => {
        if (!snap.gameState) return;
        if (snap.version >= serverVersionRef.current) {
          serverVersionRef.current = snap.version;
          if (snap.verifiedResult !== undefined) {
            setServerVerifiedResult(snap.verifiedResult);
          } else if (snap.gameState.phase !== 'match_over') {
            setServerVerifiedResult(null);
          }
          const resolved = resolveViewerActorId(snap.gameState, snap.myActorId, config);
          if (resolved) setMyActorId(resolved);
          if (snap.status === 'playing' || snap.gameState.phase !== 'match_over') {
            if (waitingRematchRoomRef.current) {
              waitingRematchRoomRef.current = false;
              resolveTriggeredForRef.current = 0;
              lastCalloutSeqRef.current = 0;
              lastEmoteSeqRef.current = 0;
              turnStartMsRef.current = Date.now();
              setTurnSecondsLeft(snap.gameState.turnTimeoutSec || config.turnTimeoutSec || 20);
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

  // Dispatch player action (Online with 4xx resync guard, NEVER corrupting viewer-projected drawPile:[])
  const submitAction = useCallback(
    async (payload: KittensActionPayload) => {
      if (isOnline && activeOnlineConfig.roomId) {
        try {
          const snap = await postKittensOnlineAction(activeOnlineConfig, payload);
          if (snap?.gameState) {
            serverVersionRef.current = Math.max(serverVersionRef.current, snap.version);
            if (snap.verifiedResult !== undefined) {
              setServerVerifiedResult(snap.verifiedResult);
            } else if (snap.gameState.phase !== 'match_over') {
              setServerVerifiedResult(null);
            }
            const resolved = resolveViewerActorId(snap.gameState, snap.myActorId, config);
            if (resolved) setMyActorId(resolved);
            setGameState(snap.gameState);
            return;
          }
        } catch (err) {
          // NEVER flip offline onto viewer-projected drawPile:[] on HTTP 4xx; resync from server!
          if (err instanceof KittensOnlineHttpError && err.status >= 400 && err.status < 500) {
            void resyncOnlineRoom();
            return;
          }
          setIsOnline(false);
          const latest = gameStateRef.current;
          if (latest.drawPile.length === 0 && latest.drawPileCount > 0) {
            return;
          }
        }
      }
      if (!myActorId) return;
      setGameState((prev) => {
        const res = applyKittensAction(prev, myActorId, payload, {
          nowMs: Date.now(),
          forceResolveNope: payload.action === 'resolve_nope',
        });
        return res.ok ? res.state : prev;
      });
    },
    [isOnline, activeOnlineConfig, config, myActorId, resyncOnlineRoom],
  );

  const submitActionRef = useRef(submitAction);
  submitActionRef.current = submitAction;

  // Single-shot Nope deadline auto-resolution (visual 100ms countdown lives in memoized NopeCountdownBanner!)
  const nopeDeadlineMs =
    gameState.phase === 'nope_window' ? (gameState.pendingAction?.deadlineMs ?? null) : null;
  useEffect(() => {
    if (nopeDeadlineMs === null) return;
    const viewer = gameStateRef.current.players.find((p) => p.id === myActorIdRef.current);
    // Eliminated viewers or spectators must NOT spam resolve_nope
    if (!viewer || !viewer.alive || viewer.eliminated) return;

    const delayMs = Math.max(0, nopeDeadlineMs - Date.now());
    const timer = window.setTimeout(() => {
      if (resolveTriggeredForRef.current === nopeDeadlineMs) return;
      const latest = gameStateRef.current;
      if (latest.phase !== 'nope_window' || !latest.pendingAction) return;
      const latestViewer = latest.players.find((p) => p.id === myActorIdRef.current);
      if (!latestViewer || !latestViewer.alive || latestViewer.eliminated) return;
      resolveTriggeredForRef.current = nopeDeadlineMs;
      void submitActionRef.current({ action: 'resolve_nope' });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [nopeDeadlineMs, myActorId]);

  // Turn countdown timer + local solo timeout auto-fallback (strict dep array!)
  useEffect(() => {
    if (gameState.phase === 'match_over') return;
    const id = window.setInterval(() => {
      const st = gameStateRef.current;
      const limit = st.turnTimeoutSec || 20;
      const elapsed = Math.floor((Date.now() - turnStartMsRef.current) / 1000);
      const rem = Math.max(0, limit - elapsed);
      setTurnSecondsLeft(rem);

      const actorId = myActorIdRef.current;
      const viewer = myPlayerRef.current;
      if (rem === 0 && !isOnline && actorId) {
        const timeoutAction = computeKittensTimeoutAction(st, actorId, viewer);
        if (timeoutAction) void submitActionRef.current(timeoutAction);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [gameState.phase, gameState.turnNumber, gameState.currentPlayerId, isOnline]);

  // Autonomous Bot AI pacing loop (Online step-ai with 4xx resync OR local deterministic AI)
  useEffect(() => {
    if (!shouldKittensBotAct(gameState)) return;
    const delayMs = gameState.phase === 'nope_window' ? 420 : 680;

    const timer = window.setTimeout(() => {
      if (isOnline && activeOnlineConfig.roomId) {
        void postKittensStepAi(activeOnlineConfig)
          .then((snap) => {
            if (snap?.gameState && snap.version >= serverVersionRef.current) {
              serverVersionRef.current = snap.version;
              if (snap.verifiedResult !== undefined) {
                setServerVerifiedResult(snap.verifiedResult);
              }
              setGameState(snap.gameState);
            }
          })
          .catch((err) => {
            if (err instanceof KittensOnlineHttpError && err.status >= 400 && err.status < 500) {
              void resyncOnlineRoom();
            }
          });
        return;
      }

      setGameState((prev) => {
        const res = stepKittensAiTurn(prev, Date.now());
        if (res.acted) {
          if (res.payload?.action === 'play_card') playKittensSound('card_flick', muted);
          else if (res.payload?.action === 'draw_card') playKittensSound('fuse_tick', muted);
          return res.state;
        }
        return prev;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [gameState, isOnline, activeOnlineConfig, muted, resyncOnlineRoom]);

  // Emit verified match score report once per unique dedupeKey on match_over
  useEffect(() => {
    if (gameState.phase !== 'match_over' || !verifiedResult) return;
    if (pendingRematchRoom?.status === 'waiting') return;
    if (emittedDedupeKeyRef.current === verifiedResult.dedupeKey) return;
    emittedDedupeKeyRef.current = verifiedResult.dedupeKey;
    const report = buildKittensScoreReport(gameState, myActorId, !isOnline, verifiedResult);
    playKittensSound(report.won ? 'victory' : 'defeat', muted);
    onScoreUpdated?.(report);
  }, [gameState, myActorId, isOnline, muted, onScoreUpdated, pendingRematchRoom?.status, verifiedResult]);

  const handleConfirmLeave = useCallback(() => {
    if (isOnline && activeOnlineConfig.roomId) {
      void postKittensLeaveRoom(activeOnlineConfig);
    }
    onClose();
  }, [isOnline, activeOnlineConfig, onClose]);

  // Android Hardware Back handler priority
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (tripleCodePicker) { setTripleCodePicker(null); return true; }
      if (fiveDiscardPicker) { setFiveDiscardPicker(null); return true; }
      if (targetPicker) { setTargetPicker(null); return true; }
      if (showDiscardInspector) { setShowDiscardInspector(false); return true; }
      if (showRules) { setShowRules(false); return true; }
      if (showEmoteBar) { setShowEmoteBar(false); return true; }
      if (gameState.phase === 'match_over') { handleConfirmLeave(); return true; }
      if (showLeaveConfirm) { setShowLeaveConfirm(false); return true; }
      setShowLeaveConfirm(true);
      return true;
    };
    return () => { if (backHandlerRef.current) backHandlerRef.current = null; };
  }, [backHandlerRef, tripleCodePicker, fiveDiscardPicker, targetPicker, showDiscardInspector, showRules, showEmoteBar, showLeaveConfirm, gameState.phase, handleConfirmLeave]);

  const handleCardClick = useCallback(
    (card: KittensCard) => {
      if (gameState.phase === 'nope_window' && card.code === 'nope' && canViewerNope) {
        playKittensSound('nope_horn', muted);
        void submitAction({ action: 'play_nope', cardId: card.id });
        return;
      }
      if (gameState.phase !== 'waiting_turn' || gameState.currentPlayerId !== myActorId) return;
      if (myPlayer?.isBlind || card.code === 'blind') {
        playKittensSound('card_flick', muted);
        void submitAction({ action: 'play_card', cardId: card.id });
        return;
      }
      if (isHazardCard(card.code)) return;

      const isPlayable = playableIds.has(card.id);
      const alreadySelected = selectedCardIds.includes(card.id);
      if (!comboMode && selectedCardIds.length === 0 && isPlayable) {
        if (requiresTarget(card.code)) {
          playKittensSound('card_flick', muted);
          setTargetPicker({ kind: 'card', cardId: card.id, cardCode: card.code, requireCards: card.code === 'favor' });
          return;
        }
        playKittensSound(resolveKittensCardPlaySound(card.code), muted);
        void submitAction({ action: 'play_card', cardId: card.id });
        return;
      }
      playKittensSound('cat_meow', muted);
      if (alreadySelected) setSelectedCardIds((prev) => prev.filter((id) => id !== card.id));
      else if (selectedCardIds.length < 5) setSelectedCardIds((prev) => [...prev, card.id]);
    },
    [gameState.phase, gameState.currentPlayerId, myActorId, myPlayer?.isBlind, canViewerNope, playableIds, comboMode, selectedCardIds, muted, submitAction],
  );

  const handlePlayNope = useCallback(() => {
    playKittensSound('nope_horn', muted);
    void submitAction({ action: 'play_nope' });
  }, [muted, submitAction]);

  const handlePassNope = useCallback(() => {
    void submitAction({ action: 'pass_nope' });
  }, [submitAction]);

  const handleTriggerCombo = useCallback(() => {
    if (!detectedCombo) return;
    playKittensSound('combo_flash', muted);
    if (detectedCombo === 'pair') {
      setTargetPicker({ kind: 'combo_pair', cardIds: [...selectedCardIds] });
    } else if (detectedCombo === 'triple') {
      setTargetPicker({ kind: 'combo_triple', cardIds: [...selectedCardIds] });
    } else if (detectedCombo === 'five') {
      setFiveDiscardPicker({ cardIds: [...selectedCardIds] });
    }
  }, [detectedCombo, selectedCardIds, muted]);

  const handleSelectTarget = useCallback(
    (targetPlayerId: string) => {
      if (!targetPicker) return;
      const ctx = targetPicker;
      setTargetPicker(null);
      if (ctx.kind === 'card') {
        void submitAction({ action: 'play_card', cardId: ctx.cardId, targetPlayerId });
      } else if (ctx.kind === 'combo_pair') {
        setSelectedCardIds([]);
        setComboMode(false);
        void submitAction({
          action: 'play_combo',
          comboKind: 'pair',
          cardIds: ctx.cardIds,
          targetPlayerId,
        });
      } else if (ctx.kind === 'combo_triple') {
        setTripleCodePicker({ cardIds: ctx.cardIds, targetPlayerId });
      }
    },
    [targetPicker, submitAction],
  );

  const handleSelectTripleCode = useCallback(
    (requestedCode: KittensCardCode) => {
      if (!tripleCodePicker) return;
      const { cardIds, targetPlayerId } = tripleCodePicker;
      setTripleCodePicker(null);
      setSelectedCardIds([]);
      setComboMode(false);
      void submitAction({
        action: 'play_combo',
        comboKind: 'triple',
        cardIds,
        targetPlayerId,
        requestedCode,
      });
    },
    [tripleCodePicker, submitAction],
  );

  const handleSelectFiveDiscard = useCallback(
    (discardCardId: string) => {
      if (!fiveDiscardPicker) return;
      const { cardIds } = fiveDiscardPicker;
      setFiveDiscardPicker(null);
      setSelectedCardIds([]);
      setComboMode(false);
      void submitAction({
        action: 'play_combo',
        comboKind: 'five',
        cardIds,
        discardCardId,
      });
    },
    [fiveDiscardPicker, submitAction],
  );

  const handlePlayAgain = useCallback(async () => {
    if (rematchBusyRef.current) return;
    rematchBusyRef.current = true;
    setRematchBusy(true);

    const resetReplayRefsAndUi = (startNewMatchNow: boolean) => {
      resolveTriggeredForRef.current = 0;
      serverVersionRef.current = 0;
      lastCalloutSeqRef.current = 0;
      lastEmoteSeqRef.current = 0;
      turnStartMsRef.current = Date.now();
      setTurnSecondsLeft(config.turnTimeoutSec || 20);
      setShowRules(false);
      setShowLeaveConfirm(false);
      setShowDiscardInspector(false);
      setShowEmoteBar(false);
      setActiveCallout(null);
      setActiveEmote(null);
      setSelectedCardIds([]);
      setComboMode(false);
      setTargetPicker(null);
      setTripleCodePicker(null);
      setFiveDiscardPicker(null);
      if (startNewMatchNow) {
        setServerVerifiedResult(null);
        setRematchKey((k) => k + 1);
      }
    };

    try {
      const tx = await resolveKittensRematchTransition(isOnline, activeOnlineConfig, config);
      if (tx.kind === 'resync_only') {
        void resyncOnlineRoom();
        return;
      }
      resetReplayRefsAndUi(tx.kind !== 'online_waiting');
      if (tx.kind === 'online_playing' && tx.state) {
        setActiveRoomId(tx.roomId);
        if (tx.roomCode) setActiveRoomCode(tx.roomCode);
        serverVersionRef.current = tx.serverVersion ?? 0;
        if (tx.verifiedResult !== undefined) setServerVerifiedResult(tx.verifiedResult);
        setPendingRematchRoom(null);
        setMyActorId(tx.myActorId ?? '');
        setGameState(tx.state);
        return;
      }
      if (tx.kind === 'online_waiting') {
        setActiveRoomId(tx.roomId);
        if (tx.roomCode) setActiveRoomCode(tx.roomCode);
        setPendingRematchRoom(tx.pendingBanner ?? null);
        return;
      }
      setIsOnline(false);
      setActiveRoomId(undefined);
      setActiveRoomCode(undefined);
      setPendingRematchRoom(null);
      setMyActorId(tx.myActorId ?? '');
      if (tx.state) setGameState(tx.state);
    } finally {
      rematchBusyRef.current = false;
      setRematchBusy(false);
    }
  }, [isOnline, activeOnlineConfig, config, resyncOnlineRoom]);

  const rootStyle = {
    '--ek-safe-top': `${safeAreaTop}px`,
    '--ek-safe-bottom': `${safeAreaBottom}px`,
  } as CSSProperties;

  return (
    <div
      className={`kittens-overlay kittens-overlay--${config.theme}${
        containerMode === 'contained' ? ' kittens-overlay--contained' : ''
      }`}
      style={rootStyle}
      data-testid="kittens-game-overlay"
    >
      <KittensTableStage
        state={gameState}
        locale={config.locale}
        myActorId={myActorId}
        myHand={sortedMyHand}
        playableIds={playableIds}
        selectedCardIds={selectedCardIds}
        detectedCombo={detectedCombo}
        comboMode={comboMode}
        sortMode={sortMode}
        turnSecondsLeft={turnSecondsLeft}
        canViewerNope={canViewerNope}
        canViewerPassNope={canViewerPassNope}
        muted={muted}
        isOnline={isOnline}
        showEmoteBar={showEmoteBar}
        activeCallout={activeCallout}
        activeEmote={activeEmote}
        strings={strings}
        onCardClick={handleCardClick}
        onDrawClick={() => {
          playKittensSound('fuse_tick', muted);
          setSelectedCardIds([]);
          setComboMode(false);
          void submitAction({ action: 'draw_card' });
        }}
        onPlayNope={handlePlayNope}
        onPassNope={handlePassNope}
        onTriggerCombo={handleTriggerCombo}
        onClearSelection={() => {
          setSelectedCardIds([]);
          setComboMode(false);
        }}
        onToggleComboMode={() => {
          setComboMode((v) => {
            if (v) setSelectedCardIds([]);
            return !v;
          });
        }}
        onToggleSort={() => setSortMode((m) => (m === 'category' ? 'code' : 'category'))}
        onOpenDiscardInspector={() => setShowDiscardInspector(true)}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleRules={() => setShowRules((v) => !v)}
        onToggleEmotes={() => setShowEmoteBar((v) => !v)}
        onSendEmote={(emoteId) => {
          setShowEmoteBar(false);
          void submitAction({ action: 'send_emote', emoteId });
        }}
        onRequestLeave={() => setShowLeaveConfirm(true)}
      />

      <KittensModals
        state={gameState}
        locale={config.locale}
        myActorId={myActorId}
        myHand={sortedMyHand}
        strings={strings}
        showRules={showRules}
        showLeaveConfirm={showLeaveConfirm}
        showDiscardInspector={showDiscardInspector}
        targetPicker={targetPicker}
        tripleCodePicker={tripleCodePicker}
        fiveDiscardPicker={fiveDiscardPicker}
        rematchBusy={rematchBusy}
        verifiedResult={verifiedResult}
        pendingRematchRoom={pendingRematchRoom}
        onPlaceBomb={(insertIndex) => {
          playKittensSound('defuse_laser', muted);
          void submitAction({ action: 'place_bomb', insertIndex });
        }}
        onPlaceImploding={(insertIndex) => {
          playKittensSound('implosion_whoosh', muted);
          void submitAction({ action: 'place_imploding', insertIndex });
        }}
        onPlaceBury={(insertIndex) => {
          playKittensSound('card_flick', muted);
          void submitAction({ action: 'place_bury', insertIndex });
        }}
        onCommitAlterFuture={(orderedCardIds) => {
          playKittensSound('future_shimmer', muted);
          void submitAction({ action: 'commit_alter_future', orderedCardIds });
        }}
        onDismissPeek={() => void submitAction({ action: 'dismiss_peek' })}
        onGiveFavorCard={(cardId) => {
          playKittensSound('card_flick', muted);
          void submitAction({ action: 'give_favor_card', cardId });
        }}
        onSelectTarget={handleSelectTarget}
        onCancelTargetPicker={() => setTargetPicker(null)}
        onSelectTripleCode={handleSelectTripleCode}
        onCancelTripleCode={() => setTripleCodePicker(null)}
        onSelectFiveDiscard={handleSelectFiveDiscard}
        onCancelFiveDiscard={() => setFiveDiscardPicker(null)}
        onCloseDiscardInspector={() => setShowDiscardInspector(false)}
        onCloseRules={() => setShowRules(false)}
        onCancelLeave={() => setShowLeaveConfirm(false)}
        onConfirmLeave={handleConfirmLeave}
        onPlayAgain={() => void handlePlayAgain()}
        onBackToHub={handleConfirmLeave}
      />
      <RoomClosedNoticeBar notice={roomClosedNotice} onExit={handleConfirmLeave} />
    </div>
  );
}

export default KittensGameOverlay;
