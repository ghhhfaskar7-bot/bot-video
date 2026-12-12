/**
 * Freeform — the bot's model-designed video renderer.
 *
 * Nothing in this file decides what a video looks like. The model writes a design
 * document (scenes, layers, colours, type, motion, timing) and this file only draws
 * it: absolute layers, per-layer keyframes, auto-fitted Arabic text, gradients, grain.
 *
 * Scenes never overlap in time, so the narration track that scripts/audio-mix.mjs
 * builds stays in sync even after it stretches a scene to fit its own voice clip.
 */
import React, {useEffect, useMemo, useState} from 'react';
import {
  AbsoluteFill,
  Composition,
  Img,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

/* ------------------------------------------------------------------ types */

export type FreeformFill =
  | string
  | {
      type?: 'linear' | 'radial';
      angle?: number;
      stops: Array<[number, string]>;
      at?: [number, number];
    };

export type FreeformEase = 'linear' | 'out' | 'in' | 'inout' | 'back' | 'snap' | 'soft';

export type FreeformKey = {
  at: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  opacity?: number;
  scale?: number;
  rotate?: number;
  size?: number;
  blur?: number;
  letter?: number;
  ease?: FreeformEase;
};

export type FreeformMotion = {
  type?: string;
  dur?: number;
  delay?: number;
  at?: number;
  ease?: FreeformEase;
  amp?: number;
};

export type FreeformLayer = {
  type: 'text' | 'rect' | 'ellipse' | 'image' | 'group' | 'path';
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  anchor?: 'left' | 'center' | 'right';
  anchorY?: 'top' | 'middle' | 'bottom';
  opacity?: number;
  rotate?: number;
  scale?: number;
  blur?: number;
  /* text */
  text?: string;
  size?: number;
  weight?: number;
  color?: string;
  font?: 'kufi' | 'cairo' | 'sans' | 'serif' | 'mono';
  align?: 'left' | 'center' | 'right';
  dir?: 'rtl' | 'ltr';
  lineHeight?: number;
  letter?: number;
  maxLines?: number;
  minSize?: number;
  box?: {fill?: FreeformFill; radius?: number; padX?: number; padY?: number};
  shadow?: {color?: string; x?: number; y?: number; blur?: number};
  /* shapes */
  fill?: FreeformFill;
  radius?: number;
  border?: {color?: string; width?: number; dash?: boolean};
  /* path (خط مرسوم: خرائط، دودل، أسهم) */
  d?: string;
  stroke?: string;
  strokeWidth?: number;
  dash?: boolean;
  draw?: {dur?: number; delay?: number; ease?: string};
  glow?: {color?: string; blur?: number};
  /* نص بيتغير مع الوقت */
  counter?: {from?: number; to?: number; dur?: number; delay?: number; decimals?: number; prefix?: string; suffix?: string; ease?: string};
  /* ميل ثلاثي الأبعاد بسيط */
  tilt?: {rx?: number; ry?: number; persp?: number};
  /* image */
  src?: string;
  fit?: 'cover' | 'contain';
  /* group */
  layers?: FreeformLayer[];
  /* motion */
  in?: FreeformMotion;
  out?: FreeformMotion;
  loop?: FreeformMotion;
  keys?: FreeformKey[];
};

/** حركة كاميرا على المشهد كله: زوم/بان/لف خفيف من from لـ to */
export type FreeformCameraPose = {scale?: number; x?: number; y?: number; rotate?: number};

export type FreeformScene = {
  duration: number;
  narration?: string;
  background?: FreeformFill;
  enter?: {type?: string; dur?: number};
  exit?: {type?: string; dur?: number};
  camera?: {from?: FreeformCameraPose; to?: FreeformCameraPose; ease?: string};
  layers?: FreeformLayer[];
};

export type FreeformProps = {
  width?: number;
  height?: number;
  fps?: number;
  look?: {grain?: number; vignette?: number; safe?: number; background?: FreeformFill};
  camera?: {fov?: number; position?: [number, number, number]; near?: number; far?: number};
  background?: string;
  scenes: FreeformScene[];
};

export type SceneTiming = {start: number; frames: number; seconds: number};

/* --------------------------------------------------------------- timeline */

/** frames of one scene — the same rounding scripts/audio-mix.mjs uses */
export const sceneFrameCount = (scene: {duration?: number}, fps: number): number =>
  Math.max(1, Math.round((Number(scene && scene.duration) || 3) * fps));

export const sceneTimeline = (scenes: Array<{duration?: number}>, fps: number): SceneTiming[] => {
  let at = 0;
  return (Array.isArray(scenes) ? scenes : []).map((scene) => {
    const frames = sceneFrameCount(scene, fps);
    const item = {start: at, frames, seconds: frames / fps};
    at += frames;
    return item;
  });
};

/** which scene a frame lands in, and how far into it */
export const sceneAt = (timings: SceneTiming[], frame: number) => {
  const list = Array.isArray(timings) && timings.length ? timings : [{start: 0, frames: 1, seconds: 1 / 30}];
  let index = 0;
  for (let i = 0; i < list.length; i++) {
    if (frame >= list[i].start) index = i;
  }
  const item = list[index];
  const local = frame - item.start;
  return {
    index,
    start: item.start,
    frames: item.frames,
    local,
    progress: item.frames <= 1 ? 1 : local / (item.frames - 1),
    seconds: item.seconds,
  };
};

/* ------------------------------------------------------------------ fonts */

const FONT_STACKS: Record<string, string> = {
  kufi: "KufiLocal, 'Noto Kufi Arabic', sans-serif",
  cairo: "CairoLocal, 'Cairo', 'Noto Sans Arabic', sans-serif",
  sans: "'Noto Sans Arabic', 'Noto Sans', sans-serif",
  serif: "'Noto Naskh Arabic', 'Noto Serif', serif",
  mono: "'Noto Sans Mono', monospace",
};

const FONT_FILES = [
  {family: 'KufiLocal', file: 'fonts/NotoKufiArabic-900.ttf', weight: '900'},
  {family: 'CairoLocal', file: 'fonts/Cairo-800.ttf', weight: '800'},
];

let fontsLoaded = false;

const useBundledFonts = (): boolean => {
  const [ready, setReady] = useState(fontsLoaded);
  useEffect(() => {
    if (fontsLoaded) {
      setReady(true);
      return;
    }
    const handle = delayRender('freeform fonts');
    Promise.all(
      FONT_FILES.map(async (font) => {
        try {
          const face = new FontFace(font.family, `url(${staticFile(font.file)})`, {weight: font.weight});
          await face.load();
          (document.fonts as unknown as {add: (f: FontFace) => void}).add(face);
        } catch (error) {
          /* a missing face falls back to the system stack instead of killing the render */
        }
      }),
    )
      .then(() => {
        fontsLoaded = true;
        setReady(true);
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
  }, []);
  return ready;
};

/* ------------------------------------------------------------- text fit */

let measureCtx: CanvasRenderingContext2D | null = null;
const ctxForMeasure = () => {
  if (!measureCtx) {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  return measureCtx;
};

const fitCache = new Map<string, {size: number; lines: number}>();

const measureWidth = (text: string, size: number, weight: number, stack: string, letter: number): number => {
  const ctx = ctxForMeasure();
  if (!ctx) return text.length * size * 0.56 + letter * text.length;
  ctx.font = `${weight} ${size}px ${stack}`;
  const spaced = ctx as unknown as {letterSpacing?: string};
  if ('letterSpacing' in ctx) spaced.letterSpacing = `${letter}px`;
  const width = ctx.measureText(text).width;
  if ('letterSpacing' in ctx) spaced.letterSpacing = '0px';
  return width;
};

const wrapCount = (text: string, size: number, weight: number, stack: string, letter: number, maxWidth: number): number => {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  let lines = 1;
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = current + ' ' + words[i];
    if (measureWidth(candidate, size, weight, stack, letter) <= maxWidth) current = candidate;
    else {
      lines++;
      current = words[i];
    }
  }
  return lines;
};

/**
 * Shrinks the type until the text actually fits its box. The model picks the size;
 * this only stops a long line from running off the frame.
 */
const fitText = (
  text: string,
  size: number,
  weight: number,
  stack: string,
  letter: number,
  maxWidth: number,
  maxLines: number,
  minSize: number,
): {size: number; lines: number} => {
  const key = [text, size, weight, stack, letter, Math.round(maxWidth), maxLines, minSize].join('|');
  const hit = fitCache.get(key);
  if (hit) return hit;
  const floor = Math.max(10, Math.min(size, minSize));
  const step = Math.max(1, Math.round(size * 0.05));
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let chosen = size;
  let lines = wrapCount(text, chosen, weight, stack, letter, maxWidth);
  let guard = 0;
  while (chosen > floor && guard < 120) {
    const widest = words.reduce((max, word) => Math.max(max, measureWidth(word, chosen, weight, stack, letter)), 0);
    if (lines <= maxLines && widest <= maxWidth) break;
    chosen = Math.max(floor, chosen - step);
    lines = wrapCount(text, chosen, weight, stack, letter, maxWidth);
    guard++;
  }
  const out = {size: chosen, lines};
  if (fitCache.size > 4000) fitCache.clear();
  fitCache.set(key, out);
  return out;
};

/* -------------------------------------------------------------- easing */

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const EASE: Record<string, (t: number) => number> = {
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  inout: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  },
  snap: (t) => 1 - Math.pow(1 - t, 5),
  soft: (t) => t * t * (3 - 2 * t),
};

const easeFn = (name?: string) => EASE[String(name || 'out')] || EASE.out;

/* ------------------------------------------------------------- motion */

const IN_PRESETS: Record<string, {dx?: number; dy?: number; scale?: number; blur?: number}> = {
  fade: {},
  rise: {dy: 70},
  drop: {dy: -70},
  left: {dx: 110},
  right: {dx: -110},
  zoom: {scale: 0.8},
  pop: {scale: 0.55},
  blur: {blur: 22},
  slide: {dy: 140},
  tilt: {scale: 0.9, dy: 40},
};

const OUT_PRESETS: Record<string, {dx?: number; dy?: number; scale?: number; blur?: number}> = {
  fade: {},
  sink: {dy: 60},
  rise: {dy: -60},
  left: {dx: -110},
  right: {dx: 110},
  zoom: {scale: 1.18},
  pop: {scale: 0.7},
  blur: {blur: 20},
};

type AnimState = {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  size?: number;
  letter?: number;
  opacity?: number;
  scale?: number;
  rotate?: number;
  blur?: number;
  dx: number;
  dy: number;
};

const trackValue = (keys: FreeformKey[], prop: keyof FreeformKey, t: number): number | undefined => {
  const points = keys
    .filter((key) => key && typeof (key as Record<string, unknown>)[prop as string] === 'number' && isFinite(Number(key.at)))
    .sort((a, b) => a.at - b.at);
  if (!points.length) return undefined;
  if (t <= points[0].at) return Number((points[0] as Record<string, unknown>)[prop as string]);
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    if (t >= from.at && t <= to.at) {
      const span = Math.max(1e-6, to.at - from.at);
      const eased = easeFn(to.ease)(clamp01((t - from.at) / span));
      return lerp(Number((from as Record<string, unknown>)[prop as string]), Number((to as Record<string, unknown>)[prop as string]), eased);
    }
  }
  return Number((points[points.length - 1] as Record<string, unknown>)[prop as string]);
};

const animState = (layer: FreeformLayer, local: number, sceneFrames: number, fps: number): AnimState => {
  const state: AnimState = {dx: 0, dy: 0};
  const keys = Array.isArray(layer.keys) ? layer.keys.filter(Boolean) : null;
  const t = local / fps;

  if (keys && keys.length) {
    const props: Array<keyof FreeformKey> = ['x', 'y', 'w', 'h', 'size', 'letter', 'opacity', 'scale', 'rotate', 'blur'];
    for (const prop of props) {
      const value = trackValue(keys, prop, t);
      if (value !== undefined) (state as Record<string, unknown>)[prop as string] = value;
    }
  } else {
    const enter = layer.in;
    if (enter && enter.type && enter.type !== 'none') {
      const dur = Math.max(0.01, Number(enter.dur) || 0.5) * fps;
      const delay = Math.max(0, Number(enter.delay) || 0) * fps;
      const progress = easeFn(enter.ease)(clamp01((local - delay) / dur));
      const preset = IN_PRESETS[String(enter.type)] || IN_PRESETS.fade;
      state.dx += (preset.dx || 0) * (1 - progress);
      state.dy += (preset.dy || 0) * (1 - progress);
      if (preset.scale !== undefined) state.scale = lerp(preset.scale, 1, progress);
      if (preset.blur) state.blur = preset.blur * (1 - progress);
      state.opacity = progress;
    }
    const exit = layer.out;
    if (exit && exit.type && exit.type !== 'none') {
      const dur = Math.max(0.01, Number(exit.dur) || 0.4) * fps;
      const startAt = Number(exit.at) > 0 ? sceneFrames - Number(exit.at) * fps : sceneFrames - dur;
      const progress = easeFn(exit.ease)(clamp01((local - startAt) / dur));
      const preset = OUT_PRESETS[String(exit.type)] || OUT_PRESETS.fade;
      state.dx += (preset.dx || 0) * progress;
      state.dy += (preset.dy || 0) * progress;
      if (preset.scale !== undefined) state.scale = (state.scale ?? 1) * lerp(1, preset.scale, progress);
      if (preset.blur) state.blur = (state.blur ?? 0) + preset.blur * progress;
      state.opacity = (state.opacity ?? 1) * (1 - progress);
    }
  }

  const loop = layer.loop;
  if (loop && loop.type && loop.type !== 'none') {
    const dur = Math.max(0.2, Number(loop.dur) || 3) * fps;
    const amp = Number(loop.amp) || 8;
    const wave = Math.sin((local / dur) * Math.PI * 2);
    if (loop.type === 'float') state.dy += wave * amp;
    else if (loop.type === 'sway') state.dx += wave * amp;
    else if (loop.type === 'pulse') state.scale = (state.scale ?? 1) * (1 + (amp / 100) * wave);
    else if (loop.type === 'breathe') state.opacity = (state.opacity ?? 1) * (1 - Math.abs(wave) * Math.min(0.85, amp / 100));
    else if (loop.type === 'spin') state.rotate = (state.rotate ?? 0) + (local / dur) * 360;
  }

  return state;
};

/* ---------------------------------------------------------------- fills */

export const fillToCss = (fill?: FreeformFill): string => {
  if (!fill) return 'transparent';
  if (typeof fill === 'string') return fill;
  const stops = (Array.isArray(fill.stops) ? fill.stops : [])
    .filter((stop) => Array.isArray(stop) && stop.length >= 2)
    .map((stop) => `${stop[1]} ${Math.round(Number(stop[0]) * 100)}%`)
    .join(', ');
  if (!stops) return 'transparent';
  if (fill.type === 'radial') {
    const at = Array.isArray(fill.at) ? fill.at : [0.5, 0.5];
    return `radial-gradient(circle at ${Number(at[0]) * 100}% ${Number(at[1]) * 100}%, ${stops})`;
  }
  return `linear-gradient(${Number(fill.angle) || 135}deg, ${stops})`;
};

/* ---------------------------------------------------------------- layer */

const anchorX = (anchor?: string): string => (anchor === 'center' ? '-50%' : anchor === 'right' ? '-100%' : '0%');
const anchorY = (anchor?: string): string => (anchor === 'middle' ? '-50%' : anchor === 'bottom' ? '-100%' : '0%');

const transformOriginOf = (ax?: string, ay?: string): string => {
  const x = ax === 'center' ? '50%' : ax === 'right' ? '100%' : '0%';
  const y = ay === 'middle' ? '50%' : ay === 'bottom' ? '100%' : '0%';
  return `${x} ${y}`;
};

const boxStyle = (state: AnimState, layer: FreeformLayer, opacity: number): React.CSSProperties => {
  const tilt = layer.tilt;
  const tiltCss = tilt && (Number(tilt.rx) || Number(tilt.ry))
    ? `perspective(${Number(tilt.persp) || 900}px) rotateX(${Number(tilt.rx) || 0}deg) rotateY(${Number(tilt.ry) || 0}deg) `
    : '';
  return {
    position: 'absolute',
    left: state.x ?? layer.x ?? 0,
    top: state.y ?? layer.y ?? 0,
    opacity,
    filter: (state.blur ?? layer.blur ?? 0) > 0.01 ? `blur(${(state.blur ?? layer.blur ?? 0).toFixed(2)}px)` : undefined,
    transform: tiltCss + [
      `translate(${anchorX(layer.anchor)}, ${anchorY(layer.anchorY)})`,
      `translate(${state.dx.toFixed(2)}px, ${state.dy.toFixed(2)}px)`,
      `rotate(${(state.rotate ?? layer.rotate ?? 0).toFixed(2)}deg)`,
      `scale(${(state.scale ?? layer.scale ?? 1).toFixed(4)})`,
    ].join(' '),
    transformOrigin: transformOriginOf(layer.anchor, layer.anchorY),
  };
};

const shadowCss = (shadow?: {color?: string; x?: number; y?: number; blur?: number}): string | undefined => {
  if (!shadow) return undefined;
  const color = shadow.color || 'rgba(0,0,0,0.45)';
  return `${Number(shadow.x) || 0}px ${Number(shadow.y) || 0}px ${Number(shadow.blur) || 0}px ${color}`;
};

/** رقم بيعد مع الوقت (عداد/إحصائية) */
const counterText = (layer: FreeformLayer, local: number, fps: number): string => {
  const counter = layer.counter;
  if (!counter || !isFinite(Number(counter.to))) return '';
  const from = Number(counter.from) || 0;
  const to = Number(counter.to) || 0;
  const dur = Math.max(0.1, Number(counter.dur) || 1.2) * fps;
  const delay = Math.max(0, Number(counter.delay) || 0) * fps;
  const progress = easeFn(counter.ease || 'out')(clamp01((local - delay) / dur));
  const value = from + (to - from) * progress;
  const decimals = Math.max(0, Math.min(3, Number(counter.decimals) || 0));
  return String(counter.prefix || '') + value.toFixed(decimals) + String(counter.suffix || '');
};

const TextLayer: React.FC<{
  layer: FreeformLayer;
  state: AnimState;
  opacity: number;
  width: number;
  safe: number;
  ready: boolean;
  local: number;
  fps: number;
}> = ({layer, state, opacity, width, safe, ready, local, fps}) => {
  const text = counterText(layer, local, fps) || String(layer.text ?? '');
  const stack = FONT_STACKS[String(layer.font || 'kufi')] || FONT_STACKS.kufi;
  const weight = Number(layer.weight) || 900;
  const letter = Number(state.letter ?? layer.letter) || 0;
  const padX = Number(layer.box && layer.box.padX) || 0;
  const padY = Number(layer.box && layer.box.padY) || 0;
  const boxWidth = state.w ?? layer.w ?? width - safe * 2;
  const innerWidth = Math.max(20, boxWidth - padX * 2);
  const size = Number(state.size ?? layer.size) || 72;
  const maxLines = Math.max(1, Number(layer.maxLines) || 3);
  const minSize = Number(layer.minSize) || Math.round(size * 0.45);
  const fit = ready
    ? fitText(text, size, weight, stack, letter, innerWidth, maxLines, minSize)
    : {size, lines: 1};
  const style: React.CSSProperties = {
    ...boxStyle(state, layer, opacity),
    width: boxWidth,
    boxSizing: 'border-box',
    padding: `${padY}px ${padX}px`,
    color: layer.color || '#FFFFFF',
    fontFamily: stack,
    fontSize: fit.size,
    fontWeight: weight,
    lineHeight: Number(layer.lineHeight) || 1.12,
    letterSpacing: `${letter}px`,
    textAlign: layer.align || 'right',
    direction: layer.dir || 'rtl',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    textShadow: shadowCss(layer.shadow),
    background: layer.box ? fillToCss(layer.box.fill) : undefined,
    borderRadius: layer.box ? Number(layer.box.radius) || 0 : undefined,
  };
  return <div style={style}>{text}</div>;
};

const ShapeLayer: React.FC<{
  layer: FreeformLayer;
  state: AnimState;
  opacity: number;
  ellipse?: boolean;
}> = ({layer, state, opacity, ellipse}) => {
  const style: React.CSSProperties = {
    ...boxStyle(state, layer, opacity),
    width: Math.max(1, Number(state.w ?? layer.w) || 1),
    height: Math.max(1, Number(state.h ?? layer.h) || 1),
    background: fillToCss(layer.fill),
    borderRadius: ellipse ? '50%' : Number(layer.radius) || 0,
    border: layer.border && Number(layer.border.width) > 0 ? `${Number(layer.border.width)}px ${layer.border.dash ? 'dashed' : 'solid'} ${layer.border.color || '#FFFFFF'}` : undefined,
    boxShadow: shadowCss(layer.shadow),
    boxSizing: 'border-box',
  };
  return <div style={style} />;
};

const ImageLayer: React.FC<{
  layer: FreeformLayer;
  state: AnimState;
  opacity: number;
}> = ({layer, state, opacity}) => {
  const src = String(layer.src || '');
  const style: React.CSSProperties = {
    ...boxStyle(state, layer, opacity),
    width: Math.max(1, Number(state.w ?? layer.w) || 1),
    height: Math.max(1, Number(state.h ?? layer.h) || 1),
    objectFit: layer.fit || 'cover',
    borderRadius: Number(layer.radius) || 0,
    overflow: 'hidden',
  };
  const resolved = /^https?:\/\//i.test(src) ? src : staticFile(src);
  return <Img src={resolved} style={style} />;
};

/** خط مرسوم بـ SVG: مسار خريطة، دايرة دودل، سهم. pathLength=1 عشان الرسم يتحسب من غير قياس */
const PathLayer: React.FC<{
  layer: FreeformLayer;
  state: AnimState;
  opacity: number;
  width: number;
  height: number;
  local: number;
  fps: number;
}> = ({layer, state, opacity, width, height, local, fps}) => {
  const d = String(layer.d || '').trim();
  if (!d) return null;
  const stroke = layer.stroke || '#FFFFFF';
  const strokeWidth = Math.max(0.5, Number(layer.strokeWidth) || 3);
  const draw = layer.draw;
  const progress = draw
    ? easeFn(draw.ease || 'out')(clamp01((local - Math.max(0, Number(draw.delay) || 0) * fps) / (Math.max(0.05, Number(draw.dur) || 1.2) * fps)))
    : 1;
  const dash = draw ? '1 1' : layer.dash ? '0.012 0.01' : undefined;
  const glow = layer.glow;
  const style: React.CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width,
    height,
    opacity,
    transform: `translate(${state.dx.toFixed(2)}px, ${state.dy.toFixed(2)}px) rotate(${(state.rotate ?? layer.rotate ?? 0).toFixed(2)}deg) scale(${(state.scale ?? layer.scale ?? 1).toFixed(4)})`,
    transformOrigin: '50% 50%',
    filter: glow && (Number(glow.blur) || Number(glow.blur) === 0)
      ? `drop-shadow(0 0 ${Math.max(0, Number(glow.blur) || 12)}px ${glow.color || stroke})`
      : undefined,
  };
  return (
    <svg style={style} viewBox={`0 0 ${width} ${height}`} width={width} height={height}>
      <path
        d={d}
        fill={layer.fill ? fillToCss(layer.fill) : 'none'}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={dash}
        strokeDashoffset={draw ? 1 - progress : undefined}
      />
    </svg>
  );
};

