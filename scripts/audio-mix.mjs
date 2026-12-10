#!/usr/bin/env node
/**
 * Places one narration clip at the start of each card and mixes them into one track,
 * so the bot can send one mp3 per card instead of a pre-mixed file.
 *
 *   node scripts/audio-mix.mjs --props kinetic.json --clips a.mp3,b.mp3,c.mp3 --out out/mix.wav
 *
 * Clip 1 starts at card 1, clip 2 at card 2, and so on. Two things stop the voice from
 * running over the next card:
 *   1. every card is stretched (never shortened) so that it is at least as long as its own
 *      narration plus a gap (0.3s by default), and the new durations are written back into
 *      the props file, so the picture follows its own audio instead of a fixed guess;
 *   2. the clips are placed at those card starts and the mix refuses to run if two clips
 *      would ever sound at the same time.
 * A clip shorter than its card keeps the card as it is (the extra time is silence).
 * Needs only ffmpeg, ffprobe and node.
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
    'usage: node scripts/audio-mix.mjs --props kinetic.json --clips a.mp3,b.mp3 --out out/mix.wav\n' +
      '       [--gap 0.3] [--lead 0] [--no-write]\n',
  );
  process.exit(args.help || args.h ? 0 : 1);
}

const propsPath = path.resolve(String(args.props));
if (!fs.existsSync(propsPath)) die(`props file not found: ${propsPath}`);
const props = JSON.parse(fs.readFileSync(propsPath, 'utf8'));
const fps = Number(args.fps) || Number(props.fps) || 60;
const lead = Number(args.lead) || 0;
// silence kept between the end of one card's narration and the start of the next
const gap = args.gap === undefined ? 0.3 : Number(args.gap);
if (!(gap >= 0)) die(`--gap must be a number of seconds >= 0, got ${args.gap}`);
const gapFrames = Math.round(gap * fps);

// البوت بيبعت scenes (BotVideo) والكينيتيك بيبعت cards — بنقرا الاتنين بنفس قواعد src/timeline.ts
const DEFAULT_SCENE_SECONDS = {title: 3.5, bullets: 5, text: 4, image: 4, quote: 3.5, cta: 3};
const cardKey = Array.isArray(props.cards) && props.cards.length
  ? 'cards'
  : (Array.isArray(props.scenes) ? 'scenes' : null);
if (!cardKey) die('this mix needs "cards" or "scenes" with durations');
const cards = props[cardKey];
if (cards.length === 0) die('this mix needs a non-empty "cards" or "scenes" array');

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

const probeDuration = (file) => {
  const res = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
    encoding: 'utf8',
  });
  if (res.error || res.status !== 0) {
    die(`could not read ${file}: ${(res.stderr || res.error?.message || '').toString().trim().slice(0, 400)}`);
  }
  const duration = Number(String(res.stdout).trim());
  if (!(duration > 0)) die(`could not read the duration of ${file}`);
  return duration;
};
const clipSeconds = clips.map((clip) => probeDuration(path.resolve(clip)));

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
const transition = typeof theme.transition === 'string' ? theme.transition : 'fade';
const baseFrames = cards.map(sceneFrames);
let overlap = 0;
if (transition === 'dissolve' && cards.length >= 2) {
  overlap = Math.max(0, Math.min(Math.round(fps * 0.4), Math.floor(Math.min(...baseFrames) / 3)));
}

// a card has to be long enough for its own clip, the gap after it, and (in the dissolve
// template) the frames the next card starts before this one ends
const clipFrames = clips.map((_, i) => Math.max(1, Math.ceil(clipSeconds[i] * fps)));
const frameCounts = baseFrames.map((frames, i) => {
  if (i >= clipFrames.length) return frames;
  const needed = clipFrames[i] + gapFrames + (i < cards.length - 1 ? overlap : 0);
  return Math.max(frames, needed);
});

let frames = 0;
const starts = frameCounts.map((count) => {
  const from = frames;
  frames += count - overlap;
  return from;
});
const totalFrames = Math.max(1, frames + overlap);
const totalSeconds = totalFrames / fps;

// the whole point: no clip may sound while another one is still talking
for (let i = 1; i < clips.length; i++) {
  const prevEnd = starts[i - 1] + clipFrames[i - 1];
  if (starts[i] < prevEnd) {
    die(
      `clip ${i + 1} would start at ${(starts[i] / fps).toFixed(2)}s but clip ${i} only ends at ` +
        `${(prevEnd / fps).toFixed(2)}s - the narration would overlap`,
    );
  }
  const silence = (starts[i] - prevEnd) / fps;
  if (silence + 1e-6 < gap) {
    die(`only ${silence.toFixed(3)}s of silence before clip ${i + 1}, need ${gap}s`);
  }
}

// write the stretched durations back, so the composition renders the length of its own audio
const changed = [];
if (!args['no-write']) {
  cards.forEach((card, i) => {
    if (i >= clipFrames.length) return;
    const want = Number((frameCounts[i] / fps).toFixed(6));
    if (card.duration !== want) {
      changed.push(`${i + 1}: ${typeof card.duration === 'number' ? card.duration : '(default)'}s -> ${want.toFixed(2)}s`);
      card.duration = want;
    }
  });
  if (changed.length > 0) fs.writeFileSync(propsPath, JSON.stringify(props, null, 2) + '\n');
}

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

const placed = clips.map((clip, i) => {
  const start = starts[i] / fps + lead / 1000;
  const end = start + clipSeconds[i];
  return `${path.basename(clip)} @ ${start.toFixed(2)}s -> ${end.toFixed(2)}s (card ${(frameCounts[i] / fps).toFixed(2)}s)`;
});
process.stdout.write(
  `mixed ${clips.length} clip(s) into ${out}\n` +
    `  ${placed.join('\n  ')}\n` +
    `  ${gap}s gap before every clip after the first, no clip runs over another\n` +
    (changed.length ? `  card durations stretched: ${changed.join(', ')}\n` : '') +
    `  total ${totalSeconds.toFixed(2)}s @ ${fps}fps\n`,
);
