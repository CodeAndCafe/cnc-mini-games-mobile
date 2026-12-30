import { getSharedArcadeAudioContext } from '../../lib/arcadeAudio';
import {
  LUDO_MUTED_STORAGE_KEY,
  LUDO_SPEED_STORAGE_KEY,
  type LudoAnimSpeed,
} from './ludoTypes';

export type LudoSfxKind =
  | 'dice_roll'
  | 'dice_bounce'
  | 'dice_special'
  | 'bust'
  | 'deploy'
  | 'hop'
  | 'capture'
  | 'boost'
  | 'lucky'
  | 'stair'
  | 'crown'
  | 'bonus'
  | 'victory'
  | 'defeat'
  | 'click';

export function readLudoMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(LUDO_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeLudoMuted(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LUDO_MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Non-fatal storage error
  }
}

export function readLudoAnimSpeed(): LudoAnimSpeed {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 1;
    const raw = window.localStorage.getItem(LUDO_SPEED_STORAGE_KEY);
    if (raw === '1.5') return 1.5;
    if (raw === '2') return 2;
    return 1;
  } catch {
    return 1;
  }
}

export function writeLudoAnimSpeed(speed: LudoAnimSpeed): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LUDO_SPEED_STORAGE_KEY, String(speed));
  } catch {
    // Non-fatal storage error
  }
}

export function playLudoSound(kind: LudoSfxKind, muted: boolean, stepIndex = 0): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const tone = (
      freq: number,
      start: number,
      dur: number,
      type: OscillatorType,
      gainVal: number,
      endFreq?: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(32, endFreq), start + dur);
      }
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    const woodClick = (start: number, pitch: number, gainVal: number) => {
      tone(pitch, start, 0.045, 'triangle', gainVal, pitch * 0.62);
      const len = Math.max(1, Math.floor(ctx.sampleRate * 0.028));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(pitch * 1.4, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal * 0.7, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.03);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start);
    };

    switch (kind) {
      case 'dice_roll':
        woodClick(now, 420, 0.09);
        woodClick(now + 0.055, 510, 0.08);
        woodClick(now + 0.11, 460, 0.075);
        break;
      case 'dice_bounce':
        woodClick(now, 520 + (stepIndex % 4) * 55, 0.095);
        break;
      case 'dice_special':
        tone(523.25, now, 0.1, 'triangle', 0.11);
        tone(659.25, now + 0.07, 0.11, 'triangle', 0.11);
        tone(783.99, now + 0.14, 0.14, 'sine', 0.12);
        tone(1046.5, now + 0.22, 0.24, 'sine', 0.13);
        break;
      case 'bust':
        tone(310, now, 0.16, 'sawtooth', 0.09, 220);
        tone(220, now + 0.16, 0.24, 'sawtooth', 0.09, 130);
        break;
      case 'deploy':
        tone(392, now, 0.09, 'triangle', 0.11, 523);
        tone(523, now + 0.08, 0.12, 'triangle', 0.12, 784);
        tone(784, now + 0.16, 0.16, 'sine', 0.11);
        break;
      case 'hop': {
        const pitch = 330 * Math.pow(1.06, Math.min(12, Math.max(0, stepIndex)));
        woodClick(now, pitch, 0.085);
        break;
      }
      case 'capture':
        tone(190, now, 0.11, 'square', 0.13, 62);
        tone(780, now + 0.06, 0.26, 'sine', 0.11, 210);
        woodClick(now + 0.34, 240, 0.1);
        break;
      case 'boost':
        tone(320, now, 0.18, 'sawtooth', 0.09, 980);
        tone(640, now + 0.08, 0.18, 'sine', 0.1, 1320);
        break;
      case 'lucky':
        tone(587.3, now, 0.08, 'sine', 0.1);
        tone(740.0, now + 0.07, 0.08, 'sine', 0.1);
        tone(880.0, now + 0.14, 0.12, 'triangle', 0.11);
        tone(1174.6, now + 0.22, 0.18, 'sine', 0.11);
        break;
      case 'stair': {
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
        const freq = scale[Math.max(0, Math.min(scale.length - 1, stepIndex))];
        tone(freq, now, 0.16, 'sine', 0.11);
        tone(freq * 2, now + 0.01, 0.09, 'triangle', 0.045);
        break;
      }
      case 'crown':
        tone(523.25, now, 0.11, 'triangle', 0.12);
        tone(659.25, now + 0.09, 0.11, 'triangle', 0.12);
        tone(783.99, now + 0.18, 0.14, 'triangle', 0.13);
        tone(1046.5, now + 0.28, 0.3, 'sine', 0.14);
        break;
      case 'bonus':
        tone(659.25, now, 0.09, 'sine', 0.1);
        tone(987.77, now + 0.08, 0.16, 'triangle', 0.11);
        break;
      case 'victory':
        tone(523.25, now, 0.12, 'triangle', 0.12);
        tone(659.25, now + 0.1, 0.12, 'triangle', 0.12);
        tone(783.99, now + 0.2, 0.14, 'triangle', 0.13);
        tone(1046.5, now + 0.32, 0.22, 'sine', 0.14);
        tone(1318.5, now + 0.44, 0.36, 'sine', 0.13);
        break;
      case 'defeat':
        tone(349.23, now, 0.16, 'triangle', 0.09, 293.66);
        tone(293.66, now + 0.16, 0.22, 'triangle', 0.09, 220);
        break;
      case 'click':
        tone(560, now, 0.04, 'sine', 0.07, 420);
        break;
    }
  } catch {
    // Non-fatal Web Audio error
  }
}
