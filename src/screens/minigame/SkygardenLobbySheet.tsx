import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

import {
  SKYGARDEN_MODE_OPTIONS,
  createSkygardenRoom,
  deleteSkygardenRoom,
  getSkygardenRoom,
  joinSkygardenRoom,
  leaveSkygardenRoom,
  listSkygardenRooms,
  startSkygardenRoom,
  updateSkygardenRoomConfig,
  type SkygardenAiDifficulty,
  type SkygardenGameMode,
  type SkygardenPlayerCount,
  type SkygardenRoomSummary,
} from '../../api/skygardenMinigame';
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

export type SkygardenLobbySheetMode = 'create' | 'join';

const SKYGARDEN_SEAT_OPTIONS: readonly number[] = [2, 3, 4];
const ONLINE_MODE_OPTIONS = SKYGARDEN_MODE_OPTIONS.filter((m) => m.id !== 'zen_garden');

export interface SkygardenLobbySheetProps {
  open: boolean;
  initialMode: SkygardenLobbySheetMode;
  initialRoom?: SkygardenRoomSummary | null;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mode: SkygardenGameMode;
  maxPlayers: SkygardenPlayerCount;
  aiDifficulty: SkygardenAiDifficulty;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: SkygardenRoomSummary) => void;
  onClose: () => void;
}

function getModeName(mode: SkygardenGameMode): string {
  return SKYGARDEN_MODE_OPTIONS.find((m) => m.id === mode)?.nameVi ?? mode;
}

