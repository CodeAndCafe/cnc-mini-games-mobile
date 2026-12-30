import { memo, useCallback, useEffect, useState } from '@lynx-js/react';

import {
  BOARD_GAME_META,
  DOMINO_PLAYER_COUNTS,
  createBoardRoom,
  deleteBoardRoom,
  getBoardRoom,
  joinBoardRoom,
  leaveBoardRoom,
  listBoardRooms,
  startBoardRoom,
  updateBoardRoomConfig,
  type BoardAiDifficulty,
  type BoardGameSlug,
  type BoardRoomSummary,
} from '../../api/boardMinigame';
import {
  getLobbyErrorKind,
  kickGameRoomPlayer,
  quickJoinGameRoom,
  toggleGameRoomReady,
} from '../../api/minigameLobbyShared';
import { NavIcon, type NavIconName } from '../../components/NavIcons';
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
import type { BoardLobbySheetMode } from './useBoardHubState';
import { useLobbyRoomController } from './useLobbyRoomPolling';

const GAME_ICON: Record<BoardGameSlug, NavIconName> = {
  chess: 'chess',
  xiangqi: 'xiangqi',
  domino: 'domino',
  go: 'weiqi',
};

export interface BoardGameLobbySheetProps {
  game: BoardGameSlug;
  open: boolean;
  initialMode: BoardLobbySheetMode;
  initialRoom?: BoardRoomSummary | null;
  t: TranslateFn;
  locale: LanguageCode;
  authToken: string | null;
  guestToken: string | null;
  selfPlayerId: string;
  mode: string;
  boardTheme: string;
  maxPlayers: number;
  aiDifficulty: BoardAiDifficulty;
  targetScore: number;
  onCopyCode: (code: string) => Promise<boolean>;
  onLaunchOnlineRoom: (room: BoardRoomSummary) => void;
  onClose: () => void;
}

