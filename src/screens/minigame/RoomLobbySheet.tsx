import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

import {
  getLobbyErrorKind,
  kickGameRoomPlayer,
  quickJoinGameRoom,
  toggleGameRoomReady,
  updateMonopolyRoomConfig,
} from '../../api/minigameLobbyShared';
import {
  MONOPOLY_RULE_PRESETS,
  createMonopolyRoom,
  getMonopolyRoom,
  joinMonopolyRoom,
  leaveMonopolyRoom,
  listMonopolyRooms,
  startMonopolyRoom,
  type MonopolyBotDifficulty,
  type MonopolyRoomSummary,
  type MonopolyRuleMode,
  type MonopolyRulePresetId,
  type MonopolyRulesConfig,
  type MonopolyTokenId,
} from '../../api/minigames';
import { NavIcon } from '../../components/NavIcons';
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
  type UnifiedRosterPlayer,
} from './UnifiedLobbyControls';
import { useLobbyRoomController } from './useLobbyRoomPolling';

export type RoomLobbyMode = 'create' | 'join';

const LOBBY_PRESETS: ReadonlyArray<{ id: MonopolyRulePresetId; labelKey: string }> = [
  { id: 'official', labelKey: 'minigame.presetOfficial' },
  { id: 'classic_vn', labelKey: 'minigame.presetClassicVn' },
  { id: 'zingplay_quick', labelKey: 'minigame.presetZingplay' },
];

const MONOPOLY_SEAT_OPTIONS: readonly number[] = [2, 3, 4];

function isLobbyPresetActive(
  ruleMode: MonopolyRuleMode,
  rules: MonopolyRulesConfig,
  presetId: MonopolyRulePresetId,
): boolean {
  if (presetId === 'official') return ruleMode === 'official';
  if (ruleMode !== 'house') return false;
  const p = MONOPOLY_RULE_PRESETS[presetId];
  return (
    Boolean(rules.freeParkingPot) === Boolean(p.freeParkingPot) &&
    Boolean(rules.doubleGoSalary) === Boolean(p.doubleGoSalary) &&
    Boolean(rules.incomeTaxChoice) === Boolean(p.incomeTaxChoice) &&
    Boolean(rules.noRentInJail) === Boolean(p.noRentInJail) &&
    Boolean(rules.skipAuctionOnDecline) === Boolean(p.skipAuctionOnDecline) &&
    Boolean(rules.vietnamQuickWin) === Boolean(p.vietnamQuickWin) &&
    Boolean(rules.visitUpgrade) === Boolean(p.visitUpgrade) &&
    rules.turnLimit === p.turnLimit
  );
}

export interface RoomLobbySheetProps {
  open: boolean;
  initialMode: RoomLobbyMode;
  initialRoom?: MonopolyRoomSummary | null;
  t: TranslateFn;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  selectedToken: MonopolyTokenId;
  maxPlayers: number;
  botDifficulty: MonopolyBotDifficulty;
  ruleMode?: MonopolyRuleMode;
  rules: MonopolyRulesConfig;
  onApplyPreset?: (preset: MonopolyRulePresetId) => void;
  onToggleRuleFlag?: (
    key:
      | 'freeParkingPot'
      | 'doubleGoSalary'
      | 'incomeTaxChoice'
      | 'noRentInJail'
      | 'skipAuctionOnDecline'
      | 'vietnamQuickWin'
      | 'visitUpgrade',
  ) => void;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: MonopolyRoomSummary) => void;
  onClose: () => void;
}

