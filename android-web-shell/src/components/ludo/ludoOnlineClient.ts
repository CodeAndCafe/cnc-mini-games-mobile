import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import {
  isValidLudoDifficulty,
  isValidLudoMode,
  isValidLudoSeatColor,
  isValidLudoTheme,
  LUDO_SEAT_ORDER,
  LUDO_SEAT_START,
  LUDO_TRACK_LENGTH,
  type LudoAiDifficulty,
  type LudoAnimEvent,
  type LudoAnimEventType,
  type LudoBoardTheme,
  type LudoCaptureTarget,
  type LudoEmoteId,
  type LudoGameMode,
  type LudoGameState,
  type LudoHorseState,
  type LudoHorseZone,
  type LudoLegalMove,
  type LudoLuckyOutcome,
  type LudoMoveActionType,
  type LudoOnlineActionPayload,
  type LudoOverlayConfig,
  type LudoPathPoint,
  type LudoPhase,
  type LudoPlayerCount,
  type LudoPlayerState,
  type LudoRematchEvent,
  type LudoRoomSnapshot,
  type LudoSeatColor,
} from './ludoTypes';

type AnyRec = Record<string, unknown>;

const VALID_PHASES = new Set<LudoPhase>(['rolling', 'selecting', 'animating', 'finished']);
const VALID_ZONES = new Set<LudoHorseZone>(['stable', 'track', 'home']);
const VALID_ACTION_TYPES = new Set<LudoMoveActionType>(['deploy', 'move_die', 'move_combined']);
const VALID_EVENT_TYPES = new Set<LudoAnimEventType>([
  'dice_roll',
  'horse_deploy',
  'horse_hop',
  'horse_capture',
  'tile_boost',
  'tile_lucky',
  'horse_crown',
  'bonus_turn',
  'no_moves',
  'match_win',
]);
const VALID_EMOTES = new Set<LudoEmoteId>([
  'nice',
  'gg',
  'kick',
  'lucky',
  'sweat',
  'laugh',
  'oops',
  'crown',
]);

function asRec(v: unknown): AnyRec | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as AnyRec) : null;
}
function asStr(v: unknown, fb = ''): string {
  return typeof v === 'string' ? v : fb;
}
function asNum(v: unknown, fb = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fb;
}
function asBool(v: unknown, fb = false): boolean {
  return typeof v === 'boolean' ? v : fb;
}

function normPathPoints(raw: unknown): LudoPathPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: LudoPathPoint[] = [];
  for (const item of raw) {
    const p = asRec(item);
    if (!p) continue;
    const zRaw = asStr(p.zone ?? p.location, 'track') as LudoHorseZone;
    const zone: LudoHorseZone = VALID_ZONES.has(zRaw) ? zRaw : 'track';
    const seatRaw = asStr(p.seatColor);
    const trackPos = typeof p.trackPos === 'number' && p.trackPos >= 0 ? Math.floor(p.trackPos) : undefined;
    const homeRank = typeof p.homeRank === 'number' && p.homeRank >= 1 ? Math.floor(p.homeRank) : undefined;
    out.push({
      zone,
      ...(trackPos !== undefined ? { trackPos } : {}),
      ...(homeRank !== undefined ? { homeRank } : {}),
      ...(isValidLudoSeatColor(seatRaw) ? { seatColor: seatRaw } : {}),
      ...(typeof p.slotIndex === 'number' ? { slotIndex: Math.floor(p.slotIndex) } : {}),
    });
  }
  return out;
}

function normHorses(raw: unknown): LudoHorseState[] {
  const arr = Array.isArray(raw) ? raw : [];
  return Array.from({ length: 4 }, (_, idx) => {
    const h = asRec(arr[idx]) ?? {};
    const zRaw = asStr(h.zone ?? h.location, 'stable') as LudoHorseZone;
    const zone: LudoHorseZone = VALID_ZONES.has(zRaw) ? zRaw : 'stable';
    return {
      index: Math.max(0, Math.min(3, Math.floor(asNum(h.index, idx)))),
      zone,
      steps: Math.floor(asNum(h.steps, zone === 'stable' ? -1 : 0)),
      trackPos: Math.floor(asNum(h.trackPos, zone === 'track' ? 0 : -1)),
      homeRank: Math.max(0, Math.min(6, Math.floor(asNum(h.homeRank, 0)))),
      locked: asBool(h.locked, false),
      shielded: asBool(h.shielded, false),
    };
  });
}

