#!/usr/bin/env node
/**
 * Reads the look of a reference video and writes theme.json for the renderer.
 * Needs only node + ffmpeg (ffprobe). No dependencies.
 *
 *   node scripts/style-from-video.mjs --video ref.mp4 --out theme.json
 *   GEMINI_API_KEY=... node scripts/style-from-video.mjs --video ref.mp4 --out theme.json
 *
 * What is measured, not guessed: palette (k-means on the real frames), cut density,
 * average shot length, brightness. Gemini only fills what pixels cannot tell you:
 * typography feel, text density, motion energy, mood, transition. Without a key
 * (or if the call fails) the script still produces a usable theme.
 */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* ---------------------------------------------------------------- helpers */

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

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const run = (cmd, args) => {
  const res = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 128 * 1024 * 1024});
  if (res.error) {
    if (res.error.code === 'ENOENT') {
      throw new Error(`${cmd} is not installed. On Termux run: pkg install ffmpeg`);
    }
    throw res.error;
  }
  if (res.status !== 0) {
    const tail = String(res.stderr || '').trim().split('\n').slice(-2).join(' ');
    throw new Error(`${cmd} failed (${res.status}): ${tail}`);
  }
  return res;
};

/* ------------------------------------------------------------------ probe */

const probe = (file) => {
  const out = run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]).stdout;
  const data = JSON.parse(out);
  const video = (data.streams || []).find((s) => s.codec_type === 'video');
  if (!video) throw new Error('that file has no video stream');
  const duration = Number(data.format && data.format.duration) || Number(video.duration) || 0;
  if (!(duration > 0)) throw new Error('could not read the duration of that video');
  const [num, den] = String(video.r_frame_rate || '30/1').split('/').map(Number);
  const fps = den ? Math.round(num / den) : 30;
  return {
    width: Number(video.width) || 1080,
    height: Number(video.height) || 1920,
    fps: fps > 0 ? fps : 30,
    duration,
  };
};

/* ----------------------------------------------------------------- colour */

const luma = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

const rgbToHsl = ([r, g, b]) => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return {h: 0, s: 0, l};
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  return {h: (h + 360) % 360, s, l};
};

const hslToRgb = ({h, s, l}) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb;
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = l - c / 2;
  return rgb.map((v) => Math.round(clamp((v + m) * 255, 0, 255)));
};

const hex = ([r, g, b]) =>
  '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();

const mix = (a, b, amount) => a.map((v, i) => v * (1 - amount) + b[i] * amount);

const hueGap = (a, b) => {
  const d = Math.abs(a.h - b.h) % 360;
  return d > 180 ? 360 - d : d;
};

const distance2 = (a, b) => {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
};

/** deterministic k-means so the same reference always gives the same theme */
const makeRandom = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const kmeans = (points, k, iterations = 16, seed = 7) => {
  const random = makeRandom(seed);
  const centers = [points[Math.floor(random() * points.length)].slice()];
  while (centers.length < Math.min(k, points.length)) {
    const d2 = points.map((p) => Math.min(...centers.map((c) => distance2(p, c))));
    const total = d2.reduce((a, b) => a + b, 0);
    let pick = Math.floor(random() * points.length);
    if (total > 0) {
      let r = random() * total;
      for (let i = 0; i < d2.length; i++) {
        r -= d2[i];
        if (r <= 0) {
          pick = i;
          break;
        }
      }
    }
    centers.push(points[pick].slice());
  }

  const assign = new Array(points.length).fill(-1);
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      let best = 0;
      let bestDistance = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = distance2(points[i], centers[c]);
        if (d < bestDistance) {
          bestDistance = d;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        moved = true;
      }
    }
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < points.length; i++) {
      const c = assign[i];
      const p = points[i];
      sums[c][0] += p[0];
      sums[c][1] += p[1];
      sums[c][2] += p[2];
      sums[c][3] += 1;
    }
    for (let c = 0; c < centers.length; c++) {
      if (sums[c][3] > 0) {
        centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
      }
    }
    if (!moved && it > 0) break;
  }

  const counts = new Array(centers.length).fill(0);
  for (const a of assign) if (a >= 0) counts[a]++;
  return centers
    .map((center, i) => ({center: center.map(Math.round), count: counts[i]}))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
};

/* ----------------------------------------------------------------- frames */

