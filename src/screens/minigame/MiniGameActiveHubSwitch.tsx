import { memo } from '@lynx-js/react';

import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import type { ActiveHubGame } from './ArcadeGameCatalog';
import { BaucuaHubCard } from './BaucuaHubCard';
import { BaucuaLeaderboardSection } from './BaucuaLeaderboardSection';
import { BoardGameHubCard } from './BoardGameHubCard';
import { BoardGameLeaderboardSection } from './BoardGameLeaderboardSection';
import { BomberHubCard } from './BomberHubCard';
import { BomberLeaderboardSection } from './BomberLeaderboardSection';
import { GunnyHubCard } from './GunnyHubCard';
import { GunnyLeaderboardSection } from './GunnyLeaderboardSection';
import { KittensHubCard } from './KittensHubCard';
import { KittensLeaderboardSection } from './KittensLeaderboardSection';
import { LeaderboardSection } from './LeaderboardSection';
import { LudoHubCard } from './LudoHubCard';
import { LudoLeaderboardSection } from './LudoLeaderboardSection';
import { MiniGameHubCard } from './MiniGameHubCard';
import { SkygardenHubCard } from './SkygardenHubCard';
import { SkygardenLeaderboardSection } from './SkygardenLeaderboardSection';
import { UnoHubCard } from './UnoHubCard';
import { UnoLeaderboardSection } from './UnoLeaderboardSection';
import type { useBaucuaHubState } from './useBaucuaHubState';
import type { useBoardHubState } from './useBoardHubState';
import type { useBomberHubState } from './useBomberHubState';
import type { useGunnyHubState } from './useGunnyHubState';
import type { useKittensHubState } from './useKittensHubState';
import type { useLudoHubState } from './useLudoHubState';
import type { useMonopolyHubState } from './useMonopolyHubState';
import type { useSkygardenHubState } from './useSkygardenHubState';
import type { useUnoHubState } from './useUnoHubState';

