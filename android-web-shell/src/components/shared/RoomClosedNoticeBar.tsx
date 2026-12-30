import type { CSSProperties } from 'react';

const BAR_STYLE: CSSProperties = {
  position: 'fixed',
  top: 10,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 9990,
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  maxWidth: '92vw',
  padding: '8px 12px',
  borderRadius: 12,
  backgroundColor: 'rgba(127, 29, 29, 0.96)',
  border: '1px solid rgba(248, 113, 113, 0.65)',
  color: '#fef2f2',
  fontSize: 12.5,
  fontWeight: 700,
  boxShadow: '0 8px 20px rgba(0, 0, 0, 0.38)',
};

const BTN_STYLE: CSSProperties = {
  padding: '5px 10px',
  borderRadius: 8,
  border: '1px solid rgba(254, 202, 202, 0.55)',
  backgroundColor: 'rgba(255, 255, 255, 0.14)',
  color: '#ffffff',
  fontSize: 11.5,
  fontWeight: 800,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export interface RoomClosedNoticeBarProps {
  notice: string | null;
  onExit: () => void;
}

export function RoomClosedNoticeBar({ notice, onExit }: RoomClosedNoticeBarProps) {
  if (!notice) return null;
  return (
    <div style={BAR_STYLE} role="alert" data-testid="room-closed-notice-bar">
      <span>{notice}</span>
      <button type="button" style={BTN_STYLE} onClick={onExit}>
        Thoát
      </button>
    </div>
  );
}
