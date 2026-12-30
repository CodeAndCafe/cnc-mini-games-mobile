import {
  attachRoomKickedSseListener,
  attachRoomPagehideLeave,
} from '../shared/roomPresenceGuard';
import { getBomberMapSpec, parseBomberLayout } from './bomberStages';
import {
  BOMBER_COLS,
  BOMBER_ROWS,
  type BomberAiDifficulty,
  type BomberCharacterId,
  type BomberGameState,
  type BomberMapId,
  type BomberOnlineActionPayload,
  type BomberOverlayConfig,
  type BomberOverlayMode,
  type BomberPhase,
  type BomberRoomSnapshot,
  type BomberRunCompletePayload,
  type BomberRunCompleteResponse,
  type BomberRunStartResponse,
  type BomberTileKind,
} from './bomberTypes';
import type { GameResultEnvelope } from '../../lib/gameResultVerifier';

type AnyRec = Record<string, unknown>;

const VALID_MODES = new Set<BomberOverlayMode>(['campaign', 'survival', 'ai_battle', 'online_pvp']);
const VALID_MAPS = new Set<BomberMapId>([
  'cafe_plaza',
  'ice_cavern',
  'conveyor_factory',
  'portal_lab',
  'lava_forge',
  'neon_cyber',
  'server_404',
]);
const VALID_CHARS = new Set<BomberCharacterId>([
  'classic',
  'cyber',
  'ninja',
  'barista',
  'golden',
  'glitch',
]);
const VALID_DIFFS = new Set<BomberAiDifficulty>(['easy', 'medium', 'hard']);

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

function normPhase(raw: unknown, isDraw: boolean): BomberPhase {
  const s = asStr(raw, 'playing');
  if (s === 'match_over') return isDraw ? 'draw' : 'finished';
  if (s === 'paused' || s === 'victory' || s === 'defeat' || s === 'draw' || s === 'finished') {
    return s;
  }
  if (s === 'stage_clear') return 'victory';
  return 'playing';
}

function normTileKind(raw: unknown): BomberTileKind {
  const s = asStr(raw, 'empty');
  if (s === 'crate') return 'brick';
  return s as BomberTileKind;
}

function normalizeServerGrid(rawGrid: unknown, fallbackLayout: readonly string[]): BomberTileKind[] {
  if (Array.isArray(rawGrid)) {
    // Go ProjectedGameState sends 2D [][]TileType (11 rows x 15 cols)
    if (rawGrid.length === BOMBER_ROWS && Array.isArray(rawGrid[0])) {
      const flat: BomberTileKind[] = new Array(BOMBER_COLS * BOMBER_ROWS).fill('empty');
      for (let r = 0; r < BOMBER_ROWS; r += 1) {
        const rowArr = rawGrid[r] as unknown[];
        for (let c = 0; c < BOMBER_COLS; c += 1) {
          flat[r * BOMBER_COLS + c] = normTileKind(rowArr?.[c]);
        }
      }
      return flat;
    }
    if (rawGrid.length === BOMBER_COLS * BOMBER_ROWS) {
      return rawGrid.map(normTileKind);
    }
  }
  return parseBomberLayout(fallbackLayout);
}

