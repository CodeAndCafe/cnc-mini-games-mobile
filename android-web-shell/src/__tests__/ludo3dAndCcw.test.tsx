import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLudoDiceAtlasCanvas,
  LUDO_ATLAS_SIZE,
  renderLudoBoardAtlas,
} from '../components/ludo/board3d/ludoBoardAtlas';
import {
  buildLudoOrbitViewProj,
  createHorseCollarMesh,
  createLudoCrownMesh,
  createLudoDiceCubeMesh,
  createLudoOrbitScratch,
  createLudoStairTopsMesh,
  createSculptedHorseMesh,
  unprojectLudoRayToBoardPlane,
} from '../components/ludo/board3d/ludoWebglGeometry';
import { canvasToWorldXZ, worldXZToCanvas } from '../components/ludo/board3d/ludoWebglScene';
import { chooseLudoBotMove } from '../components/ludo/ludoAi';
import {
  createLudoVisualTimeline,
  getActiveHorsePose,
  ingestLudoEvents,
  isLudoTimelineBusy,
  stepLudoVisualTimeline,
} from '../components/ludo/ludoAnimations';
import {
  computeBoardMetrics,
  getHorseFacingYaw,
  getTrackPipColor,
  LUDO_HOME_COORDS,
  LUDO_PADDOCK_RECTS,
  LUDO_TRACK_COORDS,
  project25dPoint,
  unproject25dPoint,
} from '../components/ludo/ludoBoardLayout';
import { applyLudoMove, createLocalLudoMatch, rollLudoDice } from '../components/ludo/ludoEngine';
import { LudoGameOverlay } from '../components/ludo/LudoGameOverlay';
import { renderLudoFrame } from '../components/ludo/ludoRenderer';
import {
  LUDO_CAMERA_MODE_STORAGE_KEY,
  LUDO_HOME_ENTRY,
  LUDO_SEAT_ORDER,
  LUDO_SEAT_START,
  LUDO_TRACK_LENGTH,
  readPersistedLudoCameraMode,
  writePersistedLudoCameraMode,
  type LudoOverlayConfig,
} from '../components/ludo/ludoTypes';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function makeConfig(overrides?: Partial<LudoOverlayConfig>): LudoOverlayConfig {
  return {
    mode: 'classic_vn',
    boardTheme: 'royal_wood',
    maxPlayers: 4,
    aiDifficulty: 'hard',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-ccw-self',
    playerName: 'Kỳ Thủ Đỏ',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-ccw-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function createMock2d(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 24 })),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    setLineDash: vi.fn(),
    lineDashOffset: 0,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;
}

function listFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFilesRecursive(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

describe('Canonical Vietnamese CCW Co Ca Ngua Rules & 3D/2.5D/2D Graphics', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('locks canonical Vietnamese CCW board geometry: corners, spawns, gates, 90-deg CCW symmetry, and quadrant pip colors', () => {
    expect(LUDO_SEAT_ORDER).toEqual(['red', 'blue', 'yellow', 'green']);
    expect(LUDO_SEAT_START).toEqual({ red: 0, blue: 14, yellow: 28, green: 42 });
    expect(LUDO_HOME_ENTRY).toEqual({ red: 55, blue: 13, yellow: 27, green: 41 });

    // Corner stables match reference PNG: Blue TL, Red TR, Yellow BL, Green BR
    expect(LUDO_PADDOCK_RECTS.blue).toEqual({ col: 0, row: 0, cols: 6, rows: 6 });
    expect(LUDO_PADDOCK_RECTS.red).toEqual({ col: 9, row: 0, cols: 6, rows: 6 });
    expect(LUDO_PADDOCK_RECTS.yellow).toEqual({ col: 0, row: 9, cols: 6, rows: 6 });
    expect(LUDO_PADDOCK_RECTS.green).toEqual({ col: 9, row: 9, cols: 6, rows: 6 });

    // Exact spawn & gate cells
    expect(LUDO_TRACK_COORDS[0]).toEqual({ col: 14, row: 6 });
    expect(LUDO_TRACK_COORDS[14]).toEqual({ col: 6, row: 0 });
    expect(LUDO_TRACK_COORDS[28]).toEqual({ col: 0, row: 8 });
    expect(LUDO_TRACK_COORDS[42]).toEqual({ col: 8, row: 14 });
    expect(LUDO_TRACK_COORDS[55]).toEqual({ col: 14, row: 7 });
    expect(LUDO_TRACK_COORDS[13]).toEqual({ col: 7, row: 0 });
    expect(LUDO_TRACK_COORDS[27]).toEqual({ col: 0, row: 7 });
    expect(LUDO_TRACK_COORDS[41]).toEqual({ col: 7, row: 14 });

    // Verify 90-degree CCW rotational symmetry (row, col) -> (14 - col, row) across all 56 track cells
    for (let i = 0; i < 14; i += 1) {
      const r = LUDO_TRACK_COORDS[i];
      const b = LUDO_TRACK_COORDS[i + 14];
      const y = LUDO_TRACK_COORDS[i + 28];
      const g = LUDO_TRACK_COORDS[i + 42];
      expect(b).toEqual({ col: r.row, row: 14 - r.col });
      expect(y).toEqual({ col: b.row, row: 14 - b.col });
      expect(g).toEqual({ col: y.row, row: 14 - y.col });
    }

    // Home ladders 1..6 point inward toward center (7,7)
    expect(LUDO_HOME_COORDS.red[0]).toEqual({ col: 13, row: 7 });
    expect(LUDO_HOME_COORDS.red[5]).toEqual({ col: 8, row: 7 });
    expect(LUDO_HOME_COORDS.blue[0]).toEqual({ col: 7, row: 1 });
    expect(LUDO_HOME_COORDS.blue[5]).toEqual({ col: 7, row: 6 });
    expect(LUDO_HOME_COORDS.yellow[0]).toEqual({ col: 1, row: 7 });
    expect(LUDO_HOME_COORDS.yellow[5]).toEqual({ col: 6, row: 7 });
    expect(LUDO_HOME_COORDS.green[0]).toEqual({ col: 7, row: 13 });
    expect(LUDO_HOME_COORDS.green[5]).toEqual({ col: 7, row: 8 });

    // Exact 14-pip quadrant coloring
    expect(getTrackPipColor(55)).toBe('red');
    expect(getTrackPipColor(0)).toBe('red');
    expect(getTrackPipColor(12)).toBe('red');
    expect(getTrackPipColor(13)).toBe('blue');
    expect(getTrackPipColor(26)).toBe('blue');
    expect(getTrackPipColor(27)).toBe('yellow');
    expect(getTrackPipColor(40)).toBe('yellow');
    expect(getTrackPipColor(41)).toBe('green');
    expect(getTrackPipColor(54)).toBe('green');
    expect(Number.isFinite(getHorseFacingYaw({ index: 0, zone: 'track', steps: 0, trackPos: 0, homeRank: 0, locked: false, shielded: false }, 'red'))).toBe(true);
  });

  it('enforces canonical Vietnamese blocking (can ngua), exact single-die capture, doorway stop, step-by-step climbing, and landing knockback animation', () => {
    const st = createLocalLudoMatch(makeConfig({ mode: 'classic_vn', maxPlayers: 4 }), 901);
    const red = st.players[0];
    const blue = st.players[1];
    const yellow = st.players[2];

    // Rule 1: Friendly horse at track 2 blocks Red horse 0 from jumping past track 2; Blue at track 4 is exact-captured by Red horse 1 with single die 2
    red.horses[0] = { index: 0, zone: 'track', steps: 1, trackPos: 1, homeRank: 0, locked: false, shielded: false };
    red.horses[1] = { index: 1, zone: 'track', steps: 2, trackPos: 2, homeRank: 0, locked: false, shielded: false };
    blue.horses[0] = { index: 0, zone: 'track', steps: 46, trackPos: 4, homeRank: 0, locked: false, shielded: false };
    yellow.horses[0] = { index: 0, zone: 'track', steps: 34, trackPos: 6, homeRank: 0, locked: false, shielded: false };

    // Roll 2-4: Horse 0 cannot jump over own Horse 1@2; Horse 1 captures Blue@4 with exact die 2, CANNOT jump over Blue@4 with die 4 or combined 6!
    rollLudoDice(st, [2, 4]);
    expect(st.legalMoves.filter((m) => m.horseIndex === 0)).toHaveLength(0);
    const exactCap = st.legalMoves.find((m) => m.horseIndex === 1 && m.actionType === 'move_die' && m.dieValue === 2);
    expect(exactCap).toBeDefined();
    expect(exactCap?.willCapture).toBe(true);
    expect(exactCap?.captureTargets?.map((c) => c.trackPos)).toEqual([4]);
    expect(exactCap?.labelVi).toContain('ĐÁ NGỰA (XX 2)');
    expect(st.legalMoves.find((m) => m.horseIndex === 1 && m.dieValue === 4)).toBeUndefined();
    expect(st.legalMoves.find((m) => m.horseIndex === 1 && m.actionType === 'move_combined')).toBeUndefined();

    // AI picks exact single-die capture!
    const aiPick = chooseLudoBotMove(st, 'hard');
    expect(aiPick?.id).toBe(exactCap?.id);

    // Execute capture -> Blue@4 returns to stable, NO capture bonus turn earned (Rule 4)!
    applyLudoMove(st, { moveId: exactCap!.id });
    expect(red.horses[1].trackPos).toBe(4);
    expect(blue.horses[0].zone).toBe('stable');
    expect(yellow.horses[0].trackPos).toBe(6);
    expect(red.captures).toBe(1);
    expect(st.totalCaptures).toBe(1);
    expect(st.bonusTurnPending).toBe(false);

    // Timeline plays landing knockback back to stable when Red lands on track 4
    const tl = createLudoVisualTimeline(0);
    const metrics = computeBoardMetrics(720, 720);
    ingestLudoEvents(tl, st.lastEvents);
    let sawKnockback = false;
    for (let i = 0; i < 120; i += 1) {
      stepLudoVisualTimeline(tl, 1 / 60, 1.5, metrics, true, false);
      if (tl.activeKnockbacks.length >= 1) {
        sawKnockback = true;
        const kb = tl.activeKnockbacks[0];
        expect(getActiveHorsePose(tl, kb.playerId, kb.horseIndex, metrics)).not.toBeNull();
      }
    }
    expect(sawKnockback).toBe(true);
    expect(isLudoTimelineBusy(tl)).toBe(false);

    // Rule 2: Mandatory doorway stop at steps === 55; cannot overshoot 55 into home stairs from steps === 53!
    red.horses[0] = { index: 0, zone: 'track', steps: 53, trackPos: 53, homeRank: 0, locked: false, shielded: false };
    red.horses[1] = { index: 1, zone: 'stable', steps: -1, trackPos: -1, homeRank: 0, locked: false, shielded: false };
    yellow.horses[0] = { index: 0, zone: 'track', steps: 27, trackPos: 55, homeRank: 0, locked: false, shielded: false };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [4, 2]);
    // Die 4 overshoots 55 (illegal!); ONLY die 2 lands on doorway 55 (capturing Yellow@55), then remaining die 4 enters stair 4 directly!
    expect(st.legalMoves.find((m) => m.dieValue === 4)).toBeUndefined();
    const doorwayCap = st.legalMoves.find((m) => m.dieValue === 2 && m.targetTrack === 55);
    expect(doorwayCap?.willCapture).toBe(true);
    applyLudoMove(st, { moveId: doorwayCap!.id });
    expect(red.horses[0].zone).toBe('track');
    expect(red.horses[0].steps).toBe(55);
    expect(yellow.horses[0].zone).toBe('stable');

    // Remaining die 4 enters stair 4 directly from doorway 55!
    const enter4 = st.legalMoves.find((m) => m.targetHomeRank === 4);
    expect(enter4?.path).toHaveLength(4);
    applyLudoMove(st, { moveId: enter4!.id });
    expect(red.horses[0].zone).toBe('home');
    expect(red.horses[0].homeRank).toBe(4);
    expect(red.horses[0].steps).toBe(59);

    // Rule 3: Inside home at stair 4, roll [5, 6] climbs 4 -> 5 then 5 -> 6 (crowning!), still no bonus turn!
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [5, 6]);
    expect(st.legalMoves).toHaveLength(1);
    expect(st.legalMoves[0].dieValue).toBe(5);
    expect(st.legalMoves[0].targetHomeRank).toBe(5);
    expect(st.legalMoves[0].path).toHaveLength(1);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(red.horses[0].homeRank).toBe(5);
    expect(red.horses[0].steps).toBe(60);
    expect(st.legalMoves).toHaveLength(1);
    expect(st.legalMoves[0].dieValue).toBe(6);
    expect(st.legalMoves[0].willCrown).toBe(true);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(red.horses[0].locked).toBe(true);
    expect(red.horses[0].steps).toBe(61);
    expect(st.currentPlayerIndex).toBe(1);

    // Lucky boost2 landing-capture attaches following capture event and triggers knockback on arrival
    const luckyTl = createLudoVisualTimeline(0);
    ingestLudoEvents(luckyTl, [
      {
        seq: 1,
        type: 'tile_lucky',
        actorId: red.id,
        seatColor: 'red',
        horseIndex: 0,
        luckyKind: 'boost2',
        fromTrack: 10,
        toTrack: 11,
        path: [
          { zone: 'track', trackPos: 10 },
          { zone: 'track', trackPos: 11 },
        ],
      },
      {
        seq: 2,
        type: 'horse_capture',
        actorId: red.id,
        seatColor: 'red',
        horseIndex: 0,
        fromTrack: 11,
        toTrack: 11,
        capturedPlayerId: blue.id,
        capturedSeatColor: 'blue',
        capturedHorseIndex: 0,
      },
    ]);
    stepLudoVisualTimeline(luckyTl, 0.02, 1, metrics, true, false);
    expect(luckyTl.pendingStepCaptures).toHaveLength(1);
    for (let i = 0; i < 16; i += 1) {
      stepLudoVisualTimeline(luckyTl, 0.02, 1, metrics, true, false);
    }
    expect(luckyTl.activeKnockbacks.length).toBeGreaterThanOrEqual(1);
  });

  it('verifies 2.5D analytical projection round-trip, 3D sculpted horse mesh, ray-picking, atlas, and 3-mode switcher', async () => {
    // 1. 2.5D projection <-> unprojection round-trip precision
    const metrics = computeBoardMetrics(720, 720);
    for (const [x, y] of [[120, 140], [360, 360], [590, 560], [200, 610]]) {
      const proj = project25dPoint(x, y, 0, metrics);
      const back = unproject25dPoint(proj.x, proj.y, metrics);
      expect(Math.abs(back.x - x)).toBeLessThan(1e-6);
      expect(Math.abs(back.y - y)).toBeLessThan(1e-6);
    }

    // 2. Sculpted 3D Chess-Knight horse mesh, collar, crown, dice cube, and elevated 1..6 stair-top quads
    const horse = createSculptedHorseMesh();
    const collar = createHorseCollarMesh();
    const crown = createLudoCrownMesh();
    const dice = createLudoDiceCubeMesh();
    const stairTops = createLudoStairTopsMesh(
      LUDO_SEAT_ORDER.map((s) => LUDO_HOME_COORDS[s]),
      LUDO_ATLAS_SIZE,
    );
    expect(horse.positions.length).toBeGreaterThan(600);
    expect(horse.indices.length).toBeGreaterThan(900);
    expect(collar.indices.length).toBeGreaterThan(60);
    expect(crown.indices.length).toBe(18);
    expect(dice.indices.length).toBe(36);
    expect(stairTops.indices.length).toBe(24 * 6);
    expect(stairTops.positions[1]).toBeGreaterThan(0.08);
    expect(stairTops.uvs[0]).toBeGreaterThan(0);
    expect(stairTops.uvs[0]).toBeLessThan(1);

    // Narrow 640x360 landscape topbar hides secondary HUD chips to prevent horizontal clipping
    const ludoRespCss = fs.readFileSync(
      path.resolve(__dirname, '../components/ludo/ludoResponsive.css'),
      'utf8',
    );
    expect(ludoRespCss).toMatch(/@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-width:\s*820px\)/);
    expect(ludoRespCss).toContain('.ld-hud-strip');
    expect(ludoRespCss).toContain('min-width: 0;');

    // 3. Orbit camera framing (portrait aspect < 1 compensation) + ray-pick accuracy
    const cam = { yaw: 0, pitch: 0.92, dist: 15.2, targetX: 0, targetZ: 0 };
    const scratchPortrait = createLudoOrbitScratch();
    const scratchLandscape = createLudoOrbitScratch();
    buildLudoOrbitViewProj(cam, 0.55, scratchPortrait);
    buildLudoOrbitViewProj(cam, 1.6, scratchLandscape);
    // Portrait pulls eye further back to fit full 10x10 board cleanly
    expect(scratchPortrait.eye[1]).toBeGreaterThan(scratchLandscape.eye[1]);

    const rayCenter = unprojectLudoRayToBoardPlane(0, 0, cam, 1.0, 0);
    expect(rayCenter).not.toBeNull();
    expect(Math.abs(rayCenter!.x)).toBeLessThan(0.2);
    const atlasMetrics = computeBoardMetrics(LUDO_ATLAS_SIZE, LUDO_ATLAS_SIZE);
    const worldPt = canvasToWorldXZ(312, 640, atlasMetrics);
    const backCanvas = worldXZToCanvas(worldPt.x, worldPt.z, atlasMetrics);
    expect(Math.abs(backCanvas.x - 312)).toBeLessThan(1e-4);
    expect(Math.abs(backCanvas.y - 640)).toBeLessThan(1e-4);

    // 4. Camera mode persistence + 2.5D & 2D Canvas renders + graceful WebGL2 fallback in overlay
    expect(readPersistedLudoCameraMode()).toBe('3d');
    writePersistedLudoCameraMode('2.5d');
    expect(window.localStorage.getItem(LUDO_CAMERA_MODE_STORAGE_KEY)).toBe('2.5d');
    expect(readPersistedLudoCameraMode()).toBe('2.5d');
    window.localStorage.clear();

    const origGetCtx = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => createMock2d()) as unknown as typeof origGetCtx;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const st = createLocalLudoMatch(makeConfig(), 505);
    const tl = createLudoVisualTimeline(0);
    const ctx2d = createMock2d();
    renderLudoFrame(ctx2d, st, tl, 720, 720, { localActorId: st.players[0].id, selectedMoveId: null, hoveredHorseIndex: null, reducedMotion: false, perspective25d: false });
    renderLudoFrame(ctx2d, st, tl, 720, 720, { localActorId: st.players[0].id, selectedMoveId: null, hoveredHorseIndex: null, reducedMotion: false, perspective25d: true });
    expect(renderLudoBoardAtlas(st, st.players[0].id)).not.toBeNull();
    expect(createLudoDiceAtlasCanvas()).not.toBeNull();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    try {
      await act(async () => {
        root.render(React.createElement(LudoGameOverlay, { config: makeConfig(), onClose: () => {} }));
      });
      // Default '3d' gracefully falls back to '2.5d' when WebGL2 is unavailable in jsdom!
      const canvas = container.querySelector('[data-testid="ludo-canvas"]') as HTMLCanvasElement;
      expect(canvas).not.toBeNull();
      expect(canvas.getAttribute('data-camera-mode')).toBe('2.5d');

      const btn2d = container.querySelector('[data-testid="ludo-cam-2d"]') as HTMLButtonElement;
      await act(async () => {
        btn2d.click();
      });
      expect(window.localStorage.getItem(LUDO_CAMERA_MODE_STORAGE_KEY)).toBe('2d');
      expect(container.querySelector('[data-testid="ludo-canvas"]')?.getAttribute('data-camera-mode')).toBe('2d');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      HTMLCanvasElement.prototype.getContext = origGetCtx;
    }
  });

  it('enforces recursive <=850L cap, zero #f59e0b, zero backdrop-filter, zero em/en dashes across ludo/**/*', () => {
    const ludoRoot = path.resolve(__dirname, '../components/ludo');
    const files = listFilesRecursive(ludoRoot).filter((f) => /\.(ts|tsx|css)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(16);
    const amberHex = '#' + 'f59e0b';
    for (const abs of files) {
      const rel = path.relative(ludoRoot, abs);
      const src = fs.readFileSync(abs, 'utf8');
      const lines = src.split(/\r?\n/).length;
      expect(lines, `${rel} (${lines}L) > 850L`).toBeLessThanOrEqual(850);
      expect(src.toLowerCase(), `${rel} has forbidden amber`).not.toContain(amberHex);
      expect(src.toLowerCase(), `${rel} has backdrop-filter`).not.toContain('backdrop-filter');
      expect(src, `${rel} has em/en dash`).not.toMatch(/[\u2013\u2014]/);
      expect(src, `${rel} constructs direct AudioContext`).not.toMatch(/new\s+(?:window\.)?(?:webkit)?AudioContext\s*\(/);
    }
  });
});