function normLegalMoves(raw: unknown): LudoLegalMove[] {
  if (!Array.isArray(raw)) return [];
  const out: LudoLegalMove[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const m = asRec(raw[i]);
    if (!m) continue;
    const atRaw = asStr(m.actionType, 'move_die') as LudoMoveActionType;
    const actionType: LudoMoveActionType = VALID_ACTION_TYPES.has(atRaw) ? atRaw : 'move_die';
    const horseIndex = Math.max(0, Math.min(3, Math.floor(asNum(m.horseIndex, 0))));
    const dieIndex = Math.floor(asNum(m.dieIndex, 0));
    const dieValue = Math.max(0, Math.floor(asNum(m.dieValue, 1)));
    const willCapture = asBool(m.willCapture, false);
    const willCrown = asBool(m.willCrown, false);
    const targetTrack =
      typeof m.targetTrack === 'number' && m.targetTrack >= 0 ? Math.floor(m.targetTrack) : null;
    const targetHomeRank =
      typeof m.targetHomeRank === 'number' && m.targetHomeRank >= 1
        ? Math.floor(m.targetHomeRank)
        : null;
    const rawCaptureTargets = Array.isArray(m.captureTargets) ? m.captureTargets : [];
    const captureTargets: LudoCaptureTarget[] = [];
    for (const ct of rawCaptureTargets) {
      const rec = asRec(ct);
      if (!rec) continue;
      const seatRaw = asStr(rec.seatColor);
      if (!isValidLudoSeatColor(seatRaw)) continue;
      captureTargets.push({
        trackPos: Math.max(0, Math.floor(asNum(rec.trackPos, 0))),
        seatColor: seatRaw,
        horseIndex: Math.max(0, Math.min(3, Math.floor(asNum(rec.horseIndex, 0)))),
        ...(typeof rec.playerId === 'string' ? { playerId: rec.playerId } : {}),
      });
    }
    const path = normPathPoints(m.path);
    const defaultLabel =
      actionType === 'deploy'
        ? willCapture
          ? `Ra Chuồng Ngựa #${horseIndex + 1} & ĐÁ!`
          : `Ra Chuồng Ngựa #${horseIndex + 1}`
        : targetHomeRank !== null
          ? willCrown
            ? `Ngựa #${horseIndex + 1} Về Đích Bậc ${targetHomeRank} (XX ${dieValue})`
            : targetHomeRank === 1 || path.length > 1
              ? `Ngựa #${horseIndex + 1} Vào Bậc ${targetHomeRank} (XX ${dieValue})`
              : `Ngựa #${horseIndex + 1} Lên Bậc ${targetHomeRank} (XX ${dieValue})`
          : willCapture
            ? `Ngựa #${horseIndex + 1} ĐÁ NGỰA (XX ${dieValue})`
            : `Ngựa #${horseIndex + 1} Đi ${dieValue} bước`;
    out.push({
      id: asStr(m.id, `${actionType}_h${horseIndex}_d${dieIndex}_${i}`),
      actionType,
      horseIndex,
      dieIndex,
      dieValue,
      path,
      willCapture: willCapture || captureTargets.length > 0,
      capturedPlayerId: typeof m.capturedPlayerId === 'string' ? m.capturedPlayerId : null,
      capturedHorseIndex:
        typeof m.capturedHorseIndex === 'number'
          ? Math.floor(m.capturedHorseIndex)
          : typeof m.captureHorse === 'number' && willCapture
            ? Math.floor(m.captureHorse)
            : captureTargets[0]?.horseIndex,
      ...(captureTargets.length > 0 ? { captureTargets } : {}),
      willCrown,
      targetTrack,
      targetHomeRank,
      willBoost: asBool(m.willBoost, false),
      willLucky: asBool(m.willLucky, false),
      labelVi: asStr(m.labelVi, defaultLabel),
    });
  }
  return out;
}

