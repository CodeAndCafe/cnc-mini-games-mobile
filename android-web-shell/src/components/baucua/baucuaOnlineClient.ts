import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import { isDocumentHidden, subscribeDocumentVisibility } from '../../lib/arcadeAudio';
import {
  BAUCUA_FACES,
  BAUCUA_MODE_CONFIGS,
  clampBauCuaPlayerCount,
  createEmptyBets,
  createInitialCharms,
  isValidBauCuaCharm,
  isValidBauCuaFace,
  isValidBauCuaMode,
  type BauCuaActionPayload,
  type BauCuaAiDifficulty,
  type BauCuaCharmId,
  type BauCuaEventId,
  type BauCuaFace,
  type BauCuaGameState,
  type BauCuaMode,
  type BauCuaOverlayConfig,
  type BauCuaPhase,
  type BauCuaPlayerSettlement,
  type BauCuaPlayerState,
  type BauCuaRoomSnapshot,
  type BauCuaRoundHistoryEntry,
  type BauCuaStanding,
} from './baucuaTypes';

type AnyRec = Record<string, unknown>;

const VALID_PHASES = new Set<BauCuaPhase>(['betting', 'shaking', 'peeking', 'revealed', 'finished']);
const VALID_EVENTS = new Set<BauCuaEventId>([
  'none',
  'red_envelope_rain',
  'golden_die',
  'super_finale',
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

function normBets(raw: unknown): Record<BauCuaFace, number> {
  const rec = asRec(raw);
  const out = createEmptyBets();
  if (!rec) return out;
  for (const f of BAUCUA_FACES) {
    out[f] = Math.max(0, Math.floor(asNum(rec[f], 0)));
  }
  return out;
}

function normCharms(raw: unknown, enabled: boolean): Record<BauCuaCharmId, number> {
  const rec = asRec(raw);
  const out = createInitialCharms(enabled);
  if (!rec) return out;
  out.double_kim_bai = Math.max(0, Math.floor(asNum(rec.double_kim_bai, out.double_kim_bai)));
  out.lucky_shield = Math.max(0, Math.floor(asNum(rec.lucky_shield, out.lucky_shield)));
  out.lucky_charm = Math.max(0, Math.floor(asNum(rec.lucky_charm, out.lucky_charm)));
  return out;
}

function normDice(raw: unknown): [BauCuaFace, BauCuaFace, BauCuaFace] {
  if (!Array.isArray(raw) || raw.length < 3) return ['bau', 'cua', 'tom'];
  return [
    isValidBauCuaFace(raw[0]) ? raw[0] : 'bau',
    isValidBauCuaFace(raw[1]) ? raw[1] : 'cua',
    isValidBauCuaFace(raw[2]) ? raw[2] : 'tom',
  ];
}

function normPlayer(
  raw: unknown,
  idx: number,
  startingCoins: number,
  charmsEnabled: boolean,
  hostActorId: string,
  roomHostById: ReadonlyMap<string, boolean>,
): BauCuaPlayerState {
  const p = asRec(raw) ?? {};
  const id = asStr(p.id, `seat_${idx}`);
  const rawType = asStr(p.playerType).toLowerCase();
  const isAi = asBool(p.isAi ?? p.isBot, rawType === 'bot' || rawType === 'ai');
  const playerType: 'user' | 'guest' | 'bot' = isAi
    ? 'bot'
    : rawType === 'guest'
      ? 'guest'
      : 'user';
  const activeCharm = isValidBauCuaCharm(p.activeCharm) ? p.activeCharm : null;
  const charmFace = isValidBauCuaFace(p.charmFace) ? p.charmFace : null;
  const isHost = hostActorId
    ? id === hostActorId
    : roomHostById.has(id)
      ? Boolean(roomHostById.get(id))
      : asBool(p.isHost, idx === 0);
  return {
    id,
    seatIndex: Math.max(0, Math.floor(asNum(p.seatIndex, idx))),
    playerType,
    playerId: typeof p.playerId === 'string' && p.playerId.trim() ? p.playerId : null,
    displayName: asStr(p.displayName, `Ghế ${idx + 1}`),
    isAi,
    coins: Math.max(0, Math.floor(asNum(p.coins, startingCoins))),
    startingCoins: Math.max(0, Math.floor(asNum(p.startingCoins, startingCoins))),
    bets: normBets(p.bets),
    lastBets: normBets(p.lastRoundBets ?? p.lastBets),
    locked: asBool(p.locked, false),
    activeCharm,
    charmFace,
    charmsRemaining: normCharms(p.charmsLeft ?? p.charmsRemaining, charmsEnabled),
    roundStreak: Math.max(0, Math.floor(asNum(p.roundStreak, 0))),
    bestStreak: Math.max(0, Math.floor(asNum(p.bestStreak, 0))),
    roundsWon: Math.max(0, Math.floor(asNum(p.roundsWon, 0))),
    tripleHits: Math.max(0, Math.floor(asNum(p.tripleHits, 0))),
    jackpotsWon: Math.max(0, Math.floor(asNum(p.jackpotsWon, 0))),
    dealerWins: Math.max(0, Math.floor(asNum(p.dealerWins, 0))),
    rescuesUsed: Math.max(0, Math.floor(asNum(p.rescuesUsed, 0))),
    lastRoundDelta: Math.round(asNum(p.lastRoundNet ?? p.lastRoundDelta, 0)),
    ...(typeof p.eloDelta === 'number' ? { eloDelta: Math.round(p.eloDelta) } : {}),
    ...(typeof p.rank === 'number' ? { rank: Math.floor(p.rank) } : {}),
    isHost,
    connected: asBool(p.connected, true),
  };
}

function normHistory(raw: unknown): BauCuaRoundHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: BauCuaRoundHistoryEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const h = asRec(raw[i]);
    if (!h) continue;
    const rawEvt = asStr(h.event, 'none') as BauCuaEventId;
    const rawSettlements = Array.isArray(h.settlements) ? h.settlements : [];
    const settlements: BauCuaPlayerSettlement[] = rawSettlements
      .map((item) => {
        const s = asRec(item);
        if (!s) return null;
        return {
          playerId: asStr(s.playerId),
          displayName: asStr(s.displayName),
          betTotal: Math.max(0, Math.floor(asNum(s.totalBet ?? s.betTotal, 0))),
          payoutTotal: Math.max(0, Math.floor(asNum(s.returned ?? s.payoutTotal, 0))),
          netDelta: Math.round(asNum(s.netDelta, 0)),
          jackpotShare: Math.max(0, Math.floor(asNum(s.jackpotShare, 0))),
          rainBonus: Math.max(0, Math.floor(asNum(s.redEnvelopeBonus ?? s.rainBonus, 0))),
          shieldRefund: Math.max(0, Math.floor(asNum(s.shieldRefund, 0))),
          streakBonus: Math.max(0, Math.floor(asNum(s.streakBonus, 0))),
          wasDealer: asBool(s.isDealer ?? s.wasDealer, false),
        };
      })
      .filter((s): s is BauCuaPlayerSettlement => s !== null);
    const dice = normDice(h.dice);
    const sumJackpotShares = settlements.reduce((sum, s) => sum + s.jackpotShare, 0);
    const jackpotWonAmount =
      h.jackpotWonAmount !== undefined
        ? Math.max(0, Math.floor(asNum(h.jackpotWonAmount, 0)))
        : asBool(h.jackpotTriggered, false)
          ? Math.max(0, Math.floor(sumJackpotShares || asNum(h.jackpotPotBefore, 0)))
          : 0;
    out.push({
      round: Math.max(1, Math.floor(asNum(h.round, i + 1))),
      dice,
      luckyMascot: isValidBauCuaFace(h.luckyMascot) ? h.luckyMascot : null,
      event: VALID_EVENTS.has(rawEvt) ? rawEvt : 'none',
      isTriple: asBool(h.isTriple, dice[0] === dice[1] && dice[1] === dice[2]),
      jackpotWonAmount,
      settlements,
    });
  }
  return out;
}

