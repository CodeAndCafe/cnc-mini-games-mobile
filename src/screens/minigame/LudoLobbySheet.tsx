import { memo, useCallback } from '@lynx-js/react';

import {
  LUDO_MODE_OPTIONS,
  LUDO_THEME_OPTIONS,
  createLudoRoom,
  deleteLudoRoom,
  getLudoRoom,
  joinLudoRoom,
  leaveLudoRoom,
  listLudoRooms,
  startLudoRoom,
  updateLudoRoomConfig,
  type LudoAiDifficulty,
  type LudoBoardTheme,
  type LudoGameMode,
  type LudoPlayerCount,
  type LudoRoomSummary,
  type LudoSeatColor,
} from '../../api/ludoMinigame';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type LudoLobbySheetMode = 'create' | 'join';

export interface LudoLobbySheetProps {
  open: boolean;
  initialMode: LudoLobbySheetMode;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mode: LudoGameMode;
  boardTheme: LudoBoardTheme;
  maxPlayers: LudoPlayerCount;
  aiDifficulty: LudoAiDifficulty;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: LudoRoomSummary) => void;
  onClose: () => void;
}

const SEAT_COLOR_NAMES_VI: Record<LudoSeatColor, string> = {
  red: 'Đỏ',
  yellow: 'Vàng',
  green: 'Xanh Lá',
  blue: 'Xanh Dương',
};

function getModeName(mode: LudoGameMode): string {
  return LUDO_MODE_OPTIONS.find((m) => m.id === mode)?.nameVi ?? mode;
}

function getThemeName(boardTheme: LudoBoardTheme): string {
  return LUDO_THEME_OPTIONS.find((th) => th.id === boardTheme)?.nameVi ?? boardTheme;
}

