import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { SkygardenActionBar } from './SkygardenActionBar';
import {
  playSkygardenHarvestCombo,
  playSkygardenSound,
  readSkygardenMuted,
  saveSkygardenMuted,
  type SkygardenSfxName,
} from './skygardenAudio';
import { SkygardenBottomDock, type SkygardenDockId } from './SkygardenBottomDock';
import { SkygardenCanvas, type SkygardenBurst } from './SkygardenCanvas';
import { PLANT_BY_ID } from './skygardenCatalog';
import { SkygardenDrawers, type SkygardenGardenSubTab } from './SkygardenDrawers';
import { activeVisitorAt } from './skygardenEngine';
import { SkygardenOfflineModal } from './SkygardenOfflineModal';
import { SkygardenPlotTray } from './SkygardenPlotTray';
import {
  SkygardenCampaignResultModal,
  SkygardenMatchResultModal,
  SkygardenRoomWaiting,
} from './SkygardenResultModals';
import { cell, computeSkygardenHint, countReadyCrates, resolveSkyTheme, type SkygardenHint } from './skygardenScene';
import { SkygardenTopHud } from './SkygardenTopHud';
import { SkygardenVisualGuide } from './SkygardenVisualGuide';
import type { BurstKind, HudTargetKey, HudTargetRectMap } from './skyEffects';
import { makeActionId, useSkygardenOverlaySession } from './useSkygardenOverlaySession';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenActionPayload,
  type SkygardenActionResult,
  type SkygardenOverlayConfig,
  type SkygardenOverlayScoreReport,
  type SkygardenState,
} from './skygardenTypes';
import './skygarden.css';
import './skygardenTools.css';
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
  journey: 'Hành Trình Mây',
  workshop: 'Xưởng & Lai Tạo',
  airship: 'Khinh Khí Cầu & Chợ',
  community: 'Hàng Xóm & Thành Tựu',
};

const HUD_KEYS: readonly HudTargetKey[] = ['gold', 'dust', 'gem', 'level'];
const COMBO_MS = 2400;
const TOAST_MS = 2300;

/** Sound and burst for each kind of action. Harvest and pot upgrades are handled on their own. */
const FEEDBACK: Record<string, { sound: SkygardenSfxName; burst?: BurstKind; label?: string }> = {
  plant: { sound: 'plant', burst: 'plant', label: 'Gieo hạt!' },
  batch_plant: { sound: 'plant', burst: 'plant', label: 'Gieo hạt!' },
  water: { sound: 'water', burst: 'water', label: '+20% Tốc!' },
  batch_water: { sound: 'water', burst: 'water', label: '+20% Tốc!' },
  clear_pest: { sound: 'pest', burst: 'pest', label: 'Hết sâu!' },
  fulfill_airship: { sound: 'airship', burst: 'airship', label: 'Giao hàng!' },
  place_decor: { sound: 'decor_chime', burst: 'decor', label: 'Đặt trang trí!' },
  use_booster: { sound: 'booster_magic', burst: 'booster', label: 'Kích hoạt!' },
  trade_visitor: { sound: 'visitor_bell' },
  collect_craft: { sound: 'craft' },
  collect_hybrid: { sound: 'craft' },
  claim_quest: { sound: 'chest_open' },
  claim_streak: { sound: 'chest_open' },
  claim_garden_pass: { sound: 'chest_open' },
  claim_chapter_chest: { sound: 'chest_open' },
  claim_daily_chest: { sound: 'chest_open' },
  claim_achievement: { sound: 'chest_open' },
  unlock_tier: { sound: 'level_up' },
};

/** A new room or a new local round starts from a clean slate. */
export default function SkygardenGameOverlay(props: SkygardenGameOverlayProps) {
  const [follow, setFollow] = useState<{ roomId: string } | null>(null);
  const [round, setRound] = useState(0);
  const config = useMemo<SkygardenOverlayConfig>(
    () =>
      follow
        ? { ...props.config, roomId: follow.roomId, roomCode: undefined, initialState: null }
        : props.config,
    [follow, props.config],
  );
  return (
    <SkygardenGame
      key={`${config.roomId ?? 'local'}:${round}`}
      {...props}
      config={config}
      onFollowRoom={useCallback((roomId: string) => setFollow({ roomId }), [])}
      onNewRound={useCallback(() => setRound((r) => r + 1), [])}
    />
  );
}

