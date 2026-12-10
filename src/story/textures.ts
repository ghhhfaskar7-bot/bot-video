import * as THREE from 'three';
import {asTexture, makeCanvas, mulberry32, range, shade} from './util';
import type {Expression} from './types';

/**
 * Every surface in the story engine is drawn here, once, from a seed. Canvas
 * textures are what make a scene of plain boxes read as a place: planks with
 * grain, plaster with damp patches, a facade with lit windows. They cost one
 * draw at mount and nothing per frame.
 */

const noise = (ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number, amount: number) => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
};

/* ------------------------------------------------------------------ faces */

export type FaceParams = {
  /** 1 = normal eyes, 1.3 = wide open */
  eyeScale: number;
  /** pupil radius as a fraction of the eye */
  pupil: number;
  /** radians; negative tilts the inner end of the brow up (scared), positive pushes it down (angry) */
  browAngle: number;
  /** pixels the brows sit above their neutral line */
  browLift: number;
  mouth: 'smile' | 'frown' | 'flat' | 'open' | 'o' | 'smirk' | 'grit';
  /** 0..1, how much the eyes are closed from the top */
  lid: number;
};

export const FACES: Record<Expression, FaceParams> = {
  neutral: {eyeScale: 1, pupil: 0.42, browAngle: 0, browLift: 0, mouth: 'smile', lid: 0.05},
  scared: {eyeScale: 1.28, pupil: 0.3, browAngle: -0.3, browLift: -7, mouth: 'open', lid: 0},
  sad: {eyeScale: 1.02, pupil: 0.44, browAngle: -0.22, browLift: 4, mouth: 'frown', lid: 0.12},
  angry: {eyeScale: 0.92, pupil: 0.38, browAngle: 0.34, browLift: 3, mouth: 'grit', lid: 0.18},
  surprised: {eyeScale: 1.32, pupil: 0.34, browAngle: -0.12, browLift: -10, mouth: 'o', lid: 0},
  tired: {eyeScale: 1, pupil: 0.44, browAngle: -0.06, browLift: 2, mouth: 'flat', lid: 0.42},
  smirk: {eyeScale: 1, pupil: 0.42, browAngle: -0.16, browLift: -3, mouth: 'smirk', lid: 0.1},
  blank: {eyeScale: 1, pupil: 0.42, browAngle: 0, browLift: 0, mouth: 'flat', lid: 0.2},
};

const MOUTH_W = 34;