export const LudoLobbySheet = memo(function LudoLobbySheet({
  open,
  initialMode,
  t,
  authToken,
  guestToken,
  selfPlayerId,
  mode,
  boardTheme,
  maxPlayers,
  aiDifficulty,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: LudoLobbySheetProps) {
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
  } = useLobbyRoomController<LudoRoomSummary>({
    open,
    initialMode,
    listRooms: () => listLudoRooms(authToken, guestToken),
    getRoom: (roomId) => getLudoRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveLudoRoom(roomId, authToken, guestToken),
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
      const created = await createLudoRoom(
        {
          mode,
          boardTheme,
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
    mode,
    boardTheme,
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
        const joined = await joinLudoRoom(target, authToken, guestToken);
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
      const updated = await updateLudoRoomConfig(
        activeRoom.id,
        { mode, boardTheme, aiDifficulty },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.ludo.configUpdated'));
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [
    activeRoom,
    busy,
    mode,
    boardTheme,
    aiDifficulty,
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
      const started = await startLudoRoom(activeRoom.id, authToken, guestToken, true);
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
      await deleteLudoRoom(activeRoom.id, authToken, guestToken);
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
        accessibility-label={t('common.close')}
        accessibility-traits="button"
        bindtap={() => {
          void handleLeaveRoom();
        }}
      />
      <view className="minigame-lobby-sheet ludo-lobby-sheet" catchtap={() => {}}>
        <view className="minigame-lobby-header">
          <view className="minigame-lobby-title-row">
            <NavIcon name="knight" size={18} color="#059669" filled={true} />
            <text className="minigame-lobby-title">
              {activeRoom
                ? t('minigame.ludo.lobbyRoomTitle', { code: activeRoom.code })
                : sheetMode === 'create'
                  ? t('minigame.ludo.lobbyCreateTitle')
                  : t('minigame.ludo.lobbyJoinTitle')}
            </text>
          </view>
          <view
            className="minigame-icon-btn"
            accessibility-element={true}
            accessibility-label={t('common.close')}
            accessibility-traits="button"
            bindtap={() => {
              void handleLeaveRoom();
            }}
          >
            <NavIcon name="close" size={18} color="var(--color-01)" />
          </view>
        </view>

        {!activeRoom && (
          <view className="minigame-seg-row">
            <view
              className={
                sheetMode === 'create'
                  ? 'minigame-seg-btn ludo-seg-btn--active'
                  : 'minigame-seg-btn'
              }
              accessibility-element={true}
              accessibility-label={t('minigame.createRoomBtn')}
              accessibility-traits={sheetMode === 'create' ? 'selected' : 'button'}
              bindtap={() => {
                setSheetMode('create');
                setErrorMsg('');
              }}
            >
              <text
                className={
                  sheetMode === 'create'
                    ? 'minigame-seg-text ludo-seg-text--active'
                    : 'minigame-seg-text'
                }
              >
                {t('minigame.createRoomBtn')}
              </text>
            </view>
            <view
              className={
                sheetMode === 'join'
                  ? 'minigame-seg-btn ludo-seg-btn--active'
                  : 'minigame-seg-btn'
              }
              accessibility-element={true}
              accessibility-label={t('minigame.joinRoomBtn')}
              accessibility-traits={sheetMode === 'join' ? 'selected' : 'button'}
              bindtap={() => {
                setSheetMode('join');
                setErrorMsg('');
              }}
            >
              <text
                className={
                  sheetMode === 'join'
                    ? 'minigame-seg-text ludo-seg-text--active'
                    : 'minigame-seg-text'
                }
              >
                {t('minigame.joinRoomBtn')}
              </text>
            </view>
          </view>
        )}

        {errorMsg ? (
          <view className="status-banner status-banner--error">
            <text className="status-banner-text status-banner-text--error">{errorMsg}</text>
          </view>
        ) : null}

        {infoMsg ? (
          <view className="status-banner status-banner--success">
            <text className="status-banner-text status-banner-text--success">{infoMsg}</text>
          </view>
        ) : null}

        {activeRoom ? (
          <scroll-view className="minigame-lobby-scroll" scroll-orientation="vertical">
            <view className="minigame-lobby-body">
              <view className="minigame-code-box">
                <view className="minigame-code-col">
                  <text className="minigame-code-label">{t('minigame.roomCodeLabel')}</text>
                  <text className="minigame-code-value">{activeRoom.code}</text>
                </view>
                <view
                  className="btn-outline"
                  accessibility-element={true}
                  accessibility-label={t('minigame.copyCode')}
                  accessibility-traits="button"
                  bindtap={() => {
                    void handleCopy();
                  }}
                >
                  <NavIcon name="copy" size={14} color="var(--color-01)" />
                  <text className="btn-outline-text">
                    {codeCopied ? t('minigame.codeCopied') : t('minigame.copyCode')}
                  </text>
                </view>
              </view>

              <text className="minigame-lobby-meta">
                {`${getModeName(activeRoom.mode)} | ${getThemeName(activeRoom.boardTheme)} | ${t(
                  'minigame.waitingPlayers',
                  {
                    current: activeRoom.players.length,
                    max: activeRoom.maxPlayers,
                  },
                )}`}
              </text>

              <view className="minigame-seat-list">
                {activeRoom.players.map((p) => (
                  <view key={p.id} className="minigame-seat-row">
                    <view className="minigame-seat-info">
                      <text className="minigame-seat-name" text-maxline="1">
                        {p.displayName}
                      </text>
                      <text className="minigame-seat-sub">
                        {t('minigame.ludo.seatLabel', {
                          color: SEAT_COLOR_NAMES_VI[p.seatColor] ?? p.seatColor,
                        })}
                      </text>
                    </view>
                    <view className="minigame-seat-badges">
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

              <text className="muted-text">{t('minigame.ludo.fillAiHint')}</text>

              <view className="minigame-lobby-actions">
                {isHost && (
                  <view
                    className="btn-outline"
                    accessibility-element={true}
                    accessibility-label={t('minigame.ludo.updateConfig')}
                    accessibility-traits="button"
                    bindtap={() => {
                      void handleSyncConfig();
                    }}
                  >
                    <text className="btn-outline-text">{t('minigame.ludo.updateConfig')}</text>
                  </view>
                )}

                {activeRoom.status === 'playing' ? (
                  <view
                    className="btn-primary ludo-primary-cta"
                    accessibility-element={true}
                    accessibility-label={t('minigame.ludo.enterBoardBtn')}
                    accessibility-traits="button"
                    bindtap={() => launchRoom(activeRoom)}
                  >
                    <text className="btn-primary-text">{t('minigame.ludo.enterBoardBtn')}</text>
                  </view>
                ) : isHost ? (
                  <view
                    className="btn-primary ludo-primary-cta"
                    accessibility-element={true}
                    accessibility-label={t('minigame.ludo.startMatchBtn')}
                    accessibility-traits="button"
                    bindtap={() => {
                      void handleStartRoom();
                    }}
                  >
                    <text className="btn-primary-text">{t('minigame.ludo.startMatchBtn')}</text>
                  </view>
                ) : null}

                {isHost ? (
                  <view
                    className="btn-outline"
                    accessibility-element={true}
                    accessibility-label={t('minigame.ludo.deleteRoomBtn')}
                    accessibility-traits="button"
                    bindtap={() => {
                      void handleDeleteRoom();
                    }}
                  >
                    <text className="btn-outline-text">{t('minigame.ludo.deleteRoomBtn')}</text>
                  </view>
                ) : (
                  <view
                    className="btn-outline"
                    accessibility-element={true}
                    accessibility-label={t('minigame.leaveRoomBtn')}
                    accessibility-traits="button"
                    bindtap={() => {
                      void handleLeaveRoom();
                    }}
                  >
                    <text className="btn-outline-text">{t('minigame.leaveRoomBtn')}</text>
                  </view>
                )}
              </view>
            </view>
          </scroll-view>
        ) : sheetMode === 'create' ? (
          <view className="minigame-lobby-body">
            <text className="minigame-lobby-meta">
              {`${getModeName(mode)} | ${getThemeName(boardTheme)} | ${t(
                'minigame.ludo.playersValue',
                { count: maxPlayers },
              )}`}
            </text>
            <text className="muted-text">{t('minigame.ludo.fillAiHint')}</text>
            <view
              className="btn-primary ludo-primary-cta"
              accessibility-element={true}
              accessibility-label={t('minigame.createAction')}
              accessibility-traits="button"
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
          <scroll-view className="minigame-lobby-scroll" scroll-orientation="vertical">
            <view className="minigame-lobby-body">
              <view className="minigame-join-row">
                <LynxInput
                  label={t('minigame.roomCodeLabel')}
                  value={roomCodeInput}
                  placeholder={t('minigame.roomCodePlaceholder')}
                  onChange={setRoomCodeInput}
                  confirmType="done"
                  onConfirm={() => {
                    void handleJoinByCode();
                  }}
                />
                <view
                  className="btn-primary ludo-primary-cta"
                  accessibility-element={true}
                  accessibility-label={t('minigame.joinAction')}
                  accessibility-traits="button"
                  bindtap={() => {
                    void handleJoinByCode();
                  }}
                >
                  <text className="btn-primary-text">
                    {busy ? t('minigame.joiningRoom') : t('minigame.joinAction')}
                  </text>
                </view>
              </view>

              <text className="minigame-config-label">{t('minigame.openRoomsHeading')}</text>
              {loadingRooms ? (
                <view className="skeleton-block minigame-lb-skel-row" />
              ) : openRooms.length === 0 ? (
                <text className="muted-text">{t('minigame.ludo.noOpenRooms')}</text>
              ) : (
                <view className="minigame-room-list">
                  {openRooms.map((r) => (
                    <view key={r.id} className="minigame-room-item">
                      <view className="minigame-room-item-info">
                        <text className="minigame-room-code">#{r.code}</text>
                        <text className="minigame-room-sub">
                          {`${getModeName(r.mode)} | ${r.players.length}/${r.maxPlayers}`}
                        </text>
                      </view>
                      <view
                        className="btn-outline"
                        accessibility-element={true}
                        accessibility-label={t('minigame.joinAction')}
                        accessibility-traits="button"
                        bindtap={() => {
                          void handleJoinByCode(r.code);
                        }}
                      >
                        <text className="btn-outline-text">{t('minigame.joinAction')}</text>
                      </view>
                    </view>
                  ))}
                </view>
              )}
            </view>
          </scroll-view>
        )}
      </view>
    </view>
  );
});