export function normalizeServerBomberGameState(raw: unknown): BomberGameState | null {
  const root = asRec(raw);
  if (!root) return null;
  const room = asRec(root.room);
  const r = asRec(room?.gameState) ?? asRec(root.gameState) ?? asRec(root.state) ?? root;
  if (!Array.isArray(r.players) || r.players.length === 0) return null;

  const rawMode = asStr(r.mode, 'online_pvp') as BomberOverlayMode;
  const mode: BomberOverlayMode = VALID_MODES.has(rawMode) ? rawMode : 'online_pvp';
  const rawMap = asStr(r.mapId, 'cafe_plaza') as BomberMapId;
  const mapId: BomberMapId = VALID_MAPS.has(rawMap) ? rawMap : 'cafe_plaza';
  const rawDiff = asStr(r.difficulty ?? r.aiDifficulty, 'medium') as BomberAiDifficulty;
  const difficulty: BomberAiDifficulty = VALID_DIFFS.has(rawDiff) ? rawDiff : 'medium';

  const mapSpec = getBomberMapSpec(mapId);
  const grid = normalizeServerGrid(r.grid, mapSpec.layout);

  const players = r.players.map((entry, idx) => {
    const p = asRec(entry) ?? {};
    const pt = asStr(p.playerType, 'guest');
    const isBot = asBool(p.isBot ?? p.isAi, pt === 'bot' || pt === 'ai');
    const rawChar = asStr(p.characterId, 'classic') as BomberCharacterId;
    const rawX = asNum(p.x, 1);
    const rawY = asNum(p.y, 1);
    const hasExplicitCol = typeof p.col === 'number' && Number.isFinite(p.col);
    const col = Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(hasExplicitCol ? asNum(p.col, 1) : rawX)));
    const row = Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(hasExplicitCol ? asNum(p.row, 1) : rawY)));
    const x = hasExplicitCol ? rawX : col + 0.5;
    const y = hasExplicitCol ? rawY : row + 0.5;
    const starSec = asNum(p.invulnTimer, asNum(p.starTicks, 0) / 12);
    const skullSec = asNum(p.skullTimer, asNum(p.skullTicks, 0) / 12);
    return {
      id: asStr(p.id, `p_${idx}`),
      playerType: (isBot ? 'bot' : pt === 'user' ? 'user' : 'guest') as 'user' | 'guest' | 'bot',
      playerId: typeof p.playerId === 'string' ? p.playerId : null,
      displayName: asStr(p.displayName, `Bomber ${idx + 1}`),
      characterId: VALID_CHARS.has(rawChar) ? rawChar : 'classic',
      x,
      y,
      col,
      row,
      facing: (asStr(p.facing, 'down') || 'down') as 'up' | 'down' | 'left' | 'right',
      alive: asBool(p.alive, true),
      hp: Math.max(0, Math.floor(asNum(p.hp, asBool(p.alive, true) ? 1 : 0))),
      maxHp: Math.max(1, Math.floor(asNum(p.maxHp, 1))),
      isBot,
      botDifficulty: difficulty,
      bombsMax: Math.max(1, Math.floor(asNum(p.bombsMax ?? p.maxBombs, 2))),
      bombsPlaced: Math.max(0, Math.floor(asNum(p.bombsPlaced, 0))),
      flameRange: Math.max(1, Math.floor(asNum(p.flameRange, 2))),
      speed: Math.max(1.5, asNum(p.speed, 3.85)),
      hasShield: asBool(p.hasShield, false),
      hasKick: asBool(p.hasKick ?? p.canKick, false),
      hasThrow: asBool(p.hasThrow ?? p.canThrow, false),
      hasRemote: asBool(p.hasRemote, false),
      hasPierce: asBool(p.hasPierce, false),
      hasIceBomb: asBool(p.hasIceBomb, false),
      invulnTimer: Math.max(0, starSec),
      caffeineTimer: Math.max(0, asNum(p.caffeineTimer, 0)),
      skullCurse: (typeof p.skullCurse === 'string' ? p.skullCurse : skullSec > 0 ? 'slow' : null) as BomberGameState['players'][number]['skullCurse'],
      skullTimer: Math.max(0, skullSec),
      duckFamiliar: asBool(p.duckFamiliar, false),
      nextBombKitten: asBool(p.nextBombKitten, false),
      nextThrowChicken: asBool(p.nextThrowChicken, false),
      afkTimer: Math.max(0, asNum(p.afkTimer, 0)),
      afkNapTriggered: asBool(p.afkNapTriggered, false),
      score: Math.max(0, Math.round(asNum(p.score, 0))),
      kills: Math.max(0, Math.floor(asNum(p.kills, 0))),
      monstersKilled: Math.max(0, Math.floor(asNum(p.monstersKilled, 0))),
      cratesBroken: Math.max(0, Math.floor(asNum(p.cratesBroken, 0))),
      powerupsCollected: Math.max(0, Math.floor(asNum(p.powerupsCollected, 0))),
      selfKills: Math.max(0, Math.floor(asNum(p.selfKills, 0))),
      eliminatedOrder: Math.max(0, Math.floor(asNum(p.eliminatedOrder, 0))),
      portalCooldown: Math.max(0, asNum(p.portalCooldown, 0)),
      slideDir: (typeof p.slideDir === 'string' && p.slideDir ? p.slideDir : null) as BomberGameState['players'][number]['slideDir'],
      lastTileKey: `${col},${row}`,
    };
  });

  const rawBombs = Array.isArray(r.bombs) ? r.bombs : [];
  const bombs: BomberGameState['bombs'] = rawBombs.map((entry, idx) => {
    const b = asRec(entry) ?? {};
    const hasCol = typeof b.col === 'number' && Number.isFinite(b.col);
    const col = Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(hasCol ? asNum(b.col, 1) : asNum(b.x, 1))));
    const row = Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(hasCol ? asNum(b.row, 1) : asNum(b.y, 1))));
    const fuse = typeof b.fuse === 'number' ? b.fuse : Math.max(0.05, asNum(b.fuseTicks, 24) / 12);
    const kind =
      typeof b.kind === 'string'
        ? (b.kind as BomberGameState['bombs'][number]['kind'])
        : b.remote
          ? 'remote'
          : b.iceBomb
            ? 'ice'
            : b.pierce
              ? 'pierce'
              : 'normal';
    return {
      id: String(b.id ?? `bm_${idx}`),
      ownerId: asStr(b.ownerId),
      col,
      row,
      x: hasCol ? asNum(b.x, col + 0.5) : col + 0.5,
      y: hasCol ? asNum(b.y, row + 0.5) : row + 0.5,
      fuse,
      maxFuse: Math.max(fuse, asNum(b.maxFuse, 2.5)),
      range: Math.max(1, Math.floor(asNum(b.range, 2))),
      kind,
      sliding: (b.sliding as BomberGameState['bombs'][number]['sliding']) ?? null,
      thrown: (b.thrown as BomberGameState['bombs'][number]['thrown']) ?? null,
      portalCooldown: Math.max(0, asNum(b.portalCooldown, 0)),
      passableByOwner: asBool(b.passableByOwner, false),
    };
  });

  const rawBlasts = Array.isArray(r.blasts)
    ? r.blasts
    : Array.isArray(r.explosions)
      ? r.explosions
      : [];
  const blasts: BomberGameState['blasts'] = rawBlasts.map((entry, idx) => {
    const bl = asRec(entry) ?? {};
    const col = Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(asNum(bl.col ?? bl.x, 0))));
    const row = Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(asNum(bl.row ?? bl.y, 0))));
    const timer = typeof bl.timer === 'number' ? bl.timer : Math.max(0.05, asNum(bl.ttl, 5) / 12);
    const kind =
      typeof bl.kind === 'string'
        ? (bl.kind as BomberGameState['blasts'][number]['kind'])
        : bl.iceBomb
          ? 'ice'
          : 'fire';
    return {
      id: String(bl.id ?? `bl_${idx}`),
      col,
      row,
      timer,
      maxTimer: Math.max(timer, asNum(bl.maxTimer, 0.55)),
      ownerId: asStr(bl.ownerId),
      kind,
      isCenter: asBool(bl.isCenter, false),
    };
  });

  const rawItems = Array.isArray(r.visibleItems)
    ? r.visibleItems
    : Array.isArray(r.powerUps)
      ? r.powerUps
      : [];
  const visibleItems: BomberGameState['visibleItems'] = rawItems.map((entry, idx) => {
    const it = asRec(entry) ?? {};
    return {
      id: String(it.id ?? `pu_${idx}`),
      col: Math.max(0, Math.min(BOMBER_COLS - 1, Math.floor(asNum(it.col ?? it.x, 0)))),
      row: Math.max(0, Math.min(BOMBER_ROWS - 1, Math.floor(asNum(it.row ?? it.y, 0)))),
      kind: asStr(it.kind, 'bomb') as BomberGameState['visibleItems'][number]['kind'],
      ttl: Math.max(1, asNum(it.ttl, 20)),
    };
  });

  const isDraw = asBool(r.isDraw, false);
  const tick = Math.max(0, Math.floor(asNum(r.tick, 0)));

  return {
    matchId: asStr(r.matchId, asStr(room?.id ?? root.id, 'bomber_online')),
    mode,
    mapId,
    stageNumber: Math.max(0, Math.min(11, Math.floor(asNum(r.stageNumber ?? r.stage, 0)))),
    stageNameVi: asStr(r.stageNameVi, mapSpec.nameVi),
    difficulty,
    phase: normPhase(r.phase, isDraw),
    tick,
    elapsedSec: Math.max(0, asNum(r.elapsedSec, tick / 12)),
    timeLimitSec: Math.max(30, asNum(r.timeLimitSec, 180)),
    survivalWave: Math.max(1, Math.floor(asNum(r.survivalWave, 1))),
    cols: BOMBER_COLS,
    rows: BOMBER_ROWS,
    grid,
    crateTags: (asRec(r.crateTags) as Record<string, string>) ?? {},
    hiddenItems: (asRec(r.hiddenItems) as BomberGameState['hiddenItems']) ?? {},
    visibleItems,
    players,
    enemies: Array.isArray(r.enemies) ? (r.enemies as BomberGameState['enemies']) : [],
    bombs,
    blasts,
    gatesOpen: asBool(r.gatesOpen, false),
    hasLavaCycle: asBool(r.hasLavaCycle, Boolean(mapSpec.hasLavaCycle)),
    lavaCycleTimer: Math.max(0, asNum(r.lavaCycleTimer, 0)),
    lavaTelegraph: asBool(r.lavaTelegraph, false),
    lavaActive: asBool(r.lavaActive, false),
    hasLaserCycle: asBool(r.hasLaserCycle, Boolean(mapSpec.hasLaserCycle)),
    laserCycleTimer: Math.max(0, asNum(r.laserCycleTimer, 0)),
    laserTelegraph: asBool(r.laserTelegraph, false),
    laserActive: asBool(r.laserActive, false),
    torchlightRadius: Math.max(0, asNum(r.torchlightRadius, 0)),
    suddenDeathStarted: asBool(r.suddenDeathStarted ?? r.suddenDeathActive, false),
    suddenDeathStep: Math.max(0, Math.floor(asNum(r.suddenDeathStep ?? r.suddenDeathCursor, 0))),
    suddenDeathTimer: Math.max(0, asNum(r.suddenDeathTimer, 0)),
    maxChainThisMatch: Math.max(0, Math.floor(asNum(r.maxChainThisMatch ?? r.comboMax, 0))),
    starsEarned: Math.max(0, Math.min(3, Math.floor(asNum(r.starsEarned, 0)))),
    winnerId: asStr(r.winnerId) || null,
    isDraw,
    bossKilled: asBool(r.bossKilled, false),
    easterEggsTriggered: Array.isArray(r.easterEggsTriggered)
      ? (r.easterEggsTriggered as BomberGameState['easterEggsTriggered'])
      : [],
    bugShardsFound: Math.max(0, Math.floor(asNum(r.bugShardsFound, 0))),
    rainbowTrail: asBool(r.rainbowTrail, false),
    eventSeq: Math.max(0, Math.floor(asNum(r.eventSeq, 0))),
    events: Array.isArray(r.events) ? (r.events as BomberGameState['events']) : [],
    rngState: Math.floor(asNum(r.rngState, 1337)),
    startedAt: asStr(r.startedAt, new Date().toISOString()),
    finishedAt: asStr(r.finishedAt) || null,
    nextEntityId: Math.max(1, Math.floor(asNum(r.nextEntityId, 1))),
    version: Math.max(0, Math.floor(asNum(r.version ?? room?.version ?? root.version, 0))),
  };
}