export const SkygardenLobbySheet = memo(function SkygardenLobbySheet({
  open,
  initialMode,
  initialRoom = null,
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
}: SkygardenLobbySheetProps) {
  if (__MAIN_THREAD__) return null;

  const defaultOnlineMode: SkygardenGameMode =
    mode === 'coop_beanstalk' ? 'coop_beanstalk' : 'harvest_festival';
  const [draftMode, setDraftMode] = useState<SkygardenGameMode>(defaultOnlineMode);
  const [draftMaxPlayers, setDraftMaxPlayers] = useState<SkygardenPlayerCount>(maxPlayers);
  const [draftDifficulty, setDraftDifficulty] = useState<SkygardenAiDifficulty>(aiDifficulty);

  useEffect(() => {
    if (open) {
      setDraftMode(mode === 'coop_beanstalk' ? 'coop_beanstalk' : 'harvest_festival');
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
  } = useLobbyRoomController<SkygardenRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
    listRooms: () => listSkygardenRooms(authToken, guestToken),
    getRoom: (roomId) => getSkygardenRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveSkygardenRoom(roomId, authToken, guestToken),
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
      const created = await createSkygardenRoom(
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: draftMode,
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
        const joined = await joinSkygardenRoom(target, authToken, guestToken, pwd);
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
        'skygarden',
        { mode: draftMode, maxPlayers: draftMaxPlayers },
        authToken,
        guestToken,
        {
          listRooms: () => listSkygardenRooms(authToken, guestToken),
          joinRoom: (code) => joinSkygardenRoom(code, authToken, guestToken),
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
          'skygarden',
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
          'skygarden',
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
        const updated = await updateSkygardenRoomConfig(
          activeRoom.id,
          {
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.mode ? { mode: patch.mode as SkygardenGameMode } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers as SkygardenPlayerCount } : {}),
            ...(patch.difficulty
              ? { aiDifficulty: patch.difficulty as SkygardenAiDifficulty }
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
      const started = await startSkygardenRoom(activeRoom.id, authToken, guestToken, true);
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
      await deleteSkygardenRoom(activeRoom.id, authToken, guestToken);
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
  const modeOptions: UnifiedChipOption<SkygardenGameMode>[] = ONLINE_MODE_OPTIONS.map((m) => ({
    value: m.id,
    label: m.nameVi,
  }));

  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: `Vườn #${p.seatIndex + 1}`,
        isHost: p.isHost,
        isBot: p.isAi,
        ready: p.ready,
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
      <view className="minigame-lobby-sheet skygarden-lobby-sheet" catchtap={() => {}}>
        <view className="minigame-lobby-header">
          <view className="minigame-lobby-title-row">
            <NavIcon name="sprout" size={18} color="#0284c7" filled={true} />
            <text className="minigame-lobby-title" text-maxline="1">
              {activeRoom
                ? t('minigame.skygarden.lobbyRoomTitle', { code: activeRoom.code })
                : sheetMode === 'create'
                  ? t('minigame.skygarden.lobbyCreateTitle')
                  : t('minigame.skygarden.lobbyJoinTitle')}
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
            {(['create', 'join'] as const).map((tab) => (
              <view
                key={tab}
                className={
                  sheetMode === tab
                    ? 'minigame-seg-btn skygarden-seg-btn--active'
                    : 'minigame-seg-btn'
                }
                bindtap={() => {
                  setSheetMode(tab);
                  setErrorMsg('');
                }}
              >
                <text
                  className={
                    sheetMode === tab
                      ? 'minigame-seg-text skygarden-seg-text--active'
                      : 'minigame-seg-text'
                  }
                >
                  {tab === 'create' ? t('minigame.createRoomBtn') : t('minigame.joinRoomBtn')}
                </text>
              </view>
            ))}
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
                  game="skygarden"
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
                  {`${getModeName(activeRoom.mode)} | ${t('minigame.waitingPlayers', {
                    current: activeRoom.players.length,
                    max: activeRoom.maxPlayers,
                  })}`}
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
                    modeLabel={t('minigame.skygarden.modeLabel')}
                    modeOptions={modeOptions}
                    initialMode={activeRoom.mode}
                    seatOptions={SKYGARDEN_SEAT_OPTIONS}
                    initialSeats={activeRoom.maxPlayers}
                    difficultyOptions={difficultyOptions}
                    initialDifficulty={activeRoom.aiDifficulty}
                    onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                  />
                )}

                <text className="muted-text">{t('minigame.skygarden.fillAiHint')}</text>

                <view className="minigame-lobby-actions">
                  {activeRoom.status === 'playing' ? (
                    <view
                      className="btn-primary skygarden-primary-cta"
                      bindtap={() => launchRoom(activeRoom)}
                    >
                      <text className="btn-primary-text">
                        {t('minigame.skygarden.enterGardenBtn')}
                      </text>
                    </view>
                  ) : isHost ? (
                    <view
                      className={
                        busy
                          ? 'btn-primary skygarden-primary-cta btn-primary--disabled'
                          : 'btn-primary skygarden-primary-cta'
                      }
                      bindtap={() => void handleStartRoom()}
                    >
                      <text className="btn-primary-text">
                        {t('minigame.skygarden.startMatchBtn')}
                      </text>
                    </view>
                  ) : null}

                  {isHost ? (
                    <view className="btn-danger" bindtap={() => void handleDeleteRoom()}>
                      <text className="btn-danger-text">
                        {t('minigame.skygarden.deleteRoomBtn')}
                      </text>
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
                  modeLabel={t('minigame.skygarden.modeLabel')}
                  modeOptions={modeOptions}
                  selectedMode={draftMode}
                  onSelectMode={setDraftMode}
                  seatOptions={SKYGARDEN_SEAT_OPTIONS}
                  selectedSeats={draftMaxPlayers}
                  onSelectSeats={(n) => setDraftMaxPlayers(n as SkygardenPlayerCount)}
                  difficultyOptions={difficultyOptions}
                  selectedDifficulty={draftDifficulty}
                  onSelectDifficulty={(d) => setDraftDifficulty(d as SkygardenAiDifficulty)}
                />
              </view>

              <view className="unified-lobby-col-side">
                <view className="skygarden-lobby-preview">
                  <image
                    className="skygarden-lobby-preview-bg"
                    src={
                      draftMode === 'coop_beanstalk'
                        ? './minigames/skygarden/backdrop-cosmos.webp'
                        : './minigames/skygarden/backdrop-sunset.webp'
                    }
                    mode="aspectFill"
                  />
                  <view className="skygarden-lobby-preview-scrim" />
                  <view className="skygarden-lobby-preview-row">
                    <view className="skygarden-lynx-crop" style={{ width: '44px', height: '44px' }}>
                      <image
                        src="./minigames/skygarden/npcs-modes-sheet.webp"
                        mode="scaleToFill"
                        style={{
                          position: 'absolute',
                          width: '176px',
                          height: '132px',
                          left: draftMode === 'coop_beanstalk' ? '-88px' : '-44px',
                          top: '-44px',
                        }}
                      />
                    </view>
                    <view className="skygarden-lobby-preview-copy">
                      <text className="skygarden-lobby-preview-title" text-maxline="1">
                        {getModeName(draftMode)}
                      </text>
                      <text className="skygarden-lobby-preview-sub" text-maxline="1">
                        {t('minigame.skygarden.playersValue', { count: draftMaxPlayers })}
                      </text>
                    </view>
                  </view>
                </view>
                <text className="muted-text">{t('minigame.skygarden.fillAiHint')}</text>
                <view
                  className={
                    busy
                      ? 'btn-primary skygarden-primary-cta btn-primary--disabled'
                      : 'btn-primary skygarden-primary-cta'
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
                  metaText: getModeName(r.mode),
                  playerCount: r.players.length,
                  maxPlayers: r.maxPlayers,
                }))}
                loadingRooms={loadingRooms}
                emptyRoomsText={t('minigame.skygarden.noOpenRooms')}
                onRefreshRooms={() => void refreshOpenRooms()}
                primaryBtnClass="btn-primary skygarden-primary-cta"
              />
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
