import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { verifySkygardenResult } from '../../lib/skygardenResultVerifier';
import {
  MACHINE_BY_ID,
  PET_BY_ID,
  SKYGARDEN_GUIDE_STEPS,
  SKYGARDEN_NPC_NEIGHBORS,
  SKYGARDEN_PROP_SPRITES,
  SKYGARDEN_TIERS,
  SKYGARDEN_UI_ICON_SPRITES,
  SKYGARDEN_WEATHER_CATALOG,
  getWeatherSprite,
} from './skygardenCatalog';
import {
  fetchNeighborGarden,
  fetchNeighborsList,
  fetchPersistentGarden,
  fetchSkygardenRoom,
  leaveSkygardenRoom,
  normalizeServerSkygardenRoomState,
  requestSkygardenRematch,
  sendNeighborInteraction,
  sendPersistentGardenAction,
  sendSkygardenRoomAction,
  submitSoloSkygardenSession,
  subscribeSkygardenRoomStream,
} from './skygardenApi';
import { playSkygardenSound } from './skygardenAudio';
import { SkygardenCanvas, type SkygardenBurstParticle } from './SkygardenCanvas';
import { SkygardenDrawers, type SkygardenDrawerTab } from './SkygardenDrawers';
import {
  advanceGarden,
  applyGardenAction,
  buildNpcGarden,
  cloneGardenState,
  createNewGarden,
  interactNeighborLocal,
  loadLocalGarden,
  saveLocalGarden,
  seedFromString,
  summarizeNeighbor,
} from './skygardenEngine';
import { SkygardenSprite } from './SkygardenSprite';
import {
  SkygardenNextStepBar,
  SkygardenVisualGuide,
  computeNextStepHint,
  type NextStepHint,
} from './SkygardenVisualGuide';
import {
  SKYGARDEN_DEFAULT_MATCH_SEC,
  SKYGARDEN_PLOTS_PER_TIER,
  type SkygardenActionPayload,
  type SkygardenNeighborSummary,
  type SkygardenOverlayConfig,
  type SkygardenOverlayScoreReport,
  type SkygardenRoomState,
  type SkygardenSpriteCoord,
  type SkygardenState,
} from './skygardenTypes';
import './skygarden.css';
import './skygardenCards.css';
import './skygardenResponsive.css';

export interface SkygardenGameOverlayProps {
  config: SkygardenOverlayConfig;
  containerMode: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
  onScoreUpdated?: (report: SkygardenOverlayScoreReport) => void;
  onClose: () => void;
}

const DRAWER_TABS: readonly { id: SkygardenDrawerTab; label: string; sprite: SkygardenSpriteCoord }[] = [
  { id: 'plot', label: 'Ô Trồng', sprite: SKYGARDEN_GUIDE_STEPS[0].sprite },
  { id: 'shop', label: 'Cửa Hàng', sprite: SKYGARDEN_UI_ICON_SPRITES.icon_gold },
  { id: 'hybrid', label: 'Lai Tạo', sprite: SKYGARDEN_PROP_SPRITES.hybrid_bench },
  { id: 'craft', label: 'Xưởng', sprite: MACHINE_BY_ID.juice_press.sprite },
  { id: 'airship', label: 'Khí Cầu', sprite: SKYGARDEN_PROP_SPRITES.airship },
  { id: 'social', label: 'Hàng Xóm', sprite: SKYGARDEN_NPC_NEIGHBORS[0].sprite },
  { id: 'almanac', label: 'Bách Khoa', sprite: SKYGARDEN_UI_ICON_SPRITES.icon_almanac },
];

function nowUnixSec(): number {
  return Math.floor(Date.now() / 1000);
}

function makeActionId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function stripActorPrefix(id: string | null | undefined): string {
  return (id ?? '').replace(/^(user|guest):/i, '').trim();
}

function findSelfRoomPlayer(
  rs: SkygardenRoomState,
  activeActorId: string | null,
  config: SkygardenOverlayConfig,
) {
  const rawTargets = [activeActorId, config.myPlayerId, config.playerId]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
  const strippedTargets = new Set(rawTargets.map(stripActorPrefix));
  return rs.players.find(
    (p) =>
      rawTargets.includes(p.id) ||
      (p.playerId !== null && rawTargets.includes(p.playerId)) ||
      strippedTargets.has(stripActorPrefix(p.id)) ||
      (p.playerId !== null && strippedTargets.has(stripActorPrefix(p.playerId))),
  );
}

