import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  LUDO_BOARD_THEMES,
  LUDO_HOME_COORDS,
  LUDO_TRACK_COORDS,
  LUDO_THEME_ORDER,
} from '../components/ludo/ludoBoardLayout';
import {
  applyLudoMove,
  buildLudoScoreReport,
  computeLudoLegalMoves,
  createLocalLudoMatch,
  rollLudoDice,
  toVerifiableLudoState,
} from '../components/ludo/ludoEngine';
import { LudoGameOverlay } from '../components/ludo/LudoGameOverlay';
import {
  parseLudoOnlineState,
  postLudoAction,
  postLudoLeaveRoom,
  postLudoRematch,
  postLudoStepAi,
  subscribeLudoRoomStream,
} from '../components/ludo/ludoOnlineClient';
import { renderLudoFrame } from '../components/ludo/ludoRenderer';
import {
  LUDO_BOOST_TILES,
  LUDO_LUCKY_TILES,
  LUDO_SAFE_STARS,
  LUDO_SEAT_START,
  LUDO_TRACK_LENGTH,
  parseLudoOverlayConfig,
  type LudoOverlayConfig,
  type LudoOverlayScoreReport,
} from '../components/ludo/ludoTypes';
import { verifyLudoResult } from '../lib/gameResultVerifier';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function makeConfig(overrides?: Partial<LudoOverlayConfig>): LudoOverlayConfig {
  return {
    mode: 'classic_vn',
    boardTheme: 'royal_wood',
    maxPlayers: 4,
    aiDifficulty: 'medium',
    isSoloAi: true,
    playerType: 'guest',
    playerId: 'p-ludo-self',
    playerName: 'Kỳ Thủ Đỏ',
    isGuest: true,
    apiBaseUrl: 'https://api-mini-games.codeandcafe.com',
    myPlayerId: 'p-ludo-self',
    locale: 'vi',
    theme: 'dark',
    themePreset: 'apple-glass',
    ...overrides,
  };
}

