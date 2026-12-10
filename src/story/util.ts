import * as THREE from 'three';
import {mulberry32} from '../town/rng';

export {mulberry32};
export const range = (rand: () => number, min: number, max: number) => min + rand() * (max - min);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** 0 -> 1 over [a,b], clamped, with a smoothstep curve. */
export const smooth = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / Math.max(1e-6, b - a));
  return x * x * (3 - 2 * x);
};

export const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};

export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeIn = (t: number) => Math.pow(clamp01(t), 3);

export const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return {canvas, ctx};
};

export const asTexture = (canvas: HTMLCanvasElement, srgb = true) => {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 2;
  return tex;
};

/** Darken/lighten a hex colour by an amount in [-1, 1]. */
export const shade = (color: string, amount: number) => {
  const c = new THREE.Color(color);
  const hsl = {h: 0, s: 0, l: 0};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amount)));
  return `#${c.getHexString()}`;
};

/** Standard material helper with the roughness/metalness defaults this engine likes. */
export const mat = (
  color: string,
  o?: {roughness?: number; metalness?: number; envMapIntensity?: number; emissive?: string; emissiveIntensity?: number},
) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: o?.roughness ?? 0.82,
    metalness: o?.metalness ?? 0,
    envMapIntensity: o?.envMapIntensity ?? 0.55,
    emissive: o?.emissive ?? '#000000',
    emissiveIntensity: o?.emissiveIntensity ?? 1,
  });

const geoCache = new Map<string, THREE.BufferGeometry>();
/** A shared box geometry per distinct size: hundreds of blocks, a handful of buffers. */
export const box = (w: number, h: number, d: number) => {
  const key = `${w}|${h}|${d}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const geo = new THREE.BoxGeometry(w, h, d);
  geoCache.set(key, geo);
  return geo;
};

export const plane = (w: number, h: number) => {
  const key = `p${w}|${h}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const geo = new THREE.PlaneGeometry(w, h);
  geoCache.set(key, geo);
  return geo;
};
