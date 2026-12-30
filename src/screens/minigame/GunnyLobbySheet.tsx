import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

import {
  GUNNY_BOSS_OPTIONS,
  GUNNY_MAP_OPTIONS,
  GUNNY_PVE_MODE_OPTIONS,
  GUNNY_TEAM_COLORS,
  GUNNY_WEAPON_OPTIONS,
  createGunnyRoom,
  getGunnyRoom,
  joinGunnyRoom,
  leaveGunnyRoom,
  listGunnyRooms,
  startGunnyRoom,
  updateGunnyLoadout,
  type GunnyAvatarId,
  type GunnyBossId,
  type GunnyBotDifficulty,
  type GunnyGameMode,
  type GunnyMapId,
  type GunnyPveMode,
  type GunnyPvpFormat,
  type GunnyRoomSummary,
  type GunnyWeaponId,
} from '../../api/gunnyMinigame';
import {
  getLobbyErrorKind,
  kickGameRoomPlayer,
  quickJoinGameRoom,
  toggleGameRoomReady,
  updateGunnyRoomConfig,
} from '../../api/minigameLobbyShared';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import {
  LobbyCreateMetaFields,
  LobbyHostConfigBar,
  LobbyPlayerRoster,
  LobbyQuickJoinSection,
  LobbyWaitingHeader,
  getDefaultDifficultyOptions,
  resolveLobbyErrorMessage,
  type LobbyHostConfigPatch,
  type UnifiedChipOption,
  type UnifiedRosterPlayer,
} from './UnifiedLobbyControls';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type GunnyLobbySheetMode = 'create' | 'join';

const GUNNY_SEAT_OPTIONS: readonly number[] = [2, 3, 4];

export interface GunnyLobbySheetProps {
  open: boolean;
  initialMode: GunnyLobbySheetMode;
  initialRoom?: GunnyRoomSummary | null;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  gameMode: GunnyGameMode;
  mapId: GunnyMapId;
  bossId: GunnyBossId;
  weaponId: GunnyWeaponId;
  avatarId: GunnyAvatarId;
  teamSize: 1 | 2;
  pvpFormat?: GunnyPvpFormat;
  pvpMaxPlayers?: 2 | 3 | 4;
  pveSquadSize?: 1 | 2 | 3 | 4;
  pveMode?: GunnyPveMode;
  bossRushCount?: 3 | 5;
  botDifficulty: GunnyBotDifficulty;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: GunnyRoomSummary) => void;
  onClose: () => void;
}

function getWeaponName(weaponId: GunnyWeaponId, _locale: LanguageCode): string {
  const w = GUNNY_WEAPON_OPTIONS.find((item) => item.id === weaponId);
  return w ? w.nameVi : weaponId;
}

function getMapName(mapId: GunnyMapId, _locale: LanguageCode): string {
  const m = GUNNY_MAP_OPTIONS.find((item) => item.id === mapId);
  return m ? m.nameVi : mapId;
}

function getRoomModeBadge(room: Pick<GunnyRoomSummary, 'mode' | 'pvpFormat' | 'pveMode' | 'maxPlayers'>): string {
  if (room.mode === 'boss_raid') {
    const pve = GUNNY_PVE_MODE_OPTIONS.find((m) => m.id === (room.pveMode ?? 'campaign'));
    return `Boss ${pve?.nameVi ?? 'Chiến Dịch'} (${room.maxPlayers}P)`;
  }
  if (room.pvpFormat === 'ffa') {
    return `${room.maxPlayers}P FFA`;
  }
  return room.maxPlayers >= 4 ? '2v2' : '1v1';
}

function getTeamColor(team: number): string {
  if (team === 2) return GUNNY_TEAM_COLORS[2];
  if (team === 3) return GUNNY_TEAM_COLORS[3];
  if (team === 4) return GUNNY_TEAM_COLORS[4];
  return GUNNY_TEAM_COLORS[1];
}

