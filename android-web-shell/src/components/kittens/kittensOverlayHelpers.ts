import { createLocalKittensMatchFromOverlay } from './kittensEngine';
import type { KittensPendingRematchBanner } from './KittensModals';
import {
  KittensOnlineHttpError,
  normalizeServerKittensSnapshot,
  postKittensRematch,
} from './kittensOnlineClient';
import type { playKittensSound } from './kittensSoundFx';
import type {
  KittensActionPayload,
  KittensMatchState,
  KittensOverlayConfig,
  KittensPlayerState,
} from './kittensTypes';

export type KittensSoundName = Parameters<typeof playKittensSound>[0];

export function resolveKittensViewerActorId(
  state: KittensMatchState,
  snapActorId: string | null,
  config: KittensOverlayConfig,
): string | null {
  if (snapActorId && state.players.some((p) => p.id === snapActorId)) {
    return snapActorId;
  }
  const candidates = [config.myPlayerId, config.playerId].filter(
    (id): id is string => Boolean(id && id.trim()),
  );
  for (const cid of candidates) {
    const exact = state.players.find(
      (p) => p.id === cid || p.playerId === cid || p.id.endsWith(`:${cid}`),
    );
    if (exact) return exact.id;
  }
  const trimmedName = config.playerName?.trim();
  if (trimmedName) {
    const byName = state.players.find((p) => !p.isAi && p.displayName === trimmedName);
    if (byName) return byName.id;
  }
  const withHand = state.players.find((p) => !p.isAi && p.hand.length > 0);
  if (withHand) return withHand.id;
  const firstHuman = state.players.find((p) => !p.isAi);
  return firstHuman?.id ?? null;
}

export function initKittensOverlayMatch(config: KittensOverlayConfig): {
  state: KittensMatchState;
  isOnline: boolean;
  myActorId: string;
  serverVersion: number;
  verifiedResult: unknown;
} {
  const snap = normalizeServerKittensSnapshot(config.initialState);
  if (snap?.gameState) {
    const resolved = resolveKittensViewerActorId(snap.gameState, snap.myActorId, config);
    return {
      state: snap.gameState,
      isOnline: Boolean(config.roomId),
      myActorId: resolved ?? '',
      serverVersion: snap.version,
      verifiedResult: snap.verifiedResult ?? null,
    };
  }
  const local = createLocalKittensMatchFromOverlay(config);
  const resolved = resolveKittensViewerActorId(local, null, config);
  return {
    state: local,
    isOnline: false,
    myActorId: resolved ?? '',
    serverVersion: 0,
    verifiedResult: null,
  };
}

export function resolveKittensCardPlaySound(code: string): KittensSoundName {
  if (code === 'shuffle') return 'shuffle_riffle';
  if (code === 'see_future' || code === 'alter_future') return 'future_shimmer';
  return 'card_flick';
}

export function resolveKittensCalloutSound(kind: string): KittensSoundName | null {
  if (kind === 'kaboom' || kind === 'catomic_bomb') return 'explosion_boom';
  if (kind === 'imploding_ko' || kind === 'imploding_reveal') return 'implosion_whoosh';
  if (kind === 'defused') return 'defuse_laser';
  if (kind === 'nope') return 'nope_horn';
  if (kind === 'yup') return 'yup_chime';
  if (kind === 'combo') return 'combo_flash';
  if (kind === 'blind_curse') return 'blind_curse';
  return null;
}

export function shouldKittensBotAct(gameState: KittensMatchState): boolean {
  if (gameState.phase === 'match_over') return false;
  if (gameState.phase === 'nope_window' && gameState.pendingAction) {
    const pa = gameState.pendingAction;
    return gameState.players.some(
      (p) =>
        p.alive &&
        p.isAi &&
        p.id !== pa.lastActorId &&
        !pa.passedActorIds.includes(p.id),
    );
  }
  if (gameState.phase === 'awaiting_favor_give' && gameState.pendingFavor) {
    const target = gameState.players.find((p) => p.id === gameState.pendingFavor?.targetId);
    return Boolean(target?.isAi);
  }
  if (
    gameState.phase === 'awaiting_defuse_place' ||
    gameState.phase === 'awaiting_imploding_place'
  ) {
    const actor = gameState.players.find(
      (p) => p.id === (gameState.pendingBombActorId || gameState.pendingActorId),
    );
    return Boolean(actor?.isAi);
  }
  const current = gameState.players.find((p) => p.id === gameState.currentPlayerId);
  return Boolean(current?.isAi && current.alive);
}