export const RoomLobbySheet = memo(function RoomLobbySheet({
  open,
  initialMode,
  initialRoom = null,
  t,
  authToken,
  guestToken,
  selfPlayerId,
  selectedToken,
  maxPlayers,
  botDifficulty,
  ruleMode = 'official',
  rules,
  onApplyPreset,
  onToggleRuleFlag,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: RoomLobbySheetProps) {
  if (__MAIN_THREAD__) return null;

  const [draftMaxPlayers, setDraftMaxPlayers] = useState<number>(maxPlayers);
  const [draftDifficulty, setDraftDifficulty] = useState<MonopolyBotDifficulty>(botDifficulty);
  const [draftVisitUpgrade, setDraftVisitUpgrade] = useState<boolean>(Boolean(rules.visitUpgrade));

  useEffect(() => {
    if (open) {
      setDraftMaxPlayers(maxPlayers);
      setDraftDifficulty(botDifficulty);
      setDraftVisitUpgrade(Boolean(rules.visitUpgrade));
    }
  }, [open, maxPlayers, botDifficulty, rules.visitUpgrade]);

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
  } = useLobbyRoomController<MonopolyRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
    listRooms: () => listMonopolyRooms(authToken, guestToken),
    getRoom: (roomId) => getMonopolyRoom(roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveMonopolyRoom(roomId, authToken, guestToken),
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
      const created = await createMonopolyRoom(
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: 'online_pvp',
          maxPlayers: draftMaxPlayers,
          botDifficulty: draftDifficulty,
          tokenId: selectedToken,
          rules,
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
    draftMaxPlayers,
    draftDifficulty,
    selectedToken,
    rules,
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
        const joined = await joinMonopolyRoom(target, selectedToken, authToken, guestToken, pwd);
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
      selectedToken,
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
        'monopoly',
        { mode: 'online_pvp', maxPlayers: draftMaxPlayers, tokenId: selectedToken },
        authToken,
        guestToken,
        {
          listRooms: () => listMonopolyRooms(authToken, guestToken),
          joinRoom: (code) => joinMonopolyRoom(code, selectedToken, authToken, guestToken),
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
    draftMaxPlayers,
    selectedToken,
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
          'monopoly',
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
          'monopoly',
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
        const nextRules: MonopolyRulesConfig = {
          ...activeRoom.rules,
          visitUpgrade: draftVisitUpgrade,
        };
        const updated = await updateMonopolyRoomConfig(
          activeRoom.id,
          {
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers } : {}),
            ...(patch.difficulty
              ? { botDifficulty: patch.difficulty as MonopolyBotDifficulty }
              : {}),
            rules: nextRules,
          },
          authToken,
          guestToken,
        );
        setActiveRoom(updated);
        setDraftVisitUpgrade(Boolean(updated.rules.visitUpgrade));
        setInfoMsg(t('minigame.lobby.configSaved'));
      } catch (err) {
        setErrorMsg(resolveLobbyErrorMessage(err, t));
      } finally {
        setBusy(false);
      }
    },
    [
      activeRoom,
      busy,
      draftVisitUpgrade,
      authToken,
      guestToken,
      setActiveRoom,
      setBusy,
      setErrorMsg,
      setInfoMsg,
      t,
    ],
  );

  useEffect(() => {
    if (activeRoom) {
      setDraftVisitUpgrade(Boolean(activeRoom.rules.visitUpgrade));
    }
  }, [activeRoom?.id, activeRoom?.rules.visitUpgrade]);

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startMonopolyRoom(activeRoom.id, authToken, guestToken, true);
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

  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: p.tokenId,
        isHost: p.isHost,
        isBot: p.playerType === 'bot',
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
              ? t('minigame.lobbyRoomTitle', { code: activeRoom.code })
              : mode === 'create'
                ? t('minigame.lobbyCreateTitle')
                : t('minigame.lobbyJoinTitle')}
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
                  game="monopoly"
                  roomCode={activeRoom.code}
                  roomName={activeRoom.name}
                  isPrivate={activeRoom.isPrivate}
                  hasPassword={activeRoom.hasPassword}
                  codeCopied={codeCopied}
                  linkCopied={linkCopied}
                  onCopyCode={() => void handleCopy()}
                  onCopyInviteLink={(url) => void handleCopyLink(url)}
                />

                <view className="minigame-room-rule-summary">
                  <view
                    className={
                      activeRoom.ruleMode === 'official'
                        ? 'minigame-rule-badge minigame-rule-badge--official'
                        : 'minigame-rule-badge minigame-rule-badge--house'
                    }
                  >
                    <text
                      className={
                        activeRoom.ruleMode === 'official'
                          ? 'minigame-rule-badge-text minigame-rule-badge-text--official'
                          : 'minigame-rule-badge-text minigame-rule-badge-text--house'
                      }
                    >
                      {activeRoom.ruleMode === 'official'
                        ? t('minigame.ruleOfficial')
                        : t('minigame.ruleHouse')}
                    </text>
                  </view>
                  {Boolean(activeRoom.rules.visitUpgrade) && (
                    <view className="minigame-rule-badge minigame-rule-badge--house">
                      <text className="minigame-rule-badge-text minigame-rule-badge-text--house">
                        {t('minigame.houseVisitUpgradeShort')}
                      </text>
                    </view>
                  )}
                  <text className="minigame-config-label">
                    {t('minigame.waitingPlayers', {
                      current: activeRoom.players.length,
                      max: activeRoom.maxPlayers,
                    })}
                  </text>
                </view>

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
                  <>
                    <view
                      className={
                        draftVisitUpgrade
                          ? 'minigame-toggle-pill minigame-toggle-pill--on'
                          : 'minigame-toggle-pill'
                      }
                      accessibility-element={true}
                      accessibility-label={t('minigame.houseVisitUpgrade')}
                      accessibility-traits={draftVisitUpgrade ? 'selected' : 'button'}
                      bindtap={() => setDraftVisitUpgrade((prev) => !prev)}
                    >
                      <NavIcon
                        name="check"
                        size={14}
                        color={draftVisitUpgrade ? 'var(--pill-selected-fg)' : 'var(--ink-muted)'}
                      />
                      <text
                        className={
                          draftVisitUpgrade
                            ? 'minigame-toggle-text minigame-toggle-text--on'
                            : 'minigame-toggle-text'
                        }
                      >
                        {t('minigame.houseVisitUpgrade')}
                      </text>
                    </view>

                    <LobbyHostConfigBar
                      t={t}
                      busy={busy}
                      initialName={activeRoom.name}
                      initialIsPrivate={activeRoom.isPrivate}
                      initialHasPassword={activeRoom.hasPassword}
                      seatOptions={MONOPOLY_SEAT_OPTIONS}
                      initialSeats={activeRoom.maxPlayers}
                      difficultyOptions={difficultyOptions}
                      initialDifficulty={activeRoom.botDifficulty}
                      onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                    />
                  </>
                )}

                <text className="muted-text minigame-lobby-hint">
                  {t('minigame.fillWithBotsHint')}
                </text>

                <view className="minigame-lobby-actions">
                  {activeRoom.status === 'playing' ? (
                    <view className="btn-primary" bindtap={() => launchRoom(activeRoom)}>
                      <text className="btn-primary-text">{t('minigame.openBoardBtn')}</text>
                    </view>
                  ) : isHost ? (
                    <view
                      className={busy ? 'btn-primary btn-primary--disabled' : 'btn-primary'}
                      bindtap={() => {
                        void handleStartRoom();
                      }}
                    >
                      <text className="btn-primary-text">{t('minigame.startMatchBtn')}</text>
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
                      ? 'minigame-seg-btn minigame-seg-btn--active'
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
                        ? 'minigame-seg-text minigame-seg-text--active'
                        : 'minigame-seg-text'
                    }
                  >
                    {t('minigame.createRoomBtn')}
                  </text>
                </view>
                <view
                  className={
                    mode === 'join'
                      ? 'minigame-seg-btn minigame-seg-btn--active'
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
                        ? 'minigame-seg-text minigame-seg-text--active'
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
                    {onApplyPreset && (
                      <view className="minigame-lobby-preset-block">
                        <text className="minigame-config-label">{t('minigame.rulePresetLabel')}</text>
                        <view className="minigame-preset-row">
                          {LOBBY_PRESETS.map((preset) => {
                            const active = isLobbyPresetActive(ruleMode, rules, preset.id);
                            return (
                              <view
                                key={preset.id}
                                className={
                                  active
                                    ? 'minigame-preset-chip minigame-preset-chip--active'
                                    : 'minigame-preset-chip'
                                }
                                bindtap={() => onApplyPreset(preset.id)}
                              >
                                <text
                                  className={
                                    active
                                      ? 'minigame-preset-text minigame-preset-text--active'
                                      : 'minigame-preset-text'
                                  }
                                >
                                  {t(preset.labelKey)}
                                </text>
                              </view>
                            );
                          })}
                        </view>
                      </view>
                    )}

                    {onToggleRuleFlag && (
                      <view className="minigame-lobby-preset-block">
                        <view
                          className={
                            rules.visitUpgrade
                              ? 'minigame-toggle-pill minigame-toggle-pill--on'
                              : 'minigame-toggle-pill'
                          }
                          accessibility-element={true}
                          accessibility-label={t('minigame.houseVisitUpgrade')}
                          accessibility-traits={rules.visitUpgrade ? 'selected' : 'button'}
                          bindtap={() => onToggleRuleFlag('visitUpgrade')}
                        >
                          <NavIcon
                            name="check"
                            size={14}
                            color={
                              rules.visitUpgrade ? 'var(--pill-selected-fg)' : 'var(--ink-muted)'
                            }
                          />
                          <text
                            className={
                              rules.visitUpgrade
                                ? 'minigame-toggle-text minigame-toggle-text--on'
                                : 'minigame-toggle-text'
                            }
                          >
                            {t('minigame.houseVisitUpgrade')}
                          </text>
                        </view>
                      </view>
                    )}

                    <LobbyCreateMetaFields
                      t={t}
                      roomName={roomNameInput}
                      onChangeRoomName={setRoomNameInput}
                      isPrivate={isPrivateRoom}
                      onChangeIsPrivate={setIsPrivateRoom}
                      password={createPasswordInput}
                      onChangePassword={setCreatePasswordInput}
                      seatOptions={MONOPOLY_SEAT_OPTIONS}
                      selectedSeats={draftMaxPlayers}
                      onSelectSeats={setDraftMaxPlayers}
                      difficultyOptions={difficultyOptions}
                      selectedDifficulty={draftDifficulty}
                      onSelectDifficulty={(d) => setDraftDifficulty(d as MonopolyBotDifficulty)}
                    />
                  </view>

                  <view className="unified-lobby-col-side">
                    <text className="muted-text minigame-lobby-hint">
                      {t('minigame.fillWithBotsHint')}
                    </text>
                    <view
                      className={busy ? 'btn-primary btn-primary--disabled' : 'btn-primary'}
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
                    metaText:
                      room.ruleMode === 'house'
                        ? t('minigame.ruleHouse')
                        : t('minigame.ruleOfficial'),
                    playerCount: room.players.length,
                    maxPlayers: room.maxPlayers,
                  }))}
                  loadingRooms={loadingRooms}
                  emptyRoomsText={t('minigame.noOpenRooms')}
                  onRefreshRooms={() => void refreshOpenRooms()}
                />
              )}
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