export const GunnyLobbySheet = memo(function GunnyLobbySheet({
  open,
  initialMode,
  initialRoom = null,
  t,
  locale,
  authToken,
  guestToken,
  selfPlayerId,
  gameMode,
  mapId,
  bossId,
  weaponId,
  avatarId,
  teamSize,
  pvpFormat = 'teams',
  pvpMaxPlayers = teamSize === 2 ? 4 : 2,
  pveSquadSize = 2,
  pveMode = 'campaign',
  bossRushCount = 3,
  botDifficulty,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: GunnyLobbySheetProps) {
  if (__MAIN_THREAD__) return null;

  const initialOnlineMode: 'online_pvp' | 'boss_raid' =
    gameMode === 'boss_raid' ? 'boss_raid' : 'online_pvp';
  const [draftMode, setDraftMode] = useState<'online_pvp' | 'boss_raid'>(initialOnlineMode);
  const [draftMaxPlayers, setDraftMaxPlayers] = useState<number>(
    initialOnlineMode === 'boss_raid' ? Math.max(2, pveSquadSize) : pvpMaxPlayers,
  );
  const [draftDifficulty, setDraftDifficulty] = useState<GunnyBotDifficulty>(botDifficulty);

  useEffect(() => {
    if (open) {
      const nextMode: 'online_pvp' | 'boss_raid' =
        gameMode === 'boss_raid' ? 'boss_raid' : 'online_pvp';
      setDraftMode(nextMode);
      setDraftMaxPlayers(nextMode === 'boss_raid' ? Math.max(2, pveSquadSize) : pvpMaxPlayers);
      setDraftDifficulty(botDifficulty);
    }
  }, [open, gameMode, pveSquadSize, pvpMaxPlayers, botDifficulty]);

  const {
    sheetMode: mode,
    setSheetMode: setMode,
    roomCodeInput,
    setRoomCodeInput,
    passwordInput,
    setPasswordInput,
    passwordRequiredCode,
    setPasswordRequiredCode,
    roomNameInput,
    setRoomNameInput,
    isPrivateRoom,
    setIsPrivateRoom,
    createPasswordInput,
    setCreatePasswordInput,
    openRooms,
    loadingRooms,
    refreshOpenRooms,
    activeRoom,
    setActiveRoom,
    busy,
    setBusy,
    errorMsg,
    setErrorMsg,
    infoMsg,
    setInfoMsg,
    codeCopied,
    linkCopied,
    launchRoom,
    handleLeaveAndClose: handleLeaveRoom,
    handleCopy,
    handleCopyLink,
  } = useLobbyRoomController<GunnyRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
    listRooms: () => listGunnyRooms(authToken, guestToken),
    getRoom: (roomId) => getGunnyRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveGunnyRoom(roomId, authToken, guestToken),
    onCopyCode,
    onLaunchOnlineRoom,
    onClose,
  });

  const handleCreateRoom = useCallback(async () => {
    'background only';
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const effectiveBossId: GunnyBossId = pveMode === 'boss_rush' ? 'ant_queen' : bossId;
      const effectiveMap: GunnyMapId =
        draftMode === 'boss_raid'
          ? (GUNNY_BOSS_OPTIONS.find((b) => b.id === effectiveBossId)?.mapId ?? mapId)
          : mapId;
      const created = await createGunnyRoom(
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: draftMode,
          mapId: effectiveMap,
          ...(draftMode === 'boss_raid'
            ? {
                bossId: effectiveBossId,
                pveMode,
                ...(pveMode === 'boss_rush' ? { bossRushCount } : {}),
              }
            : { pvpFormat }),
          maxPlayers: draftMaxPlayers,
          botDifficulty: draftDifficulty,
          weaponId,
          avatarId,
        },
        authToken,
        guestToken,
      );
      setActiveRoom(created);
      if (created.status === 'playing') {
        launchRoom(created);
      }
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    roomNameInput,
    isPrivateRoom,
    createPasswordInput,
    draftMode,
    pvpFormat,
    draftMaxPlayers,
    pveMode,
    bossRushCount,
    mapId,
    bossId,
    draftDifficulty,
    weaponId,
    avatarId,
    authToken,
    guestToken,
    launchRoom,
    setActiveRoom,
    setBusy,
    setErrorMsg,
    setInfoMsg,
    t,
  ]);

  const handleJoinByCode = useCallback(
    async (explicitCode?: string, explicitPassword?: string) => {
      'background only';
      if (busy) return;
      const target = (explicitCode ?? roomCodeInput).trim().toUpperCase();
      if (!target) {
        setErrorMsg(t('minigame.roomCodeRequired'));
        return;
      }
      const pwd = (explicitPassword ?? passwordInput).trim() || undefined;
      setBusy(true);
      setErrorMsg('');
      setInfoMsg('');
      try {
        const joined = await joinGunnyRoom(
          target,
          { weaponId, avatarId, ...(pwd ? { password: pwd } : {}) },
          authToken,
          guestToken,
        );
        setPasswordRequiredCode(null);
        setActiveRoom(joined);
        if (joined.status === 'playing') {
          launchRoom(joined);
        }
      } catch (err) {
        if (getLobbyErrorKind(err) === 'wrong_password') {
          setRoomCodeInput(target);
          setPasswordRequiredCode(target);
        }
        setErrorMsg(resolveLobbyErrorMessage(err, t));
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      roomCodeInput,
      passwordInput,
      weaponId,
      avatarId,
      authToken,
      guestToken,
      launchRoom,
      setActiveRoom,
      setBusy,
      setErrorMsg,
      setInfoMsg,
      setPasswordRequiredCode,
      setRoomCodeInput,
      t,
    ],
  );

  const handleQuickJoin = useCallback(async () => {
    'background only';
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const res = await quickJoinGameRoom(
        'gunny',
        { mode: draftMode, maxPlayers: draftMaxPlayers, weaponId, avatarId, mapId },
        authToken,
        guestToken,
        {
          listRooms: () => listGunnyRooms(authToken, guestToken),
          joinRoom: (code) => joinGunnyRoom(code, { weaponId, avatarId }, authToken, guestToken),
        },
      );
      setActiveRoom(res.room);
      if (res.room.status === 'playing') {
        launchRoom(res.room);
      }
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    draftMode,
    draftMaxPlayers,
    weaponId,
    avatarId,
    mapId,
    authToken,
    guestToken,
    launchRoom,
    setActiveRoom,
    setBusy,
    setErrorMsg,
    setInfoMsg,
    t,
  ]);

  const handleSyncLoadout = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await updateGunnyLoadout(
        activeRoom.id,
        { weaponId, avatarId },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.gunny.loadoutUpdated'));
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, weaponId, avatarId, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t]);

  const handleToggleReady = useCallback(
    async (nextReady: boolean) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      try {
        const updated = await toggleGameRoomReady(
          'gunny',
          activeRoom.id,
          nextReady,
          authToken,
          guestToken,
        );
        setActiveRoom(updated);
      } catch (err) {
        setErrorMsg(resolveLobbyErrorMessage(err, t));
      } finally {
        setBusy(false);
      }
    },
    [activeRoom, busy, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, t],
  );

  const handleKickPlayer = useCallback(
    async (player: UnifiedRosterPlayer) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      try {
        const updated = await kickGameRoomPlayer(
          'gunny',
          activeRoom.id,
          player.actorId,
          authToken,
          guestToken,
          player.playerId,
        );
        setActiveRoom(updated);
      } catch (err) {
        setErrorMsg(resolveLobbyErrorMessage(err, t));
      } finally {
        setBusy(false);
      }
    },
    [activeRoom, busy, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, t],
  );

  const handleSaveHostConfig = useCallback(
    async (patch: LobbyHostConfigPatch) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      setInfoMsg('');
      try {
        const updated = await updateGunnyRoomConfig(
          activeRoom.id,
          {
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers } : {}),
            ...(patch.difficulty
              ? { botDifficulty: patch.difficulty as GunnyBotDifficulty }
              : {}),
          },
          authToken,
          guestToken,
        );
        setActiveRoom(updated);
        setInfoMsg(t('minigame.lobby.configSaved'));
      } catch (err) {
        setErrorMsg(resolveLobbyErrorMessage(err, t));
      } finally {
        setBusy(false);
      }
    },
    [activeRoom, busy, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t],
  );

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startGunnyRoom(activeRoom.id, authToken, guestToken, {
        fillBots: true,
      });
      launchRoom(started);
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, launchRoom, setBusy, setErrorMsg, t]);

  if (!open) return null;

  const isHost = Boolean(
    activeRoom &&
      (activeRoom.hostPlayerId === selfPlayerId ||
        activeRoom.players.some(
          (p) =>
            p.isHost &&
            (p.playerId === selfPlayerId || p.id === selfPlayerId || p.actorId === selfPlayerId),
        )),
  );
  const difficultyOptions = getDefaultDifficultyOptions(t);
  const modeOptions: UnifiedChipOption<'online_pvp' | 'boss_raid'>[] = [
    { value: 'online_pvp', label: t('minigame.gunny.modeOnline') },
    { value: 'boss_raid', label: t('minigame.gunny.modeBoss') },
  ];

  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: `${getWeaponName(p.weaponId, locale)} | ${t('minigame.gunny.teamLabel', {
          team: p.team,
        })}`,
        isHost: p.isHost,
        isBot: p.playerType === 'bot',
        ready: p.ready,
        dotColor: getTeamColor(p.team),
      }))
    : [];

  return (
    <view className="minigame-lobby-overlay">
      <view
        className="minigame-lobby-backdrop"
        accessibility-element={true}
        accessibility-label={t('header.close')}
        accessibility-traits="button"
        bindtap={() => {
          void handleLeaveRoom();
        }}
      />

      <view className="minigame-lobby-sheet" catchtap={() => {}}>
        <view className="minigame-lobby-header">
          <text className="minigame-lobby-title" text-maxline="1">
            {activeRoom
              ? t('minigame.gunny.lobbyRoomTitle', { code: activeRoom.code })
              : mode === 'create'
                ? t('minigame.gunny.lobbyCreateTitle')
                : t('minigame.gunny.lobbyJoinTitle')}
          </text>
          <view
            className="minigame-icon-btn"
            accessibility-element={true}
            accessibility-label={t('header.close')}
            accessibility-traits="button"
            bindtap={() => {
              void handleLeaveRoom();
            }}
          >
            <NavIcon name="close" size={18} color="var(--color-01)" />
          </view>
        </view>

        {!!errorMsg && (
          <view className="status-banner status-banner--error">
            <text className="status-banner-text status-banner-text--error">{errorMsg}</text>
          </view>
        )}
        {!!infoMsg && (
          <view className="status-banner status-banner--success">
            <text className="status-banner-text status-banner-text--success">{infoMsg}</text>
          </view>
        )}

        <scroll-view className="unified-lobby-scroll" scroll-orientation="vertical">
          {activeRoom ? (
            <view className="minigame-lobby-body unified-lobby-columns">
              <view className="unified-lobby-col-main">
                <LobbyWaitingHeader
                  t={t}
                  game="gunny"
                  roomCode={activeRoom.code}
                  roomName={activeRoom.name}
                  isPrivate={activeRoom.isPrivate}
                  hasPassword={activeRoom.hasPassword}
                  codeCopied={codeCopied}
                  linkCopied={linkCopied}
                  onCopyCode={() => void handleCopy()}
                  onCopyInviteLink={(url) => void handleCopyLink(url)}
                />

                <text className="minigame-config-label">
                  {getRoomModeBadge(activeRoom)} | {getMapName(activeRoom.mapId, locale)} |{' '}
                  {t('minigame.waitingPlayers', {
                    current: activeRoom.players.length,
                    max: activeRoom.maxPlayers,
                  })}
                </text>

                <LobbyPlayerRoster
                  t={t}
                  players={rosterPlayers}
                  selfPlayerId={selfPlayerId}
                  isHost={isHost}
                  busy={busy}
                  onToggleReady={(next) => void handleToggleReady(next)}
                  onKickPlayer={(player) => void handleKickPlayer(player)}
                />
              </view>

              <view className="unified-lobby-col-side">
                {isHost && activeRoom.status === 'waiting' && (
                  <LobbyHostConfigBar
                    t={t}
                    busy={busy}
                    initialName={activeRoom.name}
                    initialIsPrivate={activeRoom.isPrivate}
                    initialHasPassword={activeRoom.hasPassword}
                    seatOptions={GUNNY_SEAT_OPTIONS}
                    initialSeats={activeRoom.maxPlayers}
                    difficultyOptions={difficultyOptions}
                    initialDifficulty={activeRoom.botDifficulty}
                    onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                  />
                )}

                <text className="muted-text minigame-lobby-hint">
                  {t('minigame.gunny.fillBotsHint')}
                </text>

                <view className="minigame-lobby-actions">
                  <view
                    className="btn-outline"
                    bindtap={() => {
                      void handleSyncLoadout();
                    }}
                  >
                    <text className="btn-outline-text">{t('minigame.gunny.updateLoadout')}</text>
                  </view>

                  {activeRoom.status === 'playing' ? (
                    <view
                      className="btn-primary gunny-play-primary"
                      bindtap={() => launchRoom(activeRoom)}
                    >
                      <text className="btn-primary-text">{t('minigame.gunny.enterArenaBtn')}</text>
                    </view>
                  ) : isHost ? (
                    <view
                      className={
                        busy
                          ? 'btn-primary gunny-play-primary btn-primary--disabled'
                          : 'btn-primary gunny-play-primary'
                      }
                      bindtap={() => {
                        void handleStartRoom();
                      }}
                    >
                      <text className="btn-primary-text">{t('minigame.gunny.startBattleBtn')}</text>
                    </view>
                  ) : null}

                  <view
                    className="btn-danger"
                    bindtap={() => {
                      void handleLeaveRoom();
                    }}
                  >
                    <text className="btn-danger-text">{t('minigame.leaveRoomBtn')}</text>
                  </view>
                </view>
              </view>
            </view>
          ) : (
            <view className="minigame-lobby-body">
              <view className="minigame-seg-row">
                <view
                  className={
                    mode === 'create'
                      ? 'minigame-seg-btn gunny-seg-btn--active'
                      : 'minigame-seg-btn'
                  }
                  bindtap={() => {
                    setMode('create');
                    setErrorMsg('');
                  }}
                >
                  <text
                    className={
                      mode === 'create'
                        ? 'minigame-seg-text gunny-seg-text--active'
                        : 'minigame-seg-text'
                    }
                  >
                    {t('minigame.createRoomBtn')}
                  </text>
                </view>
                <view
                  className={
                    mode === 'join'
                      ? 'minigame-seg-btn gunny-seg-btn--active'
                      : 'minigame-seg-btn'
                  }
                  bindtap={() => {
                    setMode('join');
                    setErrorMsg('');
                  }}
                >
                  <text
                    className={
                      mode === 'join'
                        ? 'minigame-seg-text gunny-seg-text--active'
                        : 'minigame-seg-text'
                    }
                  >
                    {t('minigame.joinRoomBtn')}
                  </text>
                </view>
              </view>

              {mode === 'create' ? (
                <view className="unified-lobby-columns">
                  <view className="unified-lobby-col-main">
                    <LobbyCreateMetaFields
                      t={t}
                      roomName={roomNameInput}
                      onChangeRoomName={setRoomNameInput}
                      isPrivate={isPrivateRoom}
                      onChangeIsPrivate={setIsPrivateRoom}
                      password={createPasswordInput}
                      onChangePassword={setCreatePasswordInput}
                      modeLabel={t('minigame.gunny.modeLabel')}
                      modeOptions={modeOptions}
                      selectedMode={draftMode}
                      onSelectMode={setDraftMode}
                      seatOptions={GUNNY_SEAT_OPTIONS}
                      selectedSeats={draftMaxPlayers}
                      onSelectSeats={setDraftMaxPlayers}
                      difficultyOptions={difficultyOptions}
                      selectedDifficulty={draftDifficulty}
                      onSelectDifficulty={(d) => setDraftDifficulty(d as GunnyBotDifficulty)}
                    />
                  </view>

                  <view className="unified-lobby-col-side">
                    <text className="muted-text minigame-lobby-hint">
                      {`${getRoomModeBadge({
                        mode: draftMode,
                        pvpFormat,
                        pveMode,
                        maxPlayers: draftMaxPlayers,
                      })} | ${getMapName(mapId, locale)} | ${getWeaponName(weaponId, locale)}`}
                    </text>
                    <view
                      className={
                        busy
                          ? 'btn-primary gunny-play-primary btn-primary--disabled'
                          : 'btn-primary gunny-play-primary'
                      }
                      bindtap={() => {
                        void handleCreateRoom();
                      }}
                    >
                      <text className="btn-primary-text">
                        {busy ? t('minigame.creatingRoom') : t('minigame.createAction')}
                      </text>
                    </view>
                  </view>
                </view>
              ) : (
                <LobbyQuickJoinSection
                  t={t}
                  busy={busy}
                  roomCodeInput={roomCodeInput}
                  onChangeRoomCode={setRoomCodeInput}
                  passwordInput={passwordInput}
                  onChangePassword={setPasswordInput}
                  passwordRequiredCode={passwordRequiredCode}
                  onClearPasswordRequired={() => setPasswordRequiredCode(null)}
                  onQuickJoin={() => void handleQuickJoin()}
                  onJoinByCode={(code, pwd) => void handleJoinByCode(code, pwd)}
                  onPromptRoomPassword={(code) => {
                    setRoomCodeInput(code);
                    setPasswordRequiredCode(code);
                    setErrorMsg(t('minigame.lobby.passwordRequired'));
                  }}
                  openRooms={openRooms.map((room) => ({
                    id: room.id,
                    code: room.code,
                    name: room.name,
                    hasPassword: room.hasPassword,
                    isPrivate: room.isPrivate,
                    metaText: `${getRoomModeBadge(room)} | ${getMapName(room.mapId, locale)}`,
                    playerCount: room.players.length,
                    maxPlayers: room.maxPlayers,
                  }))}
                  loadingRooms={loadingRooms}
                  emptyRoomsText={t('minigame.gunny.noOpenRooms')}
                  onRefreshRooms={() => void refreshOpenRooms()}
                  primaryBtnClass="btn-primary gunny-play-primary"
                />
              )}
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