function normStandings(raw: unknown): BauCuaStanding[] {
  if (!Array.isArray(raw)) return [];
  const out: BauCuaStanding[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const s = asRec(raw[i]);
    if (!s) continue;
    out.push({
      playerId: asStr(s.playerId),
      displayName: asStr(s.displayName, `Hạng ${i + 1}`),
      rank: Math.max(1, Math.floor(asNum(s.placement ?? s.rank, i + 1))),
      finalCoins: Math.max(0, Math.floor(asNum(s.finalCoins ?? s.coins, 0))),
      netProfit: Math.round(asNum(s.netProfit, 0)),
      tripleHits: Math.max(0, Math.floor(asNum(s.tripleHits, 0))),
      jackpotsWon: Math.max(0, Math.floor(asNum(s.jackpotsWon, 0))),
      dealerWins: Math.max(0, Math.floor(asNum(s.dealerWins, 0))),
      roundsWon: Math.max(0, Math.floor(asNum(s.roundsWon, 0))),
      rescuesUsed: Math.max(0, Math.floor(asNum(s.rescuesUsed, 0))),
      eloDelta: Math.round(asNum(s.eloDelta, 0)),
      isBot: asBool(s.isBot ?? s.isAi, false),
    });
  }
  return out;
}

export function normalizeServerBauCuaState(raw: unknown): BauCuaGameState | null {
  const root = asRec(raw);
  if (!root) return null;
  const room = asRec(root.room);
  const g = asRec(root.gameState) ?? asRec(room?.gameState) ?? asRec(root.state) ?? root;
  if (!Array.isArray(g.players) || g.players.length === 0) return null;

  const mode: BauCuaMode = isValidBauCuaMode(g.mode ?? room?.mode)
    ? ((g.mode ?? room?.mode) as BauCuaMode)
    : 'festival_chaos';
  const cfg = BAUCUA_MODE_CONFIGS[mode];
  const rawPhaseStr = asStr(g.phase, 'betting').toLowerCase();
  const mappedPhase: BauCuaPhase =
    rawPhaseStr === 'reveal'
      ? 'revealed'
      : rawPhaseStr === 'match_over'
        ? 'finished'
        : VALID_PHASES.has(rawPhaseStr as BauCuaPhase)
          ? (rawPhaseStr as BauCuaPhase)
          : 'betting';
  const rawEvt = asStr(g.event, 'none') as BauCuaEventId;
  const specObj = asRec(g.spec);
  const startingCoins = Math.max(
    100,
    Math.floor(asNum(g.startingCoins ?? specObj?.startingCoins, cfg.startingCoins)),
  );
  const dice = normDice(g.currentDice ?? g.dice);
  const hostActorId = asStr(room?.hostActorId ?? root.hostActorId ?? room?.hostPlayerId ?? root.hostPlayerId);
  const roomHostById = new Map<string, boolean>();
  const roomPlayers = Array.isArray(room?.players)
    ? room.players
    : Array.isArray(root.players) && root !== g
      ? root.players
      : [];
  for (const rp of roomPlayers) {
    const rpr = asRec(rp);
    if (rpr && typeof rpr.id === 'string' && typeof rpr.isHost === 'boolean') {
      roomHostById.set(rpr.id, rpr.isHost);
    }
  }
  const players = g.players.map((p, idx) =>
    normPlayer(p, idx, startingCoins, cfg.charms, hostActorId, roomHostById),
  );
  const rawDealerSeat = g.dealerSeat ?? g.dealerSeatIndex;
  const dealerSeatIndex =
    typeof rawDealerSeat === 'number' && rawDealerSeat >= 0
      ? Math.floor(rawDealerSeat)
      : null;

  return {
    matchId: asStr(g.matchId ?? room?.id ?? root.id, 'baucua-online'),
    mode,
    phase: mappedPhase,
    round: Math.max(1, Math.floor(asNum(g.round, 1))),
    totalRounds: Math.max(1, Math.floor(asNum(g.totalRounds ?? specObj?.totalRounds, cfg.totalRounds))),
    startingCoins,
    minBet: Math.max(10, Math.floor(asNum(g.minBet ?? specObj?.minBet, cfg.minBet))),
    maxBetPerRound: Math.max(
      50,
      Math.floor(asNum(g.maxBetPerRound ?? specObj?.maxBetPerRound, cfg.maxBetPerRound)),
    ),
    roundMaxBet: Math.max(
      50,
      Math.floor(asNum(g.maxBetForRound ?? g.roundMaxBet ?? g.maxBetPerRound, cfg.maxBetPerRound)),
    ),
    dealerSeatIndex,
    luckyMascot: isValidBauCuaFace(g.luckyMascot) ? g.luckyMascot : null,
    event: VALID_EVENTS.has(rawEvt) ? rawEvt : 'none',
    jackpotPot: Math.max(0, Math.floor(asNum(g.jackpotPot, cfg.startPot))),
    dice,
    isTriple: asBool(g.isTriple, dice[0] === dice[1] && dice[1] === dice[2]),
    players,
    history: normHistory(g.rollHistory ?? g.history),
    standings: normStandings(g.finalStandings ?? g.standings),
    winnerId: typeof g.winnerId === 'string' && g.winnerId.trim() ? g.winnerId : null,
    rngState: Math.floor(asNum(g.rngState, 1)),
    startedAt: asStr(g.startedAt, new Date().toISOString()),
    finishedAt: typeof g.finishedAt === 'string' ? g.finishedAt : null,
  };
}

