import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS, resolveCardSentiment } from './boardData';
import type {
  ActionPayload,
  CardSentiment,
  GamePhase,
  GoojfCardOrigin,
  MonopolyGameState,
  MonopolyLaunchConfig,
  MonopolyTurnLimit,
  PlayerType,
  PendingJailEntry,
  PendingTaxChoice,
  TradeOffer,
} from './monopolyTypes';

const FETCH_TIMEOUT_MS = 10_000;
const SSE_INITIAL_BACKOFF_MS = 1_000;
const SSE_MAX_BACKOFF_MS = 12_000;
const DEGRADED_POLL_INTERVAL_MS = 4_000;

function buildHeaders(cfg: MonopolyLaunchConfig): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (cfg.authToken) headers.Authorization = `Bearer ${cfg.authToken}`;
  if (cfg.guestToken) headers['X-Guest-Token'] = cfg.guestToken;
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

const CARD_SPEC_BY_ID = new Map(
  [...CHANCE_CARDS, ...COMMUNITY_CHEST_CARDS].map((c) => [c.id, c]),
);

const SERVER_EVENT_TYPE_MAP: Record<string, MonopolyGameState['events'][number]['type']> = {
  go_salary: 'passed_go',
  rent_charged: 'rent_paid',
  utility_card_rent: 'rent_paid',
  no_rent_owner_in_jail: 'rent_waived',
  rent_waived: 'rent_waived',
  tax_due: 'tax_paid',
  tax_choice_prompt: 'tax_choice_prompt',
  free_parking_pot: 'free_parking_won',
  build_house: 'house_built',
  upgrade_property: 'house_built',
  sell_house: 'house_sold',
  sell_house_shortage: 'house_sold',
  mortgage: 'property_mortgaged',
  unmortgage: 'property_unmortgaged',
  mortgage_transfer_fee: 'mortgage_transfer_resolved',
  mortgage_transfer_unmortgage: 'mortgage_transfer_resolved',
  mortgage_transfer_kept: 'mortgage_transfer_resolved',
  mortgage_transfer_unmortgaged: 'mortgage_transfer_resolved',
  auction_no_bids: 'auction_unsold',
  jail_entry_prompt: 'jail_entry_prompt',
  jail_bail_paid: 'left_jail',
  jail_goojf_used: 'left_jail',
  jail_doubles_escape: 'left_jail',
  jail_forced_bail: 'left_jail',
  bankruptcy: 'player_bankrupt',
  bankruptcy_bank: 'player_bankrupt',
  bankruptcy_multi: 'player_bankrupt',
  bankruptcy_multi_creditor: 'player_bankrupt',
  vietnam_quick_win: 'vietnam_quick_win',
};

function normalizeGoojfCards(raw: unknown): GoojfCardOrigin[] {
  if (!Array.isArray(raw)) return [];
  const out: GoojfCardOrigin[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const s = item.trim().toLowerCase();
      if (s === 'community_chest' || s === 'cc05' || s === 'chest') out.push('community_chest');
      else out.push('chance');
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const rawDeck = String(
        rec.deck ?? rec.Deck ?? rec.origin ?? rec.cardId ?? rec.id ?? '',
      ).toLowerCase();
      if (rawDeck === 'community_chest' || rawDeck === 'cc05' || rawDeck.includes('chest')) {
        out.push('community_chest');
      } else {
        out.push('chance');
      }
    }
  }
  return out;
}

function normalizeSentiment(raw: unknown): CardSentiment | undefined {
  if (raw === 'positive' || raw === 'negative' || raw === 'neutral') return raw;
  return undefined;
}

function normalizePlayerType(raw: Record<string, unknown>): PlayerType {
  const pt = typeof raw.playerType === 'string' ? raw.playerType.trim().toLowerCase() : '';
  if (pt === 'bot' || raw.isBot === true) return 'bot';
  if (pt === 'user') return 'user';
  return 'guest';
}

