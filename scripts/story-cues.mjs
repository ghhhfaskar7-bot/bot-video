#!/usr/bin/env node
/**
 * Turns the per-scene sound cues in a story into absolute times on the finished
 * timeline, and reports the story's total length.
 *
 *   node scripts/story-cues.mjs --story public/story/libydaq.json \
 *        --timings public/story/libydaq.timings.json
 *   # stdout: 12.4,31.2,44.8   and stderr: total=49.82
 */
import fs from 'node:fs';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  args[a.slice(2)] = process.argv[i + 1];
  i++;
}

const story = JSON.parse(fs.readFileSync(args.story, 'utf8'));
const timings = JSON.parse(fs.readFileSync(args.timings, 'utf8'));

let cursor = 0;
const cues = [];
for (const scene of story.scenes) {
  const t = timings[scene.id];
  const duration = t ? t.duration : Number(story.outroSeconds ?? 2.5);
  for (const cue of scene.sfx ?? []) {
    cues.push(Number((cursor + cue.at).toFixed(2)));
  }
  cursor += duration;
}

process.stderr.write(`total=${cursor.toFixed(2)}\n`);
process.stdout.write(cues.join(',') + '\n');