const LayerView: React.FC<{
  layer: FreeformLayer;
  local: number;
  sceneFrames: number;
  fps: number;
  width: number;
  height: number;
  safe: number;
  ready: boolean;
  depth: number;
}> = ({layer, local, sceneFrames, fps, width, height, safe, ready, depth}) => {
  const state = animState(layer, local, sceneFrames, fps);
  const opacity = state.opacity ?? layer.opacity ?? 1;
  if (!layer || !layer.type || opacity <= 0.004) return null;

  if (layer.type === 'text') {
    return <TextLayer layer={layer} state={state} opacity={opacity} width={width} safe={safe} ready={ready} local={local} fps={fps} />;
  }
  if (layer.type === 'rect') return <ShapeLayer layer={layer} state={state} opacity={opacity} />;
  if (layer.type === 'ellipse') return <ShapeLayer layer={layer} state={state} opacity={opacity} ellipse />;
  if (layer.type === 'image') return <ImageLayer layer={layer} state={state} opacity={opacity} />;
  if (layer.type === 'path') return <PathLayer layer={layer} state={state} opacity={opacity} width={width} height={height} local={local} fps={fps} />;
  if (layer.type === 'group') {
    const children = Array.isArray(layer.layers) ? layer.layers : [];
    const style: React.CSSProperties = {
      position: 'absolute',
      left: 0,
      top: 0,
      width,
      height,
      opacity,
      filter: (state.blur ?? layer.blur ?? 0) > 0.01 ? `blur(${(state.blur ?? layer.blur ?? 0).toFixed(2)}px)` : undefined,
      transform: [
        `translate(${state.dx.toFixed(2)}px, ${state.dy.toFixed(2)}px)`,
        `rotate(${(state.rotate ?? layer.rotate ?? 0).toFixed(2)}deg)`,
        `scale(${(state.scale ?? layer.scale ?? 1).toFixed(4)})`,
      ].join(' '),
      transformOrigin: transformOriginOf(layer.anchor, layer.anchorY),
    };
    return (
      <div style={style}>
        {children.map((child, index) => (
          <LayerView
            key={index}
            layer={child}
            local={local}
            sceneFrames={sceneFrames}
            fps={fps}
            width={width}
            height={height}
            safe={safe}
            ready={ready}
            depth={depth + 1}
          />
        ))}
      </div>
    );
  }
  return null;
};