const grabFrames = (file, duration, count, tmpDir) => {
  const rawFrames = [];
  const jpgFrames = [];

  for (let i = 0; i < count; i++) {
    const time = (duration * (i + 0.5)) / count;

    const rawPath = path.join(tmpDir, `frame-${i}.rgb`);
    run('ffmpeg', [
      '-v', 'error', '-ss', time.toFixed(3), '-i', file, '-frames:v', '1',
      '-vf', 'scale=80:-2', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-y', rawPath,
    ]);
    const raw = fs.readFileSync(rawPath);
    const width = 80;
    const height = Math.floor(raw.length / (3 * width));
    if (height > 0) rawFrames.push({buffer: raw, width, height});

    const jpgPath = path.join(tmpDir, `frame-${i}.jpg`);
    run('ffmpeg', [
      '-v', 'error', '-ss', time.toFixed(3), '-i', file, '-frames:v', '1',
      '-vf', 'scale=420:-2', '-q:v', '5', '-y', jpgPath,
    ]);
    const jpg = fs.readFileSync(jpgPath);
    if (jpg.length > 0 && jpg.length < 900000) {
      jpgFrames.push({base64: jpg.toString('base64'), bytes: jpg.length, at: Number(time.toFixed(2))});
    }
  }

  return {rawFrames, jpgFrames};
};

const paletteFrom = (rawFrames) => {
  const points = [];
  for (const frame of rawFrames) {
    const {buffer, width, height} = frame;
    const pixels = width * height;
    const step = pixels > 3000 ? 2 : 1;
    for (let p = 0; p < pixels; p += step) {
      const offset = p * 3;
      points.push([buffer[offset], buffer[offset + 1], buffer[offset + 2]]);
    }
  }
  if (points.length < 20) throw new Error('could not read enough pixels from that video');

  const clusters = kmeans(points, 6);
  const stats = clusters.map((c) => ({
    ...c,
    l: luma(c.center),
    hsl: rgbToHsl(c.center),
    share: c.count / points.length,
  }));

  const meanLuma = points.reduce((sum, p) => sum + luma(p), 0) / points.length;

  const byDark = [...stats].sort((a, b) => a.l - b.l);
  const byLight = [...stats].sort((a, b) => b.l - a.l);

  // HSL saturation lies on near-black pixels (a dark brown reports high saturation),
  // so accents are ranked by real chroma, damped by how dark the cluster is.
  const chromaOf = (c) => (Math.max(...c.center) - Math.min(...c.center)) / 255;
  const byColour = stats
    .map((c) => ({...c, chroma: chromaOf(c), score: chromaOf(c) * (0.3 + c.share) * clamp(c.l * 2.4, 0, 1)}))
    .sort((a, b) => b.score - a.score);

  const background = byDark[0];
  const foreground = byLight[0];
  // an accent that is basically the text colour reads as no accent at all,
  // so skip clusters too close to fg and too dark/bright to sit next to text
  const accentCluster =
    byColour.find(
      (c) => c.chroma > 0.12 && c.l > 0.18 && c.l < 0.88 && distance2(c.center, foreground.center) > 2500,
    ) || byColour[0];
  const accent2Cluster =
    byColour.find(
      (c) => c !== accentCluster && c.chroma > 0.09 && hueGap(c.hsl, accentCluster.hsl) > 35,
    ) || null;

  let bg = background.center;
  let bg2 = byDark[1] ? byDark[1].center : mix(bg, accentCluster.center, 0.18);
  let fg = foreground.center;

  // keep the pair readable no matter how flat the reference is
  if (luma(fg) - luma(bg) < 0.45) {
    if (luma(bg) < 0.5) fg = [255, 255, 255];
    else {
      fg = [14, 14, 18];
      bg = mix(bg, [255, 255, 255], 0.35);
      bg2 = mix(bg2, [255, 255, 255], 0.3);
    }
  }

  const accent = accentCluster.center;
  const accent2 = accent2Cluster
    ? accent2Cluster.center
    : hslToRgb({
        h: (accentCluster.hsl.h + 42) % 360,
        s: clamp(accentCluster.hsl.s + 0.1, 0.35, 0.95),
        l: clamp(accentCluster.hsl.l, 0.4, 0.62),
      });

  const muted = mix(fg, bg, 0.45);

  return {
    colors: {
      bg: hex(bg),
      bg2: hex(bg2),
      fg: hex(fg),
      muted: hex(muted),
      accent: hex(accent),
      accent2: hex(accent2),
    },
    meanLuma,
    palette: stats.map((c) => ({hex: hex(c.center), share: Number(c.share.toFixed(3)), luma: Number(c.l.toFixed(2))})),
  };
};

