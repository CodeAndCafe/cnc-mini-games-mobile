import { memo } from '@lynx-js/react';

import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { BaucuaLobbySheet } from './BaucuaLobbySheet';
import { BomberLobbySheet } from './BomberLobbySheet';
import { GunnyLobbySheet } from './GunnyLobbySheet';
import { KittensLobbySheet } from './KittensLobbySheet';
import { LudoLobbySheet } from './LudoLobbySheet';
import { RoomLobbySheet } from './RoomLobbySheet';
import { UnoLobbySheet } from './UnoLobbySheet';
import type { useBaucuaHubState } from './useBaucuaHubState';
import type { useBomberHubState } from './useBomberHubState';
import type { useGunnyHubState } from './useGunnyHubState';
import type { useKittensHubState } from './useKittensHubState';
import type { useLudoHubState } from './useLudoHubState';
import type { useMonopolyHubState } from './useMonopolyHubState';
import type { useUnoHubState } from './useUnoHubState';

export interface MiniGameLobbySheetsProps {
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  onCopyCode: (code: string) => Promise<boolean>;
  monopoly: ReturnType<typeof useMonopolyHubState>;
  gunny: ReturnType<typeof useGunnyHubState>;
  uno: ReturnType<typeof useUnoHubState>;
  kittens: ReturnType<typeof useKittensHubState>;
  bomber: ReturnType<typeof useBomberHubState>;
  ludo: ReturnType<typeof useLudoHubState>;
  baucua: ReturnType<typeof useBaucuaHubState>;
}

export const MiniGameLobbySheets = memo(function MiniGameLobbySheets({
  t,
  locale,
  authToken,
  guestToken,
  selfPlayerId,
  onCopyCode,
  monopoly,
  gunny,
  uno,
  kittens,
  bomber,
  ludo,
  baucua,
}: MiniGameLobbySheetsProps) {
  if (__MAIN_THREAD__) return null;

  const common = { t, locale, authToken, guestToken, selfPlayerId, onCopyCode };

  return (
    <>
      <RoomLobbySheet
        open={monopoly.lobbyOpen}
        initialMode={monopoly.lobbyMode}
        t={t}
        authToken={authToken}
        guestToken={guestToken}
        selfPlayerId={selfPlayerId}
        selectedToken={monopoly.selectedToken}
        maxPlayers={monopoly.playerCount}
        botDifficulty={monopoly.botDifficulty}
        ruleMode={monopoly.ruleMode}
        rules={monopoly.activeRules}
        onApplyPreset={monopoly.handleApplyRulePreset}
        onCopyCode={onCopyCode}
        onLaunchOnlineRoom={(room) => void monopoly.handleLaunchOnlineRoom(room)}
        onClose={() => monopoly.setLobbyOpen(false)}
      />

      <GunnyLobbySheet
        {...common}
        open={gunny.lobbyOpen}
        initialMode={gunny.lobbyMode}
        gameMode={gunny.mode}
        mapId={gunny.mapId}
        bossId={gunny.bossId}
        weaponId={gunny.weaponId}
        avatarId={gunny.avatarId}
        teamSize={gunny.teamSize}
        pvpFormat={gunny.pvpFormat}
        pvpMaxPlayers={gunny.pvpMaxPlayers}
        pveSquadSize={gunny.pveSquadSize}
        pveMode={gunny.pveMode}
        bossRushCount={gunny.bossRushCount}
        botDifficulty={gunny.botDifficulty}
        onLaunchOnlineRoom={(room) => void gunny.handleLaunchOnlineRoom(room)}
        onClose={() => gunny.setLobbyOpen(false)}
      />

      <UnoLobbySheet
        {...common}
        open={uno.lobbyOpen}
        initialMode={uno.lobbyMode}
        mode={uno.mode}
        rules={uno.rules}
        maxPlayers={uno.maxPlayers}
        targetScore={uno.targetScore}
        turnTimeoutSec={uno.turnTimeoutSec}
        aiDifficulty={uno.aiDifficulty}
        tableTheme={uno.tableTheme}
        avatarId={uno.avatarId}
        onLaunchOnlineRoom={(room) => void uno.handleLaunchOnlineRoom(room)}
        onClose={() => uno.setLobbyOpen(false)}
      />

      <KittensLobbySheet
        {...common}
        open={kittens.lobbyOpen}
        initialMode={kittens.lobbyMode}
        mode={kittens.mode}
        maxPlayers={kittens.maxPlayers}
        turnTimeoutSec={kittens.turnTimeoutSec}
        aiDifficulty={kittens.aiDifficulty}
        tableTheme={kittens.tableTheme}
        avatarId={kittens.avatarId}
        onLaunchOnlineRoom={(room) => void kittens.handleLaunchOnlineRoom(room)}
        onClose={() => kittens.setLobbyOpen(false)}
      />

      <BomberLobbySheet
        {...common}
        open={bomber.lobbyOpen}
        initialMode={bomber.lobbyMode}
        mapId={bomber.mapId}
        characterId={bomber.characterId}
        maxPlayers={bomber.maxPlayers}
        aiDifficulty={bomber.aiDifficulty}
        onLaunchOnlineRoom={(room) => void bomber.handleLaunchOnlineRoom(room)}
        onClose={() => bomber.setLobbyOpen(false)}
      />

      <LudoLobbySheet
        {...common}
        open={ludo.lobbyOpen}
        initialMode={ludo.lobbyMode}
        mode={ludo.mode}
        boardTheme={ludo.boardTheme}
        maxPlayers={ludo.maxPlayers}
        aiDifficulty={ludo.aiDifficulty}
        onLaunchOnlineRoom={(room) => void ludo.handleLaunchOnlineRoom(room)}
        onClose={() => ludo.setLobbyOpen(false)}
      />

      <BaucuaLobbySheet
        {...common}
        open={baucua.lobbyOpen}
        initialMode={baucua.lobbyMode}
        mode={baucua.mode}
        maxPlayers={baucua.maxPlayers}
        aiDifficulty={baucua.aiDifficulty}
        onLaunchOnlineRoom={(room) => void baucua.handleLaunchOnlineRoom(room)}
        onClose={() => baucua.setLobbyOpen(false)}
      />
    </>
  );
});