export const BoardGameLobbySheet = memo(function BoardGameLobbySheet({
  game,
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
  targetScore,
  onCopyCode,
  onLaunchOnlineRoom,
  onClose,
}: BoardGameLobbySheetProps) {
  if (__MAIN_THREAD__) return null;

  const meta = BOARD_GAME_META[game];
  const [draftMode, setDraftMode] = useState<string>(mode);
  const [draftMaxPlayers, setDraftMaxPlayers] = useState<number>(game === 'domino' ? maxPlayers : 2);
  const [draftDifficulty, setDraftDifficulty] = useState<BoardAiDifficulty>(aiDifficulty);

  useEffect(() => {
    if (open) {
      setDraftMode(mode);
      setDraftMaxPlayers(game === 'domino' ? maxPlayers : 2);
      setDraftDifficulty(aiDifficulty);
    }
  }, [open, game, mode, maxPlayers, aiDifficulty]);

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
  } = useLobbyRoomController<BoardRoomSummary>({
    open,
    initialMode,
    initialRoom,
    selfPlayerId,
    kickedMessage: t('minigame.lobby.kickedNotice'),
    listRooms: () => listBoardRooms(game, authToken, guestToken),
    getRoom: (roomId) => getBoardRoom(game, roomId, authToken, guestToken),
    leaveRoom: (roomId) => leaveBoardRoom(game, roomId, authToken, guestToken),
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
      const mSpec = meta.modes.find((m) => m.id === draftMode) ?? meta.modes[0];
      const created = await createBoardRoom(
        game,
        {
          ...(roomNameInput.trim() ? { name: roomNameInput.trim() } : {}),
          isPrivate: isPrivateRoom,
          ...(createPasswordInput.trim() ? { password: createPasswordInput.trim() } : {}),
          mode: mSpec.id,
          boardTheme,
          aiDifficulty: draftDifficulty,
          maxPlayers: game === 'domino' ? draftMaxPlayers : 2,
          isSoloAi: false,
          timeControlSec: mSpec.timeControlSec,
          incrementSec: mSpec.incrementSec,
          boardSize: mSpec.boardSize,
          komi: mSpec.komi,
          targetScore: game === 'domino' ? targetScore : undefined,
          dominoMode: mSpec.dominoMode,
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
    meta.modes,
    draftMode,
    game,
    roomNameInput,
    isPrivateRoom,
    createPasswordInput,
    boardTheme,
    draftDifficulty,
    draftMaxPlayers,
    targetScore,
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
        const joined = await joinBoardRoom(game, target, authToken, guestToken, pwd);
        setPasswordRequiredCode(null);
        setActiveRoom(joined);
        if (joined.status === 'playing') launchRoom(joined);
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
      game,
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
        game,
        { mode: draftMode, maxPlayers: game === 'domino' ? draftMaxPlayers : 2 },
        authToken,
        guestToken,
        {
          listRooms: () => listBoardRooms(game, authToken, guestToken),
          joinRoom: (code) => joinBoardRoom(game, code, authToken, guestToken),
        },
      );
      setActiveRoom(res.room);
      if (res.room.status === 'playing') launchRoom(res.room);
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    game,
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
        const updated = await toggleGameRoomReady(game, activeRoom.id, nextReady, authToken, guestToken);
        setActiveRoom(updated);
      } catch (err) {
        setErrorMsg(resolveLobbyErrorMessage(err, t));
      } finally {
        setBusy(false);
      }
    },
    [activeRoom, busy, game, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, t],
  );

  const handleKickPlayer = useCallback(
    async (player: UnifiedRosterPlayer) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      try {
        const updated = await kickGameRoomPlayer(
          game,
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
    [activeRoom, busy, game, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, t],
  );

  const handleSaveHostConfig = useCallback(
    async (patch: LobbyHostConfigPatch) => {
      'background only';
      if (!activeRoom || busy) return;
      setBusy(true);
      setErrorMsg('');
      setInfoMsg('');
      try {
        const updated = await updateBoardRoomConfig(
          game,
          activeRoom.id,
          {
            roomName: patch.name,
            name: patch.name,
            isPrivate: patch.isPrivate,
            ...(patch.password ? { password: patch.password } : {}),
            ...(patch.clearPassword ? { clearPassword: true } : {}),
            ...(patch.mode ? { mode: patch.mode } : {}),
            ...(patch.maxPlayers ? { maxPlayers: patch.maxPlayers } : {}),
            ...(patch.difficulty ? { aiDifficulty: patch.difficulty } : {}),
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
    [activeRoom, busy, game, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, setInfoMsg, t],
  );

  const handleStartRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const started = await startBoardRoom(game, activeRoom.id, authToken, guestToken, true);
      launchRoom(started);
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, game, authToken, guestToken, launchRoom, setBusy, setErrorMsg, t]);

  const handleDeleteRoom = useCallback(async () => {
    'background only';
    if (!activeRoom || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await deleteBoardRoom(game, activeRoom.id, authToken, guestToken);
      setActiveRoom(null);
      onClose();
    } catch (err) {
      setErrorMsg(resolveLobbyErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }, [activeRoom, busy, game, authToken, guestToken, setActiveRoom, setBusy, setErrorMsg, onClose, t]);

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
  const modeOptions: UnifiedChipOption<string>[] = meta.modes.map((m) => ({
    value: m.id,
    label: m.nameVi,
  }));
  const seatOptions = game === 'domino' ? DOMINO_PLAYER_COUNTS : ([2] as const);
  const rosterPlayers: UnifiedRosterPlayer[] = activeRoom
    ? activeRoom.players.map((p) => ({
        id: p.id,
        actorId: p.actorId || p.playerId || p.id,
        playerId: p.playerId,
        displayName: p.displayName,
        subtext: p.seatSide || `Ghế #${p.seatIndex + 1}`,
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
        bindtap={() => void handleLeaveRoom()}
      />
      <view className="minigame-lobby-sheet board-lobby-sheet" catchtap={() => {}}>
        <view className="minigame-lobby-header">
          <view className="minigame-lobby-title-row">
            <NavIcon name={GAME_ICON[game]} size={18} color={meta.accentHex} filled={true} />
            <text className="minigame-lobby-title" text-maxline="1">
              {activeRoom
                ? `${meta.titleVi} #${activeRoom.code}`
                : sheetMode === 'create'
                  ? t('minigame.board.lobbyCreateTitle', { game: meta.titleVi })
                  : t('minigame.board.lobbyJoinTitle', { game: meta.titleVi })}
            </text>
          </view>
          <view
            className="minigame-icon-btn"
            accessibility-element={true}
            accessibility-label={t('common.close')}
            accessibility-traits="button"
            bindtap={() => void handleLeaveRoom()}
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
                  sheetMode === tab ? 'minigame-seg-btn board-seg-btn--active' : 'minigame-seg-btn'
                }
                bindtap={() => {
                  setSheetMode(tab);
                  setErrorMsg('');
                }}
              >
                <text
                  className={
                    sheetMode === tab
                      ? 'minigame-seg-text board-seg-text--active'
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
                  game={game}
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
                  {`${meta.modes.find((m) => m.id === activeRoom.mode)?.nameVi ?? activeRoom.mode} | ${t(
                    'minigame.waitingPlayers',
                    { current: activeRoom.players.length, max: activeRoom.maxPlayers },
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
                    modeLabel={t('minigame.board.modeLabel')}
                    modeOptions={modeOptions}
                    initialMode={activeRoom.mode}
                    seatOptions={seatOptions}
                    initialSeats={activeRoom.maxPlayers}
                    difficultyOptions={difficultyOptions}
                    initialDifficulty={activeRoom.aiDifficulty}
                    onSaveConfig={(patch) => void handleSaveHostConfig(patch)}
                  />
                )}
                <text className="muted-text">{t('minigame.fillWithBotsHint')}</text>
                <view className="minigame-lobby-actions">
                  {activeRoom.status === 'playing' ? (
                    <view
                      className={`btn-primary board-primary-cta board-primary-cta--${game}`}
                      bindtap={() => launchRoom(activeRoom)}
                    >
                      <text className="btn-primary-text">{t('minigame.openBoardBtn')}</text>
                    </view>
                  ) : isHost ? (
                    <view
                      className={
                        busy
                          ? `btn-primary board-primary-cta board-primary-cta--${game} btn-primary--disabled`
                          : `btn-primary board-primary-cta board-primary-cta--${game}`
                      }
                      bindtap={() => void handleStartRoom()}
                    >
                      <text className="btn-primary-text">{t('minigame.startMatchBtn')}</text>
                    </view>
                  ) : null}

                  {isHost ? (
                    <view className="btn-danger" bindtap={() => void handleDeleteRoom()}>
                      <text className="btn-danger-text">{t('minigame.board.deleteRoomBtn')}</text>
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
                  modeLabel={t('minigame.board.modeLabel')}
                  modeOptions={modeOptions}
                  selectedMode={draftMode}
                  onSelectMode={setDraftMode}
                  seatOptions={seatOptions}
                  selectedSeats={draftMaxPlayers}
                  onSelectSeats={setDraftMaxPlayers}
                  difficultyOptions={difficultyOptions}
                  selectedDifficulty={draftDifficulty}
                  onSelectDifficulty={(d) => setDraftDifficulty(d as BoardAiDifficulty)}
                />
              </view>
              <view className="unified-lobby-col-side">
                <view className="board-lobby-preview">
                  <image
                    className="board-lobby-preview-bg"
                    src={meta.bannerSrc}
                    mode="aspectFill"
                  />
                  <view className="board-lobby-preview-scrim" />
                  <view className="board-lobby-preview-copy">
                    <text className="board-lobby-preview-title">{meta.titleVi}</text>
                    <text className="board-lobby-preview-sub">
                      {meta.modes.find((m) => m.id === draftMode)?.nameVi ?? draftMode}
                    </text>
                  </view>
                </view>
                <text className="muted-text">{t('minigame.fillWithBotsHint')}</text>
                <view
                  className={
                    busy
                      ? `btn-primary board-primary-cta board-primary-cta--${game} btn-primary--disabled`
                      : `btn-primary board-primary-cta board-primary-cta--${game}`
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
                  metaText: meta.modes.find((m) => m.id === r.mode)?.nameVi ?? r.mode,
                  playerCount: r.players.length,
                  maxPlayers: r.maxPlayers,
                }))}
                loadingRooms={loadingRooms}
                emptyRoomsText={t('minigame.noOpenRooms')}
                onRefreshRooms={() => void refreshOpenRooms()}
                primaryBtnClass={`btn-primary board-primary-cta board-primary-cta--${game}`}
              />
            </view>
          )}
        </scroll-view>
      </view>
    </view>
  );
});