/* ------------------------------------------------------------------- cuts */

const cutsFrom = (file, duration) => {
  const res = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-filter:v', "select='gt(scene,0.3)',metadata=print:file=-", '-an', '-f', 'null', '-'],
    {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024},
  );
  const text = `${res.stdout || ''}${res.stderr || ''}`;
  const times = [];
  const matches = text.matchAll(/pts_time:([0-9.]+)/g);
  for (const match of matches) {
    const t = Number(match[1]);
    if (Number.isFinite(t) && t > 0 && t < duration) times.push(t);
  }
  const cuts = times.length;
  const avgShot = duration / (cuts + 1);
  return {
    cuts,
    cutsPerMinute: Number(((cuts / duration) * 60).toFixed(1)),
    avgShotSeconds: Number(avgShot.toFixed(2)),
  };
};

/* ----------------------------------------------------------------- vision */

const VISION_PROMPT = `You are looking at 8 to 10 evenly spaced frames from one short reference video.
The colours, cut density and shot length have already been measured, so do NOT describe colours and do NOT guess hex codes.
Describe only the editorial and typographic feel, as strict JSON with exactly these keys:
{"mood":"two or three words","typography":{"weight":"light|regular|bold","style":"geometric|serif|condensed|handwritten|neutral"},"textDensity":"low|medium|high","motionEnergy":"low|medium|high","transition":"fade|slide|dissolve|none","align":"left|center","vignette":0.0,"note":"one short sentence"}
Rules: motionEnergy is about how busy the composition is. transition is how this reference most likely moves between shots. align is where the text sits. vignette is how dark the edges are, 0 to 1.`;

const askGemini = async ({jpgFrames, apiKey, model}) => {
  const parts = [{text: VISION_PROMPT}];
  for (const frame of jpgFrames) {
    parts.push({inline_data: {mime_type: 'image/jpeg', data: frame.base64}});
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          contents: [{parts}],
          generationConfig: {temperature: 0.35, responseMimeType: 'application/json'},
        }),
        signal: controller.signal,
      },
    );
    const text = await res.text();
    if (!res.ok) throw new Error(`gemini ${res.status}: ${text.slice(0, 200)}`);
    const data = JSON.parse(text);
    const answer = (data.candidates || [])
      .flatMap((c) => (c.content && c.content.parts) || [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (!answer) throw new Error('gemini returned an empty answer');
    return JSON.parse(answer);
  } finally {
    clearTimeout(timer);
  }
};

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/* ------------------------------------------------------------------ theme */

const buildTheme = ({palette, cuts, vision, options}) => {
  const speedFromPace =
    cuts.avgShotSeconds <= 1.2 ? 1.4 : cuts.avgShotSeconds <= 2.2 ? 1.15 : cuts.avgShotSeconds <= 3.5 ? 1 : 0.82;
  const energy = vision ? pick(vision.motionEnergy, ['low', 'medium', 'high'], 'medium') : 'medium';
  const speed = Number(
    clamp(speedFromPace * (energy === 'high' ? 1.2 : energy === 'low' ? 0.8 : 1), 0.5, 2).toFixed(2),
  );

  const weightName = vision && vision.typography ? pick(vision.typography.weight, ['light', 'regular', 'bold'], 'bold') : 'bold';
  const headingWeight = weightName === 'light' ? 600 : weightName === 'regular' ? 700 : 800;

  const density = vision ? pick(vision.textDensity, ['low', 'medium', 'high'], 'medium') : 'medium';
  const titleSize = density === 'high' ? 92 : density === 'low' ? 116 : 104;
  const bodySize = density === 'high' ? 46 : density === 'low' ? 58 : 54;

  const vignette =
    vision && Number.isFinite(Number(vision.vignette))
      ? Number(clamp(Number(vision.vignette), 0, 0.8).toFixed(2))
      : palette.meanLuma < 0.3
        ? 0.5
        : 0.35;

  const moodName =
    vision && typeof vision.mood === 'string' && vision.mood.trim()
      ? vision.mood
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .replace(/\s+/g, '-')
          .slice(0, 24)
      : 'from-reference';

  return {
    name: moodName || 'from-reference',
    colors: palette.colors,
    font: {
      family: 'Cairo',
      headingWeight,
      bodyWeight: 500,
      uppercase: false,
      letterSpacing: 0,
      rtl: options.rtl !== false,
    },
    motion: {
      style: energy === 'low' ? 'fade' : 'slide-up',
      speed,
      stagger: Number(clamp(0.2 - speed * 0.08, 0.06, 0.16).toFixed(2)),
    },
    layout: {
      padding: 96,
      align: vision ? pick(vision.align, ['left', 'center'], 'left') : 'left',
      titleSize,
      bodySize,
      radius: 28,
    },
    transition: vision ? pick(vision.transition, ['fade', 'slide', 'dissolve', 'none'], 'fade') : 'fade',
    vignette,
    showProgress: true,
    pacing: {
      cutsPerMinute: cuts.cutsPerMinute,
      avgShotSeconds: cuts.avgShotSeconds,
      defaultSceneSeconds: Number(clamp(cuts.avgShotSeconds, 2, 6).toFixed(2)),
    },
  };
};