function normalizeActiveTrade(raw: unknown): TradeOffer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const status = typeof r.status === 'string' ? r.status.trim().toLowerCase() : '';
  // Strictly require status === 'pending' so resolved/cancelled/stale trade objects NEVER lock UI!
  if (status !== 'pending') return null;
  const fromPlayerId = typeof r.fromPlayerId === 'string' ? r.fromPlayerId.trim() : '';
  const toPlayerId = typeof r.toPlayerId === 'string' ? r.toPlayerId.trim() : '';
  if (!fromPlayerId || !toPlayerId) return null;
  return {
    id: typeof r.id === 'string' && r.id ? r.id : `trade_${fromPlayerId}_${toPlayerId}`,
    fromPlayerId,
    toPlayerId,
    offerCash: typeof r.offerCash === 'number' && Number.isFinite(r.offerCash) ? r.offerCash : 0,
    requestCash:
      typeof r.requestCash === 'number' && Number.isFinite(r.requestCash) ? r.requestCash : 0,
    offerTiles: Array.isArray(r.offerTiles)
      ? r.offerTiles.filter((n): n is number => typeof n === 'number')
      : [],
    requestTiles: Array.isArray(r.requestTiles)
      ? r.requestTiles.filter((n): n is number => typeof n === 'number')
      : [],
    offerGoojf: typeof r.offerGoojf === 'number' && Number.isFinite(r.offerGoojf) ? r.offerGoojf : 0,
    requestGoojf:
      typeof r.requestGoojf === 'number' && Number.isFinite(r.requestGoojf) ? r.requestGoojf : 0,
    status: 'pending',
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  };
}

export function serializeWireAction(action: ActionPayload): Record<string, unknown> {
  switch (action.type) {
    case 'pay_jail_bail': return { type: 'pay_bail' };
    case 'use_jail_card': return { type: 'use_goojf' };
    case 'roll_jail_doubles': return { type: 'roll_dice' };
    case 'confirm_jail_use_goojf': return { type: 'confirm_jail_use_goojf' };
    case 'confirm_jail_enter': return { type: 'confirm_jail_enter' };
    case 'choose_income_tax': return { type: 'choose_income_tax', taxChoice: action.taxChoice, choice: action.taxChoice };
    case 'acknowledge_card': return { type: 'acknowledge_card' };
    case 'roll_utility_dice': return { type: 'roll_utility_dice' };
    case 'skip_upgrade': return { type: 'skip_upgrade' };
    case 'upgrade_property':
      return action.tileIndex !== undefined
        ? { type: 'upgrade_property', tileIndex: action.tileIndex, tileId: action.tileIndex }
        : { type: 'upgrade_property' };
    case 'build_house':
    case 'mortgage_property':
    case 'unmortgage_property':
      return { type: action.type, tileIndex: action.tileIndex, tileId: action.tileIndex };
    case 'sell_house':
      return {
        type: action.type,
        tileIndex: action.tileIndex,
        tileId: action.tileIndex,
        ...(action.targetLevel !== undefined ? { targetLevel: action.targetLevel } : {}),
      };
    case 'resolve_mortgage_transfer':
      return {
        type: action.type,
        transferId: action.transferId,
        choice: action.choice,
        ...(action.tileIndex !== undefined
          ? { tileIndex: action.tileIndex, tileId: action.tileIndex }
          : {}),
      };
    case 'propose_trade':
      return {
        ...action,
        offerTileIds: action.offerTiles,
        requestTileIds: action.requestTiles,
      };
    default:
      return { ...action };
  }
}

