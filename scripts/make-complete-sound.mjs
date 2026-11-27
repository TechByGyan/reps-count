// Generates assets/sounds/complete.wav: a short, bright rising fanfare for "workout complete".
// Original sound made from plain sine tones (no samples). Run: node scripts/make-complete-sound.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const LENGTH = 1.6; // seconds
const samples = new Float32Array(Math.round(RATE * LENGTH));

/** A soft bell-like note: a few harmonics with a quick attack and a smooth fade. */
function note(freq, start, dur, gain) {
  const from = Math.round(start * RATE);
  const n = Math.round(dur * RATE);
  for (let i = 0; i < n && from + i < samples.length; i++) {
    const t = i / RATE;
    const attack = Math.min(1, t / 0.012);
    const env = attack * Math.exp(-t * (3.2 / dur));
    const v =
      Math.sin(2 * Math.PI * freq * t) +
      0.35 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.12 * Math.sin(2 * Math.PI * freq * 3 * t);
    samples[from + i] += v * env * gain;
  }
}

// C major arpeggio up, then a held chord (C5 E5 G5 C6 + E6 sparkle).
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5;
note(C5, 0.0, 0.35, 0.28);
note(E5, 0.11, 0.35, 0.28);
note(G5, 0.22, 0.35, 0.28);
note(C6, 0.36, 1.2, 0.3);
note(G5, 0.36, 1.2, 0.18);
note(E5, 0.36, 1.2, 0.16);
note(E6, 0.5, 0.9, 0.08);

// Normalise to a comfortable level and write a 16-bit mono WAV.
const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
const pcm = Buffer.alloc(samples.length * 2);
samples.forEach((v, i) => pcm.writeInt16LE(Math.round((v / peak) * 0.6 * 32767), i * 2));
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);

const out = fileURLToPath(new URL('../assets/sounds/complete.wav', import.meta.url));
writeFileSync(out, Buffer.concat([header, pcm]));
console.log('wrote', out, `${(header.length + pcm.length) / 1024 | 0} KB`);
