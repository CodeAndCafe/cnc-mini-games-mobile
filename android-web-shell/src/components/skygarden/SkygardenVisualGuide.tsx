import { memo } from 'react';
import { SKYGARDEN_GUIDE_STEPS, SKYGARDEN_WEATHER_CATALOG } from './skygardenCatalog';
import { SkygardenSprite } from './SkygardenSprite';
import type { SkygardenWeatherId } from './skygardenTypes';

export interface SkygardenVisualGuideProps {
  open: boolean;
  onClose: () => void;
}

const WEATHER_ORDER: readonly SkygardenWeatherId[] = [
  'sunny',
  'rainy',
  'sakura_breeze',
  'crystal_mist',
  'meteor_shower',
  'aurora_storm',
];

export const SkygardenVisualGuide = memo(function SkygardenVisualGuide({
  open,
  onClose,
}: SkygardenVisualGuideProps) {
  if (!open) return null;

  return (
    <div className="sg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Hướng dẫn nhanh Vườn Mây">
      <div className="sg-modal-card sg-cozy-modal sg-guide-modal">
        <div className="sg-drawer-head">
          <h3 className="sg-modal-title">Hướng Dẫn Nhanh Vườn Mây 2.0</h3>
          <button type="button" className="sg-btn sg-btn--muted sg-btn--compact" onClick={onClose}>
            Đóng
          </button>
        </div>

        <div className="sg-guide-grid">
          {SKYGARDEN_GUIDE_STEPS.map((step) => (
            <div key={step.id} className="sg-guide-card">
              <SkygardenSprite coord={step.sprite} size={44} alt={step.titleVi} />
              <div className="sg-guide-copy">
                <strong>{step.titleVi}</strong>
                <span className="sg-muted">{step.descVi}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="sg-sub-section">
          <div className="sg-sub-title">6 Thời Tiết Động (Đổi mỗi 3 phút)</div>
          <div className="sg-weather-legend-grid">
            {WEATHER_ORDER.map((wid) => {
              const w = SKYGARDEN_WEATHER_CATALOG[wid];
              return (
                <div key={wid} className="sg-weather-legend-item">
                  {w.sprite && <SkygardenSprite coord={w.sprite} size={30} alt={w.nameVi} />}
                  <div className="sg-guide-copy">
                    <strong>{w.nameVi}</strong>
                    <span className="sg-muted">{w.buffHintVi ?? ''}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button type="button" className="sg-btn sg-btn--primary" onClick={onClose}>
          Bắt Đầu Làm Vườn!
        </button>
      </div>
    </div>
  );
});
