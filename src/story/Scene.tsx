import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {Rig} from './lighting';
import {ShotCamera, sampleShots} from './camera';
import {Actor} from './actor';
import {StoryPost} from './post';
import {Caption, EndCard, useStoryFont} from './captions';
import {Street} from './envs/street';
import {Room} from './envs/room';
import {Beach} from './envs/beach';
import {Fair} from './envs/fair';
import {grainDataUrl} from './textures';
import {getSceneDuration, getStory, TIMINGS} from './registry';
import type {EnvName} from './types';

/**
 * One scene, start to finish: the environment, the cast, the camera move, the
 * post chain, the captions and the scene's own narration. The workflow renders
 * one of these per job, then concatenates, so story length costs parallelism
 * instead of wall clock.
 */

const ENVS: Record<EnvName, React.FC<{state?: Record<string, number | string | boolean>; time: number}>> = {
  street: Street,
  room: Room,
  beach: Beach,
  fair: Fair,
};

export type StorySceneProps = {
  storyId: string;
  sceneIndex: number;
  quality?: 'fast' | 'full';
  /** turn post stages off for a cheaper preview render */
  ao?: boolean;
  dof?: boolean;
  bloom?: boolean;
};

export const StoryScene: React.FC<StorySceneProps> = ({
  storyId,
  sceneIndex,
  quality = 'fast',
  ao = true,
  dof = true,
  bloom = true,
}) => {
  const story = getStory(storyId);
  const scene = story.scenes[sceneIndex];
  const timing = TIMINGS[storyId]?.[scene.id];
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const time = frame / fps;
  const duration = getSceneDuration(storyId, sceneIndex);
  const fontReady = useStoryFont();
  const grain = useMemo(() => grainDataUrl(11), []);
  const Env = ENVS[scene.env];

  const sample = sampleShots(scene.shots, frame, fps);
  const cardStart = scene.card ? Math.max(0.2, duration - 1.9) : Infinity;
  const showCard = !!scene.card && time >= cardStart;

  return (
    <AbsoluteFill style={{backgroundColor: '#000000'}}>
      <ThreeCanvas
        width={width}
        height={height}
        style={{position: 'absolute', inset: 0}}
        gl={{antialias: false, alpha: false, powerPreference: 'high-performance'}}
        camera={{fov: sample.fov, position: sample.position, near: 0.1, far: 220}}
      >
        <Rig mood={scene.mood} />
        <Env state={scene.state} time={time} />
        {scene.actors.map((actor, i) => (
          <Actor key={`${actor.name}-${i}`} spec={actor} time={time} />
        ))}
        <ShotCamera shots={scene.shots} frame={frame} fps={fps} />
        <StoryPost focus={sample.focus} quality={quality} ao={ao} dof={dof} bloom={bloom} />
      </ThreeCanvas>

      {/* vignette: dark corners, the cheapest way to make a frame feel shot */}
      <AbsoluteFill
        style={{
          background: 'radial-gradient(ellipse 72% 62% at 50% 46%, rgba(0,0,0,0) 42%, rgba(0,0,0,0.62) 100%)',
          pointerEvents: 'none',
        }}
      />
      {/* grain, a static tile: it hides banding in the dark gradients */}
      <AbsoluteFill
        style={{
          backgroundImage: `url(${grain})`,
          backgroundRepeat: 'repeat',
          opacity: 0.16,
          mixBlendMode: 'overlay',
          pointerEvents: 'none',
        }}
      />

      {fontReady && timing && (
        <Caption
          words={timing.words}
          time={time}
          caption={scene.caption}
          width={width}
          height={height}
        />
      )}

      {showCard && scene.card && (
        <EndCard
          text={scene.card.text}
          sub={scene.card.sub}
          width={width}
          height={height}
          progress={(time - cardStart) / 0.6}
        />
      )}

      {timing && timing.words.length > 0 && (
        <Audio src={staticFile(`${story.audioDir}/${scene.id}.mp3`)} />
      )}
    </AbsoluteFill>
  );
};
