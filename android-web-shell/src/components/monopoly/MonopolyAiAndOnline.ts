import { getSharedArcadeAudioContext } from '../../lib/arcadeAudio';
import {
  COLOR_GROUP_ORDER,
  MONOPOLY_CONSTANTS,
  OWNABLE_TILE_INDICES,
  getGroupTileIndices,
  getTileSpec,
} from './boardData';
import {
  canBuildOnTile,
  canMortgageTile,
  canSellOnTile,
  canVisitUpgradeTile,
  computeUnmortgageCost,
  getCurrentPlayer,
  getPlayerById,
  getPropertyLevel,
  ownsFullColorGroup,
} from './MonopolyEngine';
import type { ActionPayload, BotDifficulty, MonopolyGameState } from './monopolyTypes';

export {
  OnlineHttpError,
  extractRoomSnapshotFromJson,
  fetchOnlineRoomSnapshot,
  fetchOnlineRoomState,
  normalizeServerGameState,
  postOnlineLeaveRoom,
  postOnlineRematch,
  postOnlineRoomAction,
  postOnlineRoomActionSnapshot,
  postOnlineStepAi,
  postOnlineStepAiSnapshot,
  serializeWireAction,
  subscribeOnlineRoomStream,
  type MonopolyRematchPayload,
  type MonopolyRoomSnapshot,
  type MonopolyRoomStreamCallbacks,
  type MonopolyStreamStateMeta,
} from './monopolyOnlineClient';

function countUnownedProperties(state: MonopolyGameState): number {
  let count = 0;
  for (const idx of OWNABLE_TILE_INDICES) {
    if (!state.properties[idx]?.ownerId) count += 1;
  }
  return count;
}

function hasOpponentBuiltMonopoly(state: MonopolyGameState, botId: string): boolean {
  for (const group of COLOR_GROUP_ORDER) {
    const indices = getGroupTileIndices(group);
    const firstOwner = state.properties[indices[0]]?.ownerId;
    if (!firstOwner || firstOwner === botId) continue;
    const owner = getPlayerById(state, firstOwner);
    if (!owner || owner.bankrupt) continue;
    const full = indices.every((i) => state.properties[i]?.ownerId === firstOwner);
    if (!full) continue;
    const hasHouses = indices.some((i) => {
      const p = state.properties[i];
      return Boolean(p && (p.houses > 0 || p.hotel));
    });
    if (hasHouses) return true;
  }
  return false;
}

function evaluatePropertyDesirability(
  state: MonopolyGameState,
  playerId: string,
  tileIndex: number,
  diff: BotDifficulty,
): number {
  const tile = getTileSpec(tileIndex);
  const basePrice = tile.price ?? 1000;
  let mult = diff === 'easy' ? 0.85 : diff === 'hard' ? 1.25 : 1.05;

  if (tile.colorGroup) {
    const groupIndices = getGroupTileIndices(tile.colorGroup);
    const ownedByMe = groupIndices.filter((i) => state.properties[i]?.ownerId === playerId).length;
    const ownedByOther = groupIndices.filter(
      (i) => state.properties[i]?.ownerId && state.properties[i]?.ownerId !== playerId,
    ).length;
    if (ownedByMe === groupIndices.length - 1) mult += diff === 'hard' ? 0.65 : 0.4;
    else if (ownedByOther === groupIndices.length - 1 && diff !== 'easy') mult += 0.35;
    if (tile.colorGroup === 'orange' || tile.colorGroup === 'red') mult += 0.12;
  } else if (tile.type === 'railroad') {
    const myRr = MONOPOLY_CONSTANTS.RAILROAD_TILES.filter(
      (i) => state.properties[i]?.ownerId === playerId,
    ).length;
    mult += myRr * 0.16;
  }
  return Math.round(basePrice * mult);
}

/**
 * Local offline Bot AI decision function.
 * Bots evaluate incoming trades initiated by humans, and NEVER initiate unsolicited
 * propose_trade offers toward human players.
 */
