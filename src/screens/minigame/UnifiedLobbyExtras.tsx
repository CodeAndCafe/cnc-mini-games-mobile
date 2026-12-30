import { memo, useState } from '@lynx-js/react';

import type { ArcadeLobbyMyRoomItem } from '../../api/minigameLobbyShared';
import { NavIcon } from '../../components/NavIcons';
import type { TranslateFn } from '../../utils/time';
import { getCatalogGameMeta } from './ArcadeGameCatalog';
import {
  LobbyCreateMetaFields,
  type UnifiedChipOption,
} from './UnifiedLobbyControls';

export interface QuickRejoinStripProps {
  t: TranslateFn;
  rooms: ArcadeLobbyMyRoomItem[];
  rejoiningRoomId: string | null;
  onRejoin: (item: ArcadeLobbyMyRoomItem) => void;
}

export const QuickRejoinStrip = memo(function QuickRejoinStrip({
  t,
  rooms,
  rejoiningRoomId,
  onRejoin,
}: QuickRejoinStripProps) {
  if (__MAIN_THREAD__ || rooms.length === 0) return null;

  return (
    <view className="quick-rejoin-strip">
      <view className="quick-rejoin-header">
        <view className="quick-rejoin-title-row">
          <view className="quick-rejoin-dot" />
          <text className="quick-rejoin-title">{t('minigame.lobby.quickRejoinTitle')}</text>
        </view>
      </view>
      <view className="quick-rejoin-list">
        {rooms.map((item) => {
          const meta = getCatalogGameMeta(item.game);
          const gameLabel = t(meta.labelKey);
          const statusLabel =
            item.status === 'playing'
              ? t('minigame.lobby.statusPlaying')
              : t('minigame.lobby.statusWaiting');
          const busy = rejoiningRoomId === item.roomId;
          const btnLabel = t('minigame.lobby.rejoinBtn', { code: item.roomCode });
          return (
            <view key={`${item.game}-${item.roomId}`} className="quick-rejoin-row">
              <view className="quick-rejoin-info">
                <view className="quick-rejoin-code-row">
                  <view
                    className="quick-rejoin-game-dot"
                    style={{ backgroundColor: meta.accentHex }}
                  />
                  <text className="quick-rejoin-game-name" text-maxline="1">
                    {item.name ? `${gameLabel}: ${item.name}` : gameLabel}
                  </text>
                  {item.hasPassword && (
                    <view className="unified-lock-pill">
                      <text className="unified-lock-pill-text">
                        {t('minigame.lobby.lockBadge')}
                      </text>
                    </view>
                  )}
                </view>
                <text className="quick-rejoin-meta" text-maxline="1">
                  {`#${item.roomCode} | ${statusLabel} | ${item.playerCount}/${item.maxPlayers}`}
                </text>
              </view>
              <view
                className={
                  busy ? 'quick-rejoin-btn quick-rejoin-btn--disabled' : 'quick-rejoin-btn'
                }
                accessibility-element={true}
                accessibility-label={btnLabel}
                accessibility-traits="button"
                bindtap={() => {
                  if (!busy) onRejoin(item);
                }}
              >
                <NavIcon name="play" size={12} color="#ffffff" />
                <text className="quick-rejoin-btn-text">{btnLabel}</text>
              </view>
            </view>
          );
        })}
      </view>
    </view>
  );
});

export interface LobbyHostConfigPatch {
  name?: string;
  isPrivate: boolean;
  password?: string;
  clearPassword?: boolean;
  maxPlayers?: number;
  difficulty?: string;
  mode?: string;
}

export interface LobbyHostConfigBarProps {
  t: TranslateFn;
  busy: boolean;
  initialName?: string;
  initialIsPrivate?: boolean;
  initialHasPassword?: boolean;
  seatOptions?: readonly number[];
  initialSeats?: number;
  difficultyOptions?: readonly UnifiedChipOption[];
  initialDifficulty?: string;
  modeLabel?: string;
  modeOptions?: readonly UnifiedChipOption[];
  initialMode?: string;
  onSaveConfig: (patch: LobbyHostConfigPatch) => void;
}

