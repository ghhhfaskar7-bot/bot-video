import React from 'react';
import {Composition} from 'remotion';
import {BotVideo} from './Video';
import {normalizeProps} from './normalize';
import {buildTimeline, overlapFor} from './timeline';
import {defaultProps} from './defaults';
import type {VideoProps} from './types';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="BotVideo"
      component={BotVideo}
      durationInFrames={300}
      fps={30}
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
  );
};
