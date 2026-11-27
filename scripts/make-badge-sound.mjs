// Generates assets/sounds/badge.wav: a triumphant fanfare for "badge unlocked" (challenge done).
// Original sound made from plain sine tones (no samples). Run: node scripts/make-badge-sound.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const LENGTH = 2.0; // seconds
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

// Two quick pickups, a rising arpeggio, then a bright held chord with a sparkle on top.
const G4 = 392.0, C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5, G6 = 1568.0;
note(G4, 0.0, 0.18, 0.22);
note(G4, 0.12, 0.18, 0.22);
note(C5, 0.24, 0.3, 0.26);
note(E5, 0.36, 0.3, 0.26);
note(G5, 0.48, 0.3, 0.26);
note(C6, 0.62, 1.35, 0.3);
note(G5, 0.62, 1.35, 0.18);
note(E5, 0.62, 1.35, 0.15);
note(E6, 0.78, 0.6, 0.07);
note(G6, 0.9, 0.6, 0.06);
note(C6 * 2, 1.02, 0.7, 0.04);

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

const out = fileURLToPath(new URL('../assets/sounds/badge.wav', import.meta.url));
writeFileSync(out, Buffer.concat([header, pcm]));
console.log('wrote', out, `${(header.length + pcm.length) / 1024 | 0} KB`);
