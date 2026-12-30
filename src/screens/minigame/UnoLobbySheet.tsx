import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

import {
  getLobbyErrorKind,
  kickGameRoomPlayer,
  quickJoinGameRoom,
  toggleGameRoomReady,
} from '../../api/minigameLobbyShared';
import {
  UNO_AVATAR_OPTIONS,
  UNO_MODE_OPTIONS,
  UNO_TABLE_THEME_OPTIONS,
  createUnoRoom,
  getUnoRoom,
  joinUnoRoom,
  leaveUnoRoom,
  listUnoRooms,
  startUnoRoom,
  updateUnoRoomConfig,
  type UnoAiDifficulty,
  type UnoAvatarId,
  type UnoGameMode,
  type UnoRoomSummary,
  type UnoRulesConfig,
  type UnoTableThemeId,
  type UnoTargetScore,
  type UnoTurnTimeoutSec,
} from '../../api/unoMinigame';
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

export type UnoLobbySheetMode = 'create' | 'join';

const UNO_SEAT_OPTIONS: readonly number[] = [2, 3, 4];

export interface UnoLobbySheetProps {
  open: boolean;
  initialMode: UnoLobbySheetMode;
  initialRoom?: UnoRoomSummary | null;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mode: UnoGameMode;
  rules: UnoRulesConfig;
  maxPlayers: 2 | 3 | 4;
  targetScore: UnoTargetScore;
  turnTimeoutSec: UnoTurnTimeoutSec;
  aiDifficulty: UnoAiDifficulty;
  tableTheme: UnoTableThemeId;
  avatarId: UnoAvatarId;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: UnoRoomSummary) => void;
  onClose: () => void;
}

function getModeName(mode: UnoGameMode, _locale: LanguageCode): string {
  const m = UNO_MODE_OPTIONS.find((item) => item.id === mode);
  return m ? m.nameVi : mode;
}

function getAvatarName(avatarId: UnoAvatarId, _locale: LanguageCode): string {
  const av = UNO_AVATAR_OPTIONS.find((item) => item.id === avatarId);
  return av ? av.nameVi : avatarId;
}

function getThemeName(themeId: UnoTableThemeId, _locale: LanguageCode): string {
  const th = UNO_TABLE_THEME_OPTIONS.find((item) => item.id === themeId);
  return th ? th.nameVi : themeId;
}

function summarizeActiveRules(rules: UnoRulesConfig, t: TranslateFn): string[] {
  const tags: string[] = [];
  if (rules.stackDraw2) tags.push(t('minigame.uno.ruleStackDraw2'));
  if (rules.stackDraw4) tags.push(t('minigame.uno.ruleStackDraw4'));
  if (rules.sevenZeroSwap) tags.push(t('minigame.uno.ruleSevenZero'));
  if (rules.jumpIn) tags.push(t('minigame.uno.ruleJumpIn'));
  if (rules.drawUntilPlayable) tags.push(t('minigame.uno.ruleDrawUntilPlayable'));
  if (rules.wild4Challenge) tags.push(t('minigame.uno.ruleWild4Challenge'));
  if (rules.forcePlay) tags.push(t('minigame.uno.ruleForcePlay'));
  if (rules.mercyLimit > 0) tags.push(`KO ${rules.mercyLimit}`);
  return tags;
}

