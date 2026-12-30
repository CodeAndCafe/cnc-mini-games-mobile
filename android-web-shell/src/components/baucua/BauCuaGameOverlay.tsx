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
import { formatRoomClosedNotice } from '../shared/roomPresenceGuard';
import { verifyBauCuaResult, type GameResultEnvelope } from '../../lib/gameResultVerifier';
import { BauCuaDiceStage } from './BauCuaDiceStage';
import { BauCuaModals } from './BauCuaModals';
import { BauCuaVfxCanvas, type BauCuaVfxBurst } from './BauCuaVfxCanvas';
import {
  advanceBauCuaNextRound,
  applyBauCuaAllIn,
  applyBauCuaBet,
  applyBauCuaClearBets,
  applyBauCuaRepeatBets,
  applyBauCuaUseCharm,
  buildBauCuaScoreReport,
  createLocalBauCuaMatch,
  getTotalBetsForPlayer,
  revealAndSettleBauCuaRound,
  startBauCuaShake,
  transitionBauCuaToPeeking,
} from './baucuaEngine';
import {
  normalizeServerBauCuaSnapshot,
  postBauCuaAction,
  postBauCuaLeaveRoom,
  postBauCuaRematch,
  postBauCuaSoloRecord,
  subscribeBauCuaRoomStream,
} from './baucuaOnlineClient';
import { playBauCuaSound } from './baucuaSoundFx';
import {
  BAUCUA_CHIPS,
  BAUCUA_FACES,
  BAUCUA_FACE_META,
  BAUCUA_MODE_CONFIGS,
  type BauCuaCharmId,
  type BauCuaEventId,
  type BauCuaFace,
  type BauCuaGameState,
  type BauCuaOverlayConfig,
  type BauCuaOverlayScoreReport,
} from './baucuaTypes';
import './baucua.css';
import './baucuaResponsive.css';

export interface BauCuaGameOverlayProps {
  config: BauCuaOverlayConfig;
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: BauCuaOverlayScoreReport) => void;
  onClose: () => void;
}

const EVENT_LABELS: Record<BauCuaEventId, string> = {
  none: '',
  red_envelope_rain: 'MƯA LÌ XÌ: Thắng nhận thêm Xu thưởng!',
  golden_die: 'XÚC XẮC VÀNG: Viên #3 tính 2 mặt!',
  super_finale: 'SIÊU CHUNG KẾT: x2 Tiền Lời & x2 Giới Hạn Cược!',
};

function resolveActorId(
  state: BauCuaGameState,
  snapActorId: string | null,
  config: BauCuaOverlayConfig,
): string {
  if (snapActorId && state.players.some((p) => p.id === snapActorId)) return snapActorId;
  const ids = [config.myPlayerId, config.playerId].filter((s): s is string => Boolean(s?.trim()));
  for (const id of ids) {
    const found = state.players.find((p) => p.id === id || p.playerId === id);
    if (found) return found.id;
  }
  const human = state.players.find((p) => !p.isAi);
  return human?.id ?? state.players[0]?.id ?? 'baucua-self';
}

function initMatch(config: BauCuaOverlayConfig) {
  const snap = normalizeServerBauCuaSnapshot(config.initialState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId || config.roomCode),
      myActorId: resolveActorId(snap.gameState, snap.myActorId, config),
      serverVerifiedResult: snap.verifiedResult ?? null,
    };
  }
  const local = createLocalBauCuaMatch(config);
  return {
    state: local,
    isOnline: false,
    myActorId: resolveActorId(local, null, config),
    serverVerifiedResult: null as unknown,
  };
}

