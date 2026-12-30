import { useId } from 'react';
import type { ThemeMode } from './shellTypes';

const LEFT_BRACKET_PATH = 'M 16.2 13.64 L 5.64 25.96 L 16.2 38.28';
const RIGHT_BRACKET_PATH = 'M 41.72 13.64 L 52.28 25.96 L 48.85 29.96';
const BEAN_LEFT_PATH =
  'M 33.1 10.45 C 28.01 9.81 24.08 15.81 21.47 23.38 C 18.87 30.95 18.27 38.1 22.67 40.74 C 22.56 35.21 24.31 30.13 27.88 25.59 C 31.44 21.04 33.19 15.97 33.1 10.45 Z';
const BEAN_RIGHT_PATH =
  'M 35.25 11.18 C 39.65 13.82 39.05 20.97 36.45 28.54 C 33.84 36.11 29.91 42.11 24.82 41.47 C 24.73 35.95 26.48 30.88 30.04 26.33 C 33.61 21.79 35.36 16.71 35.25 11.18 Z';
const GAMEPAD_BODY_PATH =
  'M 41.3 39.6 H 52.3 C 55.9 39.6 58.6 42.2 59.3 45.9 L 59.8 50.4 C 60.2 53.3 58.0 55.8 55.1 55.8 C 53.3 55.8 51.8 54.8 51.0 53.2 L 49.8 51.3 H 43.8 L 42.6 53.2 C 41.8 54.8 40.3 55.8 38.5 55.8 C 35.6 55.8 33.4 53.3 33.8 50.4 L 34.3 45.9 C 35.0 42.2 37.7 39.6 41.3 39.6 Z';
const GAMEPAD_DPAD_PATH = 'M 41.6 42.8 V 48.4 M 38.8 45.6 H 44.4';

export function BrandMarkSvg({ theme }: { theme: ThemeMode }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const leftBracket = theme === 'light' ? '#1c1c1e' : '#f5f5f7';
  const rightBracket = theme === 'light' ? '#636366' : '#a1a1a6';
  const beanHighlight = theme === 'light' ? '#d98032' : '#f8c484';
  const beanBase = theme === 'light' ? '#a85218' : '#d9823b';
  const gameStart = theme === 'light' ? '#0071e3' : '#0ea5e9';
  const gameEnd = theme === 'light' ? '#059669' : '#10b981';

  return (
    <svg width="46" height="46" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-gm`} x1="34" y1="40" x2="60" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={gameStart} />
          <stop offset="100%" stopColor={gameEnd} />
        </linearGradient>
      </defs>
      <path
        d={LEFT_BRACKET_PATH}
        stroke={leftBracket}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={RIGHT_BRACKET_PATH}
        stroke={rightBracket}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={BEAN_LEFT_PATH} fill={beanHighlight} />
      <path d={BEAN_RIGHT_PATH} fill={beanBase} />
      <path d={GAMEPAD_BODY_PATH} fill={`url(#${uid}-gm)`} />
      <path
        d={GAMEPAD_DPAD_PATH}
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="50.8" cy="46.9" r="1.45" fill="#ffffff" />
      <circle cx="54" cy="44.3" r="1.45" fill="#ffffff" />
    </svg>
  );
}
