import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExtendedAndroidBridge } from '../shell/shellTypes';
import { NewYearCelebrationView, type NewYearViewCopy } from './NewYearCelebrationView';
import {
  computeYearTransition,
  markNewYearCelebrationSeen,
  resolveNewYearTrigger,
  type YearTransition,
} from './newYearCelebration';
import {
  startNewYearTimeline,
  type NewYearFrame,
  type NewYearTimeline,
} from './newYearTimeline';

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

interface ActiveIntro extends NewYearFrame {
  transition: YearTransition;
  isPreview: boolean;
  reducedMotion: boolean;
}

function detectReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function getCopy({ oldYear, newYear }: YearTransition): NewYearViewCopy {
  return {
    ariaLabel: `Chúc Mừng Năm Mới ${newYear}`,
    farewell: `Tạm biệt ${oldYear}`,
    welcome: `Chào ${newYear}`,
    greeting: `Chúc Mừng Năm Mới ${newYear}`,
    subtitle: 'Bùng nổ ván đấu mới cùng Code & Cafe Mini-Games',
    skip: 'Bỏ qua',
  };
}

const BRAND = (
  <>
    <svg viewBox="0 0 64 64" fill="none">
      <path
        d="M 16.2 13.64 L 5.64 25.96 L 16.2 38.28 M 41.72 13.64 L 52.28 25.96 L 48.85 29.96"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 33.1 10.45 C 28.01 9.81 24.08 15.81 21.47 23.38 C 18.87 30.95 18.27 38.1 22.67 40.74 C 22.56 35.21 24.31 30.13 27.88 25.59 C 31.44 21.04 33.19 15.97 33.1 10.45 Z"
        fill="#d98032"
      />
      <path
        d="M 35.25 11.18 C 39.65 13.82 39.05 20.97 36.45 28.54 C 33.84 36.11 29.91 42.11 24.82 41.47 C 24.73 35.95 26.48 30.88 30.04 26.33 C 33.61 21.79 35.36 16.71 35.25 11.18 Z"
        fill="#b3601f"
      />
      <path
        d="M 41.3 39.6 H 52.3 C 55.9 39.6 58.6 42.2 59.3 45.9 L 59.8 50.4 C 60.2 53.3 58.0 55.8 55.1 55.8 C 53.3 55.8 51.8 54.8 51.0 53.2 L 49.8 51.3 H 43.8 L 42.6 53.2 C 41.8 54.8 40.3 55.8 38.5 55.8 C 35.6 55.8 33.4 53.3 33.8 50.4 L 34.3 45.9 C 35.0 42.2 37.7 39.6 41.3 39.6 Z"
        fill="#0b8a86"
      />
      <path
        d="M 41.6 42.8 V 48.4 M 38.8 45.6 H 44.4"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="50.8" cy="46.9" r="1.45" fill="#ffffff" />
      <circle cx="54" cy="44.3" r="1.45" fill="#ffffff" />
    </svg>
    <span>
      Code <b>&amp;</b> Cafe
    </span>
  </>
);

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
  const [active, setActive] = useState<ActiveIntro | null>(null);
  const timelineRef = useRef<NewYearTimeline | null>(null);
  const playedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const bridgeRef = useRef(bridge);
  bridgeRef.current = bridge;

  useEffect(() => {
    if (!ready || playedRef.current) return;

    const { shouldShow, newYear, isPreview } = resolveNewYearTrigger({
      now,
      forcePreviewYear,
      search,
      bridge: bridgeRef.current,
    });
    if (!shouldShow || newYear === null) return;

    const transition = computeYearTransition(newYear);
    const reducedMotion = detectReducedMotion();
    const timeline = startNewYearTimeline({
      reducedMotion,
      onFrame: (frame) => setActive({ ...frame, transition, isPreview, reducedMotion }),
      onSeen: () => {
        playedRef.current = true;
        if (!isPreview) {
          markNewYearCelebrationSeen(newYear, bridgeRef.current);
        }
      },
      onDone: () => {
        setActive(null);
        onCompleteRef.current?.();
      },
    });
    timelineRef.current = timeline;

    return () => {
      timeline.stop();
      setActive(null);
    };
  }, [forcePreviewYear, now, ready, search]);

  const isOpen = active !== null;
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        timelineRef.current?.dismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSkip = useCallback(() => timelineRef.current?.dismiss(), []);

  const transition = active?.transition;
  const copy = useMemo(() => (transition ? getCopy(transition) : null), [transition]);

  if (!active || !copy) {
    return null;
  }

  return (
    <NewYearCelebrationView
      {...active}
      theme={theme}
      containerMode={containerMode}
      safeAreaTop={safeAreaTop}
      safeAreaBottom={safeAreaBottom}
      copy={copy}
      brand={BRAND}
      onDismiss={handleSkip}
    />
  );
}

export default NewYearCelebrationOverlay;
