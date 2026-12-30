import {
  computeRankTier,
  computeWinRate,
  normalizeLeaderboardRank,
  normalizeRankTier,
  type RankTierInfo,
} from '../lib/rankTier';
import { readStoredGuestToken, type MinigameKind } from './minigames';
import { API_ENDPOINTS, apiRequest } from './runtime';

export const ARCADE_GAME_KEYS: readonly MinigameKind[] = [
  'monopoly',
  'gunny',
  'uno',
  'kittens',
  'bomber',
  'ludo',
  'baucua',
  'skygarden',
  'chess',
  'xiangqi',
  'domino',
  'go',
];

export type ArcadeLeaderboardFilter = 'all' | 'member' | 'guest';
export type ArcadeLeaderboardSort =
  | 'arcade_power'
  | 'avg_elo'
  | 'total_wins'
  | 'total_matches'
  | 'games_played';
export type ArcadeLeaderboardGameFilter = 'all' | MinigameKind;

export interface ArcadeEntryGameBreakdown {
  game: MinigameKind;
  elo: number;
  peakElo: number;
  matches: number;
  wins: number;
  winRate: number;
  rankTier: RankTierInfo;
}

export interface ArcadeLeaderboardEntry {
  rank: number;
  playerType: 'user' | 'guest';
  playerId: string;
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  arcadePower: number;
  avgElo: number;
  bestElo: number;
  peakElo: number;
  totalMatches: number;
  totalWins: number;
  totalLosses: number;
  winRate: number;
  gamesPlayedCount: number;
  bestGame: MinigameKind | null;
  rankTier: RankTierInfo;
  games: Partial<Record<MinigameKind, ArcadeEntryGameBreakdown>>;
  lastPlayedAt?: string | null;
}

export interface ArcadeLeaderboardResponse {
  entries: ArcadeLeaderboardEntry[];
  myEntry: ArcadeLeaderboardEntry | null;
  total: number;
  filter: ArcadeLeaderboardFilter;
  sort: ArcadeLeaderboardSort;
  game: ArcadeLeaderboardGameFilter;
  search: string;
  limit: number;
  offset: number;
}

export interface ArcadeProfileGameRank {
  game: MinigameKind;
  ranked: boolean;
  rank: number;
  totalPlayers: number;
  elo: number;
  peakElo: number;
  matches: number;
  wins: number;
  losses: number;
  winRate: number;
  bestStreak: number;
  rankTier: RankTierInfo;
}

export interface ArcadeProfileRanksResponse {
  overall: ArcadeLeaderboardEntry | null;
  totalArcadePlayers: number;
  games: Record<MinigameKind, ArcadeProfileGameRank>;
}

export interface MonopolyMatchHistoryItem {
  id: string;
  roomCode: string;
  mode: string;
  ruleMode: 'official' | 'house';
  winnerName: string;
  totalTurns: number;
  durationSec: number;
  myRank: number;
  myScore: number;
  myNetWorth: number;
  myEloDelta: number;
  won: boolean;
  finishedAt: string;
}

export interface GunnyMatchHistoryItem {
  id: string;
  roomCode: string;
  mode: string;
  pveMode?: string | null;
  bossId?: string | null;
  mapId?: string | null;
  winnerName: string;
  durationSec: number;
  myRank: number;
  score: number;
  damageDealt: number;
  kills: number;
  pitKos: number;
  bossCleared: boolean;
  myEloDelta: number;
  won: boolean;
  finishedAt: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function parseGameKey(raw: unknown): MinigameKind | null {
  const s = asString(raw).toLowerCase();
  if (
    s === 'monopoly' ||
    s === 'gunny' ||
    s === 'uno' ||
    s === 'kittens' ||
    s === 'bomber' ||
    s === 'ludo' ||
    s === 'baucua' ||
    s === 'skygarden' ||
    s === 'chess' ||
    s === 'xiangqi' ||
    s === 'domino' ||
    s === 'go'
  ) {
    return s;
  }
  return null;
}

function buildIdentityHeaders(guestToken?: string | null): Record<string, string> {
  const effective = guestToken !== undefined ? guestToken : readStoredGuestToken();
  const headers: Record<string, string> = {};
  if (effective && effective.trim().length > 0) {
    headers['X-Guest-Token'] = effective.trim();
  }
  return headers;
}

function normalizeGameBreakdown(
  game: MinigameKind,
  raw: unknown,
): ArcadeEntryGameBreakdown | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const elo = Math.max(100, Math.round(asNumber(rec.elo ?? rec.eloRating, 1200)));
  const peakElo = Math.max(elo, Math.round(asNumber(rec.peakElo, elo)));
  const matches = Math.max(0, Math.round(asNumber(rec.matches ?? rec.matchesPlayed ?? rec.gamesPlayed, 0)));
  const wins = Math.max(0, Math.round(asNumber(rec.wins, 0)));
  return {
    game,
    elo,
    peakElo,
    matches,
    wins,
    winRate: computeWinRate(wins, matches, rec.winRate),
    rankTier: normalizeRankTier(rec.rankTier, elo),
  };
}

