import { memo, useState } from '@lynx-js/react';

import {
  buildMobileInviteUrl,
  getLobbyErrorKind,
  type ArcadeLobbyGame,
} from '../../api/minigameLobbyShared';
import { LynxInput } from '../../components/LynxInput';
import { NavIcon } from '../../components/NavIcons';
import type { TranslateFn } from '../../utils/time';
import './UnifiedLobbySheet.scss';

export {
  LobbyHostConfigBar,
  QuickRejoinStrip,
  type LobbyHostConfigBarProps,
  type LobbyHostConfigPatch,
  type QuickRejoinStripProps,
} from './UnifiedLobbyExtras';

export interface UnifiedChipOption<T extends string | number = string> {
  value: T;
  label: string;
}

export interface UnifiedOpenRoomItem {
  id: string;
  code: string;
  name?: string;
  hasPassword?: boolean;
  isPrivate?: boolean;
  metaText: string;
  playerCount: number;
  maxPlayers: number;
}

export interface UnifiedRosterPlayer {
  id: string;
  actorId: string;
  playerId?: string | null;
  displayName: string;
  subtext: string;
  isHost: boolean;
  isBot: boolean;
  ready: boolean;
  dotColor?: string;
}

export function resolveLobbyErrorMessage(err: unknown, t: TranslateFn): string {
  const kind = getLobbyErrorKind(err);
  if (kind === 'wrong_password') return t('minigame.lobby.wrongPassword');
  if (kind === 'room_full') return t('minigame.lobby.roomFull');
  if (kind === 'no_open_room') return t('minigame.lobby.noQuickJoinRoom');
  if (kind === 'not_found') return t('minigame.lobby.roomNotFound');
  return t('minigame.roomErrorGeneric');
}

export function getDefaultDifficultyOptions(
  t: TranslateFn,
): UnifiedChipOption<'easy' | 'medium' | 'hard'>[] {
  return [
    { value: 'easy', label: t('minigame.lobby.diffEasy') },
    { value: 'medium', label: t('minigame.lobby.diffMedium') },
    { value: 'hard', label: t('minigame.lobby.diffHard') },
  ];
}

export interface LobbyCreateMetaFieldsProps<
  TMode extends string = string,
  TDiff extends string = string,
> {
  t: TranslateFn;
  roomName: string;
  onChangeRoomName: (v: string) => void;
  isPrivate: boolean;
  onChangeIsPrivate: (v: boolean) => void;
  password: string;
  onChangePassword: (v: string) => void;
  seatOptions?: readonly number[];
  selectedSeats?: number;
  onSelectSeats?: (count: number) => void;
  difficultyOptions?: readonly UnifiedChipOption<TDiff>[];
  selectedDifficulty?: TDiff;
  onSelectDifficulty?: (diff: TDiff) => void;
  modeLabel?: string;
  modeOptions?: readonly UnifiedChipOption<TMode>[];
  selectedMode?: TMode;
  onSelectMode?: (mode: TMode) => void;
}

export function LobbyCreateMetaFields<
  TMode extends string = string,
  TDiff extends string = string,
