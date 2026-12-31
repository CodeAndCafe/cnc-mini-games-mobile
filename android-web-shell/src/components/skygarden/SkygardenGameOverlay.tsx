import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  SKYGARDEN_PLANTS,
  SKYGARDEN_TIERS,
  getTierSkyTheme,
} from './skygardenCatalog';
import { sendPersistentGardenAction, sendSkygardenRoomAction } from './skygardenApi';
import { playSkygardenHarvestCombo, playSkygardenSound } from './skygardenAudio';
import { SkygardenBeanstalkRail } from './SkygardenBeanstalkRail';
import { SkygardenBottomDock, type SkygardenDockId } from './SkygardenBottomDock';
import { applyCampaignStageAction, createCampaignStageRun } from './skygardenCampaign';
import { SkygardenCanvas } from './SkygardenCanvas';
import { SkygardenDrawers, type SkygardenGardenSubTab } from './SkygardenDrawers';
import {
  applyGardenAction,
  cloneGardenState,
  saveLocalGarden,
  totalCampaignStars,
} from './skygardenEngine';
import {
  SkygardenCampaignResultModal,
  SkygardenOfflineModal,
} from './SkygardenOfflineModal';
import { SkygardenRadialWheel } from './SkygardenRadialWheel';
import { SkygardenTopHud } from './SkygardenTopHud';
import type { HudTargetPoints, SkygardenVfxEvent } from './SkygardenVfxPool';
import { SkygardenVisualGuide } from './SkygardenVisualGuide';
import {
  findSelfRoomPlayer,
  makeActionId,
  nowUnixSec,
  useSkygardenOverlaySession,
} from './useSkygardenOverlaySession';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type CampaignRunState,
  type SkygardenActionPayload,
  type SkygardenHudTargetKey,
  type SkygardenOverlayConfig,
  type SkygardenOverlayScoreReport,
} from './skygardenTypes';
import './skygarden.css';
import './skygardenCards.css';
import './skygardenModals.css';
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

const DOCK_TITLES: Record<SkygardenDockId, string> = {
  garden: 'Khu Vườn & Cửa Hàng',
  journey: 'Hành Trình Mây 2.0',
  workshop: 'Xưởng Chế Biến & Lai Tạo',
  airship: 'Khinh Khí Cầu & Chợ Mây',
  community: 'Cộng Đồng & Thành Tựu',
};

