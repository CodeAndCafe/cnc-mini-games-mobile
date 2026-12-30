import { memo, useCallback } from '@lynx-js/react';

import {
  KITTENS_AVATAR_OPTIONS,
  KITTENS_MODE_OPTIONS,
  KITTENS_TABLE_THEME_OPTIONS,
  createKittensRoom,
  getKittensRoom,
  joinKittensRoom,
  leaveKittensRoom,
  listKittensRooms,
  startKittensRoom,
  updateKittensRoomConfig,
  type KittensAiDifficulty,
  type KittensAvatarId,
  type KittensGameMode,
  type KittensPlayerCount,
  type KittensRoomSummary,
  type KittensTableThemeId,
  type KittensTurnTimeoutSec,
} from '../../api/kittensMinigame';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import type { LanguageCode } from '../../types/models';
import type { TranslateFn } from '../../utils/time';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type KittensLobbySheetMode = 'create' | 'join';

export interface KittensLobbySheetProps {
  open: boolean;
  initialMode: KittensLobbySheetMode;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mode: KittensGameMode;
  maxPlayers: KittensPlayerCount;
  turnTimeoutSec: KittensTurnTimeoutSec;
  aiDifficulty: KittensAiDifficulty;
  tableTheme: KittensTableThemeId;
  avatarId: KittensAvatarId;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: KittensRoomSummary) => void;
  onClose: () => void;
}

function getModeName(mode: KittensGameMode, _locale: LanguageCode): string {
  const m = KITTENS_MODE_OPTIONS.find((item) => item.id === mode);
  return m ? m.nameVi : mode;
}

function getAvatarName(avatarId: KittensAvatarId, _locale: LanguageCode): string {
  const av = KITTENS_AVATAR_OPTIONS.find((item) => item.id === avatarId);
  return av ? av.nameVi : avatarId;
}

function getThemeName(themeId: KittensTableThemeId, _locale: LanguageCode): string {
  const th = KITTENS_TABLE_THEME_OPTIONS.find((item) => item.id === themeId);
  return th ? th.nameVi : themeId;
}