export function computeKittensTimeoutAction(
  st: KittensMatchState,
  actorId: string,
  viewer: KittensPlayerState | null,
): KittensActionPayload | null {
  if (st.phase === 'waiting_turn' && st.currentPlayerId === actorId) {
    return { action: 'draw_card' };
  }
  if (
    st.phase === 'awaiting_defuse_place' &&
    (st.pendingBombActorId === actorId || st.pendingActorId === actorId)
  ) {
    return { action: 'place_bomb', insertIndex: -1 };
  }
  if (
    st.phase === 'awaiting_imploding_place' &&
    (st.pendingBombActorId === actorId || st.pendingActorId === actorId)
  ) {
    return { action: 'place_imploding', insertIndex: -1 };
  }
  if (st.phase === 'awaiting_bury_place' && st.currentPlayerId === actorId) {
    return { action: 'place_bury', insertIndex: -1 };
  }
  if (
    st.phase === 'awaiting_alter_future' &&
    st.currentPlayerId === actorId &&
    st.privatePeekCards.length > 0
  ) {
    return {
      action: 'commit_alter_future',
      orderedCardIds: st.privatePeekCards.map((c) => c.id),
    };
  }
  if (
    st.phase === 'awaiting_favor_give' &&
    st.pendingFavor?.targetId === actorId &&
    viewer &&
    viewer.hand.length > 0
  ) {
    return { action: 'give_favor_card', cardId: viewer.hand[0].id };
  }
  return null;
}

export interface KittensRematchTransition {
  kind: 'online_playing' | 'online_waiting' | 'resync_only' | 'local_fresh';
  roomId?: string;
  roomCode?: string;
  state?: KittensMatchState;
  myActorId?: string;
  serverVersion?: number;
  verifiedResult?: unknown;
  pendingBanner?: KittensPendingRematchBanner | null;
}

export async function resolveKittensRematchTransition(
  isOnline: boolean,
  activeOnlineConfig: KittensOverlayConfig,
  baseConfig: KittensOverlayConfig,
): Promise<KittensRematchTransition> {
  if (isOnline && activeOnlineConfig.roomId) {
    try {
      const rematch = await postKittensRematch(activeOnlineConfig);
      if (rematch?.rematchRoomId) {
        const startsImmediately = Boolean(
          rematch.room?.status === 'playing' && rematch.room.gameState,
        );
        if (startsImmediately && rematch.room?.gameState) {
          return {
            kind: 'online_playing',
            roomId: rematch.rematchRoomId,
            roomCode: rematch.room.roomCode,
            state: rematch.room.gameState,
            myActorId:
              resolveKittensViewerActorId(
                rematch.room.gameState,
                rematch.room.myActorId,
                baseConfig,
              ) ?? '',
            serverVersion: rematch.room.version,
            verifiedResult: rematch.room.verifiedResult,
            pendingBanner: null,
          };
        }
        return {
          kind: 'online_waiting',
          roomId: rematch.rematchRoomId,
          roomCode: rematch.room?.roomCode,
          pendingBanner: {
            roomId: rematch.rematchRoomId,
            roomCode: rematch.room?.roomCode || rematch.rematchRoomId.slice(0, 6).toUpperCase(),
            status: 'waiting',
          },
        };
      }
    } catch (err) {
      if (err instanceof KittensOnlineHttpError && err.status >= 400 && err.status < 500) {
        return { kind: 'resync_only' };
      }
    }
  }
  const fresh = createLocalKittensMatchFromOverlay(baseConfig);
  return {
    kind: 'local_fresh',
    state: fresh,
    myActorId: resolveKittensViewerActorId(fresh, null, baseConfig) ?? '',
    pendingBanner: null,
  };
}
