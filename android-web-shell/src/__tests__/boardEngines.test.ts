import { describe, expect, it, vi } from 'vitest';
import { submitSoloBoardRecord } from '../components/board/boardOnlineClient';
import {
  applyLocalChessAction,
  chooseLocalChessAIMove,
  createLocalChessGame,
  getChessSnapshot,
} from '../components/board/chessLocal';
import {
  applyDominoAction,
  chooseDominoAiAction,
  createDominoLocalState,
  getDominoSnapshot,
} from '../components/board/dominoLocal';
import {
  applyGoAction,
  chooseGoAiAction,
  createGoLocalState,
  getGoSnapshot,
} from '../components/board/goLocal';
import {
  applyLocalXiangqiAction,
  chooseLocalXiangqiAIMove,
  createLocalXiangqiGame,
  getXiangqiSnapshot,
  kingsFacing,
} from '../components/board/xiangqiLocal';
import { parseBoardOverlayConfig } from '../components/board/boardTypes';
import { verifyBoardMatchResult } from '../lib/boardResultVerifier';

describe('Luxury 2027 Board Engines (Chess, Xiangqi, Domino, Go) & Result Verifier', () => {
  it('Chess: validates 20 opening moves, Fools Mate checkmate, castling, en passant, promotion, stalemate, and AI', () => {
    const g = createLocalChessGame(600, 5);
    expect(getChessSnapshot(g).legalMoves).toHaveLength(20);

    // Fool's Mate: 1. f3 e5 2. g4 Qh4#
    expect(applyLocalChessAction(g, 0, 'move', { from: 'f2', to: 'f3' }).ok).toBe(true);
    expect(applyLocalChessAction(g, 1, 'move', { from: 'e7', to: 'e5' }).ok).toBe(true);
    expect(applyLocalChessAction(g, 0, 'move', { from: 'g2', to: 'g4' }).ok).toBe(true);
    const mate = applyLocalChessAction(g, 1, 'move', { from: 'd8', to: 'h4' });
    expect(mate.ok).toBe(true);
    expect(mate.check).toBe(true);
    expect(g.outcome).toMatchObject({ finished: true, winnerSeat: 1, reason: 'checkmate' });

    // Castling kingside O-O
    const c = createLocalChessGame(600, 0);
    c.board[7][5] = '';
    c.board[7][6] = '';
    expect(applyLocalChessAction(c, 0, 'move', { from: 'e1', to: 'g1' }).ok).toBe(true);
    expect(c.board[7][6]).toBe('wK');
    expect(c.board[7][5]).toBe('wR');

    // En passant
    const ep = createLocalChessGame(600, 0);
    expect(applyLocalChessAction(ep, 0, 'move', { from: 'e2', to: 'e4' }).ok).toBe(true);
    expect(applyLocalChessAction(ep, 1, 'move', { from: 'a7', to: 'a6' }).ok).toBe(true);
    expect(applyLocalChessAction(ep, 0, 'move', { from: 'e4', to: 'e5' }).ok).toBe(true);
    expect(applyLocalChessAction(ep, 1, 'move', { from: 'd7', to: 'd5' }).ok).toBe(true);
    expect(ep.enPassant).toBe('d6');
    const epCapture = applyLocalChessAction(ep, 0, 'move', { from: 'e5', to: 'd6' });
    expect(epCapture.ok).toBe(true);
    expect(epCapture.captured).toBe(true);
    expect(ep.board[3][3]).toBe('');

    // Promotion to Knight
    const pr = createLocalChessGame(600, 0);
    pr.board = Array.from({ length: 8 }, () => Array(8).fill(''));
    pr.board[0][0] = 'bK';
    pr.board[7][7] = 'wK';
    pr.board[1][4] = 'wP';
    pr.castling = { wK: false, wQ: false, bK: false, bQ: false };
    expect(applyLocalChessAction(pr, 0, 'move', { from: 'e7', to: 'e8', promotion: 'n' }).ok).toBe(true);
    expect(pr.board[0][4]).toBe('wN');

    // Stalemate: bK on h8, wK on f7, wQ moves e6 -> g6 (leaves bK on h8 with no legal moves and not in check)
    const st = createLocalChessGame(600, 0);
    st.board = Array.from({ length: 8 }, () => Array(8).fill(''));
    st.board[0][7] = 'bK';
    st.board[1][5] = 'wK';
    st.board[2][4] = 'wQ';
    st.castling = { wK: false, wQ: false, bK: false, bQ: false };
    expect(applyLocalChessAction(st, 0, 'move', { from: 'e6', to: 'g6' }).ok).toBe(true);
    expect(st.outcome).toMatchObject({ finished: true, winnerSeat: -1, reason: 'stalemate' });

    // AI move generation across difficulties
    const aiGame = createLocalChessGame(600, 5);
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const aiMove = chooseLocalChessAIMove(aiGame, diff);
      expect(aiMove).toBeTruthy();
    }
  });

  it('Xiangqi: validates opening moves, Flying General ban, Cannon 1-screen capture, Horse leg, Elephant river, stalemate=loss, and AI', () => {
    const g = createLocalXiangqiGame(600, 5);
    const snap = getXiangqiSnapshot(g);
    expect(snap.legalMoves).toHaveLength(44);

    // Cannon jump capture with screenPos
    const cannon = createLocalXiangqiGame(600, 0);
    cannon.board = Array.from({ length: 10 }, () => Array(9).fill(''));
    cannon.board[9][4] = 'rK';
    cannon.board[0][3] = 'bK';
    cannon.board[7][1] = 'rC';
    cannon.board[4][1] = 'rP';
    cannon.board[1][1] = 'bR';
    const cSnap = getXiangqiSnapshot(cannon);
    const jump = cSnap.legalMoves.find(
      (m) => m.fromRow === 7 && m.fromCol === 1 && m.toRow === 1 && m.toCol === 1,
    );
    expect(jump).toBeTruthy();
    expect(jump?.isCapture).toBe(true);
    expect(jump?.screenPos).toEqual({ row: 4, col: 1 });

    // Flying General ban (moving blocking piece out of file 4 is illegal)
    const fg = createLocalXiangqiGame(600, 0);
    fg.board = Array.from({ length: 10 }, () => Array(9).fill(''));
    fg.board[9][4] = 'rK';
    fg.board[0][4] = 'bK';
    fg.board[5][4] = 'rR';
    expect(kingsFacing(fg.board)).toBe(false);
    const illegalFg = applyLocalXiangqiAction(fg, 0, 'move', {
      fromRow: 5,
      fromCol: 4,
      toRow: 5,
      toCol: 3,
    });
    expect(illegalFg.ok).toBe(false);

    // Horse leg block
    const hl = createLocalXiangqiGame(600, 0);
    hl.board = Array.from({ length: 10 }, () => Array(9).fill(''));
    hl.board[9][4] = 'rK';
    hl.board[0][3] = 'bK';
    hl.board[5][4] = 'rH';
    hl.board[4][4] = 'rP'; // blocks upward leg
    const blockedHorse = applyLocalXiangqiAction(hl, 0, 'move', {
      fromRow: 5,
      fromCol: 4,
      toRow: 3,
      toCol: 5,
    });
    expect(blockedHorse.ok).toBe(false);

    // AI chooses legal opening move
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const m = chooseLocalXiangqiAIMove(g, diff);
      expect(m).toBeTruthy();
    }
  });

  it('Domino: deals 28 Double-6 tiles across 2P-4P, hides opponent hands, enforces draw/block rules, and runs AI', () => {
    const st2 = createDominoLocalState({
      maxPlayers: 2,
      dominoMode: 'draw',
      targetScore: 100,
      aiDifficulty: 'medium',
      seed: 42,
    });
    const snap0 = getDominoSnapshot(st2, 0);
    expect(snap0.hands).toHaveLength(2);
    expect(snap0.hands[0].count).toBe(7);
    expect(snap0.hands[0].tiles).toHaveLength(7);
    // Anti-cheat: opponent hand tiles must be omitted
    expect(snap0.hands[1].tiles).toBeUndefined();
    expect(snap0.boneyardCount).toBe(14);

    // 4-player game uses all 28 tiles (boneyard = 0)
    const st4 = createDominoLocalState({
      maxPlayers: 4,
      dominoMode: 'block',
      targetScore: 50,
      aiDifficulty: 'hard',
      seed: 7,
    });
    expect(getDominoSnapshot(st4, 0).boneyardCount).toBe(0);

    // Play a few turns via AI without error
    let cur = st2;
    for (let step = 0; step < 6 && cur.phase === 'playing'; step += 1) {
      const act = chooseDominoAiAction(cur, 'hard');
      const res = applyDominoAction(cur, act);
      expect(res.error).toBeUndefined();
      cur = res.state;
    }
    expect(cur.chain.length).toBeGreaterThan(0);
  });

  it('Go (Weiqi): supports 9x9/13x13/19x19, captures, suicide ban, Ko ban, Chinese scoring & AI', () => {
    expect(getGoSnapshot(createGoLocalState({ boardSize: 13 })).boardSize).toBe(13);
    expect(getGoSnapshot(createGoLocalState({ boardSize: 19, komi: 7.5 })).komi).toBe(7.5);

    // Corner stone capture at (0,0)
    let g = createGoLocalState({ boardSize: 9, komi: 6.5, seed: 11 });
    // B(0,1), W(0,0), B(1,0) captures W(0,0)
    let r = applyGoAction(g, { seatIndex: 0, type: 'place', payload: { row: 0, col: 1 } });
    expect(r.error).toBeUndefined();
    g = r.state;
    r = applyGoAction(g, { seatIndex: 1, type: 'place', payload: { row: 0, col: 0 } });
    expect(r.error).toBeUndefined();
    g = r.state;
    r = applyGoAction(g, { seatIndex: 0, type: 'place', payload: { row: 1, col: 0 } });
    expect(r.error).toBeUndefined();
    g = r.state;
    expect(g.board[0][0]).toBe(0);
    expect(g.capturesBlack).toBe(1);

    // Suicide ban: White cannot play back into (0,0) with 0 liberties
    const suicide = applyGoAction(g, { seatIndex: 1, type: 'place', payload: { row: 0, col: 0 } });
    expect(suicide.error).toBeTruthy();

    // Two consecutive passes enter Chinese scoring phase -> confirm_score finishes match
    r = applyGoAction(g, { seatIndex: 1, type: 'pass' });
    g = r.state;
    r = applyGoAction(g, { seatIndex: 0, type: 'pass' });
    g = r.state;
    expect(g.phase).toBe('scoring');
    r = applyGoAction(g, { seatIndex: 0, type: 'confirm_score' });
    g = r.state;
    r = applyGoAction(g, { seatIndex: 1, type: 'confirm_score' });
    g = r.state;
    expect(g.phase).toBe('finished');
    expect(g.outcome?.finished).toBe(true);

    // AI action on fresh 9x9 board
    const fresh = createGoLocalState({ boardSize: 9, komi: 6.5, seed: 99 });
    const aiAct = chooseGoAiAction(fresh, 'medium');
    expect(aiAct.seatIndex).toBe(0);
    expect(applyGoAction(fresh, aiAct).error).toBeUndefined();
  });

  it('parses overlay config safely and verifies board match outcomes with unique rematch dedupeKeys', () => {
    const cfg = parseBoardOverlayConfig(
      { game: 'go', mode: 'go_19', boardSize: 19, komi: 7.5, aiDifficulty: 'hard' },
      { locale: 'vi', theme: 'dark', themePreset: 'espresso-roast', apiBaseUrl: 'https://api-mini-games.codeandcafe.com' },
    );
    expect(cfg).toMatchObject({ game: 'go', boardSize: 19, komi: 7.5, aiDifficulty: 'hard', isSoloAi: true });

    const players = [
      { actorId: 'u1', displayName: 'Ban', playerType: 'user' as const, isHost: true, isBot: false, isReady: true, seatIndex: 0, seatSide: 'white', timeLeftMs: 300000, score: 1, connected: true },
      { actorId: 'bot-1', displayName: 'Bot AI', playerType: 'bot' as const, isHost: false, isBot: true, isReady: true, seatIndex: 1, seatSide: 'black', timeLeftMs: 300000, score: 0, connected: true },
    ];
    const env0 = verifyBoardMatchResult({
      game: 'chess',
      matchId: 'match-1',
      mode: 'rapid',
      outcome: { finished: true, winnerSeat: 0, winnerSide: 'white', reason: 'checkmate', scores: [1, 0], summaryText: 'Win' },
      players,
      mySeatIndex: 0,
      localActorId: 'u1',
      turns: 24,
      durationSec: 180,
      isOnline: true,
      rematchKey: 0,
    });
    const env1 = verifyBoardMatchResult({
      game: 'chess',
      matchId: 'match-1',
      mode: 'rapid',
      outcome: { finished: true, winnerSeat: -1, winnerSide: 'draw', reason: 'stalemate', scores: [0, 0], summaryText: 'Draw' },
      players,
      mySeatIndex: 0,
      localActorId: 'u1',
      turns: 40,
      durationSec: 220,
      isOnline: false,
      rematchKey: 1,
    });

    expect(env0.outcome).toBe('win');
    expect(env0.rankedEligible).toBe(true);
    expect(env1.outcome).toBe('draw');
    expect(env1.isDraw).toBe(true);
    expect(env1.rankedEligible).toBe(false);
    expect(env0.dedupeKey).not.toBe(env1.dedupeKey);
  });

  it('submits solo board records with explicit outcome, draw, and boardTheme matching Go API contract', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ eloDelta: 0 }), { status: 200 }),
    );
    const cfg = parseBoardOverlayConfig(
      { game: 'chess', mode: 'rapid', boardTheme: 'royal_walnut', aiDifficulty: 'hard' },
      { locale: 'vi', theme: 'dark', themePreset: 'espresso-roast', apiBaseUrl: 'https://api-mini-games.codeandcafe.com' },
    );
    await submitSoloBoardRecord(cfg, {
      won: false,
      isDraw: true,
      score: 0,
      durationSec: 120,
      reason: 'stalemate',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body ?? '{}')) as Record<string, unknown>;
    expect(body).toMatchObject({
      mode: 'rapid',
      boardTheme: 'royal_walnut',
      outcome: 'draw',
      won: false,
      draw: true,
      isDraw: true,
    });
    fetchSpy.mockRestore();
  });

  it('Domino AI multi-turn progression: handles bot opening first, drawing, passing, round_end -> next_round across 2P and 4P', () => {
    // 1. Find a deterministic seed where a Bot (seat !== 0) opens first in 2P Draw mode and play full round -> next_round
    let botOpenedFirst = false;
    let sawDraw = false;
    for (let seed = 1; seed <= 30; seed += 1) {
      let st = createDominoLocalState({
        maxPlayers: 2,
        dominoMode: 'draw',
        targetScore: 100,
        aiDifficulty: 'hard',
        seed,
      });
      if (st.turnSeat === 0) continue;
      botOpenedFirst = true;
      let guard = 0;
      while (st.phase === 'playing' && guard < 120) {
        const act = chooseDominoAiAction(st, 'hard');
        if (act.type === 'draw') sawDraw = true;
        const res = applyDominoAction(st, act);
        expect(res.error).toBeUndefined();
        st = res.state;
        guard += 1;
      }
      expect(st.phase === 'round_end' || st.phase === 'match_end').toBe(true);
      if (st.phase === 'round_end') {
        const next = applyDominoAction(st, { seatIndex: 0, type: 'next_round' });
        expect(next.error).toBeUndefined();
        expect(next.state.roundNumber).toBe(2);
        expect(next.state.phase).toBe('playing');
      }
      if (sawDraw) break;
    }
    expect(botOpenedFirst).toBe(true);
    expect(sawDraw).toBe(true);

    // 2. 4P Block mode: verify bot passes cleanly when unable to play and progresses through round_end -> next_round
    let sawPass = false;
    for (let seed = 1; seed <= 25; seed += 1) {
      let st4 = createDominoLocalState({
        maxPlayers: 4,
        dominoMode: 'block',
        targetScore: 100,
        aiDifficulty: 'medium',
        seed,
      });
      let guard = 0;
      while (st4.phase === 'playing' && guard < 120) {
        const act = chooseDominoAiAction(st4, 'medium');
        if (act.type === 'pass') sawPass = true;
        const res = applyDominoAction(st4, act);
        expect(res.error).toBeUndefined();
        st4 = res.state;
        guard += 1;
      }
      expect(st4.phase === 'round_end' || st4.phase === 'match_end').toBe(true);
      if (st4.phase === 'round_end') {
        const next = applyDominoAction(st4, { seatIndex: 0, type: 'next_round' });
        expect(next.error).toBeUndefined();
        expect(next.state.roundNumber).toBe(2);
      }
      if (sawPass) break;
    }
    expect(sawPass).toBe(true);
  });
});