export function normalizeServerBauCuaSnapshot(raw: unknown): BauCuaRoomSnapshot | null {
  const root = asRec(raw);
  if (!root) return null;
  const r = asRec(root.room) ?? root;
  const gameState = normalizeServerBauCuaState(raw);
  const id = asStr(r.id, gameState?.matchId ?? '');
  if (!id && !gameState) return null;

  const mode: BauCuaMode = isValidBauCuaMode(r.mode ?? gameState?.mode)
    ? ((r.mode ?? gameState?.mode) as BauCuaMode)
    : 'festival_chaos';
  const rawStatus = asStr(r.status, 'playing');
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing';
  const rawDiff = asStr(r.aiDifficulty, 'medium');
  const aiDifficulty: BauCuaAiDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';

  const rematchRoomId =
    typeof r.rematchRoomId === 'string' && r.rematchRoomId.trim()
      ? r.rematchRoomId.trim()
      : typeof root.rematchRoomId === 'string' && root.rematchRoomId.trim()
        ? root.rematchRoomId.trim()
        : null;
  const verifiedResult = r.verifiedResult ?? root.verifiedResult ?? undefined;

  return {
    id,
    roomCode: asStr(r.code ?? r.roomCode, id.slice(0, 6).toUpperCase()),
    status,
    mode,
    maxPlayers: clampBauCuaPlayerCount(r.maxPlayers),
    aiDifficulty,
    hostActorId: asStr(r.hostActorId ?? r.hostPlayerId),
    myActorId:
      typeof r.myActorId === 'string'
        ? r.myActorId
        : typeof root.myActorId === 'string'
          ? root.myActorId
          : null,
    gameState,
    version: Math.max(0, Math.floor(asNum(r.version, gameState?.round ?? 0))),
    ...(rematchRoomId ? { rematchRoomId } : {}),
    ...(verifiedResult !== undefined ? { verifiedResult } : {}),
  };
}

