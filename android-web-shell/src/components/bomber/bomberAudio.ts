import { getSharedArcadeAudioContext } from '../../lib/arcadeAudio';

export type BomberSfxKind =
  | 'plant'
  | 'boom'
  | 'chain'
  | 'barrel'
  | 'kick'
  | 'throw'
  | 'portal'
  | 'ice'
  | 'pickup'
  | 'shield_break'
  | 'egg'
  | 'meow'
  | 'duck'
  | 'boss_warn'
  | 'boss_hit'
  | 'laser'
  | 'switch'
  | 'victory'
  | 'defeat'
  | 'draw'
  | 'click';

export function playBomberSound(kind: BomberSfxKind, muted: boolean): void {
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
        osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), start + dur);
      }
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    const noiseBurst = (start: number, dur: number, gainVal: number, filterHz: number) => {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterHz, start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start);
    };

    switch (kind) {
      case 'plant':
        tone(210, now, 0.08, 'triangle', 0.1, 130);
        break;
      case 'boom':
        tone(120, now, 0.24, 'triangle', 0.17, 36);
        noiseBurst(now, 0.26, 0.16, 720);
        break;
      case 'barrel':
        tone(145, now, 0.34, 'sawtooth', 0.18, 32);
        noiseBurst(now, 0.36, 0.2, 560);
        break;
      case 'chain':
        tone(320, now, 0.14, 'sawtooth', 0.14, 680);
        tone(520, now + 0.08, 0.18, 'triangle', 0.14, 980);
        noiseBurst(now, 0.25, 0.15, 920);
        break;
      case 'kick':
        tone(190, now, 0.09, 'square', 0.09, 340);
        break;
      case 'throw':
        tone(280, now, 0.18, 'sine', 0.1, 740);
        break;
      case 'portal':
        tone(560, now, 0.12, 'sine', 0.11, 1180);
        tone(1180, now + 0.08, 0.14, 'triangle', 0.1, 480);
        break;
      case 'ice':
        tone(1260, now, 0.12, 'sine', 0.09, 1820);
        tone(960, now + 0.07, 0.16, 'triangle', 0.09, 640);
        break;
      case 'pickup':
        tone(540, now, 0.07, 'sine', 0.1, 780);
        tone(780, now + 0.06, 0.1, 'triangle', 0.1, 1080);
        break;
      case 'shield_break':
        tone(680, now, 0.16, 'sawtooth', 0.12, 180);
        break;
      case 'egg':
        tone(523, now, 0.1, 'triangle', 0.12);
        tone(659, now + 0.09, 0.1, 'triangle', 0.12);
        tone(784, now + 0.18, 0.12, 'triangle', 0.12);
        tone(1046, now + 0.28, 0.24, 'sine', 0.14);
        break;
      case 'meow':
        tone(760, now, 0.14, 'sine', 0.11, 1080);
        tone(1080, now + 0.11, 0.18, 'sine', 0.1, 560);
        break;
      case 'duck':
        tone(480, now, 0.08, 'sawtooth', 0.1, 340);
        tone(520, now + 0.09, 0.09, 'sawtooth', 0.09, 310);
        break;
      case 'boss_warn':
        tone(175, now, 0.18, 'sawtooth', 0.13, 130);
        tone(175, now + 0.21, 0.22, 'sawtooth', 0.13, 110);
        break;
      case 'boss_hit':
        tone(260, now, 0.14, 'square', 0.13, 95);
        noiseBurst(now, 0.14, 0.12, 900);
        break;
      case 'laser':
        tone(940, now, 0.14, 'sawtooth', 0.1, 240);
        break;
      case 'switch':
        tone(420, now, 0.07, 'square', 0.09, 640);
        break;
      case 'victory':
        tone(523, now, 0.12, 'triangle', 0.12);
        tone(659, now + 0.11, 0.12, 'triangle', 0.12);
        tone(784, now + 0.22, 0.15, 'triangle', 0.13);
        tone(1046, now + 0.35, 0.3, 'sine', 0.14);
        break;
      case 'defeat':
        tone(311, now, 0.18, 'sawtooth', 0.09, 246);
        tone(246, now + 0.18, 0.24, 'sawtooth', 0.09, 164);
        break;
      case 'draw':
        tone(440, now, 0.14, 'triangle', 0.1);
        tone(523, now + 0.14, 0.18, 'sine', 0.1);
        break;
      case 'click':
        tone(560, now, 0.04, 'sine', 0.07, 420);
        break;
    }
  } catch {
    // Non-fatal Web Audio error
  }
}