>({
  t,
  roomName,
  onChangeRoomName,
  isPrivate,
  onChangeIsPrivate,
  password,
  onChangePassword,
  seatOptions,
  selectedSeats,
  onSelectSeats,
  difficultyOptions,
  selectedDifficulty,
  onSelectDifficulty,
  modeLabel,
  modeOptions,
  selectedMode,
  onSelectMode,
}: LobbyCreateMetaFieldsProps<TMode, TDiff>) {
  if (__MAIN_THREAD__) return null;

  return (
    <view className="unified-lobby-section">
      <LynxInput
        label={t('minigame.lobby.roomNameLabel')}
        placeholder={t('minigame.lobby.roomNamePlaceholder')}
        value={roomName}
        onChange={onChangeRoomName}
      />

      <view className="unified-lobby-field-group">
        <text className="minigame-config-label">{t('minigame.lobby.privacyLabel')}</text>
        <view className="unified-lobby-chip-row">
          <view
            className={
              !isPrivate ? 'unified-lobby-chip unified-lobby-chip--active' : 'unified-lobby-chip'
            }
            accessibility-element={true}
            accessibility-label={t('minigame.lobby.publicOpt')}
            accessibility-traits={!isPrivate ? 'selected' : 'button'}
            bindtap={() => onChangeIsPrivate(false)}
          >
            <text
              className={
                !isPrivate
                  ? 'unified-lobby-chip-text unified-lobby-chip-text--active'
                  : 'unified-lobby-chip-text'
              }
            >
              {t('minigame.lobby.publicOpt')}
            </text>
          </view>
          <view
            className={
              isPrivate ? 'unified-lobby-chip unified-lobby-chip--active' : 'unified-lobby-chip'
            }
            accessibility-element={true}
            accessibility-label={t('minigame.lobby.privateOpt')}
            accessibility-traits={isPrivate ? 'selected' : 'button'}
            bindtap={() => onChangeIsPrivate(true)}
          >
            <text
              className={
                isPrivate
                  ? 'unified-lobby-chip-text unified-lobby-chip-text--active'
                  : 'unified-lobby-chip-text'
              }
            >
              {t('minigame.lobby.privateOpt')}
            </text>
          </view>
        </view>
      </view>

      <LynxInput
        label={t('minigame.lobby.passwordLabel')}
        placeholder={t('minigame.lobby.passwordPlaceholder')}
        value={password}
        onChange={onChangePassword}
      />

      {modeOptions && modeOptions.length > 0 && onSelectMode && (
        <view className="unified-lobby-field-group">
          <text className="minigame-config-label">{modeLabel || t('minigame.modeLabel')}</text>
          <view className="unified-lobby-chip-row">
            {modeOptions.map((opt) => {
              const active = opt.value === selectedMode;
              return (
                <view
                  key={opt.value}
                  className={
                    active ? 'unified-lobby-chip unified-lobby-chip--active' : 'unified-lobby-chip'
                  }
                  accessibility-element={true}
                  accessibility-label={opt.label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectMode(opt.value)}
                >
                  <text
                    className={
                      active
                        ? 'unified-lobby-chip-text unified-lobby-chip-text--active'
                        : 'unified-lobby-chip-text'
                    }
                  >
                    {opt.label}
                  </text>
                </view>
              );
            })}
          </view>
        </view>
      )}

      {seatOptions && seatOptions.length > 0 && onSelectSeats && (
        <view className="unified-lobby-field-group">
          <text className="minigame-config-label">{t('minigame.lobby.seatsLabel')}</text>
          <view className="unified-lobby-chip-row">
            {seatOptions.map((count) => {
              const active = count === selectedSeats;
              return (
                <view
                  key={`seat-${count}`}
                  className={
                    active ? 'unified-lobby-chip unified-lobby-chip--active' : 'unified-lobby-chip'
                  }
                  accessibility-element={true}
                  accessibility-label={`${count}P`}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectSeats(count)}
                >
                  <text
                    className={
                      active
                        ? 'unified-lobby-chip-text unified-lobby-chip-text--active'
                        : 'unified-lobby-chip-text'
                    }
                  >
                    {`${count}P`}
                  </text>
                </view>
              );
            })}
          </view>
        </view>
      )}

      {difficultyOptions && difficultyOptions.length > 0 && onSelectDifficulty && (
        <view className="unified-lobby-field-group">
          <text className="minigame-config-label">{t('minigame.lobby.difficultyLabel')}</text>
          <view className="unified-lobby-chip-row">
            {difficultyOptions.map((opt) => {
              const active = opt.value === selectedDifficulty;
              return (
                <view
                  key={opt.value}
                  className={
                    active ? 'unified-lobby-chip unified-lobby-chip--active' : 'unified-lobby-chip'
                  }
                  accessibility-element={true}
                  accessibility-label={opt.label}
                  accessibility-traits={active ? 'selected' : 'button'}
                  bindtap={() => onSelectDifficulty(opt.value)}
                >
                  <text
                    className={
                      active
                        ? 'unified-lobby-chip-text unified-lobby-chip-text--active'
                        : 'unified-lobby-chip-text'
                    }
                  >
                    {opt.label}
                  </text>
                </view>
              );
            })}
          </view>
        </view>
      )}
    </view>
  );
}

export interface LobbyQuickJoinSectionProps {
  t: TranslateFn;
  busy: boolean;
  roomCodeInput: string;
  onChangeRoomCode: (v: string) => void;
  passwordInput: string;
  onChangePassword: (v: string) => void;
  passwordRequiredCode: string | null;
  onClearPasswordRequired?: () => void;
  onQuickJoin: () => void;
  onJoinByCode: (explicitCode?: string, explicitPassword?: string) => void;
  onPromptRoomPassword: (code: string) => void;
  openRooms: readonly UnifiedOpenRoomItem[];
  loadingRooms: boolean;
  emptyRoomsText: string;
  onRefreshRooms: () => void;
  primaryBtnClass?: string;
}

