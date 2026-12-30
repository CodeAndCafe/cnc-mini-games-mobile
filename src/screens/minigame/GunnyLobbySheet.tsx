import { memo, useCallback } from '@lynx-js/react';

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
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type GunnyLobbySheetMode = 'create' | 'join';

export interface GunnyLobbySheetProps {
  open: boolean;
  initialMode: GunnyLobbySheetMode;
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

  const {
    sheetMode: mode,
    setSheetMode: setMode,
    roomCodeInput,
    setRoomCodeInput,
    openRooms,
    loadingRooms,
    activeRoom,
    setActiveRoom,
    busy,
    setBusy,
    errorMsg,
    setErrorMsg,
    infoMsg,
    setInfoMsg,
    codeCopied,
    launchRoom,
    handleLeaveAndClose: handleLeaveRoom,
    handleCopy,
  } = useLobbyRoomController<GunnyRoomSummary>({
    open,
    initialMode,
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
    try {
      const roomMode: GunnyGameMode = gameMode === 'boss_raid' ? 'boss_raid' : 'online_pvp';
      const effectiveBossId: GunnyBossId = pveMode === 'boss_rush' ? 'ant_queen' : bossId;
      const effectiveMap: GunnyMapId =
        roomMode === 'boss_raid'
          ? (GUNNY_BOSS_OPTIONS.find((b) => b.id === effectiveBossId)?.mapId ?? mapId)
          : mapId;
      const maxPlayers = roomMode === 'boss_raid' ? Math.max(2, pveSquadSize) : pvpMaxPlayers;
      const created = await createGunnyRoom(
        {
          mode: roomMode,
          mapId: effectiveMap,
          ...(roomMode === 'boss_raid'
            ? {
                bossId: effectiveBossId,
                pveMode,
                ...(pveMode === 'boss_rush' ? { bossRushCount } : {}),
              }
            : { pvpFormat }),
          maxPlayers,
          botDifficulty,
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
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    gameMode,
    pvpFormat,
    pvpMaxPlayers,
    pveSquadSize,
    pveMode,
    bossRushCount,
    mapId,
    bossId,
    botDifficulty,
    weaponId,
    avatarId,
    authToken,
    guestToken,
    launchRoom,
    setActiveRoom,
    setBusy,
    setErrorMsg,
    t,
  ]);

  const handleJoinByCode = useCallback(
    async (explicitCode?: string) => {
      'background only';
      if (busy) return;
      const target = (explicitCode ?? roomCodeInput).trim().toUpperCase();
      if (!target) {
        setErrorMsg(t('minigame.roomCodeRequired'));
        return;
      }
      setBusy(true);
      setErrorMsg('');
      try {
        const joined = await joinGunnyRoom(
          target,
          { weaponId, avatarId },
          authToken,
          guestToken,
        );
        setActiveRoom(joined);
        if (joined.status === 'playing') {
          launchRoom(joined);
        }
      } catch {
        setErrorMsg(t('minigame.roomErrorGeneric'));
      } finally {
        setBusy(false);
      }
    },
    [busy, roomCodeInput, weaponId, avatarId, authToken, guestToken, launchRoom, setActiveRoom, setBusy, setErrorMsg, t],
  );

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
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, weaponId, avatarId, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t]);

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
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, launchRoom, setBusy, setErrorMsg, t]);

  if (!open) return null;

  const isHost = Boolean(
    activeRoom &&
      (activeRoom.hostPlayerId === selfPlayerId ||
        activeRoom.players.some(
          (p) => p.isHost && (p.playerId === selfPlayerId || p.id === selfPlayerId),
        )),
  );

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

        {activeRoom ? (
          <view className="minigame-lobby-body">
            <view className="minigame-code-banner">
              <view className="minigame-code-meta">
                <text className="minigame-config-label">{t('minigame.roomCodeLabel')}</text>
                <text className="minigame-code-value">{activeRoom.code}</text>
              </view>
              <view
                className="btn-outline minigame-copy-code-btn"
                accessibility-element={true}
                accessibility-label={t('minigame.copyCode')}
                accessibility-traits="button"
                bindtap={() => {
                  void handleCopy();
                }}
              >
                <NavIcon name="copy" size={15} color="var(--color-01)" />
                <text className="btn-outline-text">
                  {codeCopied ? t('minigame.codeCopied') : t('minigame.copyCode')}
                </text>
              </view>
            </view>

            <text className="minigame-config-label">
              {getRoomModeBadge(activeRoom)} | {getMapName(activeRoom.mapId, locale)} |{' '}
              {t('minigame.waitingPlayers', {
                current: activeRoom.players.length,
                max: activeRoom.maxPlayers,
              })}
            </text>

            <view className="minigame-room-players">
              {activeRoom.players.map((p) => (
                <view key={p.id || p.displayName} className="minigame-room-player-row">
                  <view
                    className="gunny-lobby-team-dot"
                    style={{ backgroundColor: getTeamColor(p.team) }}
                  />
                  <view className="gunny-lobby-player-meta">
                    <text className="minigame-room-player-name" text-maxline="1">
                      {p.displayName}
                    </text>
                    <text className="gunny-lobby-player-sub" text-maxline="1">
                      {getWeaponName(p.weaponId, locale)} |{' '}
                      {t('minigame.gunny.teamLabel', { team: p.team })}
                    </text>
                  </view>
                  <view className="minigame-room-badges">
                    {p.isHost && (
                      <view className="minigame-role-pill minigame-role-pill--member">
                        <text className="minigame-role-pill-text minigame-role-pill-text--member">
                          {t('minigame.hostBadge')}
                        </text>
                      </view>
                    )}
                    {p.playerType === 'bot' && (
                      <view className="minigame-role-pill minigame-role-pill--guest">
                        <text className="minigame-role-pill-text minigame-role-pill-text--guest">
                          {t('minigame.botBadge')}
                        </text>
                      </view>
                    )}
                  </view>
                </view>
              ))}
            </view>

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
        ) : (
          <view className="minigame-lobby-body">
            <view className="minigame-seg-row">
              <view
                className={
                  mode === 'create'
                    ? 'minigame-seg-btn gunny-seg-btn--active'
                    : 'minigame-seg-btn'
                }
                bindtap={() => setMode('create')}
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
                bindtap={() => setMode('join')}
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
              <view className="minigame-lobby-create-pane">
                <text className="muted-text minigame-lobby-hint">
                  {getRoomModeBadge({
                    mode: gameMode === 'boss_raid' ? 'boss_raid' : 'online_pvp',
                    pvpFormat,
                    pveMode,
                    maxPlayers:
                      gameMode === 'boss_raid' ? Math.max(2, pveSquadSize) : pvpMaxPlayers,
                  })}{' '}
                  | {getMapName(mapId, locale)} | {getWeaponName(weaponId, locale)} |{' '}
                  {t('minigame.gunny.fillBotsHint')}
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
            ) : (
              <view className="minigame-lobby-join-pane">
                <LynxInput
                  label={t('minigame.roomCodeLabel')}
                  placeholder={t('minigame.roomCodePlaceholder')}
                  value={roomCodeInput}
                  onChange={setRoomCodeInput}
                  confirmType="done"
                  onConfirm={() => {
                    void handleJoinByCode();
                  }}
                />
                <view
                  className={
                    busy
                      ? 'btn-primary gunny-play-primary btn-primary--disabled'
                      : 'btn-primary gunny-play-primary'
                  }
                  bindtap={() => {
                    void handleJoinByCode();
                  }}
                >
                  <text className="btn-primary-text">
                    {busy ? t('minigame.joiningRoom') : t('minigame.joinAction')}
                  </text>
                </view>

                <text className="minigame-config-label">{t('minigame.openRoomsHeading')}</text>
                {loadingRooms ? (
                  <text className="muted-text">{t('common.loading')}</text>
                ) : openRooms.length === 0 ? (
                  <text className="muted-text">{t('minigame.gunny.noOpenRooms')}</text>
                ) : (
                  <scroll-view className="minigame-open-rooms-scroll" scroll-orientation="vertical">
                    <view className="minigame-open-rooms-list">
                      {openRooms.map((room) => (
                        <view key={room.id} className="minigame-open-room-row">
                          <view className="minigame-open-room-info">
                            <text className="minigame-open-room-code" text-maxline="1">
                              #{room.code}
                            </text>
                            <text className="minigame-open-room-meta" text-maxline="1">
                              {getRoomModeBadge(room)} | {getMapName(room.mapId, locale)} |{' '}
                              {room.players.length}/{room.maxPlayers}
                            </text>
                          </view>
                          <view
                            className="btn-outline minigame-join-small-btn"
                            bindtap={() => {
                              void handleJoinByCode(room.code);
                            }}
                          >
                            <text className="btn-outline-text">{t('minigame.joinAction')}</text>
                          </view>
                        </view>
                      ))}
                    </view>
                  </scroll-view>
                )}
              </view>
            )}
          </view>
        )}
      </view>
    </view>
  );
});