export const KittensLobbySheet = memo(function KittensLobbySheet({
  open,
  initialMode,
  t,
  locale,
  authToken,
  guestToken,
  selfPlayerId,
  mode: gameMode,
  maxPlayers,
  turnTimeoutSec,
  aiDifficulty,
  tableTheme,
  avatarId,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: KittensLobbySheetProps) {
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
  } = useLobbyRoomController<KittensRoomSummary>({
    open,
    initialMode,
    listRooms: () => listKittensRooms(authToken, guestToken),
    getRoom: (roomId) => getKittensRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveKittensRoom(roomId, authToken, guestToken),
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
      const created = await createKittensRoom(
        {
          mode: gameMode,
          maxPlayers,
          tableTheme,
          avatarId,
          isSoloAi: false,
          aiDifficulty,
          turnTimeoutSec,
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
    gameMode,
    maxPlayers,
    tableTheme,
    avatarId,
    aiDifficulty,
    turnTimeoutSec,
    authToken,
    guestToken,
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
        const joined = await joinKittensRoom(target, { avatarId }, authToken, guestToken);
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
    [busy, roomCodeInput, avatarId, authToken, guestToken, launchRoom, setActiveRoom, setBusy, setErrorMsg, t],
  );

  const handleSyncAvatar = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await updateKittensRoomConfig(
        activeRoom.id,
        { avatarId, tableTheme },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.kittens.avatarUpdated'));
    } catch {
      setErrorMsg(t('minigame.roomErrorGeneric'));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, avatarId, tableTheme, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t]);

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startKittensRoom(activeRoom.id, authToken, guestToken, true);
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
              ? t('minigame.kittens.lobbyRoomTitle', { code: activeRoom.code })
              : sheetMode === 'create'
                ? t('minigame.kittens.lobbyCreateTitle')
                : t('minigame.kittens.lobbyJoinTitle')}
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
                  <text className="kittens-lobby-tag-text">
                    {getModeName(activeRoom.mode, locale)}
                  </text>
                </view>
                <view className="kittens-lobby-tag">
                  <text className="kittens-lobby-tag-text">
                    {getThemeName(activeRoom.tableTheme, locale)}
                  </text>
                </view>
                <view className="kittens-lobby-tag">
                  <text className="kittens-lobby-tag-text">
                    {t('minigame.kittens.turnTimerVal', { sec: activeRoom.turnTimeoutSec })}
                  </text>
                </view>
                <view className="kittens-lobby-tag">
                  <text className="kittens-lobby-tag-text">
                    {t('minigame.kittens.nopeWindowInfo')}
                  </text>
                </view>
                {activeRoom.maxPlayers >= 6 && (
                  <view className="kittens-lobby-tag kittens-lobby-tag--party">
                    <text className="kittens-lobby-tag-text kittens-lobby-tag-text--party">
                      {t('minigame.kittens.partyPackBadge')}
                    </text>
                  </view>
                )}
              </view>
            </view>

            <text className="minigame-config-label">
              {t('minigame.waitingPlayers', {
                current: activeRoom.players.length,
                max: activeRoom.maxPlayers,
              })}
            </text>

            <scroll-view className="kittens-lobby-players-scroll" scroll-orientation="vertical">
              <view className="minigame-room-players">
                {activeRoom.players.map((p, idx) => (
                  <view key={p.id || `seat-${idx}`} className="minigame-room-player-row">
                    <view className="kittens-lobby-player-meta">
                      <text className="minigame-room-player-name" text-maxline="1">
                        {p.displayName}
                      </text>
                      <text className="kittens-lobby-player-sub" text-maxline="1">
                        {`${t('minigame.kittens.seatLabel', {
                          seat: p.seatIndex + 1,
                        })} | ${getAvatarName(p.avatarId, locale)}`}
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
            </scroll-view>

            <text className="muted-text minigame-lobby-hint">
              {t('minigame.kittens.fillAiHint')}
            </text>

            <view className="minigame-lobby-actions">
              <view className="btn-outline" bindtap={() => { void handleSyncAvatar(); }}>
                <text className="btn-outline-text">{t('minigame.kittens.updateAvatar')}</text>
              </view>

              {activeRoom.status === 'playing' ? (
                <view
                  className="btn-primary kittens-play-primary"
                  bindtap={() => launchRoom(activeRoom)}
                >
                  <text className="btn-primary-text">{t('minigame.kittens.enterTableBtn')}</text>
                </view>
              ) : isHost ? (
                <view
                  className={
                    busy
                      ? 'btn-primary kittens-play-primary btn-primary--disabled'
                      : 'btn-primary kittens-play-primary'
                  }
                  bindtap={() => { void handleStartRoom(); }}
                >
                  <text className="btn-primary-text">{t('minigame.kittens.startMatchBtn')}</text>
                </view>
              ) : null}

              <view className="btn-danger" bindtap={() => { void handleLeaveRoom(); }}>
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
                      ? 'minigame-seg-btn kittens-seg-btn--active'
                      : 'minigame-seg-btn'
                  }
                  bindtap={() => setSheetMode(tab)}
                >
                  <text
                    className={
                      sheetMode === tab
                        ? 'minigame-seg-text kittens-seg-text--active'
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
                  {`${getModeName(gameMode, locale)} | ${getThemeName(tableTheme, locale)} | ${t(
                    'minigame.kittens.playersValue',
                    { count: maxPlayers },
                  )} | ${t('minigame.kittens.turnTimerVal', { sec: turnTimeoutSec })}`}
                </text>
                <view
                  className={
                    busy
                      ? 'btn-primary kittens-play-primary btn-primary--disabled'
                      : 'btn-primary kittens-play-primary'
                  }
                  bindtap={() => { void handleCreateRoom(); }}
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
                  onConfirm={() => { void handleJoinByCode(); }}
                />
                <view
                  className={
                    busy
                      ? 'btn-primary kittens-play-primary btn-primary--disabled'
                      : 'btn-primary kittens-play-primary'
                  }
                  bindtap={() => { void handleJoinByCode(); }}
                >
                  <text className="btn-primary-text">
                    {busy ? t('minigame.joiningRoom') : t('minigame.joinAction')}
                  </text>
                </view>

                <text className="minigame-config-label">{t('minigame.openRoomsHeading')}</text>
                {loadingRooms ? (
                  <text className="muted-text">{t('common.loading')}</text>
                ) : openRooms.length === 0 ? (
                  <text className="muted-text">{t('minigame.kittens.noOpenRooms')}</text>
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
                              {`${getModeName(room.mode, locale)} | ${room.players.length}/${room.maxPlayers}`}
                            </text>
                          </view>
                          <view
                            className="btn-outline minigame-join-small-btn"
                            bindtap={() => { void handleJoinByCode(room.code); }}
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
