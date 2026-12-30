import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import type { LynxViewElement } from '@lynx-js/web-core/client';
import type {
  BauCuaOverlayConfig,
  BauCuaOverlayScoreReport,
} from '../components/baucua/baucuaTypes';
import type {
  GunnyLaunchConfig,
  GunnyScoreReport,
} from '../components/gunny/gunnyTypes';
import type {
  LudoOverlayConfig,
  LudoOverlayScoreReport,
} from '../components/ludo/ludoTypes';
import type {
  MonopolyLaunchConfig,
  MonopolyScoreReport,
} from '../components/monopoly/monopolyTypes';
import type { GameResultEnvelope } from '../lib/gameResultVerifier';
import type { LocaleCode, ThemeMode, ThemePresetId } from './shellTypes';

export type UnoOverlayMode = 'classic' | 'party' | 'no_mercy';
export type UnoOverlayAvatarId = 'fox' | 'shiba' | 'oni' | 'panda' | 'cat' | 'owl';
export type UnoOverlayTableThemeId = 'emerald' | 'arcade' | 'obsidian' | 'royal';
export type UnoOverlayAiDifficulty = 'easy' | 'medium' | 'hard';
export type UnoOverlayTargetScore = 0 | 200 | 500;
export type UnoOverlayTurnTimeoutSec = 15 | 20 | 30;

export interface UnoOverlayRulesConfig {
  mode: UnoOverlayMode;
  stackDraw2: boolean;
  stackDraw4: boolean;
  crossTierStacking: boolean;
  sevenZeroSwap: boolean;
  jumpIn: boolean;
  drawUntilPlayable: boolean;
  wild4Challenge: boolean;
  forcePlay: boolean;
  mercyLimit: number;
  targetScore: UnoOverlayTargetScore;
  turnTimeoutSec: UnoOverlayTurnTimeoutSec;
}

