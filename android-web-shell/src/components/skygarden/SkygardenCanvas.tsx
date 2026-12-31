import { useEffect, useMemo, useRef } from 'react';
import { PLANT_BY_ID, POT_BY_ID } from './skygardenCatalog';
import { SKY_STAGE_ASSETS, buildSceneModel } from './skygardenScene';
import {
  SKYGARDEN_PLOTS_PER_TIER,
  SKYGARDEN_PROGRESS_MAX,
  type SkygardenState,
} from './skygardenTypes';
import type { HudTargetKey, HudTargetRectMap } from './skyEffects';
import type { SceneInsets } from './skyLayout';
import { SkyStage, type StageBurst, type SwipeMode } from './skyStage';

/** Phones with very dense screens gain nothing visible above this, only heat. */
const MAX_DPR = 2;

export interface SkygardenBurst extends Omit<StageBurst, 'slots'> {
  seq: number;
  plots?: number[];
}

export interface SkygardenCanvasProps {
  garden: SkygardenState;
  activeTier: number;
  selectedPlotIndex: number;
  /** Null while visiting, where the airship and the merchant do not appear. */
  visitorName: string | null;
  canSwipe: boolean;
  sheetOpen: boolean;
  insets: SceneInsets;
  burst: SkygardenBurst | null;
  getHudTargets: () => HudTargetRectMap;
  onHudArrive: (key: HudTargetKey) => void;
  onPlotTap: (plotIndex: number) => void;
  onPlotHold: (plotIndex: number) => void;
  onSwipe: (mode: SwipeMode, plotIndices: number[]) => void;
  onSwipeStep: (mode: SwipeMode, count: number) => void;
  onTierSwipe: (direction: 1 | -1) => void;
  onDecorTap: (slot: number) => void;
  onAirshipTap: () => void;
  onVisitorTap: () => void;
  onPetTap: () => void;
  onSkyTap: () => void;
}

function describePlot(garden: SkygardenState, index: number): string {
  const p = garden.plots[index];
  const name = `Ô ${(index % SKYGARDEN_PLOTS_PER_TIER) + 1}`;
  if (!p?.potId) return `${name}: chưa có chậu`;
  if (!p.plantId) return `${name}: ${POT_BY_ID[p.potId]?.nameVi ?? 'Chậu'}, trống`;
  const plant = PLANT_BY_ID[p.plantId]?.nameVi ?? 'Cây';
  if (p.pest !== 'none') return `${name}: ${plant} đang bị ${p.pest === 'crow' ? 'quạ' : 'sâu'} phá`;
  if (p.progress >= SKYGARDEN_PROGRESS_MAX) return `${name}: ${plant} đã chín`;
  return `${name}: ${plant}, lớn ${Math.floor(p.progress / 100)}%${p.watered ? '' : ', cần tưới'}`;
}

export function SkygardenCanvas(props: SkygardenCanvasProps) {
  const { garden, activeTier, selectedPlotIndex, visitorName, canSwipe, sheetOpen, insets, burst } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<SkyStage | null>(null);
  const model = useMemo(
    () => buildSceneModel(garden, activeTier, visitorName),
    [garden, activeTier, visitorName],
  );
  const base = activeTier * SKYGARDEN_PLOTS_PER_TIER;
  const selectedSlot =
    Math.floor(selectedPlotIndex / SKYGARDEN_PLOTS_PER_TIER) === activeTier ? selectedPlotIndex - base : -1;

  useEffect(() => {
    if (!canvasRef.current) return;
    const stage = new SkyStage(canvasRef.current, SKY_STAGE_ASSETS, MAX_DPR);
    stageRef.current = stage;
    return () => {
      stage.destroy();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!stageRef.current) return;
    stageRef.current.handlers = {
      onPlotTap: (slot) => props.onPlotTap(base + slot),
      onPlotHold: (slot) => props.onPlotHold(base + slot),
      onSwipe: (mode, slots) => props.onSwipe(mode, slots.map((s) => base + s)),
      onSwipeStep: props.onSwipeStep,
      onTierSwipe: props.onTierSwipe,
      onDecorTap: props.onDecorTap,
      onAirshipTap: props.onAirshipTap,
      onVisitorTap: props.onVisitorTap,
      onPetTap: props.onPetTap,
      onSkyTap: props.onSkyTap,
      onHudArrive: props.onHudArrive,
      getHudTargets: props.getHudTargets,
    };
  });

  useEffect(() => {
    stageRef.current?.update({ model, selectedSlot, canSwipe, sheetOpen, insets });
  }, [model, selectedSlot, canSwipe, sheetOpen, insets]);

  const lastSeqRef = useRef(0);
  useEffect(() => {
    if (!burst || burst.seq === lastSeqRef.current) return;
    lastSeqRef.current = burst.seq;
    const slots = burst.plots
      ?.filter((i) => i >= base && i < base + SKYGARDEN_PLOTS_PER_TIER)
      .map((i) => i - base);
    if (burst.plots?.length && !slots?.length) return;
    stageRef.current?.burst({ ...burst, slots });
  }, [base, burst]);

  return (
    <div className="sg-canvas-wrap">
      <canvas ref={canvasRef} aria-hidden="true" className="sg-canvas-el" />
      {/* The same eight plots for TalkBack and keyboards. */}
      <div role="group" aria-label={`Các chậu cây ở tầng ${activeTier + 1}`} className="sg-plot-keys">
        {model.plots.map((_, slot) => (
          <button
            key={slot}
            type="button"
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) stageRef.current?.focus(slot);
            }}
            onBlur={() => stageRef.current?.focus(-1)}
            onClick={() => props.onPlotTap(base + slot)}
            onContextMenu={(e) => {
              e.preventDefault();
              props.onPlotHold(base + slot);
            }}
          >
            {describePlot(garden, base + slot)}
          </button>
        ))}
      </div>
    </div>
  );
}