function SkygardenGame({
  config,
  containerMode,
  safeAreaTop = 0,
  safeAreaBottom = 0,
  backHandlerRef,
  onScoreUpdated,
  onClose,
  onFollowRoom,
  onNewRound,
}: SkygardenGameOverlayProps & { onFollowRoom: (roomId: string) => void; onNewRound: () => void }) {
  const [activeTier, setActiveTier] = useState(0);
  const [selectedPlotIndex, setSelectedPlotIndex] = useState(0);
  const [selectedSeedId, setSelectedSeedId] = useState('sunflower');
  const [trayPlot, setTrayPlot] = useState<number | null>(null);
  const [activeDock, setActiveDock] = useState<SkygardenDockId | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [gardenSub, setGardenSub] = useState<SkygardenGardenSubTab>('seeds');
  const [airshipSub, setAirshipSub] = useState<'cargo' | 'market' | 'visitor'>('cargo');
  const [decorSlot, setDecorSlot] = useState(0);
  const [muted, setMuted] = useState(readSkygardenMuted);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [burst, setBurst] = useState<SkygardenBurst | null>(null);
  const [pulsedHud, setPulsedHud] = useState<Partial<Record<HudTargetKey, number>>>({});
  const [insets, setInsets] = useState({ top: 96, bottom: 126 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const goldRef = useRef<HTMLDivElement | null>(null);
  const dustRef = useRef<HTMLDivElement | null>(null);
  const gemRef = useRef<HTMLDivElement | null>(null);
  const levelRef = useRef<HTMLDivElement | null>(null);
  const hudRefs = useMemo<Record<HudTargetKey, RefObject<HTMLDivElement | null>>>(
    () => ({ gold: goldRef, dust: dustRef, gem: gemRef, level: levelRef }),
    [],
  );
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const timersRef = useRef(new Set<number>());
  const toastTimerRef = useRef(0);
  const burstSeqRef = useRef(0);
  const comboRef = useRef({ count: 0, at: 0 });

  const later = useCallback((ms: number, run: () => void): number => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      run();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);
  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

  const play = useCallback((name: SkygardenSfxName) => playSkygardenSound(name, mutedRef.current), []);
  const showToast = useCallback(
    (msg: string) => {
      setToast(msg);
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = later(TOAST_MS, () => setToast(''));
    },
    [later],
  );

  const session = useSkygardenOverlaySession({
    config,
    showToast,
    playCue: play,
    onScoreUpdated,
    onClose,
    onFollowRoom,
    onNewRound,
  });
  const { act, campaignRun, garden, isZen, match, nowSec, visitingNeighbor, setVisitingNeighbor } = session;

  // The scene keeps clear of whatever the interface really covers on this screen.
  const ready = garden !== null;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !ready) return;
    const measure = () => {
      const area = stage.getBoundingClientRect();
      const bottomOf = (sel: string) => {
        const el = stage.querySelector(sel);
        return el ? el.getBoundingClientRect().bottom - area.top : 0;
      };
      const tools = stage.querySelector('.sg-bottom-stack');
      const top = Math.round(
        Math.max(48, bottomOf('.sg-floating-hud'), bottomOf('.sg-mode-ribbon'), bottomOf('.sg-hint-bar')) + 4,
      );
      const bottom = Math.round((tools ? area.bottom - tools.getBoundingClientRect().top : 120) + 4);
      setInsets((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(stage);
    stage.querySelectorAll('.sg-hud-top-wrap, .sg-bottom-stack').forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [ready]);

  const getHudTargets = useCallback((): HudTargetRectMap => {
    const area = stageRef.current?.getBoundingClientRect();
    if (!area) return {};
    const out: HudTargetRectMap = {};
    for (const key of HUD_KEYS) {
      const r = hudRefs[key].current?.getBoundingClientRect();
      if (r) out[key] = { x: r.left - area.left + r.width / 2, y: r.top - area.top + r.height / 2 };
    }
    return out;
  }, [hudRefs]);

  const pulseHud = useCallback(
    (key: HudTargetKey) => {
      setPulsedHud((prev) => ({ ...prev, [key]: 1 }));
      later(240, () => setPulsedHud((prev) => ({ ...prev, [key]: undefined })));
    },
    [later],
  );

  const celebrate = useCallback(
    (action: SkygardenActionPayload, result: SkygardenActionResult, before: SkygardenState) => {
      const plots =
        result.affectedPlots ??
        action.plotIndices ??
        (action.plotIndex !== undefined ? [action.plotIndex] : undefined);
      const show = (kind: BurstKind, label: string, extra: Partial<SkygardenBurst> = {}) => {
        burstSeqRef.current += 1;
        setBurst({ seq: burstSeqRef.current, kind, label, plots, ...extra });
      };
      if (action.type === 'harvest' || action.type === 'batch_harvest') {
        const now = performance.now();
        const combo = comboRef.current;
        const count = plots?.length ?? 1;
        combo.count = now - combo.at < COMBO_MS ? combo.count + count : count;
        combo.at = now;
        const prism = /prism|Lăng Kính/.test(result.messageVi);
        const rare = prism || result.messageVi.includes('đột biến');
        if (rare) play('rare');
        else playSkygardenHarvestCombo(Math.min(8, combo.count - 1), mutedRef.current);
        const crop = PLANT_BY_ID[before.plots[plots?.[0] ?? 0]?.plantId ?? '']?.sprite;
        show(
          prism ? 'prism' : rare ? 'rare' : 'harvest',
          prism ? 'Đột biến Lăng Kính!' : combo.count >= 2 ? `Combo x${combo.count}!` : 'Thu hoạch!',
          { crop: cell(crop) ?? undefined },
        );
        return;
      }
      if (action.type === 'enhance_pot') {
        play(result.success ? 'enhance_ok' : 'enhance_fail');
        show(result.success ? 'enhance' : 'enhance_fail', result.success ? 'Thành công!' : 'Lần tới dễ hơn!');
        return;
      }
      const fb = FEEDBACK[action.type];
      play(fb?.sound ?? 'ui_click');
      if (fb?.burst) {
        show(fb.burst, fb.label ?? '', action.type === 'place_decor' ? { plots: undefined, decorSlot: action.decorSlot } : {});
      }
    },
    [play],
  );

  const gardenRef = useRef(garden);
  gardenRef.current = garden;
  const handleAction = useCallback(
    (payload: SkygardenActionPayload): boolean => {
      const action = { ...payload, actionId: payload.actionId ?? makeActionId(payload.type) };
      const before = gardenRef.current;
      const out = act(action);
      if (!out.ok) {
        showToast(out.error);
        return false;
      }
      if (before) celebrate(action, out.result, before);
      showToast(out.result.messageVi);
      return true;
    },
    [act, celebrate, showToast],
  );

  const level = garden?.level ?? 0;
  const levelRefValue = useRef({ level, run: campaignRun?.stageId });
  useEffect(() => {
    const prev = levelRefValue.current;
    levelRefValue.current = { level, run: campaignRun?.stageId };
    if (prev.level > 0 && level > prev.level && prev.run === campaignRun?.stageId) {
      play('level_up');
      showToast(`Lên cấp ${level}!`);
    }
  }, [campaignRun?.stageId, level, play, showToast]);

  const selectTier = useCallback((tier: number) => {
    setTrayPlot(null);
    setActiveTier(tier);
    setSelectedPlotIndex(tier * SKYGARDEN_PLOTS_PER_TIER);
  }, []);

  const leaveNeighbor = useCallback(() => {
    setVisitingNeighbor(null);
    setActiveDock(null);
    selectTier(0);
  }, [selectTier, setVisitingNeighbor]);

  const leaveCampaign = useCallback(() => {
    session.setCampaignRun(null);
    selectTier(0);
  }, [selectTier, session]);

  // Back closes whatever is on top first, in the order things are drawn.
  const goBack = (): boolean => {
    if (guideOpen) setGuideOpen(false);
    else if (session.offlineSummary && !campaignRun) session.setOfflineSummary(null);
    else if (match?.phase === 'finished' || !garden) session.exit();
    else if (campaignRun?.phase === 'finished') leaveCampaign();
    else if (activeDock) setActiveDock(null);
    else if (trayPlot !== null) setTrayPlot(null);
    else if (visitingNeighbor) leaveNeighbor();
    else if (campaignRun) leaveCampaign();
    else return false;
    return true;
  };
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => goBackRef.current();
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef]);

  const shell = {
    ref: stageRef,
    className: [
      'sg-overlay',
      'skygarden-overlay',
      containerMode === 'contained' ? 'sg-overlay--contained' : '',
      config.theme === 'light' ? 'sg-overlay--light' : 'sg-overlay--dark',
    ]
      .filter(Boolean)
      .join(' '),
    style: {
      '--sg-safe-top': `${safeAreaTop}px`,
      '--sg-safe-bottom': `${safeAreaBottom}px`,
      '--sg-tools-h': `${insets.bottom}px`,
    } as CSSProperties,
  };

  const seenGarden = visitingNeighbor ?? garden;
  const visitorName =
    garden && !visitingNeighbor ? activeVisitorAt(garden.gardenSeed, nowSec).visitor.nameVi : null;
  const hint = useMemo(
    () => (garden && isZen && !campaignRun && !visitingNeighbor ? computeSkygardenHint(garden, activeTier) : null),
    [activeTier, campaignRun, garden, isZen, visitingNeighbor],
  );
  const badges = useMemo<Partial<Record<SkygardenDockId, number>>>(() => {
    if (!garden) return {};
    return {
      workshop:
        Object.values(garden.machines).filter((m) => m.owned && m.readyOutputId).length +
        (garden.hybridBench.readyHybridId ? 1 : 0),
      airship: countReadyCrates(garden),
      journey: garden.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length,
    };
  }, [garden]);

  if (!garden || !seenGarden) {
    return (
      <div {...shell} data-sky-theme="daylight">
        <SkygardenRoomWaiting
          lobby={session.lobby}
          busy={session.busy}
          onStart={() => void session.startRoom()}
          onExit={session.exit}
        />
      </div>
    );
  }

  const openDock = (dock: SkygardenDockId) => {
    setTrayPlot(null);
    setActiveDock(dock);
  };

  const holdPlot = (plotIndex: number) => {
    setSelectedPlotIndex(plotIndex);
    if (visitingNeighbor) {
      openDock('community');
      return;
    }
    play('radial_pop');
    setActiveDock(null);
    setTrayPlot(plotIndex);
  };

  const tapPlot = (plotIndex: number) => {
    const p = garden.plots[plotIndex];
    if (visitingNeighbor || !p?.plantId) {
      holdPlot(plotIndex);
      return;
    }
    const type =
      p.pest !== 'none'
        ? 'clear_pest'
        : p.progress >= SKYGARDEN_PROGRESS_MAX
          ? 'harvest'
          : p.watered
            ? null
            : 'water';
    if (!type) {
      holdPlot(plotIndex);
      return;
    }
    setSelectedPlotIndex(plotIndex);
    setTrayPlot(null);
    handleAction({ type, plotIndex });
  };

  const startStage = (stageId: string) => {
    const run = session.startCampaignStage(stageId);
    if (!run) return;
    play('stage_star');
    setVisitingNeighbor(null);
    setActiveDock(null);
    selectTier(0);
    showToast(`Bắt đầu ải ${run.stage.id}: ${run.stage.titleVi}!`);
  };

  const followHint = (next: SkygardenHint) => {
    if (next.action && !handleAction(next.action)) return;
    if (next.targetTier !== undefined) selectTier(next.targetTier);
    if (next.targetTab) openDock(next.targetTab);
  };

  const openShop = (sub: SkygardenGardenSubTab) => {
    setGardenSub(sub);
    openDock('garden');
  };

  const finishEarly = campaignRun
    ? session.finishCampaignEarly
    : match?.phase === 'playing' && !session.isOnlineRoom
      ? session.finishMatchEarly
      : undefined;

  return (
    <div {...shell} data-sky-theme={resolveSkyTheme(seenGarden, activeTier)} data-tray={trayPlot !== null}>
      <div className="sg-world-viewport">
        <SkygardenCanvas
          garden={seenGarden}
          activeTier={activeTier}
          selectedPlotIndex={selectedPlotIndex}
          visitorName={visitorName}
          canSwipe={!visitingNeighbor}
          sheetOpen={
            activeDock !== null ||
            (trayPlot !== null && trayPlot % SKYGARDEN_PLOTS_PER_TIER >= SKYGARDEN_PLOTS_PER_TIER / 2)
          }
          insets={insets}
          burst={burst}
          getHudTargets={getHudTargets}
          onHudArrive={pulseHud}
          onPlotTap={tapPlot}
          onPlotHold={holdPlot}
          onSwipe={(mode, plotIndices) => {
            setTrayPlot(null);
            handleAction({
              type: `batch_${mode}`,
              plotIndices,
              ...(mode === 'plant' ? { plantId: selectedSeedId } : {}),
            });
          }}
          onSwipeStep={(mode, count) => {
            if (mode === 'harvest') playSkygardenHarvestCombo(Math.min(8, count - 1), mutedRef.current);
            else play('swipe_tick');
          }}
          onTierSwipe={(dir) => {
            const next = activeTier + dir;
            if (next >= 0 && next < seenGarden.unlockedTiers) selectTier(next);
          }}
          onDecorTap={(slot) => {
            if (visitingNeighbor) return;
            setDecorSlot(slot);
            openShop('decors');
          }}
          onAirshipTap={() => {
            setAirshipSub('cargo');
            openDock('airship');
          }}
          onVisitorTap={() => {
            play('visitor_bell');
            setAirshipSub('visitor');
            openDock('airship');
          }}
          onPetTap={() => play('pet_chirp')}
          onSkyTap={() => {
            if (trayPlot !== null) setTrayPlot(null);
            else setActiveDock(null);
          }}
        />
      </div>

      <SkygardenTopHud
        garden={garden}
        displayGarden={seenGarden}
        activeTier={activeTier}
        visitingName={visitingNeighbor?.ownerName ?? null}
        match={match}
        ranking={session.ranking}
        selfId={session.selfId}
        hint={hint}
        remainingSec={session.remainingSec}
        activeCampaignRun={campaignRun}
        muted={muted}
        toast={toast}
        pulsedHud={pulsedHud}
        hudRefs={hudRefs}
        onFollowHint={followHint}
        onFinishEarly={finishEarly}
        onExit={session.exit}
        onExitCampaign={leaveCampaign}
        onLeaveNeighbor={leaveNeighbor}
        onToggleMute={() => {
          saveSkygardenMuted(!muted);
          setMuted(!muted);
        }}
        onOpenGuide={() => setGuideOpen(true)}
        onAction={handleAction}
      />

      {trayPlot !== null && !visitingNeighbor && activeDock === null && (
        <SkygardenPlotTray
          key={trayPlot}
          plotIndex={trayPlot}
          garden={garden}
          selectedSeedId={selectedSeedId}
          busy={false}
          onSelectSeed={setSelectedSeedId}
          onAction={handleAction}
          onOpenShopSubTab={openShop}
          onClose={() => setTrayPlot(null)}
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
            garden={garden}
            selectedPlot={seenGarden.plots[selectedPlotIndex] ?? seenGarden.plots[0]}
            activeTier={activeTier}
            initialGardenSub={gardenSub}
            initialAirshipSub={airshipSub}
            initialDecorSlot={decorSlot}
            neighbors={isZen && !campaignRun ? session.neighbors : []}
            visitingNeighbor={visitingNeighbor}
            submittingScore={session.busy}
            onAction={(action) => {
              // The seed chosen in the shop is also the one the "Gieo" button and swipes use.
              if (action.plantId && (action.type === 'plant' || action.type === 'batch_plant')) {
                setSelectedSeedId(action.plantId);
              }
              handleAction(action);
            }}
            onVisitNeighbor={(id) => {
              void session.visitNeighbor(id).then((ok) => {
                if (!ok) return;
                selectTier(0);
                setActiveDock('community');
              });
            }}
            onLeaveNeighbor={leaveNeighbor}
            onNeighborInteract={(kind, plotIndex) => void session.interactNeighbor(kind, plotIndex)}
            onStartCampaignStage={isZen && !campaignRun ? startStage : undefined}
            onSaveLeaderboard={isZen && !campaignRun ? () => void session.saveZenScore() : undefined}
          />
        </aside>
      )}

      <div className="sg-bottom-stack">
        <SkygardenActionBar
          garden={seenGarden}
          activeTier={activeTier}
          isVisiting={visitingNeighbor !== null}
          selectedSeedId={selectedSeedId}
          onSelectTier={selectTier}
          onUnlockTier={(tierIndex) => {
            if (handleAction({ type: 'unlock_tier', tierIndex })) selectTier(tierIndex);
          }}
          onAction={handleAction}
          onPickSeed={() => {
            const empty = garden.plots.findIndex(
              (p, i) => Math.floor(i / SKYGARDEN_PLOTS_PER_TIER) === activeTier && p.potId && !p.plantId,
            );
            if (empty >= 0) holdPlot(empty);
          }}
        />
        <SkygardenBottomDock
          activeDock={activeDock}
          badges={badges}
          onToggleDock={(dock) => {
            play('ui_click');
            setTrayPlot(null);
            setActiveDock((prev) => (prev === dock ? null : dock));
          }}
        />
      </div>

      <SkygardenOfflineModal
        summary={campaignRun ? null : session.offlineSummary}
        onCollectAndClose={() => {
          const plotIndices = garden.plots
            .filter((p) => p.plantId && p.progress >= SKYGARDEN_PROGRESS_MAX)
            .map((p) => p.plotIndex);
          session.setOfflineSummary(null);
          if (plotIndices.length > 0) handleAction({ type: 'batch_harvest', plotIndices });
        }}
        onCloseOnly={() => session.setOfflineSummary(null)}
      />
      <SkygardenCampaignResultModal
        run={campaignRun}
        previousStars={session.campaignPrevStars}
        onStart={startStage}
        onReturnGarden={leaveCampaign}
      />
      <SkygardenMatchResultModal
        match={match}
        ranking={session.ranking}
        selfId={session.selfId}
        envelope={session.envelope}
        rematchOffered={session.rematchOffered}
        busy={session.busy}
        onRematch={() => void session.rematch()}
        onExit={session.exit}
      />
      <SkygardenVisualGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
