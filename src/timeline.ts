import type {Scene, Theme} from './types';
import {DEFAULT_SCENE_SECONDS} from './theme';

export type TimelineItem = {
  scene: Scene;
  from: number;
  durationInFrames: number;
};

export const sceneFrames = (scene: Scene, fps: number): number => {
  const seconds = typeof scene.duration === 'number' && scene.duration > 0
    ? scene.duration
    : DEFAULT_SCENE_SECONDS[scene.type] ?? 3.5;
  return Math.max(1, Math.round(seconds * fps));
};

/** how many frames consecutive scenes cross-fade over */
export const overlapFor = (theme: Theme, fps: number, scenes: Scene[]): number => {
  if (theme.transition !== 'dissolve' || scenes.length < 2) return 0;
  const shortest = Math.min(...scenes.map((s) => sceneFrames(s, fps)));
  return Math.max(0, Math.min(Math.round(fps * 0.4), Math.floor(shortest / 3)));
};

export const buildTimeline = (scenes: Scene[], fps: number, overlap: number) => {
  const items: TimelineItem[] = [];
  let cursor = 0;
  for (const scene of scenes) {
    const durationInFrames = sceneFrames(scene, fps);
    items.push({scene, from: cursor, durationInFrames});
    cursor += durationInFrames - overlap;
  }
  const total = Math.max(1, cursor + overlap);
  return {items, total};
};