export const LobbyQuickJoinSection = memo(function LobbyQuickJoinSection({
  t,
  busy,
  roomCodeInput,
  onChangeRoomCode,
  passwordInput,
  onChangePassword,
  passwordRequiredCode,
  onClearPasswordRequired,
  onQuickJoin,
  onJoinByCode,
  onPromptRoomPassword,
  openRooms,
  loadingRooms,
  emptyRoomsText,
  onRefreshRooms,
  primaryBtnClass = 'btn-primary',
}: LobbyQuickJoinSectionProps) {
  if (__MAIN_THREAD__) return null;

  const [manualPasswordOpen, setManualPasswordOpen] = useState(false);
  const showPasswordField =
    manualPasswordOpen || Boolean(passwordRequiredCode) || passwordInput.length > 0;

  return (
    <view className="unified-lobby-columns">
      <view className="unified-lobby-col-main">
        <view className="unified-quick-join-card">
          <view
            className={
              busy
                ? 'unified-quick-join-btn unified-quick-join-btn--disabled'
                : 'unified-quick-join-btn'
            }
            accessibility-element={true}
            accessibility-label={t('minigame.lobby.quickJoinBtn')}
            accessibility-traits="button"
            bindtap={() => {
              if (!busy) onQuickJoin();
            }}
          >
            <NavIcon name="play" size={14} color="#ffffff" />
            <text className="unified-quick-join-btn-text">
              {busy ? t('minigame.joiningRoom') : t('minigame.lobby.quickJoinBtn')}
            </text>
          </view>
          <text className="unified-quick-join-hint">{t('minigame.lobby.quickJoinHint')}</text>
        </view>

        <LynxInput
          label={t('minigame.roomCodeLabel')}
          placeholder={t('minigame.roomCodePlaceholder')}
          value={roomCodeInput}
          onChange={(val) => {
            onChangeRoomCode(val);
            if (passwordRequiredCode && val.trim().toUpperCase() !== passwordRequiredCode) {
              onClearPasswordRequired?.();
            }
          }}
          confirmType="done"
          onConfirm={() => onJoinByCode()}
        />

        {showPasswordField ? (
          <LynxInput
            label={t('minigame.lobby.joinPasswordLabel')}
            placeholder={t('minigame.lobby.joinPasswordPlaceholder')}
            value={passwordInput}
            onChange={onChangePassword}
            confirmType="done"
            onConfirm={() => onJoinByCode()}
          />
        ) : (
          <view
            className="unified-password-toggle-link"
            accessibility-element={true}
            accessibility-label={t('minigame.lobby.joinPasswordLabel')}
            accessibility-traits="button"
            bindtap={() => setManualPasswordOpen(true)}
          >
            <text className="unified-password-toggle-text">
              + {t('minigame.lobby.joinPasswordLabel')}
            </text>
          </view>
        )}

        <view
          className={busy ? `${primaryBtnClass} btn-primary--disabled` : primaryBtnClass}
          accessibility-element={true}
          accessibility-label={t('minigame.joinAction')}
          accessibility-traits="button"
          bindtap={() => {
            if (!busy) onJoinByCode();
          }}
        >
          <text className="btn-primary-text">
            {busy ? t('minigame.joiningRoom') : t('minigame.joinAction')}
          </text>
        </view>
      </view>

      <view className="unified-lobby-col-side">
        <view className="unified-open-rooms-head">
          <text className="minigame-config-label">{t('minigame.openRoomsHeading')}</text>
          <view
            className="unified-refresh-btn"
            accessibility-element={true}
            accessibility-label={t('minigame.lobby.refreshRooms')}
            accessibility-traits="button"
            bindtap={onRefreshRooms}
          >
            <NavIcon name="refresh" size={12} color="var(--color-01)" />
            <text className="unified-refresh-text">{t('minigame.lobby.refreshRooms')}</text>
          </view>
        </view>

        {loadingRooms ? (
          <text className="muted-text">{t('common.loading')}</text>
        ) : openRooms.length === 0 ? (
          <text className="muted-text">{emptyRoomsText}</text>
        ) : (
          <scroll-view className="minigame-open-rooms-scroll" scroll-orientation="vertical">
            <view className="minigame-open-rooms-list">
              {openRooms.map((room) => (
                <view key={room.id} className="minigame-open-room-row">
                  <view className="minigame-open-room-info">
                    <view className="unified-room-title-row">
                      <text className="minigame-open-room-code" text-maxline="1">
                        {room.name && room.name !== `Phòng ${room.code}`
                          ? `${room.name} (#${room.code})`
                          : `#${room.code}`}
                      </text>
                      {room.hasPassword && (
                        <view className="unified-lock-pill">
                          <text className="unified-lock-pill-text">
                            {t('minigame.lobby.lockBadge')}
                          </text>
                        </view>
                      )}
                    </view>
                    <text className="minigame-open-room-meta" text-maxline="1">
                      {`${room.metaText} | ${room.playerCount}/${room.maxPlayers}`}
                    </text>
                  </view>
                  <view
                    className="btn-outline minigame-join-small-btn"
                    accessibility-element={true}
                    accessibility-label={`${t('minigame.joinAction')} #${room.code}`}
                    accessibility-traits="button"
                    bindtap={() => {
                      if (busy) return;
                      if (room.hasPassword && !passwordInput.trim()) {
                        onPromptRoomPassword(room.code);
                        return;
                      }
                      onJoinByCode(room.code, passwordInput.trim() || undefined);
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
    </view>
  );
});

export interface LobbyWaitingHeaderProps {
  t: TranslateFn;
  game: ArcadeLobbyGame;
  roomCode: string;
  roomName?: string;
  isPrivate?: boolean;
  hasPassword?: boolean;
  codeCopied: boolean;
  linkCopied: boolean;
  onCopyCode: () => void;
  onCopyInviteLink: (url: string) => void;
}

export const LobbyWaitingHeader = memo(function LobbyWaitingHeader({
  t,
  game,
  roomCode,
  roomName,
  isPrivate,
  hasPassword,
  codeCopied,
  linkCopied,
  onCopyCode,
  onCopyInviteLink,
}: LobbyWaitingHeaderProps) {
  if (__MAIN_THREAD__) return null;

  const inviteUrl = buildMobileInviteUrl(game, roomCode);
  const showCustomName = Boolean(
    roomName && roomName.trim().length > 0 && roomName.trim() !== `Phòng ${roomCode}`,
  );

  return (
    <view className="unified-waiting-header">
      <view className="unified-waiting-top">
        <view className="minigame-code-meta">
          <text className="minigame-config-label">{t('minigame.roomCodeLabel')}</text>
          <text className="minigame-code-value">#{roomCode}</text>
          {showCustomName && (
            <text className="unified-waiting-name" text-maxline="1">
              {roomName}
            </text>
          )}
        </view>
        <view className="unified-room-title-row">
          {isPrivate && (
            <view className="unified-private-pill">
              <text className="unified-private-pill-text">
                {t('minigame.lobby.privateBadge')}
              </text>
            </view>
          )}
          {hasPassword && (
            <view className="unified-lock-pill">
              <text className="unified-lock-pill-text">{t('minigame.lobby.lockBadge')}</text>
            </view>
          )}
        </view>
      </view>

      <view className="unified-waiting-copy-row">
        <view
          className="unified-waiting-copy-btn"
          accessibility-element={true}
          accessibility-label={t('minigame.copyCode')}
          accessibility-traits="button"
          bindtap={onCopyCode}
        >
          <NavIcon name="copy" size={14} color="var(--color-01)" />
          <text className="unified-waiting-copy-text">
            {codeCopied ? t('minigame.codeCopied') : t('minigame.copyCode')}
          </text>
        </view>
        <view
          className="unified-waiting-copy-btn"
          accessibility-element={true}
          accessibility-label={t('minigame.lobby.copyInviteLink')}
          accessibility-traits="button"
          bindtap={() => onCopyInviteLink(inviteUrl)}
        >
          <NavIcon name="link" size={14} color="var(--color-01)" />
          <text className="unified-waiting-copy-text">
            {linkCopied ? t('minigame.lobby.inviteLinkCopied') : t('minigame.lobby.copyInviteLink')}
          </text>
        </view>
      </view>
    </view>
  );
});

export interface LobbyPlayerRosterProps {
  t: TranslateFn;
  players: readonly UnifiedRosterPlayer[];
  selfPlayerId: string;
  isHost: boolean;
  busy: boolean;
  onToggleReady: (nextReady: boolean) => void;
  onKickPlayer: (player: UnifiedRosterPlayer) => void;
}

export const LobbyPlayerRoster = memo(function LobbyPlayerRoster({
  t,
  players,
  selfPlayerId,
  isHost,
  busy,
  onToggleReady,
  onKickPlayer,
}: LobbyPlayerRosterProps) {
  if (__MAIN_THREAD__) return null;

  const strippedSelf = selfPlayerId.trim().replace(/^(user|guest):/i, '');
  const selfPlayer = players.find((p) => {
    if (!strippedSelf) return false;
    const ids = [p.id, p.playerId, p.actorId]
      .map((v) => (typeof v === 'string' ? v.trim() : ''))
      .filter((v) => v.length > 0);
    return ids.some((id) => id === selfPlayerId || id.replace(/^(user|guest):/i, '') === strippedSelf);
  });
  const showSelfReadyBtn = Boolean(!isHost && selfPlayer && !selfPlayer.isBot);
  const selfReady = Boolean(selfPlayer?.ready);

  return (
    <view className="unified-roster-wrap">
      {players.map((p, idx) => {
        const canKick = isHost && !p.isHost;
        return (
          <view key={p.id || `seat-${idx}`} className="unified-roster-row">
            <view className="unified-roster-left">
              {p.dotColor ? (
                <view
                  className="unified-roster-dot"
                  style={{ backgroundColor: p.dotColor }}
                />
              ) : null}
              <view className="unified-roster-meta">
                <text className="minigame-room-player-name" text-maxline="1">
                  {p.displayName}
                </text>
                {!!p.subtext && (
                  <text className="kittens-lobby-player-sub" text-maxline="1">
                    {p.subtext}
                  </text>
                )}
              </view>
            </view>

            <view className="unified-roster-right">
              {p.isHost ? (
                <view className="minigame-role-pill minigame-role-pill--member">
                  <text className="minigame-role-pill-text minigame-role-pill-text--member">
                    {t('minigame.hostBadge')}
                  </text>
                </view>
              ) : p.isBot ? (
                <view className="minigame-role-pill minigame-role-pill--guest">
                  <text className="minigame-role-pill-text minigame-role-pill-text--guest">
                    {t('minigame.botBadge')}
                  </text>
                </view>
              ) : (
                <view
                  className={
                    p.ready ? 'unified-ready-pill' : 'unified-ready-pill unified-ready-pill--off'
                  }
                >
                  <text
                    className={
                      p.ready
                        ? 'unified-ready-pill-text'
                        : 'unified-ready-pill-text unified-ready-pill-text--off'
                    }
                  >
                    {p.ready ? t('minigame.lobby.readyStatus') : t('minigame.lobby.notReadyStatus')}
                  </text>
                </view>
              )}

              {canKick && (
                <view
                  className="unified-kick-btn"
                  accessibility-element={true}
                  accessibility-label={`${t('minigame.lobby.kickBtn')} ${p.displayName}`}
                  accessibility-traits="button"
                  bindtap={() => {
                    if (!busy) onKickPlayer(p);
                  }}
                >
                  <text className="unified-kick-btn-text">{t('minigame.lobby.kickBtn')}</text>
                </view>
              )}
            </view>
          </view>
        );
      })}

      {showSelfReadyBtn && (
        <view
          className={
            selfReady
              ? 'unified-ready-toggle-btn unified-ready-toggle-btn--unready'
              : 'unified-ready-toggle-btn'
          }
          accessibility-element={true}
          accessibility-label={
            selfReady ? t('minigame.lobby.toggleUnreadyBtn') : t('minigame.lobby.toggleReadyBtn')
          }
          accessibility-traits="button"
          bindtap={() => {
            if (!busy) onToggleReady(!selfReady);
          }}
        >
          <NavIcon
            name="check"
            size={14}
            color={selfReady ? 'var(--color-01)' : '#ffffff'}
          />
          <text
            className={
              selfReady
                ? 'unified-ready-toggle-text unified-ready-toggle-text--unready'
                : 'unified-ready-toggle-text'
            }
          >
            {selfReady ? t('minigame.lobby.toggleUnreadyBtn') : t('minigame.lobby.toggleReadyBtn')}
          </text>
        </view>
      )}
    </view>
  );
});
