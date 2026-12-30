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
import { verifyGunnyResult, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import { RoomClosedNoticeBar } from '../shared/RoomClosedNoticeBar';
import { formatRoomClosedNotice } from '../shared/roomPresenceGuard';
import {
  OnlineHttpError,
  buildBotTurnActions,
  extractGunnyRoomSnapshot,
  fetchGunnyRoomSnapshotDetail,
  postGunnyLeaveRoom,
  postGunnyOnlineActionSnapshot,
  postGunnyRematch,
  postGunnyStepAiSnapshot,
  subscribeGunnyRoomStream,
} from './gunnyAiAndOnline';
import { GUNNY_WEAPONS, getGunnyStrings } from './gunnyCatalog';
import { GunnyCanvas } from './GunnyCanvas';
import {
  advanceTurnQueue,
  applyGunnyAction,
  buildGunnyScoreReport,
  cloneGunnyState,
  createLocalGunnyGame,
  executeBossTurn,
} from './gunnyEngine';
import { GunnyHud } from './GunnyHud';
import { playGunnySound } from './gunnySoundFx';
import {
  GUNNY_WORLD,
  type GunnyAction,
  type GunnyGameState,
  type GunnyLaunchConfig,
  type GunnyScoreReport,
  type ItemId,
} from './gunnyTypes';
import './gunny.css';
import './gunnyBossHud.css';
import './gunnyResponsive.css';

export interface GunnyGameOverlayProps {
  config: GunnyLaunchConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: GunnyScoreReport) => void;
  onClose: () => void;
}

function initOverlayState(config: GunnyLaunchConfig): {
  state: GunnyGameState;
  isOnline: boolean;
  verifiedResult: unknown;
} {
  const snap = extractGunnyRoomSnapshot(config.initialState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      verifiedResult: snap.verifiedResult ?? null,
    };
  }
  return { state: createLocalGunnyGame(config), isOnline: false, verifiedResult: null };
}

function resolveLocalGunnyActorId(
  state: GunnyGameState,
  config: GunnyLaunchConfig,
): string | null {
  if (config.myPlayerId && state.actors.some((a) => a.id === config.myPlayerId)) {
    return config.myPlayerId;
  }
  const byName = state.actors.find(
    (a) => a.kind === 'player' && a.name === config.playerName,
  );
  if (byName) return byName.id;
  const human = state.actors.find((a) => a.kind === 'player');
  return human?.id ?? null;
}