export function computeBotAction(
  state: MonopolyGameState,
  botId: string,
): ActionPayload | null {
  const bot = getPlayerById(state, botId);
  if (!bot || bot.bankrupt) return null;
  const diff: BotDifficulty = bot.botDifficulty ?? state.botDifficulty ?? 'medium';

  if (state.phase === 'trade_pending' && state.activeTrade?.toPlayerId === botId) {
    const tr = state.activeTrade;
    let gain = tr.offerCash - tr.requestCash + (tr.offerGoojf - tr.requestGoojf) * 450;
    for (const idx of tr.offerTiles) gain += (getTileSpec(idx).price ?? 1000) * 1.1;
    for (const idx of tr.requestTiles) gain -= (getTileSpec(idx).price ?? 1000) * 1.2;
    const threshold = diff === 'easy' ? -300 : diff === 'hard' ? 250 : 0;
    return gain >= threshold
      ? { type: 'accept_trade', tradeId: tr.id }
      : { type: 'reject_trade', tradeId: tr.id };
  }

  if (state.phase === 'mortgage_transfer') {
    const transfer = state.pendingMortgageTransfers[0];
    if (!transfer || transfer.playerId !== botId) return null;
    if (bot.cash >= transfer.unmortgageTotal110 + (diff === 'hard' ? 1800 : 1200)) {
      return {
        type: 'resolve_mortgage_transfer',
        transferId: transfer.id,
        tileIndex: transfer.tileIndex,
        choice: 'unmortgage_now',
      };
    }
    return {
      type: 'resolve_mortgage_transfer',
      transferId: transfer.id,
      tileIndex: transfer.tileIndex,
      choice: 'keep_mortgaged',
    };
  }

  if (state.phase === 'debt_resolution' && state.pendingDebt?.debtorId === botId) {
    const debt = state.pendingDebt;
    if (bot.cash >= debt.amount) return { type: 'pay_debt' };

    for (const idx of OWNABLE_TILE_INDICES) {
      const check = canSellOnTile(state, botId, idx);
      if (check.ok) return { type: 'sell_house', tileIndex: idx };
    }
    const mortgageable = OWNABLE_TILE_INDICES.filter((idx) => canMortgageTile(state, botId, idx).ok)
      .sort((a, b) => (getTileSpec(a).price ?? 0) - (getTileSpec(b).price ?? 0));
    if (mortgageable.length > 0) {
      return { type: 'mortgage_property', tileIndex: mortgageable[0] };
    }
    return { type: 'declare_bankruptcy' };
  }

  if (state.phase === 'auction' && state.activeAuction?.currentBidderId === botId) {
    const auc = state.activeAuction;
    const maxWilling = evaluatePropertyDesirability(state, botId, auc.tileIndex, diff);
    const reserve = diff === 'hard' ? 900 : diff === 'medium' ? 600 : 300;
    const maxAffordable = Math.max(0, bot.cash - reserve);
    const ceiling = Math.min(maxWilling, maxAffordable);
    if (auc.minNextBid <= ceiling && auc.highestBidderId !== botId) {
      const headroom = ceiling - auc.minNextBid;
      const stepFactor = diff === 'hard' ? 0.45 : diff === 'medium' ? 0.35 : 0.25;
      const rawStep = Math.floor((headroom * stepFactor) / 50) * 50;
      const jump = headroom >= 50 ? Math.max(50, rawStep) : 0;
      const bid = Math.min(ceiling, auc.minNextBid + jump);
      return { type: 'auction_bid', amount: Math.max(auc.minNextBid, bid) };
    }
    return { type: 'auction_pass' };
  }

  if (state.phase === 'jail_entry_confirm' && state.pendingJailEntry?.playerId === botId) {
    const unowned = countUnownedProperties(state);
    const dangerLateGame = hasOpponentBuiltMonopoly(state, botId);
    if (bot.goojfCards.length > 0 && (unowned >= 6 || !dangerLateGame)) {
      return { type: 'confirm_jail_use_goojf' };
    }
    return { type: 'confirm_jail_enter' };
  }

  if (state.phase === 'tax_choice' && state.pendingTaxChoice?.playerId === botId) {
    const tc = state.pendingTaxChoice;
    return {
      type: 'choose_income_tax',
      taxChoice: tc.percentAmount < tc.fixedAmount ? 'percent' : 'fixed',
    };
  }

  const current = getCurrentPlayer(state);
  if (current.id !== botId) return null;

  if (state.phase === 'card_reveal') {
    return { type: 'acknowledge_card' };
  }

  if (state.phase === 'utility_card_roll') {
    return { type: 'roll_utility_dice' };
  }

  if (state.phase === 'jail_decision') {
    const unowned = countUnownedProperties(state);
    const dangerLateGame = hasOpponentBuiltMonopoly(state, botId);
    const shouldStayInJail = dangerLateGame && unowned < 6 && diff !== 'easy';
    if (shouldStayInJail) {
      return { type: 'roll_jail_doubles' };
    }
    if (bot.goojfCards.length > 0) return { type: 'use_jail_card' };
    if (unowned >= 6 && bot.cash >= 2000 && diff !== 'easy') {
      return { type: 'pay_jail_bail' };
    }
    return { type: 'roll_jail_doubles' };
  }

  if (state.phase === 'upgrade_decision') {
    const tileIdx = state.pendingUpgradeTileIndex;
    if (tileIdx !== null && tileIdx !== undefined) {
      const tile = getTileSpec(tileIdx);
      const prop = state.properties[tileIdx];
      const cost = tile.houseCost ?? 0;
      const reserve = diff === 'hard' ? 1200 : diff === 'medium' ? 1600 : 2000;
      const isToHotel = Boolean(prop && getPropertyLevel(prop) === 4);
      if (
        canVisitUpgradeTile(state, botId, tileIdx).ok &&
        (bot.cash - cost >= reserve || (isToHotel && bot.cash >= cost + 500))
      ) {
        return { type: 'upgrade_property', tileIndex: tileIdx };
      }
    }
    return { type: 'skip_upgrade' };
  }

  if (state.phase === 'buy_decision' && state.pendingBuyTileIndex !== null) {
    const tile = getTileSpec(state.pendingBuyTileIndex);
    const price = tile.price ?? 0;
    const reserve = diff === 'hard' ? 1000 : diff === 'medium' ? 500 : 200;
    if (bot.cash >= price + reserve) {
      return { type: 'buy_property' };
    }
    if (bot.cash >= price && diff === 'easy') {
      return { type: 'buy_property' };
    }
    return { type: 'decline_property' };
  }

  if (state.phase === 'pre_roll') {
    const buildCandidate = pickBotBuildTile(state, bot, diff);
    if (buildCandidate !== null) {
      return { type: 'build_house', tileIndex: buildCandidate };
    }
    const unmortCandidate = OWNABLE_TILE_INDICES.find((idx) => {
      const p = state.properties[idx];
      if (!p || p.ownerId !== botId || !p.mortgaged) return false;
      const cost = computeUnmortgageCost(idx);
      return bot.cash >= cost + 3000;
    });
    if (unmortCandidate !== undefined) {
      return { type: 'unmortgage_property', tileIndex: unmortCandidate };
    }
    return { type: 'roll_dice' };
  }

  if (state.phase === 'turn_end') {
    const buildCandidate = pickBotBuildTile(state, bot, diff);
    if (buildCandidate !== null) {
      return { type: 'build_house', tileIndex: buildCandidate };
    }
    return { type: 'end_turn' };
  }

  return null;
}