/* ------------------------------------------------------------------- main */

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h || !args.video) {
    process.stdout.write(
      'usage: node scripts/style-from-video.mjs --video ref.mp4 [--out theme.json]\n' +
        '       [--frames 9] [--model gemini-2.5-flash] [--no-vision] [--ltr] [--dump]\n' +
        'env:   GEMINI_API_KEY (optional; without it the theme comes from the measurements only)\n',
    );
    if (!args.video) process.exit(args.help || args.h ? 0 : 1);
    return;
  }

  const video = String(args.video);
  const outFile = path.resolve(args.out || 'theme.json');
  const frameCount = Number(args.frames) || 9;
  const model = args.model || 'gemini-2.5-flash';
  const apiKey = args['gemini-key'] || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const useVision = !args['no-vision'] && Boolean(apiKey);

  if (!fs.existsSync(video) && !/^https?:\/\//i.test(video)) {
    throw new Error(`video not found: ${video}`);
  }

  const info = probe(video);
  process.stderr.write(`reference: ${info.width}x${info.height}, ${info.duration.toFixed(1)}s, ${info.fps}fps\n`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'style-ref-'));
  let vision = null;
  let visionNote = 'skipped (no Gemini key)';

  try {
    const {rawFrames, jpgFrames} = grabFrames(video, info.duration, frameCount, tmpDir);
    process.stderr.write(`frames: ${rawFrames.length} analysed\n`);

    const palette = paletteFrom(rawFrames);
    const cuts = cutsFrom(video, info.duration);
    process.stderr.write(
      `palette: ${palette.colors.bg} / ${palette.colors.accent} · cuts: ${cuts.cuts} (${cuts.cutsPerMinute}/min, avg shot ${cuts.avgShotSeconds}s)\n`,
    );

    if (useVision) {
      try {
        vision = await askGemini({jpgFrames, apiKey, model});
        visionNote = `gemini ${model}`;
      } catch (error) {
        visionNote = `gemini failed (${error.message.slice(0, 120)}), used measurements only`;
      }
    }

    const theme = buildTheme({palette, cuts, vision, options: {rtl: !args.ltr}});
    fs.mkdirSync(path.dirname(outFile), {recursive: true});
    fs.writeFileSync(outFile, JSON.stringify(theme, null, 2) + '\n');

    process.stdout.write(
      [
        `theme   ${outFile}`,
        `name    ${theme.name}`,
        `colors  bg ${theme.colors.bg}  bg2 ${theme.colors.bg2}  fg ${theme.colors.fg}  accent ${theme.colors.accent}  accent2 ${theme.colors.accent2}`,
        `pace    ${cuts.cutsPerMinute} cuts/min, avg shot ${cuts.avgShotSeconds}s, scene default ${theme.pacing.defaultSceneSeconds}s`,
        `motion  ${theme.motion.style}, speed ${theme.motion.speed}, transition ${theme.transition}`,
        `vision  ${visionNote}`,
        `source  ${info.width}x${info.height} ${info.fps}fps ${info.duration.toFixed(1)}s`,
        '',
      ].join('\n'),
    );

    if (args.dump) process.stdout.write(JSON.stringify({info, palette, cuts, vision}, null, 2) + '\n');
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
};

main().catch((error) => {
  process.stderr.write(`\n✖ ${error.message}\n`);
  process.exit(1);
});
