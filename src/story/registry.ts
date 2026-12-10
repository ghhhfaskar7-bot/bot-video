import libydaq from '../../public/story/libydaq.json';
import libydaqTimings from '../../public/story/libydaq.timings.json';
import type {StorySpec, StoryTiming} from './types';

/**
 * The stories this engine knows about. Adding one is: drop
 * public/story/<id>.json, run scripts/tts.py on it, add a line here.
 */
export const STORIES: Record<string, StorySpec> = {
  libydaq: libydaq as unknown as StorySpec,
};

export const TIMINGS: Record<string, StoryTiming> = {
  libydaq: libydaqTimings as unknown as StoryTiming,
};

export const getStory = (id: string): StorySpec => {
  const story = STORIES[id];
  if (!story) throw new Error(`unknown story "${id}"`);
  return story;
};

export const getSceneDuration = (storyId: string, sceneIndex: number): number => {
  const story = getStory(storyId);
  const scene = story.scenes[sceneIndex];
  if (!scene) throw new Error(`story "${storyId}" has no scene ${sceneIndex}`);
  const timing = TIMINGS[storyId]?.[scene.id];
  return timing ? timing.duration : 3;
};

export const getStoryDuration = (storyId: string): number =>
  getStory(storyId).scenes.reduce((sum, _s, i) => sum + getSceneDuration(storyId, i), 0);