export function normalizeServerGameState(raw: unknown): MonopolyGameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const st = raw as Record<string, unknown>;
  if (typeof st.phase !== 'string' || !Array.isArray(st.players)) return null;

  const base = st as unknown as MonopolyGameState;
  const players = base.players.map((p) => {
    const rawP = p as unknown as Record<string, unknown>;
    return {
      ...p,
      playerType: normalizePlayerType(rawP),
      isBotTakeover: Boolean(rawP.isBotTakeover),
      goojfCards: normalizeGoojfCards(rawP.goojfCards),
    };
  });
  const events = Array.isArray(base.events)
    ? base.events.map((ev) => ({
        ...ev,
        type: SERVER_EVENT_TYPE_MAP[String(ev.type)] ?? ev.type,
      }))
    : [];

  const rawRules = (
    st.rules && typeof st.rules === 'object' ? st.rules : {}
  ) as Record<string, unknown>;
  const rawLimit = typeof rawRules.turnLimit === 'number' ? rawRules.turnLimit : 0;
  const turnLimit: MonopolyTurnLimit =
    rawLimit === 35 ? 35 : rawLimit === 60 ? 60 : rawLimit === 100 ? 100 : 0;
  const rules: MonopolyGameState['rules'] = {
    freeParkingPot: Boolean(rawRules.freeParkingPot),
    doubleGoSalary: Boolean(rawRules.doubleGoSalary),
    turnLimit,
    incomeTaxChoice: Boolean(rawRules.incomeTaxChoice),
    noRentInJail: Boolean(rawRules.noRentInJail),
    skipAuctionOnDecline: Boolean(rawRules.skipAuctionOnDecline),
    vietnamQuickWin: Boolean(rawRules.vietnamQuickWin),
    visitUpgrade: Boolean(rawRules.visitUpgrade),
  };

  let pendingJailEntry: PendingJailEntry | null = null;
  if (st.pendingJailEntry && typeof st.pendingJailEntry === 'object') {
    const pje = st.pendingJailEntry as Record<string, unknown>;
    const rawSrc = String(pje.source ?? 'go_to_jail_tile');
    const source: PendingJailEntry['source'] =
      rawSrc === 'card' || rawSrc === 'three_doubles' ? rawSrc : 'go_to_jail_tile';
    pendingJailEntry = {
      playerId: String(pje.playerId ?? ''),
      source,
      reasonVi: String(pje.reasonVi ?? 'Lệnh vào Nhà Tù!'),
      ...(typeof pje.reasonEn === 'string' ? { reasonEn: pje.reasonEn } : {}),
      ...(typeof pje.cardId === 'string' && pje.cardId ? { cardId: pje.cardId } : {}),
      goojfCount: typeof pje.goojfCount === 'number' ? pje.goojfCount : 1,
    };
  }

  let pendingTaxChoice: PendingTaxChoice | null = null;
  if (st.pendingTaxChoice && typeof st.pendingTaxChoice === 'object') {
    const ptc = st.pendingTaxChoice as Record<string, unknown>;
    pendingTaxChoice = {
      playerId: String(ptc.playerId ?? ''),
      tileIndex: typeof ptc.tileIndex === 'number' ? ptc.tileIndex : 4,
      fixedAmount: typeof ptc.fixedAmount === 'number' ? ptc.fixedAmount : 2500,
      percentAmount: typeof ptc.percentAmount === 'number' ? ptc.percentAmount : 1500,
    };
  }

  const pendingUtilityRoll = Boolean(st.pendingUtilityRoll);
  const activeTrade = normalizeActiveTrade(st.activeTrade);

  let phase: GamePhase = base.phase;
  const curIdx = typeof base.currentPlayerIndex === 'number' ? base.currentPlayerIndex : 0;
  const curPlayer = players[curIdx];
  if (phase === 'trade_pending' && !activeTrade) {
    phase = base.hasRolledThisTurn ? 'turn_end' : curPlayer?.inJail ? 'jail_decision' : 'pre_roll';
  }
  if (phase === 'pre_roll' && curPlayer?.inJail) {
    phase = 'jail_decision';
  } else if (phase === 'card_reveal' && pendingUtilityRoll) {
    phase = 'utility_card_roll';
  }

  let lastDrawnCard = base.lastDrawnCard ?? null;
  if (lastDrawnCard && lastDrawnCard.card) {
    const rawDrawn = lastDrawnCard as unknown as Record<string, unknown>;
    const rawCard = lastDrawnCard.card as unknown as Record<string, unknown>;
    const cardId = typeof rawCard.id === 'string' ? rawCard.id : '';
    const localSpec = CARD_SPEC_BY_ID.get(cardId);
    const wireSentiment =
      normalizeSentiment(rawDrawn.sentiment) ?? normalizeSentiment(rawCard.sentiment);
    const tileIndex =
      typeof rawDrawn.tileIndex === 'number' ? rawDrawn.tileIndex : curPlayer?.position;
    if (localSpec) {
      lastDrawnCard = {
        ...lastDrawnCard,
        card: localSpec,
        ...(tileIndex !== undefined ? { tileIndex } : {}),
        sentiment: wireSentiment ?? localSpec.sentiment,
      };
    } else if (typeof rawCard.titleVi !== 'string') {
      const title = typeof rawCard.title === 'string' ? rawCard.title : cardId;
      const desc = typeof rawCard.description === 'string' ? rawCard.description : '';
      lastDrawnCard = {
        ...lastDrawnCard,
        ...(tileIndex !== undefined ? { tileIndex } : {}),
        sentiment: wireSentiment ?? 'neutral',
        card: {
          ...lastDrawnCard.card,
          sentiment: wireSentiment ?? 'neutral',
          titleVi: title,
          titleEn: title,
          titleJa: title,
          textVi: desc,
          textEn: desc,
          textJa: desc,
        },
      };
    }
  }

  const normalized: MonopolyGameState = {
    ...base,
    rules,
    phase,
    players,
    activeTrade,
    properties: base.properties && typeof base.properties === 'object' ? base.properties : {},
    pendingUpgradeTileIndex:
      typeof st.pendingUpgradeTileIndex === 'number' ? st.pendingUpgradeTileIndex : null,
    pendingJailEntry,
    pendingTaxChoice,
    pendingUtilityRoll,
    pendingMortgageTransfers: Array.isArray(base.pendingMortgageTransfers)
      ? base.pendingMortgageTransfers
      : [],
    events,
    standings: Array.isArray(base.standings) ? base.standings : [],
    chanceDeck: Array.isArray(base.chanceDeck) ? base.chanceDeck : [],
    chanceDiscard: Array.isArray(base.chanceDiscard) ? base.chanceDiscard : [],
    communityDeck: Array.isArray(base.communityDeck) ? base.communityDeck : [],
    communityDiscard: Array.isArray(base.communityDiscard) ? base.communityDiscard : [],
    lastDrawnCard,
  };

  if (normalized.lastDrawnCard && !normalized.lastDrawnCard.sentiment) {
    normalized.lastDrawnCard = {
      ...normalized.lastDrawnCard,
      sentiment: resolveCardSentiment(
        normalized,
        normalized.lastDrawnCard.card,
        normalized.lastDrawnCard.playerId,
      ),
    };
  }

  return normalized;
}