export function normalizeArcadeLeaderboardEntry(
  raw: unknown,
  fallbackRank: number,
): ArcadeLeaderboardEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const playerType = rec.playerType === 'guest' ? 'guest' : 'user';
  const avgElo = Math.max(100, Math.round(asNumber(rec.avgElo, 1200)));
  const bestElo = Math.max(100, Math.round(asNumber(rec.bestElo, avgElo)));
  const arcadePower = Math.max(100, Math.round(asNumber(rec.arcadePower, avgElo)));
  const peakElo = Math.max(bestElo, Math.round(asNumber(rec.peakElo, bestElo)));
  const totalMatches = Math.max(0, Math.round(asNumber(rec.totalMatches, 0)));
  const totalWins = Math.max(0, Math.round(asNumber(rec.totalWins, 0)));
  const totalLosses = Math.max(
    0,
    Math.round(asNumber(rec.totalLosses, Math.max(0, totalMatches - totalWins))),
  );

  const gamesRec = asRecord(rec.games);
  const games: Partial<Record<MinigameKind, ArcadeEntryGameBreakdown>> = {};
  let parsedGamesCount = 0;
  if (gamesRec) {
    for (const key of ARCADE_GAME_KEYS) {
      const item = normalizeGameBreakdown(key, gamesRec[key]);
      if (item && item.matches > 0) {
        games[key] = item;
        parsedGamesCount += 1;
      }
    }
  }

  return {
    rank: normalizeLeaderboardRank(rec.rank, fallbackRank),
    playerType,
    playerId: asString(rec.playerId || rec.id),
    displayName: asString(rec.displayName || rec.username, 'Game Thủ'),
    username: asString(rec.username) || null,
    avatarUrl: asString(rec.avatarUrl) || null,
    arcadePower,
    avgElo,
    bestElo,
    peakElo,
    totalMatches,
    totalWins,
    totalLosses,
    winRate: computeWinRate(totalWins, totalMatches, rec.winRate),
    gamesPlayedCount: Math.max(
      parsedGamesCount,
      Math.min(ARCADE_GAME_KEYS.length, Math.round(asNumber(rec.gamesPlayedCount, parsedGamesCount))),
    ),
    bestGame: parseGameKey(rec.bestGame),
    rankTier: normalizeRankTier(rec.rankTier, arcadePower),
    games,
    lastPlayedAt: asString(rec.lastPlayedAt) || null,
  };
}

function defaultProfileGameRank(game: MinigameKind): ArcadeProfileGameRank {
  return {
    game,
    ranked: false,
    rank: 0,
    totalPlayers: 0,
    elo: 1200,
    peakElo: 1200,
    matches: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    bestStreak: 0,
    rankTier: computeRankTier(1200),
  };
}

