import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExtendedAndroidBridge } from '../shell/shellTypes';
import {
  buildDigitReelSequence,
  computeYearTransition,
  markNewYearCelebrationSeen,
  resolveNewYearTrigger,
} from './newYearCelebration';
import './NewYearCelebrationOverlay.css';

export type NewYearStage = 'enter' | 'sweep' | 'roll' | 'celebrate' | 'exit';

export interface NewYearCelebrationOverlayProps {
  ready?: boolean;
  theme?: 'dark' | 'light';
  containerMode?: 'viewport' | 'contained';
  safeAreaTop?: number;
  safeAreaBottom?: number;
  now?: Date;
  forcePreviewYear?: number;
  search?: string;
  bridge?: ExtendedAndroidBridge;
  onComplete?: () => void;
}

export const NEW_YEAR_TIMELINE_MS = {
  sweepStart: 850,
  rollStart: 1500,
  celebrateStart: 2950,
  exitStart: 4550,
  unmountAt: 5200,
  reducedExitStart: 1750,
  reducedUnmountAt: 2200,
  skipExitDuration: 240,
} as const;

interface ConfettiSpec {
  id: number;
  dx: string;
  dy: string;
  rot: string;
  delay: string;
  size: string;
  tone: 'gold' | 'champagne' | 'crimson' | 'emerald';
  shape: 'ribbon' | 'spark';
}

const CONFETTI_BURST: readonly ConfettiSpec[] = [
  { id: 0, dx: '-138px', dy: '-128px', rot: '-210deg', delay: '0ms', size: '10px', tone: 'gold', shape: 'ribbon' },
  { id: 1, dx: '-112px', dy: '-168px', rot: '165deg', delay: '35ms', size: '8px', tone: 'crimson', shape: 'spark' },
  { id: 2, dx: '-76px', dy: '-185px', rot: '-145deg', delay: '60ms', size: '11px', tone: 'champagne', shape: 'ribbon' },
  { id: 3, dx: '-34px', dy: '-196px', rot: '190deg', delay: '20ms', size: '8px', tone: 'emerald', shape: 'spark' },
  { id: 4, dx: '18px', dy: '-198px', rot: '-175deg', delay: '45ms', size: '10px', tone: 'gold', shape: 'ribbon' },
  { id: 5, dx: '64px', dy: '-182px', rot: '220deg', delay: '15ms', size: '9px', tone: 'crimson', shape: 'ribbon' },
  { id: 6, dx: '108px', dy: '-162px', rot: '-195deg', delay: '55ms', size: '8px', tone: 'champagne', shape: 'spark' },
  { id: 7, dx: '142px', dy: '-120px', rot: '160deg', delay: '30ms', size: '10px', tone: 'emerald', shape: 'ribbon' },
  { id: 8, dx: '-156px', dy: '-54px', rot: '140deg', delay: '70ms', size: '8px', tone: 'champagne', shape: 'spark' },
  { id: 9, dx: '156px', dy: '-48px', rot: '-155deg', delay: '65ms', size: '9px', tone: 'gold', shape: 'ribbon' },
  { id: 10, dx: '-134px', dy: '46px', rot: '-120deg', delay: '80ms', size: '9px', tone: 'emerald', shape: 'ribbon' },
  { id: 11, dx: '132px', dy: '52px', rot: '135deg', delay: '75ms', size: '8px', tone: 'crimson', shape: 'spark' },
  { id: 12, dx: '-96px', dy: '112px', rot: '180deg', delay: '90ms', size: '10px', tone: 'gold', shape: 'ribbon' },
  { id: 13, dx: '92px', dy: '116px', rot: '-170deg', delay: '85ms', size: '9px', tone: 'champagne', shape: 'ribbon' },
  { id: 14, dx: '-46px', dy: '136px', rot: '-140deg', delay: '95ms', size: '7px', tone: 'crimson', shape: 'spark' },
  { id: 15, dx: '48px', dy: '134px', rot: '150deg', delay: '100ms', size: '7px', tone: 'emerald', shape: 'spark' },
  { id: 16, dx: '-8px', dy: '-154px', rot: '240deg', delay: '50ms', size: '7px', tone: 'gold', shape: 'spark' },
  { id: 17, dx: '6px', dy: '144px', rot: '-200deg', delay: '110ms', size: '8px', tone: 'gold', shape: 'spark' },
];