export function normalizeServerBomberSnapshot(raw: unknown): BomberRoomSnapshot | null {
  const root = asRec(raw);
  if (!root) return null;
  const r = asRec(root.room) ?? root;
  const gameState = normalizeServerBomberGameState(raw);
  const id = asStr(r.id || r.roomId, gameState?.matchId ?? '');
  if (!id && !gameState) return null;

  const rawMode = asStr(r.mode, gameState?.mode ?? 'online_pvp') as BomberOverlayMode;
  const mode: BomberOverlayMode = VALID_MODES.has(rawMode) ? rawMode : 'online_pvp';
  const rawMap = asStr(r.mapId, gameState?.mapId ?? 'cafe_plaza') as BomberMapId;
  const mapId: BomberMapId = VALID_MAPS.has(rawMap) ? rawMap : 'cafe_plaza';
  const rawStatus = asStr(r.status, 'playing');
  const status: 'waiting' | 'playing' | 'finished' =
    rawStatus === 'waiting' || rawStatus === 'finished' ? rawStatus : 'playing';
  const rawDiff = asStr(r.aiDifficulty ?? r.botDifficulty, 'medium') as BomberAiDifficulty;
  const maxRaw = Math.round(asNum(r.maxPlayers, gameState?.players.length ?? 4));
  const maxPlayers: 2 | 3 | 4 = maxRaw <= 2 ? 2 : maxRaw === 3 ? 3 : 4;
  const rematchRoomId =
    asStr(r.rematchRoomId).trim() || asStr(root.rematchRoomId).trim() || null;
  const verifiedResult = (r.verifiedResult ?? root.verifiedResult ?? null) as GameResultEnvelope | null;

  return {
    id,
    roomCode: asStr(r.roomCode || r.code, id.slice(0, 6).toUpperCase()),
    status,
    mode,
    mapId,
    maxPlayers,
    aiDifficulty: VALID_DIFFS.has(rawDiff) ? rawDiff : 'medium',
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

export class BomberOnlineHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'BomberOnlineHttpError';
    this.status = status;
  }
}

