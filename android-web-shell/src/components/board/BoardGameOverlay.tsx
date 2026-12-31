import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { acquireArcadeAudio } from '../../lib/arcadeAudio';
import { verifyBoardMatchResult } from '../../lib/boardResultVerifier';
import { useBoardPosition } from './boardClock';
import { playBoardSound } from './boardAudio';
import {
  fetchBoardRoom,
  leaveBoardRoom,
  normalizeBoardRoomSnapshot,
  requestBoardRematch,
  requestBoardStepAi,
  sendBoardAction,
  submitSoloBoardRecord,
  subscribeBoardRoomStream,
} from './boardOnlineClient';
import {
  BOARD_RULES_SHORT_VI,
  BOARD_SKINS_BY_GAME,
  BOARD_TITLES_VI,
} from './boardThemes';
import type {
  BoardActionDispatch,
  BoardMatchOutcome,
  BoardOverlayConfig,
  BoardOverlayScoreReport,
  BoardRoomSnapshotDTO,
  BoardSeatPlayer,
  BoardSoundEvent,
  ChessSnapshot,
  XiangqiSnapshot,
} from './boardTypes';
import { ChessBoardCanvas } from './ChessBoardCanvas';
import { DominoBoardCanvas } from './DominoBoardCanvas';
import type { DominoSnapshot } from './dominoTypes';
import { GoBoardCanvas } from './GoBoardCanvas';
import type { GoSnapshot } from './goTypes';
import { useBoardLocalEngine } from './useBoardLocalEngine';
import { XiangqiBoardCanvas } from './XiangqiBoardCanvas';
import './boardOverlay.css';
import './boardCanvases.css';
import './boardResponsive.css';

export interface BoardGameOverlayProps {
  config: BoardOverlayConfig;
  containerMode: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: BoardOverlayScoreReport) => void;
  onClose: () => void;
}

function formatClockMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function stripPrefix(id: string | null | undefined): string {
  return (id ?? '').replace(/^(user|guest):/i, '').trim();
}

function resolveMySeat(snap: BoardRoomSnapshotDTO | null, config: BoardOverlayConfig): number {
  if (!snap) return 0;
  if (typeof snap.mySeatIndex === 'number' && snap.mySeatIndex >= 0) return snap.mySeatIndex;
  const targets = [snap.myActorId, config.myPlayerId, config.playerId].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  );
  const stripped = new Set(targets.map(stripPrefix));
  const found = snap.players.find(
    (p) => targets.includes(p.actorId) || stripped.has(stripPrefix(p.actorId)),
  );
  return found ? found.seatIndex : 0;
}

function mapCanvasSound(cue: string): BoardSoundEvent {
  if (cue === 'capture' || cue === 'chess_capture' || cue === 'xiangqi_capture' || cue === 'go_capture') {
    return 'capture';
  }
  if (cue === 'atari' || cue === 'check' || cue === 'chess_check') return 'check';
  if (cue === 'pass') return 'pass';
  if (cue === 'draw' || cue === 'domino_draw') return 'draw';
  if (cue === 'win' || cue === 'victory') return 'win';
  if (cue === 'defeat') return 'lose';
  if (cue === 'invalid' || cue === 'illegal') return 'illegal';
  return 'move';
}

function extractMovesSummary(state: Record<string, unknown> | null): string[] {
  if (!state) return [];
  const raw = Array.isArray(state.moves) ? state.moves : [];
  return raw
    .map((m) => {
      if (!m || typeof m !== 'object') return '';
      const r = m as Record<string, unknown>;
      if (typeof r.san === 'string' && r.san) return r.san;
      if (typeof r.notation === 'string' && r.notation) return r.notation;
      if (typeof r.coord === 'string' && r.coord) return r.coord;
      return '';
    })
    .filter(Boolean);
}

function formatSeatSideVi(seatSide: string | undefined, seatIndex: number): string {
  if (seatSide === 'white') return 'Quân Trắng';
  if (seatSide === 'black') return 'Quân Đen';
  if (seatSide === 'red') return 'Quân Đỏ';
  return `Ghế ${seatIndex + 1}`;
}

