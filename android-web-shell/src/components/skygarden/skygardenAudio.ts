import { getSharedArcadeAudioContext } from '../../lib/arcadeAudio';

export type SkygardenSfxName =
  | 'plant'
  | 'water'
  | 'harvest'
  | 'rare'
  | 'enhance_ok'
  | 'enhance_fail'
  | 'craft'
  | 'airship'
  | 'pest'
  | 'win';

function tone(
  ctx: AudioContext,
  freq: number,
  durSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
  endFreq?: number,
): void {
  const t0 = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + durSec);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durSec + 0.02);
}

export function playSkygardenSound(name: SkygardenSfxName, muted: boolean): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;

  try {
    if (name === 'plant') {
      tone(ctx, 420, 0.09, 'triangle', 0.08, 0, 580);
      return;
    }
    if (name === 'water') {
      tone(ctx, 640, 0.08, 'sine', 0.07, 0, 960);
      tone(ctx, 820, 0.09, 'sine', 0.06, 0.06, 1240);
      return;
    }
    if (name === 'harvest') {
      tone(ctx, 587.33, 0.11, 'triangle', 0.09, 0);
      tone(ctx, 880, 0.14, 'triangle', 0.1, 0.07);
      return;
    }
    if (name === 'rare') {
      const notes = [659.25, 880, 1174.66, 1567.98];
      notes.forEach((f, i) => tone(ctx, f, 0.16, 'sine', 0.1, i * 0.065));
      return;
    }
    if (name === 'enhance_ok') {
      tone(ctx, 523.25, 0.1, 'triangle', 0.09, 0);
      tone(ctx, 783.99, 0.12, 'triangle', 0.1, 0.07);
      tone(ctx, 1046.5, 0.22, 'sine', 0.11, 0.14);
      return;
    }
    if (name === 'enhance_fail') {
      tone(ctx, 310, 0.14, 'sawtooth', 0.07, 0, 210);
      return;
    }
    if (name === 'craft') {
      tone(ctx, 493.88, 0.1, 'triangle', 0.08, 0);
      tone(ctx, 739.99, 0.14, 'sine', 0.09, 0.08);
      return;
    }
    if (name === 'airship') {
      tone(ctx, 293.66, 0.16, 'triangle', 0.09, 0, 440);
      tone(ctx, 587.33, 0.18, 'triangle', 0.1, 0.12, 880);
      tone(ctx, 1174.66, 0.28, 'sine', 0.11, 0.24);
      return;
    }
    if (name === 'pest') {
      tone(ctx, 740, 0.07, 'square', 0.06, 0, 460);
      return;
    }
    if (name === 'win') {
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      fanfare.forEach((f, i) => tone(ctx, f, 0.18, 'triangle', 0.11, i * 0.075));
    }
  } catch {
    // Non-fatal audio playback error
  }
}