function buildAuthHeaders(config: BomberOverlayConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.accessToken) headers.Authorization = `Bearer ${config.accessToken}`;
  if (config.guestToken) headers['X-Guest-Token'] = config.guestToken;
  return headers;
}

export async function fetchBomberRoomSnapshot(
  config: BomberOverlayConfig,
): Promise<BomberRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}`,
    { method: 'GET', headers: buildAuthHeaders(config) },
  );
  if (!res.ok) throw new BomberOnlineHttpError(res.status, `bomber_room_http_${res.status}`);
  return normalizeServerBomberSnapshot((await res.json()) as unknown);
}

export async function postBomberOnlineAction(
  config: BomberOverlayConfig,
  payload: BomberOnlineActionPayload,
): Promise<BomberRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}/action`,
    {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) throw new BomberOnlineHttpError(res.status, `bomber_action_http_${res.status}`);
  return normalizeServerBomberSnapshot((await res.json()) as unknown);
}

export async function postBomberStepAi(
  config: BomberOverlayConfig,
): Promise<BomberRoomSnapshot | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}/step-ai`,
    { method: 'POST', headers: buildAuthHeaders(config), body: '{}' },
  );
  if (!res.ok) throw new BomberOnlineHttpError(res.status, `bomber_step_ai_http_${res.status}`);
  return normalizeServerBomberSnapshot((await res.json()) as unknown);
}

export async function postBomberRematch(
  config: BomberOverlayConfig,
): Promise<{ rematchRoomId: string; room: BomberRoomSnapshot | null } | null> {
  if (!config.roomId || !config.apiBaseUrl) return null;
  const res = await fetch(
    `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}/rematch`,
    { method: 'POST', headers: buildAuthHeaders(config), body: '{}' },
  );
  if (!res.ok) throw new BomberOnlineHttpError(res.status, `bomber_rematch_http_${res.status}`);
  const data = (await res.json()) as unknown;
  const root = asRec(data);
  const room = normalizeServerBomberSnapshot(data);
  const rematchRoomId = asStr(root?.rematchRoomId).trim() || room?.id || '';
  if (!rematchRoomId) return null;
  return { rematchRoomId, room };
}

export async function postBomberLeaveRoom(config: BomberOverlayConfig): Promise<void> {
  if (!config.roomId || !config.apiBaseUrl) return;
  try {
    await fetch(
      `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}/leave`,
      { method: 'POST', headers: buildAuthHeaders(config), body: '{}', keepalive: true },
    );
  } catch {
    // Non-fatal leave error
  }
}

export async function startBomberRun(
  config: BomberOverlayConfig,
): Promise<BomberRunStartResponse | null> {
  if (!config.apiBaseUrl) return null;
  if (config.mode !== 'campaign' && config.mode !== 'survival') return null;
  try {
    const res = await fetch(`${config.apiBaseUrl}/api/minigames/bomber/runs`, {
      method: 'POST',
      headers: buildAuthHeaders(config),
      body: JSON.stringify({
        mode: config.mode,
        stage: config.stage,
        mapId: config.mapId,
        characterId: config.characterId,
        difficulty: config.aiDifficulty,
      }),
    });
    if (!res.ok) return null;
    const raw = asRec((await res.json()) as unknown);
    if (!raw) return null;
    const runId = asStr(raw.runId || raw.id).trim();
    if (!runId) return null;
    return {
      runId,
      seed: Math.floor(asNum(raw.seed, 1337)),
      mode: config.mode,
      stage: Math.max(1, Math.floor(asNum(raw.stage, config.stage))),
      startedAt: asStr(raw.startedAt, new Date().toISOString()),
      expiresAt: asStr(raw.expiresAt) || undefined,
    };
  } catch {
    // Graceful offline fallback
    return null;
  }
}

export async function completeBomberRun(
  config: BomberOverlayConfig,
  runId: string | null,
  payload: BomberRunCompletePayload,
): Promise<BomberRunCompleteResponse | null> {
  if (!config.apiBaseUrl || !runId) return null;
  try {
    const res = await fetch(
      `${config.apiBaseUrl}/api/minigames/bomber/runs/${encodeURIComponent(runId)}/complete`,
      {
        method: 'POST',
        headers: buildAuthHeaders(config),
        body: JSON.stringify(payload),
      },
    );
    if (!res.ok) return null;
    const raw = asRec((await res.json()) as unknown);
    if (!raw) return null;
    return {
      matchId: asStr(raw.matchId || runId),
      score: Math.max(0, Math.round(asNum(raw.score, 0))),
      eloDelta: Math.round(asNum(raw.eloDelta, 0)),
      verifiedResult: (raw.verifiedResult ?? null) as GameResultEnvelope | null,
    };
  } catch {
    // Graceful offline fallback
    return null;
  }
}

export interface BomberRematchEvent {
  rematchRoomId: string;
  room: BomberRoomSnapshot | null;
  version: number;
}

export function subscribeBomberRoomStream(
  config: BomberOverlayConfig,
  onSnapshot: (snapshot: BomberRoomSnapshot) => void,
  onRematch?: (event: BomberRematchEvent) => void,
  onRoomClosed?: (reason?: string) => void,
): () => void {
  if (!config.roomId || !config.apiBaseUrl || typeof EventSource !== 'function') {
    return () => {};
  }
  const qs = new URLSearchParams();
  if (config.accessToken) qs.set('token', config.accessToken);
  if (config.guestToken) qs.set('guestToken', config.guestToken);
  const query = qs.toString();
  const url = `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}/stream${query ? `?${query}` : ''}`;

  let closed = false;
  let es: EventSource | null = null;
  let currentStatus = 'playing';
  let latestMyActorId: string | null = null;
  const detachPagehide = attachRoomPagehideLeave({
    url: `${config.apiBaseUrl}/api/minigames/bomber/rooms/${encodeURIComponent(config.roomId)}/leave`,
    headers: buildAuthHeaders(config),
    shouldLeave: () => currentStatus === 'waiting',
  });
  const trackSnap = (snap: BomberRoomSnapshot | null) => {
    if (!snap) return;
    if (snap.status) currentStatus = snap.status;
    if (snap.myActorId) latestMyActorId = snap.myActorId;
  };

  const handlePacket = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const snap = normalizeServerBomberSnapshot(JSON.parse(String(evt.data ?? '{}')) as unknown);
      trackSnap(snap);
      if (snap?.gameState) onSnapshot(snap);
    } catch {
      // Ignore malformed SSE packet
    }
  };

  const handleResync = (evt: MessageEvent) => {
    if (closed) return;
    try {
      const snap = normalizeServerBomberSnapshot(JSON.parse(String(evt.data ?? '{}')) as unknown);
      trackSnap(snap);
      if (snap?.gameState) {
        onSnapshot(snap);
        return;
      }
    } catch {
      // Fall through to GET resync
    }
    void fetchBomberRoomSnapshot(config)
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
      const room = normalizeServerBomberSnapshot(parsed);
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
    void fetchBomberRoomSnapshot(config)
      .then((snap) => {
        if (!closed && snap?.gameState) {
          onSnapshot(snap);
        }
      })
      .catch((err: unknown) => {
        if (closed) return;
        if (err instanceof BomberOnlineHttpError && (err.status === 404 || err.status === 410)) {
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