/** draws one scene's layers; the 3D path reuses it for its typography overlay */
export const LayerStack: React.FC<{
  layers?: FreeformLayer[];
  local: number;
  sceneFrames: number;
  width: number;
  height: number;
  fps: number;
  safe?: number;
}> = ({layers, local, sceneFrames, width, height, fps, safe}) => {
  const ready = useBundledFonts();
  const margin = Number(safe) || Math.round(width * 0.06);
  const list = Array.isArray(layers) ? layers : [];
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {list.map((layer, index) => (
        <LayerView
          key={index}
          layer={layer}
          local={local}
          sceneFrames={sceneFrames}
          fps={fps}
          width={width}
          height={height}
          safe={margin}
          ready={ready}
          depth={0}
        />
      ))}
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- scene */

const sceneMotion = (scene: FreeformScene, local: number, frames: number, fps: number) => {
  let opacity = 1;
  let dy = 0;
  let scale = 1;
  const enter = scene.enter;
  if (enter && enter.type && enter.type !== 'none') {
    const dur = Math.max(0.01, Number(enter.dur) || 0.4) * fps;
    const progress = easeFn('out')(clamp01(local / dur));
    opacity *= progress;
    if (enter.type === 'rise') dy += 50 * (1 - progress);
    if (enter.type === 'zoom') scale *= lerp(1.04, 1, progress);
  }
  const exit = scene.exit;
  if (exit && exit.type && exit.type !== 'none') {
    const dur = Math.max(0.01, Number(exit.dur) || 0.3) * fps;
    const progress = easeFn('in')(clamp01((local - (frames - dur)) / dur));
    opacity *= 1 - progress;
    if (exit.type === 'rise') dy -= 40 * progress;
    if (exit.type === 'zoom') scale *= lerp(1, 1.05, progress);
  }
  return {opacity, dy, scale};
};

/** حركة الكاميرا: من from لـ to على طول المشهد */
const cameraTransform = (scene: FreeformScene, local: number, frames: number) => {
  const cam = scene.camera;
  if (!cam) return '';
  const p = easeFn(String(cam.ease || 'inout'))(clamp01(frames <= 1 ? 0 : local / (frames - 1)));
  const from = cam.from || {};
  const to = cam.to || {};
  const pick = (key: 'scale' | 'x' | 'y' | 'rotate', fallback: number) => {
    const a = Number(from[key]);
    const b = Number(to[key]);
    const start = Number.isFinite(a) ? a : fallback;
    const end = Number.isFinite(b) ? b : start;
    return lerp(start, end, p);
  };
  const scale = pick('scale', 1);
  const x = pick('x', 0);
  const y = pick('y', 0);
  const rotate = pick('rotate', 0);
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)}) rotate(${rotate.toFixed(3)}deg)`;
};

/* ---------------------------------------------------------------- video */

export const FreeformVideo: React.FC<FreeformProps> = (props) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const scenes = Array.isArray(props.scenes) ? props.scenes : [];
  const timings = useMemo(() => sceneTimeline(scenes, fps), [scenes, fps]);
  const at = sceneAt(timings, frame);
  const scene = scenes[at.index] || ({duration: 1, layers: []} as FreeformScene);
  const look = props.look || {};
  const safe = Number(look.safe) || Math.round(width * 0.06);
  const motion = sceneMotion(scene, at.local, at.frames, fps);
  const grain = Number(look.grain);
  const vignette = Number(look.vignette);

  return (
    <AbsoluteFill style={{background: fillToCss(scene.background || look.background || '#0B0B0F')}}>
      <AbsoluteFill
        style={{
          opacity: motion.opacity,
          transform: `${cameraTransform(scene, at.local, at.frames)} translateY(${motion.dy.toFixed(2)}px) scale(${motion.scale.toFixed(4)})`.trim(),
          transformOrigin: '50% 50%',
        }}
      >
        <LayerStack
          layers={scene.layers}
          local={at.local}
          sceneFrames={at.frames}
          width={width}
          height={height}
          fps={fps}
          safe={safe}
        />
      </AbsoluteFill>
      {grain > 0.001 ? (
        <AbsoluteFill
          style={{
            backgroundImage: `url(${staticFile('img/grain.png')})`,
            backgroundRepeat: 'repeat',
            backgroundPosition: `${(frame * 37) % 220}px ${(frame * 53) % 220}px`,
            opacity: Math.min(0.5, grain),
            mixBlendMode: 'overlay',
          }}
        />
      ) : null}
      {vignette > 0.001 ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 38%, rgba(0,0,0,${Math.min(0.85, vignette)}) 100%)`,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

const flatMetadata = ({props}: {props: FreeformProps}) => {
  const fps = Number(props.fps) || 30;
  const scenes = Array.isArray(props.scenes) ? props.scenes : [];
  const frames = scenes.reduce((total, scene) => total + sceneFrameCount(scene, fps), 0);
  return {
    durationInFrames: Math.max(1, frames),
    fps,
    width: Number(props.width) || 1080,
    height: Number(props.height) || 1920,
  };
};

const emptyProps: FreeformProps = {
  fps: 30,
  width: 1080,
  height: 1920,
  look: {grain: 0.04, vignette: 0.2},
  scenes: [{duration: 4, background: '#0B0B0F', layers: []}],
};

/** the flat path: the model writes every scene and every layer */
export const FreeformComposition: React.FC = () => (
  <Composition
    id="Freeform"
    component={FreeformVideo}
    durationInFrames={120}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={emptyProps}
    calculateMetadata={flatMetadata}
  />
);
