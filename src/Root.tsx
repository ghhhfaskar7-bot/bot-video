import React from 'react';
import {Composition} from 'remotion';
import {BotVideo} from './Video';
import {Kinetic, type KineticProps} from './Kinetic';
import {Town} from './town/Town';
import {kineticLandscape, kineticVertical} from './kinetic-defaults';
import {StoryScene, type StorySceneProps} from './story/Scene';
import {getSceneDuration, getStory, getStoryDuration} from './story/registry';
import {normalizeProps} from './normalize';
import {buildTimeline, overlapFor} from './timeline';
import {defaultProps} from './defaults';
import type {VideoProps} from './types';
import {FreeformComposition} from './freeform/Freeform';
import {Freeform3DComposition} from './freeform/Freeform3D';

const kineticMeta = ({props}: {props: KineticProps}) => {
  const fps = props.fps ?? 60;
  const total = (props.cards ?? []).reduce(
    (sum, card) => sum + Math.max(1, Math.round((card.duration ?? 5) * fps)),
    0,
  );
  return {
    durationInFrames: Math.max(1, total),
    fps,
    width: props.width ?? 1080,
    height: props.height ?? 1920,
    props,
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* freeform-engine:begin */}
      <FreeformComposition />
      <Freeform3DComposition />
      {/* freeform-engine:end */}
    <Composition
      id="BotVideo"
      component={BotVideo}
      durationInFrames={300}
      fps={60}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
      calculateMetadata={({props}) => {
        const p = normalizeProps(props);
        const overlap = overlapFor(p.theme, p.fps, p.scenes);
        const {total} = buildTimeline(p.scenes, p.fps, overlap, p.theme.pacing?.defaultSceneSeconds);
        return {
          durationInFrames: total,
          fps: p.fps,
          width: p.width,
          height: p.height,
          props: p as unknown as VideoProps,
        };
      }}
    />
    <StoryCompositions />
    <KineticCompositions />
    <Composition
      id="BlockyTown"
      component={Town}
      durationInFrames={210}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{quality: 'fast' as const}}
    />
    </>
  );
};

/**
 * StoryScene renders exactly one scene, chosen by props, so a CI job can render
 * one scene per runner. StoryFull renders the whole story in one pass, which is
 * only worth it for a preview: a two minute story is two minutes of frames.
 */
const StoryCompositions: React.FC = () => (
  <>
    <Composition
      id="StoryScene"
      component={StoryScene}
      durationInFrames={180}
      fps={30}
      width={576}
      height={1024}
      defaultProps={{storyId: 'libydaq', sceneIndex: 0, quality: 'fast'} as StorySceneProps}
      calculateMetadata={({props}) => {
        const story = getStory(props.storyId);
        return {
          durationInFrames: Math.max(1, Math.round(getSceneDuration(props.storyId, props.sceneIndex) * story.fps)),
          fps: story.fps,
          width: story.width,
          height: story.height,
        };
      }}
    />
    <Composition
      id="StoryFull"
      component={StoryScene}
      durationInFrames={1800}
      fps={30}
      width={576}
      height={1024}
      defaultProps={{storyId: 'libydaq', sceneIndex: 0, quality: 'fast'} as StorySceneProps}
      calculateMetadata={({props}) => {
        const story = getStory(props.storyId);
        return {
          durationInFrames: Math.max(1, Math.round(getStoryDuration(props.storyId) * story.fps)),
          fps: story.fps,
          width: story.width,
          height: story.height,
        };
      }}
    />
  </>
);

const KineticCompositions: React.FC = () => (
  <>
    <Composition
      id="KineticVertical"
      component={Kinetic}
      durationInFrames={900}
      fps={60}
      width={1080}
      height={1920}
      defaultProps={kineticVertical}
      calculateMetadata={kineticMeta}
    />
    <Composition
      id="KineticLandscape"
      component={Kinetic}
      durationInFrames={900}
      fps={60}
      width={1152}
      height={720}
      defaultProps={kineticLandscape}
      calculateMetadata={kineticMeta}
    />
  </>
);