function mapGoEventCallout(type: LudoAnimEventType, detail: string, dice?: number[]): string | null {
  if (detail === 'triple_double_bust') return 'TAM ĐÔI - MẤT LƯỢT!';
  if (detail === 'one_six') return '1-6 RA CHUỒNG!';
  if (detail === 'double' && dice && dice.length === 2) return `ĐÔI ${dice[0]}-${dice[1]} X2!`;
  if (detail === 'six_bonus') return 'LỤC 6 - THÊM LƯỢT!';
  if (detail === 'blocked') return 'KHÔNG CÓ NƯỚC ĐI';
  if (detail === 'bonus_turn') return 'MAY MẮN: +1 LƯỢT!';
  if (detail === 'shield') return 'KHIÊN BẢO VỆ!';
  if (detail === 'boost2') return 'MAY MẮN +2!';
  if (detail === 'jackpot') return 'KHO BÁU +120!';
  if (type === 'horse_capture') return 'ĐÁ BAY!';
  if (type === 'horse_deploy') return 'RA CHUỒNG!';
  if (type === 'tile_boost') return 'TĂNG TỐC +3!';
  return null;
}

function normAnimEvents(raw: unknown): LudoAnimEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: LudoAnimEvent[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const e = asRec(raw[i]);
    if (!e) continue;
    const tRaw = asStr(e.type) as LudoAnimEventType;
    if (!VALID_EVENT_TYPES.has(tRaw)) continue;
    const seatRaw = asStr(e.seatColor);
    const capSeatRaw = asStr(e.capturedSeatColor ?? e.targetSeat);
    const detail = asStr(e.detail);
    const dice = Array.isArray(e.dice)
      ? e.dice.map((d) => Math.max(1, Math.min(6, Math.floor(asNum(d, 1)))))
      : undefined;
    let path = Array.isArray(e.path) ? normPathPoints(e.path) : undefined;
    const seatColor: LudoSeatColor | undefined = isValidLudoSeatColor(seatRaw)
      ? seatRaw
      : undefined;
    let derivedFromTrack: number | null =
      typeof e.fromTrack === 'number' && e.fromTrack >= 0 ? Math.floor(e.fromTrack) : null;

    // Go emits destination-only path[] without fromTrack on hop/boost/lucky events.
    // Prepend exact origin tile so 1-step track moves, doorway->stair d entries, and k->k+1 climbs never teleport.
    if (
      (tRaw === 'horse_hop' || tRaw === 'tile_boost' || tRaw === 'tile_lucky') &&
      path &&
      path.length >= 1
    ) {
      const first = path[0];
      const seat = first.seatColor ?? seatColor ?? 'red';
      const gateTrack = (LUDO_SEAT_START[seat] + LUDO_TRACK_LENGTH - 1) % LUDO_TRACK_LENGTH;
      if (derivedFromTrack !== null && first.zone === 'home' && typeof first.homeRank === 'number') {
        const prefix: LudoPathPoint[] = [{ zone: 'track', trackPos: derivedFromTrack }];
        for (let r = 1; r < first.homeRank; r += 1) {
          prefix.push({ zone: 'home', homeRank: r, seatColor: seat });
        }
        path = [...prefix, ...path];
      } else if (derivedFromTrack === null) {
        if (first.zone === 'track' && typeof first.trackPos === 'number') {
          const originTrack = (first.trackPos + LUDO_TRACK_LENGTH - 1) % LUDO_TRACK_LENGTH;
          derivedFromTrack = originTrack;
          path = [{ zone: 'track', trackPos: originTrack }, ...path];
        } else if (first.zone === 'home' && typeof first.homeRank === 'number') {
          if (first.homeRank === 1) {
            derivedFromTrack = gateTrack;
            path = [{ zone: 'track', trackPos: gateTrack }, ...path];
          } else {
            path = [{ zone: 'home', homeRank: first.homeRank - 1, seatColor: seat }, ...path];
          }
        }
      }
    }

    let lastTrack: number | undefined;
    if (path) {
      for (let pi = path.length - 1; pi >= 0; pi -= 1) {
        if (path[pi].zone === 'track' && typeof path[pi].trackPos === 'number') {
          lastTrack = path[pi].trackPos;
          break;
        }
      }
    }
    const toTrack =
      typeof e.toTrack === 'number' && e.toTrack >= 0
        ? Math.floor(e.toTrack)
        : lastTrack !== undefined
          ? lastTrack
          : null;
    const toHomeRank =
      typeof e.toHomeRank === 'number' && e.toHomeRank >= 1
        ? Math.floor(e.toHomeRank)
        : typeof e.homeRank === 'number' && e.homeRank >= 1
          ? Math.floor(e.homeRank)
          : null;
    const actorId =
      typeof e.actorId === 'string'
        ? e.actorId
        : typeof e.playerId === 'string'
          ? e.playerId
          : undefined;
    const capturedPlayerId =
      typeof e.capturedPlayerId === 'string'
        ? e.capturedPlayerId
        : typeof e.targetPlayer === 'string'
          ? e.targetPlayer
          : null;
    const capturedHorseIndex =
      typeof e.capturedHorseIndex === 'number'
        ? Math.floor(e.capturedHorseIndex)
        : typeof e.targetHorse === 'number'
          ? Math.floor(e.targetHorse)
          : undefined;
    const luckyKind =
      typeof e.luckyKind === 'string'
        ? (e.luckyKind as LudoLuckyOutcome)
        : detail === 'bonus_turn' || detail === 'shield' || detail === 'boost2' || detail === 'jackpot'
          ? (detail as LudoLuckyOutcome)
          : null;
    const callout =
      typeof e.callout === 'string' && e.callout
        ? e.callout
        : mapGoEventCallout(tRaw, detail, dice);

    out.push({
      seq: Math.max(1, Math.floor(asNum(e.seq, i + 1))),
      type: tRaw,
      actorId,
      seatColor,
      horseIndex: typeof e.horseIndex === 'number' ? Math.floor(e.horseIndex) : undefined,
      dice,
      isDouble: asBool(e.isDouble, detail === 'double'),
      isOneSix: asBool(e.isOneSix, detail === 'one_six'),
      isBust: asBool(e.isBust, detail === 'triple_double_bust'),
      path,
      fromTrack: derivedFromTrack,
      toTrack,
      toHomeRank,
      capturedPlayerId,
      capturedSeatColor: isValidLudoSeatColor(capSeatRaw) ? capSeatRaw : null,
      capturedHorseIndex,
      luckyKind,
      bonusReason: typeof e.bonusReason === 'string' ? e.bonusReason : detail || null,
      callout,
    });
  }
  return out;
}

