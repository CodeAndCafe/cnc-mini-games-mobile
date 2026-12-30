export type RankTierId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'master'
  | 'challenger';

export interface RankTierInfo {
  id: RankTierId;
  labelVi: string;
  minElo: number;
  nextTierElo: number | null;
  progressPct: number;
}

export interface RankTierVisual {
  id: RankTierId;
  labelVi: string;
  accentHex: string;
  bgHex: string;
  textHex: string;
}

const VALID_TIER_IDS: ReadonlySet<string> = new Set([
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
  'master',
  'challenger',
]);

export const RANK_TIER_VISUALS: Record<RankTierId, RankTierVisual> = {
  bronze: {
    id: 'bronze',
    labelVi: 'Đồng',
    accentHex: '#b45309',
    bgHex: 'rgba(180, 83, 9, 0.16)',
    textHex: '#92400e',
  },
  silver: {
    id: 'silver',
    labelVi: 'Bạc',
    accentHex: '#64748b',
    bgHex: 'rgba(100, 116, 139, 0.18)',
    textHex: '#475569',
  },
  gold: {
    id: 'gold',
    labelVi: 'Vàng',
    accentHex: '#ca8a04',
    bgHex: 'rgba(202, 138, 4, 0.18)',
    textHex: '#a16207',
  },
  platinum: {
    id: 'platinum',
    labelVi: 'Bạch Kim',
    accentHex: '#0891b2',
    bgHex: 'rgba(8, 145, 178, 0.16)',
    textHex: '#0e7490',
  },
  diamond: {
    id: 'diamond',
    labelVi: 'Kim Cương',
    accentHex: '#2563eb',
    bgHex: 'rgba(37, 99, 235, 0.16)',
    textHex: '#1d4ed8',
  },
  master: {
    id: 'master',
    labelVi: 'Cao Thủ',
    accentHex: '#7c3aed',
    bgHex: 'rgba(124, 58, 237, 0.18)',
    textHex: '#6d28d9',
  },
  challenger: {
    id: 'challenger',
    labelVi: 'Thách Đấu',
    accentHex: '#e11d48',
    bgHex: 'rgba(225, 29, 72, 0.18)',
    textHex: '#be123c',
  },
};

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(val)));
}

/**
 * Canonical 7-tier ELO rank calculator (1:1 identical across API, Web, and Mobile).
 */
export function computeRankTier(rawElo: number): RankTierInfo {
  const elo = Number.isFinite(rawElo) ? Math.round(rawElo) : 1200;
  if (elo < 1150) {
    return {
      id: 'bronze',
      labelVi: 'Đồng',
      minElo: 0,
      nextTierElo: 1150,
      progressPct: clampInt((elo * 100) / 1150, 0, 99),
    };
  }
  if (elo < 1300) {
    return {
      id: 'silver',
      labelVi: 'Bạc',
      minElo: 1150,
      nextTierElo: 1300,
      progressPct: clampInt(((elo - 1150) * 100) / 150, 0, 99),
    };
  }
  if (elo < 1450) {
    return {
      id: 'gold',
      labelVi: 'Vàng',
      minElo: 1300,
      nextTierElo: 1450,
      progressPct: clampInt(((elo - 1300) * 100) / 150, 0, 99),
    };
  }
  if (elo < 1600) {
    return {
      id: 'platinum',
      labelVi: 'Bạch Kim',
      minElo: 1450,
      nextTierElo: 1600,
      progressPct: clampInt(((elo - 1450) * 100) / 150, 0, 99),
    };
  }
  if (elo < 1800) {
    return {
      id: 'diamond',
      labelVi: 'Kim Cương',
      minElo: 1600,
      nextTierElo: 1800,
      progressPct: clampInt(((elo - 1600) * 100) / 200, 0, 99),
    };
  }
  if (elo < 2000) {
    return {
      id: 'master',
      labelVi: 'Cao Thủ',
      minElo: 1800,
      nextTierElo: 2000,
      progressPct: clampInt(((elo - 1800) * 100) / 200, 0, 99),
    };
  }
  return {
    id: 'challenger',
    labelVi: 'Thách Đấu',
    minElo: 2000,
    nextTierElo: null,
    progressPct: 100,
  };
}

export function normalizeRankTier(raw: unknown, fallbackElo: number): RankTierInfo {
  const computed = computeRankTier(fallbackElo);
  if (!raw || typeof raw !== 'object') return computed;
  const rec = raw as Record<string, unknown>;
  const rawId = typeof rec.id === 'string' ? rec.id.trim().toLowerCase() : '';
  if (!VALID_TIER_IDS.has(rawId)) return computed;
  const id = rawId as RankTierId;
  const labelVi =
    typeof rec.labelVi === 'string' && rec.labelVi.trim()
      ? rec.labelVi.trim()
      : RANK_TIER_VISUALS[id].labelVi;
  const minElo =
    typeof rec.minElo === 'number' && Number.isFinite(rec.minElo)
      ? Math.max(0, Math.round(rec.minElo))
      : computed.minElo;
  const nextTierElo =
    rec.nextTierElo === null
      ? null
      : typeof rec.nextTierElo === 'number' && Number.isFinite(rec.nextTierElo)
        ? Math.round(rec.nextTierElo)
        : computed.nextTierElo;
  const progressPct =
    typeof rec.progressPct === 'number' && Number.isFinite(rec.progressPct)
      ? clampInt(rec.progressPct, 0, 100)
      : computed.progressPct;
  return { id, labelVi, minElo, nextTierElo, progressPct };
}

/**
 * Preserves rank 0 for unranked viewers (when fallbackRank === 0).
 * Never coerces an unranked viewer into rank #1.
 */
export function normalizeLeaderboardRank(rawRank: unknown, fallbackRank: number): number {
  const safeFallback = Number.isFinite(fallbackRank) && fallbackRank > 0 ? Math.floor(fallbackRank) : 0;
  if (typeof rawRank === 'number' && Number.isFinite(rawRank)) {
    const n = Math.floor(rawRank);
    if (n > 0) return n;
    return safeFallback;
  }
  return safeFallback;
}

export function computeWinRate(wins: number, matches: number, rawWinRate?: unknown): number {
  if (typeof rawWinRate === 'number' && Number.isFinite(rawWinRate)) {
    return Math.max(0, Math.min(100, Math.round(rawWinRate)));
  }
  if (!Number.isFinite(matches) || matches <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((Math.max(0, wins) / matches) * 100)));
}

export function formatWinRate(wins: number, matches: number, rawWinRate?: unknown): string {
  return `${computeWinRate(wins, matches, rawWinRate)}%`;
}

/**
 * Canonical global Arcade Power formula (1:1 identical across PostgreSQL, Go, Web, Mobile).
 */
export function computeArcadePower(
  playedGameElos: readonly number[],
  totalWins: number,
): { avgElo: number; bestElo: number; arcadePower: number } {
  const valid = playedGameElos.filter((n) => Number.isFinite(n) && n > 0);
  if (valid.length === 0) {
    return { avgElo: 1200, bestElo: 1200, arcadePower: 1200 };
  }
  let sum = 0;
  let bestElo = valid[0];
  for (const elo of valid) {
    sum += elo;
    if (elo > bestElo) bestElo = elo;
  }
  const k = valid.length;
  const avgElo = Math.round(sum / k);
  const winsBonus = Math.min(150, Math.max(0, Math.floor(totalWins)) * 2);
  const arcadePower =
    Math.round(avgElo * 0.65 + bestElo * 0.35) + (k - 1) * 45 + winsBonus;
  return { avgElo, bestElo, arcadePower };
}
