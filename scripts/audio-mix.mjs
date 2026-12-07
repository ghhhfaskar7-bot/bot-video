#!/usr/bin/env node
/**
 * Places one narration clip at the start of each card and mixes them into one track,
 * so the bot can send one mp3 per card instead of a pre-mixed file.
 *
 *   node scripts/audio-mix.mjs --props kinetic.json --clips a.mp3,b.mp3,c.mp3 --out out/mix.wav
 *
 * Clip 1 starts at card 1, clip 2 at card 2, and so on. The offsets come from the card
 * durations in the props file, using the same fps the renderer uses, so picture and voice
 * line up frame for frame. A clip longer than its card runs into the next card (it is not
 * cut); a missing clip just leaves the rest of the cards silent.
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

const die = (message) => {
  process.stderr.write(`\n✖ ${message}\n`);
  process.exit(1);
};

const args = parseArgs(process.argv.slice(2));
if (args.help || args.h || !args.props || !args.clips) {
  process.stdout.write(
    'usage: node scripts/audio-mix.mjs --props kinetic.json --clips a.mp3,b.mp3 --out out/mix.wav [--lead 0]\n',
  );
  process.exit(args.help || args.h ? 0 : 1);
}

const propsPath = path.resolve(String(args.props));
if (!fs.existsSync(propsPath)) die(`props file not found: ${propsPath}`);
const props = JSON.parse(fs.readFileSync(propsPath, 'utf8'));
const fps = Number(args.fps) || Number(props.fps) || 60;
const lead = Number(args.lead) || 0;

// البوت بيبعت scenes (BotVideo) والكينيتيك بيبعت cards — بنقرا الاتنين بنفس قواعد src/timeline.ts
const DEFAULT_SCENE_SECONDS = {title: 3.5, bullets: 5, text: 4, image: 4, quote: 3.5, cta: 3};
const cards = Array.isArray(props.cards) && props.cards.length
  ? props.cards
  : (Array.isArray(props.scenes) ? props.scenes : []);
if (cards.length === 0) die('this mix needs "cards" or "scenes" with durations');

const clips = String(args.clips)
  .split(',')
  .map((c) => c.trim())
  .filter(Boolean);
if (clips.length === 0) die('no audio clips given');
if (clips.length > cards.length) {
  die(`${clips.length} clips for ${cards.length} cards - one clip per card, in card order`);
}
for (const clip of clips) {
  if (!fs.existsSync(path.resolve(clip))) die(`clip not found: ${path.resolve(clip)}`);
}

// card start times, exactly as src/timeline.ts lays them out
const theme = props.theme && typeof props.theme === 'object' ? props.theme : {};
const pacing = theme.pacing && typeof theme.pacing === 'object' ? theme.pacing : {};
const fallbackSeconds = Number(pacing.defaultSceneSeconds) > 0 ? Number(pacing.defaultSceneSeconds) : undefined;
const sceneFrames = (card) => {
  const seconds =
    typeof card.duration === 'number' && card.duration > 0
      ? card.duration
      : (fallbackSeconds ? fallbackSeconds : (DEFAULT_SCENE_SECONDS[card.type] ?? 3.5));
  return Math.max(1, Math.round(seconds * fps));
};
const frameCounts = cards.map(sceneFrames);
const transition = typeof theme.transition === 'string' ? theme.transition : 'fade';
let overlap = 0;
if (transition === 'dissolve' && cards.length >= 2) {
  overlap = Math.max(0, Math.min(Math.round(fps * 0.4), Math.floor(Math.min(...frameCounts) / 3)));
}
let frames = 0;
const starts = frameCounts.map((count) => {
  const from = frames;
  frames += count - overlap;
  return from;
});
const totalSeconds = Math.max(1, frames + overlap) / fps;

const out = path.resolve(String(args.out || 'out/mix.wav'));
fs.mkdirSync(path.dirname(out), {recursive: true});

const inputs = clips.flatMap((clip) => ['-i', path.resolve(clip)]);
const chains = clips.map((_, i) => {
  const ms = Math.round((starts[i] / fps) * 1000) + lead;
  return `[${i}:a]aresample=48000,adelay=${ms}:all=1[a${i}]`;
});
const mixInputs = clips.map((_, i) => `[a${i}]`).join('');
const filter = `${chains.join(';')};${mixInputs}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,apad=whole_dur=${totalSeconds}[a]`;

const res = spawnSync(
  'ffmpeg',
  ['-y', '-v', 'error', ...inputs, '-filter_complex', filter, '-map', '[a]', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', out],
  {encoding: 'utf8'},
);
if (res.error || res.status !== 0) {
  die(`ffmpeg failed: ${(res.stderr || res.error?.message || '').toString().trim().slice(0, 400)}`);
}

const placed = clips.map((clip, i) => `${path.basename(clip)} @ ${((starts[i] / fps) * 1000 + lead).toFixed(0)}ms`);
process.stdout.write(
  `mixed ${clips.length} clip(s) into ${out}\n` +
    `  ${placed.join('\n  ')}\n` +
    `  total ${totalSeconds.toFixed(2)}s @ ${fps}fps\n`,
);
