import type { CardDeckType, TokenId } from '../monopolyTypes';

export interface CardSpotlight3D {
  tileIndex: number;
  deck: CardDeckType;
  wx: number;
  wz: number;
  deckWx: number;
  deckWz: number;
  age: number;
  dur: number;
}

export interface Camera3DState {
  yaw: number;
  pitch: number;
  distance: number;
  targetX: number;
  targetZ: number;
  velYaw: number;
  velPitch: number;
  desiredYaw: number | null;
  desiredPitch: number | null;
  desiredDist: number | null;
}

export interface Token3DVisual {
  id: string;
  tokenId: TokenId;
  color: string;
  isTurn: boolean;
  x: number;
  z: number;
  y: number;
  scaleX: number;
  scaleY: number;
  queue: Array<{ x: number; z: number }>;
  segStartX: number;
  segStartZ: number;
  segEndX: number;
  segEndZ: number;
  segProgress: number;
  segDur: number;
  waitSec: number;
  moving: boolean;
  lastTile: number;
  lastInJail: boolean;
}

export interface Dice3DVisual {
  values: [number, number];
  hasRolled: boolean;
  isDoubles: boolean;
  rolling: boolean;
  elapsed: number;
  duration: number;
  x1: number;
  z1: number;
  y1: number;
  rx1: number;
  ry1: number;
  rz1: number;
  x2: number;
  z2: number;
  y2: number;
  rx2: number;
  ry2: number;
  rz2: number;
  shockProgress: number;
}

export interface Fx3DParticle {
  kind: 'coin' | 'bezier_coin' | 'spark' | 'ripple' | 'jail_bar' | 'confetti';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  sx: number;
  sz: number;
  cx: number;
  cz: number;
  ex: number;
  ez: number;
  delay: number;
  age: number;
  life: number;
  scale: number;
  rotY: number;
  spin: number;
  color: [number, number, number, number];
}

export const DEFAULT_CAM_YAW = 0.0;
export const DEFAULT_CAM_PITCH = 0.9;
export const DEFAULT_CAM_DIST = 1.92;
export const MIN_CAM_PITCH = 0.36;
export const MAX_CAM_PITCH = 1.38;
export const MIN_CAM_DIST = 1.05;
export const MAX_CAM_DIST = 3.0;

export const FACE_EULER_TOP: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [0, 0, Math.PI * 0.5],
  3: [-Math.PI * 0.5, 0, 0],
  4: [Math.PI * 0.5, 0, 0],
  5: [0, 0, -Math.PI * 0.5],
  6: [Math.PI, 0, 0],
};

export const CONFETTI_RGBA: ReadonlyArray<[number, number, number, number]> = [
  [0.88, 0.66, 0.27, 1],
  [0.86, 0.15, 0.15, 1],
  [0.09, 0.64, 0.29, 1],
  [0.0, 0.44, 0.89, 1],
  [0.93, 0.28, 0.6, 1],
  [0.92, 0.7, 0.03, 1],
];
