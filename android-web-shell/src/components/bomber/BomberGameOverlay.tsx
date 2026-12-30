import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from 'react';
import { acquireArcadeAudio, isDocumentHidden } from '../../lib/arcadeAudio';
import { formatRoomClosedNotice } from '../shared/roomPresenceGuard';
import {
  verifyBomberResult,
  type GameResultEnvelope,
} from '../../lib/gameResultVerifier';
import type {
  BomberOverlayConfig,
  BomberOverlayScoreReport,
} from '../../shell/useMinigameOverlayState';
import { playBomberSound } from './bomberAudio';
import {
  advanceKonamiBuffer,
  BOMBER_EASTER_EGG_BY_ID,
  isStage11Unlocked,
  readBomberEggProgress,
  readBomberMuted,
  recordStageClear,
  RED_BOMB_WARNINGS_VI,
  writeBomberMuted,
  type BomberEggProgress,
} from './bomberEasterEggs';
import {
  buildBomberScoreReport,
  createLocalBomberMatch,
  stepBomberMatch,
  toVerifiableBomberState,
  triggerDontPressRed,
  triggerKonamiGold,
} from './bomberEngine';
import {
  BomberBossBar,
  BomberTopBar,
  BomberTouchControls,
  buildBomberHudKey,
  dispatchBomberFxAudio,
} from './BomberHudControls';
import {
  BomberCodexDrawer,
  BomberLeaveModal,
  BomberPauseModal,
  BomberResultModal,
} from './BomberModals';
import {
  completeBomberRun,
  normalizeServerBomberSnapshot,
  postBomberLeaveRoom,
  postBomberOnlineAction,
  postBomberRematch,
  startBomberRun,
  subscribeBomberRoomStream,
} from './bomberOnlineClient';
import {
  createBomberVisualFxState,
  ingestBomberFxEvents,
  renderBomberFrame,
} from './bomberRenderer';
import { BomberSnapshotSmoother } from './bomberSnapshotSmoother';
import { preloadBomberSprites } from './bomberSpriteAtlas';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  type BomberDirection,
  type BomberEasterEggId,
  type BomberGameState,
  type BomberInputState,
} from './bomberTypes';
import './BomberGameOverlay.css';
import './bomberResponsive.css';

export interface BomberGameOverlayProps {
  config: BomberOverlayConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: BomberOverlayScoreReport) => void;
  onClose: () => void;
}

interface EggToastState {
  id: BomberEasterEggId;
  title: string;
  subtitle: string;
  accentHex: string;
}

function isTerminalPhase(phase: BomberGameState['phase']): boolean {
  return phase === 'victory' || phase === 'defeat' || phase === 'draw' || phase === 'finished';
}

function initMatchState(config: BomberOverlayConfig): {
  state: BomberGameState;
  isOnline: boolean;
  serverVerified: GameResultEnvelope | null;
} {
  const snap = normalizeServerBomberSnapshot(config.initialState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      serverVerified: snap.verifiedResult ?? null,
    };
  }
  return {
    state: createLocalBomberMatch(config),
    isOnline: Boolean(config.roomId && config.mode === 'online_pvp'),
    serverVerified: null,
  };
}

function resolveLocalActorId(state: BomberGameState, config: BomberOverlayConfig): string {
  if (config.myPlayerId && state.players.some((p) => p.id === config.myPlayerId)) {
    return config.myPlayerId;
  }
  if (config.playerId && state.players.some((p) => p.id === config.playerId)) {
    return config.playerId;
  }
  const human = state.players.find((p) => !p.isBot);
  return human?.id ?? state.players[0]?.id ?? 'bomber-self';
}