export default function BauCuaGameOverlay({
  config,
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: BauCuaGameOverlayProps) {
  const [activeConfig, setActiveConfig] = useState<BauCuaOverlayConfig>(config);
  const initial = useMemo(() => initMatch(activeConfig), [activeConfig]);

  const [state, setState] = useState<BauCuaGameState>(initial.state);
  const [isOnline, setIsOnline] = useState<boolean>(initial.isOnline);
  const [myActorId, setMyActorId] = useState<string>(initial.myActorId);
  const [serverVerifiedResult, setServerVerifiedResult] = useState<unknown>(
    initial.serverVerifiedResult,
  );
  const [selectedChip, setSelectedChip] = useState<number>(100);
  const [pendingCharmFaceMode, setPendingCharmFaceMode] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [rematchKey, setRematchKey] = useState<number>(0);
  const [rematchLoading, setRematchLoading] = useState<boolean>(false);
  const [bannerNote, setBannerNote] = useState<string | null>(null);
  const [vfxBurst, setVfxBurst] = useState<BauCuaVfxBurst | null>(null);

  const reportedMatchKeyRef = useRef<string | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstSeqRef = useRef<number>(1);

  const pushBurst = useCallback((kind: BauCuaVfxBurst['kind'], label?: string) => {
    burstSeqRef.current += 1;
    setVfxBurst({ id: burstSeqRef.current, kind, label });
  }, []);

  useEffect(() => {
    return acquireArcadeAudio();
  }, []);

  useEffect(() => {
    setState(initial.state);
    setIsOnline(initial.isOnline);
    setMyActorId(initial.myActorId);
    setServerVerifiedResult(initial.serverVerifiedResult);
  }, [initial]);

  useEffect(() => {
    if (!isOnline || (!activeConfig.roomId && !activeConfig.roomCode)) return;
    return subscribeBauCuaRoomStream(activeConfig, {
      onSnapshot: (snap) => {
        if (snap.gameState) {
          setState(snap.gameState);
          setMyActorId(resolveActorId(snap.gameState, snap.myActorId, activeConfig));
        }
        if (snap.verifiedResult !== undefined) {
          setServerVerifiedResult(snap.verifiedResult);
        }
      },
      onRoomClosed: (reason) => {
        setBannerNote(formatRoomClosedNotice(reason));
      },
    });
  }, [activeConfig, isOnline]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const handleExit = useCallback(() => {
    if (isOnline && (activeConfig.roomId || activeConfig.roomCode)) {
      void postBauCuaLeaveRoom(activeConfig);
    }
    onClose();
  }, [activeConfig, isOnline, onClose]);

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (showRules) {
        setShowRules(false);
        return true;
      }
      if (showHistory) {
        setShowHistory(false);
        return true;
      }
      handleExit();
      return true;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, handleExit, showHistory, showRules]);

  const myPlayer = useMemo(
    () => state.players.find((p) => p.id === myActorId) ?? state.players[0],
    [myActorId, state.players],
  );
  const amDealer =
    state.dealerSeatIndex !== null && myPlayer?.seatIndex === state.dealerSeatIndex;
  const allHumansLocked = state.players.every((p) => p.isAi || p.locked);
  const canShakeOnline = Boolean(myPlayer?.isHost) || amDealer || allHumansLocked;
  const myBetTotal = myPlayer ? getTotalBetsForPlayer(myPlayer.bets) : 0;
  const modeCfg = BAUCUA_MODE_CONFIGS[state.mode];

  // Deterministic result verification & single onScoreUpdated emission
  const verifiedResult: GameResultEnvelope | null = useMemo(() => {
    if (state.phase !== 'finished') return null;
    return verifyBauCuaResult(state, {
      localActorId: myActorId,
      isOnline,
      rematchKey,
      serverVerifiedResult,
    });
  }, [isOnline, myActorId, rematchKey, serverVerifiedResult, state]);

  useEffect(() => {
    if (state.phase !== 'finished' || !verifiedResult) return;
    const key = verifiedResult.dedupeKey;
    if (reportedMatchKeyRef.current === key) return;
    reportedMatchKeyRef.current = key;

    const baseReport = buildBauCuaScoreReport(state, myActorId, !isOnline, verifiedResult);
    if (isOnline || !activeConfig.apiBaseUrl) {
      onScoreUpdated?.(baseReport);
      return;
    }

    const bestRoundGain = state.history.reduce((best, h) => {
      const mine = h.settlements.find((s) => s.playerId === myActorId);
      return Math.max(best, mine?.netDelta ?? 0);
    }, 0);

    void postBauCuaSoloRecord(activeConfig, {
      mode: state.mode,
      matchId: state.matchId,
      botDifficulty: activeConfig.aiDifficulty,
      roundsPlayed: state.history.length,
      durationSec: verifiedResult.durationSec,
      finalCoins: baseReport.coins,
      startingCoins: state.startingCoins,
      rescuesUsed: myPlayer?.rescuesUsed ?? 0,
      netProfit: baseReport.netProfit,
      tripleHits: baseReport.tripleHits,
      jackpotsWon: baseReport.jackpotsWon,
      dealerWins: baseReport.dealerWins,
      roundsWon: baseReport.roundsWon,
      bestRoundGain,
      won: baseReport.won,
      placement: baseReport.myRank,
      playerCount: state.players.length,
    }).then((res) => {
      let finalVerified = verifiedResult;
      if (res?.verifiedResult) {
        setServerVerifiedResult(res.verifiedResult);
        finalVerified = verifyBauCuaResult(state, {
          localActorId: myActorId,
          isOnline: false,
          rematchKey,
          serverVerifiedResult: res.verifiedResult,
        });
      }
      onScoreUpdated?.({
        ...baseReport,
        ...(typeof res?.eloDelta === 'number' ? { eloDelta: res.eloDelta } : {}),
        verifiedResult: finalVerified,
      });
    });
  }, [activeConfig, isOnline, myActorId, myPlayer, onScoreUpdated, rematchKey, state, verifiedResult]);

  const dispatchOnlineOrLocal = useCallback(
    (
      action: Parameters<typeof postBauCuaAction>[1],
      localTransform: (prev: BauCuaGameState) => BauCuaGameState,
    ) => {
      if (isOnline && (activeConfig.roomId || activeConfig.roomCode)) {
        void postBauCuaAction(activeConfig, action)
          .then((snap) => {
            if (snap?.gameState) setState(snap.gameState);
            if (snap?.verifiedResult !== undefined) setServerVerifiedResult(snap.verifiedResult);
          })
          .catch(() => {
            setBannerNote('Mất đồng bộ mạng, đang thử lại...');
          });
        return;
      }
      setState(localTransform);
    },
    [activeConfig, isOnline],
  );

  const handleFaceTap = useCallback(
    (face: BauCuaFace) => {
      if (state.phase !== 'betting' || !myPlayer || myPlayer.locked || amDealer) return;
      if (pendingCharmFaceMode) {
        setPendingCharmFaceMode(false);
        playBauCuaSound('charm', muted);
        dispatchOnlineOrLocal({ type: 'use_charm', charm: 'lucky_charm', face }, (prev) =>
          applyBauCuaUseCharm(prev, myActorId, 'lucky_charm', face),
        );
        return;
      }
      playBauCuaSound('chip', muted);
      pushBurst('chip');
      dispatchOnlineOrLocal({ type: 'bet', face, amount: selectedChip }, (prev) =>
        applyBauCuaBet(prev, myActorId, face, selectedChip),
      );
    },
    [
      amDealer,
      dispatchOnlineOrLocal,
      muted,
      myActorId,
      myPlayer,
      pendingCharmFaceMode,
      pushBurst,
      selectedChip,
      state.phase,
    ],
  );

  const handleClear = useCallback(() => {
    if (state.phase !== 'betting' || amDealer) return;
    setPendingCharmFaceMode(false);
    dispatchOnlineOrLocal({ type: 'clear_bets' }, (prev) =>
      applyBauCuaClearBets(prev, myActorId),
    );
  }, [amDealer, dispatchOnlineOrLocal, myActorId, state.phase]);

  const handleRepeat = useCallback(() => {
    if (state.phase !== 'betting' || amDealer) return;
    playBauCuaSound('chip', muted);
    dispatchOnlineOrLocal({ type: 'repeat_bets' }, (prev) =>
      applyBauCuaRepeatBets(prev, myActorId),
    );
  }, [amDealer, dispatchOnlineOrLocal, muted, myActorId, state.phase]);

  const handleAllIn = useCallback(() => {
    if (state.phase !== 'betting' || !myPlayer || amDealer) return;
    // Place All-In on the player's currently highest bet face or Lucky Mascot
    let target: BauCuaFace = state.luckyMascot ?? 'bau';
    let best = 0;
    for (const f of BAUCUA_FACES) {
      if (myPlayer.bets[f] > best) {
        best = myPlayer.bets[f];
        target = f;
      }
    }
    const remaining = Math.min(myPlayer.coins, Math.max(0, state.roundMaxBet - myBetTotal));
    if (remaining <= 0) return;
    playBauCuaSound('chip', muted);
    pushBurst('chip');
    dispatchOnlineOrLocal({ type: 'bet', face: target, amount: remaining }, (prev) =>
      applyBauCuaAllIn(prev, myActorId, target),
    );
  }, [
    amDealer,
    dispatchOnlineOrLocal,
    muted,
    myActorId,
    myBetTotal,
    myPlayer,
    pushBurst,
    state.luckyMascot,
    state.phase,
    state.roundMaxBet,
  ]);

  const handleSelectCharm = useCallback(
    (charm: BauCuaCharmId) => {
      if (state.phase !== 'betting' || !myPlayer || myPlayer.locked || amDealer) return;
      if (myPlayer.activeCharm !== null || (myPlayer.charmsRemaining[charm] ?? 0) <= 0) return;
      if (charm === 'lucky_charm') {
        setPendingCharmFaceMode((prev) => !prev);
        return;
      }
      playBauCuaSound('charm', muted);
      dispatchOnlineOrLocal({ type: 'use_charm', charm }, (prev) =>
        applyBauCuaUseCharm(prev, myActorId, charm),
      );
    },
    [amDealer, dispatchOnlineOrLocal, muted, myActorId, myPlayer, state.phase],
  );

  const handleShake = useCallback(() => {
    if (state.phase !== 'betting') return;
    setPendingCharmFaceMode(false);
    if (isOnline) {
      if (canShakeOnline) {
        playBauCuaSound('rattle', muted);
        playBauCuaSound('bowl_whoosh', muted);
        dispatchOnlineOrLocal({ type: 'shake_reveal' }, (p) => p);
      } else if (!myPlayer?.locked) {
        playBauCuaSound('chip', muted);
        dispatchOnlineOrLocal({ type: 'lock_bets' }, (p) => p);
      }
      return;
    }
    playBauCuaSound('rattle', muted);
    setState((prev) => startBauCuaShake(prev, myActorId));
    if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      shakeTimerRef.current = null;
      setState((prev) => transitionBauCuaToPeeking(prev));
    }, 650);
  }, [canShakeOnline, dispatchOnlineOrLocal, isOnline, muted, myActorId, myPlayer?.locked, state.phase]);

  const handleReveal = useCallback(() => {
    playBauCuaSound('bowl_whoosh', muted);
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (isOnline) {
      dispatchOnlineOrLocal({ type: 'shake_reveal' }, (p) => p);
      return;
    }
    setState((prev) => {
      const settled = revealAndSettleBauCuaRound(prev);
      const mine = settled.players.find((p) => p.id === myActorId);
      if (settled.isTriple) {
        playBauCuaSound('tam_bao', muted);
        pushBurst('tam_bao');
      } else if (mine && mine.lastRoundDelta > 0) {
        playBauCuaSound('win', muted);
        pushBurst('win');
      } else if (mine && mine.lastRoundDelta < 0) {
        playBauCuaSound('lose', muted);
      }
      return settled;
    });
  }, [dispatchOnlineOrLocal, isOnline, muted, myActorId, pushBurst]);

  const handleNextRound = useCallback(() => {
    if (state.phase !== 'revealed') return;
    dispatchOnlineOrLocal({ type: 'next_round' }, (prev) => advanceBauCuaNextRound(prev));
  }, [dispatchOnlineOrLocal, state.phase]);

  const handlePlayAgain = useCallback(async () => {
    if (isOnline) {
      setRematchLoading(true);
      try {
        const res = await postBauCuaRematch(activeConfig);
        if (res?.rematchRoomId) {
          setRematchKey((k) => k + 1);
          reportedMatchKeyRef.current = null;
          setActiveConfig((prev) => ({
            ...prev,
            roomId: res.rematchRoomId,
            roomCode: res.snapshot?.roomCode ?? res.rematchRoomId,
            initialState: null,
          }));
        } else if (res?.snapshot?.gameState) {
          setRematchKey((k) => k + 1);
          reportedMatchKeyRef.current = null;
          setState(res.snapshot.gameState);
        }
      } finally {
        setRematchLoading(false);
      }
      return;
    }
    reportedMatchKeyRef.current = null;
    setRematchKey((k) => k + 1);
    setServerVerifiedResult(null);
    setState(createLocalBauCuaMatch(activeConfig));
  }, [activeConfig, isOnline]);

  // Compute total table bets per face across all seats
  const faceTotals = useMemo(() => {
    const out: Record<BauCuaFace, { mine: number; others: number }> = {
      bau: { mine: 0, others: 0 },
      cua: { mine: 0, others: 0 },
      tom: { mine: 0, others: 0 },
      ca: { mine: 0, others: 0 },
      ga: { mine: 0, others: 0 },
      nai: { mine: 0, others: 0 },
    };
    for (const p of state.players) {
      for (const f of BAUCUA_FACES) {
        if (p.id === myActorId) out[f].mine += p.bets[f];
        else out[f].others += p.bets[f];
      }
    }
    return out;
  }, [myActorId, state.players]);

  const hitCounts = useMemo(() => {
    const out: Record<BauCuaFace, number> = { bau: 0, cua: 0, tom: 0, ca: 0, ga: 0, nai: 0 };
    if (state.phase !== 'revealed' && state.phase !== 'finished') return out;
    out[state.dice[0]] += 1;
    out[state.dice[1]] += 1;
    out[state.dice[2]] += 1;
    if (state.event === 'golden_die') out[state.dice[2]] += 1;
    return out;
  }, [state.dice, state.event, state.phase]);

  const rootStyle: CSSProperties = {
    paddingTop: `${Math.max(0, safeAreaTop)}px`,
    paddingBottom: `${Math.max(0, safeAreaBottom)}px`,
  };

  return (
    <div
      className={`baucua-overlay ${containerMode === 'contained' ? 'baucua-overlay--contained' : ''}`}
      style={rootStyle}
      data-testid="baucua-overlay"
    >
      <img
        src="./minigames/baucua/table-bg.webp"
        alt=""
        className="bc-table-bg-img"
        aria-hidden="true"
      />
      <div className="bc-table-scrim" aria-hidden="true" />
      <BauCuaVfxCanvas burst={vfxBurst} />

      <div className="bc-shell">
        {/* Top HUD */}
        <header className="bc-topbar">
          <div className="bc-topbar-left">
            <button type="button" className="bc-icon-btn" onClick={handleExit} aria-label="Thoát">
              ←
            </button>
            <div className="bc-mode-meta">
              <span className="bc-mode-badge">{modeCfg.labelVi}</span>
              <span className="bc-round-pill">
                Ván {state.round}/{state.totalRounds}
              </span>
            </div>
          </div>

          <div className="bc-topbar-right">
            {modeCfg.jackpot && (
              <div className="bc-jackpot-pill" title="Hũ Nổ Lì Xì (Nổ trọn khi ra Tam Bảo)">
                <img src="./minigames/baucua/prop-jackpot-pouch.webp" alt="Hũ Nổ" />
                <span>{state.jackpotPot.toLocaleString('en-US')} Xu</span>
              </div>
            )}
            <button
              type="button"
              className="bc-icon-btn"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              type="button"
              className="bc-icon-btn"
              onClick={() => setShowHistory(true)}
              aria-label="Cầu Bầu Cua"
            >
              📊
            </button>
            <button
              type="button"
              className="bc-icon-btn"
              onClick={() => setShowRules(true)}
              aria-label="Luật chơi"
            >
              ?
            </button>
          </div>
        </header>

        {state.event !== 'none' && (
          <div className={`bc-event-banner bc-event-banner--${state.event}`}>
            {EVENT_LABELS[state.event]}
          </div>
        )}
        {bannerNote && <div className="bc-note-banner">{bannerNote}</div>}

        {/* Scrollable 2-8P Players Rail */}
        <div className="bc-players-rail">
          {state.players.map((p) => {
            const isMe = p.id === myActorId;
            const isDealer = state.dealerSeatIndex === p.seatIndex;
            return (
              <div
                key={p.id}
                className={`bc-player-pill ${isMe ? 'bc-player-pill--me' : ''} ${isDealer ? 'bc-player-pill--dealer' : ''}`}
              >
                <div className="bc-player-pill-top">
                  <span className="bc-player-name">
                    {isDealer ? '👑 ' : ''}
                    {p.displayName}
                  </span>
                  {p.roundStreak >= 2 && <span className="bc-streak-tag">🔥{p.roundStreak}</span>}
                </div>
                <div className="bc-player-pill-bot">
                  <strong>{p.coins.toLocaleString('en-US')} Xu</strong>
                  {state.phase === 'revealed' && p.lastRoundDelta !== 0 && (
                    <span className={p.lastRoundDelta > 0 ? 'bc-delta-pos' : 'bc-delta-neg'}>
                      {p.lastRoundDelta > 0 ? `+${p.lastRoundDelta}` : p.lastRoundDelta}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center 3D Dice & Interactive Nan Bat Stage */}
        <BauCuaDiceStage
          dice={state.dice}
          phase={state.phase}
          round={state.round}
          event={state.event}
          luckyMascot={state.luckyMascot}
          isTriple={state.isTriple}
          canPeekOrReveal={!isOnline || Boolean(myPlayer?.isHost) || state.phase === 'peeking'}
          onPeekProgress={() => playBauCuaSound('peek_tick', muted)}
          onReveal={handleReveal}
        />

        {/* 3x2 Illustrated Betting Mat */}
        <div className="bc-mat-grid" data-testid="baucua-bet-mat">
          {BAUCUA_FACES.map((face) => {
            const meta = BAUCUA_FACE_META[face];
            const totals = faceTotals[face];
            const hits = hitCounts[face];
            const isWinner = hits > 0;
            const isLucky = state.luckyMascot === face;
            const isMyCharmFace = myPlayer?.activeCharm === 'lucky_charm' && myPlayer?.charmFace === face;
            return (
              <button
                key={face}
                type="button"
                data-testid={`baucua-tile-${face}`}
                className={[
                  'bc-mat-tile',
                  isWinner ? 'bc-mat-tile--win' : '',
                  isLucky ? 'bc-mat-tile--lucky' : '',
                  isMyCharmFace ? 'bc-mat-tile--charm' : '',
                  pendingCharmFaceMode ? 'bc-mat-tile--picking' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={state.phase !== 'betting' || amDealer || Boolean(myPlayer?.locked)}
                onClick={() => handleFaceTap(face)}
              >
                {isLucky && <span className="bc-tile-star">★ x2</span>}
                {isMyCharmFace && <span className="bc-tile-charm-tag">Bùa +1x</span>}
                {isWinner && <span className="bc-tile-hit-tag">x{hits}</span>}

                <img src={meta.imagePath} alt={meta.labelVi} className="bc-tile-img" />
                <span className="bc-tile-label">{meta.labelVi}</span>

                {(totals.mine > 0 || totals.others > 0) && (
                  <div className="bc-tile-chips">
                    {totals.mine > 0 && (
                      <span className="bc-chip-badge bc-chip-badge--mine">
                        <img src="./minigames/baucua/prop-chip-gold.webp" alt="" />
                        {totals.mine}
                      </span>
                    )}
                    {totals.others > 0 && (
                      <span className="bc-chip-badge bc-chip-badge--others">+{totals.others}</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Dock: Bead Road + Charms + Chips + Main Action */}
        <footer className="bc-dock">
          {/* Compact Cau Bau Cua Bead Road */}
          <div className="bc-road-strip" onClick={() => setShowHistory(true)}>
            <span className="bc-road-label">Cầu:</span>
            {state.history.length === 0 ? (
              <span className="bc-road-empty">Chưa có ván nào</span>
            ) : (
              <div className="bc-road-items">
                {state.history.slice(-6).map((h) => (
                  <span key={`rd-${h.round}`} className="bc-road-cell">
                    {h.dice.map((d, i) => (
                      <img
                        key={`${h.round}-${i}`}
                        src={BAUCUA_FACE_META[d].imagePath}
                        alt={BAUCUA_FACE_META[d].labelVi}
                      />
                    ))}
                  </span>
                ))}
              </div>
            )}
          </div>

          {modeCfg.charms && !amDealer && myPlayer && (
            <div className="bc-charms-row">
              {(
                [
                  { id: 'double_kim_bai', label: 'x2 Kim Bài' },
                  { id: 'lucky_shield', label: 'Khiên 50%' },
                  { id: 'lucky_charm', label: pendingCharmFaceMode ? 'Chọn linh vật!' : 'Bùa +1x' },
                ] as const
              ).map((c) => {
                const count = myPlayer.charmsRemaining[c.id] ?? 0;
                const active =
                  myPlayer.activeCharm === c.id ||
                  (c.id === 'lucky_charm' && pendingCharmFaceMode);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`bc-charm-btn ${active ? 'bc-charm-btn--active' : ''}`}
                    disabled={
                      state.phase !== 'betting' ||
                      myPlayer.locked ||
                      (count <= 0 && !active) ||
                      (myPlayer.activeCharm !== null && myPlayer.activeCharm !== c.id)
                    }
                    onClick={() => handleSelectCharm(c.id)}
                  >
                    {c.label} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {amDealer && state.phase === 'betting' ? (
            <div className="bc-dealer-banner">
              👑 Bạn đang <strong>LÀM CÁI</strong> ván này! Nhấn <strong>Lắc Bát</strong> để so tài cùng bàn!
            </div>
          ) : (
            <div className="bc-chips-row">
              {BAUCUA_CHIPS.map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`bc-chip-btn ${selectedChip === val ? 'bc-chip-btn--active' : ''}`}
                  disabled={state.phase !== 'betting'}
                  onClick={() => setSelectedChip(val)}
                >
                  <img src="./minigames/baucua/prop-chip-gold.webp" alt="" />
                  <span>{val}</span>
                </button>
              ))}
              <button
                type="button"
                className="bc-util-btn"
                disabled={state.phase !== 'betting'}
                onClick={handleAllIn}
              >
                All-In
              </button>
              <button
                type="button"
                className="bc-util-btn"
                disabled={state.phase !== 'betting'}
                onClick={handleRepeat}
              >
                Đặt Lại
              </button>
              <button
                type="button"
                className="bc-util-btn"
                disabled={state.phase !== 'betting' || myBetTotal === 0}
                onClick={handleClear}
              >
                Xóa
              </button>
            </div>
          )}

          <div className="bc-action-row">
            <div className="bc-bet-summary">
              <span>Đã cược: <strong>{myBetTotal}</strong>/{state.roundMaxBet} Xu</span>
              <span>Ví: <strong>{myPlayer?.coins.toLocaleString('en-US') ?? 0}</strong> Xu</span>
            </div>

            {state.phase === 'betting' && (
              <button
                type="button"
                className="bc-btn bc-btn--primary"
                data-testid="baucua-shake-btn"
                disabled={isOnline && !canShakeOnline && Boolean(myPlayer?.locked)}
                onClick={handleShake}
              >
                {!isOnline || canShakeOnline
                  ? 'Lắc Bát!'
                  : myPlayer?.locked
                    ? 'Đã Chốt - Chờ Lắc Bát...'
                    : 'Chốt Cược'}
              </button>
            )}
            {(state.phase === 'shaking' || state.phase === 'peeking') && (
              <button
                type="button"
                className="bc-btn bc-btn--gold"
                data-testid="baucua-reveal-btn"
                onClick={handleReveal}
              >
                Mở Ngay!
              </button>
            )}
            {state.phase === 'revealed' && (
              <button
                type="button"
                className="bc-btn bc-btn--primary"
                data-testid="baucua-next-btn"
                onClick={handleNextRound}
              >
                {state.round >= state.totalRounds ? 'Xem Kết Quả' : 'Ván Tiếp Theo'}
              </button>
            )}
          </div>
        </footer>
      </div>

      <BauCuaModals
        state={state}
        myActorId={myActorId}
        showRules={showRules}
        showHistory={showHistory}
        verifiedResult={verifiedResult}
        rematchLoading={rematchLoading}
        isOnline={isOnline}
        onCloseRules={() => setShowRules(false)}
        onCloseHistory={() => setShowHistory(false)}
        onPlayAgain={() => {
          void handlePlayAgain();
        }}
        onExit={handleExit}
      />
    </div>
  );
}