export interface MiniGameActiveHubSwitchProps {
  selectedGame: ActiveHubGame;
  t: TranslateFn;
  locale: LanguageCode;
  selfPlayerId: string;
  selfDisplayName: string;
  selfIsGuest: boolean;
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

export const MiniGameActiveHubSwitch = memo(function MiniGameActiveHubSwitch({
  selectedGame,
  t,
  locale,
  selfPlayerId,
  selfDisplayName,
  selfIsGuest,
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
}: MiniGameActiveHubSwitchProps) {
  if (__MAIN_THREAD__) return null;

  const commonLbProps = { t, selfPlayerId, selfDisplayName, selfIsGuest };

  if (selectedGame === 'monopoly') {
    return (
      <>
        <MiniGameHubCard
          t={t}
          locale={locale}
          selectedToken={monopoly.selectedToken}
          onSelectToken={monopoly.setSelectedToken}
          playerCount={monopoly.playerCount}
          onSelectPlayerCount={monopoly.setPlayerCount}
          botDifficulty={monopoly.botDifficulty}
          onSelectDifficulty={monopoly.setBotDifficulty}
          ruleMode={monopoly.ruleMode}
          onSelectRuleMode={monopoly.setRuleMode}
          rules={monopoly.activeRules}
          onApplyPreset={monopoly.handleApplyRulePreset}
          onToggleRuleFlag={monopoly.handleToggleRuleFlag}
          onSelectTurnLimit={monopoly.handleSelectTurnLimit}
          launching={monopoly.launching}
          onPlaySoloAi={() => {
            void monopoly.handlePlaySoloAi();
          }}
          onOpenCreateRoom={() => {
            monopoly.setLobbyMode('create');
            monopoly.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            monopoly.setLobbyMode('join');
            monopoly.setLobbyOpen(true);
          }}
        />
        <LeaderboardSection
          {...commonLbProps}
          entries={monopoly.lbEntries}
          myEntry={monopoly.lbMyEntry}
          localStats={monopoly.localStats}
          total={monopoly.lbTotal}
          filter={monopoly.lbFilter}
          onChangeFilter={monopoly.setLbFilter}
          modeFilter={monopoly.lbMode}
          onChangeModeFilter={monopoly.setLbMode}
          ruleMode={monopoly.lbRuleMode}
          onChangeRuleMode={monopoly.setLbRuleMode}
          sort={monopoly.lbSort}
          onChangeSort={monopoly.setLbSort}
          searchQuery={monopoly.lbSearch}
          onSubmitSearch={monopoly.setLbSearch}
          history={monopoly.history}
          historyLoading={monopoly.historyLoading}
          loading={monopoly.lbLoading}
          loadingMore={monopoly.lbLoadingMore}
          error={monopoly.lbError}
          onRefresh={() => void monopoly.fetchLeaderboard()}
          onLoadMore={() => void monopoly.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (selectedGame === 'gunny') {
    return (
      <>
        <GunnyHubCard
          t={t}
          locale={locale}
          mode={gunny.mode}
          onSelectMode={gunny.setMode}
          weaponId={gunny.weaponId}
          onSelectWeapon={gunny.setWeaponId}
          avatarId={gunny.avatarId}
          onSelectAvatar={gunny.setAvatarId}
          mapId={gunny.mapId}
          onSelectMap={gunny.setMapId}
          bossId={gunny.bossId}
          onSelectBoss={gunny.setBossId}
          teamSize={gunny.teamSize}
          onSelectTeamSize={gunny.setTeamSize}
          pvpFormat={gunny.pvpFormat}
          pvpMaxPlayers={gunny.pvpMaxPlayers}
          onSelectPvpPreset={gunny.selectPvpPreset}
          pveSquadSize={gunny.pveSquadSize}
          onSelectPveSquadSize={gunny.setPveSquadSize}
          pveMode={gunny.pveMode}
          onSelectPveMode={gunny.setPveMode}
          bossRushCount={gunny.bossRushCount}
          onSelectBossRushCount={gunny.setBossRushCount}
          botDifficulty={gunny.botDifficulty}
          onSelectDifficulty={gunny.setBotDifficulty}
          launching={gunny.launching}
          onLaunchBattle={() => {
            void gunny.handleLaunchBattle();
          }}
          onOpenCreateRoom={() => {
            gunny.setLobbyMode('create');
            gunny.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            gunny.setLobbyMode('join');
            gunny.setLobbyOpen(true);
          }}
        />
        <GunnyLeaderboardSection
          {...commonLbProps}
          entries={gunny.lbEntries}
          myEntry={gunny.lbMyEntry}
          localStats={gunny.localStats}
          total={gunny.lbTotal}
          filter={gunny.lbFilter}
          onChangeFilter={gunny.setLbFilter}
          modeFilter={gunny.lbMode}
          onChangeModeFilter={gunny.setLbMode}
          sort={gunny.lbSort}
          onChangeSort={gunny.setLbSort}
          searchQuery={gunny.lbSearch}
          onSubmitSearch={gunny.setLbSearch}
          history={gunny.history}
          historyLoading={gunny.historyLoading}
          loading={gunny.lbLoading}
          loadingMore={gunny.lbLoadingMore}
          error={gunny.lbError}
          onRefresh={() => void gunny.fetchLeaderboard()}
          onLoadMore={() => void gunny.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (selectedGame === 'uno') {
    return (
      <>
        <UnoHubCard
          t={t}
          locale={locale}
          mode={uno.mode}
          onSelectMode={uno.setMode}
          rules={uno.rules}
          onTogglePartyRule={uno.togglePartyRule}
          maxPlayers={uno.maxPlayers}
          onSelectMaxPlayers={uno.setMaxPlayers}
          targetScore={uno.targetScore}
          onSelectTargetScore={uno.setTargetScore}
          aiDifficulty={uno.aiDifficulty}
          onSelectDifficulty={uno.setAiDifficulty}
          avatarId={uno.avatarId}
          onSelectAvatar={uno.setAvatarId}
          tableTheme={uno.tableTheme}
          onSelectTableTheme={uno.setTableTheme}
          launching={uno.launching}
          onPlaySoloAi={() => {
            void uno.handlePlaySoloAi();
          }}
          onOpenCreateRoom={() => {
            uno.setLobbyMode('create');
            uno.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            uno.setLobbyMode('join');
            uno.setLobbyOpen(true);
          }}
        />
        <UnoLeaderboardSection
          {...commonLbProps}
          entries={uno.lbEntries}
          myEntry={uno.lbMyEntry}
          localStats={uno.localStats}
          total={uno.lbTotal}
          history={uno.history}
          historyLoading={uno.historyLoading}
          playerFilter={uno.lbFilter}
          onChangePlayerFilter={uno.setLbFilter}
          modeFilter={uno.lbMode}
          onChangeModeFilter={uno.setLbMode}
          sort={uno.lbSort}
          onChangeSort={uno.setLbSort}
          searchQuery={uno.lbSearch}
          onSubmitSearch={uno.setLbSearch}
          loading={uno.lbLoading}
          loadingMore={uno.lbLoadingMore}
          error={uno.lbError}
          onRefresh={() => void uno.fetchLeaderboardAndHistory()}
          onLoadMore={() => void uno.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (selectedGame === 'kittens') {
    return (
      <>
        <KittensHubCard
          t={t}
          locale={locale}
          mode={kittens.mode}
          onSelectMode={kittens.setMode}
          maxPlayers={kittens.maxPlayers}
          onSelectMaxPlayers={kittens.setMaxPlayers}
          turnTimeoutSec={kittens.turnTimeoutSec}
          onSelectTurnTimeout={kittens.setTurnTimeoutSec}
          aiDifficulty={kittens.aiDifficulty}
          onSelectDifficulty={kittens.setAiDifficulty}
          avatarId={kittens.avatarId}
          onSelectAvatar={kittens.setAvatarId}
          tableTheme={kittens.tableTheme}
          onSelectTableTheme={kittens.setTableTheme}
          launching={kittens.launching}
          onPlaySoloAi={() => {
            void kittens.handlePlaySoloAi();
          }}
          onOpenCreateRoom={() => {
            kittens.setLobbyMode('create');
            kittens.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            kittens.setLobbyMode('join');
            kittens.setLobbyOpen(true);
          }}
        />
        <KittensLeaderboardSection
          {...commonLbProps}
          entries={kittens.lbEntries}
          myEntry={kittens.lbMyEntry}
          localStats={kittens.localStats}
          total={kittens.lbTotal}
          history={kittens.history}
          historyLoading={kittens.historyLoading}
          playerFilter={kittens.lbFilter}
          onChangePlayerFilter={kittens.setLbFilter}
          modeFilter={kittens.lbMode}
          onChangeModeFilter={kittens.setLbMode}
          sort={kittens.lbSort}
          onChangeSort={kittens.setLbSort}
          searchQuery={kittens.lbSearch}
          onSubmitSearch={kittens.setLbSearch}
          loading={kittens.lbLoading}
          loadingMore={kittens.lbLoadingMore}
          error={kittens.lbError}
          onRefresh={() => void kittens.fetchLeaderboardAndHistory()}
          onLoadMore={() => void kittens.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (selectedGame === 'bomber') {
    return (
      <>
        <BomberHubCard
          t={t}
          locale={locale}
          mode={bomber.mode}
          onSelectMode={bomber.setMode}
          stage={bomber.stage}
          onSelectStage={bomber.setStage}
          campaignBestStage={bomber.localStats.campaignBestStage}
          freeStageMode={bomber.freeStageMode}
          onToggleFreeStageMode={() => bomber.setFreeStageMode((prev) => !prev)}
          secretStageUnlocked={bomber.secretStageUnlocked}
          onTapHeroBadge={bomber.handleTapHeroBadge}
          mapId={bomber.mapId}
          onSelectMap={bomber.setMapId}
          characterId={bomber.characterId}
          onSelectCharacter={bomber.setCharacterId}
          maxPlayers={bomber.maxPlayers}
          onSelectMaxPlayers={bomber.setMaxPlayers}
          aiDifficulty={bomber.aiDifficulty}
          onSelectDifficulty={bomber.setAiDifficulty}
          unlockedEggs={bomber.unlockedEggs}
          launching={bomber.launching}
          onLaunchGame={() => {
            void bomber.handleLaunchGame();
          }}
          onOpenCreateRoom={() => {
            bomber.setLobbyMode('create');
            bomber.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            bomber.setLobbyMode('join');
            bomber.setLobbyOpen(true);
          }}
        />
        <BomberLeaderboardSection
          {...commonLbProps}
          entries={bomber.lbEntries}
          myEntry={bomber.lbMyEntry}
          localStats={bomber.localStats}
          total={bomber.lbTotal}
          history={bomber.history}
          historyLoading={bomber.historyLoading}
          playerFilter={bomber.lbFilter}
          onChangePlayerFilter={bomber.setLbFilter}
          modeFilter={bomber.lbMode}
          onChangeModeFilter={bomber.setLbMode}
          sort={bomber.lbSort}
          onChangeSort={bomber.setLbSort}
          searchQuery={bomber.lbSearch}
          onSubmitSearch={bomber.setLbSearch}
          loading={bomber.lbLoading}
          loadingMore={bomber.lbLoadingMore}
          error={bomber.lbError}
          onRefresh={() => void bomber.fetchLeaderboardAndHistory()}
          onLoadMore={() => void bomber.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (selectedGame === 'ludo') {
    return (
      <>
        <LudoHubCard
          t={t}
          locale={locale}
          mode={ludo.mode}
          onSelectMode={ludo.setMode}
          boardTheme={ludo.boardTheme}
          onSelectBoardTheme={ludo.setBoardTheme}
          cameraMode={ludo.cameraMode}
          onSelectCameraMode={ludo.setCameraMode}
          maxPlayers={ludo.maxPlayers}
          onSelectMaxPlayers={ludo.setMaxPlayers}
          aiDifficulty={ludo.aiDifficulty}
          onSelectDifficulty={ludo.setAiDifficulty}
          launching={ludo.launching}
          onPlaySoloAi={() => void ludo.handlePlaySoloAi()}
          onOpenCreateRoom={() => {
            ludo.setLobbyMode('create');
            ludo.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            ludo.setLobbyMode('join');
            ludo.setLobbyOpen(true);
          }}
        />
        <LudoLeaderboardSection
          {...commonLbProps}
          entries={ludo.lbEntries}
          myEntry={ludo.lbMyEntry}
          localStats={ludo.localStats}
          total={ludo.lbTotal}
          history={ludo.history}
          historyLoading={ludo.historyLoading}
          playerFilter={ludo.lbFilter}
          onChangePlayerFilter={ludo.setLbFilter}
          modeFilter={ludo.lbMode}
          onChangeModeFilter={ludo.setLbMode}
          sort={ludo.lbSort}
          onChangeSort={ludo.setLbSort}
          searchQuery={ludo.lbSearch}
          onSubmitSearch={ludo.setLbSearch}
          loading={ludo.lbLoading}
          loadingMore={ludo.lbLoadingMore}
          error={ludo.lbError}
          onRefresh={() => void ludo.fetchLeaderboardAndHistory()}
          onLoadMore={() => void ludo.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (selectedGame === 'baucua') {
    return (
      <>
        <BaucuaHubCard
          t={t}
          locale={locale}
          mode={baucua.mode}
          onSelectMode={baucua.setMode}
          maxPlayers={baucua.maxPlayers}
          onSelectMaxPlayers={baucua.setMaxPlayers}
          aiDifficulty={baucua.aiDifficulty}
          onSelectDifficulty={baucua.setAiDifficulty}
          launching={baucua.launching}
          onPlaySoloAi={() => void baucua.handlePlaySoloAi()}
          onOpenCreateRoom={() => {
            baucua.setLobbyMode('create');
            baucua.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            baucua.setLobbyMode('join');
            baucua.setLobbyOpen(true);
          }}
        />
        <BaucuaLeaderboardSection
          {...commonLbProps}
          entries={baucua.lbEntries}
          myEntry={baucua.lbMyEntry}
          localStats={baucua.localStats}
          total={baucua.lbTotal}
          history={baucua.history}
          historyLoading={baucua.historyLoading}
          playerFilter={baucua.lbFilter}
          onChangePlayerFilter={baucua.setLbFilter}
          modeFilter={baucua.lbMode}
          onChangeModeFilter={baucua.setLbMode}
          sort={baucua.lbSort}
          onChangeSort={baucua.setLbSort}
          searchQuery={baucua.lbSearch}
          onSubmitSearch={baucua.setLbSearch}
          loading={baucua.lbLoading}
          loadingMore={baucua.lbLoadingMore}
          error={baucua.lbError}
          onRefresh={() => void baucua.fetchLeaderboardAndHistory()}
          onLoadMore={() => void baucua.loadMoreLeaderboard()}
        />
      </>
    );
  }

  if (
    selectedGame === 'chess' ||
    selectedGame === 'xiangqi' ||
    selectedGame === 'domino' ||
    selectedGame === 'go'
  ) {
    const board =
      selectedGame === 'chess'
        ? chess
        : selectedGame === 'xiangqi'
          ? xiangqi
          : selectedGame === 'domino'
            ? domino
            : go;
    return (
      <>
        <BoardGameHubCard
          game={selectedGame}
          t={t}
          locale={locale}
          mode={board.mode}
          onSelectMode={board.setMode}
          boardTheme={board.boardTheme}
          onSelectTheme={board.setBoardTheme}
          aiDifficulty={board.aiDifficulty}
          onSelectDifficulty={board.setAiDifficulty}
          maxPlayers={board.maxPlayers}
          onSelectMaxPlayers={board.setMaxPlayers}
          targetScore={board.targetScore}
          onSelectTargetScore={board.setTargetScore}
          launching={board.launching}
          onPlaySoloAi={() => void board.handlePlaySoloAi()}
          onOpenCreateRoom={() => {
            board.setLobbyMode('create');
            board.setLobbyOpen(true);
          }}
          onOpenJoinRoom={() => {
            board.setLobbyMode('join');
            board.setLobbyOpen(true);
          }}
        />
        <BoardGameLeaderboardSection
          {...commonLbProps}
          game={selectedGame}
          entries={board.lbEntries}
          myEntry={board.lbMyEntry}
          localStats={board.localStats}
          total={board.lbTotal}
          history={board.history}
          historyLoading={board.historyLoading}
          playerFilter={board.lbFilter}
          onChangePlayerFilter={board.setLbFilter}
          modeFilter={board.lbMode}
          onChangeModeFilter={board.setLbMode}
          sort={board.lbSort}
          onChangeSort={board.setLbSort}
          searchQuery={board.lbSearch}
          onSubmitSearch={board.setLbSearch}
          loading={board.lbLoading}
          loadingMore={board.lbLoadingMore}
          error={board.lbError}
          onRefresh={() => void board.fetchLeaderboardAndHistory()}
          onLoadMore={() => void board.loadMoreLeaderboard()}
        />
      </>
    );
  }

  return (
    <>
      <SkygardenHubCard
        t={t}
        locale={locale}
        mode={skygarden.mode}
        onSelectMode={skygarden.setMode}
        maxPlayers={skygarden.maxPlayers}
        onSelectMaxPlayers={skygarden.setMaxPlayers}
        aiDifficulty={skygarden.aiDifficulty}
        onSelectDifficulty={skygarden.setAiDifficulty}
        launching={skygarden.launching}
        onPlaySoloAi={() => void skygarden.handlePlaySoloAi()}
        onOpenCreateRoom={() => {
          skygarden.setLobbyMode('create');
          skygarden.setLobbyOpen(true);
        }}
        onOpenJoinRoom={() => {
          skygarden.setLobbyMode('join');
          skygarden.setLobbyOpen(true);
        }}
      />
      <SkygardenLeaderboardSection
        {...commonLbProps}
        entries={skygarden.lbEntries}
        myEntry={skygarden.lbMyEntry}
        localStats={skygarden.localStats}
        total={skygarden.lbTotal}
        history={skygarden.history}
        historyLoading={skygarden.historyLoading}
        playerFilter={skygarden.lbFilter}
        onChangePlayerFilter={skygarden.setLbFilter}
        modeFilter={skygarden.lbMode}
        onChangeModeFilter={skygarden.setLbMode}
        sort={skygarden.lbSort}
        onChangeSort={skygarden.setLbSort}
        searchQuery={skygarden.lbSearch}
        onSubmitSearch={skygarden.setLbSearch}
        loading={skygarden.lbLoading}
        loadingMore={skygarden.lbLoadingMore}
        error={skygarden.lbError}
        onRefresh={() => void skygarden.fetchLeaderboardAndHistory()}
        onLoadMore={() => void skygarden.loadMoreLeaderboard()}
      />
    </>
  );
});