export interface UnoOverlayConfig {
  mode: UnoOverlayMode;
  rules: UnoOverlayRulesConfig;
  maxPlayers: 2 | 3 | 4;
  targetScore: UnoOverlayTargetScore;
  turnTimeoutSec: UnoOverlayTurnTimeoutSec;
  aiDifficulty: UnoOverlayAiDifficulty;
  tableTheme: UnoOverlayTableThemeId;
  avatarId: UnoOverlayAvatarId;
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
  playerName: string;
  isGuest: boolean;
  accessToken?: string | null;
  guestToken?: string | null;
  apiBaseUrl: string;
  roomId?: string;
  roomCode?: string;
  myPlayerId?: string;
  initialState?: Record<string, unknown> | null;
  locale: LocaleCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface UnoOverlayScoreReport {
  game?: 'uno';
  mode?: UnoOverlayMode;
  won: boolean;
  score: number;
  eloDelta: number;
  roundsPlayed?: number;
  unoCatches?: number;
  mercyKos?: number;
  isOfflineLocal?: boolean;
  dedupeKey?: string;
  verifiedResult?: GameResultEnvelope;
}

export const KITTENS_MIN_PLAYERS = 2;
export const KITTENS_MAX_PLAYERS = 10;
export type KittensOverlayMode = 'classic' | 'imploding' | 'chaos';
export type KittensOverlayAvatarId = 'bomber' | 'defuser' | 'ninja' | 'wizard' | 'taco' | 'king';
export type KittensOverlayTableThemeId = 'cat_cafe' | 'neon_lab' | 'bomb_bunker';
export type KittensOverlayAiDifficulty = 'easy' | 'medium' | 'hard';
export type KittensOverlayPlayerCount = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type KittensOverlayTurnTimeoutSec = 15 | 20 | 30;

export interface KittensOverlayConfig {
  mode: KittensOverlayMode;
  maxPlayers: KittensOverlayPlayerCount;
  turnTimeoutSec: KittensOverlayTurnTimeoutSec;
  nopeWindowMs: number;
  aiDifficulty: KittensOverlayAiDifficulty;
  tableTheme: KittensOverlayTableThemeId;
  avatarId: KittensOverlayAvatarId;
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
  playerName: string;
  isGuest: boolean;
  accessToken?: string | null;
  guestToken?: string | null;
  apiBaseUrl: string;
  roomId?: string;
  roomCode?: string;
  myPlayerId?: string;
  initialState?: Record<string, unknown> | null;
  locale: LocaleCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface KittensOverlayScoreReport {
  game?: 'kittens';
  mode?: KittensOverlayMode;
  won: boolean;
  survived?: boolean;
  myRank?: number;
  eloDelta: number;
  defusesUsed?: number;
  nopesPlayed?: number;
  combosPlayed?: number;
  cardsDrawn?: number;
  isOfflineLocal?: boolean;
  dedupeKey?: string;
  verifiedResult?: GameResultEnvelope;
}

export type BomberOverlayMode = 'campaign' | 'survival' | 'ai_battle' | 'online_pvp';
export type BomberMapId =
  | 'cafe_plaza'
  | 'ice_cavern'
  | 'conveyor_factory'
  | 'portal_lab'
  | 'lava_forge'
  | 'neon_cyber'
  | 'server_404';
export type BomberCharacterId =
  | 'classic'
  | 'cyber'
  | 'ninja'
  | 'barista'
  | 'golden'
  | 'glitch';
export type BomberAiDifficulty = 'easy' | 'medium' | 'hard';

export interface BomberOverlayConfig {
  mode: BomberOverlayMode;
  stage: number;
  mapId: BomberMapId;
  characterId: BomberCharacterId;
  maxPlayers: 2 | 3 | 4;
  aiDifficulty: BomberAiDifficulty;
  isSoloAi: boolean;
  playerType: 'user' | 'guest';
  playerId: string;
  playerName: string;
  isGuest: boolean;
  accessToken?: string | null;
  guestToken?: string | null;
  apiBaseUrl: string;
  roomId?: string;
  roomCode?: string;
  myPlayerId?: string;
  initialState?: Record<string, unknown> | null;
  locale: LocaleCode;
  theme: ThemeMode;
  themePreset: ThemePresetId;
}

export interface BomberOverlayScoreReport {
  game?: 'bomber';
  mode?: BomberOverlayMode;
  stage?: number;
  won: boolean;
  isDraw?: boolean;
  myRank?: number;
  score: number;
  eloDelta: number;
  kills?: number;
  monstersKilled?: number;
  cratesBroken?: number;
  powerupsCollected?: number;
  bossKilled?: boolean;
  easterEggsFound?: string[];
  isOfflineLocal?: boolean;
  dedupeKey?: string;
  verifiedResult?: GameResultEnvelope;
}

const DEFAULT_UNO_RULES_BY_MODE: Record<UnoOverlayMode, UnoOverlayRulesConfig> = {
  classic: {
    mode: 'classic',
    stackDraw2: false,
    stackDraw4: false,
    crossTierStacking: false,
    sevenZeroSwap: false,
    jumpIn: false,
    drawUntilPlayable: false,
    wild4Challenge: true,
    forcePlay: false,
    mercyLimit: 0,
    targetScore: 0,
    turnTimeoutSec: 20,
  },
  party: {
    mode: 'party',
    stackDraw2: true,
    stackDraw4: true,
    crossTierStacking: false,
    sevenZeroSwap: true,
    jumpIn: true,
    drawUntilPlayable: false,
    wild4Challenge: true,
    forcePlay: false,
    mercyLimit: 0,
    targetScore: 0,
    turnTimeoutSec: 20,
  },
  no_mercy: {
    mode: 'no_mercy',
    stackDraw2: true,
    stackDraw4: true,
    crossTierStacking: true,
    sevenZeroSwap: true,
    jumpIn: false,
    drawUntilPlayable: true,
    wild4Challenge: false,
    forcePlay: true,
    mercyLimit: 25,
    targetScore: 0,
    turnTimeoutSec: 20,
  },
};

function parseUnoRules(
  raw: unknown,
  mode: UnoOverlayMode,
  targetScore: UnoOverlayTargetScore,
  turnTimeoutSec: UnoOverlayTurnTimeoutSec,
): UnoOverlayRulesConfig {
  const base = DEFAULT_UNO_RULES_BY_MODE[mode];
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!rec) return { ...base, targetScore, turnTimeoutSec };
  const bool = (k: string, fb: boolean) => (typeof rec[k] === 'boolean' ? (rec[k] as boolean) : fb);
  const mercyLimit =
    typeof rec.mercyLimit === 'number' && Number.isFinite(rec.mercyLimit) && rec.mercyLimit >= 0
      ? Math.round(rec.mercyLimit)
      : base.mercyLimit;
  return {
    mode,
    stackDraw2: bool('stackDraw2', base.stackDraw2),
    stackDraw4: bool('stackDraw4', base.stackDraw4),
    crossTierStacking: bool('crossTierStacking', base.crossTierStacking),
    sevenZeroSwap: bool('sevenZeroSwap', base.sevenZeroSwap),
    jumpIn: bool('jumpIn', base.jumpIn),
    drawUntilPlayable: bool('drawUntilPlayable', base.drawUntilPlayable),
    wild4Challenge: bool('wild4Challenge', base.wild4Challenge),
    forcePlay: bool('forcePlay', base.forcePlay),
    mercyLimit,
    targetScore,
    turnTimeoutSec,
  };
}

export function parseUnoOverlayConfig(
  data: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): UnoOverlayConfig {
  const rec = data ?? {};
  const rawMode = typeof rec.mode === 'string' ? rec.mode : 'classic';
  const mode: UnoOverlayMode =
    rawMode === 'party' || rawMode === 'no_mercy' ? rawMode : 'classic';
  const rawMax = typeof rec.maxPlayers === 'number' ? rec.maxPlayers : 4;
  const maxPlayers: 2 | 3 | 4 = rawMax <= 2 ? 2 : rawMax === 3 ? 3 : 4;
  const rawTarget = typeof rec.targetScore === 'number' ? rec.targetScore : 0;
  const targetScore: UnoOverlayTargetScore = rawTarget === 200 ? 200 : rawTarget === 500 ? 500 : 0;
  const rawTimeout = typeof rec.turnTimeoutSec === 'number' ? rec.turnTimeoutSec : 20;
  const turnTimeoutSec: UnoOverlayTurnTimeoutSec =
    rawTimeout === 15 ? 15 : rawTimeout === 30 ? 30 : 20;
  const rawDiff = typeof rec.aiDifficulty === 'string' ? rec.aiDifficulty : 'medium';
  const aiDifficulty: UnoOverlayAiDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';
  const rawTheme = typeof rec.tableTheme === 'string' ? rec.tableTheme : '';
  const defaultTheme: UnoOverlayTableThemeId =
    mode === 'party' ? 'arcade' : mode === 'no_mercy' ? 'obsidian' : 'emerald';
  const tableTheme: UnoOverlayTableThemeId =
    rawTheme === 'emerald' ||
    rawTheme === 'arcade' ||
    rawTheme === 'obsidian' ||
    rawTheme === 'royal'
      ? rawTheme
      : defaultTheme;
  const rawAvatar = typeof rec.avatarId === 'string' ? rec.avatarId : 'fox';
  const avatarId: UnoOverlayAvatarId =
    rawAvatar === 'shiba' ||
    rawAvatar === 'oni' ||
    rawAvatar === 'panda' ||
    rawAvatar === 'cat' ||
    rawAvatar === 'owl'
      ? rawAvatar
      : 'fox';
  const locale: LocaleCode = 'vi';
  const theme: ThemeMode =
    rec.theme === 'light' || rec.theme === 'dark' ? rec.theme : defaults.theme;
  const themePreset: ThemePresetId =
    typeof rec.themePreset === 'string' && rec.themePreset.trim()
      ? (rec.themePreset as ThemePresetId)
      : defaults.themePreset;
  const playerType: 'user' | 'guest' = rec.playerType === 'user' ? 'user' : 'guest';
  const isGuest = typeof rec.isGuest === 'boolean' ? rec.isGuest : playerType === 'guest';

  return {
    mode,
    rules: parseUnoRules(rec.rules, mode, targetScore, turnTimeoutSec),
    maxPlayers,
    targetScore,
    turnTimeoutSec,
    aiDifficulty,
    tableTheme,
    avatarId,
    isSoloAi: typeof rec.isSoloAi === 'boolean' ? rec.isSoloAi : !rec.roomId,
    playerType,
    playerId:
      typeof rec.playerId === 'string' && rec.playerId.trim() ? rec.playerId.trim() : 'uno-self',
    playerName:
      typeof rec.playerName === 'string' && rec.playerName.trim()
        ? rec.playerName.trim()
        : 'UNO Player',
    isGuest,
    accessToken:
      typeof rec.accessToken === 'string' && rec.accessToken.trim()
        ? rec.accessToken.trim()
        : null,
    guestToken:
      typeof rec.guestToken === 'string' && rec.guestToken.trim() ? rec.guestToken.trim() : null,
    apiBaseUrl:
      typeof rec.apiBaseUrl === 'string' && rec.apiBaseUrl.trim()
        ? rec.apiBaseUrl.trim().replace(/\/+$/, '')
        : defaults.apiBaseUrl,
    ...(typeof rec.roomId === 'string' && rec.roomId.trim() ? { roomId: rec.roomId.trim() } : {}),
    ...(typeof rec.roomCode === 'string' && rec.roomCode.trim()
      ? { roomCode: rec.roomCode.trim() }
      : {}),
    ...(typeof rec.myPlayerId === 'string' && rec.myPlayerId.trim()
      ? { myPlayerId: rec.myPlayerId.trim() }
      : {}),
    initialState:
      rec.initialState && typeof rec.initialState === 'object'
        ? (rec.initialState as Record<string, unknown>)
        : null,
    locale,
    theme,
    themePreset,
  };
}

export function parseKittensOverlayConfig(
  data: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): KittensOverlayConfig {
  const rec = data ?? {};
  const rawMode = typeof rec.mode === 'string' ? rec.mode : 'classic';
  const mode: KittensOverlayMode =
    rawMode === 'imploding' || rawMode === 'chaos' ? rawMode : 'classic';
  const rawMax = typeof rec.maxPlayers === 'number' && Number.isFinite(rec.maxPlayers)
    ? Math.round(rec.maxPlayers)
    : 4;
  const maxPlayers = Math.max(
    KITTENS_MIN_PLAYERS,
    Math.min(KITTENS_MAX_PLAYERS, rawMax),
  ) as KittensOverlayPlayerCount;
  const rawTimeout = typeof rec.turnTimeoutSec === 'number' ? rec.turnTimeoutSec : 20;
  const turnTimeoutSec: KittensOverlayTurnTimeoutSec =
    rawTimeout === 15 ? 15 : rawTimeout === 30 ? 30 : 20;
  const nopeWindowMs =
    typeof rec.nopeWindowMs === 'number' && Number.isFinite(rec.nopeWindowMs)
      ? Math.max(1500, Math.min(10000, Math.round(rec.nopeWindowMs)))
      : 4000;
  const rawDiff = typeof rec.aiDifficulty === 'string' ? rec.aiDifficulty : 'medium';
  const aiDifficulty: KittensOverlayAiDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';
  const rawTheme = typeof rec.tableTheme === 'string' ? rec.tableTheme : '';
  const defaultTheme: KittensOverlayTableThemeId =
    mode === 'imploding' ? 'neon_lab' : mode === 'chaos' ? 'bomb_bunker' : 'cat_cafe';
  const tableTheme: KittensOverlayTableThemeId =
    rawTheme === 'cat_cafe' || rawTheme === 'neon_lab' || rawTheme === 'bomb_bunker'
      ? rawTheme
      : defaultTheme;
  const rawAvatar = typeof rec.avatarId === 'string' ? rec.avatarId : 'bomber';
  const avatarId: KittensOverlayAvatarId =
    rawAvatar === 'defuser' ||
    rawAvatar === 'ninja' ||
    rawAvatar === 'wizard' ||
    rawAvatar === 'taco' ||
    rawAvatar === 'king'
      ? rawAvatar
      : 'bomber';
  const locale: LocaleCode = 'vi';
  const theme: ThemeMode =
    rec.theme === 'light' || rec.theme === 'dark' ? rec.theme : defaults.theme;
  const themePreset: ThemePresetId =
    typeof rec.themePreset === 'string' && rec.themePreset.trim()
      ? (rec.themePreset as ThemePresetId)
      : defaults.themePreset;
  const playerType: 'user' | 'guest' = rec.playerType === 'user' ? 'user' : 'guest';
  const isGuest = typeof rec.isGuest === 'boolean' ? rec.isGuest : playerType === 'guest';

  return {
    mode,
    maxPlayers,
    turnTimeoutSec,
    nopeWindowMs,
    aiDifficulty,
    tableTheme,
    avatarId,
    isSoloAi: typeof rec.isSoloAi === 'boolean' ? rec.isSoloAi : !rec.roomId,
    playerType,
    playerId:
      typeof rec.playerId === 'string' && rec.playerId.trim()
        ? rec.playerId.trim()
        : 'kittens-self',
    playerName:
      typeof rec.playerName === 'string' && rec.playerName.trim()
        ? rec.playerName.trim()
        : 'Kittens Player',
    isGuest,
    accessToken:
      typeof rec.accessToken === 'string' && rec.accessToken.trim()
        ? rec.accessToken.trim()
        : null,
    guestToken:
      typeof rec.guestToken === 'string' && rec.guestToken.trim() ? rec.guestToken.trim() : null,
    apiBaseUrl:
      typeof rec.apiBaseUrl === 'string' && rec.apiBaseUrl.trim()
        ? rec.apiBaseUrl.trim().replace(/\/+$/, '')
        : defaults.apiBaseUrl,
    ...(typeof rec.roomId === 'string' && rec.roomId.trim() ? { roomId: rec.roomId.trim() } : {}),
    ...(typeof rec.roomCode === 'string' && rec.roomCode.trim()
      ? { roomCode: rec.roomCode.trim() }
      : {}),
    ...(typeof rec.myPlayerId === 'string' && rec.myPlayerId.trim()
      ? { myPlayerId: rec.myPlayerId.trim() }
      : {}),
    initialState:
      rec.initialState && typeof rec.initialState === 'object'
        ? (rec.initialState as Record<string, unknown>)
        : null,
    locale,
    theme,
    themePreset,
  };
}

export function parseBomberOverlayConfig(
  data: Record<string, unknown> | undefined,
  defaults: {
    locale: LocaleCode;
    theme: ThemeMode;
    themePreset: ThemePresetId;
    apiBaseUrl: string;
  },
): BomberOverlayConfig {
  const rec = data ?? {};
  const rawMode = typeof rec.mode === 'string' ? rec.mode : 'campaign';
  const mode: BomberOverlayMode =
    rawMode === 'survival' || rawMode === 'ai_battle' || rawMode === 'online_pvp'
      ? rawMode
      : 'campaign';
  const rawStage = typeof rec.stage === 'number' && Number.isFinite(rec.stage) ? Math.round(rec.stage) : 1;
  const stage = Math.max(1, Math.min(11, rawStage));
  const rawMap = typeof rec.mapId === 'string' ? rec.mapId : 'cafe_plaza';
  const mapId: BomberMapId =
    rawMap === 'ice_cavern' ||
    rawMap === 'conveyor_factory' ||
    rawMap === 'portal_lab' ||
    rawMap === 'lava_forge' ||
    rawMap === 'neon_cyber' ||
    rawMap === 'server_404'
      ? rawMap
      : 'cafe_plaza';
  const rawChar = typeof rec.characterId === 'string' ? rec.characterId : 'classic';
  const characterId: BomberCharacterId =
    rawChar === 'cyber' ||
    rawChar === 'ninja' ||
    rawChar === 'barista' ||
    rawChar === 'golden' ||
    rawChar === 'glitch'
      ? rawChar
      : 'classic';
  const rawMax = typeof rec.maxPlayers === 'number' ? Math.round(rec.maxPlayers) : 4;
  const maxPlayers: 2 | 3 | 4 = rawMax <= 2 ? 2 : rawMax === 3 ? 3 : 4;
  const rawDiff = typeof rec.aiDifficulty === 'string' ? rec.aiDifficulty : 'medium';
  const aiDifficulty: BomberAiDifficulty =
    rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';
  const locale: LocaleCode = 'vi';
  const theme: ThemeMode =
    rec.theme === 'light' || rec.theme === 'dark' ? rec.theme : defaults.theme;
  const themePreset: ThemePresetId =
    typeof rec.themePreset === 'string' && rec.themePreset.trim()
      ? (rec.themePreset as ThemePresetId)
      : defaults.themePreset;
  const playerType: 'user' | 'guest' = rec.playerType === 'user' ? 'user' : 'guest';
  const isGuest = typeof rec.isGuest === 'boolean' ? rec.isGuest : playerType === 'guest';

  return {
    mode,
    stage,
    mapId,
    characterId,
    maxPlayers,
    aiDifficulty,
    isSoloAi: typeof rec.isSoloAi === 'boolean' ? rec.isSoloAi : !rec.roomId,
    playerType,
    playerId:
      typeof rec.playerId === 'string' && rec.playerId.trim()
        ? rec.playerId.trim()
        : 'bomber-self',
    playerName:
      typeof rec.playerName === 'string' && rec.playerName.trim()
        ? rec.playerName.trim()
        : 'Bomber Player',
    isGuest,
    accessToken:
      typeof rec.accessToken === 'string' && rec.accessToken.trim()
        ? rec.accessToken.trim()
        : null,
    guestToken:
      typeof rec.guestToken === 'string' && rec.guestToken.trim() ? rec.guestToken.trim() : null,
    apiBaseUrl:
      typeof rec.apiBaseUrl === 'string' && rec.apiBaseUrl.trim()
        ? rec.apiBaseUrl.trim().replace(/\/+$/, '')
        : defaults.apiBaseUrl,
    ...(typeof rec.roomId === 'string' && rec.roomId.trim() ? { roomId: rec.roomId.trim() } : {}),
    ...(typeof rec.roomCode === 'string' && rec.roomCode.trim()
      ? { roomCode: rec.roomCode.trim() }
      : {}),
    ...(typeof rec.myPlayerId === 'string' && rec.myPlayerId.trim()
      ? { myPlayerId: rec.myPlayerId.trim() }
      : {}),
    initialState:
      rec.initialState && typeof rec.initialState === 'object'
        ? (rec.initialState as Record<string, unknown>)
        : null,
    locale,
    theme,
    themePreset,
  };
}

export interface UseMinigameOverlayStateParams {
  lynxViewRef: MutableRefObject<LynxViewElement | null>;
  syncCanGoBackRef: MutableRefObject<() => void>;
}

export function useMinigameOverlayState({
  lynxViewRef,
  syncCanGoBackRef,
}: UseMinigameOverlayStateParams) {
  const [monopolyConfig, setMonopolyConfig] = useState<MonopolyLaunchConfig | null>(null);
  const [gunnyConfig, setGunnyConfig] = useState<GunnyLaunchConfig | null>(null);
  const [unoConfig, setUnoConfig] = useState<UnoOverlayConfig | null>(null);
  const [kittensConfig, setKittensConfig] = useState<KittensOverlayConfig | null>(null);
  const [bomberConfig, setBomberConfig] = useState<BomberOverlayConfig | null>(null);
  const [ludoConfig, setLudoConfig] = useState<LudoOverlayConfig | null>(null);
  const [baucuaConfig, setBaucuaConfig] = useState<BauCuaOverlayConfig | null>(null);

  const monopolyConfigRef = useRef<MonopolyLaunchConfig | null>(monopolyConfig);
  monopolyConfigRef.current = monopolyConfig;
  const monopolyBackHandlerRef = useRef<(() => boolean) | null>(null);

  const gunnyConfigRef = useRef<GunnyLaunchConfig | null>(gunnyConfig);
  gunnyConfigRef.current = gunnyConfig;
  const gunnyBackHandlerRef = useRef<(() => boolean) | null>(null);

  const unoConfigRef = useRef<UnoOverlayConfig | null>(unoConfig);
  unoConfigRef.current = unoConfig;
  const unoBackHandlerRef = useRef<(() => boolean) | null>(null);

  const kittensConfigRef = useRef<KittensOverlayConfig | null>(kittensConfig);
  kittensConfigRef.current = kittensConfig;
  const kittensBackHandlerRef = useRef<(() => boolean) | null>(null);

  const bomberConfigRef = useRef<BomberOverlayConfig | null>(bomberConfig);
  bomberConfigRef.current = bomberConfig;
  const bomberBackHandlerRef = useRef<(() => boolean) | null>(null);

  const ludoConfigRef = useRef<LudoOverlayConfig | null>(ludoConfig);
  ludoConfigRef.current = ludoConfig;
  const ludoBackHandlerRef = useRef<(() => boolean) | null>(null);

  const baucuaConfigRef = useRef<BauCuaOverlayConfig | null>(baucuaConfig);
  baucuaConfigRef.current = baucuaConfig;
  const baucuaBackHandlerRef = useRef<(() => boolean) | null>(null);

  const handleCloseMonopoly = useCallback(() => {
    monopolyConfigRef.current = null;
    setMonopolyConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'monopoly' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleMonopolyScoreUpdated = useCallback(
    (report: MonopolyScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'monopoly' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseGunny = useCallback(() => {
    gunnyConfigRef.current = null;
    setGunnyConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'gunny' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleGunnyScoreUpdated = useCallback(
    (report: GunnyScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'gunny' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseUno = useCallback(() => {
    unoConfigRef.current = null;
    setUnoConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'uno' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleUnoScoreUpdated = useCallback(
    (report: UnoOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'uno' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseKittens = useCallback(() => {
    kittensConfigRef.current = null;
    setKittensConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'kittens' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleKittensScoreUpdated = useCallback(
    (report: KittensOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'kittens' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseBomber = useCallback(() => {
    bomberConfigRef.current = null;
    setBomberConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'bomber' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleBomberScoreUpdated = useCallback(
    (report: BomberOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'bomber' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseLudo = useCallback(() => {
    ludoConfigRef.current = null;
    setLudoConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'ludo' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleLudoScoreUpdated = useCallback(
    (report: LudoOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'ludo' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const handleCloseBaucua = useCallback(() => {
    baucuaConfigRef.current = null;
    setBaucuaConfig(null);
    syncCanGoBackRef.current();
    lynxViewRef.current?.sendGlobalEvent('minigameClosed', [{ game: 'baucua' }]);
  }, [lynxViewRef, syncCanGoBackRef]);

  const handleBaucuaScoreUpdated = useCallback(
    (report: BauCuaOverlayScoreReport) => {
      lynxViewRef.current?.sendGlobalEvent('minigameScoreUpdated', [
        { ...report, game: 'baucua' } as unknown as Record<string, never>,
      ]);
    },
    [lynxViewRef],
  );

  const isAnyOverlayActive = useCallback(
    (): boolean =>
      Boolean(
        monopolyConfigRef.current ||
          gunnyConfigRef.current ||
          unoConfigRef.current ||
          kittensConfigRef.current ||
          bomberConfigRef.current ||
          ludoConfigRef.current ||
          baucuaConfigRef.current,
      ),
    [],
  );

  const handleMinigameBack = useCallback((): boolean => {
    if (baucuaConfigRef.current) {
      if (!baucuaBackHandlerRef.current?.()) {
        handleCloseBaucua();
      }
      return true;
    }
    if (ludoConfigRef.current) {
      if (!ludoBackHandlerRef.current?.()) {
        handleCloseLudo();
      }
      return true;
    }
    if (bomberConfigRef.current) {
      if (!bomberBackHandlerRef.current?.()) {
        handleCloseBomber();
      }
      return true;
    }
    if (kittensConfigRef.current) {
      if (!kittensBackHandlerRef.current?.()) {
        handleCloseKittens();
      }
      return true;
    }
    if (unoConfigRef.current) {
      if (!unoBackHandlerRef.current?.()) {
        handleCloseUno();
      }
      return true;
    }
    if (gunnyConfigRef.current) {
      if (!gunnyBackHandlerRef.current?.()) {
        handleCloseGunny();
      }
      return true;
    }
    if (monopolyConfigRef.current) {
      if (!monopolyBackHandlerRef.current?.()) {
        handleCloseMonopoly();
      }
      return true;
    }
    return false;
  }, [
    handleCloseBaucua,
    handleCloseBomber,
    handleCloseGunny,
    handleCloseKittens,
    handleCloseLudo,
    handleCloseMonopoly,
    handleCloseUno,
  ]);

  const hasActiveOverlay = Boolean(
    monopolyConfig ||
      gunnyConfig ||
      unoConfig ||
      kittensConfig ||
      bomberConfig ||
      ludoConfig ||
      baucuaConfig,
  );

  return {
    monopolyConfig,
    setMonopolyConfig,
    monopolyConfigRef,
    monopolyBackHandlerRef,
    gunnyConfig,
    setGunnyConfig,
    gunnyConfigRef,
    gunnyBackHandlerRef,
    unoConfig,
    setUnoConfig,
    unoConfigRef,
    unoBackHandlerRef,
    kittensConfig,
    setKittensConfig,
    kittensConfigRef,
    kittensBackHandlerRef,
    bomberConfig,
    setBomberConfig,
    bomberConfigRef,
    bomberBackHandlerRef,
    ludoConfig,
    setLudoConfig,
    ludoConfigRef,
    ludoBackHandlerRef,
    baucuaConfig,
    setBaucuaConfig,
    baucuaConfigRef,
    baucuaBackHandlerRef,
    hasActiveOverlay,
    isAnyOverlayActive,
    handleCloseMonopoly,
    handleMonopolyScoreUpdated,
    handleCloseGunny,
    handleGunnyScoreUpdated,
    handleCloseUno,
    handleUnoScoreUpdated,
    handleCloseKittens,
    handleKittensScoreUpdated,
    handleCloseBomber,
    handleBomberScoreUpdated,
    handleCloseLudo,
    handleLudoScoreUpdated,
    handleCloseBaucua,
    handleBaucuaScoreUpdated,
    handleMinigameBack,
  };
}
