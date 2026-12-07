#!/usr/bin/env node
/**
 * Turns an audio track into one loudness value per video frame, so the waveform
 * in the kinetic template moves with the real voice instead of a fake wave.
 *
 *   node scripts/audio-bars.mjs --audio voice.wav --props kinetic.json
 *   node scripts/audio-bars.mjs --audio voice.wav --fps 30 --duration 11.6 --out bars.json
 *
 * With --props the array is written into that JSON as "bars" (in place), which is
 * what the renderer reads. Without it, a plain JSON array is written to --out.
 * Needs only ffmpeg and node.
 */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const parseArgs = (argv) => {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
};

const probeDuration = (file) => {
  const res = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
    encoding: 'utf8',
  });
  if (res.error || res.status !== 0) {
    throw new Error(`could not read ${file}: ${(res.stderr || res.error?.message || '').toString().trim()}`);
  }
  const duration = Number(String(res.stdout).trim());
  if (!(duration > 0)) throw new Error(`could not read the duration of ${file}`);
  return duration;
};

/** mono 8kHz signed 16-bit little endian, read straight from a pipe */
const readSamples = (file) => {
  const res = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'],
    {maxBuffer: 512 * 1024 * 1024},
  );
  if (res.error || res.status !== 0) {
    throw new Error(`ffmpeg could not decode ${file}: ${(res.stderr || res.error?.message || '').toString().trim()}`);
  }
  const buffer = res.stdout;
  const count = Math.floor(buffer.length / 2);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) samples[i] = buffer.readInt16LE(i * 2) / 32768;
  return {samples, rate: 8000};
};

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[index];
};

const main = () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h || !args.audio) {
    process.stdout.write(
      'usage: node scripts/audio-bars.mjs --audio voice.wav [--props kinetic.json] [--fps 30]\n' +
        '       [--duration 11.6] [--out bars.json] [--floor 0.06]\n',
    );
    if (!args.audio) process.exit(args.help || args.h ? 0 : 1);
    return;
  }

  const audio = String(args.audio);
  if (!fs.existsSync(audio) && !/^https?:\/\//i.test(audio)) throw new Error(`audio not found: ${audio}`);

  const propsPath = args.props ? path.resolve(String(args.props)) : null;
  const props = propsPath ? JSON.parse(fs.readFileSync(propsPath, 'utf8')) : null;

  const fps = Number(args.fps) || Number(props && props.fps) || 60;
  const duration = Number(args.duration) || probeDuration(audio);
  const frameCount = Math.max(1, Math.round(duration * fps));

  const {samples, rate} = readSamples(audio);
  const windowSize = rate / fps;

  const raw = [];
  for (let frame = 0; frame < frameCount; frame++) {
    const start = Math.floor(frame * windowSize);
    const end = Math.min(samples.length, Math.floor((frame + 1) * windowSize));
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    raw.push(end > start ? Math.sqrt(sum / (end - start)) : 0);
  }

  // normalise on the loud parts, then smooth so the bars do not flicker frame to frame
  const ceiling = percentile(raw, 0.95) || 1;
  const floor = Number(args.floor) || 0.06;
  const normalised = raw.map((value) => Math.min(1, Math.max(floor, value / ceiling)));
  const smoothed = normalised.map((value, i) => {
    const prev = normalised[Math.max(0, i - 1)];
    const next = normalised[Math.min(normalised.length - 1, i + 1)];
    return Number(((prev + value * 2 + next) / 4).toFixed(3));
  });

  if (propsPath) {
    props.bars = smoothed;
    if (!props.fps) props.fps = fps;
    fs.writeFileSync(propsPath, JSON.stringify(props, null, 2) + '\n');
    process.stdout.write(
      `bars   ${smoothed.length} frames written into ${propsPath} (${duration.toFixed(2)}s @ ${fps}fps)\n` +
        `range  min ${Math.min(...smoothed).toFixed(2)} max ${Math.max(...smoothed).toFixed(2)}\n`,
    );
  } else {
    const outFile = path.resolve(args.out || 'bars.json');
    fs.writeFileSync(outFile, JSON.stringify(smoothed) + '\n');
    process.stdout.write(`bars   ${smoothed.length} frames written to ${outFile}\n`);
  }
};

try {
  main();
} catch (error) {
  process.stderr.write(`\n✖ ${error.message}\n`);
  process.exit(1);
}