export const faceTexture = (expression: Expression, skin: string, seed = 1) => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const p = FACES[expression] ?? FACES.neutral;
  const rand = mulberry32(seed * 7919 + 13);

  // skin, with a soft vertical gradient so the head does not read as flat paint
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, shade(skin, 0.05));
  g.addColorStop(0.72, skin);
  g.addColorStop(1, shade(skin, -0.06));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // faint stubble / cheek warmth
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = shade(skin, -0.12);
  ctx.beginPath();
  ctx.ellipse(size / 2, size * 0.78, size * 0.3, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const eyeY = size * 0.44;
  const gap = size * 0.155;
  const eyeW = size * 0.115 * p.eyeScale;
  const eyeH = size * 0.15 * p.eyeScale;

  for (const sign of [-1, 1]) {
    const cx = size / 2 + sign * gap;

    // sclera
    ctx.fillStyle = '#F7F3EC';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY, eyeW / 2, eyeH / 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // iris + pupil
    const pr = (eyeW / 2) * p.pupil * 1.55;
    ctx.fillStyle = '#2A1D14';
    ctx.beginPath();
    ctx.arc(cx, eyeY + eyeH * 0.03, pr, 0, Math.PI * 2);
    ctx.fill();
    // catchlight
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(cx - sign * pr * 0.35, eyeY - pr * 0.45, pr * 0.32, 0, Math.PI * 2);
    ctx.fill();

    // eyelid: covers the top of the eye for tired / angry looks
    if (p.lid > 0.01) {
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(cx, eyeY - eyeH * (0.5 - p.lid * 0.5), eyeW * 0.56, eyeH * p.lid * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // brow
    ctx.save();
    ctx.translate(cx, eyeY - eyeH * 0.72 - p.browLift);
    ctx.rotate(sign * p.browAngle);
    ctx.fillStyle = '#1E1712';
    const bw = eyeW * 1.15;
    const bh = size * 0.036;
    const r = bh * 0.5;
    ctx.beginPath();
    ctx.moveTo(-bw / 2 + r, -bh / 2);
    ctx.lineTo(bw / 2 - r, -bh / 2);
    ctx.quadraticCurveTo(bw / 2, -bh / 2, bw / 2, 0);
    ctx.quadraticCurveTo(bw / 2, bh / 2, bw / 2 - r, bh / 2);
    ctx.lineTo(-bw / 2 + r, bh / 2);
    ctx.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, 0);
    ctx.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + r, -bh / 2);
    ctx.fill();
    ctx.restore();
  }

  // nose: one soft shadow, no more
  ctx.fillStyle = shade(skin, -0.16);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(size / 2 + 1, size * 0.6, size * 0.032, size * 0.02, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // mouth
  const my = size * 0.72;
  ctx.strokeStyle = '#2A1712';
  ctx.fillStyle = '#2A1712';
  ctx.lineWidth = size * 0.028;
  ctx.lineCap = 'round';
  ctx.beginPath();
  switch (p.mouth) {
    case 'smile':
      ctx.arc(size / 2, my - MOUTH_W * 0.22, MOUTH_W * 0.42, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      break;
    case 'frown':
      ctx.arc(size / 2, my + MOUTH_W * 0.28, MOUTH_W * 0.42, 1.2 * Math.PI, 1.8 * Math.PI);
      ctx.stroke();
      break;
    case 'flat':
      ctx.moveTo(size / 2 - MOUTH_W * 0.38, my);
      ctx.lineTo(size / 2 + MOUTH_W * 0.38, my);
      ctx.stroke();
      break;
    case 'open':
      ctx.ellipse(size / 2, my, size * 0.055, size * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'o':
      ctx.ellipse(size / 2, my, size * 0.038, size * 0.048, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'smirk':
      ctx.arc(size / 2 + 6, my - MOUTH_W * 0.2, MOUTH_W * 0.36, 0.15 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      break;
    case 'grit':
      ctx.fillRect(size / 2 - MOUTH_W * 0.42, my - size * 0.022, MOUTH_W * 0.84, size * 0.044);
      ctx.fillStyle = '#EFE7DC';
      ctx.fillRect(size / 2 - MOUTH_W * 0.3, my - size * 0.012, MOUTH_W * 0.6, size * 0.024);
      break;
  }

  noise(ctx, size, size, rand, 8);
  return asTexture(canvas);
};

/* ------------------------------------------------------------------ wood */

export const woodTexture = (base: string, seed = 3, planks = 5, vertical = true) => {
  const w = 256;
  const h = 256;
  const {canvas, ctx} = makeCanvas(w, h);
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  const n = planks;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * (vertical ? w : h);
    const b = ((i + 1) / n) * (vertical ? w : h);
    const tone = shade(base, range(rand, -0.07, 0.05));
    ctx.fillStyle = tone;
    if (vertical) ctx.fillRect(a, 0, b - a, h);
    else ctx.fillRect(0, a, w, b - a);

    // grain: long strokes along the plank
    for (let k = 0; k < 26; k++) {
      ctx.strokeStyle = `rgba(0,0,0,${range(rand, 0.02, 0.07)})`;
      ctx.lineWidth = range(rand, 0.6, 1.8);
      ctx.beginPath();
      if (vertical) {
        const x = range(rand, a + 2, b - 2);
        ctx.moveTo(x, 0);
        for (let y = 0; y <= h; y += 16) ctx.lineTo(x + Math.sin((y + k * 40) * 0.05) * 1.6, y);
      } else {
        const y = range(rand, a + 2, b - 2);
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y + Math.sin((x + k * 40) * 0.05) * 1.6);
      }
      ctx.stroke();
    }

    // gap between planks
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    if (vertical) ctx.fillRect(a - 1, 0, 2.2, h);
    else ctx.fillRect(0, a - 1, w, 2.2);
  }

  // a couple of knots
  for (let k = 0; k < 3; k++) {
    const cx = range(rand, 20, w - 20);
    const cy = range(rand, 20, h - 20);
    const r = range(rand, 3, 7);
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4);
    rg.addColorStop(0, 'rgba(20,10,4,0.55)');
    rg.addColorStop(1, 'rgba(20,10,4,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  noise(ctx, w, h, rand, 10);
  const tex = asTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/* --------------------------------------------------------------- plaster */

export const plasterTexture = (base: string, seed = 5) => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // damp patches
  for (let i = 0; i < 14; i++) {
    const cx = range(rand, 0, size);
    const cy = range(rand, 0, size);
    const r = range(rand, 20, 70);
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, `rgba(60,50,40,${range(rand, 0.05, 0.16)})`);
    rg.addColorStop(1, 'rgba(60,50,40,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // hairline cracks
  ctx.strokeStyle = 'rgba(30,24,18,0.22)';
  for (let i = 0; i < 5; i++) {
    ctx.lineWidth = range(rand, 0.5, 1.3);
    let x = range(rand, 0, size);
    let y = range(rand, 0, size);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 9; s++) {
      x += range(rand, -18, 18);
      y += range(rand, -12, 22);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  noise(ctx, size, size, rand, 12);
  const tex = asTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/* ---------------------------------------------------------------- bricks */

export const brickTexture = (base: string, seed = 11) => {
  const w = 256;
  const h = 256;
  const {canvas, ctx} = makeCanvas(w, h);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#2A2320';
  ctx.fillRect(0, 0, w, h);
  const rows = 8;
  const bh = h / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? 32 : 0;
    for (let c = -1; c < 5; c++) {
      const x = c * 64 + offset;
      const y = r * bh;
      ctx.fillStyle = shade(base, range(rand, -0.1, 0.08));
      ctx.fillRect(x + 2, y + 2, 60, bh - 4);
      // brick face grain
      ctx.fillStyle = `rgba(0,0,0,${range(rand, 0.02, 0.09)})`;
      ctx.fillRect(x + 2, y + 2 + range(rand, 0, bh - 8), 60, 2);
    }
  }
  noise(ctx, w, h, rand, 14);
  const tex = asTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/* ------------------------------------------------------- street surfaces */

export const cobbleTexture = (base: string, seed = 17) => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = shade(base, -0.12);
  ctx.fillRect(0, 0, size, size);
  const step = 26;
  for (let y = 0; y < size + step; y += step) {
    for (let x = 0; x < size + step; x += step) {
      const jx = x + range(rand, -3, 3) + (Math.floor(y / step) % 2 ? step / 2 : 0);
      const jy = y + range(rand, -3, 3);
      const r = step * range(rand, 0.36, 0.48);
      ctx.fillStyle = shade(base, range(rand, -0.09, 0.1));
      ctx.beginPath();
      ctx.ellipse(jx, jy, r, r * range(rand, 0.8, 1.05), range(rand, 0, 1), 0, Math.PI * 2);
      ctx.fill();
      // top light
      ctx.fillStyle = `rgba(255,255,255,${range(rand, 0.01, 0.05)})`;
      ctx.beginPath();
      ctx.ellipse(jx - r * 0.15, jy - r * 0.2, r * 0.6, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  noise(ctx, size, size, rand, 16);
  const tex = asTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

export const sandTexture = (base = '#D9C08A', seed = 23) => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // ripples
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(120,95,60,${range(rand, 0.03, 0.1)})`;
    ctx.lineWidth = range(rand, 1, 3);
    ctx.beginPath();
    const y = range(rand, 0, size);
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 12) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 4);
    ctx.stroke();
  }
  noise(ctx, size, size, rand, 18);
  const tex = asTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/* -------------------------------------------------------------- facades */

/** A wall of windows: some lit warm, some dark, with frames and sills. */
export const facadeTexture = (
  wall: string,
  o: {cols: number; rows: number; litChance?: number; seed?: number; warm?: string; frame?: string},
) => {
  const rand = mulberry32(o.seed ?? 31);
  const cw = 64;
  const ch = 96;
  const w = o.cols * cw;
  const h = o.rows * ch;
  const {canvas, ctx} = makeCanvas(w, h);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  // wall grain
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(0,0,0,${range(rand, 0.01, 0.05)})`;
    ctx.fillRect(range(rand, 0, w), range(rand, 0, h), range(rand, 4, 30), range(rand, 4, 22));
  }
  const lit = o.litChance ?? 0.35;
  const warm = o.warm ?? '#FFC27A';
  const frame = o.frame ?? '#241C17';
  for (let r = 0; r < o.rows; r++) {
    for (let c = 0; c < o.cols; c++) {
      const x = c * cw + cw * 0.24;
      const y = r * ch + ch * 0.2;
      const ww = cw * 0.52;
      const wh = ch * 0.52;
      // recess
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 4, y - 4, ww + 8, wh + 8);
      const isLit = rand() < lit;
      if (isLit) {
        const g = ctx.createLinearGradient(x, y, x, y + wh);
        g.addColorStop(0, warm);
        g.addColorStop(1, shade(warm, -0.22));
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#12161F';
      }
      ctx.fillRect(x, y, ww, wh);
      // glass reflection streak
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(x, y + wh);
      ctx.lineTo(x + ww * 0.55, y);
      ctx.lineTo(x + ww, y);
      ctx.lineTo(x + ww * 0.35, y + wh);
      ctx.fill();
      // mullions
      ctx.strokeStyle = frame;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + ww / 2, y);
      ctx.lineTo(x + ww / 2, y + wh);
      ctx.moveTo(x, y + wh / 2);
      ctx.lineTo(x + ww, y + wh / 2);
      ctx.stroke();
      ctx.strokeRect(x, y, ww, wh);
      // sill
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x - 6, y + wh + 3, ww + 12, 4);
      // a curtain or a plant in some lit windows
      if (isLit && rand() < 0.4) {
        ctx.fillStyle = 'rgba(30,20,15,0.5)';
        ctx.fillRect(x + 1, y + 1, ww * range(rand, 0.1, 0.3), wh * 0.9);
      }
    }
  }
  noise(ctx, w, h, rand, 10);
  return asTexture(canvas);
};

/* ---------------------------------------------------------------- clock */

export const clockTexture = () => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  ctx.fillStyle = '#E9E2D2';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3A2E22';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r1 = size * 0.4;
    const r2 = i % 3 === 0 ? size * 0.32 : size * 0.36;
    ctx.strokeStyle = '#2C2118';
    ctx.lineWidth = i % 3 === 0 ? 7 : 3;
    ctx.beginPath();
    ctx.moveTo(size / 2 + Math.sin(a) * r1, size / 2 - Math.cos(a) * r1);
    ctx.lineTo(size / 2 + Math.sin(a) * r2, size / 2 - Math.cos(a) * r2);
    ctx.stroke();
  }
  // grime in the corners
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(60,45,30,0.28)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2);
  ctx.fill();
  return asTexture(canvas);
};

/* ---------------------------------------------------------- film grain --- */

/** A tileable grain tile, drawn once, reused as a CSS overlay. */
export const grainDataUrl = (seed = 7) => {
  const size = 128;
  const {canvas, ctx} = makeCanvas(size, size);
  const rand = mulberry32(seed);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 26;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
};