export function BomberGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: BomberGameOverlayProps) {
  const initial = useMemo(() => initMatchState(config), [config]);

  const [activeStage, setActiveStage] = useState<number>(config.stage || 1);
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | undefined>(config.roomCode);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [rematchPending, setRematchPending] = useState<boolean>(false);
  const [serverVerifiedResult, setServerVerifiedResult] = useState<GameResultEnvelope | null>(
    initial.serverVerified,
  );
  const [muted, setMuted] = useState<boolean>(() => readBomberMuted());
  const [codexOpen, setCodexOpen] = useState<boolean>(false);
  const [pauseOpen, setPauseOpen] = useState<boolean>(false);
  const [leaveOpen, setLeaveOpen] = useState<boolean>(false);
  const [eggProgress, setEggProgress] = useState<BomberEggProgress>(() => readBomberEggProgress());
  const [eggToast, setEggToast] = useState<EggToastState | null>(null);
  const [redBombTaps, setRedBombTaps] = useState<number>(0);
  const [redBombBanner, setRedBombBanner] = useState<string | null>(null);
  const [roomClosedBanner, setRoomClosedBanner] = useState<string | null>(null);
  const [hudTick, setHudTick] = useState<number>(0);

  const activeConfig = useMemo<BomberOverlayConfig>(
    () => ({ ...config, stage: activeStage, roomId: activeRoomId, roomCode: activeRoomCode }),
    [config, activeStage, activeRoomId, activeRoomCode],
  );

  const stateRef = useRef<BomberGameState>(initial.state);
  const visualRef = useRef(createBomberVisualFxState());
  const smootherRef = useRef(new BomberSnapshotSmoother());
  const smoothedStateRef = useRef<BomberGameState | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heldDirRef = useRef<BomberDirection | null>(null);
  const pendingRef = useRef({ plant: false, throwBomb: false, detonate: false });
  const konamiBufferRef = useRef<string[]>([]);
  const lastAudioSeqRef = useRef<number>(initial.state.eventSeq);
  const emittedDedupeKeyRef = useRef<string | null>(null);
  const runIdRef = useRef<string | null>(null);
  const runCompletedRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  const gameState = stateRef.current;
  const localActorId = resolveLocalActorId(gameState, activeConfig);
  const localPlayer = gameState.players.find((p) => p.id === localActorId) ?? gameState.players[0];
  const activeBoss = gameState.enemies.find((e) => e.alive && e.isBoss) ?? null;

  useEffect(() => acquireArcadeAudio(), []);
  useEffect(() => {
    preloadBomberSprites(gameState.mapId);
  }, [gameState.mapId]);

  const showEggToast = useCallback((eggId: BomberEasterEggId, customSubtitle?: string) => {
    const spec = BOMBER_EASTER_EGG_BY_ID[eggId];
    if (!spec) return;
    setEggProgress(readBomberEggProgress());
    setEggToast({
      id: eggId,
      title: `${spec.code} | ${spec.titleVi}`,
      subtitle: customSubtitle ?? spec.effectVi,
      accentHex: spec.accentHex,
    });
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => setEggToast(null), 4200);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOnline || (activeConfig.mode !== 'campaign' && activeConfig.mode !== 'survival')) {
      runIdRef.current = null;
      return;
    }
    let cancelled = false;
    runCompletedRef.current = false;
    void startBomberRun(activeConfig).then((res) => {
      if (!cancelled && res?.runId) runIdRef.current = res.runId;
    });
    return () => {
      cancelled = true;
    };
  }, [activeConfig, isOnline, rematchKey]);

  const flushEngineFx = useCallback(
    (st: BomberGameState) => {
      lastAudioSeqRef.current = dispatchBomberFxAudio(
        st,
        lastAudioSeqRef.current,
        muted,
        showEggToast,
      );
    },
    [muted, showEggToast],
  );

  const resetLocalMatch = useCallback(
    (nextStageNumber: number) => {
      const fresh = createLocalBomberMatch({ ...activeConfig, stage: nextStageNumber });
      stateRef.current = fresh;
      visualRef.current = createBomberVisualFxState();
      lastAudioSeqRef.current = fresh.eventSeq;
      emittedDedupeKeyRef.current = null;
      runCompletedRef.current = false;
      setServerVerifiedResult(null);
      setActiveStage(nextStageNumber);
      setPauseOpen(false);
      setLeaveOpen(false);
      setCodexOpen(false);
      setRematchKey((k) => k + 1);
      setHudTick((t) => t + 1);
    },
    [activeConfig],
  );

  useEffect(() => {
    if (!isOnline || !activeConfig.roomId) return;
    return subscribeBomberRoomStream(
      activeConfig,
      (snap) => {
        if (!snap.gameState) return;
        if (snap.verifiedResult) setServerVerifiedResult(snap.verifiedResult);
        if (
          snap.gameState.version >= stateRef.current.version ||
          snap.gameState.matchId !== stateRef.current.matchId
        ) {
          stateRef.current = snap.gameState;
          flushEngineFx(snap.gameState);
        }
      },
      (rematchEvt) => {
        if (!rematchEvt.rematchRoomId) return;
        setActiveRoomId(rematchEvt.rematchRoomId);
        if (rematchEvt.room?.roomCode) setActiveRoomCode(rematchEvt.room.roomCode);
        if (rematchEvt.room?.gameState) {
          stateRef.current = rematchEvt.room.gameState;
          visualRef.current = createBomberVisualFxState();
          lastAudioSeqRef.current = rematchEvt.room.gameState.eventSeq;
          emittedDedupeKeyRef.current = null;
          setServerVerifiedResult(rematchEvt.room.verifiedResult ?? null);
          setRematchKey((k) => k + 1);
          setHudTick((t) => t + 1);
        }
      },
      (reason) => {
        setRoomClosedBanner(formatRoomClosedNotice(reason));
        setIsOnline(false);
      },
    );
  }, [activeConfig, isOnline, flushEngineFx]);

  useEffect(() => {
    if (!isOnline || !activeConfig.roomId) return;
    const timer = window.setInterval(() => {
      const dir = heldDirRef.current;
      if (
        dir &&
        !isDocumentHidden() &&
        !pauseOpen &&
        !leaveOpen &&
        !codexOpen &&
        stateRef.current.phase === 'playing'
      ) {
        void postBomberOnlineAction(activeConfig, { action: 'move', direction: dir }).catch(
          () => {},
        );
      }
    }, 140);
    return () => window.clearInterval(timer);
  }, [activeConfig, isOnline, pauseOpen, leaveOpen, codexOpen]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    let hudAccum = 0;
    let hudKey = '';

    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (isDocumentHidden()) {
        lastTs = ts;
        return;
      }
      const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const st = stateRef.current;
      if (!isOnline && !pauseOpen && !leaveOpen && !codexOpen && st.phase === 'playing') {
        const actorId = resolveLocalActorId(st, activeConfig);
        const input: BomberInputState = {
          moveDir: heldDirRef.current,
          plantBomb: pendingRef.current.plant,
          throwBomb: pendingRef.current.throwBomb,
          detonateRemote: pendingRef.current.detonate,
        };
        pendingRef.current.plant = false;
        pendingRef.current.throwBomb = false;
        pendingRef.current.detonate = false;
        stepBomberMatch(st, dt, { [actorId]: input });
        flushEngineFx(st);
      } else if (isOnline) {
        if (smoothedStateRef.current !== st) {
          smoothedStateRef.current = st;
          smootherRef.current.accept(st, ts);
        }
        smootherRef.current.advance(st, ts);
      }

      ingestBomberFxEvents(visualRef.current, st.events, dt);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        renderBomberFrame(ctx, st, visualRef.current, canvas.width, canvas.height, ts);
      }

      hudAccum += dt;
      if (hudAccum >= 0.12 || isTerminalPhase(st.phase)) {
        hudAccum = 0;
        const actorId = resolveLocalActorId(st, activeConfig);
        const nextKey = buildBomberHudKey(st, st.players.find((p) => p.id === actorId) ?? st.players[0]);
        if (nextKey !== hudKey) {
          hudKey = nextKey;
          setHudTick((t) => t + 1);
        }
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeConfig, isOnline, pauseOpen, leaveOpen, codexOpen, flushEngineFx]);

  const terminal = isTerminalPhase(gameState.phase);
  const verifiedResult = useMemo<GameResultEnvelope | null>(() => {
    if (!terminal) return null;
    return verifyBomberResult(toVerifiableBomberState(gameState), {
      localActorId,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [terminal, gameState, localActorId, isOnline, rematchKey, serverVerifiedResult, hudTick]);

  useEffect(() => {
    if (!terminal || !verifiedResult) return;
    if (gameState.mode === 'campaign' && verifiedResult.outcome === 'win') {
      recordStageClear(gameState.stageNumber, Math.max(1, gameState.starsEarned));
    } else if (gameState.mode === 'survival') {
      recordStageClear(gameState.stageNumber, 1, localPlayer?.score ?? 0);
    }

    if (
      !isOnline &&
      runIdRef.current &&
      !runCompletedRef.current &&
      (gameState.mode === 'campaign' || gameState.mode === 'survival')
    ) {
      runCompletedRef.current = true;
      const wonRun = verifiedResult.outcome === 'win';
      const durSec = Math.max(1, Math.round(gameState.elapsedSec));
      void completeBomberRun(activeConfig, runIdRef.current, {
        victory: wonRun,
        won: wonRun,
        stageReached: gameState.stageNumber,
        stageCleared: gameState.mode === 'campaign' && wonRun ? gameState.stageNumber : 0,
        bossKilled: gameState.bossKilled,
        monstersKilled: localPlayer?.monstersKilled ?? 0,
        cratesBroken: localPlayer?.cratesBroken ?? 0,
        powerupsCollected: localPlayer?.powerupsCollected ?? 0,
        easterEggsFound: gameState.easterEggsTriggered.length,
        easterEggIds: [...gameState.easterEggsTriggered],
        comboMax: gameState.maxChainThisMatch,
        survivalTimeSec: durSec,
        durationSec: durSec,
        clientScore: Math.round(localPlayer?.score ?? 0),
      }).then((res) => {
        if (res?.verifiedResult) setServerVerifiedResult(res.verifiedResult);
      });
    }

    if (emittedDedupeKeyRef.current === verifiedResult.dedupeKey) return;
    emittedDedupeKeyRef.current = verifiedResult.dedupeKey;
    onScoreUpdated?.(buildBomberScoreReport(gameState, activeConfig, verifiedResult, !isOnline));
  }, [terminal, verifiedResult, gameState, activeConfig, isOnline, localPlayer, onScoreUpdated]);

  const triggerPlant = useCallback(() => {
    pendingRef.current.plant = true;
    if (isOnline) void postBomberOnlineAction(activeConfig, { action: 'place_bomb' }).catch(() => {});
  }, [activeConfig, isOnline]);

  const triggerThrow = useCallback(() => {
    pendingRef.current.throwBomb = true;
    if (isOnline) void postBomberOnlineAction(activeConfig, { action: 'throw' }).catch(() => {});
  }, [activeConfig, isOnline]);

  const triggerDetonate = useCallback(() => {
    pendingRef.current.detonate = true;
    if (isOnline) void postBomberOnlineAction(activeConfig, { action: 'detonate' }).catch(() => {});
  }, [activeConfig, isOnline]);

  const setMoveDirection = useCallback(
    (dir: BomberDirection | null) => {
      const changed = heldDirRef.current !== dir;
      heldDirRef.current = dir;
      if (isOnline && dir && changed) {
        void postBomberOnlineAction(activeConfig, { action: 'move', direction: dir }).catch(() => {});
      }
    },
    [activeConfig, isOnline],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      writeBomberMuted(next);
      return next;
    });
  }, []);

  const handleRedBombTap = useCallback(() => {
    playBomberSound('click', muted);
    setRedBombTaps((prev) => {
      const next = prev + 1;
      setRedBombBanner(RED_BOMB_WARNINGS_VI[Math.min(RED_BOMB_WARNINGS_VI.length - 1, next - 1)]);
      if (next >= 7) {
        triggerDontPressRed(stateRef.current, localActorId);
        flushEngineFx(stateRef.current);
        setEggProgress(readBomberEggProgress());
        return 0;
      }
      return next;
    });
  }, [localActorId, muted, flushEngineFx]);

  const feedKonamiKey = useCallback(
    (rawKey: string) => {
      const konami = advanceKonamiBuffer(konamiBufferRef.current, rawKey);
      konamiBufferRef.current = konami.nextBuffer;
      if (konami.matched) {
        triggerKonamiGold(stateRef.current, localActorId);
        flushEngineFx(stateRef.current);
        setEggProgress(readBomberEggProgress());
        setHudTick((t) => t + 1);
      }
    },
    [localActorId, flushEngineFx],
  );

  const handleTouchMoveDir = useCallback(
    (dir: BomberDirection | null) => {
      if (dir) {
        const keyMap: Record<BomberDirection, string> = {
          up: 'ArrowUp',
          down: 'ArrowDown',
          left: 'ArrowLeft',
          right: 'ArrowRight',
        };
        feedKonamiKey(keyMap[dir]);
      }
      setMoveDirection(dir);
    },
    [feedKonamiKey, setMoveDirection],
  );

  const handleTouchThrow = useCallback(() => {
    feedKonamiKey('b');
    triggerThrow();
  }, [feedKonamiKey, triggerThrow]);

  const handleTouchPlant = useCallback(() => {
    feedKonamiKey('a');
    triggerPlant();
  }, [feedKonamiKey, triggerPlant]);

  useEffect(() => {
    const keyToDir = (k: string): BomberDirection | null => {
      if (k === 'ArrowUp' || k === 'w' || k === 'W') return 'up';
      if (k === 'ArrowDown' || k === 's' || k === 'S') return 'down';
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') return 'left';
      if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
      return null;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      feedKonamiKey(e.key);
      if (e.key === 'p' || e.key === 'P') return setPauseOpen((v) => !v);
      if (e.key === 'm' || e.key === 'M') return handleToggleMute();
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        return triggerPlant();
      }
      if (e.key === 'e' || e.key === 'E') return triggerDetonate();
      if (e.key === 'f' || e.key === 'F' || e.key === 'Shift') return triggerThrow();
      const dir = keyToDir(e.key);
      if (dir) {
        e.preventDefault();
        setMoveDirection(dir);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const dir = keyToDir(e.key);
      if (dir && heldDirRef.current === dir) setMoveDirection(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [feedKonamiKey, handleToggleMute, triggerPlant, triggerDetonate, triggerThrow, setMoveDirection]);

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (codexOpen) {
        setCodexOpen(false);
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
  }, [backHandlerRef, codexOpen, pauseOpen]);

  const handleConfirmLeave = useCallback(() => {
    if (isOnline && activeConfig.roomId) void postBomberLeaveRoom(activeConfig);
    onClose();
  }, [activeConfig, isOnline, onClose]);

  const handleRematch = useCallback(async () => {
    if (isOnline && activeConfig.roomId) {
      setRematchPending(true);
      try {
        const res = await postBomberRematch(activeConfig);
        if (res?.rematchRoomId) {
          setActiveRoomId(res.rematchRoomId);
          if (res.room?.gameState) {
            stateRef.current = res.room.gameState;
            visualRef.current = createBomberVisualFxState();
            lastAudioSeqRef.current = res.room.gameState.eventSeq;
            emittedDedupeKeyRef.current = null;
            setServerVerifiedResult(res.room.verifiedResult ?? null);
            setRematchKey((k) => k + 1);
            setHudTick((t) => t + 1);
          }
        }
      } catch {
        resetLocalMatch(activeStage);
      } finally {
        setRematchPending(false);
      }
      return;
    }
    resetLocalMatch(activeStage);
  }, [activeConfig, activeStage, isOnline, resetLocalMatch]);

  const stage11Ready = isStage11Unlocked(eggProgress);
  const canNextStage =
    gameState.mode === 'campaign' &&
    verifiedResult?.outcome === 'win' &&
    (gameState.stageNumber < 10 || (gameState.stageNumber === 10 && stage11Ready));
  const nextStageNum = Math.min(11, gameState.stageNumber + 1);
  const timeLeft = Math.max(0, Math.ceil(gameState.timeLimitSec - gameState.elapsedSec));

  const rootStyle = {
    '--bomber-safe-top': `${Math.max(0, safeAreaTop)}px`,
    '--bomber-safe-bottom': `${Math.max(0, safeAreaBottom)}px`,
  } as CSSProperties;

  return (
    <div
      className={`bomber-overlay ${containerMode === 'contained' ? 'bomber-overlay--contained' : ''}`}
      data-testid="bomber-game-overlay"
      style={rootStyle}
    >
      <div className="bm-shell">
        <BomberTopBar
          stageNameVi={gameState.stageNameVi}
          roomCode={activeRoomCode}
          timeLeftSec={timeLeft}
          localPlayer={localPlayer}
          redBombTaps={redBombTaps}
          codexOpen={codexOpen}
          muted={muted}
          onPause={() => setPauseOpen(true)}
          onRedBombTap={handleRedBombTap}
          onToggleCodex={() => {
            setEggProgress(readBomberEggProgress());
            setCodexOpen((v) => !v);
          }}
          onToggleMute={handleToggleMute}
        />

        <BomberBossBar boss={activeBoss} />

        {redBombBanner && <div className="bm-alert-banner bm-alert-banner--warn">{redBombBanner}</div>}
        {roomClosedBanner && <div className="bm-alert-banner bm-alert-banner--danger">{roomClosedBanner}</div>}

        <main className="bm-arena-wrap">
          <canvas
            ref={canvasRef}
            width={BOMBER_COLS * 64}
            height={BOMBER_ROWS * 64}
            className="bm-canvas"
            data-testid="bomber-canvas"
          />
          {eggToast && (
            <div className="bm-egg-toast" data-testid="bomber-egg-toast" style={{ borderColor: eggToast.accentHex }}>
              <div className="bm-egg-toast-title">{eggToast.title}</div>
              <div className="bm-egg-toast-sub">{eggToast.subtitle}</div>
            </div>
          )}
        </main>

        <BomberTouchControls
          localPlayer={localPlayer}
          onMoveDir={handleTouchMoveDir}
          onReleaseDir={(dir) => {
            if (heldDirRef.current === dir) setMoveDirection(null);
          }}
          onPlant={handleTouchPlant}
          onThrow={handleTouchThrow}
          onDetonate={triggerDetonate}
        />

        <BomberCodexDrawer
          open={codexOpen}
          eggProgress={eggProgress}
          onClose={() => setCodexOpen(false)}
          onLaunchStage11={stage11Ready && !isOnline ? () => resetLocalMatch(11) : undefined}
        />

        <BomberPauseModal
          open={pauseOpen}
          muted={muted}
          onResume={() => setPauseOpen(false)}
          onRestart={() => resetLocalMatch(activeStage)}
          onToggleMute={handleToggleMute}
          onOpenCodex={() => {
            setPauseOpen(false);
            setEggProgress(readBomberEggProgress());
            setCodexOpen(true);
          }}
          onRequestLeave={() => {
            setPauseOpen(false);
            setLeaveOpen(true);
          }}
        />

        <BomberLeaveModal
          open={leaveOpen}
          isOnline={isOnline}
          onCancel={() => setLeaveOpen(false)}
          onConfirm={handleConfirmLeave}
        />

        {terminal && (
          <BomberResultModal
            state={gameState}
            localActorId={localActorId}
            verifiedResult={verifiedResult}
            canNextStage={canNextStage}
            nextStageLabel={nextStageNum === 11 ? 'Vào Màn Bí Mật #11: Server 404' : `Sang Màn ${nextStageNum}`}
            rematchPending={rematchPending}
            onRematch={() => void handleRematch()}
            onNextStage={() => resetLocalMatch(nextStageNum)}
            onClose={handleConfirmLeave}
          />
        )}
      </div>
    </div>
  );
}

export default BomberGameOverlay;