function normalizeProfileGameRank(game: MinigameKind, raw: unknown): ArcadeProfileGameRank {
  const rec = asRecord(raw);
  if (!rec) return defaultProfileGameRank(game);
  const matches = Math.max(0, Math.round(asNumber(rec.matches ?? rec.matchesPlayed ?? rec.gamesPlayed, 0)));
  const wins = Math.max(0, Math.round(asNumber(rec.wins, 0)));
  const losses = Math.max(0, Math.round(asNumber(rec.losses, Math.max(0, matches - wins))));
  const elo = Math.max(100, Math.round(asNumber(rec.elo ?? rec.eloRating, 1200)));
  const peakElo = Math.max(elo, Math.round(asNumber(rec.peakElo, elo)));
  const rank = normalizeLeaderboardRank(rec.rank, 0);
  const ranked = typeof rec.ranked === 'boolean' ? rec.ranked : rank > 0 && matches > 0;
  return {
    game,
    ranked,
    rank: ranked ? rank : 0,
    totalPlayers: Math.max(0, Math.round(asNumber(rec.totalPlayers, 0))),
    elo,
    peakElo,
    matches,
    wins,
    losses,
    winRate: computeWinRate(wins, matches, rec.winRate),
    bestStreak: Math.max(0, Math.round(asNumber(rec.bestStreak, 0))),
    rankTier: normalizeRankTier(rec.rankTier, elo),
  };
}

export interface FetchArcadeLeaderboardParams {
  filter?: ArcadeLeaderboardFilter;
  sort?: ArcadeLeaderboardSort;
  game?: ArcadeLeaderboardGameFilter;
  search?: string;
  limit?: number;
  offset?: number;
  authToken?: string | null;
  guestToken?: string | null;
}

export async function getArcadeLeaderboard(
  params: FetchArcadeLeaderboardParams = {},
): Promise<ArcadeLeaderboardResponse> {
  'background only';
  const filter = params.filter ?? 'all';
  const sort = params.sort ?? 'arcade_power';
  const game = params.game ?? 'all';
  const search = params.search?.trim().slice(0, 40) ?? '';
  const limit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 25)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));

  const parts = [
    `filter=${encodeURIComponent(filter)}`,
    `sort=${encodeURIComponent(sort)}`,
    `limit=${limit}`,
    `offset=${offset}`,
  ];
  if (game !== 'all') parts.push(`game=${encodeURIComponent(game)}`);
  if (search) parts.push(`search=${encodeURIComponent(search)}`);

  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/leaderboard?${parts.join('&')}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 10_000,
    },
  );
  const rec = asRecord(raw);
  const rawEntries = Array.isArray(rec?.entries)
    ? rec.entries
    : Array.isArray(rec?.leaderboard)
      ? rec.leaderboard
      : [];
  const entries: ArcadeLeaderboardEntry[] = [];
  for (let i = 0; i < rawEntries.length; i += 1) {
    const entry = normalizeArcadeLeaderboardEntry(rawEntries[i], offset + i + 1);
    if (entry) entries.push(entry);
  }
  const myEntry = normalizeArcadeLeaderboardEntry(rec?.myEntry ?? rec?.self ?? null, 0);
  return {
    entries,
    myEntry,
    total: Math.max(entries.length, Math.round(asNumber(rec?.total, entries.length))),
    filter,
    sort,
    game,
    search,
    limit,
    offset,
  };
}

export async function getArcadeProfileRanks(
  params: { authToken?: string | null; guestToken?: string | null } = {},
): Promise<ArcadeProfileRanksResponse> {
  'background only';
  const raw = await apiRequest<unknown>(`${API_ENDPOINTS.MINIGAMES}/profile/ranks`, {
    method: 'GET',
    token: params.authToken,
    headers: buildIdentityHeaders(params.guestToken),
    timeoutMs: 9_000,
  });
  const rec = asRecord(raw);
  const rawGames = asRecord(rec?.games);
  const games = {} as Record<MinigameKind, ArcadeProfileGameRank>;
  for (const key of ARCADE_GAME_KEYS) {
    games[key] = normalizeProfileGameRank(key, rawGames?.[key]);
  }
  return {
    overall: normalizeArcadeLeaderboardEntry(rec?.overall ?? null, 0),
    totalArcadePlayers: Math.max(0, Math.round(asNumber(rec?.totalArcadePlayers, 0))),
    games,
  };
}