function pickBotBuildTile(
  state: MonopolyGameState,
  bot: { id: string; cash: number },
  diff: BotDifficulty,
): number | null {
  if (state.rules.visitUpgrade) return null;
  const cashBuffer = diff === 'hard' ? 1800 : diff === 'medium' ? 2200 : 3000;
  for (const group of COLOR_GROUP_ORDER) {
    if (!ownsFullColorGroup(state, bot.id, group)) continue;
    for (const idx of getGroupTileIndices(group)) {
      const prop = state.properties[idx];
      if (diff === 'hard' && getPropertyLevel(prop) === 4 && state.bankHousesRemaining <= 8) {
        continue;
      }
      const check = canBuildOnTile(state, bot.id, idx);
      const cost = getTileSpec(idx).houseCost ?? 0;
      if (check.ok && bot.cash >= cost + cashBuffer) {
        return idx;
      }
    }
  }
  return null;
}

export function getNeededActorIdForBotStep(state: MonopolyGameState): string | null {
  if (state.phase === 'game_over' || state.phase === 'lobby') return null;
  if (state.phase === 'jail_entry_confirm' && state.pendingJailEntry?.playerId) {
    const p = getPlayerById(state, state.pendingJailEntry.playerId);
    return p?.playerType === 'bot' ? p.id : null;
  }
  if (state.phase === 'tax_choice' && state.pendingTaxChoice?.playerId) {
    const p = getPlayerById(state, state.pendingTaxChoice.playerId);
    return p?.playerType === 'bot' ? p.id : null;
  }
  if (state.phase === 'card_reveal' && state.lastDrawnCard?.playerId) {
    const p = getPlayerById(state, state.lastDrawnCard.playerId);
    return p?.playerType === 'bot' ? p.id : null;
  }
  if (state.phase === 'auction' && state.activeAuction?.currentBidderId) {
    const bidder = getPlayerById(state, state.activeAuction.currentBidderId);
    return bidder?.playerType === 'bot' ? bidder.id : null;
  }
  if (state.phase === 'trade_pending' && state.activeTrade?.toPlayerId) {
    const target = getPlayerById(state, state.activeTrade.toPlayerId);
    return target?.playerType === 'bot' ? target.id : null;
  }
  if (state.phase === 'debt_resolution' && state.pendingDebt?.debtorId) {
    const debtor = getPlayerById(state, state.pendingDebt.debtorId);
    return debtor?.playerType === 'bot' ? debtor.id : null;
  }
  if (state.phase === 'mortgage_transfer' && state.pendingMortgageTransfers[0]) {
    const p = getPlayerById(state, state.pendingMortgageTransfers[0].playerId);
    return p?.playerType === 'bot' ? p.id : null;
  }
  const cur = getCurrentPlayer(state);
  return cur?.playerType === 'bot' ? cur.id : null;
}

