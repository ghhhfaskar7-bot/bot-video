/**
 * Generated3D — the 3D path of the bot's video pipeline.
 *
 * The harness below is fixed. Only the block between the MODEL CODE markers is
 * written by the model: a react-three-fiber scene. Everything the model is allowed
 * to touch (React, three, the Remotion frame hooks, the timeline helpers) is
 * imported here, so generated code never needs an import of its own.
 */
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useFrame, useThree} from '@react-three/fiber';
import {LayerStack, sceneAt, sceneTimeline, type FreeformProps} from './Freeform';

/* ==== MODEL CODE BEGIN ==== */
const Scene: React.FC<{scenes: FreeformProps['scenes']}> = () => null;
/* ==== MODEL CODE END ==== */

/**
 * The canvas mounts its renderer in an effect, which lands after Remotion's own
 * frame advance. Without this nudge the first frame of a render comes out empty.
 */
const RenderKick: React.FC = () => {
  const advance = useThree((state: {advance?: (time: number) => void}) => state.advance);
  const frame = useCurrentFrame();
  useEffect(() => {
    if (typeof advance === 'function') advance(performance.now());
  }, [advance, frame]);
  return null;
};

export const Generated3D: React.FC<FreeformProps> = (props) => {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const scenes = Array.isArray(props.scenes) ? props.scenes : [];
  const timings = useMemo(() => sceneTimeline(scenes, fps), [scenes, fps]);
  const at = sceneAt(timings, frame);
  const scene = scenes[at.index] || {duration: 1, layers: []};
  const look = props.look || {};
  const safe = Number(look.safe) || Math.round(width * 0.06);
  const grain = Number(look.grain);
  const vignette = Number(look.vignette);
  const camera = props.camera || {};
  const position = Array.isArray(camera.position) ? camera.position : [0, 0, 6];

  return (
    <AbsoluteFill style={{backgroundColor: props.background || '#05060A'}}>
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1}
        camera={{
          fov: Number(camera.fov) || 45,
          position: [Number(position[0]) || 0, Number(position[1]) || 0, Number(position[2]) || 6],
          near: Number(camera.near) || 0.1,
          far: Number(camera.far) || 400,
        }}
        gl={{antialias: true, alpha: true, powerPreference: 'default'}}
        style={{position: 'absolute', inset: 0}}
      >
        <Scene scenes={scenes} />
        <RenderKick />
      </ThreeCanvas>

      <LayerStack
        layers={scene.layers}
        local={at.local}
        sceneFrames={at.frames}
        width={width}
        height={height}
        fps={fps}
        safe={safe}
      />

      {grain > 0.001 ? (
        <AbsoluteFill
          style={{
            backgroundImage: `url(${staticFile('img/grain.png')})`,
            backgroundRepeat: 'repeat',
            backgroundPosition: `${(frame * 37) % 220}px ${(frame * 53) % 220}px`,
            opacity: Math.min(0.4, grain),
            mixBlendMode: 'overlay',
          }}
        />
      ) : null}
      {vignette > 0.001 ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 35%, rgba(0,0,0,${Math.min(
              0.85,
              vignette,
            )}) 100%)`,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