export function parseLudoOnlineState(raw: unknown): LudoGameState | null {
  const root = asRec(raw);
  if (!root) return null;
  const room = asRec(root.room);
  const r = asRec(room?.gameState) ?? asRec(root.gameState) ?? asRec(root.state) ?? root;
  if (!Array.isArray(r.players) || r.players.length === 0) return null;

  const rawMode = asStr(r.mode ?? room?.mode, 'classic_vn');
  const mode: LudoGameMode = isValidLudoMode(rawMode) ? rawMode : 'classic_vn';
  const rawTheme = asStr(r.boardTheme ?? room?.boardTheme, 'royal_wood');
  const boardTheme: LudoBoardTheme = isValidLudoTheme(rawTheme) ? rawTheme : 'royal_wood';
  const rawDiff = asStr(r.aiDifficulty ?? room?.aiDifficulty, 'medium');
  const aiDifficulty: LudoAiDifficulty = isValidLudoDifficulty(rawDiff) ? rawDiff : 'medium';

  const rawPhase = asStr(r.phase, 'rolling');
  const phase: LudoPhase =
    rawPhase === 'match_over'
      ? 'finished'
      : rawPhase === 'awaiting_roll'
        ? 'rolling'
        : rawPhase === 'awaiting_move'
          ? 'selecting'
          : VALID_PHASES.has(rawPhase as LudoPhase)
            ? (rawPhase as LudoPhase)
            : 'rolling';

  const standingsMap = new Map<string, { rank: number; eloDelta: number; score?: number }>();
  if (Array.isArray(r.finalStandings)) {
    for (const sEntry of r.finalStandings) {
      const s = asRec(sEntry);
      if (!s) continue;
      const pid = asStr(s.playerId);
      if (!pid) continue;
      standingsMap.set(pid, {
        rank: Math.max(1, Math.floor(asNum(s.placement ?? s.rank, 1))),
        eloDelta: Math.round(asNum(s.eloDelta, 0)),
        score: typeof s.score === 'number' ? Math.max(0, Math.round(s.score)) : undefined,
      });
    }
  }

  const players: LudoPlayerState[] = r.players.map((entry, idx) => {
    const p = asRec(entry) ?? {};
    const pt = asStr(p.playerType, 'guest');
    const isBot = asBool(p.isBot ?? p.isAi, pt === 'bot' || pt === 'ai');
    const seatRaw = asStr(p.seatColor);
    const seatColor: LudoSeatColor = isValidLudoSeatColor(seatRaw)
      ? seatRaw
      : LUDO_SEAT_ORDER[idx % 4];
    const horses = normHorses(p.horses);
    const lockedCount = horses.filter((h) => h.locked).length;
    const id = asStr(p.id, `p_${idx}`);
    const st = standingsMap.get(id);
    return {
      id,
      seatIndex: Math.floor(asNum(p.seatIndex, idx)),
      seatColor,
      playerType: isBot ? 'bot' : pt === 'user' ? 'user' : 'guest',
      playerId: typeof p.playerId === 'string' ? p.playerId : null,
      displayName: asStr(p.displayName, `Kỳ Thủ ${idx + 1}`),
      isBot,
      horses,
      horsesFinished: Math.max(lockedCount, Math.floor(asNum(p.horsesFinished, lockedCount))),
      captures: Math.max(0, Math.floor(asNum(p.captures, 0))),
      timesCaptured: Math.max(0, Math.floor(asNum(p.timesCaptured, 0))),
      doubleRolls: Math.max(0, Math.floor(asNum(p.doubleRolls, 0))),
      bonusTurns: Math.max(0, Math.floor(asNum(p.bonusTurns, 0))),
      score: st?.score ?? Math.max(0, Math.round(asNum(p.score, 0))),
      eloDelta: st?.eloDelta ?? Math.round(asNum(p.eloDelta, 0)),
      rank: st?.rank ?? Math.max(0, Math.floor(asNum(p.rank ?? p.placement, 0))),
      connected: asBool(p.connected, true),
    };
  });

  const currentIdx = Math.max(
    0,
    Math.min(players.length - 1, Math.floor(asNum(r.currentPlayerIndex ?? r.currentTurnSeat, 0))),
  );
  const currentPlayerId = asStr(r.currentPlayerId ?? r.currentTurnId, players[currentIdx]?.id ?? '');

  const dice = Array.isArray(r.dice)
    ? r.dice.map((d) => Math.max(1, Math.min(6, Math.floor(asNum(d, 1)))))
    : [];
  const diceUsed = Array.isArray(r.diceUsed)
    ? r.diceUsed.map((u) => Boolean(u))
    : dice.map(() => false);
  const diceRemaining = Array.isArray(r.diceRemaining)
    ? r.diceRemaining.map((d) => Math.max(1, Math.min(6, Math.floor(asNum(d, 1)))))
    : dice.filter((_, i) => !diceUsed[i]);

  const lastEvents = normAnimEvents(r.lastEvents ?? r.events);
  const maxEventSeq = lastEvents.reduce((mx, e) => Math.max(mx, e.seq), 0);
  const emoteRec = asRec(r.lastEmote) ?? asRec(room?.lastEmote);
  const emoteIdRaw = emoteRec ? asStr(emoteRec.emoteId) : '';
  const emotePlayerId = emoteRec ? asStr(emoteRec.playerId ?? emoteRec.actorId) : '';
  const emoteSender = emotePlayerId ? players.find((p) => p.id === emotePlayerId) : undefined;
  const emoteDisplayName = emoteRec
    ? asStr(emoteRec.displayName) || emoteSender?.displayName || 'Đối thủ'
    : '';
  const emoteSeatColor = emoteRec
    ? isValidLudoSeatColor(emoteRec.seatColor)
      ? emoteRec.seatColor
      : emoteSender?.seatColor
    : undefined;

  return {
    matchId: asStr(r.matchId, asStr(room?.id ?? root.id, 'ludo_online')),
    mode,
    boardTheme,
    aiDifficulty,
    phase,
    turnNumber: Math.max(1, Math.floor(asNum(r.turnNumber ?? r.totalTurns, 1))),
    currentPlayerIndex: currentIdx,
    currentPlayerId,
    dice,
    diceUsed,
    diceRemaining,
    consecutiveDoubles: Math.max(0, Math.floor(asNum(r.consecutiveDoubles, 0))),
    bonusTurnPending: asBool(r.bonusTurnPending ?? r.bonusTurnEarned, false),
    legalMoves: normLegalMoves(r.legalMoves),
    players,
    winnerId: asStr(r.winnerId) || null,
    isDraw: asBool(r.isDraw, false),
    totalCaptures: Math.max(0, Math.floor(asNum(r.totalCaptures, 0))),
    eventSeq: Math.max(maxEventSeq, Math.floor(asNum(r.eventSeq, maxEventSeq))),
    lastEvents,
    lastEmote:
      emoteRec && VALID_EMOTES.has(emoteIdRaw as LudoEmoteId)
        ? {
            seq: Math.floor(asNum(emoteRec.seq, 0)),
            playerId: emotePlayerId,
            displayName: emoteDisplayName,
            seatColor: emoteSeatColor,
            emoteId: emoteIdRaw as LudoEmoteId,
            timestampMs: asNum(emoteRec.timestampMs ?? emoteRec.sentAtMs, Date.now()),
          }
        : null,
    actionLog: Array.isArray(r.actionLog)
      ? r.actionLog.map((entry, idx) => {
          const item = asRec(entry) ?? {};
          return {
            seq: Math.floor(asNum(item.seq, idx + 1)),
            turn: Math.floor(asNum(item.turn, 1)),
            actorId: typeof item.actorId === 'string' ? item.actorId : undefined,
            text: asStr(item.text),
          };
        })
      : [],
    rngState: 0,
    startedAt: asStr(r.startedAt, new Date().toISOString()),
    finishedAt: asStr(r.finishedAt) || null,
    version: Math.max(0, Math.floor(asNum(r.version ?? room?.version ?? root.version, 0))),
  };
}

