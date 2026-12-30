import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  OnlineHttpError,
  computeBotAction,
  fetchOnlineRoomSnapshot,
  getNeededActorIdForBotStep,
  postOnlineRematch,
  postOnlineRoomActionSnapshot,
  postOnlineStepAiSnapshot,
  subscribeOnlineRoomStream,
  type MonopolyRoomSnapshot,
  type MonopolyStreamStateMeta,
} from './MonopolyAiAndOnline';
import { applyMonopolyAction } from './MonopolyEngine';
import type { PacingTimings } from './monopolyPacing';
import type { ActionPayload, MonopolyGameState, MonopolyLaunchConfig } from './monopolyTypes';

const NON_HOST_STEP_AI_FALLBACK_MS = 3_500;

export interface UseMonopolyOnlineSyncParams {
  config: MonopolyLaunchConfig;
  activeConfig: MonopolyLaunchConfig;
  gameState: MonopolyGameState;
  setGameState: React.Dispatch<React.SetStateAction<MonopolyGameState>>;
  isOnline: boolean;
  setIsOnline: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveRoomId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setActiveRoomCode: React.Dispatch<React.SetStateAction<string | undefined>>;
  setWaitingRematch: React.Dispatch<
    React.SetStateAction<{ roomId: string; roomCode?: string } | null>
  >;
  setRematchKey: React.Dispatch<React.SetStateAction<number>>;
  setServerVerifiedResult: React.Dispatch<React.SetStateAction<unknown>>;
  initialMyActorId: string | null;
  initialHostPlayerId: string | null;
  timings: PacingTimings;
  isRollingDice: boolean;
  isSequenceLocked: boolean;
  isCardRouletting: boolean;
  cardRevealEnteredAtMs: number;
  triggerDiceSpin: () => void;
  resetOverlayUiForMatch: (nextState: MonopolyGameState, nextVerifiedResult?: unknown) => void;
  createOfflineFallbackGame: () => MonopolyGameState;
}

