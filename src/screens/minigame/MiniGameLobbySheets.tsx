import { memo } from '@lynx-js/react';

import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { BaucuaLobbySheet } from './BaucuaLobbySheet';
import { BoardGameLobbySheet } from './BoardGameLobbySheet';
import { BomberLobbySheet } from './BomberLobbySheet';
import { GunnyLobbySheet } from './GunnyLobbySheet';
import { KittensLobbySheet } from './KittensLobbySheet';
import { LudoLobbySheet } from './LudoLobbySheet';
import { RoomLobbySheet } from './RoomLobbySheet';
import { SkygardenLobbySheet } from './SkygardenLobbySheet';
import { UnoLobbySheet } from './UnoLobbySheet';
import type { PendingRejoinRoom } from './useArcadeLobbySummary';
import type { useBaucuaHubState } from './useBaucuaHubState';
import type { useBoardHubState } from './useBoardHubState';
import type { useBomberHubState } from './useBomberHubState';
import type { useGunnyHubState } from './useGunnyHubState';
import type { useKittensHubState } from './useKittensHubState';
import type { useLudoHubState } from './useLudoHubState';
import type { useMonopolyHubState } from './useMonopolyHubState';
import type { useSkygardenHubState } from './useSkygardenHubState';
import type { useUnoHubState } from './useUnoHubState';

export interface MiniGameLobbySheetsProps {
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  onCopyCode: (code: string) => Promise<boolean>;
  pendingRejoin?: PendingRejoinRoom | null;
  onClearPendingRejoin?: () => void;
  monopoly: ReturnType<typeof useMonopolyHubState>;
  gunny: ReturnType<typeof useGunnyHubState>;
  uno: ReturnType<typeof useUnoHubState>;
  kittens: ReturnType<typeof useKittensHubState>;
  bomber: ReturnType<typeof useBomberHubState>;
  ludo: ReturnType<typeof useLudoHubState>;
  baucua: ReturnType<typeof useBaucuaHubState>;
  skygarden: ReturnType<typeof useSkygardenHubState>;
  chess: ReturnType<typeof useBoardHubState>;
  xiangqi: ReturnType<typeof useBoardHubState>;
  domino: ReturnType<typeof useBoardHubState>;
  go: ReturnType<typeof useBoardHubState>;
}