export function normalizeServerLudoSnapshot(raw: unknown): LudoRoomSnapshot | null {
  const root = asRec(raw);
  if (!root) return null;
  const r = asRec(root.room) ?? root;
  const gameState = parseLudoOnlineState(raw);
  const id = asStr(r.id || r.roomId, gameState?.matchId ?? '');
  if (!id && !gameState) return null;

  const rawMode = asStr(r.mode, gameState?.mode ?? 'classic_vn');
  const mode: LudoGameMode = isValidLudoMode(rawMode) ? rawMode : 'classic_vn';
  const rawTheme = asStr(r.boardTheme, gameState?.boardTheme ?? 'royal_wood');
  const boardTheme: LudoBoardTheme = isValidLudoTheme(rawTheme) ? rawTheme : 'royal_wood';
  const rawDiff = asStr(r.aiDifficulty ?? r.botDifficulty, gameState?.aiDifficulty ?? 'medium');
  const aiDifficulty: LudoAiDifficulty = isValidLudoDifficulty(rawDiff) ? rawDiff : 'medium';
  const rawStatus = asStr(r.status, 'playing');
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing';
  const rawMax = Math.round(asNum(r.maxPlayers, gameState?.players.length ?? 4));
  const maxPlayers: LudoPlayerCount = rawMax <= 2 ? 2 : rawMax === 3 ? 3 : 4;
  const rematchRoomId =
    asStr(r.rematchRoomId).trim() || asStr(root.rematchRoomId).trim() || undefined;
  const verifiedResult = (r.verifiedResult ?? root.verifiedResult ?? null) as GameResultEnvelope | null;

  return {
    id,
    roomCode: asStr(r.roomCode || r.code, id.slice(0, 6).toUpperCase()),
    status,
    mode,
    boardTheme,
    maxPlayers,
    aiDifficulty,
    hostActorId: asStr(r.hostActorId || r.hostPlayerId),
    myActorId:
      typeof r.myActorId === 'string'
        ? r.myActorId
        : typeof root.myActorId === 'string'
          ? root.myActorId
          : null,
    version: Math.max(0, Math.floor(asNum(r.version, gameState?.version ?? 0))),
    ...(rematchRoomId ? { rematchRoomId } : {}),
    gameState,
    ...(verifiedResult ? { verifiedResult } : {}),
  };
}

