import { getSharedArcadeAudioContext } from '../../lib/arcadeAudio';

export type BauCuaSfxName =
  | 'chip'
  | 'rattle'
  | 'bowl_whoosh'
  | 'peek_tick'
  | 'charm'
  | 'win'
  | 'tam_bao'
  | 'lose';

function playTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
  endFreq?: number,
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playBauCuaSound(name: BauCuaSfxName, muted: boolean): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;

  try {
    if (name === 'chip') {
      playTone(ctx, 1320, 0.07, 'triangle', 0.09, 0, 1780);
      playTone(ctx, 1980, 0.05, 'sine', 0.05, 0.025, 2240);
      return;
    }
    if (name === 'rattle') {
      const knocks = [0, 0.08, 0.17, 0.25, 0.34, 0.44, 0.54];
      for (let i = 0; i < knocks.length; i += 1) {
        const f = 320 + (i % 3) * 95;
        playTone(ctx, f, 0.055, 'square', 0.06, knocks[i], f * 0.62);
      }
      return;
    }
    if (name === 'bowl_whoosh') {
      playTone(ctx, 260, 0.24, 'sine', 0.11, 0, 680);
      playTone(ctx, 540, 0.14, 'triangle', 0.07, 0.07, 920);
      return;
    }
    if (name === 'peek_tick') {
      playTone(ctx, 190, 0.06, 'sine', 0.07, 0, 140);
      return;
    }
    if (name === 'charm') {
      playTone(ctx, 660, 0.12, 'triangle', 0.09, 0, 880);
      playTone(ctx, 990, 0.18, 'sine', 0.09, 0.08, 1320);
      return;
    }
    if (name === 'win') {
      playTone(ctx, 523.25, 0.14, 'triangle', 0.11, 0);
      playTone(ctx, 659.25, 0.15, 'triangle', 0.11, 0.09);
      playTone(ctx, 783.99, 0.18, 'triangle', 0.12, 0.18);
      playTone(ctx, 1046.5, 0.26, 'sine', 0.12, 0.27);
      return;
    }
    if (name === 'tam_bao') {
      // Celebratory Tet gong + pentatonic firecracker arpeggio
      playTone(ctx, 185, 0.55, 'sawtooth', 0.11, 0, 140);
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5];
      for (let i = 0; i < notes.length; i += 1) {
        playTone(ctx, notes[i], 0.18, 'triangle', 0.11, 0.06 + i * 0.065);
      }
      return;
    }
    if (name === 'lose') {
      playTone(ctx, 320, 0.16, 'sine', 0.08, 0, 220);
      playTone(ctx, 220, 0.22, 'triangle', 0.07, 0.12, 165);
    }
  } catch {
    // Non-fatal audio playback error
  }
}
