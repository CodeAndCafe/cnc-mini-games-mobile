import { getSharedArcadeAudioContext } from '../../lib/arcadeAudio';
import type { BoardGameSlug, BoardSoundEvent } from './boardTypes';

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
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + durSec);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durSec + 0.02);
}

export function playBoardSound(
  sound: BoardSoundEvent,
  game: BoardGameSlug,
  muted: boolean,
): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;
  try {
    if (sound === 'move') {
      if (game === 'go') {
        tone(ctx, 980, 0.055, 'triangle', 0.14, 0, 320);
        tone(ctx, 210, 0.04, 'sine', 0.09, 0.005, 110);
      } else if (game === 'domino') {
        tone(ctx, 1320, 0.045, 'triangle', 0.12, 0, 520);
        tone(ctx, 420, 0.05, 'sine', 0.08, 0.01, 180);
      } else if (game === 'xiangqi') {
        tone(ctx, 360, 0.075, 'triangle', 0.16, 0, 145);
        tone(ctx, 740, 0.03, 'sine', 0.07, 0, 290);
      } else {
        tone(ctx, 280, 0.07, 'triangle', 0.15, 0, 120);
      }
      return;
    }
    if (sound === 'capture') {
      tone(ctx, 520, 0.08, 'triangle', 0.18, 0, 160);
      tone(ctx, 880, 0.06, 'sine', 0.1, 0.025, 420);
      return;
    }
    if (sound === 'check') {
      tone(ctx, 660, 0.11, 'triangle', 0.15, 0);
      tone(ctx, 880, 0.16, 'triangle', 0.16, 0.09);
      return;
    }
    if (sound === 'pass' || sound === 'draw') {
      tone(ctx, 440, 0.09, 'sine', 0.11, 0, 392);
      return;
    }
    if (sound === 'illegal') {
      tone(ctx, 190, 0.11, 'sawtooth', 0.08, 0, 130);
      return;
    }
    if (sound === 'win') {
      tone(ctx, 523.25, 0.14, 'triangle', 0.15, 0);
      tone(ctx, 659.25, 0.14, 'triangle', 0.15, 0.1);
      tone(ctx, 783.99, 0.18, 'triangle', 0.16, 0.2);
      tone(ctx, 1046.5, 0.28, 'sine', 0.15, 0.32);
      return;
    }
    tone(ctx, 392, 0.16, 'triangle', 0.12, 0);
    tone(ctx, 329.63, 0.22, 'sine', 0.11, 0.13);
  } catch {
    // Non-fatal audio playback error
  }
}