export default function SkygardenGameOverlay({
  config,
  containerMode,
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
}: SkygardenGameOverlayProps) {
  const [activeTier, setActiveTier] = useState<number>(0);
  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number>(0);
  const [activeDock, setActiveDock] = useState<SkygardenDockId | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState<boolean>(false);
  const [gardenSub, setGardenSub] = useState<SkygardenGardenSubTab>('seeds');
  const [airshipSub, setAirshipSub] = useState<'cargo' | 'market' | 'visitor'>('cargo');
  const [decorSlot, setDecorSlot] = useState<number>(0);
  const [radialAnchor, setRadialAnchor] = useState<{ plotIndex: number; x: number; y: number } | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');
  const [vfxEvents, setVfxEvents] = useState<SkygardenVfxEvent[]>([]);
  const [airshipLaunchSeq, setAirshipLaunchSeq] = useState<number>(0);
  const [pulsedHud, setPulsedHud] = useState<Partial<Record<SkygardenHudTargetKey, number>>>({});
  const [hudTargets, setHudTargets] = useState<HudTargetPoints>({});

  const stageRef = useRef<HTMLDivElement | null>(null);
  const goldHudRef = useRef<HTMLDivElement | null>(null);
  const dustHudRef = useRef<HTMLDivElement | null>(null);
  const gemsHudRef = useRef<HTMLDivElement | null>(null);
  const xpHudRef = useRef<HTMLDivElement | null>(null);
  const hudRefs = useMemo(
    () => ({ gold: goldHudRef, dust: dustHudRef, gems: gemsHudRef, xp: xpHudRef }),
    [],
  );

  const vfxSeqRef = useRef<number>(1);
  const toastTimerRef = useRef<number | null>(null);
  const comboStepRef = useRef<number>(0);
  const comboResetRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2300);
  }, []);

  const resetSelection = useCallback(() => {
    setActiveTier(0);
    setSelectedPlotIndex(0);
    setRadialAnchor(null);
  }, []);

  const session = useSkygardenOverlaySession({
    config,
    muted,
    showToast,
    onScoreUpdated,
    onClose,
    onResetSelection: resetSelection,
  });

  const {
    isOnlineRoom,
    isTimedMode,
    roomState,
    setRoomState,
    garden,
    setGarden,
    gardenRef,
    offlineSummary,
    setOfflineSummary,
    campaignRun,
    setCampaignRun,
    campaignRunRef,
    neighbors,
    visitingNeighbor,
    setVisitingNeighbor,
    remainingSec,
    setRemainingSec,
    sessionFinished,
    submittingScore,
    serverActorIdRef,
    handleSubmitSession,
    handleVisitNeighbor,
    handleNeighborInteract,
    handleRematch,
    handleExit,
  } = session;

  const pushVfx = useCallback((ev: Omit<SkygardenVfxEvent, 'id'>) => {
    const id = vfxSeqRef.current++;
    setVfxEvents((prev) => [...prev.slice(-14), { ...ev, id }]);
  }, []);

  const handleHudPulse = useCallback((key: SkygardenHudTargetKey) => {
    setPulsedHud((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
    window.setTimeout(() => {
      setPulsedHud((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 240);
  }, []);

  useEffect(() => {
    const measure = () => {
      const stageRect = stageRef.current?.getBoundingClientRect();
      if (!stageRect) return;
      const out: HudTargetPoints = {};
      (['gold', 'dust', 'gems', 'xp'] as const).forEach((k) => {
        const el = hudRefs[k].current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        out[k] = {
          x: r.left - stageRect.left + r.width * 0.5,
          y: r.top - stageRect.top + r.height * 0.5,
        };
      });
      setHudTargets(out);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [hudRefs]);

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (radialAnchor) {
        setRadialAnchor(null);
        return true;
      }
      if (activeDock) {
        setActiveDock(null);
        return true;
      }
      if (guideOpen) {
        setGuideOpen(false);
        return true;
      }
      if (offlineSummary) {
        setOfflineSummary(null);
        return true;
      }
      if (campaignRun) {
        setCampaignRun(null);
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
  }, [
    activeDock,
    backHandlerRef,
    campaignRun,
    guideOpen,
    offlineSummary,
    onClose,
    radialAnchor,
    sessionFinished,
    setCampaignRun,
    setOfflineSummary,
    setVisitingNeighbor,
    visitingNeighbor,
  ]);

  const handleAction = useCallback(
    (payload: SkygardenActionPayload) => {
      const actPayload: SkygardenActionPayload = {
        ...payload,
        actionId: payload.actionId ?? makeActionId(payload.type),
      };
      const ts = nowUnixSec();

      if (campaignRunRef.current && campaignRunRef.current.phase === 'playing') {
        const runCopy: CampaignRunState = {
          ...campaignRunRef.current,
          garden: cloneGardenState(campaignRunRef.current.garden),
          metrics: { ...campaignRunRef.current.metrics },
        };
        const out = applyCampaignStageAction(runCopy, actPayload, ts);
        if (!out.ok) {
          showToast(out.error);
          return;
        }
        setCampaignRun(runCopy);
        showToast(out.result.messageVi);
        const pIdx = actPayload.plotIndex ?? selectedPlotIndex;
        if (actPayload.type === 'harvest' || actPayload.type === 'batch_harvest') {
          playSkygardenHarvestCombo(comboStepRef.current++ % 9, muted);
          pushVfx({ kind: 'harvest', plotIndex: pIdx, label: `+${out.result.xpDelta ?? 12} XP`, color: '#fde047' });
        } else if (actPayload.type === 'water' || actPayload.type === 'batch_water') {
          playSkygardenSound('water', muted);
          pushVfx({ kind: 'water', plotIndex: pIdx, label: '+20% Tốc!', color: '#38bdf8' });
        } else if (actPayload.type === 'plant' || actPayload.type === 'batch_plant') {
          playSkygardenSound('plant', muted);
          pushVfx({ kind: 'sow', plotIndex: pIdx, label: 'Gieo hạt!', color: '#86efac' });
        } else if (actPayload.type === 'clear_pest') {
          playSkygardenSound('pest', muted);
          pushVfx({ kind: 'pest', plotIndex: pIdx, label: `+${out.result.goldDelta ?? 25}V`, color: '#4ade80' });
        }
        return;
      }

      const prevLevel = gardenRef.current.level;
      const prevAirships = gardenRef.current.stats.airshipsLaunched;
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

      const pIdx = actPayload.plotIndex ?? outcome.result.affectedPlots?.[0] ?? selectedPlotIndex;
      if (actPayload.type === 'plant' || actPayload.type === 'batch_plant') {
        playSkygardenSound('plant', muted);
        pushVfx({ kind: 'sow', plotIndex: pIdx, label: 'Gieo hạt!', color: '#86efac' });
      } else if (actPayload.type === 'water' || actPayload.type === 'batch_water') {
        playSkygardenSound('water', muted);
        pushVfx({ kind: 'water', plotIndex: pIdx, label: '+20% Tốc!', color: '#38bdf8' });
      } else if (actPayload.type === 'harvest' || actPayload.type === 'batch_harvest') {
        const nowMs = performance.now();
        if (nowMs - comboResetRef.current > 2400) comboStepRef.current = 0;
        comboResetRef.current = nowMs;
        const step = comboStepRef.current;
        comboStepRef.current = Math.min(8, step + 1);
        const isRare = outcome.result.messageVi.includes('đột biến');
        if (isRare) playSkygardenSound('rare', muted);
        else playSkygardenHarvestCombo(step, muted);
        const count = outcome.result.affectedPlots?.length ?? 1;
        pushVfx({
          kind: isRare ? 'rare_harvest' : 'harvest',
          plotIndex: pIdx,
          label: count >= 2 ? `COMBO x${count}! +${outcome.result.xpDelta ?? 10} XP` : `+${outcome.result.xpDelta ?? 10} XP`,
          color: isRare ? '#e879f9' : '#fde047',
        });
      } else if (actPayload.type === 'clear_pest') {
        playSkygardenSound('pest', muted);
        pushVfx({ kind: 'pest', plotIndex: pIdx, label: `+${outcome.result.goldDelta ?? 25}V`, color: '#4ade80' });
      } else if (actPayload.type === 'enhance_pot') {
        playSkygardenSound(outcome.result.success ? 'enhance_ok' : 'enhance_fail', muted);
        pushVfx({
          kind: outcome.result.success ? 'enhance_ok' : 'enhance_fail',
          plotIndex: pIdx,
          label: outcome.result.success ? 'THÀNH CÔNG +1!' : 'Bảo hiểm +20%',
          color: outcome.result.success ? '#fde047' : '#93c5fd',
        });
      } else if (actPayload.type === 'place_decor') {
        playSkygardenSound('decor_chime', muted);
        pushVfx({ kind: 'decor', xNorm: 0.5, yNorm: 0.44, label: 'Đặt Trang Trí!', color: '#34d399' });
      } else if (actPayload.type === 'use_booster') {
        playSkygardenSound('booster_magic', muted);
        pushVfx({ kind: 'booster', plotIndex: pIdx, label: 'Kích hoạt Bùa!', color: '#c084fc' });
      } else if (actPayload.type === 'fulfill_airship') {
        playSkygardenSound('airship', muted);
        if (working.stats.airshipsLaunched > prevAirships) {
          setAirshipLaunchSeq((s) => s + 1);
          pushVfx({ kind: 'airship', label: `RƯƠNG LỚN! +${outcome.result.goldDelta ?? 300}V`, color: '#fde047' });
        }
      } else if (actPayload.type === 'collect_craft' || actPayload.type === 'collect_hybrid') {
        playSkygardenSound('craft', muted);
      } else if (
        actPayload.type === 'claim_streak' ||
        actPayload.type === 'claim_garden_pass' ||
        actPayload.type === 'claim_chapter_chest' ||
        actPayload.type === 'claim_daily_chest' ||
        actPayload.type === 'claim_achievement'
      ) {
        playSkygardenSound('chest_open', muted);
      } else if (actPayload.type === 'trade_visitor') {
        playSkygardenSound('visitor_bell', muted);
      }

      if (working.level > prevLevel) {
        playSkygardenSound('level_up', muted);
        pushVfx({ kind: 'level_up', xNorm: 0.5, yNorm: 0.34, label: `LÊN CẤP ${working.level}!`, color: '#fde047' });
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
    [
      campaignRunRef,
      config,
      gardenRef,
      isOnlineRoom,
      muted,
      pushVfx,
      selectedPlotIndex,
      serverActorIdRef,
      setCampaignRun,
      setGarden,
      setRemainingSec,
      setRoomState,
      showToast,
    ],
  );

  const handleTapPlot = useCallback(
    (plotIndex: number, screenX: number, screenY: number) => {
      setSelectedPlotIndex(plotIndex);
      if (visitingNeighbor) {
        setActiveDock('community');
        return;
      }
      const curGarden = campaignRunRef.current?.garden ?? gardenRef.current;
      const pl = curGarden.plots[plotIndex];
      if (!pl) return;
      if (pl.pest !== 'none') {
        setRadialAnchor(null);
        handleAction({ type: 'clear_pest', plotIndex });
      } else if (pl.plantId && pl.progress >= SKYGARDEN_PROGRESS_MAX) {
        setRadialAnchor(null);
        handleAction({ type: 'harvest', plotIndex });
      } else {
        playSkygardenSound('radial_pop', muted);
        setRadialAnchor({ plotIndex, x: screenX, y: screenY });
      }
    },
    [campaignRunRef, gardenRef, handleAction, muted, visitingNeighbor],
  );

  const handleSwipePlots = useCallback(
    (mode: 'harvest' | 'water' | 'plant', plotIndices: number[]) => {
      setRadialAnchor(null);
      if (mode === 'harvest') {
        handleAction({ type: 'batch_harvest', plotIndices });
      } else if (mode === 'water') {
        handleAction({ type: 'batch_water', plotIndices });
      } else {
        const curG = campaignRunRef.current?.garden ?? gardenRef.current;
        const bestSeed = SKYGARDEN_PLANTS.find((p) => (curG.seeds[p.id] ?? 0) > 0)?.id ?? 'sunflower';
        handleAction({ type: 'batch_plant', plotIndices, plantId: bestSeed });
      }
    },
    [campaignRunRef, gardenRef, handleAction],
  );

  const handleStartCampaignStage = useCallback(
    (stageId: string) => {
      const run = createCampaignStageRun(stageId, gardenRef.current, nowUnixSec());
      if (!run) return;
      setCampaignRun(run);
      resetSelection();
      setActiveDock(null);
      showToast(`Bắt đầu Ải ${run.stage.id}: ${run.stage.titleVi}!`);
    },
    [gardenRef, resetSelection, setCampaignRun, showToast],
  );

  const displayGarden = visitingNeighbor ?? campaignRun?.garden ?? garden;
  const selectedPlot = displayGarden.plots[selectedPlotIndex] ?? displayGarden.plots[0];
  const activeSkyTheme = getTierSkyTheme(activeTier);
  const nextTier =
    !visitingNeighbor && !campaignRun && garden.unlockedTiers < SKYGARDEN_TIERS.length
      ? SKYGARDEN_TIERS[garden.unlockedTiers]
      : null;
  const canUnlockNextTier = Boolean(
    nextTier &&
      (garden.level >= nextTier.unlockLevel ||
        garden.gold >= nextTier.unlockGold ||
        (nextTier.unlockStars > 0 && totalCampaignStars(garden) >= nextTier.unlockStars)),
  );

  const dockBadges = useMemo<Partial<Record<SkygardenDockId, number>>>(() => {
    const readyWorkshop =
      Object.values(displayGarden.machines).filter((m) => m.owned && m.readyOutputId).length +
      (displayGarden.hybridBench.readyHybridId ? 1 : 0);
    const readyAirship = displayGarden.airship.crates.filter((c) => {
      if (c.fulfilled) return false;
      const have = c.itemKind === 'product' ? displayGarden.products[c.itemId] ?? 0 : displayGarden.crops[c.itemId] ?? 0;
      return have >= c.quantity;
    }).length;
    const readyQuests = displayGarden.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length;
    return {
      ...(readyWorkshop > 0 ? { workshop: readyWorkshop } : {}),
      ...(readyAirship > 0 ? { airship: readyAirship } : {}),
      ...(readyQuests > 0 ? { journey: readyQuests } : {}),
    };
  }, [displayGarden]);

  const stageRect = stageRef.current?.getBoundingClientRect();

  return (
    <div
      ref={stageRef}
      className={[
        'sg-overlay',
        'skygarden-overlay',
        containerMode === 'contained' ? 'sg-overlay--contained' : '',
        config.theme === 'light' ? 'sg-overlay--light' : 'sg-overlay--dark',
      ]
        .filter(Boolean)
        .join(' ')}
      data-sky-theme={activeSkyTheme}
      style={{
        ['--sg-safe-top' as string]: `${safeAreaTop}px`,
        ['--sg-safe-bottom' as string]: `${safeAreaBottom}px`,
      }}
    >
      <div className="sg-world-viewport">
        <SkygardenCanvas
          garden={displayGarden}
          activeTier={activeTier}
          selectedPlotIndex={selectedPlotIndex}
          isVisitingNeighbor={Boolean(visitingNeighbor)}
          sheetOpen={Boolean(activeDock)}
          canUnlockNextTier={canUnlockNextTier}
          airshipLaunchSeq={airshipLaunchSeq}
          vfxEvents={vfxEvents}
          hudTargets={hudTargets}
          onHudPulse={handleHudPulse}
          onTapPlot={handleTapPlot}
          onSwipePlots={handleSwipePlots}
          onTapAirship={() => {
            setRadialAnchor(null);
            setAirshipSub('cargo');
            setActiveDock('airship');
          }}
          onTapVisitor={() => {
            setRadialAnchor(null);
            setAirshipSub('visitor');
            setActiveDock('airship');
          }}
          onTapUnlockNext={() => {
            if (nextTier) handleAction({ type: 'unlock_tier', tierIndex: nextTier.index });
          }}
          onTapDecorPad={(slot) => {
            setRadialAnchor(null);
            setDecorSlot(slot);
            setGardenSub('decors');
            setActiveDock('garden');
          }}
          onTapPet={() => {
            playSkygardenSound('pet_chirp', muted);
            pushVfx({ kind: 'pet_heart', label: '♥ Vui vẻ!', color: '#fb7185' });
          }}
          onTapEmptySky={() => {
            if (radialAnchor) setRadialAnchor(null);
            else if (activeDock) setActiveDock(null);
          }}
        />
      </div>

      <SkygardenTopHud
        garden={campaignRun?.garden ?? garden}
        displayGarden={displayGarden}
        activeTier={activeTier}
        visitingName={visitingNeighbor?.ownerName ?? null}
        isTimedMode={isTimedMode}
        remainingSec={remainingSec}
        activeCampaignRun={campaignRun}
        muted={muted}
        toast={toast}
        pulsedHud={pulsedHud}
        hudRefs={hudRefs}
        onExit={handleExit}
        onExitCampaign={() => setCampaignRun(null)}
        onLeaveNeighbor={() => setVisitingNeighbor(null)}
        onToggleMute={() => setMuted((m) => !m)}
        onOpenGuide={() => setGuideOpen(true)}
        onAction={handleAction}
      />

      <SkygardenBeanstalkRail
        garden={displayGarden}
        activeTier={activeTier}
        isVisitingNeighbor={Boolean(visitingNeighbor)}
        sheetState={!activeDock ? 'closed' : sheetExpanded ? 'expanded' : 'open'}
        onSelectTier={(tier) => {
          setActiveTier(tier);
          setSelectedPlotIndex(tier * SKYGARDEN_PLOTS_PER_TIER);
          setRadialAnchor(null);
        }}
        onUnlockNextTier={(tier) => handleAction({ type: 'unlock_tier', tierIndex: tier })}
      />

      {radialAnchor && !visitingNeighbor && (
        <SkygardenRadialWheel
          garden={displayGarden}
          plot={displayGarden.plots[radialAnchor.plotIndex] ?? selectedPlot}
          anchorX={radialAnchor.x}
          anchorY={radialAnchor.y}
          stageWidth={stageRect?.width ?? 390}
          stageHeight={stageRect?.height ?? 740}
          onAction={handleAction}
          onOpenShopSub={(sub) => {
            setGardenSub(sub);
            setActiveDock('garden');
          }}
          onClose={() => setRadialAnchor(null)}
        />
      )}

      {activeDock && (
        <aside
          className={sheetExpanded ? 'sg-sheet sg-sheet--expanded' : 'sg-sheet'}
          aria-label={DOCK_TITLES[activeDock]}
        >
          <div className="sg-sheet-header">
            <button
              type="button"
              className="sg-sheet-handle"
              aria-label={sheetExpanded ? 'Thu gọn bảng' : 'Mở rộng bảng'}
              onClick={() => setSheetExpanded((e) => !e)}
            />
            <div className="sg-sheet-title-row">
              <strong>{DOCK_TITLES[activeDock]}</strong>
              <button
                type="button"
                className="sg-mini-close"
                aria-label="Đóng bảng"
                onClick={() => setActiveDock(null)}
              >
                ✕
              </button>
            </div>
          </div>

          <SkygardenDrawers
            tab={activeDock}
            garden={campaignRun?.garden ?? garden}
            selectedPlot={selectedPlot}
            activeTier={activeTier}
            initialGardenSub={gardenSub}
            initialAirshipSub={airshipSub}
            initialDecorSlot={decorSlot}
            neighbors={neighbors}
            visitingNeighbor={visitingNeighbor}
            submittingScore={submittingScore}
            onAction={handleAction}
            onVisitNeighbor={(id) => void handleVisitNeighbor(id)}
            onLeaveNeighbor={() => setVisitingNeighbor(null)}
            onNeighborInteract={(act, idx) => void handleNeighborInteract(act, idx)}
            onStartCampaignStage={handleStartCampaignStage}
            onSaveLeaderboard={!isTimedMode ? () => void handleSubmitSession() : undefined}
          />
        </aside>
      )}

      <SkygardenBottomDock
        activeDock={activeDock}
        badges={dockBadges}
        onToggleDock={(dock) => {
          playSkygardenSound('ui_click', muted);
          setRadialAnchor(null);
          setActiveDock((prev) => (prev === dock ? null : dock));
        }}
      />

      <SkygardenOfflineModal
        summary={offlineSummary}
        onCollectAndClose={() => {
          if (offlineSummary && offlineSummary.ripePlotIndices.length > 0) {
            handleAction({ type: 'batch_harvest', plotIndices: offlineSummary.ripePlotIndices });
          }
          setOfflineSummary(null);
        }}
        onCloseOnly={() => setOfflineSummary(null)}
      />

      <SkygardenCampaignResultModal
        run={campaignRun}
        onReplay={() => {
          if (campaignRun) handleStartCampaignStage(campaignRun.stageId);
        }}
        onReturnGarden={() => setCampaignRun(null)}
      />

      <SkygardenVisualGuide open={guideOpen} onClose={() => setGuideOpen(false)} />

      {sessionFinished && (
        <div className="sg-modal-backdrop" role="dialog" aria-modal="true">
          <div className="sg-modal-card sg-cozy-modal">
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
