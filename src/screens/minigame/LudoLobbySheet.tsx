import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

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
import {
  getLobbyErrorKind,
  kickGameRoomPlayer,
  quickJoinGameRoom,
  toggleGameRoomReady,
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

export type LudoLobbySheetMode = 'create' | 'join';

const LUDO_SEAT_OPTIONS: readonly number[] = [2, 3, 4];

const SEAT_COLOR_HEX: Record<LudoSeatColor, string> = {
  red: '#dc2626',
  yellow: '#d97706',
  green: '#059669',
  blue: '#2563eb',
};

const SEAT_COLOR_NAMES_VI: Record<LudoSeatColor, string> = {
  red: 'Đỏ',
  yellow: 'Vàng',
  green: 'Xanh Lá',
  blue: 'Xanh Dương',
};

export interface LudoLobbySheetProps {
  open: boolean;
  initialMode: LudoLobbySheetMode;
  initialRoom?: LudoRoomSummary | null;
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

function getModeName(mode: LudoGameMode): string {
  return LUDO_MODE_OPTIONS.find((m) => m.id === mode)?.nameVi ?? mode;
}

function getThemeName(boardTheme: LudoBoardTheme): string {
  return LUDO_THEME_OPTIONS.find((th) => th.id === boardTheme)?.nameVi ?? boardTheme;
}

export const LudoLobbySheet = memo(function LudoLobbySheet({
  open,
  initialMode,
  initialRoom = null,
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

  const [draftMode, setDraftMode] = useState<LudoGameMode>(mode);
  const [draftMaxPlayers, setDraftMaxPlayers] = useState<LudoPlayerCount>(maxPlayers);
  const [draftDifficulty, setDraftDifficulty] = useState<LudoAiDifficulty>(aiDifficulty);

  useEffect(() => {
    if (open) {
      setDraftMode(mode);
      setDraftMaxPlayers(maxPlayers);
      setDraftDifficulty(aiDifficulty);
    }
  }, [open, mode, maxPlayers, aiDifficulty]);

  const {
    sheetMode,
    setSheetMode,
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
  } = useLobbyRoomController<LudoRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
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
    setInfoMsg('');
    try {
      const created = await createLudoRoom(
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: draftMode,
          boardTheme,
          maxPlayers: draftMaxPlayers,
          isSoloAi: false,
          aiDifficulty: draftDifficulty,
        },
        authToken,
        guestToken,
      );
      setActiveRoom(created);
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
    boardTheme,
    draftMaxPlayers,
    draftDifficulty,
    authToken,
    guestToken,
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
        const joined = await joinLudoRoom(target, authToken, guestToken, pwd);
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
        'ludo',
        { mode: draftMode, boardTheme, maxPlayers: draftMaxPlayers },
        authToken,
        guestToken,
        {
          listRooms: () => listLudoRooms(authToken, guestToken),
          joinRoom: (code) => joinLudoRoom(code, authToken, guestToken),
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
    boardTheme,
    draftMaxPlayers,
    authToken,
    guestToken,
    launchRoom,
    setActiveRoom,
    setBusy,
    setErrorMsg,
    setInfoMsg,
    t,
  ]);

  const handleToggleReady = useCallback(
    async (nextReady: boolean) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      try {
        const updated = await toggleGameRoomReady(
          'ludo',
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
          'ludo',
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
        const updated = await updateLudoRoomConfig(
          activeRoom.id,
          {
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers as LudoPlayerCount } : {}),
            ...(patch.mode ? { mode: patch.mode as LudoGameMode } : {}),
            boardTheme,
            ...(patch.difficulty ? { aiDifficulty: patch.difficulty as LudoAiDifficulty } : {}),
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
    [activeRoom, busy, boardTheme, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t],
  );

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startLudoRoom(activeRoom.id, authToken, guestToken, true);
      launchRoom(started);
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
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
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, onClose, t]);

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
  const modeOptions: UnifiedChipOption<LudoGameMode>[] = LUDO_MODE_OPTIONS.map((m) => ({
    value: m.id,
    label: m.nameVi,
  }));

  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: t('minigame.ludo.seatLabel', {
          color: SEAT_COLOR_NAMES_VI[p.seatColor] ?? p.seatColor,
        }),
        isHost: p.isHost,
        isBot: p.isAi,
        ready: p.ready,
        dotColor: SEAT_COLOR_HEX[p.seatColor] ?? '#059669',
      }))
    : [];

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
            <text className="minigame-lobby-title" text-maxline="1">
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

        <scroll-view className="unified-lobby-scroll" scroll-orientation="vertical">
          {activeRoom ? (
            <view className="minigame-lobby-body unified-lobby-columns">
              <view className="unified-lobby-col-main">
                <LobbyWaitingHeader
                  t={t}
                  game="ludo"
                  roomCode={activeRoom.code}
                  roomName={activeRoom.name}
                  isPrivate={activeRoom.isPrivate}
                  hasPassword={activeRoom.hasPassword}
                  codeCopied={codeCopied}
                  linkCopied={linkCopied}
                  onCopyCode={() => void handleCopy()}
                  onCopyInviteLink={(url) => void handleCopyLink(url)}
                />

                <text className="minigame-lobby-meta">
                  {`${getModeName(activeRoom.mode)} | ${getThemeName(activeRoom.boardTheme)} | ${t(
                    'minigame.waitingPlayers',
                    {
                      current: activeRoom.players.length,
                      max: activeRoom.maxPlayers,
                    },
                  )}`}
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
                    modeLabel={t('minigame.ludo.modeLabel')}
                    modeOptions={modeOptions}
                    initialMode={activeRoom.mode}
                    seatOptions={LUDO_SEAT_OPTIONS}
                    initialSeats={activeRoom.maxPlayers}
                    difficultyOptions={difficultyOptions}
                    initialDifficulty={activeRoom.aiDifficulty}
                    onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                  />
                )}

                <text className="muted-text">{t('minigame.ludo.fillAiHint')}</text>

                <view className="minigame-lobby-actions">
                  {activeRoom.status === 'playing' ? (
                    <view
                      className="btn-primary ludo-primary-cta"
                      bindtap={() => launchRoom(activeRoom)}
                    >
                      <text className="btn-primary-text">{t('minigame.ludo.enterBoardBtn')}</text>
                    </view>
                  ) : isHost ? (
                    <view
                      className={
                        busy
                          ? 'btn-primary ludo-primary-cta btn-primary--disabled'
                          : 'btn-primary ludo-primary-cta'
                      }
                      bindtap={() => void handleStartRoom()}
                    >
                      <text className="btn-primary-text">{t('minigame.ludo.startMatchBtn')}</text>
                    </view>
                  ) : null}

                  {isHost ? (
                    <view className="btn-danger" bindtap={() => void handleDeleteRoom()}>
                      <text className="btn-danger-text">{t('minigame.ludo.deleteRoomBtn')}</text>
                    </view>
                  ) : (
                    <view className="btn-danger" bindtap={() => void handleLeaveRoom()}>
                      <text className="btn-danger-text">{t('minigame.leaveRoomBtn')}</text>
                    </view>
                  )}
                </view>
              </view>
            </view>
          ) : sheetMode === 'create' ? (
            <view className="minigame-lobby-body unified-lobby-columns">
              <view className="unified-lobby-col-main">
                <LobbyCreateMetaFields
                  t={t}
                  roomName={roomNameInput}
                  onChangeRoomName={setRoomNameInput}
                  isPrivate={isPrivateRoom}
                  onChangeIsPrivate={setIsPrivateRoom}
                  password={createPasswordInput}
                  onChangePassword={setCreatePasswordInput}
                  modeLabel={t('minigame.ludo.modeLabel')}
                  modeOptions={modeOptions}
                  selectedMode={draftMode}
                  onSelectMode={setDraftMode}
                  seatOptions={LUDO_SEAT_OPTIONS}
                  selectedSeats={draftMaxPlayers}
                  onSelectSeats={(n) => setDraftMaxPlayers(n as LudoPlayerCount)}
                  difficultyOptions={difficultyOptions}
                  selectedDifficulty={draftDifficulty}
                  onSelectDifficulty={(d) => setDraftDifficulty(d as LudoAiDifficulty)}
                />
              </view>

              <view className="unified-lobby-col-side">
                <text className="minigame-lobby-meta">
                  {`${getModeName(draftMode)} | ${getThemeName(boardTheme)} | ${t(
                    'minigame.ludo.playersValue',
                    { count: draftMaxPlayers },
                  )}`}
                </text>
                <text className="muted-text">{t('minigame.ludo.fillAiHint')}</text>
                <view
                  className={
                    busy
                      ? 'btn-primary ludo-primary-cta btn-primary--disabled'
                      : 'btn-primary ludo-primary-cta'
                  }
                  bindtap={() => void handleCreateRoom()}
                >
                  <text className="btn-primary-text">
                    {busy ? t('minigame.creatingRoom') : t('minigame.createAction')}
                  </text>
                </view>
              </view>
            </view>
          ) : (
            <view className="minigame-lobby-body">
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
                openRooms={openRooms.map((r) => ({
                  id: r.id,
                  code: r.code,
                  name: r.name,
                  hasPassword: r.hasPassword,
                  isPrivate: r.isPrivate,
                  metaText: `${getModeName(r.mode)} | ${getThemeName(r.boardTheme)}`,
                  playerCount: r.players.length,
                  maxPlayers: r.maxPlayers,
                }))}
                loadingRooms={loadingRooms}
                emptyRoomsText={t('minigame.ludo.noOpenRooms')}
                onRefreshRooms={() => void refreshOpenRooms()}
                primaryBtnClass="btn-primary ludo-primary-cta"
              />
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