export class LudoOnlineHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'LudoOnlineHttpError';
    this.status = status;
  }
}

function buildAuthHeaders(config: LudoOverlayConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.accessToken) headers.Authorization = `Bearer ${config.accessToken}`;
  if (config.guestToken) headers['X-Guest-Token'] = config.guestToken;
  return headers;
}

export async function fetchLudoRoomSnapshot(
  config: LudoOverlayConfig,
): Promise<LudoRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}`,
    { method: 'GET', headers: buildAuthHeaders(config) },
  );
  if (!res.ok) throw new LudoOnlineHttpError(res.status, `ludo_room_http_${res.status}`);
  return normalizeServerLudoSnapshot((await res.json()) as unknown);
}

export async function postLudoAction(
  config: LudoOverlayConfig,
  payload: LudoOnlineActionPayload,
): Promise<LudoRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}/action`,
    {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) throw new LudoOnlineHttpError(res.status, `ludo_action_http_${res.status}`);
  return normalizeServerLudoSnapshot((await res.json()) as unknown);
}

export async function postLudoStepAi(
  config: LudoOverlayConfig,
): Promise<LudoRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}/step-ai`,
    { method: 'POST', headers: buildAuthHeaders(config), body: '{}' },
  );
  if (!res.ok) throw new LudoOnlineHttpError(res.status, `ludo_step_ai_http_${res.status}`);
  return normalizeServerLudoSnapshot((await res.json()) as unknown);
}

export async function postLudoRematch(
  config: LudoOverlayConfig,
): Promise<{ rematchRoomId: string; room: LudoRoomSnapshot | null } | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}/rematch`,
    { method: 'POST', headers: buildAuthHeaders(config), body: '{}' },
  );
  if (!res.ok) throw new LudoOnlineHttpError(res.status, `ludo_rematch_http_${res.status}`);
  const data = (await res.json()) as unknown;
  const root = asRec(data);
  const room = normalizeServerLudoSnapshot(data);
  const rematchRoomId = asStr(root?.rematchRoomId).trim() || room?.id || '';
  if (!rematchRoomId) return null;
  return { rematchRoomId, room };
}

