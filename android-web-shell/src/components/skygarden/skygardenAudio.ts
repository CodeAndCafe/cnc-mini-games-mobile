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
  | 'win'
  | 'decor_chime'
  | 'pet_chirp'
  | 'level_up'
  | 'stage_star'
  | 'booster_magic'
  | 'swipe_tick'
  | 'visitor_bell'
  | 'chest_open'
  | 'radial_pop'
  | 'ui_click';

const PENTATONIC_COMBO_HZ = [
  523.25,
  587.33,
  659.25,
  783.99,
  880.0,
  1046.5,
  1174.66,
  1318.51,
  1567.98,
] as const;

let cachedNoiseBuf: AudioBuffer | null = null;
let cachedNoiseCtx: AudioContext | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (typeof ctx.createBuffer !== 'function') return null;
  if (cachedNoiseBuf && cachedNoiseCtx === ctx) return cachedNoiseBuf;
  const len = Math.max(1024, Math.floor(ctx.sampleRate * 0.25));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuf = buf;
  cachedNoiseCtx = ctx;
  return buf;
}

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
  osc.frequency.setValueAtTime(Math.max(40, freq), t0);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + durSec);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), t0 + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durSec + 0.02);
}

function filteredNoise(
  ctx: AudioContext,
  fStart: number,
  fEnd: number,
  durSec: number,
  gainPeak: number,
  delaySec = 0,
): void {
  const buf = getNoiseBuffer(ctx);
  if (!buf || typeof ctx.createBufferSource !== 'function' || typeof ctx.createBiquadFilter !== 'function') {
    return;
  }
  const t0 = ctx.currentTime + delaySec;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(Math.max(80, fStart), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, fEnd), t0 + durSec);
  filter.Q.setValueAtTime(2.4, t0);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + durSec + 0.02);
}

export function playSkygardenHarvestCombo(stepIndex: number, muted: boolean): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;
  try {
    const idx = Math.max(0, Math.min(PENTATONIC_COMBO_HZ.length - 1, Math.floor(stepIndex)));
    const base = PENTATONIC_COMBO_HZ[idx];
    tone(ctx, base, 0.2, 'triangle', 0.11, 0, base * 1.006);
    tone(ctx, base * 2, 0.13, 'sine', 0.06, 0.018, base * 2.01);
    if (idx >= 4) {
      tone(ctx, base * 1.5, 0.15, 'sine', 0.055, 0.036, base * 1.51);
    }
  } catch {
    // Non-fatal audio playback error
  }
}

export function playSkygardenSound(name: SkygardenSfxName, muted: boolean): void {
  if (muted) return;
  const ctx = getSharedArcadeAudioContext();
  if (!ctx) return;

  try {
    switch (name) {
      case 'plant':
        tone(ctx, 210, 0.07, 'sine', 0.09, 0, 118);
        tone(ctx, 420, 0.09, 'triangle', 0.085, 0.04, 640);
        tone(ctx, 784, 0.07, 'sine', 0.05, 0.09, 988);
        return;
      case 'water':
        filteredNoise(ctx, 1750, 680, 0.16, 0.08, 0);
        tone(ctx, 640, 0.08, 'sine', 0.07, 0.015, 1080);
        tone(ctx, 820, 0.09, 'sine', 0.06, 0.065, 1340);
        tone(ctx, 980, 0.09, 'sine', 0.055, 0.115, 1520);
        return;
      case 'harvest':
        [523.25, 659.25, 783.99, 987.77].forEach((f, idx) =>
          tone(ctx, f, 0.16, 'triangle', 0.09, idx * 0.04, f * 1.01),
        );
        return;
      case 'rare':
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
          tone(ctx, f, 0.22, 'triangle', 0.1, i * 0.05, f * 1.02);
          tone(ctx, f * 2, 0.12, 'sine', 0.045, i * 0.05 + 0.02);
        });
        return;
      case 'enhance_ok':
        tone(ctx, 1480, 0.1, 'triangle', 0.09, 0, 1450);
        [523.25, 659.25, 783.99, 1046.5, 1567.98].forEach((f, i) =>
          tone(ctx, f, 0.2, 'triangle', 0.095, 0.055 + i * 0.045),
        );
        return;
      case 'enhance_fail':
        tone(ctx, 840, 0.1, 'sine', 0.07, 0, 600);
        tone(ctx, 510, 0.16, 'triangle', 0.07, 0.075, 392);
        return;
      case 'craft':
        tone(ctx, 493.88, 0.1, 'triangle', 0.08, 0);
        tone(ctx, 739.99, 0.14, 'sine', 0.09, 0.075);
        return;
      case 'airship':
        filteredNoise(ctx, 1200, 480, 0.24, 0.07, 0);
        tone(ctx, 440, 0.2, 'triangle', 0.09, 0.02, 587.33);
        tone(ctx, 587.33, 0.24, 'triangle', 0.095, 0.14, 659.25);
        tone(ctx, 659.25, 0.34, 'sine', 0.1, 0.26, 880);
        tone(ctx, 1046.5, 0.28, 'sine', 0.08, 0.34, 1318.51);
        return;
      case 'pest':
        filteredNoise(ctx, 2200, 900, 0.08, 0.07, 0);
        tone(ctx, 680, 0.1, 'triangle', 0.085, 0.025, 1180);
        return;
      case 'decor_chime':
        tone(ctx, 220, 0.07, 'triangle', 0.08, 0, 140);
        [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) =>
          tone(ctx, f, 0.2, 'sine', 0.06, 0.035 + i * 0.05),
        );
        return;
      case 'pet_chirp':
        tone(ctx, 980, 0.075, 'sine', 0.08, 0, 1460);
        tone(ctx, 1180, 0.085, 'sine', 0.075, 0.085, 1680);
        return;
      case 'level_up':
      case 'stage_star':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          tone(ctx, f, 0.22, 'triangle', 0.1, i * 0.06),
        );
        tone(ctx, 1567.98, 0.3, 'sine', 0.08, 0.24);
        return;
      case 'booster_magic':
        [587.33, 783.99, 987.77, 1318.51, 1760].forEach((f, i) =>
          tone(ctx, f, 0.18, 'sine', 0.07, i * 0.038, f * 1.04),
        );
        return;
      case 'swipe_tick':
        tone(ctx, 880, 0.04, 'sine', 0.05, 0, 1046.5);
        return;
      case 'visitor_bell':
        tone(ctx, 1174.66, 0.2, 'sine', 0.08, 0);
        tone(ctx, 1567.98, 0.26, 'sine', 0.075, 0.11);
        return;
      case 'chest_open':
        tone(ctx, 392, 0.1, 'triangle', 0.09, 0, 523.25);
        [659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
          tone(ctx, f, 0.22, 'sine', 0.08, 0.08 + i * 0.045),
        );
        return;
      case 'radial_pop':
        tone(ctx, 520, 0.05, 'triangle', 0.065, 0, 780);
        return;
      case 'ui_click':
        tone(ctx, 700, 0.035, 'triangle', 0.055, 0, 520);
        return;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) =>
          tone(ctx, f, 0.22, 'triangle', 0.11, i * 0.07),
        );
        return;
    }
  } catch {
    // Non-fatal audio playback error
  }
}

const MUTED_KEY = 'cnc_skygarden_muted';

export function readSkygardenMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveSkygardenMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // The choice then lasts until the game is closed.
  }
}