// ---------------------------------------------------------------------------
// Procedural Luxury Web Audio SFX (shared lifecycle via arcadeAudio.ts)
// ---------------------------------------------------------------------------
export type SoundFxKind =
  | 'dice'
  | 'cash'
  | 'build'
  | 'card'
  | 'card_tile_glow'
  | 'card_roulette_tick'
  | 'card_positive'
  | 'card_negative'
  | 'jail_confirm_prompt'
  | 'vn_quick_win'
  | 'gavel'
  | 'jail'
  | 'win';

export function playMonopolySound(kind: SoundFxKind, muted: boolean, pitchProgress = 0): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const playTone = (
      freq: number,
      start: number,
      dur: number,
      type: OscillatorType,
      gainVal: number,
      endFreq?: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + dur);
      }
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    if (kind === 'dice') {
      playTone(190, now, 0.05, 'triangle', 0.14);
      playTone(260, now + 0.06, 0.05, 'triangle', 0.12);
      playTone(320, now + 0.12, 0.06, 'sine', 0.1);
    } else if (kind === 'cash') {
      playTone(880, now, 0.09, 'sine', 0.1);
      playTone(1318, now + 0.07, 0.14, 'sine', 0.11);
    } else if (kind === 'build') {
      playTone(140, now, 0.08, 'square', 0.09);
      playTone(220, now + 0.07, 0.09, 'triangle', 0.1);
    } else if (kind === 'card') {
      playTone(520, now, 0.08, 'sine', 0.08);
      playTone(680, now + 0.05, 0.1, 'sine', 0.08);
    } else if (kind === 'card_tile_glow') {
      playTone(587, now, 0.14, 'sine', 0.08);
      playTone(880, now + 0.08, 0.16, 'triangle', 0.09);
      playTone(1174, now + 0.16, 0.24, 'sine', 0.09);
    } else if (kind === 'card_roulette_tick') {
      const clamped = Math.max(0, Math.min(1, pitchProgress));
      const baseHz = 620 + clamped * 320;
      playTone(baseHz, now, 0.032, 'triangle', 0.095, baseHz * 0.72);
      playTone(baseHz * 1.5, now, 0.018, 'sine', 0.045);
    } else if (kind === 'card_positive') {
      playTone(523.25, now, 0.12, 'triangle', 0.1);
      playTone(659.25, now + 0.07, 0.14, 'triangle', 0.1);
      playTone(783.99, now + 0.14, 0.16, 'sine', 0.11);
      playTone(987.77, now + 0.21, 0.2, 'sine', 0.11);
      playTone(1174.66, now + 0.28, 0.34, 'sine', 0.12);
    } else if (kind === 'card_negative') {
      playTone(311.13, now, 0.18, 'sawtooth', 0.085, 293.66);
      playTone(261.63, now + 0.14, 0.2, 'sawtooth', 0.085, 233.08);
      playTone(220.0, now + 0.28, 0.32, 'sawtooth', 0.09, 174.61);
      playTone(82, now + 0.06, 0.44, 'triangle', 0.14, 42);
    } else if (kind === 'jail_confirm_prompt') {
      playTone(330, now, 0.12, 'triangle', 0.11);
      playTone(440, now + 0.13, 0.18, 'triangle', 0.11);
    } else if (kind === 'vn_quick_win') {
      playTone(523.25, now, 0.11, 'triangle', 0.12);
      playTone(659.25, now + 0.1, 0.11, 'triangle', 0.12);
      playTone(783.99, now + 0.2, 0.13, 'triangle', 0.12);
      playTone(1046.5, now + 0.32, 0.2, 'sine', 0.14);
      playTone(1318.5, now + 0.48, 0.38, 'sine', 0.14);
    } else if (kind === 'gavel') {
      playTone(160, now, 0.1, 'triangle', 0.16);
      playTone(130, now + 0.14, 0.12, 'triangle', 0.16);
    } else if (kind === 'jail') {
      playTone(220, now, 0.14, 'sawtooth', 0.08);
      playTone(165, now + 0.12, 0.18, 'sawtooth', 0.08);
    } else if (kind === 'win') {
      playTone(523, now, 0.12, 'triangle', 0.11);
      playTone(659, now + 0.11, 0.12, 'triangle', 0.11);
      playTone(784, now + 0.22, 0.15, 'triangle', 0.12);
      playTone(1046, now + 0.36, 0.28, 'sine', 0.13);
    }
  } catch {
    // Non-fatal audio synthesis errors
  }
}