export function GunnyGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: GunnyGameOverlayProps) {
  const strings = useMemo(() => getGunnyStrings(config.locale), [config.locale]);
  const initial = useMemo(() => initOverlayState(config), [config]);

  const [gameState, setGameState] = useState<GunnyGameState>(initial.state);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(config.roomCode);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [rematchPending, setRematchPending] = useState<boolean>(false);
  const [waitingRematch, setWaitingRematch] = useState<{
    roomId: string;
    roomCode?: string;
  } | null>(null);
  const [serverVerifiedResult, setServerVerifiedResult] = useState<unknown>(initial.verifiedResult);
  const [muted, setMuted] = useState<boolean>(false);
  const [overviewZoom, setOverviewZoom] = useState<boolean>(false);
  const [recenterSignal, setRecenterSignal] = useState<number>(0);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [roomClosedNotice, setRoomClosedNotice] = useState<string | null>(null);

  const activeConfig = useMemo<GunnyLaunchConfig>(
    () => ({
      ...config,
      roomId: activeRoomId,
      roomCode: activeRoomCode,
    }),
    [config, activeRoomId, activeRoomCode],
  );

  // Acquire shared arcade Web Audio lifecycle
  useEffect(() => acquireArcadeAudio(), []);

  // Strict local actor resolution (NEVER blindly fallback to actors[0])
  const myActorId = useMemo<string | null>(
    () => resolveLocalGunnyActorId(gameState, config),
    [gameState, config],
  );

  const myActor = useMemo(
    () => (myActorId ? gameState.actors.find((a) => a.id === myActorId) ?? null : null),
    [gameState.actors, myActorId],
  );
  const myWeapon = myActor ? GUNNY_WEAPONS[myActor.weaponId] : GUNNY_WEAPONS[config.weaponId];

  const [aimAngle, setAimAngle] = useState<number>(() =>
    Math.round((myWeapon.minAngle + myWeapon.maxAngle) / 2),
  );
  const [aimFacing, setAimFacing] = useState<-1 | 1>(() => myActor?.facing ?? 1);
  const [chargePower, setChargePower] = useState<number>(0);
  const [lastPower, setLastPower] = useState<number | null>(null);
  const [isCharging, setIsCharging] = useState<boolean>(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(GUNNY_WORLD.TURN_DURATION_SEC);
  const [isReplaying, setIsReplaying] = useState<boolean>(false);

  // Bumped when a machine turn got no answer, so the turn is requested again
  const [aiRetry, setAiRetry] = useState<number>(0);

  const chargePowerRef = useRef<number>(0);
  const chargeDirRef = useRef<1 | -1>(1);
  const emittedDedupeKeyRef = useRef<string | null>(null);
  const turnStartMsRef = useRef<number>(Date.now());
  const lastReplaySeqRef = useRef<number>(initial.state.lastShotReplay?.seq ?? 0);
  const matchIdRef = useRef<string>(initial.state.matchId);
  matchIdRef.current = gameState.matchId;

  const hasPendingReplay =
    (gameState.lastShotReplay?.seq ?? 0) > lastReplaySeqRef.current;
  const effectiveReplaying = isReplaying || hasPendingReplay;

  const isMyTurn =
    Boolean(myActorId) &&
    gameState.phase === 'playing' &&
    gameState.activeActorId === myActorId;

  const resetUiForNewMatch = useCallback(
    (nextState: GunnyGameState, nextVerifiedResult: unknown = null) => {
      const nextActorId = resolveLocalGunnyActorId(nextState, config);
      const nextActor = nextActorId
        ? nextState.actors.find((a) => a.id === nextActorId) ?? null
        : null;
      const nextWpn = nextActor
        ? GUNNY_WEAPONS[nextActor.weaponId]
        : GUNNY_WEAPONS[config.weaponId];

      setAimAngle(Math.round((nextWpn.minAngle + nextWpn.maxAngle) / 2));
      setAimFacing(nextActor?.facing ?? 1);
      setChargePower(0);
      chargePowerRef.current = 0;
      chargeDirRef.current = 1;
      setIsCharging(false);
      setLastPower(null);
      setShowLeaveConfirm(false);
      turnStartMsRef.current = Date.now();
      setTurnSecondsLeft(GUNNY_WORLD.TURN_DURATION_SEC);
      lastReplaySeqRef.current = nextState.lastShotReplay?.seq ?? 0;
      setIsReplaying(false);
      emittedDedupeKeyRef.current = null;
      setServerVerifiedResult(nextVerifiedResult);
      setRematchKey((k) => k + 1);
    },
    [config],
  );

  // Keep aim facing synced when moving or starting turn
  useEffect(() => {
    if (myActor) {
      setAimFacing(myActor.facing);
    }
  }, [myActor?.facing]);

  // Reset turn countdown whenever active turn changes
  useEffect(() => {
    turnStartMsRef.current = Date.now();
    setTurnSecondsLeft(GUNNY_WORLD.TURN_DURATION_SEC);
  }, [gameState.turnNumber, gameState.activeActorId]);

  // Track replay state whenever a new shot replay arrives
  useEffect(() => {
    const seq = gameState.lastShotReplay?.seq ?? 0;
    if (seq > lastReplaySeqRef.current) {
      lastReplaySeqRef.current = seq;
      setIsReplaying(true);
      if (gameState.lastShotReplay?.isPow) playGunnySound('pow', muted);
      else if (gameState.lastShotReplay?.isFly) playGunnySound('fly', muted);
      else if (gameState.lastShotReplay?.projectiles.length) playGunnySound('fire', muted);
      else if (
        gameState.lastShotReplay?.bossEvents?.length &&
        !gameState.lastShotReplay.bossEvents.some((ev) => Boolean(ev.sfxCue))
      ) {
        playGunnySound('boss_warn', muted);
      }
    }
  }, [gameState.lastShotReplay, muted]);

  // Subscribe to SSE room stream in Online mode (including `event: rematch` & waiting PvP rematch)
  useEffect(() => {
    if (!isOnline || !activeConfig.roomId) return;
    return subscribeGunnyRoomStream(activeConfig, {
      onState: (fresh, meta) => {
        if (meta?.roomCode) setActiveRoomCode(meta.roomCode);
        setWaitingRematch(null);
        if (fresh.matchId !== matchIdRef.current) {
          resetUiForNewMatch(fresh, meta?.verifiedResult ?? null);
          setGameState(fresh);
          return;
        }
        if (meta?.verifiedResult !== undefined) {
          setServerVerifiedResult(meta.verifiedResult);
        }
        setGameState((prev) => (fresh.version >= prev.version ? fresh : prev));
      },
      onWaitingRoom: (snap) => {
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
          nextSnap.gameState.phase !== 'finished' &&
          nextSnap.gameState.matchId !== matchIdRef.current
        ) {
          setActiveRoomId(payload.rematchRoomId);
          if (nextSnap.roomCode) setActiveRoomCode(nextSnap.roomCode);
          setWaitingRematch(null);
          resetUiForNewMatch(nextSnap.gameState, nextSnap.verifiedResult ?? null);
          setGameState(nextSnap.gameState);
        } else if (nextSnap.status === 'waiting') {
          setActiveRoomId(payload.rematchRoomId);
          if (nextSnap.roomCode) setActiveRoomCode(nextSnap.roomCode);
          setWaitingRematch({
            roomId: payload.rematchRoomId,
            roomCode: nextSnap.roomCode,
          });
        }
      },
      onRoomClosed: (reason) => {
        setIsOnline(false);
        setRoomClosedNotice(formatRoomClosedNotice(reason));
      },
    });
  }, [isOnline, activeConfig, resetUiForNewMatch]);

  // Dispatch player action (Online with HTTP 4xx resync - NEVER detach online on 4xx!)
  const submitAction = useCallback(
    async (action: GunnyAction) => {
      if (isOnline && activeConfig.roomId) {
        try {
          const snap = await postGunnyOnlineActionSnapshot(activeConfig, action);
          if (snap?.verifiedResult !== undefined) {
            setServerVerifiedResult(snap.verifiedResult);
          }
          if (snap?.gameState) {
            setGameState(snap.gameState);
            return;
          }
        } catch (err) {
          if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
            void fetchGunnyRoomSnapshotDetail(activeConfig)
              .then((fresh) => {
                if (fresh?.verifiedResult !== undefined) {
                  setServerVerifiedResult(fresh.verifiedResult);
                }
                if (fresh?.gameState) setGameState(fresh.gameState);
              })
              .catch(() => {});
            return;
          }
          // Network offline / 5xx fallback to local execution
          setIsOnline(false);
        }
      }
      if (!myActorId) return;
      setGameState((prev) => {
        const res = applyGunnyAction(prev, myActorId, action);
        return res.ok ? res.state : prev;
      });
    },
    [isOnline, activeConfig, myActorId],
  );

  // Power charging loop while user holds FIRE button or Spacebar
  useEffect(() => {
    if (!isCharging) return;
    let rafId = 0;
    let prevTs = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - prevTs) / 1000);
      prevTs = now;
      let next = chargePowerRef.current + chargeDirRef.current * dt * 62;
      if (next >= 100) {
        next = 100;
        chargeDirRef.current = -1;
      } else if (next <= 0) {
        next = 0;
        chargeDirRef.current = 1;
      }
      chargePowerRef.current = next;
      setChargePower(next);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isCharging]);

  // Turn countdown timer (auto-skips on timeout during player's turn)
  useEffect(() => {
    if (gameState.phase !== 'playing' || effectiveReplaying) return;
    const id = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - turnStartMsRef.current) / 1000);
      const rem = Math.max(0, GUNNY_WORLD.TURN_DURATION_SEC - elapsed);
      setTurnSecondsLeft(rem);
      if (rem === 0 && isMyTurn && !isCharging) {
        void submitAction({ type: 'skip' });
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [gameState.phase, effectiveReplaying, isMyTurn, isCharging, submitAction]);

  // Autonomous Bot AI & Boss Raid Turn Loop
  useEffect(() => {
    if (gameState.phase !== 'playing' || effectiveReplaying) return;
    const active = gameState.actors.find((a) => a.id === gameState.activeActorId && a.alive);
    if (!active) return;
    // The server also gives minions their own turns; skipping them here freezes the match
    if (active.kind === 'player') return;

    let cancelled = false;
    const retryIfStillWaiting = () => {
      if (!cancelled) setAiRetry((n) => n + 1);
    };
    const timer = window.setTimeout(() => {
      if (isOnline && activeConfig.roomId) {
        void postGunnyStepAiSnapshot(activeConfig)
          .then((snap) => {
            if (snap?.verifiedResult !== undefined) {
              setServerVerifiedResult(snap.verifiedResult);
            }
            if (snap?.gameState) setGameState(snap.gameState);
            retryIfStillWaiting();
          })
          .catch((err) => {
            if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
              void fetchGunnyRoomSnapshotDetail(activeConfig)
                .then((fresh) => {
                  if (fresh?.verifiedResult !== undefined) {
                    setServerVerifiedResult(fresh.verifiedResult);
                  }
                  if (fresh?.gameState) setGameState(fresh.gameState);
                })
                .catch(() => {})
                .finally(retryIfStillWaiting);
              return;
            }
            setIsOnline(false);
          });
        return;
      }

      setGameState((prev) => {
        const cur = prev.actors.find((a) => a.id === prev.activeActorId && a.alive);
        if (!cur) return prev;
        if (cur.kind === 'boss') {
          return executeBossTurn(prev, cur.id);
        }
        if (cur.kind === 'bot') {
          const actions = buildBotTurnActions(prev, cur.id);
          let st = prev;
          for (const act of actions) {
            const r = applyGunnyAction(st, cur.id, act);
            if (r.ok) st = r.state;
          }
          return st;
        }
        if (cur.kind === 'minion') {
          // Lost the server mid minion turn: the local engine moves minions with their boss
          const next = cloneGunnyState(prev);
          advanceTurnQueue(next);
          next.version += 1;
          return next;
        }
        return prev;
      });
    }, aiRetry > 0 ? 1500 : 780);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    gameState.phase,
    gameState.activeActorId,
    gameState.turnNumber,
    effectiveReplaying,
    isOnline,
    activeConfig,
    aiRetry,
  ]);

  // Match finish deterministic verification & score emission (gated on !effectiveReplaying!)
  const verifiedResult = useMemo<GameResultEnvelope | null>(() => {
    if (gameState.phase !== 'finished') return null;
    return verifyGunnyResult(gameState, {
      localActorId: myActorId,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [gameState, myActorId, isOnline, rematchKey, serverVerifiedResult]);

  const scoreReport = useMemo<GunnyScoreReport | null>(() => {
    if (gameState.phase !== 'finished' || !verifiedResult) return null;
    return buildGunnyScoreReport(gameState, myActorId, verifiedResult);
  }, [gameState, myActorId, verifiedResult]);

  useEffect(() => {
    if (!scoreReport || !verifiedResult || effectiveReplaying) return;
    if (emittedDedupeKeyRef.current === verifiedResult.dedupeKey) return;
    emittedDedupeKeyRef.current = verifiedResult.dedupeKey;
    if (verifiedResult.isDraw) playGunnySound('draw', muted);
    else playGunnySound(scoreReport.won ? 'victory' : 'defeat', muted);
    onScoreUpdated?.(scoreReport);
  }, [scoreReport, verifiedResult, effectiveReplaying, muted, onScoreUpdated]);

  const handleConfirmLeave = useCallback(() => {
    if (isOnline && activeConfig.roomId) {
      void postGunnyLeaveRoom(activeConfig);
    }
    onClose();
  }, [isOnline, activeConfig, onClose]);

  // Android Hardware Back interception
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (gameState.phase === 'finished' || waitingRematch) {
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
  }, [backHandlerRef, gameState.phase, waitingRematch, showLeaveConfirm, handleConfirmLeave]);

  const handleMoveStep = useCallback(
    (dir: -1 | 1) => {
      setAimFacing(dir);
      playGunnySound('move_tick', muted);
      void submitAction({ type: 'move', direction: dir, steps: 4 });
    },
    [muted, submitAction],
  );

  const handleAdjustAngle = useCallback(
    (delta: number) => {
      setAimAngle((prev) =>
        Math.max(myWeapon.minAngle, Math.min(myWeapon.maxAngle, prev + delta)),
      );
    },
    [myWeapon.minAngle, myWeapon.maxAngle],
  );

  const handleUseItem = useCallback(
    (itemId: ItemId) => {
      if (itemId === 'heal') playGunnySound('heal', muted);
      else if (itemId === 'vane') playGunnySound('vane', muted);
      else if (itemId === 'frost') playGunnySound('frost', muted);
      else playGunnySound('item', muted);
      void submitAction({ type: 'use_item', itemId });
    },
    [muted, submitAction],
  );

  const handleTogglePow = useCallback(() => {
    playGunnySound('pow', muted);
    void submitAction({ type: 'toggle_pow' });
  }, [muted, submitAction]);

  const handleStartCharge = useCallback(() => {
    chargePowerRef.current = 4;
    chargeDirRef.current = 1;
    setChargePower(4);
    setIsCharging(true);
  }, []);

  const handleReleaseFire = useCallback(() => {
    setIsCharging(false);
    const power = Math.max(8, Math.round(chargePowerRef.current));
    setLastPower(power);
    setChargePower(0);
    chargePowerRef.current = 0;
    const secsUsed = Math.round((Date.now() - turnStartMsRef.current) / 1000);
    void submitAction({
      type: 'fire',
      angle: aimAngle,
      power,
      facing: aimFacing,
      turnSecondsUsed: secsUsed,
    });
  }, [aimAngle, aimFacing, submitAction]);

  // Desktop preview keyboard support (Arrow keys + Spacebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isMyTurn || effectiveReplaying || gameState.phase !== 'playing') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleMoveStep(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleMoveStep(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleAdjustAngle(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleAdjustAngle(-1);
      } else if (e.code === 'Space' && !isCharging) {
        e.preventDefault();
        handleStartCharge();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && isCharging) {
        e.preventDefault();
        handleReleaseFire();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    isMyTurn,
    effectiveReplaying,
    gameState.phase,
    isCharging,
    handleMoveStep,
    handleAdjustAngle,
    handleStartCharge,
    handleReleaseFire,
  ]);

  const handleRematch = useCallback(async () => {
    if (rematchPending) return;
    if (isOnline && activeConfig.roomId) {
      setRematchPending(true);
      try {
        const res = await postGunnyRematch(activeConfig);
        if (res?.rematchRoomId) {
          setActiveRoomId(res.rematchRoomId);
          if (res.room.roomCode) setActiveRoomCode(res.room.roomCode);
          if (res.room.status === 'waiting' || !res.room.gameState) {
            setWaitingRematch({
              roomId: res.rematchRoomId,
              roomCode: res.room.roomCode,
            });
            setShowLeaveConfirm(false);
            setIsReplaying(false);
            setServerVerifiedResult(null);
            emittedDedupeKeyRef.current = null;
            lastReplaySeqRef.current = 0;
            setRematchKey((k) => k + 1);
            return;
          }
          setWaitingRematch(null);
          resetUiForNewMatch(res.room.gameState, res.room.verifiedResult ?? null);
          setGameState(res.room.gameState);
          return;
        }
      } catch (err) {
        if (err instanceof OnlineHttpError && err.status >= 400 && err.status < 500) {
          void fetchGunnyRoomSnapshotDetail(activeConfig)
            .then((fresh) => {
              if (fresh?.verifiedResult !== undefined) {
                setServerVerifiedResult(fresh.verifiedResult);
              }
              if (fresh?.gameState) setGameState(fresh.gameState);
            })
            .catch(() => {});
          return;
        }
        setIsOnline(false);
      } finally {
        setRematchPending(false);
      }
    }

    const freshLocal = createLocalGunnyGame(config);
    setIsOnline(false);
    setActiveRoomId(undefined);
    setActiveRoomCode(undefined);
    setWaitingRematch(null);
    resetUiForNewMatch(freshLocal, null);
    setGameState(freshLocal);
  }, [rematchPending, isOnline, activeConfig, config, resetUiForNewMatch]);

  const rootStyle = {
    '--gn-safe-top': `${safeAreaTop}px`,
    '--gn-safe-bottom': `${safeAreaBottom}px`,
  } as CSSProperties;

  const canvasPaused =
    (gameState.phase === 'finished' && !effectiveReplaying) || Boolean(waitingRematch);

  return (
    <div
      className={`gunny-overlay gunny-overlay--${config.theme}${
        containerMode === 'contained' ? ' gunny-overlay--contained' : ''
      }`}
      style={rootStyle}
      data-testid="gunny-game-overlay"
    >
      <div className="gunny-stage-wrap">
        <GunnyCanvas
          state={gameState}
          myActorId={myActorId}
          aimAngle={aimAngle}
          aimFacing={aimFacing}
          chargePower={chargePower}
          isCharging={isCharging}
          overviewZoom={overviewZoom}
          recenterSignal={recenterSignal}
          rematchKey={rematchKey}
          paused={canvasPaused}
          strings={strings}
          onReplayImpact={(info) => {
            if (info.hasPitKo) playGunnySound('pit_ko', muted);
            else if (info.isCrit) playGunnySound('crit', muted);
            else if (info.isFrost) playGunnySound('frost', muted);
            else playGunnySound('explosion', muted);
          }}
          onBossSfx={(cue) => playGunnySound(cue, muted)}
          onReplayComplete={() => setIsReplaying(false)}
        />
      </div>

      <GunnyHud
        state={gameState}
        myActor={myActor}
        isMyTurn={isMyTurn}
        isReplaying={effectiveReplaying}
        turnSecondsLeft={turnSecondsLeft}
        aimAngle={aimAngle}
        aimFacing={aimFacing}
        chargePower={chargePower}
        lastPower={lastPower}
        isCharging={isCharging}
        muted={muted}
        overviewZoom={overviewZoom}
        locale={config.locale}
        strings={strings}
        showLeaveConfirm={showLeaveConfirm}
        scoreReport={scoreReport}
        verifiedResult={verifiedResult}
        rematchPending={rematchPending}
        waitingRematch={waitingRematch}
        onMoveStep={handleMoveStep}
        onAdjustAngle={handleAdjustAngle}
        onUseItem={handleUseItem}
        onTogglePow={handleTogglePow}
        onStartCharge={handleStartCharge}
        onReleaseFire={handleReleaseFire}
        onSkipTurn={() => {
          void submitAction({ type: 'skip' });
        }}
        onToggleMute={() => setMuted((prev) => !prev)}
        onToggleZoom={() => setOverviewZoom((prev) => !prev)}
        onRecenter={() => setRecenterSignal((s) => s + 1)}
        onRequestLeave={() => setShowLeaveConfirm(true)}
        onCancelLeave={() => setShowLeaveConfirm(false)}
        onConfirmLeave={handleConfirmLeave}
        onRematch={() => {
          void handleRematch();
        }}
      />
      <RoomClosedNoticeBar notice={roomClosedNotice} onExit={handleConfirmLeave} />
    </div>
  );
}

export default GunnyGameOverlay;
