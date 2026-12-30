import { memo, useCallback } from '@lynx-js/react';

import {
  BAUCUA_MODE_OPTIONS,
  createBauCuaRoom,
  deleteBauCuaRoom,
  getBauCuaRoom,
  joinBauCuaRoom,
  leaveBauCuaRoom,
  listBauCuaRooms,
  startBauCuaRoom,
  updateBauCuaRoomConfig,
  type BauCuaAiDifficulty,
  type BauCuaGameMode,
  type BauCuaPlayerCount,
  type BauCuaRoomSummary,
} from '../../api/baucuaMinigame';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type BaucuaLobbySheetMode = 'create' | 'join';

export interface BaucuaLobbySheetProps {
  open: boolean;
  initialMode: BaucuaLobbySheetMode;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mode: BauCuaGameMode;
  maxPlayers: BauCuaPlayerCount;
  aiDifficulty: BauCuaAiDifficulty;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: BauCuaRoomSummary) => void;
  onClose: () => void;
}

function getModeName(mode: BauCuaGameMode): string {
  return BAUCUA_MODE_OPTIONS.find((m) => m.id === mode)?.nameVi ?? mode;
}

export const BaucuaLobbySheet = memo(function BaucuaLobbySheet({
  open,
  initialMode,
  t,
  authToken,
  guestToken,
  selfPlayerId,
  mode,
  maxPlayers,
  aiDifficulty,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: BaucuaLobbySheetProps) {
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
  } = useLobbyRoomController<BauCuaRoomSummary>({
    open,
    initialMode,
    listRooms: () => listBauCuaRooms(authToken, guestToken),
    getRoom: (roomId) => getBauCuaRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveBauCuaRoom(roomId, authToken, guestToken),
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
      const created = await createBauCuaRoom(
        { mode, maxPlayers, isSoloAi: false, aiDifficulty },
        authToken,
        guestToken,
      );
      setActiveRoom(created);
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [busy, mode, maxPlayers, aiDifficulty, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, t]);

  const handleJoinByCode = useCallback(
    async (explicitCode?: string) => {
      'background only';
      if (busy) return;
      const code = (explicitCode ?? roomCodeInput).trim().toUpperCase();
      if (!code) {
        setErrorMsg(t('minigame.roomCodeRequired'));
        return;
      }
      setBusy(true);
      setErrorMsg('');
      try {
        const joined = await joinBauCuaRoom(code, authToken, guestToken);
        setActiveRoom(joined);
        if (joined.status === 'playing' && joined.gameState) {
          launchRoom(joined);
        }
      } catch {
        setErrorMsg(t('minigame.roomErrorGeneric'));
      } finally {
        setBusy(false);
      }
    },
    [busy, roomCodeInput, authToken, guestToken, launchRoom, setActiveRoom, setBusy, setErrorMsg, t],
  );

  const handleSyncConfig = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const updated = await updateBauCuaRoomConfig(
        activeRoom.id,
        { mode, maxPlayers, aiDifficulty },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.baucua.configUpdated'));
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, mode, maxPlayers, aiDifficulty, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t]);

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startBauCuaRoom(activeRoom.id, authToken, guestToken, true);
      setActiveRoom(started);
      launchRoom(started);
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, launchRoom, setActiveRoom, setBusy, setErrorMsg, t]);

  const handleDeleteRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    try {
      await deleteBauCuaRoom(activeRoom.id, authToken, guestToken);
      setActiveRoom(null);
      onClose();
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, onClose, setActiveRoom, setBusy, setErrorMsg, t]);

  if (!open) return null;

  const isHost = Boolean(
    activeRoom &&
      (activeRoom.hostPlayerId === selfPlayerId ||
        activeRoom.players.some((p) => p.isHost && p.playerId === selfPlayerId)),
  );

  return (
    <view className="minigame-lobby-overlay">
      <view className="minigame-lobby-backdrop" bindtap={() => void handleLeaveRoom()} />
      <view className="minigame-lobby-sheet">
        <view className="minigame-lobby-header">
          <text className="minigame-lobby-title">
            {activeRoom
              ? t('minigame.baucua.lobbyRoomTitle', { code: activeRoom.code })
              : sheetMode === 'create'
                ? t('minigame.baucua.lobbyCreateTitle')
                : t('minigame.baucua.lobbyJoinTitle')}
          </text>
          <view className="minigame-icon-btn" bindtap={() => void handleLeaveRoom()}>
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
                <text className="muted-text">{t('minigame.roomCodeLabel')}</text>
                <text className="minigame-code-value">{activeRoom.code}</text>
              </view>
              <view className="btn-outline minigame-copy-code-btn" bindtap={() => void handleCopy()}>
                <NavIcon name={codeCopied ? 'check' : 'copy'} size={15} color="var(--color-01)" />
                <text className="btn-outline-text">
                  {codeCopied ? t('minigame.codeCopied') : t('minigame.copyCode')}
                </text>
              </view>
            </view>

            <text className="muted-text">
              {`${getModeName(activeRoom.mode)} | ${t('minigame.waitingPlayers', {
                current: activeRoom.players.length,
                max: activeRoom.maxPlayers,
              })}`}
            </text>

            <scroll-view className="baucua-lobby-players-scroll" scroll-orientation="vertical">
              <view className="minigame-room-players">
                {activeRoom.players.map((p, idx) => (
                  <view key={p.id || `bcp-${idx}`} className="minigame-room-player-row">
                    <text className="minigame-room-player-name" text-maxline="1">
                      {p.displayName}
                    </text>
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
            </scroll-view>

            <text className="muted-text minigame-lobby-hint">
              {t('minigame.baucua.fillAiHint')}
            </text>

            <view className="minigame-lobby-actions">
              {isHost && activeRoom.status === 'waiting' && (
                <>
                  <view
                    className="btn-primary baucua-primary-cta"
                    bindtap={() => void handleStartRoom()}
                  >
                    <text className="btn-primary-text">
                      {busy ? t('minigame.baucua.launching') : t('minigame.baucua.startMatchBtn')}
                    </text>
                  </view>
                  <view className="btn-outline" bindtap={() => void handleSyncConfig()}>
                    <text className="btn-outline-text">{t('minigame.baucua.updateConfig')}</text>
                  </view>
                </>
              )}
              {activeRoom.status === 'playing' && (
                <view
                  className="btn-primary baucua-primary-cta"
                  bindtap={() => launchRoom(activeRoom)}
                >
                  <text className="btn-primary-text">{t('minigame.baucua.enterArenaBtn')}</text>
                </view>
              )}
              <view className="btn-outline" bindtap={() => void handleLeaveRoom()}>
                <text className="btn-outline-text">{t('minigame.leaveRoomBtn')}</text>
              </view>
              {isHost && activeRoom.status === 'waiting' && (
                <view className="btn-outline" bindtap={() => void handleDeleteRoom()}>
                  <text className="btn-outline-text">{t('minigame.baucua.deleteRoomBtn')}</text>
                </view>
              )}
            </view>
          </view>
        ) : (
          <view className="minigame-lobby-body">
            <view className="minigame-seg-row">
              {(['create', 'join'] as const).map((tab) => {
                const active = sheetMode === tab;
                const label =
                  tab === 'create' ? t('minigame.createRoomBtn') : t('minigame.joinRoomBtn');
                return (
                  <view
                    key={`bc-tab-${tab}`}
                    className={
                      active ? 'minigame-seg-btn baucua-seg-btn--active' : 'minigame-seg-btn'
                    }
                    bindtap={() => setSheetMode(tab)}
                  >
                    <text
                      className={
                        active ? 'minigame-seg-text baucua-seg-text--active' : 'minigame-seg-text'
                      }
                    >
                      {label}
                    </text>
                  </view>
                );
              })}
            </view>

            {sheetMode === 'create' ? (
              <view className="minigame-lobby-create-pane">
                <text className="muted-text minigame-lobby-hint">
                  {`${getModeName(mode)} | ${t('minigame.baucua.playersValue', { count: maxPlayers })}`}
                </text>
                <view
                  className="btn-primary baucua-primary-cta"
                  bindtap={() => void handleCreateRoom()}
                >
                  <text className="btn-primary-text">
                    {busy ? t('minigame.creatingRoom') : t('minigame.createAction')}
                  </text>
                </view>
              </view>
            ) : (
              <view className="minigame-lobby-join-pane">
                <LynxInput
                  value={roomCodeInput}
                  onChange={setRoomCodeInput}
                  placeholder={t('minigame.roomCodePlaceholder')}
                  maxLength={10}
                  confirmType="go"
                  onConfirm={(val) => void handleJoinByCode(val)}
                />
                <view
                  className="btn-primary baucua-primary-cta"
                  bindtap={() => void handleJoinByCode()}
                >
                  <text className="btn-primary-text">
                    {busy ? t('minigame.joiningRoom') : t('minigame.joinAction')}
                  </text>
                </view>

                <text className="minigame-config-label">{t('minigame.openRoomsHeading')}</text>
                {loadingRooms && openRooms.length === 0 ? (
                  <text className="muted-text">{t('common.loading')}</text>
                ) : openRooms.length === 0 ? (
                  <text className="muted-text">{t('minigame.baucua.noOpenRooms')}</text>
                ) : (
                  <scroll-view className="minigame-open-rooms-scroll" scroll-orientation="vertical">
                    <view className="minigame-open-rooms-list">
                      {openRooms.map((room) => (
                        <view key={room.id} className="minigame-open-room-row">
                          <view className="minigame-open-room-info">
                            <text className="minigame-open-room-code">{room.code}</text>
                            <text className="minigame-open-room-meta">
                              {`${getModeName(room.mode)} | ${room.players.length}/${room.maxPlayers}`}
                            </text>
                          </view>
                          <view
                            className="btn-outline minigame-join-small-btn"
                            bindtap={() => void handleJoinByCode(room.code)}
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
