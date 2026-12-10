#!/usr/bin/env node
/**
 * The score: a generated bed, so the story ships with sound and nothing has to
 * be licensed or downloaded. Three layers and a knock:
 *
 *   drone   - two detuned low sines plus a fifth, breathing on a slow LFO
 *   air     - white noise through a one-pole lowpass, drifting in and out
 *   box     - a sparse music-box note now and then, on an A minor scale
 *   knocks  - the story's sound: a triple knock at the times you pass in
 *
 *   node scripts/music.mjs --duration 52.3 --out out/music.wav --knocks 12.4,31.2
 *
 * Deterministic: same arguments, same wav. No dependencies.
 */
import fs from 'node:fs';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  const next = process.argv[i + 1];
  if (!next || next.startsWith('--')) args[a.slice(2)] = true;
  else {
    args[a.slice(2)] = next;
    i++;
  }
}

const duration = Number(args.duration ?? 30);
const out = String(args.out ?? 'out/music.wav');
const knocks = String(args.knocks ?? '')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n) && n > 0);
const rate = 44100;
const frames = Math.ceil(duration * rate);

let seed = 1337;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const left = new Float32Array(frames);
const right = new Float32Array(frames);

/* ------------------------------------------------------------------ drone */
const droneFreqs = [55, 55.4, 82.5, 110.2];
droneFreqs.forEach((f, i) => {
  const gain = i === 0 ? 0.3 : i === 1 ? 0.26 : i === 2 ? 0.1 : 0.07;
  const lfoRate = 0.045 + i * 0.017;
  for (let n = 0; n < frames; n++) {
    const t = n / rate;
    const lfo = 0.65 + 0.35 * Math.sin(2 * Math.PI * lfoRate * t + i);
    const v = Math.sin(2 * Math.PI * f * t) * gain * lfo;
    const pan = i % 2 === 0 ? 0.5 : -0.5;
    left[n] += v * (1 - Math.max(0, pan) * 0.3);
    right[n] += v * (1 - Math.max(0, -pan) * 0.3);
  }
});

/* -------------------------------------------------------------------- air */
let lp = 0;
let lp2 = 0;
for (let n = 0; n < frames; n++) {
  const t = n / rate;
  const white = rand() * 2 - 1;
  lp = lp + 0.045 * (white - lp);
  lp2 = lp2 + 0.008 * (lp - lp2);
  const drift = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.037 * t + 1.2);
  const v = lp2 * 0.5 * (0.35 + 0.65 * drift);
  left[n] += v * 1.1;
  right[n] += v * 0.9;
}

/* -------------------------------------------------------------------- box */
const scale = [220, 261.63, 293.66, 329.63, 392, 440];
let noteAt = 3.5;
while (noteAt < duration - 1) {
  const f = scale[Math.floor(rand() * scale.length)];
  const startFrame = Math.floor(noteAt * rate);
  const len = Math.floor(2.4 * rate);
  const pan = rand() < 0.5 ? 0.35 : -0.35;
  for (let k = 0; k < len; k++) {
    const n = startFrame + k;
    if (n >= frames) break;
    const t = k / rate;
    const env = Math.exp(-t * 2.6);
    const v =
      (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 2 * t) * 0.16 + Math.sin(2 * Math.PI * f * 3.01 * t) * 0.05) *
      env *
      0.13;
    left[n] += v * (1 - Math.max(0, pan) * 0.6);
    right[n] += v * (1 - Math.max(0, -pan) * 0.6);
  }
  noteAt += 5.5 + rand() * 5.5;
}

/* ------------------------------------------------------------------ knocks */
const knock = (at, gain = 1) => {
  for (let k = 0; k < 3; k++) {
    const start = Math.floor((at + k * 0.29) * rate);
    const len = Math.floor(0.5 * rate);
    let lpN = 0;
    for (let n = 0; n < len; n++) {
      const idx = start + n;
      if (idx < 0 || idx >= frames) break;
      const t = n / rate;
      const body = Math.sin(2 * Math.PI * (78 - t * 30) * t) * Math.exp(-t * 13);
      const click = (rand() * 2 - 1) * Math.exp(-t * 90) * 0.7;
      lpN = lpN + 0.25 * (click - lpN);
      const v = (body * 0.85 + lpN * 0.5) * gain * (k === 2 ? 1.1 : 0.9);
      left[idx] += v;
      right[idx] += v * 0.92;
    }
  }
};
for (const at of knocks) knock(at, 1);

/* ----------------------------------------------------------------- master */
let peak = 0;
for (let n = 0; n < frames; n++) {
  peak = Math.max(peak, Math.abs(left[n]), Math.abs(right[n]));
}
const norm = peak > 0 ? 0.82 / peak : 1;
const fadeIn = 0.6 * rate;
const fadeOut = 1.6 * rate;

const buffer = Buffer.alloc(44 + frames * 4);
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + frames * 4, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(2, 22);
buffer.writeUInt32LE(rate, 24);
buffer.writeUInt32LE(rate * 4, 28);
buffer.writeUInt16LE(4, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(frames * 4, 40);

for (let n = 0; n < frames; n++) {
  let env = 1;
  if (n < fadeIn) env = n / fadeIn;
  const fromEnd = frames - n;
  if (fromEnd < fadeOut) env = Math.min(env, fromEnd / fadeOut);
  const l = Math.tanh(left[n] * norm * env * 1.05);
  const r = Math.tanh(right[n] * norm * env * 1.05);
  buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32000))), 44 + n * 4);
  buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32000))), 46 + n * 4);
}

fs.writeFileSync(out, buffer);
console.log(`wrote ${out}: ${duration.toFixed(2)}s, ${knocks.length} knock cues`);