function extractGameStateFromRoomJson(raw: unknown): MonopolyGameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (rec.gameState && typeof rec.gameState === 'object') {
    return normalizeServerGameState(rec.gameState);
  }
  const room =
    rec.room && typeof rec.room === 'object' ? (rec.room as Record<string, unknown>) : null;
  if (room?.gameState && typeof room.gameState === 'object') {
    return normalizeServerGameState(room.gameState);
  }
  return normalizeServerGameState(rec);
}

export interface MonopolyRoomSnapshot {
  roomId?: string;
  roomCode?: string;
  status?: string;
  myActorId?: string;
  hostPlayerId?: string;
  gameState: MonopolyGameState | null;
  verifiedResult?: unknown;
  rematchRoomId?: string;
}

export interface MonopolyRematchPayload {
  rematchRoomId: string;
  room: MonopolyRoomSnapshot;
}

function pickStr(...candidates: unknown[]): string | undefined {
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return undefined;
}

export function extractRoomSnapshotFromJson(raw: unknown): MonopolyRoomSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const room =
    rec.room && typeof rec.room === 'object' ? (rec.room as Record<string, unknown>) : rec;
  const gameState = extractGameStateFromRoomJson(raw);
  const roomId = pickStr(room.id, rec.roomId);
  const roomCode = pickStr(room.roomCode, room.code, rec.roomCode);
  const status = pickStr(room.status, rec.status);
  const myActorId = pickStr(room.myActorId, rec.myActorId);
  const hostPlayerId = pickStr(
    room.hostPlayerId,
    room.hostActorId,
    rec.hostPlayerId,
    rec.hostActorId,
  );
  const verifiedResult = room.verifiedResult ?? rec.verifiedResult ?? undefined;
  const rematchRoomId = pickStr(room.rematchRoomId, rec.rematchRoomId);

  if (!gameState && !roomId && !status && !rematchRoomId) return null;
  return {
    ...(roomId ? { roomId } : {}),
    ...(roomCode ? { roomCode } : {}),
    ...(status ? { status } : {}),
    ...(myActorId ? { myActorId } : {}),
    ...(hostPlayerId ? { hostPlayerId } : {}),
    gameState,
    ...(verifiedResult !== undefined ? { verifiedResult } : {}),
    ...(rematchRoomId ? { rematchRoomId } : {}),
  };
}

