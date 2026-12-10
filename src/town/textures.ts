import * as THREE from 'three';
import {mulberry32} from './rng';

/**
 * Canvas textures. Everything here is generated once from a seed, on the CPU,
 * at mount time, so a frame never depends on anything but its own number.
 *
 * Textures are the cheap way to get detail: a window grid, paving, asphalt and
 * a face cost nothing to draw per frame compared with hundreds of little meshes.
 */

const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for a town texture');
  return {canvas, ctx};
};

const asTexture = (canvas: HTMLCanvasElement, srgb = true) => {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 1;
  return tex;
};

const hex = (c: string) => c;

const shade = (color: string, amount: number) => {
  const c = new THREE.Color(color);
  const hsl = {h: 0, s: 0, l: 0};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amount)));
  return `#${c.getHexString()}`;
};

export type FacadeSpec = {
  /** windows across this face */
  cols: number;
  /** window rows */
  floors: number;
  base: string;
  trim: string;
  seed: number;
  /** 0..1 chance a given window is lit */
  litChance: number;
  /** ground floor drawn as a shop front */
  storefront: boolean;
  /** sign band colour above the shop front */
  sign: string;
  /** facade style */
  style: 'plaster' | 'brick' | 'panel';
};

export type FacadeTextures = {map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture};

const CELL = 64;

/**
 * One facade, two canvases: the albedo (wall, window frames, glass, shop front)
 * and an emissive mask with only the things that glow (lit windows, shop light,
 * sign). The emissive map is what makes lit windows read as lit at night and
 * gives the bloom something to bloom.
 */
export const makeFacadeTextures = (s: FacadeSpec): FacadeTextures => {
  const w = s.cols * CELL;
  const h = s.floors * CELL;
  const {canvas, ctx} = makeCanvas(w, h);
  const em = makeCanvas(w, h);
  const ectx = em.ctx;

  const rand = mulberry32(s.seed);

  // wall
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, shade(s.base, 0.06));
  grad.addColorStop(0.55, s.base);
  grad.addColorStop(1, shade(s.base, -0.07));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // brick / panel banding, drawn faintly so it reads as texture, not stripes
  if (s.style === 'brick') {
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = shade(s.base, -0.2);
    for (let y = 0; y < h; y += 10) ctx.fillRect(0, y, w, 2);
    ctx.globalAlpha = 1;
  } else if (s.style === 'panel') {
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = shade(s.base, -0.18);
    for (let y = 0; y < h; y += CELL) ctx.fillRect(0, y, w, 3);
    ctx.globalAlpha = 1;
  }

  // grain so large flat walls are not perfectly flat
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < (w * h) / 90; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // cornice under the roof
  ctx.fillStyle = shade(s.base, -0.13);
  ctx.fillRect(0, 0, w, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 7, w, 3);

  const rows = s.floors;
  for (let f = 0; f < rows; f++) {
    // canvas y grows downwards; row 0 is the top floor, the last row is street level
    const top = f * CELL;
    const isGround = f === rows - 1;

    if (isGround && s.storefront) {
      // shop front: big warm glass, mullions, a sign band over it
      const padX = 8;
      const glassTop = top + 20;
      const glassH = CELL - 26;
      ctx.fillStyle = shade(s.base, -0.22);
      ctx.fillRect(0, top, w, CELL);
      ctx.fillStyle = '#F7C98A';
      ctx.fillRect(padX, glassTop, w - padX * 2, glassH);
      const g2 = ctx.createLinearGradient(0, glassTop, 0, glassTop + glassH);
      g2.addColorStop(0, 'rgba(255,236,198,0.95)');
      g2.addColorStop(0.5, 'rgba(255,196,120,0.85)');
      g2.addColorStop(1, 'rgba(150,92,52,0.85)');
      ctx.fillStyle = g2;
      ctx.fillRect(padX, glassTop, w - padX * 2, glassH);
      // mullions
      ctx.fillStyle = shade(s.base, -0.3);
      for (let mx = padX; mx < w - padX; mx += 46) ctx.fillRect(mx, glassTop, 5, glassH);
      // sign band
      ctx.fillStyle = s.sign;
      ctx.fillRect(4, top + 6, w - 8, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(4, top + 6, w - 8, 3);

      // emissive: the shop interior glows, dimmer than a lit window, plus the sign
      ectx.fillStyle = 'rgba(255,186,110,0.55)';
      ectx.fillRect(padX, glassTop, w - padX * 2, glassH);
      ectx.fillStyle = 'rgba(255,226,170,0.5)';
      ectx.fillRect(4, top + 6, w - 8, 12);
      continue;
    }

    for (let c = 0; c < s.cols; c++) {
      const left = c * CELL;
      const padX = 15;
      const padTop = 14;
      const ww = CELL - padX * 2;
      const wh = CELL - padTop * 2;
      const lit = rand() < s.litChance;

      // recess / frame
      ctx.fillStyle = shade(s.base, -0.26);
      ctx.fillRect(left + padX - 4, top + padTop - 4, ww + 8, wh + 8);
      // sill
      ctx.fillStyle = shade(s.base, -0.14);
      ctx.fillRect(left + padX - 7, top + padTop + wh + 3, ww + 14, 4);

      if (lit) {
        const g3 = ctx.createLinearGradient(0, top + padTop, 0, top + padTop + wh);
        g3.addColorStop(0, '#FFE9B8');
        g3.addColorStop(0.45, '#FFCB7E');
        g3.addColorStop(1, '#E39A52');
        ctx.fillStyle = g3;
        ctx.fillRect(left + padX, top + padTop, ww, wh);
        // a hint of curtain / interior shape
        ctx.fillStyle = 'rgba(120,70,40,0.28)';
        ctx.fillRect(left + padX + 4, top + padTop + wh * 0.55, ww * 0.34, wh * 0.45);
        ctx.fillRect(left + padX + ww * 0.66, top + padTop + wh * 0.62, ww * 0.3, wh * 0.38);

        const eg = ectx.createLinearGradient(0, top + padTop, 0, top + padTop + wh);
        eg.addColorStop(0, 'rgba(255,236,186,1)');
        eg.addColorStop(0.5, 'rgba(255,190,112,0.95)');
        eg.addColorStop(1, 'rgba(214,132,62,0.85)');
        ectx.fillStyle = eg;
        ectx.fillRect(left + padX, top + padTop, ww, wh);
      } else {
        const g4 = ctx.createLinearGradient(0, top + padTop, 0, top + padTop + wh);
        g4.addColorStop(0, '#3A4A63');
        g4.addColorStop(0.45, '#2A3548');
        g4.addColorStop(1, '#1E2735');
        ctx.fillStyle = g4;
        ctx.fillRect(left + padX, top + padTop, ww, wh);
        // sky reflection sliding down the glass
        ctx.fillStyle = 'rgba(255,214,178,0.18)';
        ctx.beginPath();
        ctx.moveTo(left + padX, top + padTop);
        ctx.lineTo(left + padX + ww * 0.55, top + padTop);
        ctx.lineTo(left + padX, top + padTop + wh * 0.7);
        ctx.closePath();
        ctx.fill();
      }

      // glazing bars
      ctx.fillStyle = 'rgba(20,22,28,0.55)';
      ctx.fillRect(left + padX, top + padTop + wh / 2 - 1, ww, 2);
      ctx.fillRect(left + padX + ww / 2 - 1, top + padTop, 2, wh);
    }
  }

  return {map: asTexture(canvas), emissiveMap: asTexture(em.canvas)};
};