export const MiniGameLobbySheets = memo(function MiniGameLobbySheets({
  t,
  locale,
  authToken,
  guestToken,
  selfPlayerId,
  onCopyCode,
  pendingRejoin = null,
  onClearPendingRejoin,
  monopoly,
  gunny,
  uno,
  kittens,
  bomber,
  ludo,
  baucua,
  skygarden,
  chess,
  xiangqi,
  domino,
  go,
}: MiniGameLobbySheetsProps) {
  if (__MAIN_THREAD__) return null;

  const common = { t, locale, authToken, guestToken, selfPlayerId, onCopyCode };

  return (
    <>
      <RoomLobbySheet
        open={monopoly.lobbyOpen}
        initialMode={monopoly.lobbyMode}
        initialRoom={pendingRejoin?.game === 'monopoly' ? pendingRejoin.room : null}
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
        onToggleRuleFlag={monopoly.handleToggleRuleFlag}
        onCopyCode={onCopyCode}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void monopoly.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          monopoly.setLobbyOpen(false);
        }}
      />

      <GunnyLobbySheet
        {...common}
        open={gunny.lobbyOpen}
        initialMode={gunny.lobbyMode}
        initialRoom={pendingRejoin?.game === 'gunny' ? pendingRejoin.room : null}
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
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void gunny.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          gunny.setLobbyOpen(false);
        }}
      />

      <UnoLobbySheet
        {...common}
        open={uno.lobbyOpen}
        initialMode={uno.lobbyMode}
        initialRoom={pendingRejoin?.game === 'uno' ? pendingRejoin.room : null}
        mode={uno.mode}
        rules={uno.rules}
        maxPlayers={uno.maxPlayers}
        targetScore={uno.targetScore}
        turnTimeoutSec={uno.turnTimeoutSec}
        aiDifficulty={uno.aiDifficulty}
        tableTheme={uno.tableTheme}
        avatarId={uno.avatarId}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void uno.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          uno.setLobbyOpen(false);
        }}
      />

      <KittensLobbySheet
        {...common}
        open={kittens.lobbyOpen}
        initialMode={kittens.lobbyMode}
        initialRoom={pendingRejoin?.game === 'kittens' ? pendingRejoin.room : null}
        mode={kittens.mode}
        maxPlayers={kittens.maxPlayers}
        turnTimeoutSec={kittens.turnTimeoutSec}
        aiDifficulty={kittens.aiDifficulty}
        tableTheme={kittens.tableTheme}
        avatarId={kittens.avatarId}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void kittens.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          kittens.setLobbyOpen(false);
        }}
      />

      <BomberLobbySheet
        {...common}
        open={bomber.lobbyOpen}
        initialMode={bomber.lobbyMode}
        initialRoom={pendingRejoin?.game === 'bomber' ? pendingRejoin.room : null}
        mapId={bomber.mapId}
        characterId={bomber.characterId}
        maxPlayers={bomber.maxPlayers}
        aiDifficulty={bomber.aiDifficulty}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void bomber.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          bomber.setLobbyOpen(false);
        }}
      />

      <LudoLobbySheet
        {...common}
        open={ludo.lobbyOpen}
        initialMode={ludo.lobbyMode}
        initialRoom={pendingRejoin?.game === 'ludo' ? pendingRejoin.room : null}
        mode={ludo.mode}
        boardTheme={ludo.boardTheme}
        maxPlayers={ludo.maxPlayers}
        aiDifficulty={ludo.aiDifficulty}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void ludo.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          ludo.setLobbyOpen(false);
        }}
      />

      <BaucuaLobbySheet
        {...common}
        open={baucua.lobbyOpen}
        initialMode={baucua.lobbyMode}
        initialRoom={pendingRejoin?.game === 'baucua' ? pendingRejoin.room : null}
        mode={baucua.mode}
        maxPlayers={baucua.maxPlayers}
        aiDifficulty={baucua.aiDifficulty}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void baucua.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          baucua.setLobbyOpen(false);
        }}
      />

      <SkygardenLobbySheet
        {...common}
        open={skygarden.lobbyOpen}
        initialMode={skygarden.lobbyMode}
        initialRoom={pendingRejoin?.game === 'skygarden' ? pendingRejoin.room : null}
        mode={skygarden.mode}
        maxPlayers={skygarden.maxPlayers}
        aiDifficulty={skygarden.aiDifficulty}
        onLaunchOnlineRoom={(room) => {
          onClearPendingRejoin?.();
          void skygarden.handleLaunchOnlineRoom(room);
        }}
        onClose={() => {
          onClearPendingRejoin?.();
          skygarden.setLobbyOpen(false);
        }}
      />

      {([chess, xiangqi, domino, go] as const).map((board) => (
        <BoardGameLobbySheet
          key={`bd-sheet-${board.game}`}
          {...common}
          game={board.game}
          open={board.lobbyOpen}
          initialMode={board.lobbyMode}
          initialRoom={pendingRejoin?.game === board.game ? pendingRejoin.room : null}
          mode={board.mode}
          boardTheme={board.boardTheme}
          maxPlayers={board.maxPlayers}
          aiDifficulty={board.aiDifficulty}
          targetScore={board.targetScore}
          onLaunchOnlineRoom={(room) => {
            onClearPendingRejoin?.();
            void board.handleLaunchOnlineRoom(room);
          }}
          onClose={() => {
            onClearPendingRejoin?.();
            board.setLobbyOpen(false);
          }}
        />
      ))}
    </>
  );
});
