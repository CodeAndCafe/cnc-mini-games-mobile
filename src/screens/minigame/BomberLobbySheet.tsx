import { memo, useCallback } from '@lynx-js/react';

import {
  BOMBER_CHARACTER_OPTIONS,
  BOMBER_MAP_OPTIONS,
  createBomberRoom,
  deleteBomberRoom,
  getBomberRoom,
  joinBomberRoom,
  leaveBomberRoom,
  listBomberRooms,
  startBomberRoom,
  updateBomberRoomConfig,
  type BomberAiDifficulty,
  type BomberCharacterId,
  type BomberMapId,
  type BomberPlayerCount,
  type BomberRoomSummary,
} from '../../api/bomberMinigame';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type BomberLobbySheetMode = 'create' | 'join';

export interface BomberLobbySheetProps {
  open: boolean;
  initialMode: BomberLobbySheetMode;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mapId: BomberMapId;
  characterId: BomberCharacterId;
  maxPlayers: BomberPlayerCount;
  aiDifficulty: BomberAiDifficulty;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: BomberRoomSummary) => void;
  onClose: () => void;
}

function getMapName(mapId: BomberMapId): string {
  const m = BOMBER_MAP_OPTIONS.find((item) => item.id === mapId);
  return m ? m.nameVi : mapId;
}

function getCharacterName(characterId: BomberCharacterId): string {
  const ch = BOMBER_CHARACTER_OPTIONS.find((item) => item.id === characterId);
  return ch ? ch.nameVi : characterId;
}