export class BauCuaOnlineHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'BauCuaOnlineHttpError';
    this.status = status;
  }
}

function buildAuthHeaders(config: BauCuaOverlayConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.accessToken) headers.Authorization = `Bearer ${config.accessToken}`;
  if (config.guestToken) headers['X-Guest-Token'] = config.guestToken;
  return headers;
}

export async function fetchBauCuaRoomSnapshot(
  config: BauCuaOverlayConfig,
): Promise<BauCuaRoomSnapshot | null> {
  const code = config.roomId || config.roomCode;
  if (!code || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/baucua/rooms/${encodeURIComponent(code)}`,
    { method: 'GET', headers: buildAuthHeaders(config) },
  );
  if (!res.ok) throw new BauCuaOnlineHttpError(res.status, `baucua_room_http_${res.status}`);
  return normalizeServerBauCuaSnapshot((await res.json()) as unknown);
}

export async function postBauCuaAction(
  config: BauCuaOverlayConfig,
  payload: BauCuaActionPayload,
): Promise<BauCuaRoomSnapshot | null> {
  const code = config.roomId || config.roomCode;
  if (!code || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/baucua/rooms/${encodeURIComponent(code)}/action`,
    {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) throw new BauCuaOnlineHttpError(res.status, `baucua_action_http_${res.status}`);
  return normalizeServerBauCuaSnapshot((await res.json()) as unknown);
}

export async function postBauCuaRematch(
  config: BauCuaOverlayConfig,
): Promise<{ rematchRoomId?: string; snapshot?: BauCuaRoomSnapshot | null } | null> {
  const code = config.roomId || config.roomCode;
  if (!code || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/baucua/rooms/${encodeURIComponent(code)}/rematch`,
    { method: 'POST', headers: buildAuthHeaders(config), body: '{}' },
  );
  if (!res.ok) throw new BauCuaOnlineHttpError(res.status, `baucua_rematch_http_${res.status}`);
  const data = (await res.json()) as AnyRec;
  return {
    rematchRoomId: typeof data.rematchRoomId === 'string' ? data.rematchRoomId : undefined,
    snapshot: normalizeServerBauCuaSnapshot(data),
  };
}

export async function postBauCuaLeaveRoom(config: BauCuaOverlayConfig): Promise<void> {
  const code = config.roomId || config.roomCode;
  if (!code || !config.apiBaseUrl) return;
  try {
    await fetch(
      `${config.apiBaseUrl}/api/minigames/baucua/rooms/${encodeURIComponent(code)}/leave`,
      { method: 'POST', headers: buildAuthHeaders(config), body: '{}', keepalive: true },
    );
  } catch {
    // Best-effort leave cleanup
  }
}

export async function postBauCuaSoloRecord(
  config: BauCuaOverlayConfig,
  payload: Record<string, unknown>,
): Promise<{ eloDelta?: number; verifiedResult?: unknown } | null> {
  if (!config.apiBaseUrl) return null;
  try {
    const res = await fetch(`${config.apiBaseUrl}/api/minigames/baucua/solo/record`, {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as AnyRec;
    return {
      eloDelta: typeof data.eloDelta === 'number' ? Math.round(data.eloDelta) : undefined,
      verifiedResult: data.verifiedResult,
    };
  } catch {
    return null;
  }
}

export function subscribeBauCuaRoomStream(
  config: BauCuaOverlayConfig,
  handlers: {
    onSnapshot: (snap: BauCuaRoomSnapshot) => void;
    onRoomClosed?: (reason: string) => void;
  },
): () => void {
  const code = config.roomId || config.roomCode;
  if (!code || !config.apiBaseUrl) return () => {};
  let disposed = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let es: EventSource | null = null;
  let currentStatus = 'playing';
  let latestMyActorId: string | null = null;
  const detachPagehide = attachRoomPagehideLeave({
    url: `${config.apiBaseUrl}/api/minigames/baucua/rooms/${encodeURIComponent(code)}/leave`,
    headers: buildAuthHeaders(config),
    shouldLeave: () => currentStatus === 'waiting',
  });
  const trackSnap = (snap: BauCuaRoomSnapshot | null) => {
    if (!snap) return;
    if (snap.status) currentStatus = snap.status;
    if (snap.myActorId) latestMyActorId = snap.myActorId;
  };

  const stopPolling = () => {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  const closeSource = () => {
    if (es) {
      try {
        es.close();
      } catch {
        // Ignore close error
      }
      es = null;
    }
  };

  const handleClosed = (reason: string) => {
    if (disposed) return;
    disposed = true;
    detachPagehide();
    stopPolling();
    closeSource();
    handlers.onRoomClosed?.(reason);
  };

  const schedulePoll = (delayMs = 2500) => {
    stopPolling();
    if (disposed || isDocumentHidden()) return;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (disposed || isDocumentHidden()) return;
      void fetchBauCuaRoomSnapshot(config)
        .then((snap) => {
          trackSnap(snap);
          if (!disposed && snap) handlers.onSnapshot(snap);
          if (!disposed) schedulePoll(2500);
        })
        .catch((err) => {
          if (err instanceof BauCuaOnlineHttpError && err.status === 404) {
            handleClosed('room_not_found');
            return;
          }
          if (!disposed) schedulePoll(4000);
        });
    }, delayMs);
  };

  if (typeof EventSource === 'function') {
    const qs: string[] = [];
    if (config.accessToken) qs.push(`token=${encodeURIComponent(config.accessToken)}`);
    if (config.guestToken) qs.push(`guestToken=${encodeURIComponent(config.guestToken)}`);
    const url = `${config.apiBaseUrl}/api/minigames/baucua/rooms/${encodeURIComponent(code)}/stream${qs.length ? `?${qs.join('&')}` : ''}`;
    try {
      es = new EventSource(url);
      const handleMsg = (ev: MessageEvent) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(String(ev.data)) as AnyRec;
          if (parsed.type === 'room_closed' || parsed.event === 'room_closed') {
            handleClosed('room_closed');
            return;
          }
          const snap = normalizeServerBauCuaSnapshot(parsed);
          trackSnap(snap);
          if (snap) handlers.onSnapshot(snap);
        } catch {
          // Ignore malformed SSE event
        }
      };
      es.onmessage = handleMsg;
      es.addEventListener('state', handleMsg as EventListener);
      es.addEventListener('state_update', handleMsg as EventListener);
      es.addEventListener('snapshot', handleMsg as EventListener);
      es.addEventListener('room_closed', () => {
        handleClosed('room_closed');
      });
      attachRoomKickedSseListener(
        es,
        () => [latestMyActorId, config.myPlayerId, config.playerId],
        (reason) => {
          handleClosed(reason);
        },
      );
      const handleError = () => {
        if (disposed) return;
        void fetchBauCuaRoomSnapshot(config)
          .then((snap) => {
            trackSnap(snap);
            if (!disposed && snap) handlers.onSnapshot(snap);
          })
          .catch((err) => {
            if (err instanceof BauCuaOnlineHttpError && err.status === 404) {
              handleClosed('room_not_found');
            } else if (!disposed) {
              schedulePoll(2500);
            }
          });
      };
      es.onerror = handleError;
      es.addEventListener('error', handleError);
    } catch {
      schedulePoll(2000);
    }
  } else {
    schedulePoll(2000);
  }

  const unsubVis = subscribeDocumentVisibility((hidden) => {
    if (hidden) {
      stopPolling();
    } else if (!disposed && !es) {
      schedulePoll(500);
    }
  });

  return () => {
    disposed = true;
    detachPagehide();
    stopPolling();
    unsubVis();
    closeSource();
  };
}