export async function getMonopolyHistory(
  params: { limit?: number; authToken?: string | null; guestToken?: string | null } = {},
): Promise<MonopolyMatchHistoryItem[]> {
  'background only';
  const limit = Math.max(1, Math.min(30, Math.floor(params.limit ?? 8)));
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/monopoly/history?limit=${limit}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 8_000,
    },
  );
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.items)
    ? rec.items
    : Array.isArray(rec?.matches)
      ? rec.matches
      : Array.isArray(rec?.history)
        ? rec.history
        : Array.isArray(raw)
          ? raw
          : [];
  const items: MonopolyMatchHistoryItem[] = [];
  for (const row of arr) {
    const item = asRecord(row);
    if (!item) continue;
    const id = asString(item.id || item.matchId);
    if (!id) continue;
    const myRank = Math.max(
      1,
      Math.round(asNumber(item.myPlacement ?? item.myRank ?? item.finalRank ?? item.placement, 1)),
    );
    items.push({
      id,
      roomCode: asString(item.roomCode, id.slice(0, 6).toUpperCase()),
      mode: asString(item.mode, 'solo_ai'),
      ruleMode: asString(item.ruleMode) === 'house' ? 'house' : 'official',
      winnerName: asString(item.winnerName, 'Tỷ Phú'),
      totalTurns: Math.max(0, Math.round(asNumber(item.totalTurns ?? item.turnsPlayed, 0))),
      durationSec: Math.max(0, Math.round(asNumber(item.durationSeconds ?? item.durationSec, 0))),
      myRank,
      myScore: Math.max(0, Math.round(asNumber(item.myScore ?? item.score, 0))),
      myNetWorth: Math.max(0, Math.round(asNumber(item.myNetWorth ?? item.netWorth, 0))),
      myEloDelta: Math.round(asNumber(item.myEloDelta ?? item.eloDelta, 0)),
      won: typeof item.won === 'boolean' ? item.won : myRank === 1,
      finishedAt: asString(item.finishedAt || item.createdAt, new Date().toISOString()),
    });
  }
  return items;
}

export async function getGunnyHistory(
  params: { limit?: number; authToken?: string | null; guestToken?: string | null } = {},
): Promise<GunnyMatchHistoryItem[]> {
  'background only';
  const limit = Math.max(1, Math.min(30, Math.floor(params.limit ?? 8)));
  const raw = await apiRequest<unknown>(
    `${API_ENDPOINTS.MINIGAMES}/gunny/history?limit=${limit}`,
    {
      method: 'GET',
      token: params.authToken,
      headers: buildIdentityHeaders(params.guestToken),
      timeoutMs: 8_000,
    },
  );
  const rec = asRecord(raw);
  const arr = Array.isArray(rec?.matches)
    ? rec.matches
    : Array.isArray(rec?.items)
      ? rec.items
      : Array.isArray(rec?.history)
        ? rec.history
        : Array.isArray(raw)
          ? raw
          : [];
  const items: GunnyMatchHistoryItem[] = [];
  for (const row of arr) {
    const item = asRecord(row);
    if (!item) continue;
    const id = asString(item.id || item.matchId);
    if (!id) continue;
    const myRank = Math.max(
      1,
      Math.round(asNumber(item.myPlacement ?? item.myRank ?? item.placement, 1)),
    );
    items.push({
      id,
      roomCode: asString(item.roomCode, id.slice(0, 6).toUpperCase()),
      mode: asString(item.mode, 'solo_pvp'),
      pveMode: asString(item.pveMode) || null,
      bossId: asString(item.bossId) || null,
      mapId: asString(item.mapId) || null,
      winnerName: asString(item.winnerName, 'Xạ Thủ'),
      durationSec: Math.max(0, Math.round(asNumber(item.durationSeconds ?? item.durationSec, 0))),
      myRank,
      score: Math.max(0, Math.round(asNumber(item.score ?? item.myScore, 0))),
      damageDealt: Math.max(0, Math.round(asNumber(item.damageDealt, 0))),
      kills: Math.max(0, Math.round(asNumber(item.kills, 0))),
      pitKos: Math.max(0, Math.round(asNumber(item.pitKos, 0))),
      bossCleared: asBoolean(item.bossKilled ?? item.bossCleared, false),
      myEloDelta: Math.round(asNumber(item.myEloDelta ?? item.eloDelta, 0)),
      won: typeof item.won === 'boolean' ? item.won : myRank === 1,
      finishedAt: asString(item.finishedAt || item.createdAt, new Date().toISOString()),
    });
  }
  return items;
}
