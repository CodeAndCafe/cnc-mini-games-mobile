import { getLynxRuntime } from './runtime';

export type MinigameKind =
  | 'monopoly'
  | 'gunny'
  | 'uno'
  | 'kittens'
  | 'bomber'
  | 'ludo'
  | 'baucua'
  | 'skygarden'
  | 'chess'
  | 'xiangqi'
  | 'domino'
  | 'go';

export interface MinigameScoreUpdatedEvent {
  game?: MinigameKind;
  winnerId?: string;
  myScore?: number;
  score?: number;
  myNetWorth?: number;
  myEloDelta?: number;
  eloDelta?: number;
  damageDealt?: number;
  pitKos?: number;
  bossCleared?: boolean;
  roundsPlayed?: number;
  unoCatches?: number;
  mercyKos?: number;
  defusesUsed?: number;
  nopesPlayed?: number;
  combosPlayed?: number;
  cardsDrawn?: number;
  survived?: boolean;
  kills?: number;
  monstersKilled?: number;
  cratesBroken?: number;
  powerupsCollected?: number;
  stage?: number;
  bossKilled?: boolean;
  easterEggsFound?: string[];
  horsesFinished?: number;
  captures?: number;
  timesCaptured?: number;
  doubleRolls?: number;
  totalTurns?: number;
  coins?: number;
  netProfit?: number;
  tripleHits?: number;
  jackpotsWon?: number;
  dealerWins?: number;
  prosperityScore?: number;
  totalHarvests?: number;
  rareHarvests?: number;
  hybridsBred?: number;
  airshipsLaunched?: number;
  boardTheme?: string;
  myRank?: number;
  won?: boolean;
  isDraw?: boolean;
  ruleMode?: 'official' | 'house';
  dedupeKey?: string;
  verificationSource?: 'server_verified' | 'local_verified';
  integrityPassed?: boolean;
  resultDigest?: string;
  mode?:
    | 'solo_ai'
    | 'online_pvp'
    | 'online_mixed'
    | 'solo_pvp'
    | 'boss_raid'
    | 'classic'
    | 'party'
    | 'no_mercy'
    | 'imploding'
    | 'chaos'
    | 'campaign'
    | 'survival'
    | 'ai_battle'
    | 'classic_vn'
    | 'turbo_arcade'
    | 'classic_tet'
    | 'festival_chaos'
    | 'dealer_duel'
    | 'zen_garden'
    | 'harvest_festival'
    | 'coop_beanstalk'
    | 'blitz'
    | 'rapid'
    | 'classical'
    | 'unlimited'
    | 'draw'
    | 'block'
    | 'go_9'
    | 'go_13'
    | 'go_19';
  isOfflineLocal?: boolean;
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

function parseMinigameKind(raw: unknown): MinigameKind {
  if (raw === 'gunny') return 'gunny';
  if (raw === 'uno') return 'uno';
  if (raw === 'kittens') return 'kittens';
  if (raw === 'bomber') return 'bomber';
  if (raw === 'ludo') return 'ludo';
  if (raw === 'baucua') return 'baucua';
  if (raw === 'skygarden') return 'skygarden';
  if (raw === 'chess') return 'chess';
  if (raw === 'xiangqi') return 'xiangqi';
  if (raw === 'domino') return 'domino';
  if (raw === 'go') return 'go';
  return 'monopoly';
}

export function subscribeMinigameHostEvents(handlers: {
  onClosed?: (payload?: { game?: MinigameKind }) => void;
  onScoreUpdated?: (payload: MinigameScoreUpdatedEvent) => void;
}): () => void {
  'background only';
  try {
    const lynxRuntime = getLynxRuntime();
    const emitter =
      (typeof lynxRuntime?.getJSModule === 'function'
        ? (lynxRuntime.getJSModule('GlobalEventEmitter') as
            | {
                addListener?: (evt: string, fn: (...args: unknown[]) => void) => void;
                removeListener?: (evt: string, fn: (...args: unknown[]) => void) => void;
              }
            | undefined)
        : undefined) ??
      (lynxRuntime?.GlobalEventEmitter as
        | {
            addListener?: (evt: string, fn: (...args: unknown[]) => void) => void;
            removeListener?: (evt: string, fn: (...args: unknown[]) => void) => void;
          }
        | undefined);

    if (!emitter || typeof emitter.addListener !== 'function') {
      return () => {};
    }

    const handleClosed = (...args: unknown[]) => {
      const raw = Array.isArray(args[0]) ? args[0][0] : args[0];
      const rec = asRecord(raw);
      const game = parseMinigameKind(rec?.game);
      handlers.onClosed?.({ game });
    };

    const handleScore = (...args: unknown[]) => {
      const raw = Array.isArray(args[0]) ? args[0][0] : args[0];
      const rec = asRecord(raw);
      if (!rec) return;
      const game = parseMinigameKind(rec.game);
      const rawMode = rec.mode;
      const mode: MinigameScoreUpdatedEvent['mode'] =
        rawMode === 'online_pvp' ||
        rawMode === 'online_mixed' ||
        rawMode === 'solo_pvp' ||
        rawMode === 'boss_raid' ||
        rawMode === 'classic' ||
        rawMode === 'party' ||
        rawMode === 'no_mercy' ||
        rawMode === 'imploding' ||
        rawMode === 'chaos' ||
        rawMode === 'campaign' ||
        rawMode === 'survival' ||
        rawMode === 'ai_battle' ||
        rawMode === 'classic_vn' ||
        rawMode === 'turbo_arcade' ||
        rawMode === 'classic_tet' ||
        rawMode === 'festival_chaos' ||
        rawMode === 'dealer_duel' ||
        rawMode === 'zen_garden' ||
        rawMode === 'harvest_festival' ||
        rawMode === 'coop_beanstalk' ||
        rawMode === 'blitz' ||
        rawMode === 'rapid' ||
        rawMode === 'classical' ||
        rawMode === 'unlimited' ||
        rawMode === 'draw' ||
        rawMode === 'block' ||
        rawMode === 'go_9' ||
        rawMode === 'go_13' ||
        rawMode === 'go_19'
          ? rawMode
          : game === 'chess' || game === 'xiangqi'
            ? 'rapid'
            : game === 'domino'
              ? 'draw'
              : game === 'go'
                ? 'go_9'
                : game === 'skygarden'
                  ? 'zen_garden'
            : game === 'baucua'
              ? 'festival_chaos'
            : game === 'ludo'
              ? 'classic_vn'
              : game === 'bomber'
                ? 'campaign'
                : game === 'uno' || game === 'kittens'
                  ? 'classic'
                  : 'solo_ai';
      const rawEggs = Array.isArray(rec.easterEggsFound)
        ? rec.easterEggsFound.filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
        : undefined;
      handlers.onScoreUpdated?.({
        game,
        winnerId: asString(rec.winnerId) || undefined,
        myScore: asNumber(rec.myScore ?? rec.score, 0),
        score: asNumber(rec.score ?? rec.myScore, 0),
        myNetWorth: asNumber(rec.myNetWorth, 0),
        myEloDelta: asNumber(rec.myEloDelta ?? rec.eloDelta, 0),
        eloDelta: asNumber(rec.eloDelta ?? rec.myEloDelta, 0),
        damageDealt: asNumber(rec.damageDealt, 0),
        pitKos: asNumber(rec.pitKos, 0),
        bossCleared: asBoolean(rec.bossCleared, false),
        roundsPlayed: asNumber(rec.roundsPlayed, 0),
        unoCatches: asNumber(rec.unoCatches, 0),
        mercyKos: asNumber(rec.mercyKos, 0),
        defusesUsed: asNumber(rec.defusesUsed, 0),
        nopesPlayed: asNumber(rec.nopesPlayed, 0),
        combosPlayed: asNumber(rec.combosPlayed, 0),
        cardsDrawn: asNumber(rec.cardsDrawn, 0),
        survived: asBoolean(rec.survived, asBoolean(rec.won, false)),
        kills: asNumber(rec.kills, 0),
        monstersKilled: asNumber(rec.monstersKilled, 0),
        cratesBroken: asNumber(rec.cratesBroken, 0),
        powerupsCollected: asNumber(rec.powerupsCollected, 0),
        stage: asNumber(rec.stage, 0),
        bossKilled: asBoolean(rec.bossKilled, false),
        easterEggsFound: rawEggs,
        horsesFinished: asNumber(rec.horsesFinished, 0),
        captures: asNumber(rec.captures, 0),
        timesCaptured: asNumber(rec.timesCaptured, 0),
        doubleRolls: asNumber(rec.doubleRolls, 0),
        totalTurns: asNumber(rec.totalTurns, 0),
        coins: asNumber(rec.coins, 0),
        netProfit: asNumber(rec.netProfit, 0),
        tripleHits: asNumber(rec.tripleHits, 0),
        jackpotsWon: asNumber(rec.jackpotsWon, 0),
        dealerWins: asNumber(rec.dealerWins, 0),
        prosperityScore: asNumber(rec.prosperityScore, 0),
        totalHarvests: asNumber(rec.totalHarvests, 0),
        rareHarvests: asNumber(rec.rareHarvests, 0),
        hybridsBred: asNumber(rec.hybridsBred, 0),
        airshipsLaunched: asNumber(rec.airshipsLaunched, 0),
        boardTheme: typeof rec.boardTheme === 'string' && rec.boardTheme.trim() ? rec.boardTheme.trim() : undefined,
        myRank: asNumber(rec.myRank, 0),
        won: asBoolean(rec.won, false),
        isDraw: asBoolean(rec.isDraw, false),
        ruleMode: rec.ruleMode === 'house' ? 'house' : 'official',
        mode,
        isOfflineLocal: asBoolean(rec.isOfflineLocal, false),
        dedupeKey: asString(rec.dedupeKey) || undefined,
        verificationSource:
          rec.verificationSource === 'server_verified' ||
          rec.verificationSource === 'local_verified'
            ? rec.verificationSource
            : asRecord(rec.verifiedResult)?.verificationSource === 'server_verified'
              ? 'server_verified'
              : asRecord(rec.verifiedResult)?.verificationSource === 'local_verified'
                ? 'local_verified'
                : undefined,
        integrityPassed:
          typeof rec.integrityPassed === 'boolean'
            ? rec.integrityPassed
            : typeof asRecord(rec.verifiedResult)?.integrityPassed === 'boolean'
              ? Boolean(asRecord(rec.verifiedResult)?.integrityPassed)
              : undefined,
        resultDigest:
          asString(rec.resultDigest) ||
          asString(asRecord(rec.verifiedResult)?.digest) ||
          undefined,
      });
    };

    emitter.addListener('minigameClosed', handleClosed);
    emitter.addListener('minigameScoreUpdated', handleScore);
    return () => {
      try {
        emitter.removeListener?.('minigameClosed', handleClosed);
        emitter.removeListener?.('minigameScoreUpdated', handleScore);
      } catch {
        // Ignore emitter teardown errors
      }
    };
  } catch {
    return () => {};
  }
}