function detectPrefersReducedMotion(): boolean {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  } catch {
    // Ignore when matchMedia is unavailable.
  }
  return false;
}

export function NewYearCelebrationOverlay({
  ready = true,
  theme = 'dark',
  containerMode = 'viewport',
  safeAreaTop = 0,
  safeAreaBottom = 0,
  now,
  forcePreviewYear,
  search,
  bridge,
  onComplete,
}: NewYearCelebrationOverlayProps) {
  const [activeYear, setActiveYear] = useState<number | null>(null);
  const [isPreview, setIsPreview] = useState<boolean>(false);
  const [stage, setStage] = useState<NewYearStage>('enter');
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const evaluatedRef = useRef<boolean>(false);
  const dismissingRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
  }, []);

  const finishAndUnmount = useCallback(() => {
    clearScheduledTimers();
    setActiveYear(null);
    onCompleteRef.current?.();
  }, [clearScheduledTimers]);

  const handleDismiss = useCallback(() => {
    if (activeYear === null || dismissingRef.current) {
      return;
    }
    dismissingRef.current = true;
    if (!isPreview) {
      markNewYearCelebrationSeen(activeYear, bridge);
    }
    clearScheduledTimers();
    setStage('exit');
    schedule(() => {
      finishAndUnmount();
    }, NEW_YEAR_TIMELINE_MS.skipExitDuration);
  }, [activeYear, bridge, clearScheduledTimers, finishAndUnmount, isPreview, schedule]);

  useEffect(() => {
    if (!ready || evaluatedRef.current) {
      return;
    }
    evaluatedRef.current = true;

    const decision = resolveNewYearTrigger({
      now,
      forcePreviewYear,
      search,
      bridge,
    });
    if (!decision.shouldShow || decision.newYear === null) {
      return;
    }

    if (!decision.isPreview) {
      markNewYearCelebrationSeen(decision.newYear, bridge);
    }

    const prefersReduced = detectPrefersReducedMotion();
    dismissingRef.current = false;
    setReducedMotion(prefersReduced);
    setIsPreview(decision.isPreview);
    setStage(prefersReduced ? 'celebrate' : 'enter');
    setActiveYear(decision.newYear);
  }, [bridge, forcePreviewYear, now, ready, search]);

  useEffect(() => {
    if (activeYear === null) {
      return;
    }

    clearScheduledTimers();

    if (reducedMotion) {
      schedule(() => {
        dismissingRef.current = true;
        setStage('exit');
      }, NEW_YEAR_TIMELINE_MS.reducedExitStart);
      schedule(() => {
        finishAndUnmount();
      }, NEW_YEAR_TIMELINE_MS.reducedUnmountAt);
    } else {
      schedule(() => setStage('sweep'), NEW_YEAR_TIMELINE_MS.sweepStart);
      schedule(() => setStage('roll'), NEW_YEAR_TIMELINE_MS.rollStart);
      schedule(() => setStage('celebrate'), NEW_YEAR_TIMELINE_MS.celebrateStart);
      schedule(() => {
        dismissingRef.current = true;
        setStage('exit');
      }, NEW_YEAR_TIMELINE_MS.exitStart);
      schedule(() => {
        finishAndUnmount();
      }, NEW_YEAR_TIMELINE_MS.unmountAt);
    }

    return () => {
      clearScheduledTimers();
    };
  }, [activeYear, clearScheduledTimers, finishAndUnmount, reducedMotion, schedule]);

  useEffect(() => {
    if (activeYear === null) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeYear, handleDismiss]);

  const transition = useMemo(
    () => (activeYear !== null ? computeYearTransition(activeYear) : null),
    [activeYear],
  );

  const digitReels = useMemo(() => {
    if (!transition) {
      return [];
    }
    return transition.digits.map((digit) =>
      digit.changed ? buildDigitReelSequence(digit.oldDigit, digit.newDigit) : [digit.newDigit],
    );
  }, [transition]);

  if (activeYear === null || !transition) {
    return null;
  }

  const changedIndices = transition.digits.filter((d) => d.changed).map((d) => d.index);
  const firstChangedIndex = changedIndices[0] ?? transition.digits.length - 1;
  const showNewYearGreeting = stage === 'celebrate' || stage === 'exit';
  const showConfetti = !reducedMotion && (stage === 'roll' || stage === 'celebrate');

  const rootStyle = {
    '--ny-safe-top': `${Math.max(0, Math.round(safeAreaTop))}px`,
    '--ny-safe-bottom': `${Math.max(0, Math.round(safeAreaBottom))}px`,
  } as CSSProperties;

  const rootClassName = [
    'ny-overlay',
    `ny-overlay--${theme}`,
    `ny-overlay--${containerMode}`,
    `ny-overlay--stage-${stage}`,
    reducedMotion ? 'ny-overlay--reduced' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={rootClassName}
      style={rootStyle}
      role="dialog"
      aria-modal="true"
      aria-label={`Chúc Mừng Năm Mới ${transition.newYear}`}
      data-testid="new-year-celebration-overlay"
      data-stage={stage}
      data-old-year={String(transition.oldYear)}
      data-new-year={String(transition.newYear)}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      data-preview={isPreview ? 'true' : 'false'}
    >
      <div className="ny-backdrop-glow" aria-hidden="true" />
      <div className="ny-shockwave" aria-hidden="true" />

      <button
        type="button"
        className="ny-skip-btn"
        aria-label="Bỏ qua"
        data-testid="new-year-skip-btn"
        onClick={handleDismiss}
      >
        Bỏ qua
      </button>

      <div className="ny-stage-card">
        <div className="ny-eyebrow-slot">
          <span className="ny-pill" data-testid="new-year-pill">
            {reducedMotion
              ? `Tạm biệt ${transition.oldYear} · Chào ${transition.newYear}`
              : showNewYearGreeting
                ? `Chào Đón ${transition.newYear}`
                : `Tạm biệt ${transition.oldYear}`}
          </span>
        </div>

        <div
          className="ny-year-row"
          aria-label={
            stage === 'enter' || stage === 'sweep'
              ? String(transition.oldYear)
              : String(transition.newYear)
          }
        >
          {!reducedMotion && (
            <div className="ny-swipe-blade" aria-hidden="true" />
          )}

          {transition.digits.map((digit, idx) => {
            const reel = digitReels[idx] ?? [digit.newDigit];
            const changedOrder = Math.max(0, digit.index - firstChangedIndex);
            const cardStyle = {
              '--ny-stagger': `${changedOrder * 110}ms`,
              '--ny-reel-steps': String(Math.max(1, reel.length - 1)),
            } as CSSProperties;

            const cardClass = [
              'ny-digit-card',
              digit.changed ? 'ny-digit-card--changing' : 'ny-digit-card--anchored',
            ].join(' ');

            return (
              <div
                key={digit.index}
                className={cardClass}
                style={cardStyle}
                data-testid={`new-year-digit-${digit.index}`}
                data-changed={digit.changed ? 'true' : 'false'}
                data-old-digit={digit.oldDigit}
                data-new-digit={digit.newDigit}
              >
                <div className="ny-digit-hinge" aria-hidden="true" />

                {reducedMotion || !digit.changed ? (
                  <span className="ny-digit-static">
                    {digit.changed ? digit.newDigit : digit.oldDigit}
                  </span>
                ) : (
                  <div className="ny-digit-viewport">
                    <span className="ny-digit-old" aria-hidden="true">
                      {digit.oldDigit}
                    </span>
                    <div className="ny-digit-reel" aria-hidden="true">
                      {reel.map((val, stepIdx) => (
                        <span key={`${digit.index}-${stepIdx}`} className="ny-digit-reel-cell">
                          {val}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="ny-digit-sheen" aria-hidden="true" />
              </div>
            );
          })}
        </div>

        <div className="ny-greeting-block" data-testid="new-year-greeting">
          <h1 className="ny-greeting-title">Chúc Mừng Năm Mới {transition.newYear}!</h1>
          <p className="ny-greeting-subtitle">
            Bùng nổ ván đấu mới cùng Code &amp; Cafe Mini-Games
          </p>
        </div>

        {showConfetti && (
          <div className="ny-confetti-layer" aria-hidden="true">
            {CONFETTI_BURST.map((piece) => (
              <span
                key={piece.id}
                className={`ny-confetti ny-confetti--${piece.tone} ny-confetti--${piece.shape}`}
                style={
                  {
                    '--ny-dx': piece.dx,
                    '--ny-dy': piece.dy,
                    '--ny-rot': piece.rot,
                    '--ny-delay': piece.delay,
                    '--ny-size': piece.size,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default NewYearCelebrationOverlay;
