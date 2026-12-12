import React from 'react';
import {Composition} from 'remotion';
import {sceneFrameCount, type FreeformProps} from './Freeform';
import {Generated3D} from './Generated3D';

const meta3d = ({props}: {props: FreeformProps}) => {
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

/** the 3D path: the model writes the react-three-fiber scene, the harness draws it */
export const Freeform3DComposition: React.FC = () => (
  <Composition
    id="Freeform3D"
    component={Generated3D}
    durationInFrames={120}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={{
      fps: 30,
      width: 1080,
      height: 1920,
      background: '#05060A',
      camera: {fov: 45, position: [0, 0, 6]},
      look: {grain: 0.03, vignette: 0.25},
      scenes: [{duration: 4, layers: []}],
    }}
    calculateMetadata={meta3d}
  />
);