export const BomberLobbySheet = memo(function BomberLobbySheet({
  open,
  initialMode,
  t,
  authToken,
  guestToken,
  selfPlayerId,
  mapId,
  characterId,
  maxPlayers,
  aiDifficulty,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: BomberLobbySheetProps) {
  if (__MAIN_THREAD__) return null;

  const {
    sheetMode,
    setSheetMode,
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
  } = useLobbyRoomController<BomberRoomSummary>({
    open,
    initialMode,
    listRooms: () => listBomberRooms(authToken, guestToken),
    getRoom: (roomId) => getBomberRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveBomberRoom(roomId, authToken, guestToken),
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
      const created = await createBomberRoom(
        {
          mode: 'online_pvp',
          mapId,
          characterId,
          maxPlayers,
          isSoloAi: false,
          aiDifficulty,
        },
        authToken,
        guestToken,
      );
      setActiveRoom(created);
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    mapId,
    characterId,
    maxPlayers,
    aiDifficulty,
    authToken,
    guestToken,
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
        const joined = await joinBomberRoom(target, { characterId }, authToken, guestToken);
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
    [
      busy,
      roomCodeInput,
      characterId,
      authToken,
      guestToken,
      launchRoom,
      setActiveRoom,
      setBusy,
      setErrorMsg,
      t,
    ],
  );

  const handleSyncConfig = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await updateBomberRoomConfig(
        activeRoom.id,
        { mapId, characterId },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.bomber.configUpdated'));
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [
    activeRoom,
    busy,
    mapId,
    characterId,
    authToken,
    guestToken,
    setActiveRoom,
    setBusy,
    setErrorMsg,
    setInfoMsg,
    t,
  ]);

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startBomberRoom(activeRoom.id, authToken, guestToken, true);
      launchRoom(started);
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, launchRoom, setBusy, setErrorMsg, t]);

  const handleDeleteRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await deleteBomberRoom(activeRoom.id, authToken, guestToken);
      setActiveRoom(null);
      onClose();
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, onClose, t]);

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
              ? t('minigame.bomber.lobbyRoomTitle', { code: activeRoom.code })
              : sheetMode === 'create'
                ? t('minigame.bomber.lobbyCreateTitle')
                : t('minigame.bomber.lobbyJoinTitle')}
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

            <view className="kittens-lobby-summary-box">
              <view className="kittens-lobby-badges">
                <view className="kittens-lobby-tag">
                  <text className="kittens-lobby-tag-text">{getMapName(activeRoom.mapId)}</text>
                </view>
                <view className="kittens-lobby-tag">
                  <text className="kittens-lobby-tag-text">
                    {t('minigame.bomber.playersValue', { count: activeRoom.maxPlayers })}
                  </text>
                </view>
              </view>
            </view>

            <text className="minigame-config-label">
              {t('minigame.waitingPlayers', {
                current: activeRoom.players.length,
                max: activeRoom.maxPlayers,
              })}
            </text>

            <view className="minigame-room-players">
              {activeRoom.players.map((p, idx) => (
                <view key={p.id || `seat-${idx}`} className="minigame-room-player-row">
                  <view className="kittens-lobby-player-meta">
                    <text className="minigame-room-player-name" text-maxline="1">
                      {p.displayName}
                    </text>
                    <text className="kittens-lobby-player-sub" text-maxline="1">
                      {`${t('minigame.bomber.seatLabel', {
                        seat: p.seatIndex + 1,
                      })} | ${getCharacterName(p.characterId)}`}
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
                    {p.isAi && (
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
              {t('minigame.bomber.fillAiHint')}
            </text>

            <view className="minigame-lobby-actions">
              <view
                className="btn-outline"
                bindtap={() => {
                  void handleSyncConfig();
                }}
              >
                <text className="btn-outline-text">{t('minigame.bomber.updateConfig')}</text>
              </view>

              {activeRoom.status === 'playing' ? (
                <view
                  className="btn-primary bomber-play-primary"
                  bindtap={() => launchRoom(activeRoom)}
                >
                  <text className="btn-primary-text">{t('minigame.bomber.enterArenaBtn')}</text>
                </view>
              ) : isHost ? (
                <>
                  <view
                    className={
                      busy
                        ? 'btn-primary bomber-play-primary btn-primary--disabled'
                        : 'btn-primary bomber-play-primary'
                    }
                    bindtap={() => {
                      void handleStartRoom();
                    }}
                  >
                    <text className="btn-primary-text">{t('minigame.bomber.startMatchBtn')}</text>
                  </view>
                  <view
                    className="btn-danger"
                    bindtap={() => {
                      void handleDeleteRoom();
                    }}
                  >
                    <text className="btn-danger-text">{t('minigame.bomber.deleteRoomBtn')}</text>
                  </view>
                </>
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
              {(['create', 'join'] as const).map((tab) => (
                <view
                  key={tab}
                  className={
                    sheetMode === tab
                      ? 'minigame-seg-btn bomber-seg-btn--active'
                      : 'minigame-seg-btn'
                  }
                  bindtap={() => setSheetMode(tab)}
                >
                  <text
                    className={
                      sheetMode === tab
                        ? 'minigame-seg-text bomber-seg-text--active'
                        : 'minigame-seg-text'
                    }
                  >
                    {tab === 'create' ? t('minigame.createRoomBtn') : t('minigame.joinRoomBtn')}
                  </text>
                </view>
              ))}
            </view>

            {sheetMode === 'create' ? (
              <view className="minigame-lobby-create-pane">
                <text className="muted-text minigame-lobby-hint">
                  {`${getMapName(mapId)} | ${getCharacterName(characterId)} | ${t(
                    'minigame.bomber.playersValue',
                    { count: maxPlayers },
                  )}`}
                </text>
                <view
                  className={
                    busy
                      ? 'btn-primary bomber-play-primary btn-primary--disabled'
                      : 'btn-primary bomber-play-primary'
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
                      ? 'btn-primary bomber-play-primary btn-primary--disabled'
                      : 'btn-primary bomber-play-primary'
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
                  <text className="muted-text">{t('minigame.bomber.noOpenRooms')}</text>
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
                              {`${getMapName(room.mapId)} | ${room.players.length}/${room.maxPlayers}`}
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
