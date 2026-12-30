import type { GameResultEnvelope } from '../../lib/gameResultVerifier';
import { createLocalLudoMatch } from './ludoEngine';
import { normalizeServerLudoSnapshot } from './ludoOnlineClient';
import {
  LUDO_EMOTE_LIST,
  type LudoAnimSpeed,
  type LudoEmoteId,
  type LudoGameState,
  type LudoOverlayConfig,
} from './ludoTypes';

const EXTRA_WEB_EMOTES: Partial<Record<LudoEmoteId, { icon: string; labelVi: string }>> = {
  oops: { icon: '😅', labelVi: 'Ối trời!' },
  crown: { icon: '👑', labelVi: 'Vương miện!' },
};

export function resolveEmoteSpec(id: LudoEmoteId): { icon: string; labelVi: string } | undefined {
  return LUDO_EMOTE_LIST.find((e) => e.id === id) ?? EXTRA_WEB_EMOTES[id];
}

export function detectReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

export function initLudoMatchState(config: LudoOverlayConfig): {
  state: LudoGameState;
  isOnline: boolean;
  serverVerified: GameResultEnvelope | null;
  myActorId: string | null;
} {
  const snap = normalizeServerLudoSnapshot(config.initialState);
  if (snap?.gameState) {
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      serverVerified: snap.verifiedResult ?? null,
      myActorId: snap.myActorId ?? null,
    };
  }
  return {
    state: createLocalLudoMatch(config),
    isOnline: Boolean(config.roomId),
    serverVerified: null,
    myActorId: null,
  };
}

export function resolveLocalLudoActorId(
  state: LudoGameState,
  config: LudoOverlayConfig,
  serverMyActorId?: string | null,
): string {
  if (serverMyActorId && state.players.some((p) => p.id === serverMyActorId)) {
    return serverMyActorId;
  }
  if (config.myPlayerId) {
    const byMyId = state.players.find(
      (p) => p.id === config.myPlayerId || p.playerId === config.myPlayerId,
    );
    if (byMyId) return byMyId.id;
  }
  if (config.playerId) {
    const prefixed = `${config.playerType}:${config.playerId}`;
    const byPlayer = state.players.find(
      (p) => p.id === prefixed || p.id === config.playerId || p.playerId === config.playerId,
    );
    if (byPlayer) return byPlayer.id;
  }
  const human = state.players.find((p) => !p.isBot);
  return human?.id ?? state.players[0]?.id ?? 'ludo-self';
}

export function nextLudoAnimSpeed(cur: LudoAnimSpeed): LudoAnimSpeed {
  return cur === 1 ? 1.5 : cur === 1.5 ? 2 : 1;
}
