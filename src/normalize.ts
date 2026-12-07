import type {AudioTrack, Scene, Theme, VideoProps} from './types';
import {DEFAULT_THEME} from './theme';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const deepMerge = <T,>(base: T, patch: unknown): T => {
  if (!isObject(patch)) return base;
  const out: Record<string, unknown> = {...(base as Record<string, unknown>)};
  for (const [key, value] of Object.entries(patch)) {
    const current = out[key];
    out[key] = isObject(value) && isObject(current) ? deepMerge(current, value) : value;
  }
  return out as T;
};

export type NormalizedProps = {
  title: string;
  width: number;
  height: number;
  fps: number;
  theme: Theme;
  audio: AudioTrack | null;
  scenes: Scene[];
};

const cleanScenes = (scenes: unknown): Scene[] => {
  if (!Array.isArray(scenes)) return [];
  return scenes
    .filter((scene): scene is Scene => isObject(scene) && typeof (scene as Scene).type === 'string')
    .map((scene) => ({
      ...scene,
      items: Array.isArray(scene.items) ? scene.items.filter((i) => typeof i === 'string') : undefined,
    }));
};

export const normalizeProps = (raw: VideoProps): NormalizedProps => {
  const theme = deepMerge(DEFAULT_THEME, raw.theme);
  const scenes = cleanScenes(raw.scenes);
  const audio = isObject(raw.audio) && typeof raw.audio.src === 'string' && raw.audio.src.trim() !== ''
    ? {
        src: raw.audio.src,
        volume: typeof raw.audio.volume === 'number' ? raw.audio.volume : 0.4,
        loop: raw.audio.loop !== false,
        fadeIn: typeof raw.audio.fadeIn === 'number' ? raw.audio.fadeIn : 0.6,
        fadeOut: typeof raw.audio.fadeOut === 'number' ? raw.audio.fadeOut : 1,
      }
    : null;

  return {
    title: typeof raw.title === 'string' ? raw.title : '',
    width: typeof raw.width === 'number' && raw.width > 0 ? Math.round(raw.width) : 1080,
    height: typeof raw.height === 'number' && raw.height > 0 ? Math.round(raw.height) : 1920,
    fps: typeof raw.fps === 'number' && raw.fps > 0 ? Math.round(raw.fps) : 30,
    theme,
    audio,
    scenes: scenes.length > 0 ? scenes : [{type: 'title', heading: 'No scenes', text: 'scenes[] is empty'}],
  };
};