export async function postOnlineLeaveRoom(cfg: MonopolyLaunchConfig): Promise<void> {
  if (!cfg.roomId) return;
  try {
    await fetchWithTimeout(
      `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}/leave`,
      {
        method: 'POST',
        headers: buildHeaders(cfg),
        body: JSON.stringify({}),
        keepalive: true,
      },
      5_000,
    );
  } catch {
    // Best-effort cleanup on leave
  }
}

export class OnlineHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'OnlineHttpError';
    this.status = status;
  }
}

export async function fetchOnlineRoomSnapshot(
  cfg: MonopolyLaunchConfig,
): Promise<MonopolyRoomSnapshot | null> {
  if (!cfg.roomId) return null;
  const res = await fetchWithTimeout(
    `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}`,
    {
      method: 'GET',
      headers: buildHeaders(cfg),
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `room_http_${res.status}`);
  const data = (await res.json()) as unknown;
  return extractRoomSnapshotFromJson(data);
}

export async function fetchOnlineRoomState(
  cfg: MonopolyLaunchConfig,
): Promise<MonopolyGameState | null> {
  const snap = await fetchOnlineRoomSnapshot(cfg);
  return snap?.gameState ?? null;
}

export async function postOnlineRoomActionSnapshot(
  cfg: MonopolyLaunchConfig,
  action: ActionPayload,
): Promise<MonopolyRoomSnapshot | null> {
  if (!cfg.roomId) return null;
  const wirePayload = serializeWireAction(action);
  const res = await fetchWithTimeout(
    `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}/action`,
    {
      method: 'POST',
      headers: buildHeaders(cfg),
      body: JSON.stringify(wirePayload),
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `action_http_${res.status}`);
  const data = (await res.json()) as unknown;
  return extractRoomSnapshotFromJson(data);
}

export async function postOnlineRoomAction(
  cfg: MonopolyLaunchConfig,
  action: ActionPayload,
): Promise<MonopolyGameState | null> {
  const snap = await postOnlineRoomActionSnapshot(cfg, action);
  return snap?.gameState ?? null;
}

export async function postOnlineStepAiSnapshot(
  cfg: MonopolyLaunchConfig,
): Promise<MonopolyRoomSnapshot | null> {
  if (!cfg.roomId) return null;
  const res = await fetchWithTimeout(
    `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}/step-ai`,
    {
      method: 'POST',
      headers: buildHeaders(cfg),
      body: JSON.stringify({}),
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `step_ai_http_${res.status}`);
  const data = (await res.json()) as unknown;
  return extractRoomSnapshotFromJson(data);
}

export async function postOnlineStepAi(
  cfg: MonopolyLaunchConfig,
): Promise<MonopolyGameState | null> {
  const snap = await postOnlineStepAiSnapshot(cfg);
  return snap?.gameState ?? null;
}

export async function postOnlineRematch(
  cfg: MonopolyLaunchConfig,
): Promise<MonopolyRematchPayload | null> {
  if (!cfg.roomId) return null;
  const res = await fetchWithTimeout(
    `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}/rematch`,
    {
      method: 'POST',
      headers: buildHeaders(cfg),
      body: JSON.stringify({}),
    },
  );
  if (!res.ok) throw new OnlineHttpError(res.status, `rematch_http_${res.status}`);
  const data = (await res.json()) as unknown;
  if (!data || typeof data !== 'object') return null;
  const rec = data as Record<string, unknown>;
  const roomSnap = extractRoomSnapshotFromJson(rec.room ?? rec) ?? { gameState: null };
  const rematchRoomId =
    typeof rec.rematchRoomId === 'string' && rec.rematchRoomId.trim()
      ? rec.rematchRoomId.trim()
      : roomSnap.roomId ?? '';
  if (!rematchRoomId) return null;
  return {
    rematchRoomId,
    room: {
      ...roomSnap,
      roomId: roomSnap.roomId ?? rematchRoomId,
    },
  };
}

export interface MonopolyStreamStateMeta {
  verifiedResult?: unknown;
  status?: string;
  roomCode?: string;
  myActorId?: string;
  hostPlayerId?: string;
}

export interface MonopolyRoomStreamCallbacks {
  onState: (next: MonopolyGameState, meta?: MonopolyStreamStateMeta) => void;
  onRematch?: (payload: MonopolyRematchPayload) => void;
  onWaitingRoom?: (snapshot: MonopolyRoomSnapshot) => void;
  onRoomClosed?: (reason?: string) => void;
  onConnectionStateChange?: (state: 'connected' | 'reconnecting') => void;
}

export function subscribeOnlineRoomStream(
  cfg: MonopolyLaunchConfig,
  onStateOrCallbacks: ((next: MonopolyGameState) => void) | MonopolyRoomStreamCallbacks,
): () => void {
  if (!cfg.roomId || typeof EventSource === 'undefined') return () => {};
  const callbacks: MonopolyRoomStreamCallbacks =
    typeof onStateOrCallbacks === 'function'
      ? { onState: onStateOrCallbacks }
      : onStateOrCallbacks;

  const qs: string[] = [];
  if (cfg.authToken) qs.push(`token=${encodeURIComponent(cfg.authToken)}`);
  if (cfg.guestToken) qs.push(`guestToken=${encodeURIComponent(cfg.guestToken)}`);
  const url = `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}/stream${qs.length > 0 ? `?${qs.join('&')}` : ''}`;

  let es: EventSource | null = null;
  let closed = false;
  let currentStatus = 'playing';
  let latestMyActorId: string | null = null;
  let reconnectTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  let degradedPollTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  let backoffMs = SSE_INITIAL_BACKOFF_MS;
  let resyncInFlight = false;

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      globalThis.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (degradedPollTimer !== null) {
      globalThis.clearInterval(degradedPollTimer);
      degradedPollTimer = null;
    }
  };

  const closeCurrentEs = () => {
    if (!es) return;
    try {
      es.close();
    } catch {
      // Ignore close errors
    }
    es = null;
  };

  const detachPagehide = attachRoomPagehideLeave({
    url: `${cfg.apiBaseUrl}/api/minigames/monopoly/rooms/${encodeURIComponent(cfg.roomId)}/leave`,
    headers: buildHeaders(cfg),
    shouldLeave: () => currentStatus === 'waiting',
  });

  const notifyClosed = (reason?: string) => {
    if (closed) return;
    closed = true;
    detachPagehide();
    clearTimers();
    closeCurrentEs();
    callbacks.onRoomClosed?.(reason);
  };

  const dispatchSnapshot = (snap: MonopolyRoomSnapshot | null): boolean => {
    if (closed || !snap) return false;
    if (snap.status) currentStatus = snap.status;
    if (snap.myActorId) latestMyActorId = snap.myActorId;
    if (snap.gameState) {
      callbacks.onState(snap.gameState, {
        verifiedResult: snap.verifiedResult,
        status: snap.status,
        roomCode: snap.roomCode,
        myActorId: snap.myActorId,
        hostPlayerId: snap.hostPlayerId,
      });
      return true;
    }
    if (snap.status === 'waiting') {
      callbacks.onWaitingRoom?.(snap);
      return true;
    }
    return false;
  };

  const triggerResyncFetch = (probeClosedOn404 = true) => {
    if (closed || resyncInFlight) return;
    resyncInFlight = true;
    void fetchOnlineRoomSnapshot(cfg)
      .then((fresh) => {
        dispatchSnapshot(fresh);
      })
      .catch((err: unknown) => {
        if (
          probeClosedOn404 &&
          err instanceof OnlineHttpError &&
          (err.status === 404 || err.status === 410)
        ) {
          notifyClosed('room_not_found');
        }
      })
      .finally(() => {
        resyncInFlight = false;
      });
  };

  const markConnected = () => {
    backoffMs = SSE_INITIAL_BACKOFF_MS;
    if (degradedPollTimer !== null) {
      globalThis.clearInterval(degradedPollTimer);
      degradedPollTimer = null;
    }
    callbacks.onConnectionStateChange?.('connected');
  };

  const startDegradedPoll = () => {
    if (closed || degradedPollTimer !== null) return;
    degradedPollTimer = globalThis.setInterval(() => {
      if (closed) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      triggerResyncFetch(true);
    }, DEGRADED_POLL_INTERVAL_MS);
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const delay = backoffMs;
    backoffMs = Math.min(SSE_MAX_BACKOFF_MS, backoffMs * 2);
    reconnectTimer = globalThis.setTimeout(() => {
      reconnectTimer = null;
      if (!closed) {
        connectStream(true);
      }
    }, delay);
  };

  const connectStream = (isReconnect: boolean) => {
    if (closed) return;
    closeCurrentEs();
    try {
      const nextEs = new EventSource(url);
      es = nextEs;

      const handleMsg = (evt: MessageEvent) => {
        if (closed || es !== nextEs) return;
        markConnected();
        try {
          const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
          dispatchSnapshot(extractRoomSnapshotFromJson(parsed));
        } catch {
          // Ignore malformed SSE packets
        }
      };

      const handleConnected = (evt: MessageEvent) => {
        if (closed || es !== nextEs) return;
        markConnected();
        let dispatched = false;
        try {
          const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
          dispatched = dispatchSnapshot(extractRoomSnapshotFromJson(parsed));
        } catch {
          // Fall through to resync on reconnect
        }
        if (isReconnect && !dispatched) {
          triggerResyncFetch(true);
        }
      };

      const handleResync = (evt: MessageEvent) => {
        if (closed || es !== nextEs) return;
        markConnected();
        try {
          const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
          if (dispatchSnapshot(extractRoomSnapshotFromJson(parsed))) {
            return;
          }
        } catch {
          // Fall through to full room snapshot refetch
        }
        triggerResyncFetch(true);
      };

      const handleRematch = (evt: MessageEvent) => {
        if (closed || es !== nextEs) return;
        markConnected();
        try {
          const parsed = JSON.parse(String(evt.data ?? '{}')) as unknown;
          if (!parsed || typeof parsed !== 'object') return;
          const rec = parsed as Record<string, unknown>;
          const roomSnap = extractRoomSnapshotFromJson(rec.room ?? rec) ?? { gameState: null };
          const rematchRoomId =
            typeof rec.rematchRoomId === 'string' && rec.rematchRoomId.trim()
              ? rec.rematchRoomId.trim()
              : roomSnap.roomId ?? '';
          if (rematchRoomId) {
            callbacks.onRematch?.({ rematchRoomId, room: roomSnap });
          }
        } catch {
          // Ignore malformed rematch packets
        }
      };

      const handleRoomClosed = (evt: MessageEvent) => {
        if (closed || es !== nextEs) return;
        let reason: string | undefined;
        try {
          const p = JSON.parse(String(evt.data ?? '{}')) as { reason?: unknown } | null;
          if (typeof p?.reason === 'string' && p.reason.trim()) reason = p.reason.trim();
        } catch {
          // Ignore malformed room_closed payload
        }
        notifyClosed(reason);
      };

      const handleStreamError = () => {
        if (closed || es !== nextEs) return;
        closeCurrentEs();
        callbacks.onConnectionStateChange?.('reconnecting');
        triggerResyncFetch(true);
        startDegradedPoll();
        scheduleReconnect();
      };

      nextEs.addEventListener('state_update', handleMsg);
      nextEs.addEventListener('resync', handleResync);
      nextEs.addEventListener('connected', handleConnected);
      nextEs.addEventListener('rematch', handleRematch);
      nextEs.addEventListener('room_closed', handleRoomClosed);
      attachRoomKickedSseListener(
        nextEs,
        () => [latestMyActorId, cfg.playerId],
        (reason) => {
          if (closed || es !== nextEs) return;
          notifyClosed(reason);
        },
      );
      nextEs.addEventListener('error', handleStreamError);
    } catch {
      es = null;
      callbacks.onConnectionStateChange?.('reconnecting');
      startDegradedPoll();
      scheduleReconnect();
    }
  };

  const handleWakeResync = () => {
    if (closed) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    triggerResyncFetch(true);
    if (!es) {
      backoffMs = SSE_INITIAL_BACKOFF_MS;
      if (reconnectTimer !== null) {
        globalThis.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      connectStream(true);
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleWakeResync);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleWakeResync);
  }

  connectStream(false);

  return () => {
    closed = true;
    detachPagehide();
    clearTimers();
    closeCurrentEs();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleWakeResync);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleWakeResync);
    }
  };
}