export default function SkygardenGameOverlay({
  config,
  containerMode,
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: SkygardenGameOverlayProps) {
  const isOnlineRoom = Boolean(config.roomId);
  const isTimedMode = config.mode === 'harvest_festival' || config.mode === 'coop_beanstalk';

  const [roomState, setRoomState] = useState<SkygardenRoomState | null>(() =>
    config.initialState ? normalizeServerSkygardenRoomState(config.initialState) : null,
  );
  const [garden, setGarden] = useState<SkygardenState>(() => {
    const initialRoom = config.initialState
      ? normalizeServerSkygardenRoomState(config.initialState)
      : null;
    const initialSelf = initialRoom
      ? findSelfRoomPlayer(initialRoom, config.myPlayerId ?? null, config)
      : undefined;
    if (initialSelf?.garden) return initialSelf.garden;
    const ts = nowUnixSec();
    if (config.mode === 'zen_garden' && !config.roomId) {
      return loadLocalGarden(config.playerId, config.playerName, ts);
    }
    return createNewGarden(
      config.playerId,
      config.playerName,
      config.mode,
      seedFromString(`${config.playerId}:${config.roomId ?? ts}`),
      ts,
    );
  });
  const [activeTier, setActiveTier] = useState<number>(0);
  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<SkygardenDrawerTab>('plot');
  const [muted, setMuted] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');
  const [bursts, setBursts] = useState<SkygardenBurstParticle[]>([]);
  const [neighbors, setNeighbors] = useState<SkygardenNeighborSummary[]>(() => {
    const ts = nowUnixSec();
    return SKYGARDEN_NPC_NEIGHBORS.map((n) => {
      const g = buildNpcGarden(n.targetId, ts);
      return g ? summarizeNeighbor(g, true, n.avatarSeed) : null;
    }).filter((x): x is SkygardenNeighborSummary => x !== null);
  });
  const [visitingNeighbor, setVisitingNeighbor] = useState<SkygardenState | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(
    () => roomState?.remainingSec ?? SKYGARDEN_DEFAULT_MATCH_SEC,
  );
  const [sessionFinished, setSessionFinished] = useState<boolean>(false);
  const [submittingScore, setSubmittingScore] = useState<boolean>(false);
  const [rematchKey, setRematchKey] = useState<number>(0);

  const startedAtSecRef = useRef<number>(nowUnixSec());
  const reportedKeyRef = useRef<string>('');
  const burstSeqRef = useRef<number>(1);
  const gardenRef = useRef<SkygardenState>(garden);
  gardenRef.current = garden;
  const roomStateRef = useRef<SkygardenRoomState | null>(roomState);
  roomStateRef.current = roomState;
  const serverActorIdRef = useRef<string | null>(config.myPlayerId ?? null);

  const pushBurst = useCallback((plotIndex: number, label: string, color: string) => {
    const slot = plotIndex % SKYGARDEN_PLOTS_PER_TIER;
    const col = slot % 4;
    const row = Math.floor(slot / 4);
    const id = burstSeqRef.current++;
    setBursts((prev) => [
      ...prev.slice(-10),
      {
        id,
        xNorm: 0.16 + col * 0.22,
        yNorm: row === 0 ? 0.5 : 0.72,
        color,
        label,
        createdAt: performance.now(),
      },
    ]);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  // Load persistent Zen Garden + online neighbors from backend when available
  useEffect(() => {
    let cancelled = false;
    if (config.mode === 'zen_garden' && !isOnlineRoom) {
      void fetchPersistentGarden(config).then((srv) => {
        if (!cancelled && srv) {
          setGarden(srv);
          saveLocalGarden(config.playerId, srv);
        }
      });
    }
    void fetchNeighborsList(config).then((list) => {
      if (!cancelled && list && list.length > 0) {
        setNeighbors(list);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [config, isOnlineRoom]);

  // Subscribe to online multiplayer room SSE stream when in room mode
  useEffect(() => {
    if (!config.roomId) return;
    let cancelled = false;
    const applySnap = (
      rs: SkygardenRoomState | null,
      myActorId?: string | null,
    ) => {
      if (myActorId) serverActorIdRef.current = myActorId;
      if (!rs || cancelled) return;
      setRoomState(rs);
      setRemainingSec(rs.remainingSec);
      const mine = findSelfRoomPlayer(rs, serverActorIdRef.current, config);
      if (mine?.garden) setGarden(mine.garden);
      if (rs.phase === 'finished') setSessionFinished(true);
    };
    void fetchSkygardenRoom(config).then((snap) =>
      applySnap(snap?.roomState ?? null, snap?.myActorId),
    );
    const unsub = subscribeSkygardenRoomStream(config, {
      onSnapshot: (snap) => applySnap(snap.roomState, snap.myActorId),
      onRoomClosed: (reason) => {
        showToast(reason === 'room_kicked' ? 'Bạn đã bị mời khỏi phòng' : 'Phòng đã đóng');
        onClose();
      },
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [config, onClose, showToast]);

  // Live 1s deterministic simulation tick
  useEffect(() => {
    if (sessionFinished) return;
    const timer = window.setInterval(() => {
      const ts = nowUnixSec();
      setGarden((prev) => {
        const next = cloneGardenState(prev);
        advanceGarden(next, next.lastTickSec, ts);
        if (config.mode === 'zen_garden' && !isOnlineRoom) {
          saveLocalGarden(config.playerId, next);
        }
        return next;
      });
      if (isTimedMode) {
        if (isOnlineRoom) {
          const endsAt = roomStateRef.current?.endsAtSec ?? 0;
          setRemainingSec((prev) => (endsAt > 0 ? Math.max(0, endsAt - ts) : Math.max(0, prev - 1)));
        } else {
          setRemainingSec((prev) => {
            if (prev <= 1) {
              setSessionFinished(true);
              return 0;
            }
            return prev - 1;
          });
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config.mode, config.playerId, isOnlineRoom, isTimedMode, sessionFinished]);

  const handleSubmitSession = useCallback(async () => {
    if (submittingScore) return;
    setSubmittingScore(true);
    try {
      const g = gardenRef.current;
      const dur = Math.max(5, nowUnixSec() - startedAtSecRef.current);
      const srv = !isOnlineRoom ? await submitSoloSkygardenSession(config, g, dur) : null;
      const selfActorId = serverActorIdRef.current ?? config.myPlayerId ?? config.playerId;
      const verified = verifySkygardenResult(g, {
        matchId: roomState?.matchId ?? `sg-solo-${startedAtSecRef.current}`,
        durationSec: dur,
        localActorId: selfActorId,
        isOnline: Boolean(srv || isOnlineRoom),
        roomState,
        rematchKey,
        serverVerifiedResult: srv?.verifiedResult,
      });
      if (reportedKeyRef.current !== verified.dedupeKey) {
        reportedKeyRef.current = verified.dedupeKey;
        const selfStripped = stripActorPrefix(selfActorId);
        onScoreUpdated?.({
          game: 'skygarden',
          mode: g.mode,
          won: verified.outcome === 'win',
          isDraw: verified.isDraw,
          myRank:
            verified.standings.find(
              (s) =>
                s.playerId === selfActorId ||
                stripActorPrefix(s.playerId) === selfStripped,
            )?.rank ?? 1,
          score: g.prosperityScore,
          prosperityScore: g.prosperityScore,
          totalHarvests: g.stats.totalHarvests,
          rareHarvests: g.stats.rareHarvests,
          hybridsBred: g.stats.hybridsBred,
          airshipsLaunched: g.stats.airshipsLaunched,
          eloDelta: srv?.eloDelta ?? verified.standings[0]?.eloDelta ?? 0,
          isOfflineLocal: !srv && !isOnlineRoom,
          dedupeKey: verified.dedupeKey,
          verifiedResult: verified,
        });
      }
      playSkygardenSound('win', muted);
      showToast(`Đã lưu điểm Thịnh Vượng ${g.prosperityScore.toLocaleString('en-US')} lên BXH!`);
    } finally {
      setSubmittingScore(false);
    }
  }, [config, isOnlineRoom, muted, onScoreUpdated, rematchKey, roomState, showToast, submittingScore]);

  useEffect(() => {
    if (sessionFinished) {
      void handleSubmitSession();
    }
  }, [handleSubmitSession, sessionFinished]);

  // Android hardware Back handler
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (guideOpen) {
        setGuideOpen(false);
        return true;
      }
      if (visitingNeighbor) {
        setVisitingNeighbor(null);
        return true;
      }
      if (sessionFinished) {
        onClose();
        return true;
      }
      return false;
    };
    return () => {
      if (backHandlerRef) backHandlerRef.current = null;
    };
  }, [backHandlerRef, guideOpen, onClose, sessionFinished, visitingNeighbor]);

  const handleAction = useCallback(
    (payload: SkygardenActionPayload) => {
      const actPayload: SkygardenActionPayload = {
        ...payload,
        actionId: payload.actionId ?? makeActionId(payload.type),
      };
      const ts = nowUnixSec();
      const working = cloneGardenState(gardenRef.current);
      const outcome = applyGardenAction(working, actPayload, ts);
      if (!outcome.ok) {
        showToast(outcome.error);
        return;
      }
      setGarden(working);
      if (config.mode === 'zen_garden' && !isOnlineRoom) {
        saveLocalGarden(config.playerId, working);
      }
      showToast(outcome.result.messageVi);

      const pIdx = actPayload.plotIndex ?? selectedPlotIndex;
      if (actPayload.type === 'plant') {
        playSkygardenSound('plant', muted);
        pushBurst(pIdx, 'Gieo hạt!', '#4ade80');
      } else if (actPayload.type === 'water') {
        playSkygardenSound('water', muted);
        pushBurst(pIdx, '+20% Tốc độ', '#38bdf8');
      } else if (actPayload.type === 'harvest') {
        const isRare = outcome.result.messageVi.includes('đột biến');
        playSkygardenSound(isRare ? 'rare' : 'harvest', muted);
        pushBurst(pIdx, `+${outcome.result.xpDelta ?? 10} XP`, isRare ? '#e879f9' : '#fde047');
      } else if (actPayload.type === 'clear_pest') {
        playSkygardenSound('pest', muted);
        pushBurst(pIdx, `+${outcome.result.goldDelta ?? 25}V`, '#4ade80');
      } else if (actPayload.type === 'enhance_pot') {
        playSkygardenSound(outcome.result.success ? 'enhance_ok' : 'enhance_fail', muted);
        pushBurst(
          pIdx,
          outcome.result.success ? 'Cường hóa +1!' : 'Bảo hiểm +20%',
          outcome.result.success ? '#fde047' : '#f87171',
        );
      } else if (actPayload.type === 'fulfill_airship') {
        playSkygardenSound('airship', muted);
      } else if (actPayload.type === 'collect_craft' || actPayload.type === 'collect_hybrid') {
        playSkygardenSound('craft', muted);
      }

      if (isOnlineRoom) {
        void sendSkygardenRoomAction(config, actPayload).then((snap) => {
          if (snap?.myActorId) serverActorIdRef.current = snap.myActorId;
          if (snap?.roomState) {
            setRoomState(snap.roomState);
            setRemainingSec(snap.roomState.remainingSec);
            const mine = findSelfRoomPlayer(snap.roomState, serverActorIdRef.current, config);
            if (mine?.garden) setGarden(mine.garden);
          }
        });
      } else if (config.mode === 'zen_garden') {
        void sendPersistentGardenAction(config, actPayload).then((srv) => {
          if (srv?.garden) {
            setGarden(srv.garden);
            saveLocalGarden(config.playerId, srv.garden);
          }
        });
      }
    },
    [config, isOnlineRoom, muted, pushBurst, selectedPlotIndex, showToast],
  );

  const handleVisitNeighbor = useCallback(
    async (targetId: string) => {
      const srv = await fetchNeighborGarden(config, targetId);
      const nb = srv ?? buildNpcGarden(targetId, nowUnixSec());
      if (nb) {
        setVisitingNeighbor(nb);
        setActiveTier(0);
        setSelectedPlotIndex(0);
        showToast(`Đang ghé thăm vườn ${nb.ownerName}`);
      }
    },
    [config, showToast],
  );

  const handleNeighborInteract = useCallback(
    async (action: 'water' | 'clear_pest' | 'steal', plotIndex: number) => {
      if (!visitingNeighbor) return;
      const payload = { actionId: makeActionId(`nb-${action}`), action, plotIndex };
      const srv = await sendNeighborInteraction(config, visitingNeighbor.ownerId, payload);
      if (srv?.visitor && srv?.target) {
        setGarden(srv.visitor);
        setVisitingNeighbor(srv.target);
        if (srv.result?.messageVi) showToast(srv.result.messageVi);
        return;
      }
      const visCopy = cloneGardenState(gardenRef.current);
      const tgtCopy = cloneGardenState(visitingNeighbor);
      const local = interactNeighborLocal(visCopy, tgtCopy, payload, nowUnixSec());
      if (!local.ok) {
        showToast(local.error);
        return;
      }
      setGarden(visCopy);
      setVisitingNeighbor(tgtCopy);
      saveLocalGarden(config.playerId, visCopy);
      showToast(local.result.messageVi);
      playSkygardenSound(
        action === 'steal' ? (local.result.success ? 'harvest' : 'enhance_fail') : 'water',
        muted,
      );
    },
    [config, muted, showToast, visitingNeighbor],
  );

  const handleRematch = useCallback(async () => {
    if (isOnlineRoom) {
      const snap = await requestSkygardenRematch(config);
      if (snap?.myActorId) serverActorIdRef.current = snap.myActorId;
      if (snap?.roomState) {
        setRoomState(snap.roomState);
        setRemainingSec(snap.roomState.remainingSec);
        const mine = findSelfRoomPlayer(snap.roomState, serverActorIdRef.current, config);
        if (mine?.garden) setGarden(mine.garden);
        setSessionFinished(false);
        setRematchKey((k) => k + 1);
        return;
      }
    }
    const ts = nowUnixSec();
    startedAtSecRef.current = ts;
    setGarden(
      createNewGarden(
        config.playerId,
        config.playerName,
        config.mode,
        seedFromString(`${config.playerId}:${ts}`),
        ts,
      ),
    );
    setRemainingSec(SKYGARDEN_DEFAULT_MATCH_SEC);
    setSessionFinished(false);
    setRematchKey((k) => k + 1);
  }, [config, isOnlineRoom]);

  const handleExit = useCallback(() => {
    if (isOnlineRoom) void leaveSkygardenRoom(config);
    onClose();
  }, [config, isOnlineRoom, onClose]);

  const displayGarden = visitingNeighbor ?? garden;
  const selectedPlot = displayGarden.plots[selectedPlotIndex] ?? displayGarden.plots[0];
  const nextTier =
    garden.unlockedTiers < SKYGARDEN_TIERS.length ? SKYGARDEN_TIERS[garden.unlockedTiers] : null;
  const weatherSpec = SKYGARDEN_WEATHER_CATALOG[displayGarden.weather.id];
  const activePetSpec = garden.activePetId ? PET_BY_ID[garden.activePetId] : null;

  const nextStepHint = useMemo(
    () => computeNextStepHint(garden, selectedPlot, visitingNeighbor),
    [garden, selectedPlot, visitingNeighbor],
  );

  const handleExecuteNextStep = useCallback(
    (hint: NextStepHint) => {
      if (typeof hint.plotIndex === 'number') {
        setActiveTier(Math.floor(hint.plotIndex / SKYGARDEN_PLOTS_PER_TIER));
        setSelectedPlotIndex(hint.plotIndex);
      }
      if (hint.actionKind === 'pest' && typeof hint.plotIndex === 'number') {
        handleAction({ type: 'clear_pest', plotIndex: hint.plotIndex });
      } else if (hint.actionKind === 'harvest' && typeof hint.plotIndex === 'number') {
        handleAction({ type: 'harvest', plotIndex: hint.plotIndex });
      } else if (hint.actionKind === 'water' && typeof hint.plotIndex === 'number') {
        handleAction({ type: 'water', plotIndex: hint.plotIndex });
      } else if (hint.actionKind === 'pot' && typeof hint.plotIndex === 'number') {
        handleAction({ type: 'place_pot', plotIndex: hint.plotIndex, potId: 'terracotta' });
      } else if (hint.actionKind === 'plant') {
        setActiveTab('plot');
      } else if (hint.actionKind === 'airship') {
        setActiveTab('airship');
      } else if (hint.actionKind === 'craft') {
        setActiveTab('craft');
      } else if (hint.actionKind === 'hybrid') {
        setActiveTab('hybrid');
      } else if (hint.actionKind === 'tier' && nextTier) {
        handleAction({ type: 'unlock_tier', tierIndex: nextTier.index });
      } else if (hint.actionKind === 'neighbor') {
        setActiveTab('social');
      } else {
        setActiveTab('shop');
      }
    },
    [handleAction, nextTier],
  );

  const overlayClasses = [
    'sg-overlay',
    'skygarden-overlay',
    containerMode === 'contained' ? 'sg-overlay--contained' : '',
    config.theme === 'light' ? 'sg-overlay--light' : 'sg-overlay--dark',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={overlayClasses}
      style={{
        ['--sg-safe-top' as string]: `${safeAreaTop}px`,
        ['--sg-safe-bottom' as string]: `${safeAreaBottom}px`,
      }}
    >
      <header className="sg-topbar">
        <div className="sg-topbar-left">
          <button type="button" className="sg-orb-btn" aria-label="Đóng" onClick={handleExit}>
            ✕
          </button>
          <div className="sg-title-col">
            <span className="sg-title">
              {visitingNeighbor ? `Thăm: ${visitingNeighbor.ownerName}` : 'Vườn Mây'}
            </span>
            <span className="sg-sub">
              {`Lv.${garden.level} · Điểm ${garden.prosperityScore.toLocaleString('en-US')}`}
            </span>
          </div>
        </div>

        <div className="sg-topbar-right">
          {isTimedMode && (
            <span className="sg-timer-pill">
              {`${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')}`}
            </span>
          )}
          {!isTimedMode && (
            <button
              type="button"
              className="sg-save-btn"
              disabled={submittingScore}
              onClick={() => void handleSubmitSession()}
            >
              {submittingScore ? '...' : 'Lưu BXH'}
            </button>
          )}
          <button
            type="button"
            className="sg-orb-btn"
            aria-label="Hướng dẫn nhanh"
            onClick={() => setGuideOpen(true)}
          >
            ?
          </button>
          <button
            type="button"
            className="sg-orb-btn"
            aria-label={muted ? 'Bật âm' : 'Tắt âm'}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <div className="sg-resource-bar">
        <span className="sg-res-pill">
          <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_gold} size={18} alt="Vàng" />
          <span>{garden.gold.toLocaleString('en-US')}</span>
        </span>
        <span className="sg-res-pill">
          <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_stardust} size={18} alt="Bụi Sao" />
          <span>{garden.starDust}</span>
        </span>
        <span className="sg-res-pill">
          <SkygardenSprite coord={SKYGARDEN_UI_ICON_SPRITES.icon_sky_gem} size={18} alt="Ngọc Mây" />
          <span>{garden.gems}</span>
        </span>
        <span className="sg-res-pill sg-res-pill--weather">
          <SkygardenSprite
            coord={getWeatherSprite(displayGarden.weather.id)}
            size={20}
            alt={displayGarden.weather.nameVi}
          />
          <span>{`${displayGarden.weather.nameVi}${weatherSpec?.buffHintVi ? ` · ${weatherSpec.buffHintVi}` : ''}`}</span>
        </span>
        {activePetSpec && (
          <button
            type="button"
            className="sg-res-pill sg-res-pill--pet"
            onClick={() => setActiveTab('social')}
          >
            <SkygardenSprite coord={activePetSpec.sprite} size={20} alt={activePetSpec.nameVi} />
            <span>{activePetSpec.nameVi}</span>
          </button>
        )}
      </div>

      <div className="sg-main-layout">
        <section className="sg-stage-panel">
          <div className="sg-elevator-rail">
            {SKYGARDEN_TIERS.map((tier) => {
              const unlocked = tier.index < displayGarden.unlockedTiers;
              const active = activeTier === tier.index;
              const classes = [
                'sg-tier-btn',
                `sg-tier-btn--${tier.biome}`,
                active ? 'sg-tier-btn--active' : '',
                !unlocked ? 'sg-tier-btn--locked' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={tier.index}
                  type="button"
                  className={classes}
                  onClick={() => {
                    if (unlocked) {
                      setActiveTier(tier.index);
                      setSelectedPlotIndex(tier.index * SKYGARDEN_PLOTS_PER_TIER);
                    } else if (!visitingNeighbor && tier.index === garden.unlockedTiers) {
                      handleAction({ type: 'unlock_tier', tierIndex: tier.index });
                    }
                  }}
                >
                  {unlocked ? `T${tier.index + 1}` : `🔒T${tier.index + 1}`}
                </button>
              );
            })}
          </div>

          <div className="sg-canvas-wrap">
            <SkygardenCanvas
              garden={displayGarden}
              activeTier={activeTier}
              selectedPlotIndex={selectedPlotIndex}
              isVisitingNeighbor={Boolean(visitingNeighbor)}
              bursts={bursts}
              onSelectPlot={(idx) => {
                setSelectedPlotIndex(idx);
                if (!visitingNeighbor) {
                  const pl = garden.plots[idx];
                  if (pl?.pest !== 'none') handleAction({ type: 'clear_pest', plotIndex: idx });
                  else if (pl?.plantId && pl.progress >= 10000) handleAction({ type: 'harvest', plotIndex: idx });
                  else if (pl?.plantId && !pl.watered) handleAction({ type: 'water', plotIndex: idx });
                }
              }}
            />
            {toast && <div className="sg-toast">{toast}</div>}
          </div>

          <SkygardenNextStepBar hint={nextStepHint} onExecute={handleExecuteNextStep} />

          {!visitingNeighbor && nextTier && (
            <div className="sg-unlock-bar">
              <span>{`Mở ${nextTier.nameVi} (Lv.${nextTier.unlockLevel} miễn phí hoặc ${nextTier.unlockGold.toLocaleString('en-US')}V)`}</span>
              <button
                type="button"
                className="sg-btn sg-btn--primary sg-btn--compact"
                onClick={() => handleAction({ type: 'unlock_tier', tierIndex: nextTier.index })}
              >
                Mở tầng
              </button>
            </div>
          )}
        </section>

        <aside className="sg-dock-panel">
          <div className="sg-tabs-strip">
            {DRAWER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={activeTab === t.id ? 'sg-tab-btn sg-tab-btn--active' : 'sg-tab-btn'}
                onClick={() => setActiveTab(t.id)}
              >
                <SkygardenSprite coord={t.sprite} size={18} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <SkygardenDrawers
            tab={activeTab}
            garden={garden}
            selectedPlot={selectedPlot}
            neighbors={neighbors}
            visitingNeighbor={visitingNeighbor}
            onAction={handleAction}
            onVisitNeighbor={(id) => void handleVisitNeighbor(id)}
            onLeaveNeighbor={() => setVisitingNeighbor(null)}
            onNeighborInteract={(act, idx) => void handleNeighborInteract(act, idx)}
          />
        </aside>
      </div>

      <SkygardenVisualGuide open={guideOpen} onClose={() => setGuideOpen(false)} />

      {sessionFinished && (
        <div className="sg-modal-backdrop" role="dialog" aria-modal="true">
          <div className="sg-modal-card">
            <h3 className="sg-modal-title">
              {roomState?.mode === 'harvest_festival' && !roomState.winnerId
                ? 'HÒA TRẬN!'
                : 'TỔNG KẾT VƯỜN MÂY'}
            </h3>
            <p className="sg-modal-sub">
              {`Điểm Thịnh Vượng: ${garden.prosperityScore.toLocaleString('en-US')} · Thu hoạch: ${garden.stats.totalHarvests} · Khinh Khí Cầu: ${garden.stats.airshipsLaunched}`}
            </p>
            <div className="sg-modal-actions">
              <button type="button" className="sg-btn sg-btn--primary" onClick={() => void handleRematch()}>
                Chơi lại
              </button>
              <button type="button" className="sg-btn sg-btn--muted" onClick={handleExit}>
                Thoát về Sảnh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
