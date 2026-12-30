import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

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

export type BomberLobbySheetMode = 'create' | 'join';

const BOMBER_SEAT_OPTIONS: readonly number[] = [2, 3, 4];

export interface BomberLobbySheetProps {
  open: boolean;
  initialMode: BomberLobbySheetMode;
  initialRoom?: BomberRoomSummary | null;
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
  initialRoom = null,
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

  const [draftMapId, setDraftMapId] = useState<BomberMapId>(mapId);
  const [draftMaxPlayers, setDraftMaxPlayers] = useState<BomberPlayerCount>(maxPlayers);
  const [draftDifficulty, setDraftDifficulty] = useState<BomberAiDifficulty>(aiDifficulty);

  useEffect(() => {
    if (open) {
      setDraftMapId(mapId);
      setDraftMaxPlayers(maxPlayers);
      setDraftDifficulty(aiDifficulty);
    }
  }, [open, mapId, maxPlayers, aiDifficulty]);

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
  } = useLobbyRoomController<BomberRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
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
    setInfoMsg('');
    try {
      const created = await createBomberRoom(
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: 'online_pvp',
          mapId: draftMapId,
          characterId,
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
    draftMapId,
    characterId,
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
        const joined = await joinBomberRoom(
          target,
          { characterId, ...(pwd ? { password: pwd } : {}) },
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
      characterId,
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
        'bomber',
        { mapId: draftMapId, characterId, maxPlayers: draftMaxPlayers },
        authToken,
        guestToken,
        {
          listRooms: () => listBomberRooms(authToken, guestToken),
          joinRoom: (code) => joinBomberRoom(code, { characterId }, authToken, guestToken),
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
    draftMapId,
    characterId,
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

  const handleSyncConfig = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await updateBomberRoomConfig(
        activeRoom.id,
        { mapId: draftMapId, characterId },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.bomber.configUpdated'));
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [
    activeRoom,
    busy,
    draftMapId,
    characterId,
    authToken,
    guestToken,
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
          'bomber',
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
          'bomber',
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
        const updated = await updateBomberRoomConfig(
          activeRoom.id,
          {
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers as BomberPlayerCount } : {}),
            ...(patch.mode ? { mapId: patch.mode as BomberMapId } : {}),
            ...(patch.difficulty
              ? { aiDifficulty: patch.difficulty as BomberAiDifficulty }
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
      const started = await startBomberRoom(activeRoom.id, authToken, guestToken, true);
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
      await deleteBomberRoom(activeRoom.id, authToken, guestToken);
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
  const mapOptions: UnifiedChipOption<BomberMapId>[] = BOMBER_MAP_OPTIONS.map((m) => ({
    value: m.id,
    label: m.nameVi,
  }));

  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: `${t('minigame.bomber.seatLabel', {
          seat: p.seatIndex + 1,
        })} | ${getCharacterName(p.characterId)}`,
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

        <scroll-view className="unified-lobby-scroll" scroll-orientation="vertical">
          {activeRoom ? (
            <view className="minigame-lobby-body unified-lobby-columns">
              <view className="unified-lobby-col-main">
                <LobbyWaitingHeader
                  t={t}
                  game="bomber"
                  roomCode={activeRoom.code}
                  roomName={activeRoom.name}
                  isPrivate={activeRoom.isPrivate}
                  hasPassword={activeRoom.hasPassword}
                  codeCopied={codeCopied}
                  linkCopied={linkCopied}
                  onCopyCode={() => void handleCopy()}
                  onCopyInviteLink={(url) => void handleCopyLink(url)}
                />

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
                    modeLabel={t('minigame.bomber.mapLabel')}
                    modeOptions={mapOptions}
                    initialMode={activeRoom.mapId}
                    seatOptions={BOMBER_SEAT_OPTIONS}
                    initialSeats={activeRoom.maxPlayers}
                    difficultyOptions={difficultyOptions}
                    initialDifficulty={activeRoom.aiDifficulty}
                    onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                  />
                )}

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
                    bindtap={() => {
                      setSheetMode(tab);
                      setErrorMsg('');
                    }}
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
                      modeLabel={t('minigame.bomber.mapLabel')}
                      modeOptions={mapOptions}
                      selectedMode={draftMapId}
                      onSelectMode={setDraftMapId}
                      seatOptions={BOMBER_SEAT_OPTIONS}
                      selectedSeats={draftMaxPlayers}
                      onSelectSeats={(n) => setDraftMaxPlayers(n as BomberPlayerCount)}
                      difficultyOptions={difficultyOptions}
                      selectedDifficulty={draftDifficulty}
                      onSelectDifficulty={(d) => setDraftDifficulty(d as BomberAiDifficulty)}
                    />
                  </view>

                  <view className="unified-lobby-col-side">
                    <text className="muted-text minigame-lobby-hint">
                      {`${getMapName(draftMapId)} | ${getCharacterName(characterId)} | ${t(
                        'minigame.bomber.playersValue',
                        { count: draftMaxPlayers },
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
                    metaText: getMapName(room.mapId),
                    playerCount: room.players.length,
                    maxPlayers: room.maxPlayers,
                  }))}
                  loadingRooms={loadingRooms}
                  emptyRoomsText={t('minigame.bomber.noOpenRooms')}
                  onRefreshRooms={() => void refreshOpenRooms()}
                  primaryBtnClass="btn-primary bomber-play-primary"
                />
              )}
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