export async function postLudoLeaveRoom(config: LudoOverlayConfig): Promise<void> {
  if (!config.roomId || !config.apiBaseUrl) return;
  try {
    await fetch(
      `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}/leave`,
      { method: 'POST', headers: buildAuthHeaders(config), body: '{}', keepalive: true },
    );
  } catch {
    // Non-fatal leave request
  }
}

export function subscribeLudoRoomStream(
  config: LudoOverlayConfig,
  onSnapshot: (snapshot: LudoRoomSnapshot) => void,
  onRematch?: (event: LudoRematchEvent) => void,
  onRoomClosed?: (reason?: string) => void,
): () => void {
  if (!config.roomId || !config.apiBaseUrl || typeof EventSource !== 'function') {
    return () => {};
  }
  const qs = new URLSearchParams();
  if (config.accessToken) qs.set('token', config.accessToken);
  if (config.guestToken) qs.set('guestToken', config.guestToken);
  const query = qs.toString();
  const url = `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}/stream${query ? `?${query}` : ''}`;

  let closed = false;
  let es: EventSource | null = null;
  let currentStatus = 'playing';
  let latestMyActorId: string | null = null;
  const detachPagehide = attachRoomPagehideLeave({
    url: `${config.apiBaseUrl}/api/minigames/ludo/rooms/${encodeURIComponent(config.roomId)}/leave`,
    headers: buildAuthHeaders(config),
    shouldLeave: () => currentStatus === 'waiting',
  });
  const trackSnap = (snap: LudoRoomSnapshot | null) => {
    if (!snap) return;
    if (snap.status) currentStatus = snap.status;
    if (snap.myActorId) latestMyActorId = snap.myActorId;
  };

  const handlePacket = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const snap = normalizeServerLudoSnapshot(JSON.parse(String(evt.data ?? '{}')) as unknown);
      trackSnap(snap);
      if (snap?.gameState) onSnapshot(snap);
    } catch {
      // Ignore malformed SSE packet
    }
  };

  const handleResync = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const snap = normalizeServerLudoSnapshot(JSON.parse(String(evt.data ?? '{}')) as unknown);
      trackSnap(snap);
      if (snap?.gameState) {
        onSnapshot(snap);
        return;
      }
    } catch {
      // Fall through to GET resync
    }
    void fetchLudoRoomSnapshot(config)
      .then((snap) => {
        trackSnap(snap);
        if (!closed && snap?.gameState) onSnapshot(snap);
      })
      .catch(() => {});
  };

  const handleRematch = (evt: MessageEvent) => {
    if (closed || !onRematch) return;
    try {
      const parsed = asRec(JSON.parse(String(evt.data ?? '{}')) as unknown);
      if (!parsed) return;
      const room = normalizeServerLudoSnapshot(parsed);
      const rematchRoomId = asStr(parsed.rematchRoomId).trim() || room?.rematchRoomId || '';
      if (!rematchRoomId) return;
      onRematch({
        rematchRoomId,
        room,
        version: Math.max(0, Math.floor(asNum(parsed.version, room?.version ?? 0))),
      });
    } catch {
      // Ignore malformed rematch SSE packet
    }
  };

  const handleRoomClosed = (evt: MessageEvent) => {
    if (closed) return;
    closed = true;
    detachPagehide();
    let reason: string | undefined;
    try {
      const parsed = asRec(JSON.parse(String(evt.data ?? '{}')) as unknown);
      if (parsed && typeof parsed.reason === 'string' && parsed.reason.trim()) {
        reason = parsed.reason.trim();
      }
    } catch {
      // Ignore malformed room_closed payload
    }
    try {
      es?.close();
    } catch {
      // Ignore close error
    }
    onRoomClosed?.(reason);
  };

  let probingError = false;
  const handleStreamError = () => {
    if (closed || probingError) return;
    probingError = true;
    void fetchLudoRoomSnapshot(config)
      .then((snap) => {
        if (!closed && snap?.gameState) {
          onSnapshot(snap);
        }
      })
      .catch((err: unknown) => {
        if (closed) return;
        if (err instanceof LudoOnlineHttpError && (err.status === 404 || err.status === 410)) {
          closed = true;
          detachPagehide();
          try {
            es?.close();
          } catch {
            // Ignore close error
          }
          onRoomClosed?.('room_not_found');
        }
      })
      .finally(() => {
        probingError = false;
      });
  };

  try {
    es = new EventSource(url);
    es.addEventListener('connected', handlePacket);
    es.addEventListener('state_update', handlePacket);
    es.addEventListener('resync', handleResync);
    es.addEventListener('rematch', handleRematch);
    es.addEventListener('room_closed', handleRoomClosed);
    attachRoomKickedSseListener(
      es,
      () => [latestMyActorId, config.myPlayerId, config.playerId],
      (reason) => {
      if (closed) return;
      closed = true;
      detachPagehide();
      try {
        es?.close();
      } catch {
        // Ignore close error
      }
      onRoomClosed?.(reason);
    });
    es.addEventListener('error', handleStreamError);
  } catch {
    es = null;
  }

  return () => {
    closed = true;
    detachPagehide();
    try {
      es?.close();
    } catch {
      // Ignore close error
    }
  };
}