export const LobbyHostConfigBar = memo(function LobbyHostConfigBar({
  t,
  busy,
  initialName = '',
  initialIsPrivate = false,
  initialHasPassword = false,
  seatOptions,
  initialSeats,
  difficultyOptions,
  initialDifficulty,
  modeLabel,
  modeOptions,
  initialMode,
  onSaveConfig,
}: LobbyHostConfigBarProps) {
  if (__MAIN_THREAD__) return null;

  const [expanded, setExpanded] = useState(false);
  const [nameDraft, setNameDraft] = useState(initialName);
  const [isPrivateDraft, setIsPrivateDraft] = useState(initialIsPrivate);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [seatsDraft, setSeatsDraft] = useState<number | undefined>(initialSeats);
  const [diffDraft, setDiffDraft] = useState<string | undefined>(initialDifficulty);
  const [modeDraft, setModeDraft] = useState<string | undefined>(initialMode);

  const handleOpenToggle = () => {
    if (!expanded) {
      setNameDraft(initialName);
      setIsPrivateDraft(initialIsPrivate);
      setPasswordDraft('');
      setSeatsDraft(initialSeats);
      setDiffDraft(initialDifficulty);
      setModeDraft(initialMode);
    }
    setExpanded((prev) => !prev);
  };

  return (
    <view className="unified-host-config-box">
      <view
        className="unified-host-config-toggle"
        accessibility-element={true}
        accessibility-label={t('minigame.lobby.hostConfigTitle')}
        accessibility-traits="button"
        bindtap={handleOpenToggle}
      >
        <text className="unified-host-config-title">{t('minigame.lobby.hostConfigTitle')}</text>
        <NavIcon
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={14}
          color="var(--color-01)"
        />
      </view>

      {expanded && (
        <view className="unified-host-config-body">
          <LobbyCreateMetaFields
            t={t}
            roomName={nameDraft}
            onChangeRoomName={setNameDraft}
            isPrivate={isPrivateDraft}
            onChangeIsPrivate={setIsPrivateDraft}
            password={passwordDraft}
            onChangePassword={setPasswordDraft}
            seatOptions={seatOptions}
            selectedSeats={seatsDraft}
            onSelectSeats={setSeatsDraft}
            difficultyOptions={difficultyOptions}
            selectedDifficulty={diffDraft}
            onSelectDifficulty={setDiffDraft}
            modeLabel={modeLabel}
            modeOptions={modeOptions}
            selectedMode={modeDraft}
            onSelectMode={setModeDraft}
          />
          <view className="unified-host-config-actions">
            <view
              className={busy ? 'btn-primary btn-primary--disabled' : 'btn-primary'}
              accessibility-element={true}
              accessibility-label={t('minigame.lobby.saveConfigBtn')}
              accessibility-traits="button"
              bindtap={() => {
                if (busy) return;
                onSaveConfig({
                  name: nameDraft.trim() || undefined,
                  isPrivate: isPrivateDraft,
                  password: passwordDraft.trim() || undefined,
                  maxPlayers: seatsDraft,
                  difficulty: diffDraft,
                  mode: modeDraft,
                });
                setPasswordDraft('');
              }}
            >
              <text className="btn-primary-text">{t('minigame.lobby.saveConfigBtn')}</text>
            </view>

            {initialHasPassword && (
              <view
                className="btn-outline"
                accessibility-element={true}
                accessibility-label={t('minigame.lobby.clearPasswordBtn')}
                accessibility-traits="button"
                bindtap={() => {
                  if (busy) return;
                  onSaveConfig({
                    name: nameDraft.trim() || undefined,
                    isPrivate: isPrivateDraft,
                    clearPassword: true,
                    maxPlayers: seatsDraft,
                    difficulty: diffDraft,
                    mode: modeDraft,
                  });
                  setPasswordDraft('');
                }}
              >
                <text className="btn-outline-text">{t('minigame.lobby.clearPasswordBtn')}</text>
              </view>
            )}
          </view>
        </view>
      )}
    </view>
  );
});