function createMockCanvas2d(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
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
    measureText: vi.fn(() => ({ width: 28 })),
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

describe('Co Ca Ngua HD (Ludo) Engine, Geometry, AI, Animations, SSE & Overlay', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates 56-tile Vietnamese board geometry, safe stars, home stairs, and parseLudoOverlayConfig', () => {
    expect(LUDO_TRACK_COORDS).toHaveLength(LUDO_TRACK_LENGTH);
    expect(LUDO_SAFE_STARS).toEqual([6, 20, 34, 48]);
    expect(LUDO_BOOST_TILES).toEqual([4, 18, 32, 46]);
    expect(LUDO_LUCKY_TILES).toEqual([10, 24, 38, 52]);
    expect(LUDO_SEAT_START).toEqual({ red: 0, blue: 14, yellow: 28, green: 42 });

    // Every adjacent pair on the 56-tile loop has Manhattan distance === 1 and unique coordinates
    const seen = new Set<string>();
    for (let i = 0; i < LUDO_TRACK_LENGTH; i += 1) {
      const a = LUDO_TRACK_COORDS[i];
      const b = LUDO_TRACK_COORDS[(i + 1) % LUDO_TRACK_LENGTH];
      const key = `${a.col},${a.row}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      expect(Math.abs(a.col - b.col) + Math.abs(a.row - b.row)).toBe(1);
    }

    // Home stairs (1..6) for all 4 colors have 6 unique cells not overlapping outer track
    for (const color of ['red', 'yellow', 'green', 'blue'] as const) {
      expect(LUDO_HOME_COORDS[color]).toHaveLength(6);
      for (const c of LUDO_HOME_COORDS[color]) {
        expect(seen.has(`${c.col},${c.row}`)).toBe(false);
      }
    }

    // Seat allocation (Canonical Vietnamese CCW): 2P = red + yellow (opposite corners), 3P = red/blue/yellow, 4P = all 4
    expect(createLocalLudoMatch(makeConfig({ maxPlayers: 2 }), 1).players.map((p) => p.seatColor)).toEqual([
      'red',
      'yellow',
    ]);
    expect(createLocalLudoMatch(makeConfig({ maxPlayers: 3 }), 1).players.map((p) => p.seatColor)).toEqual([
      'red',
      'blue',
      'yellow',
    ]);
    expect(createLocalLudoMatch(makeConfig({ maxPlayers: 4 }), 1).players.map((p) => p.seatColor)).toEqual([
      'red',
      'blue',
      'yellow',
      'green',
    ]);

    // parseLudoOverlayConfig accepts 3-key defaults cleanly
    const parsed = parseLudoOverlayConfig(
      { mode: 'turbo_arcade', boardTheme: 'neon_arcade', maxPlayers: 2, aiDifficulty: 'hard' },
      { locale: 'vi', theme: 'dark', themePreset: 'apple-glass' },
    );
    expect(parsed.mode).toBe('turbo_arcade');
    expect(parsed.boardTheme).toBe('neon_arcade');
    expect(parsed.maxPlayers).toBe(2);
    expect(parsed.aiDifficulty).toBe('hard');
    expect(parsed.isSoloAi).toBe(true);
    expect(LUDO_THEME_ORDER).toHaveLength(4);
    expect(Object.keys(LUDO_BOARD_THEMES)).toHaveLength(4);
  });

  it('enforces classic_vn 2-dice deploy (Double or 1-6), single/combined moves, bonus turn, and 3-double bust', () => {
    const st = createLocalLudoMatch(makeConfig({ mode: 'classic_vn', maxPlayers: 2 }), 101);
    const red = st.players[0];

    // Non-double / non-1-6 roll (e.g., 2-4) with all horses in stable -> no legal moves, advances turn
    rollLudoDice(st, [2, 4]);
    expect(st.currentPlayerIndex).toBe(1);

    // Give turn back to red and roll 1-6 -> deploy allowed!
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [1, 6]);
    expect(st.phase).toBe('selecting');
    const deployMove = st.legalMoves.find((m) => m.actionType === 'deploy');
    expect(deployMove).toBeDefined();
    expect(deployMove?.targetTrack).toBe(0);

    // Deploy horse 0 -> gets bonus turn because of 1-6!
    applyLudoMove(st, { moveId: deployMove!.id });
    expect(red.horses[0].zone).toBe('track');
    expect(red.horses[0].trackPos).toBe(0);
    expect(red.horses[0].steps).toBe(0);
    expect(st.currentPlayerIndex).toBe(0);
    expect(st.phase).toBe('rolling');

    // Roll 2-5 -> single die (2), single die (5), and combined (7) are all legal!
    rollLudoDice(st, [2, 5]);
    expect(st.legalMoves.some((m) => m.actionType === 'move_die' && m.dieValue === 2)).toBe(true);
    expect(st.legalMoves.some((m) => m.actionType === 'move_die' && m.dieValue === 5)).toBe(true);
    const combined = st.legalMoves.find((m) => m.actionType === 'move_combined' && m.dieValue === 7);
    expect(combined).toBeDefined();
    expect(combined?.path).toHaveLength(7);

    // Use single die 2 first, then remaining die 5 stays available!
    const move2 = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 2)!;
    applyLudoMove(st, { moveId: move2.id });
    expect(red.horses[0].steps).toBe(2);
    expect(st.phase).toBe('selecting');
    expect(st.diceRemaining).toEqual([5]);
    const move5 = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 5)!;
    applyLudoMove(st, { moveId: move5.id });
    expect(red.horses[0].steps).toBe(7);
    expect(st.currentPlayerIndex).toBe(1);

    // 3 consecutive doubles bust!
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    st.consecutiveDoubles = 2;
    rollLudoDice(st, [4, 4]);
    expect(st.currentPlayerIndex).toBe(1);
    expect(st.consecutiveDoubles).toBe(0);
    expect(st.lastEvents.some((e) => e.type === 'dice_roll' && e.isBust === true)).toBe(true);
  });

  it('enforces canonical 4 rules: strict blocking, exact single-die capture, doorway stop at 55, step-by-step stair climb, no capture/crown bonus roll, and 6->5->4->3 win', () => {
    const st = createLocalLudoMatch(makeConfig({ mode: 'classic_vn', maxPlayers: 2 }), 202);
    const red = st.players[0];
    const green = st.players[1];

    // Rule 1: Strict outer-track blocking ("can ngua") & exact single-die capture only (no jump/sweep, no move_combined capture)
    red.horses[0] = { index: 0, zone: 'track', steps: 3, trackPos: 3, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 33, trackPos: 5, homeRank: 0, locked: false, shielded: false };

    // Roll 2-4: die 2 lands ON opponent at track 5 (exact CAPTURE!), die 4 and combined 6 are BLOCKED by Green@5!
    rollLudoDice(st, [2, 4]);
    const capMove = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 2);
    const jumpMove4 = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 4);
    const jumpCombined = st.legalMoves.find((m) => m.actionType === 'move_combined');
    expect(capMove?.willCapture).toBe(true);
    expect(capMove?.targetTrack).toBe(5);
    expect(jumpMove4).toBeUndefined();
    expect(jumpCombined).toBeUndefined();

    // Execute exact capture -> green horse returns to stable, red earns capture, NO capture bonus turn (Rule 4)!
    applyLudoMove(st, { moveId: capMove!.id });
    expect(green.horses[0].zone).toBe('stable');
    expect(green.timesCaptured).toBe(1);
    expect(red.captures).toBe(1);
    expect(st.bonusTurnPending).toBe(false);
    expect(st.lastEvents.some((e) => e.type === 'horse_capture' && e.capturedPlayerId === green.id)).toBe(true);
    // Remaining die 4 moves 5 -> 9, then turn passes cleanly to opponent (no capture bonus roll!)
    const rem4 = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 4);
    expect(rem4?.targetTrack).toBe(9);
    applyLudoMove(st, { moveId: rem4!.id });
    expect(st.currentPlayerIndex).toBe(1);

    // Rule 1b: Combined (d1+d2) NEVER captures at landing, whereas sequential single-die d1 then d2 DOES capture!
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    red.horses[0] = { index: 0, zone: 'track', steps: 1, trackPos: 1, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 35, trackPos: 7, homeRank: 0, locked: false, shielded: false };
    rollLudoDice(st, [2, 4]);
    expect(st.legalMoves.find((m) => m.actionType === 'move_combined')).toBeUndefined();
    const step2 = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 2)!;
    applyLudoMove(st, { moveId: step2.id });
    const seqCap4 = st.legalMoves.find((m) => m.actionType === 'move_die' && m.dieValue === 4);
    expect(seqCap4?.willCapture).toBe(true);
    expect(seqCap4?.targetTrack).toBe(7);
    applyLudoMove(st, { moveId: seqCap4!.id });
    expect(green.horses[0].zone).toBe('stable');
    expect(st.currentPlayerIndex).toBe(1);

    // Rule 1c: Own horse also blocks jumping past on outer track, and Safe Star (6) allows peaceful co-occupancy without jumping past
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    red.horses[0] = { index: 0, zone: 'track', steps: 4, trackPos: 4, homeRank: 0, locked: false, shielded: false };
    red.horses[1] = { index: 1, zone: 'track', steps: 12, trackPos: 12, homeRank: 0, locked: false, shielded: false };
    red.horses[2] = { index: 2, zone: 'track', steps: 14, trackPos: 14, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 34, trackPos: 6, homeRank: 0, locked: false, shielded: false };
    rollLudoDice(st, [2, 4]);
    const starMove = st.legalMoves.find((m) => m.horseIndex === 0 && m.dieValue === 2);
    expect(starMove?.targetTrack).toBe(6);
    expect(starMove?.willCapture).toBe(false);
    // Horse 0 cannot jump over Green@SafeStar6 with die 4; Horse 1 cannot jump over own Horse 2@14 with die 4
    expect(st.legalMoves.find((m) => m.horseIndex === 0 && m.dieValue === 4)).toBeUndefined();
    expect(st.legalMoves.find((m) => m.horseIndex === 1 && m.dieValue === 4)).toBeUndefined();
    applyLudoMove(st, { moveId: starMove!.id });
    expect(green.horses[0].zone).toBe('track');
    expect(green.horses[0].trackPos).toBe(6);

    // Rule 2 & 3 & 4: Mandatory doorway stop at steps === 55, direct entry d, step-by-step climbing k -> k+1, no extra roll on 6-2 or crown!
    red.horses[0] = { index: 0, zone: 'track', steps: 53, trackPos: 53, homeRank: 0, locked: false, shielded: false };
    red.horses[1] = { index: 1, zone: 'stable', steps: -1, trackPos: -1, homeRank: 0, locked: false, shielded: false };
    red.horses[2] = { index: 2, zone: 'stable', steps: -1, trackPos: -1, homeRank: 0, locked: false, shielded: false };
    red.horses[3] = { index: 3, zone: 'stable', steps: -1, trackPos: -1, homeRank: 0, locked: false, shielded: false };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    // Roll [2, 6]: NOT doubles and NOT 1-6 -> NO extra roll! Die 6 cannot overshoot 55; ONLY die 2 lands on doorway 55!
    rollLudoDice(st, [2, 6]);
    expect(st.bonusTurnPending).toBe(false);
    expect(st.legalMoves).toHaveLength(1);
    expect(st.legalMoves[0].dieValue).toBe(2);
    expect(st.legalMoves[0].targetTrack).toBe(55);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(red.horses[0].steps).toBe(55);
    // Remaining die 6 enters directly from doorway onto stair 6 and crowns -> still NO extra roll (Rule 4)!
    expect(st.legalMoves).toHaveLength(1);
    expect(st.legalMoves[0].targetHomeRank).toBe(6);
    expect(st.legalMoves[0].path).toHaveLength(6);
    expect(st.legalMoves[0].willCrown).toBe(true);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(red.horses[0].locked).toBe(true);
    expect(red.horses[0].steps).toBe(61);
    expect(red.horsesFinished).toBe(1);
    expect(st.currentPlayerIndex).toBe(1);

    // Rule 3b: Inside home stairs (zone === 'home', !locked) must climb strictly 1 rung k -> k+1 using exact single die === k+1
    red.horses[1] = { index: 1, zone: 'track', steps: 55, trackPos: 55, homeRank: 0, locked: false, shielded: false };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    // From doorway 55, roll [2, 3]: combined 5 forbidden; die 2 enters stair 2, then remaining die 3 climbs 2 -> 3!
    rollLudoDice(st, [2, 3]);
    expect(st.legalMoves.find((m) => m.actionType === 'move_combined')).toBeUndefined();
    const enter2 = st.legalMoves.find((m) => m.targetHomeRank === 2)!;
    expect(enter2.path).toHaveLength(2);
    applyLudoMove(st, { moveId: enter2.id });
    expect(red.horses[1].zone).toBe('home');
    expect(red.horses[1].homeRank).toBe(2);
    expect(red.horses[1].steps).toBe(57);
    const climb3 = st.legalMoves.find((m) => m.targetHomeRank === 3);
    expect(climb3).toBeDefined();
    expect(climb3?.path).toHaveLength(1);
    applyLudoMove(st, { moveId: climb3!.id });
    expect(red.horses[1].homeRank).toBe(3);
    expect(red.horses[1].steps).toBe(58); // 55 + 3, NEVER 57 + 3!

    // At homeRank 3, rolling [1, 5] has ZERO legal moves (only exact die 4 can climb 3 -> 4!)
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [1, 5]);
    expect(st.currentPlayerIndex).toBe(1);

    // Home stair descending crown lock 6 -> 5 -> 4 -> 3 wins the match!
    red.horses[0] = { index: 0, zone: 'home', steps: 61, trackPos: -1, homeRank: 6, locked: true, shielded: false };
    red.horses[1] = { index: 1, zone: 'home', steps: 60, trackPos: -1, homeRank: 5, locked: true, shielded: false };
    red.horses[2] = { index: 2, zone: 'home', steps: 59, trackPos: -1, homeRank: 4, locked: true, shielded: false };
    red.horses[3] = { index: 3, zone: 'track', steps: 55, trackPos: 55, homeRank: 0, locked: false, shielded: false };
    red.horsesFinished = 3;
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';

    // Rolling 3-4: die 4 overshoots nextCrown 3 (rank 4 is locked), so only die 3 enters directly to rank 3 and WINS!
    rollLudoDice(st, [3, 4]);
    expect(st.legalMoves).toHaveLength(1);
    expect(st.legalMoves[0].targetHomeRank).toBe(3);
    expect(st.legalMoves[0].willCrown).toBe(true);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });

    expect(red.horses[3].locked).toBe(true);
    expect(red.horsesFinished).toBe(4);
    expect(st.phase).toBe('finished');
    expect(st.winnerId).toBe(red.id);
    expect(st.lastEvents.some((e) => e.type === 'match_win')).toBe(true);

    // Verifier & ScoreReport pass cleanly!
    const verified = verifyLudoResult(toVerifiableLudoState(st), {
      localActorId: red.id,
      isOnline: false,
      rematchKey: 0,
    });
    expect(verified.integrityPassed).toBe(true);
    expect(verified.outcome).toBe('win');
    const report = buildLudoScoreReport(st, makeConfig(), verified, red.id, true);
    expect(report.game).toBe('ludo');
    expect(report.won).toBe(true);
    expect(report.horsesFinished).toBe(4);
    expect(report.dedupeKey).toBe(verified.dedupeKey);
  });

  it('supports turbo_arcade 1-die deploy on 1 or 6, Boost +3 blocking, Lucky tiles, and Shield immunity', () => {
    const st = createLocalLudoMatch(makeConfig({ mode: 'turbo_arcade', maxPlayers: 2 }), 303);
    const red = st.players[0];
    const green = st.players[1];

    // Deploy on 1 in turbo_arcade
    rollLudoDice(st, [1]);
    expect(st.legalMoves.some((m) => m.actionType === 'deploy')).toBe(true);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(red.horses[0].trackPos).toBe(0);

    // Land on Boost Tile 4 -> automatically boosts +3 to tile 7!
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [4]);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(red.horses[0].trackPos).toBe(7);
    expect(red.horses[0].steps).toBe(7);
    expect(st.lastEvents.some((e) => e.type === 'tile_boost' && e.toTrack === 7)).toBe(true);

    // Land on Lucky Tile 10 -> triggers tile_lucky event
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [3]);
    applyLudoMove(st, { moveId: st.legalMoves[0].id });
    expect(st.lastEvents.some((e) => e.type === 'tile_lucky')).toBe(true);

    // Shielded opponent on non-safe tile blocks landing (matches Go rules.go)
    red.horses[0] = { index: 0, zone: 'track', steps: 1, trackPos: 1, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 31, trackPos: 3, homeRank: 0, locked: false, shielded: true };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [2]);
    const blockedMv = computeLudoLegalMoves(st).find((m) => m.targetTrack === 3);
    expect(blockedMv).toBeUndefined();
    expect(green.horses[0].zone).toBe('track');

    // Shielded opponent on Safe Star (6) allows peaceful co-occupancy without capture
    red.horses[0] = { index: 0, zone: 'track', steps: 4, trackPos: 4, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 34, trackPos: 6, homeRank: 0, locked: false, shielded: true };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [2]);
    const starMv = computeLudoLegalMoves(st).find((m) => m.targetTrack === 6);
    expect(starMv?.willCapture).toBe(false);
    applyLudoMove(st, { moveId: starMv!.id });
    expect(red.horses[0].trackPos).toBe(6);
    expect(green.horses[0].zone).toBe('track');

    // 3 consecutive 6s in turbo_arcade busts turn (matching Go engine.go)
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.consecutiveDoubles = 2;
    st.phase = 'rolling';
    rollLudoDice(st, [6]);
    expect(st.currentPlayerIndex).toBe(1);
    expect(st.lastEvents.some((e) => e.isBust)).toBe(true);

    // Turbo Boost +3 respects strict blocking: stops peacefully ON Safe Star (6) instead of jumping over opponent to 7
    red.horses[0] = { index: 0, zone: 'track', steps: 3, trackPos: 3, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 34, trackPos: 6, homeRank: 0, locked: false, shielded: false };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.consecutiveDoubles = 0;
    st.phase = 'rolling';
    rollLudoDice(st, [1]);
    const boostMove = st.legalMoves.find((m) => m.actionType === 'move_die' && m.horseIndex === 0);
    expect(boostMove).toBeDefined();
    applyLudoMove(st, { moveId: boostMove!.id });
    expect(red.horses[0].trackPos).toBe(6);
    expect(green.horses[0].zone).toBe('track');

    // Turbo Boost +3 hitting an unshielded non-Safe opponent at 5 stops at 5, captures them, and grants NO extra roll (Rule 4)
    red.horses[0] = { index: 0, zone: 'track', steps: 3, trackPos: 3, homeRank: 0, locked: false, shielded: false };
    green.horses[0] = { index: 0, zone: 'track', steps: 33, trackPos: 5, homeRank: 0, locked: false, shielded: false };
    st.currentPlayerIndex = 0;
    st.currentPlayerId = red.id;
    st.phase = 'rolling';
    rollLudoDice(st, [1]);
    const boostCapMove = st.legalMoves.find((m) => m.actionType === 'move_die' && m.horseIndex === 0);
    expect(boostCapMove).toBeDefined();
    applyLudoMove(st, { moveId: boostCapMove!.id });
    expect(red.horses[0].trackPos).toBe(5);
    expect(green.horses[0].zone).toBe('stable');
    expect(st.currentPlayerIndex).toBe(1);
  });

  it('plays strategic Bot AI moves and finishes both turbo_arcade and 4-bot classic_vn simulations cleanly', () => {
    const st = createLocalLudoMatch(makeConfig({ mode: 'turbo_arcade', maxPlayers: 2, aiDifficulty: 'hard' }), 404);
    const tl = createLudoVisualTimeline(0);
    const metrics = computeBoardMetrics(720, 720);
    const ctx = createMockCanvas2d();

    // Force a scenario where crowning beats a regular track move
    const bot = st.players[1];
    bot.horses[0] = { index: 0, zone: 'track', steps: 55, trackPos: 27, homeRank: 0, locked: false, shielded: false };
    bot.horses[1] = { index: 1, zone: 'track', steps: 10, trackPos: 38, homeRank: 0, locked: false, shielded: false };
    st.currentPlayerIndex = 1;
    st.currentPlayerId = bot.id;
    st.phase = 'rolling';
    rollLudoDice(st, [6]);
    const chosen = chooseLudoBotMove(st, 'hard');
    expect(chosen?.willCrown).toBe(true);
    applyLudoMove(st, { moveId: chosen!.id });

    // Ingest monotonic events and verify horse animates along hop arc instead of teleporting
    ingestLudoEvents(tl, st.lastEvents);
    expect(isLudoTimelineBusy(tl)).toBe(true);

    // Step through dice + hop animation and draw frames
    let sawHopPose = false;
    for (let i = 0; i < 90; i += 1) {
      stepLudoVisualTimeline(tl, 1 / 60, 1.5, metrics, true, false);
      if (getActiveHorsePose(tl, bot.id, 0, metrics)) sawHopPose = true;
      renderLudoFrame(ctx, st, tl, 720, 720, {
        localActorId: st.players[0].id,
        selectedMoveId: null,
        hoveredHorseIndex: null,
        reducedMotion: false,
      });
    }
    expect(sawHopPose).toBe(true);

    // Full bot-vs-bot matches terminate deterministically within turn cap in BOTH turbo_arcade and classic_vn
    for (const mode of ['turbo_arcade', 'classic_vn'] as const) {
      const sim = createLocalLudoMatch(makeConfig({ mode, maxPlayers: mode === 'classic_vn' ? 4 : 2 }), 909);
      let safety = 0;
      while (sim.phase !== 'finished' && safety < 4000) {
        safety += 1;
        if (sim.phase === 'rolling') {
          rollLudoDice(sim);
        } else if (sim.phase === 'selecting') {
          const mv = chooseLudoBotMove(sim, 'hard');
          if (mv) applyLudoMove(sim, { moveId: mv.id });
        }
      }
      expect(sim.phase, `${mode} should finish within turn cap`).toBe('finished');
      expect(sim.winnerId).toBeTruthy();
      const env = verifyLudoResult(toVerifiableLudoState(sim), {
        localActorId: sim.players[0].id,
        isOnline: false,
      });
      expect(env.integrityPassed).toBe(true);
    }
  });

  it('handles Go ProjectedGameState parsing, SSE events (including error->404/410 close), and REST actions', async () => {
    const goPayload = {
      room: {
        id: 'room-ludo-88',
        roomCode: 'CN88',
        status: 'playing',
        mode: 'classic_vn',
        boardTheme: 'jade_cafe',
        maxPlayers: 2,
        aiDifficulty: 'hard',
        version: 12,
        gameState: {
          matchId: 'room-ludo-88',
          mode: 'classic_vn',
          boardTheme: 'jade_cafe',
          phase: 'awaiting_move',
          turnNumber: 5,
          totalCaptures: 1,
          currentTurnSeat: 0,
          currentTurnId: 'u-1',
          dice: [1, 6],
          diceUsed: [false, false],
          bonusTurnEarned: true,
          players: [
            {
              id: 'u-1',
              seatIndex: 0,
              playerType: 'user',
              displayName: 'Minh',
              seatColor: 'red',
              isBot: false,
              horses: [
                { index: 0, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
                { index: 1, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
                { index: 2, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
                { index: 3, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
              ],
              horsesFinished: 0,
              captures: 1,
              timesCaptured: 0,
              doubleRolls: 1,
              score: 190,
            },
            {
              id: 'bot-1',
              seatIndex: 1,
              playerType: 'bot',
              displayName: 'Bot',
              seatColor: 'green',
              isBot: true,
              horses: [
                { index: 0, location: 'track', trackPos: 28, steps: 0, homeRank: 0, locked: false, shielded: false },
                { index: 1, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
                { index: 2, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
                { index: 3, location: 'stable', trackPos: -1, steps: -1, homeRank: 0, locked: false, shielded: false },
              ],
              horsesFinished: 0,
              captures: 0,
              timesCaptured: 1,
              doubleRolls: 0,
              score: 40,
            },
          ],
          legalMoves: [
            {
              id: 'deploy_h0',
              actionType: 'deploy',
              horseIndex: 0,
              dieIndex: -1,
              dieValue: 7,
              path: [{ location: 'track', trackPos: 0, homeRank: 0 }],
              willCapture: false,
              willCrown: false,
              targetTrack: 0,
              targetHomeRank: 0,
            },
            {
              id: 'climb_h1_d0',
              actionType: 'move_die',
              horseIndex: 1,
              dieIndex: 0,
              dieValue: 3,
              path: [{ location: 'home', trackPos: -1, homeRank: 3 }],
              willCapture: false,
              willCrown: false,
              targetTrack: -1,
              targetHomeRank: 3,
            },
            {
              id: 'enter_h2_d1',
              actionType: 'move_die',
              horseIndex: 2,
              dieIndex: 1,
              dieValue: 4,
              path: [
                { location: 'home', trackPos: -1, homeRank: 1 },
                { location: 'home', trackPos: -1, homeRank: 2 },
                { location: 'home', trackPos: -1, homeRank: 3 },
                { location: 'home', trackPos: -1, homeRank: 4 },
              ],
              willCapture: false,
              willCrown: false,
              targetTrack: -1,
              targetHomeRank: 4,
            },
          ],
          eventSeq: 8,
          lastEvents: [
            { seq: 4, type: 'dice_roll', playerId: 'u-1', seatColor: 'red', horseIndex: -1, dice: [1, 6], detail: 'one_six' },
            { seq: 5, type: 'horse_hop', playerId: 'u-1', seatColor: 'red', horseIndex: 0, path: [{ location: 'track', trackPos: 5, homeRank: 0 }] },
            { seq: 6, type: 'horse_hop', playerId: 'u-1', seatColor: 'red', horseIndex: 0, path: [{ location: 'home', trackPos: -1, homeRank: 1 }] },
            { seq: 7, type: 'horse_hop', playerId: 'u-1', seatColor: 'red', horseIndex: 1, path: [{ location: 'home', trackPos: -1, homeRank: 3 }] },
            { seq: 8, type: 'no_moves', playerId: 'u-1', seatColor: 'red', horseIndex: -1, detail: 'triple_double_bust' },
          ],
        },
      },
    };

    const parsed = parseLudoOnlineState(goPayload);
    expect(parsed).not.toBeNull();
    expect(parsed?.phase).toBe('selecting');
    expect(parsed?.currentPlayerId).toBe('u-1');
    expect(parsed?.bonusTurnPending).toBe(true);
    expect(parsed?.players[1].horses[0].zone).toBe('track');
    expect(parsed?.legalMoves[1].labelVi).toContain('Lên Bậc 3 (XX 3)');
    expect(parsed?.legalMoves[2].labelVi).toContain('Vào Bậc 4 (XX 4)');
    expect(parsed?.lastEvents[0].isOneSix).toBe(true);
    expect(parsed?.lastEvents[0].callout).toBe('1-6 RA CHUỒNG!');
    // Destination-only Go hops prepend origin tile so 1-step, doorway entry, & inside-home climbs never teleport
    expect(parsed?.lastEvents[1].path).toEqual([
      { zone: 'track', trackPos: 4 },
      { zone: 'track', trackPos: 5 },
    ]);
    expect(parsed?.lastEvents[1].fromTrack).toBe(4);
    expect(parsed?.lastEvents[1].toTrack).toBe(5);
    expect(parsed?.lastEvents[2].path?.[0]).toEqual({ zone: 'track', trackPos: 55 });
    expect(parsed?.lastEvents[2].path?.[1]?.zone).toBe('home');
    expect(parsed?.lastEvents[2].path?.[1]?.homeRank).toBe(1);
    expect(parsed?.lastEvents[3].path).toEqual([
      { zone: 'home', homeRank: 2, seatColor: 'red' },
      { zone: 'home', homeRank: 3 },
    ]);
    expect(parsed?.lastEvents[4].isBust).toBe(true);
    expect(parsed?.lastEvents[4].callout).toBe('TAM ĐÔI - MẤT LƯỢT!');

    // Go lastEmote without displayName falls back to seated player name and accepts web 'crown'/'oops'
    const emoteParsed = parseLudoOnlineState({
      room: {
        ...goPayload.room,
        gameState: {
          ...goPayload.room.gameState,
          lastEmote: { seq: 3, playerId: 'u-1', emoteId: 'crown' },
        },
      },
    });
    expect(emoteParsed?.lastEmote?.displayName).toBe('Minh');
    expect(emoteParsed?.lastEmote?.emoteId).toBe('crown');
    const unknownEmoteParsed = parseLudoOnlineState({
      room: {
        ...goPayload.room,
        gameState: {
          ...goPayload.room.gameState,
          lastEmote: { seq: 4, playerId: 'ghost-id', emoteId: 'oops' },
        },
      },
    });
    expect(unknownEmoteParsed?.lastEmote?.displayName).toBe('Đối thủ');
    expect(unknownEmoteParsed?.lastEmote?.emoteId).toBe('oops');

    // Queued horse_capture victim & queued horse_hop actor stay pinned at origin while earlier event plays
    const pinTl = createLudoVisualTimeline(0);
    const pinMetrics = computeBoardMetrics(720, 720);
    ingestLudoEvents(pinTl, [
      {
        seq: 1,
        type: 'horse_hop',
        actorId: 'u-1',
        seatColor: 'red',
        horseIndex: 0,
        fromTrack: 4,
        toTrack: 5,
        path: [
          { zone: 'track', trackPos: 4 },
          { zone: 'track', trackPos: 5 },
        ],
      },
      {
        seq: 2,
        type: 'horse_capture',
        actorId: 'u-1',
        seatColor: 'red',
        horseIndex: 0,
        fromTrack: 5,
        toTrack: 5,
        capturedPlayerId: 'bot-1',
        capturedSeatColor: 'green',
        capturedHorseIndex: 0,
      },
    ]);
    stepLudoVisualTimeline(pinTl, 0.02, 1, pinMetrics, true, false);
    expect(pinTl.activeHorse?.kind).toBe('hop');
    const pinnedVictim = getActiveHorsePose(pinTl, 'bot-1', 0, pinMetrics);
    expect(pinnedVictim).not.toBeNull();
    expect(pinnedVictim?.dizzy).toBe(false);

    // Queued horse_hop behind active dice_roll stays pinned at path[0]
    const dicePinTl = createLudoVisualTimeline(0);
    ingestLudoEvents(dicePinTl, [
      { seq: 1, type: 'dice_roll', actorId: 'u-1', seatColor: 'red', dice: [2, 3] },
      {
        seq: 2,
        type: 'horse_hop',
        actorId: 'u-1',
        seatColor: 'red',
        horseIndex: 1,
        fromTrack: 10,
        toTrack: 12,
        path: [
          { zone: 'track', trackPos: 10 },
          { zone: 'track', trackPos: 11 },
          { zone: 'track', trackPos: 12 },
        ],
      },
    ]);
    stepLudoVisualTimeline(dicePinTl, 0.02, 1, pinMetrics, true, false);
    expect(dicePinTl.activeDice).not.toBeNull();
    const pinnedMover = getActiveHorsePose(dicePinTl, 'u-1', 1, pinMetrics);
    expect(pinnedMover).not.toBeNull();

    // SSE stream test: state_update + error->404 triggers onRoomClosed('room_not_found')
    const listeners = new Map<string, Array<(evt: MessageEvent) => void>>();
    const closeSpy = vi.fn();
    class MockEventSource {
      constructor(public url: string) {}
      addEventListener(type: string, cb: (evt: MessageEvent) => void) {
        const list = listeners.get(type) ?? [];
        list.push(cb);
        listeners.set(type, list);
      }
      close = closeSpy;
    }
    const origES = globalThis.EventSource;
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockEventSource;

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    try {
      const cfg = makeConfig({ isSoloAi: false, roomId: 'room-ludo-88', accessToken: 'tok-9' });
      const onSnapshot = vi.fn();
      const onRematch = vi.fn();
      const onRoomClosed = vi.fn();
      const unsub = subscribeLudoRoomStream(cfg, onSnapshot, onRematch, onRoomClosed);

      for (const cb of listeners.get('state_update') ?? []) {
        cb({ data: JSON.stringify(goPayload) } as MessageEvent);
      }
      expect(onSnapshot).toHaveBeenCalledTimes(1);

      // Simulate SSE error -> snapshot probe returns 404 -> closes EventSource & invokes onRoomClosed('room_not_found')
      fetchMock.mockResolvedValueOnce(new Response('Not Found', { status: 404 }));
      for (const cb of listeners.get('error') ?? []) {
        cb({} as MessageEvent);
      }
      await new Promise((r) => setTimeout(r, 10));
      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(onRoomClosed).toHaveBeenCalledWith('room_not_found');

      // REST helpers send exact backend #88 payloads
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(goPayload), { status: 200 }));
      await postLudoAction(cfg, { action: 'move', moveId: 'deploy_h0', horseIndex: 0, dieIndex: -1 });
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(goPayload), { status: 200 }));
      await postLudoStepAi(cfg);
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ rematchRoomId: 'rm-new' }), { status: 200 }));
      const rem = await postLudoRematch(cfg);
      expect(rem?.rematchRoomId).toBe('rm-new');
      fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
      await postLudoLeaveRoom(cfg);

      unsub();
    } finally {
      (globalThis as unknown as { EventSource: unknown }).EventSource = origES;
    }
  });

  it('mounts LudoGameOverlay, cycles speed, never spams step-ai on human turns, and emits onScoreUpdated once', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    const origGetCtx = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn(() =>
      createMockCanvas2d(),
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));

    try {
      const onClose = vi.fn();
      const onScoreUpdated = vi.fn<(r: LudoOverlayScoreReport) => void>();
      const finishedState = createLocalLudoMatch(makeConfig({ maxPlayers: 2 }), 707);
      finishedState.players[0].horses.forEach((h, i) => {
        h.zone = 'home';
        h.homeRank = 6 - i;
        h.locked = true;
      });
      finishedState.players[0].horsesFinished = 4;
      finishedState.players[0].score = 1800;
      finishedState.players[0].rank = 1;
      finishedState.players[1].rank = 2;
      finishedState.winnerId = finishedState.players[0].id;
      finishedState.phase = 'finished';

      await act(async () => {
        root.render(
          React.createElement(LudoGameOverlay, {
            config: makeConfig({
              maxPlayers: 2,
              isSoloAi: true,
              initialState: finishedState as unknown as Record<string, unknown>,
            }),
            containerMode: 'contained',
            onScoreUpdated,
            onClose,
          }),
        );
      });

      const overlay = container.querySelector('[data-testid="ludo-game-overlay"]');
      expect(overlay?.classList.contains('ludo-overlay')).toBe(true);
      expect(overlay?.classList.contains('ludo-overlay--contained')).toBe(true);
      expect(container.querySelector('[data-testid="ludo-canvas"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="ludo-roll-btn"]')).not.toBeNull();
      const speedBtn = container.querySelector('[data-testid="ludo-speed-btn"]') as HTMLButtonElement;
      expect(speedBtn.textContent).toBe('1x');
      await act(async () => {
        speedBtn.click();
      });
      expect(speedBtn.textContent).toBe('1.5x');
      await act(async () => {
        speedBtn.click();
      });
      expect(speedBtn.textContent).toBe('2x');

      // Single-emit verified score report
      expect(onScoreUpdated).toHaveBeenCalledTimes(1);
      expect(onScoreUpdated.mock.calls[0][0].game).toBe('ludo');
      expect(onScoreUpdated.mock.calls[0][0].won).toBe(true);
      expect(onScoreUpdated.mock.calls[0][0].verifiedResult?.integrityPassed).toBe(true);

      // Online human turn MUST NEVER call step-ai, whereas online bot turn DOES call step-ai
      vi.useFakeTimers();
      try {
        const onlineHumanState = createLocalLudoMatch(makeConfig({ maxPlayers: 2 }), 808);
        onlineHumanState.currentPlayerIndex = 0; // human turn (isBot === false)
        onlineHumanState.currentPlayerId = onlineHumanState.players[0].id;
        await act(async () => {
          root.render(
            React.createElement(LudoGameOverlay, {
              key: 'online-human',
              config: makeConfig({
                maxPlayers: 2,
                isSoloAi: false,
                roomId: 'rm-online-1',
                initialState: onlineHumanState as unknown as Record<string, unknown>,
              }),
              onClose,
            }),
          );
        });
        await act(async () => {
          vi.advanceTimersByTime(2500);
        });
        const humanStepAiCalls = fetchSpy.mock.calls.filter((c) => String(c[0]).includes('/step-ai'));
        expect(humanStepAiCalls).toHaveLength(0);

        // Now render with bot turn (isBot === true) -> step-ai IS called!
        const onlineBotState = createLocalLudoMatch(makeConfig({ maxPlayers: 2 }), 809);
        onlineBotState.currentPlayerIndex = 1; // bot turn (isBot === true)
        onlineBotState.currentPlayerId = onlineBotState.players[1].id;
        await act(async () => {
          root.render(
            React.createElement(LudoGameOverlay, {
              key: 'online-bot',
              config: makeConfig({
                maxPlayers: 2,
                isSoloAi: false,
                roomId: 'rm-online-2',
                initialState: onlineBotState as unknown as Record<string, unknown>,
              }),
              onClose,
            }),
          );
        });
        await act(async () => {
          vi.advanceTimersByTime(1200);
        });
        const botStepAiCalls = fetchSpy.mock.calls.filter((c) => String(c[0]).includes('/step-ai'));
        expect(botStepAiCalls.length).toBeGreaterThanOrEqual(1);
      } finally {
        vi.useRealTimers();
      }

      // Solo interactive roll + backHandlerRef closes modal / toggles leave dialog
      const backRef: { current: (() => boolean) | null } = { current: null };
      await act(async () => {
        root.render(
          React.createElement(LudoGameOverlay, {
            key: 'solo-play',
            config: makeConfig({ maxPlayers: 2, isSoloAi: true }),
            backHandlerRef: backRef,
            onClose,
          }),
        );
      });
      const rollBtn = container.querySelector('[data-testid="ludo-roll-btn"]') as HTMLButtonElement;
      expect(rollBtn.disabled).toBe(false);
      await act(async () => {
        rollBtn.click();
      });
      expect(backRef.current).toBeTypeOf('function');
      await act(async () => {
        expect(backRef.current?.()).toBe(true);
      });
      expect(container.querySelector('[data-testid="ludo-leave-modal"]')).not.toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      HTMLCanvasElement.prototype.getContext = origGetCtx;
    }
  });

  it('enforces hard invariants across all Ludo files: <=850 lines, zero #f59e0b, zero em/en dashes, zero direct AudioContext', () => {
    const ludoDir = path.resolve(__dirname, '../components/ludo');
    const files = fs.readdirSync(ludoDir).filter((f) => /\.(ts|tsx|css)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(8);

    for (const file of files) {
      const content = fs.readFileSync(path.join(ludoDir, file), 'utf8');
      const lines = content.split(/\r?\n/).length;
      expect(lines, `${file} exceeds 850 lines (${lines})`).toBeLessThanOrEqual(850);
      expect(content.toLowerCase(), `${file} contains forbidden #f59e0b`).not.toContain('#f59e0b');
      expect(content, `${file} contains em-dash`).not.toContain('\u2014');
      expect(content, `${file} contains en-dash`).not.toContain('\u2013');
      expect(content, `${file} constructs direct AudioContext`).not.toMatch(/new\s+(?:window\.)?(?:webkit)?AudioContext\s*\(/);
    }
  });
});