export default function BoardGameOverlay({
  config,
  containerMode,
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: BoardGameOverlayProps) {
  useEffect(() => acquireArcadeAudio(), []);

  const [activeRoomId, setActiveRoomId] = useState<string | null>(config.roomId);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(config.roomCode);
  const [offlineFallback, setOfflineFallback] = useState<boolean>(false);
  const [aiRetryTick, setAiRetryTick] = useState<number>(0);
  useEffect(() => {
    setActiveRoomId(config.roomId);
    setActiveRoomCode(config.roomCode);
    setOfflineFallback(false);
    setAiRetryTick(0);
  }, [config.roomCode, config.roomId]);

  const effectiveConfig = useMemo<BoardOverlayConfig>(
    () => ({
      ...config,
      roomId: offlineFallback ? null : activeRoomId,
      roomCode: offlineFallback ? null : activeRoomCode,
    }),
    [activeRoomCode, activeRoomId, config, offlineFallback],
  );
  const isOnlineRoom = Boolean(effectiveConfig.roomId);
  const skins = BOARD_SKINS_BY_GAME[effectiveConfig.game];
  const [skinId, setSkinId] = useState<string>(effectiveConfig.boardTheme || skins[0].id);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');
  const [rematchKey, setRematchKey] = useState<number>(0);

  const [roomSnap, setRoomSnap] = useState<BoardRoomSnapshotDTO | null>(() =>
    config.initialState ? normalizeBoardRoomSnapshot(config.game, config.initialState) : null,
  );
  const roomSnapRef = useRef<BoardRoomSnapshotDTO | null>(roomSnap);
  roomSnapRef.current = roomSnap;

  const startedAtSecRef = useRef<number>(Math.floor(Date.now() / 1000));
  const reportedKeyRef = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const handlePlaySound = useCallback(
    (sound: BoardSoundEvent) => {
      playBoardSound(sound, config.game, muted);
    },
    [config.game, muted],
  );

  const localEngine = useBoardLocalEngine({
    config: effectiveConfig,
    enabled: !isOnlineRoom,
    onPlaySound: handlePlaySound,
    onErrorToast: showToast,
  });

  // Online room snapshot & SSE subscription (follows activeRoomId across rematches; falls back to local solo AI if hydration fails)
  useEffect(() => {
    if (!effectiveConfig.roomId) return;
    let cancelled = false;
    void fetchBoardRoom(effectiveConfig).then((snap) => {
      if (cancelled) return;
      if (snap) {
        setRoomSnap(snap);
        return;
      }
      if (effectiveConfig.isSoloAi && !roomSnapRef.current?.state) {
        setOfflineFallback(true);
        setRoomSnap(null);
        showToast('Đã chuyển sang Bot AI ngoại tuyến');
      }
    });
    const unsub = subscribeBoardRoomStream(effectiveConfig, {
      onSnapshot: (snap) => {
        if (!cancelled) {
          setRoomSnap(snap);
          setAiRetryTick(0);
        }
      },
      onRoomClosed: (reason) => {
        showToast(reason === 'room_kicked' ? 'Bạn đã bị mời khỏi phòng' : 'Phòng đã đóng');
        onClose();
      },
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [effectiveConfig, onClose, showToast]);

  const mySeatIndex = useMemo(() => resolveMySeat(roomSnap, config), [roomSnap, config]);

  const chessSnap: ChessSnapshot | null = useMemo(() => {
    if (config.game !== 'chess') return null;
    if (isOnlineRoom && roomSnap?.state) return roomSnap.state as unknown as ChessSnapshot;
    return localEngine.chessSnap;
  }, [config.game, isOnlineRoom, localEngine.chessSnap, roomSnap?.state]);

  const xiangqiSnap: XiangqiSnapshot | null = useMemo(() => {
    if (config.game !== 'xiangqi') return null;
    if (isOnlineRoom && roomSnap?.state) return roomSnap.state as unknown as XiangqiSnapshot;
    return localEngine.xiangqiSnap;
  }, [config.game, isOnlineRoom, localEngine.xiangqiSnap, roomSnap?.state]);

  const dominoSnap: DominoSnapshot | null = useMemo(() => {
    if (config.game !== 'domino') return null;
    if (isOnlineRoom && roomSnap?.state) return roomSnap.state as unknown as DominoSnapshot;
    return localEngine.dominoSnap;
  }, [config.game, isOnlineRoom, localEngine.dominoSnap, roomSnap?.state]);

  const goSnap: GoSnapshot | null = useMemo(() => {
    if (config.game !== 'go') return null;
    if (isOnlineRoom && roomSnap?.state) return roomSnap.state as unknown as GoSnapshot;
    return localEngine.goSnap;
  }, [config.game, isOnlineRoom, localEngine.goSnap, roomSnap?.state]);

  const outcome: BoardMatchOutcome | null =
    roomSnap?.outcome ??
    chessSnap?.outcome ??
    xiangqiSnap?.outcome ??
    (dominoSnap?.outcome as BoardMatchOutcome | null) ??
    (goSnap?.outcome as BoardMatchOutcome | null) ??
    localEngine.localOutcome;

  // The canvases show positions, not clocks: a clock tick must not repaint them.
  const chessBoard = useBoardPosition(chessSnap);
  const xiangqiBoard = useBoardPosition(xiangqiSnap);
  const goBoard = useBoardPosition(goSnap);

  const mySideLabel = useMemo(() => {
    if (config.game === 'chess') return mySeatIndex === 1 ? 'black' : 'white';
    if (config.game === 'xiangqi') return mySeatIndex === 1 ? 'black' : 'red';
    return '';
  }, [config.game, mySeatIndex]);

  const incomingDrawOffer = useMemo(() => {
    const offerBy =
      config.game === 'chess'
        ? chessSnap?.drawOfferBy ?? ''
        : config.game === 'xiangqi'
          ? xiangqiSnap?.drawOfferBy ?? ''
          : '';
    return Boolean(offerBy && offerBy !== mySideLabel && !outcome?.finished);
  }, [chessSnap?.drawOfferBy, config.game, mySideLabel, outcome?.finished, xiangqiSnap?.drawOfferBy]);

  const players: BoardSeatPlayer[] = useMemo(() => {
    if (roomSnap && roomSnap.players.length > 0) return roomSnap.players;
    const sides =
      config.game === 'chess'
        ? ['white', 'black']
        : config.game === 'xiangqi'
          ? ['red', 'black']
          : config.game === 'go'
            ? ['black', 'white']
            : ['p0', 'p1', 'p2', 'p3'];
    const total = config.game === 'domino' ? config.maxPlayers : 2;
    return Array.from({ length: total }, (_, idx) => {
      let timeLeftMs = config.timeControlSec * 1000;
      if (config.game === 'chess' && chessSnap) {
        timeLeftMs = idx === 0 ? chessSnap.timeLeftMs.white : chessSnap.timeLeftMs.black;
      } else if (config.game === 'xiangqi' && xiangqiSnap) {
        timeLeftMs = idx === 0 ? xiangqiSnap.timeLeftMs.red : xiangqiSnap.timeLeftMs.black;
      } else if (config.game === 'go' && goSnap) {
        timeLeftMs = idx === 0 ? goSnap.timeLeftMs.black : goSnap.timeLeftMs.white;
      }
      return {
        actorId: idx === 0 ? config.playerId : `bot-${idx}`,
        displayName: idx === 0 ? config.playerName : `Bot AI ${idx}`,
        playerType: idx === 0 ? config.playerType : 'bot',
        isHost: idx === 0,
        isBot: idx !== 0,
        isReady: true,
        seatIndex: idx,
        seatSide: sides[idx] ?? `p${idx}`,
        timeLeftMs,
        score: dominoSnap ? dominoSnap.scores[idx] ?? 0 : 0,
        connected: true,
      };
    });
  }, [chessSnap, config, dominoSnap, goSnap, roomSnap, xiangqiSnap]);

  const activeStateRecord = useMemo(
    () =>
      (roomSnap?.state as Record<string, unknown> | null) ??
      (chessSnap as unknown as Record<string, unknown> | null) ??
      (xiangqiSnap as unknown as Record<string, unknown> | null) ??
      (goSnap as unknown as Record<string, unknown> | null) ??
      (dominoSnap as unknown as Record<string, unknown> | null),
    [chessSnap, dominoSnap, goSnap, roomSnap?.state, xiangqiSnap],
  );
  const movesList = useMemo(() => extractMovesSummary(activeStateRecord), [activeStateRecord]);

  // Online room bot stepper (guards Domino round_end, handles Go scoring Bot confirmation, retries on transient errors)
  useEffect(() => {
    if (!isOnlineRoom || !roomSnap || roomSnap.status !== 'playing' || outcome?.finished) return;
    const st = roomSnap.state;
    if (config.game === 'domino' && st?.phase === 'round_end') return;

    let botShouldAct = false;
    if (config.game === 'go' && st?.phase === 'scoring') {
      const confirmed =
        st.scoreConfirmedBy && typeof st.scoreConfirmedBy === 'object'
          ? (st.scoreConfirmedBy as { black?: boolean; white?: boolean })
          : null;
      botShouldAct = players.some((p) => {
        if (!p.isBot) return false;
        const side = p.seatIndex === 0 ? 'black' : 'white';
        return !confirmed?.[side];
      });
    } else {
      const turnSeat =
        typeof st?.turnSeat === 'number'
          ? st.turnSeat
          : st?.turn === 'black'
            ? config.game === 'go'
              ? 0
              : 1
            : st?.turn === 'white'
              ? config.game === 'go'
                ? 1
                : 0
              : 0;
      const activePlayer = players.find((p) => p.seatIndex === turnSeat);
      botShouldAct = Boolean(activePlayer?.isBot);
    }

    if (!botShouldAct) return;
    let cancelled = false;
    const prevVersion = roomSnap.version;
    const prevSig = JSON.stringify(roomSnap.state ?? null);
    const delayMs = aiRetryTick > 0 ? 1200 : 450;

    const timer = window.setTimeout(() => {
      void requestBoardStepAi(effectiveConfig).then((next) => {
        if (cancelled) return;
        const changed =
          Boolean(next) &&
          (next!.version !== prevVersion ||
            next!.status !== roomSnap.status ||
            JSON.stringify(next!.state ?? null) !== prevSig);
        if (next && changed) {
          setRoomSnap(next);
          setAiRetryTick(0);
        } else {
          setAiRetryTick((t) => (t < 30 ? t + 1 : t));
        }
      });
    }, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [aiRetryTick, config.game, effectiveConfig, isOnlineRoom, outcome?.finished, players, roomSnap]);

  // Report match outcome once per dedupeKey
  useEffect(() => {
    if (!outcome?.finished) return;
    const matchId = roomSnap?.id ?? `local-${config.game}-${startedAtSecRef.current}`;
    const durationSec = Math.max(1, Math.floor(Date.now() / 1000) - startedAtSecRef.current);
    const verified = verifyBoardMatchResult({
      game: config.game,
      matchId,
      mode: config.mode,
      outcome,
      players,
      mySeatIndex,
      localActorId: roomSnap?.myActorId ?? config.myPlayerId ?? config.playerId,
      turns: movesList.length,
      durationSec,
      isOnline: isOnlineRoom,
      rematchKey,
    });
    if (reportedKeyRef.current === verified.dedupeKey) return;
    reportedKeyRef.current = verified.dedupeKey;
    handlePlaySound(verified.outcome === 'win' ? 'win' : verified.isDraw ? 'draw' : 'lose');

    const myStanding = verified.standings.find((s) => s.playerId === (roomSnap?.myActorId ?? config.playerId));
    const report: BoardOverlayScoreReport = {
      game: config.game,
      mode: config.mode,
      boardTheme: skinId,
      won: verified.outcome === 'win',
      isDraw: verified.isDraw,
      myRank: myStanding?.rank ?? (verified.outcome === 'win' ? 1 : 2),
      score: myStanding?.score ?? 0,
      eloDelta: myStanding?.eloDelta ?? 0,
      isOfflineLocal: !isOnlineRoom,
      dedupeKey: verified.dedupeKey,
      verifiedResult: verified,
    };

    if (!isOnlineRoom) {
      void submitSoloBoardRecord({ ...effectiveConfig, boardTheme: skinId }, {
        won: report.won,
        isDraw: report.isDraw,
        score: report.score,
        durationSec,
        reason: outcome.reason,
      }).finally(() => onScoreUpdated?.(report));
    } else {
      onScoreUpdated?.(report);
    }
  }, [
    config,
    effectiveConfig,
    handlePlaySound,
    isOnlineRoom,
    movesList.length,
    mySeatIndex,
    onScoreUpdated,
    outcome,
    players,
    rematchKey,
    roomSnap?.id,
    roomSnap?.myActorId,
    skinId,
  ]);

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (rulesOpen) {
        setRulesOpen(false);
        return true;
      }
      if (historyOpen) {
        setHistoryOpen(false);
        return true;
      }
      return false;
    };
    return () => {
      if (backHandlerRef) backHandlerRef.current = null;
    };
  }, [backHandlerRef, historyOpen, rulesOpen]);

  const handleDispatchAction = useCallback(
    async (action: BoardActionDispatch) => {
      if (outcome?.finished) return;
      if (isOnlineRoom) {
        const res = await sendBoardAction(effectiveConfig, action);
        if (!res.ok) {
          handlePlaySound('illegal');
          showToast(res.error || 'Nước đi không hợp lệ');
          return;
        }
        if (res.snapshot) setRoomSnap(res.snapshot);
        handlePlaySound(action.type === 'pass' ? 'pass' : 'move');
        return;
      }
      localEngine.dispatchLocalAction(action);
    },
    [effectiveConfig, handlePlaySound, isOnlineRoom, localEngine, outcome?.finished, showToast],
  );

  const handleRematch = useCallback(async () => {
    startedAtSecRef.current = Math.floor(Date.now() / 1000);
    setRematchKey((k) => k + 1);
    if (isOnlineRoom) {
      const next = await requestBoardRematch(effectiveConfig);
      if (next) {
        if (next.id && next.id !== activeRoomId) {
          setActiveRoomId(next.id);
        }
        if (next.roomCode) {
          setActiveRoomCode(next.roomCode);
        }
        setRoomSnap(next);
      }
      return;
    }
    localEngine.resetLocal();
  }, [activeRoomId, effectiveConfig, isOnlineRoom, localEngine]);

  const handleExit = useCallback(() => {
    if (isOnlineRoom) void leaveBoardRoom(effectiveConfig);
    onClose();
  }, [effectiveConfig, isOnlineRoom, onClose]);

  const overlayClasses = [
    'bd-overlay',
    'board-overlay',
    containerMode === 'contained' ? 'bd-overlay--contained' : '',
    config.theme === 'light'
      ? 'bd-overlay--light board-overlay--light'
      : 'bd-overlay--dark board-overlay--dark',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={overlayClasses}
      style={{
        ['--bd-safe-top' as string]: `${safeAreaTop}px`,
        ['--bd-safe-bottom' as string]: `${safeAreaBottom}px`,
      }}
    >
      <header className="bd-topbar">
        <div className="bd-topbar-left">
          <button type="button" className="bd-orb-btn" aria-label="Đóng" onClick={handleExit}>
            ✕
          </button>
          <div className="bd-title-col">
            <span className="bd-title">{BOARD_TITLES_VI[config.game]}</span>
            <span className="bd-sub">
              {effectiveConfig.roomCode
                ? `Phòng #${effectiveConfig.roomCode} · ${effectiveConfig.mode}`
                : `Đấu Bot AI · ${effectiveConfig.mode}`}
            </span>
          </div>
        </div>

        <div className="bd-topbar-right">
          {(config.game === 'chess' || config.game === 'xiangqi') && (
            <button
              type="button"
              className="bd-orb-btn"
              aria-label="Xoay bàn cờ"
              onClick={() => setFlipped((f) => !f)}
            >
              ⇅
            </button>
          )}
          <button type="button" className="bd-orb-btn" aria-label="Lịch sử nước đi" onClick={() => setHistoryOpen(true)}>
            H
          </button>
          <button type="button" className="bd-orb-btn" aria-label="Luật chơi" onClick={() => setRulesOpen(true)}>
            ?
          </button>
          <button
            type="button"
            className="bd-orb-btn"
            aria-label={muted ? 'Bật âm' : 'Tắt âm'}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <main className="bd-main-shell">
        <section className="bd-plaques-col">
          {players.map((p) => {
            const isActive =
              !outcome?.finished &&
              ((typeof activeStateRecord?.turnSeat === 'number' && activeStateRecord.turnSeat === p.seatIndex) ||
                (typeof activeStateRecord?.turn === 'string' && activeStateRecord.turn === p.seatSide));
            const matDiff =
              config.game === 'chess'
                ? chessSnap?.materialDiff ?? 0
                : config.game === 'xiangqi'
                  ? xiangqiSnap?.materialDiff ?? 0
                  : 0;
            const seatAdv = p.seatIndex === 0 ? matDiff : -matDiff;
            const sideBadge =
              config.game === 'domino'
                ? `${p.score} điểm`
                : `${formatSeatSideVi(p.seatSide, p.seatIndex)}${seatAdv > 0 ? ` · +${seatAdv}` : ''}`;
            return (
              <div key={`plq-${p.seatIndex}`} className={isActive ? 'bd-plaque bd-plaque--active' : 'bd-plaque'}>
                <div className="bd-plaque-info">
                  <span className="bd-plaque-name">
                    {`${p.displayName}${p.seatIndex === mySeatIndex ? ' (Bạn)' : ''}`}
                  </span>
                  <span className="bd-plaque-side">{sideBadge}</span>
                </div>
                {config.timeControlSec > 0 && (
                  <span className="bd-clock-pill">{formatClockMs(p.timeLeftMs)}</span>
                )}
              </div>
            );
          })}
          {incomingDrawOffer && (
            <div className="bd-draw-offer-bar">
              <span>Đối thủ cầu hòa</span>
              <div className="bd-draw-offer-actions">
                <button
                  type="button"
                  className="bd-cv-btn bd-cv-btn--gold"
                  onClick={() => void handleDispatchAction({ type: 'accept_draw' })}
                >
                  Đồng ý
                </button>
                <button
                  type="button"
                  className="bd-cv-btn bd-cv-btn--outline"
                  onClick={() => void handleDispatchAction({ type: 'decline_draw' })}
                >
                  Từ chối
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="bd-stage-wrap" data-flipped={flipped ? 'true' : 'false'}>
          <div className="bd-stage-inner">
            {config.game === 'chess' && chessBoard ? (
              <ChessBoardCanvas
                snapshot={chessBoard}
                mySeatIndex={mySeatIndex}
                themeSkin={skinId}
                polarity={config.theme}
                flipped={flipped}
                disabled={Boolean(outcome?.finished)}
                onAction={(action) => void handleDispatchAction(action)}
                onPlaySound={(cue) => handlePlaySound(mapCanvasSound(cue))}
              />
            ) : config.game === 'xiangqi' && xiangqiBoard ? (
              <XiangqiBoardCanvas
                snapshot={xiangqiBoard}
                mySeatIndex={mySeatIndex}
                themeSkin={skinId}
                polarity={config.theme}
                flipped={flipped}
                disabled={Boolean(outcome?.finished)}
                onAction={(action) => void handleDispatchAction(action)}
                onPlaySound={(cue) => handlePlaySound(mapCanvasSound(cue))}
              />
            ) : config.game === 'domino' && dominoSnap ? (
              <DominoBoardCanvas
                snapshot={dominoSnap}
                mySeatIndex={mySeatIndex}
                themeSkin={skinId}
                polarity={config.theme}
                disabled={Boolean(outcome?.finished)}
                onAction={(type, payload) => void handleDispatchAction({ type, payload })}
                onPlaySound={(cue) => handlePlaySound(mapCanvasSound(cue))}
              />
            ) : config.game === 'go' && goBoard ? (
              <GoBoardCanvas
                snapshot={goBoard}
                mySeatIndex={mySeatIndex}
                themeSkin={skinId}
                polarity={config.theme}
                disabled={Boolean(outcome?.finished)}
                onAction={(type, payload) => void handleDispatchAction({ type, payload })}
                onPlaySound={(cue) => handlePlaySound(mapCanvasSound(cue))}
              />
            ) : (
              <div className="bd-placeholder-stage">
                <strong>{`${BOARD_TITLES_VI[config.game]} Atelier 2027`}</strong>
                <span className="bd-modal-sub">Đang tải bàn cờ...</span>
              </div>
            )}
          </div>
          {toast && <div className="bd-toast">{toast}</div>}
        </section>

        <aside className="bd-controls-dock">
          <div className="bd-skin-bar">
            {skins.map((s) => (
              <button
                key={s.id}
                type="button"
                className={skinId === s.id ? 'bd-skin-pill bd-skin-pill--active' : 'bd-skin-pill'}
                onClick={() => setSkinId(s.id)}
              >
                <span className="bd-skin-swatch" style={{ backgroundColor: s.swatchA }} />
                <span>{s.nameVi}</span>
              </button>
            ))}
          </div>

          <div className="bd-action-row">
            {(config.game === 'chess' || config.game === 'xiangqi') && (
              <button
                type="button"
                className="bd-btn"
                disabled={Boolean(outcome?.finished)}
                onClick={() => void handleDispatchAction({ type: 'offer_draw' })}
              >
                Cầu hòa
              </button>
            )}
            {config.game === 'go' && (
              <button
                type="button"
                className="bd-btn"
                disabled={Boolean(outcome?.finished)}
                onClick={() => void handleDispatchAction({ type: 'pass' })}
              >
                Bỏ lượt (Pass)
              </button>
            )}
            <button
              type="button"
              className="bd-btn bd-btn--danger"
              disabled={Boolean(outcome?.finished)}
              onClick={() => void handleDispatchAction({ type: 'resign' })}
            >
              Xin thua
            </button>
          </div>
        </aside>
      </main>

      {rulesOpen && (
        <div className="bd-modal-backdrop" role="dialog" aria-modal="true" aria-label="Luật chơi">
          <div className="bd-modal-card">
            <h3 className="bd-modal-title">{`Luật chơi ${BOARD_TITLES_VI[config.game]}`}</h3>
            <ul className="bd-rules-list">
              {BOARD_RULES_SHORT_VI[config.game].map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <button type="button" className="bd-btn bd-btn--primary" onClick={() => setRulesOpen(false)}>
              Đã hiểu
            </button>
          </div>
        </div>
      )}

      {historyOpen && (
        <div className="bd-modal-backdrop" role="dialog" aria-modal="true" aria-label="Lịch sử nước đi">
          <div className="bd-modal-card">
            <h3 className="bd-modal-title">Biên bản ván đấu</h3>
            {movesList.length === 0 ? (
              <p className="bd-modal-sub">Chưa có nước đi nào được ghi nhận.</p>
            ) : (
              <div className="bd-history-chips">
                {movesList.map((mv, idx) => (
                  <span key={idx} className="bd-move-chip">{`${idx + 1}. ${mv}`}</span>
                ))}
              </div>
            )}
            <button type="button" className="bd-btn bd-btn--primary" onClick={() => setHistoryOpen(false)}>
              Đóng
            </button>
          </div>
        </div>
      )}

      {outcome?.finished && (
        <div className="bd-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kết quả trận đấu">
          <div className="bd-modal-card">
            <h3 className="bd-modal-title">
              {outcome.winnerSeat < 0
                ? 'HÒA CỜ!'
                : outcome.winnerSeat === mySeatIndex
                  ? 'CHIẾN THẮNG!'
                  : 'KẾT THÚC VÁN ĐẤU'}
            </h3>
            <p className="bd-modal-sub">{outcome.summaryText || `Kết thúc (${outcome.reason})`}</p>
            <div className="bd-action-row">
              <button type="button" className="bd-btn bd-btn--primary" onClick={() => void handleRematch()}>
                Tái đấu
              </button>
              <button type="button" className="bd-btn" onClick={handleExit}>
                Về Sảnh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