export function useMonopolyOnlineSync(params: UseMonopolyOnlineSyncParams) {
  const {
    activeConfig,
    gameState,
    setGameState,
    isOnline,
    setIsOnline,
    setActiveRoomId,
    setActiveRoomCode,
    setWaitingRematch,
    setRematchKey,
    setServerVerifiedResult,
    initialMyActorId,
    initialHostPlayerId,
    timings,
    isRollingDice,
    isSequenceLocked,
    isCardRouletting,
    cardRevealEnteredAtMs,
    triggerDiceSpin,
    resetOverlayUiForMatch,
    createOfflineFallbackGame,
  } = params;

  const [myActorId, setMyActorId] = useState<string | null>(initialMyActorId);
  const [hostPlayerId, setHostPlayerId] = useState<string | null>(initialHostPlayerId);
  const [connectionState, setConnectionState] = useState<'connected' | 'reconnecting'>('connected');
  const [roomClosedReason, setRoomClosedReason] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [rematchPending, setRematchPending] = useState(false);

  const gameStateRef = useRef<MonopolyGameState>(gameState);
  gameStateRef.current = gameState;
  const gameIdRef = useRef<string>(gameState.gameId);
  gameIdRef.current = gameState.gameId;
  const stepAiInFlightRef = useRef<boolean>(false);
  const reclaimAttemptedVerRef = useRef<number>(-1);
  const timingsRef = useRef<PacingTimings>(timings);
  timingsRef.current = timings;

  useEffect(() => {
    setMyActorId(initialMyActorId);
    setHostPlayerId(initialHostPlayerId);
    setConnectionState('connected');
    setRoomClosedReason(null);
    setBusyAction(false);
    setRematchPending(false);
    reclaimAttemptedVerRef.current = -1;
  }, [initialMyActorId, initialHostPlayerId, activeConfig.roomId]);

  const applyMeta = useCallback(
    (meta?: MonopolyStreamStateMeta | MonopolyRoomSnapshot | null) => {
      if (!meta) return;
      if (meta.roomCode) setActiveRoomCode(meta.roomCode);
      if (meta.myActorId) setMyActorId(meta.myActorId);
      if (meta.hostPlayerId) setHostPlayerId(meta.hostPlayerId);
      if (meta.verifiedResult !== undefined) {
        setServerVerifiedResult(meta.verifiedResult);
      }
    },
    [setActiveRoomCode, setServerVerifiedResult],
  );

  // Strict monotonic version gate on EVERY state write (SSE + HTTP action + step-ai + resync)
  const applyAuthoritativeState = useCallback(
    (next: MonopolyGameState, meta?: MonopolyStreamStateMeta | MonopolyRoomSnapshot | null) => {
      applyMeta(meta);
      setWaitingRematch(null);
      setConnectionState('connected');

      if (next.gameId !== gameIdRef.current) {
        resetOverlayUiForMatch(next, meta?.verifiedResult ?? null);
        setRematchKey((k) => k + 1);
        setGameState(next);
        return;
      }

      setGameState((prev) => {
        if (next.gameId !== prev.gameId) return next;
        // Strict monotonic guard: drop stale (<) AND equal (===) versions to stop re-render churn!
        if (next.version <= prev.version) return prev;
        return next;
      });
    },
    [applyMeta, resetOverlayUiForMatch, setGameState, setRematchKey, setWaitingRematch],
  );

  // Resolve localPlayerId cleanly: authoritative myActorId first, NEVER Seat 0 in online multiplayer!
  const localPlayerId = useMemo<string | null>(() => {
    if (myActorId) {
      const byActor = gameState.players.find(
        (p) => p.id === myActorId || (p.playerId && p.playerId === myActorId),
      );
      if (byActor) return byActor.id;
    }
    const byId = gameState.players.find(
      (p) => p.id === activeConfig.playerId || (p.playerId && p.playerId === activeConfig.playerId),
    );
    if (byId) return byId.id;
    const byTypeAndName = gameState.players.find(
      (p) =>
        p.playerType === activeConfig.playerType && p.displayName === activeConfig.playerName,
    );
    if (byTypeAndName) return byTypeAndName.id;
    // Only fall back to first non-bot in offline or solo_ai (NEVER grab Seat 0 in online multiplayer!)
    if (!isOnline || gameState.mode === 'solo_ai') {
      const nonBot = gameState.players.find((p) => p.playerType !== 'bot');
      return nonBot?.id ?? null;
    }
    return null;
  }, [
    myActorId,
    gameState.players,
    gameState.mode,
    isOnline,
    activeConfig.playerId,
    activeConfig.playerType,
    activeConfig.playerName,
  ]);

  const localPlayer = useMemo(
    () => (localPlayerId ? gameState.players.find((p) => p.id === localPlayerId) ?? null : null),
    [gameState.players, localPlayerId],
  );
  const isLocalBotTakeover = Boolean(isOnline && localPlayer?.isBotTakeover);

  const isOnlineHost = useMemo(() => {
    if (!isOnline) return true;
    if (gameState.mode === 'solo_ai') return true;
    if (hostPlayerId && localPlayerId) return hostPlayerId === localPlayerId;
    const firstHuman = gameState.players.find((p) => p.playerType !== 'bot');
    return Boolean(localPlayerId && firstHuman && firstHuman.id === localPlayerId);
  }, [isOnline, gameState.mode, gameState.players, hostPlayerId, localPlayerId]);

  const triggerManualResync = useCallback(async () => {
    if (!isOnline || !activeConfig.roomId) return;
    try {
      const fresh = await fetchOnlineRoomSnapshot(activeConfig);
      if (fresh?.gameState) {
        applyAuthoritativeState(fresh.gameState, fresh);
      } else if (fresh) {
        applyMeta(fresh);
      }
    } catch (err) {
      if (err instanceof OnlineHttpError && (err.status === 404 || err.status === 410)) {
        setRoomClosedReason('room_not_found');
        return;
      }
      setConnectionState('reconnecting');
    }
  }, [isOnline, activeConfig, applyAuthoritativeState, applyMeta]);

  // If viewer's seat ever shows isBotTakeover=true, immediately trigger GET room resync to reclaim human control!
  useEffect(() => {
    if (!isOnline || !activeConfig.roomId || !isLocalBotTakeover) return;
    if (reclaimAttemptedVerRef.current === gameState.version) return;
    reclaimAttemptedVerRef.current = gameState.version;
    void triggerManualResync();
  }, [isOnline, activeConfig.roomId, isLocalBotTakeover, gameState.version, triggerManualResync]);

  // Online SSE stream subscription with auto-reconnect, visibility resync, 404 & room_closed handling
  useEffect(() => {
    if (!isOnline || !activeConfig.roomId || roomClosedReason) return;
    return subscribeOnlineRoomStream(activeConfig, {
      onState: (next, meta) => {
        applyAuthoritativeState(next, meta);
      },
      onWaitingRoom: (snap) => {
        applyMeta(snap);
        setConnectionState('connected');
        setWaitingRematch({
          roomId: snap.roomId ?? activeConfig.roomId ?? '',
          roomCode: snap.roomCode ?? activeConfig.roomCode,
        });
      },
      onRematch: (payload) => {
        if (!payload.rematchRoomId) return;
        const nextSnap = payload.room;
        if (
          nextSnap.status === 'playing' &&
          nextSnap.gameState &&
          nextSnap.gameState.phase !== 'game_over' &&
          nextSnap.gameState.gameId !== gameIdRef.current
        ) {
          setActiveRoomId(payload.rematchRoomId);
          applyMeta(nextSnap);
          setWaitingRematch(null);
          resetOverlayUiForMatch(nextSnap.gameState, nextSnap.verifiedResult ?? null);
          setRematchKey((k) => k + 1);
          setGameState(nextSnap.gameState);
        } else if (nextSnap.status === 'waiting') {
          setActiveRoomId(payload.rematchRoomId);
          applyMeta(nextSnap);
          setWaitingRematch({
            roomId: payload.rematchRoomId,
            roomCode: nextSnap.roomCode,
          });
        }
      },
      onRoomClosed: (reason) => {
        setRoomClosedReason(reason || 'closed');
      },
      onConnectionStateChange: (st) => {
        setConnectionState(st);
      },
    });
  }, [
    isOnline,
    activeConfig,
    roomClosedReason,
    applyAuthoritativeState,
    applyMeta,
    resetOverlayUiForMatch,
    setActiveRoomId,
    setGameState,
    setRematchKey,
    setWaitingRematch,
  ]);

  const dispatchAction = useCallback(
    async (action: ActionPayload) => {
      if (busyAction || roomClosedReason) return;
      if (
        action.type === 'roll_dice' ||
        action.type === 'roll_jail_doubles' ||
        action.type === 'roll_utility_dice'
      ) {
        triggerDiceSpin();
      }

      if (isOnline && activeConfig.roomId) {
        setBusyAction(true);
        try {
          const snap = await postOnlineRoomActionSnapshot(activeConfig, action);
          if (snap?.gameState) {
            applyAuthoritativeState(snap.gameState, snap);
            return;
          }
          if (snap) applyMeta(snap);
          return;
        } catch (err) {
          if (err instanceof OnlineHttpError && (err.status === 404 || err.status === 410)) {
            setRoomClosedReason('room_not_found');
            return;
          }
          if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
            void triggerManualResync();
            return;
          }
          // NEVER detach live online match to offline mode on transient 5xx/network errors!
          setConnectionState('reconnecting');
          void triggerManualResync();
          return;
        } finally {
          setBusyAction(false);
        }
      }

      if (!localPlayerId) return;
      setGameState((prev) => {
        const res = applyMonopolyAction(prev, localPlayerId, action);
        return res.ok ? res.state : prev;
      });
    },
    [
      busyAction,
      roomClosedReason,
      isOnline,
      activeConfig,
      localPlayerId,
      triggerDiceSpin,
      applyAuthoritativeState,
      applyMeta,
      triggerManualResync,
      setGameState,
    ],
  );

  // Deduplicated Bot AI turn runner:
  // Host triggers at normal pacing with in-flight lock; non-host fires a 3.5s backup if no update arrives!
  const pendingBotId = getNeededActorIdForBotStep(gameState);
  const botKey = `${gameState.gameId}:${gameState.version}:${gameState.phase}:${pendingBotId ?? ''}`;

  useEffect(() => {
    if (
      !pendingBotId ||
      roomClosedReason ||
      gameState.phase === 'game_over' ||
      isRollingDice ||
      isSequenceLocked ||
      isCardRouletting
    ) {
      return;
    }

    const t = timingsRef.current;
    let delayMs = t.botNormalDelayMs;
    if (gameState.phase === 'card_reveal') {
      const elapsed = Math.max(0, performance.now() - cardRevealEnteredAtMs);
      delayMs = Math.max(t.botCardPostRevealMs, t.botCardRevealMinMs - elapsed);
    } else if (
      gameState.phase === 'auction' ||
      gameState.phase === 'upgrade_decision' ||
      gameState.phase === 'jail_entry_confirm' ||
      gameState.phase === 'jail_decision' ||
      gameState.phase === 'tax_choice' ||
      gameState.phase === 'utility_card_roll'
    ) {
      delayMs = t.botConfirmDelayMs;
    }
    if (isOnline && !isOnlineHost) {
      delayMs += NON_HOST_STEP_AI_FALLBACK_MS;
    }

    const timer = window.setTimeout(() => {
      if (isOnline && activeConfig.roomId) {
        if (stepAiInFlightRef.current) return;
        stepAiInFlightRef.current = true;
        void postOnlineStepAiSnapshot(activeConfig)
          .then((snap) => {
            if (snap?.gameState) {
              applyAuthoritativeState(snap.gameState, snap);
            } else if (snap) {
              applyMeta(snap);
            }
          })
          .catch((err) => {
            if (err instanceof OnlineHttpError && (err.status === 404 || err.status === 410)) {
              setRoomClosedReason('room_not_found');
              return;
            }
            if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
              void triggerManualResync();
              return;
            }
            // NEVER flip live online match to offline on transient network errors!
            setConnectionState('reconnecting');
            void triggerManualResync();
          })
          .finally(() => {
            stepAiInFlightRef.current = false;
          });
        return;
      }

      const botAction = computeBotAction(gameStateRef.current, pendingBotId);
      if (!botAction) return;
      if (
        botAction.type === 'roll_dice' ||
        botAction.type === 'roll_jail_doubles' ||
        botAction.type === 'roll_utility_dice'
      ) {
        triggerDiceSpin();
      }
      setGameState((prev) => {
        const res = applyMonopolyAction(prev, pendingBotId, botAction);
        return res.ok ? res.state : prev;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    botKey,
    pendingBotId,
    roomClosedReason,
    gameState.phase,
    isOnline,
    isOnlineHost,
    activeConfig,
    isRollingDice,
    isSequenceLocked,
    isCardRouletting,
    cardRevealEnteredAtMs,
    applyAuthoritativeState,
    applyMeta,
    triggerManualResync,
    triggerDiceSpin,
    setGameState,
  ]);

  const handlePlayAgain = useCallback(async () => {
    if (rematchPending) return;
    if (isOnline && activeConfig.roomId && !roomClosedReason) {
      setRematchPending(true);
      try {
        const res = await postOnlineRematch(activeConfig);
        if (res?.rematchRoomId) {
          setActiveRoomId(res.rematchRoomId);
          applyMeta(res.room);
          if (res.room.status === 'waiting' || !res.room.gameState) {
            setWaitingRematch({
              roomId: res.rematchRoomId,
              roomCode: res.room.roomCode,
            });
            resetOverlayUiForMatch(gameStateRef.current, null);
            setRematchKey((k) => k + 1);
            return;
          }
          setWaitingRematch(null);
          resetOverlayUiForMatch(res.room.gameState, res.room.verifiedResult ?? null);
          setRematchKey((k) => k + 1);
          setGameState(res.room.gameState);
          return;
        }
      } catch (err) {
        if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
          void triggerManualResync();
          return;
        }
        // Match is already over (game_over); if server is offline during Play Again,
        // fall through cleanly to start a fresh local Match 2!
      } finally {
        setRematchPending(false);
      }
    }

    const freshState = createOfflineFallbackGame();
    setIsOnline(false);
    setActiveRoomId(undefined);
    setActiveRoomCode(undefined);
    setWaitingRematch(null);
    setRoomClosedReason(null);
    resetOverlayUiForMatch(freshState, null);
    setRematchKey((k) => k + 1);
    setGameState(freshState);
  }, [
    rematchPending,
    isOnline,
    activeConfig,
    roomClosedReason,
    setActiveRoomId,
    setActiveRoomCode,
    setIsOnline,
    setWaitingRematch,
    setRematchKey,
    setGameState,
    applyMeta,
    resetOverlayUiForMatch,
    triggerManualResync,
    createOfflineFallbackGame,
  ]);

  return {
    localPlayerId,
    localPlayer,
    isLocalBotTakeover,
    connectionState,
    roomClosedReason,
    busyAction,
    rematchPending,
    dispatchAction,
    handlePlayAgain,
    triggerManualResync,
  };
}