/** Asphalt: dark, slightly blue, with grit and a worn centre. */
export const makeRoadTexture = (seed = 7): THREE.CanvasTexture => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#3A3E48';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand();
    ctx.fillStyle =
      v > 0.72 ? 'rgba(210,208,200,0.10)' : v > 0.4 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, 1 + (rand() > 0.85 ? 1 : 0), 1);
  }
  // two darker tyre tracks
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.fillRect(size * 0.2, 0, size * 0.14, size);
  ctx.fillRect(size * 0.66, 0, size * 0.14, size);
  const tex = asTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/** Paving slabs, for the sidewalks. */
export const makePavingTexture = (seed = 11): THREE.CanvasTexture => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const rand = mulberry32(seed);
  ctx.fillStyle = '#C6BCAC';
  ctx.fillRect(0, 0, size, size);
  const cell = 64;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const tint = rand();
      ctx.fillStyle =
        tint > 0.66 ? '#CEC4B4' : tint > 0.33 ? '#C2B8A8' : '#BAB0A0';
      ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + 2, y + 2, cell - 4, 2);
    }
  }
  ctx.strokeStyle = 'rgba(90,82,72,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += cell) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  const tex = asTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/** Awning stripes. */
export const makeStripeTexture = (a: string, b: string): THREE.CanvasTexture => {
  const {canvas, ctx} = makeCanvas(128, 32);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? a : b;
    ctx.fillRect(i * 16, 0, 16, 32);
  }
  const tex = asTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
};

/** A soft round blob: lamp halos and the sun. */
export const makeGlowTexture = (stops?: [number, string][]): THREE.CanvasTexture => {
  const size = 256;
  const {canvas, ctx} = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const s: [number, string][] = stops ?? [
    [0, 'rgba(255,250,235,1)'],
    [0.16, 'rgba(255,241,208,0.95)'],
    [0.32, 'rgba(255,220,166,0.5)'],
    [0.6, 'rgba(255,200,150,0.16)'],
    [1, 'rgba(255,195,145,0)'],
  ];
  for (const [at, color] of s) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return asTexture(canvas);
};

/** The blocky avatar face: two eyes and a smile, nothing more. */
export const makeFaceTexture = (skin: string, seed: number): THREE.CanvasTexture => {
  const size = 128;
  const {canvas, ctx} = makeCanvas(size, size);
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, size, size);
  const rand = mulberry32(seed);
  const eyeY = 52 + rand() * 6;
  const eyeW = 17;
  const eyeH = 21;
  const gap = 30;
  for (const sign of [-1, 1]) {
    const cx = size / 2 + sign * gap;
    ctx.fillStyle = '#241C18';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY, eyeW / 2, eyeH / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(cx - sign * 2.5, eyeY - 5, 2.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#241C18';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(size / 2, eyeY + 20, 15, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();
  return asTexture(canvas);
};

/**
 * A tiny equirect gradient, run through PMREM, becomes the scene environment:
 * the soft sky bounce that stops Standard materials looking like flat boxes.
 */
export const makeEnvironment = (gl: THREE.WebGLRenderer): THREE.Texture => {
  const w = 64;
  const h = 32;
  const {canvas, ctx} = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#4A5480');
  g.addColorStop(0.42, '#C98F8E');
  g.addColorStop(0.52, '#FFC08C');
  g.addColorStop(0.62, '#8A7B63');
  g.addColorStop(1, '#3A3C32');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const equirect = asTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromEquirectangular(equirect);
  pmrem.dispose();
  equirect.dispose();
  return target.texture;
};

export {hex};