export const UnoLobbySheet = memo(function UnoLobbySheet({
  open,
  initialMode,
  initialRoom = null,
  t,
  locale,
  authToken,
  guestToken,
  selfPlayerId,
  mode: gameMode,
  rules,
  maxPlayers,
  targetScore,
  turnTimeoutSec,
  aiDifficulty,
  tableTheme,
  avatarId,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: UnoLobbySheetProps) {
  if (__MAIN_THREAD__) return null;

  const [draftMode, setDraftMode] = useState<UnoGameMode>(gameMode);
  const [draftMaxPlayers, setDraftMaxPlayers] = useState<2 | 3 | 4>(maxPlayers);
  const [draftDifficulty, setDraftDifficulty] = useState<UnoAiDifficulty>(aiDifficulty);

  useEffect(() => {
    if (open) {
      setDraftMode(gameMode);
      setDraftMaxPlayers(maxPlayers);
      setDraftDifficulty(aiDifficulty);
    }
  }, [open, gameMode, maxPlayers, aiDifficulty]);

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
  } = useLobbyRoomController<UnoRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
    listRooms: () => listUnoRooms(authToken, guestToken),
    getRoom: (roomId) => getUnoRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveUnoRoom(roomId, authToken, guestToken),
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
      const created = await createUnoRoom(
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: draftMode,
          rules,
          maxPlayers: draftMaxPlayers,
          tableTheme,
          avatarId,
          isSoloAi: false,
          aiDifficulty: draftDifficulty,
          targetScore,
          turnTimeoutSec,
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
    rules,
    draftMaxPlayers,
    tableTheme,
    avatarId,
    draftDifficulty,
    targetScore,
    turnTimeoutSec,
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
        const joined = await joinUnoRoom(
          target,
          { avatarId, ...(pwd ? { password: pwd } : {}) },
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
        'uno',
        { mode: draftMode, maxPlayers: draftMaxPlayers, avatarId, tableTheme },
        authToken,
        guestToken,
        {
          listRooms: () => listUnoRooms(authToken, guestToken),
          joinRoom: (code) => joinUnoRoom(code, { avatarId }, authToken, guestToken),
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
    avatarId,
    tableTheme,
    authToken,
    guestToken,
    launchRoom,
    setActiveRoom,
    setBusy,
    setErrorMsg,
    setInfoMsg,
    t,
  ]);

  const handleSyncAvatar = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const updated = await updateUnoRoomConfig(
        activeRoom.id,
        { avatarId, tableTheme },
        authToken,
        guestToken,
      );
      setActiveRoom(updated);
      setInfoMsg(t('minigame.uno.avatarUpdated'));
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, avatarId, tableTheme, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t]);

  const handleToggleReady = useCallback(
    async (nextReady: boolean) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      try {
        const updated = await toggleGameRoomReady(
          'uno',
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
          'uno',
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
        const updated = await updateUnoRoomConfig(
          activeRoom.id,
          {
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers as 2 | 3 | 4 } : {}),
            ...(patch.mode ? { mode: patch.mode as UnoGameMode } : {}),
            ...(patch.difficulty
              ? { aiDifficulty: patch.difficulty as UnoAiDifficulty }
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
      const started = await startUnoRoom(activeRoom.id, authToken, guestToken, true);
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
  const roomRulesTags = activeRoom ? summarizeActiveRules(activeRoom.rules, t) : [];
  const difficultyOptions = getDefaultDifficultyOptions(t);
  const modeOptions: UnifiedChipOption<UnoGameMode>[] = UNO_MODE_OPTIONS.map((m) => ({
    value: m.id,
    label: m.nameVi,
  }));

  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: `${t('minigame.uno.seatLabel', { seat: p.seatIndex + 1 })} | ${getAvatarName(
          p.avatarId,
          locale,
        )}`,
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
              ? t('minigame.uno.lobbyRoomTitle', { code: activeRoom.code })
              : sheetMode === 'create'
                ? t('minigame.uno.lobbyCreateTitle')
                : t('minigame.uno.lobbyJoinTitle')}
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
                  game="uno"
                  roomCode={activeRoom.code}
                  roomName={activeRoom.name}
                  isPrivate={activeRoom.isPrivate}
                  hasPassword={activeRoom.hasPassword}
                  codeCopied={codeCopied}
                  linkCopied={linkCopied}
                  onCopyCode={() => void handleCopy()}
                  onCopyInviteLink={(url) => void handleCopyLink(url)}
                />

                <view className="uno-lobby-rules-box">
                  <text className="minigame-config-label">
                    {`${getModeName(activeRoom.mode, locale)} | ${getThemeName(
                      activeRoom.tableTheme,
                      locale,
                    )} | ${
                      activeRoom.targetScore === 0
                        ? t('minigame.uno.targetSingleRound')
                        : t('minigame.uno.targetScorePts', { pts: activeRoom.targetScore })
                    }`}
                  </text>
                  {roomRulesTags.length > 0 && (
                    <view className="uno-lobby-rules-pills">
                      {roomRulesTags.map((tag) => (
                        <view key={tag} className="uno-lobby-rule-tag">
                          <text className="uno-lobby-rule-tag-text">{tag}</text>
                        </view>
                      ))}
                    </view>
                  )}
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
                    modeLabel={t('minigame.uno.modeLabel')}
                    modeOptions={modeOptions}
                    initialMode={activeRoom.mode}
                    seatOptions={UNO_SEAT_OPTIONS}
                    initialSeats={activeRoom.maxPlayers}
                    difficultyOptions={difficultyOptions}
                    initialDifficulty={activeRoom.aiDifficulty}
                    onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                  />
                )}

                <text className="muted-text minigame-lobby-hint">
                  {t('minigame.uno.fillAiHint')}
                </text>

                <view className="minigame-lobby-actions">
                  <view
                    className="btn-outline"
                    bindtap={() => {
                      void handleSyncAvatar();
                    }}
                  >
                    <text className="btn-outline-text">{t('minigame.uno.updateAvatar')}</text>
                  </view>

                  {activeRoom.status === 'playing' ? (
                    <view
                      className="btn-primary uno-play-primary"
                      bindtap={() => launchRoom(activeRoom)}
                    >
                      <text className="btn-primary-text">{t('minigame.uno.enterTableBtn')}</text>
                    </view>
                  ) : isHost ? (
                    <view
                      className={
                        busy
                          ? 'btn-primary uno-play-primary btn-primary--disabled'
                          : 'btn-primary uno-play-primary'
                      }
                      bindtap={() => {
                        void handleStartRoom();
                      }}
                    >
                      <text className="btn-primary-text">{t('minigame.uno.startMatchBtn')}</text>
                    </view>
                  ) : null}

                  <view className="btn-danger" bindtap={() => void handleLeaveRoom()}>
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
                      sheetMode === tab ? 'minigame-seg-btn uno-seg-btn--active' : 'minigame-seg-btn'
                    }
                    bindtap={() => {
                      setSheetMode(tab);
                      setErrorMsg('');
                    }}
                  >
                    <text
                      className={
                        sheetMode === tab
                          ? 'minigame-seg-text uno-seg-text--active'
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
                      modeLabel={t('minigame.uno.modeLabel')}
                      modeOptions={modeOptions}
                      selectedMode={draftMode}
                      onSelectMode={setDraftMode}
                      seatOptions={UNO_SEAT_OPTIONS}
                      selectedSeats={draftMaxPlayers}
                      onSelectSeats={(n) => setDraftMaxPlayers(n as 2 | 3 | 4)}
                      difficultyOptions={difficultyOptions}
                      selectedDifficulty={draftDifficulty}
                      onSelectDifficulty={(d) => setDraftDifficulty(d as UnoAiDifficulty)}
                    />
                  </view>

                  <view className="unified-lobby-col-side">
                    <text className="muted-text minigame-lobby-hint">
                      {`${getModeName(draftMode, locale)} | ${getThemeName(
                        tableTheme,
                        locale,
                      )} | ${t('minigame.uno.playersValue', { count: draftMaxPlayers })}`}
                    </text>
                    <view
                      className={
                        busy
                          ? 'btn-primary uno-play-primary btn-primary--disabled'
                          : 'btn-primary uno-play-primary'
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
                    metaText: `${getModeName(room.mode, locale)} | ${getThemeName(
                      room.tableTheme,
                      locale,
                    )}`,
                    playerCount: room.players.length,
                    maxPlayers: room.maxPlayers,
                  }))}
                  loadingRooms={loadingRooms}
                  emptyRoomsText={t('minigame.uno.noOpenRooms')}
                  onRefreshRooms={() => void refreshOpenRooms()}
                  primaryBtnClass="btn-primary uno-play-primary"
                />
              )}
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
