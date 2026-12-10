import React from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {clamp01, easeIn, easeInOut, easeOut, lerp} from './util';
import type {Shot, Vec3} from './types';

/**
 * The camera: a list of shots, each with a start and an end position and look
 * target. Everything is a pure function of the frame number, so Remotion can
 * render frames out of order and in parallel without the move drifting.
 *
 * Shake is deterministic too: two sine waves at incommensurate rates, which
 * reads as a hand rather than a machine, and never repeats a pattern the eye
 * can lock onto.
 */

const easeFor = (kind: Shot['ease'] | undefined, t: number) => {
  switch (kind) {
    case 'in':
      return easeIn(t);
    case 'out':
      return easeOut(t);
    case 'linear':
      return clamp01(t);
    default:
      return easeInOut(t);
  }
};

export const sampleShots = (
  shots: Shot[],
  frame: number,
  fps: number,
): {position: Vec3; target: Vec3; fov: number; focus: number; roll: number} => {
  let remaining = frame;
  let shot = shots[0];
  let local = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const frames = s.frames ?? 0;
    if (remaining < frames || i === shots.length - 1) {
      shot = s;
      local = frames > 0 ? remaining / frames : 0;
      break;
    }
    remaining -= frames;
  }
  const t = easeFor(shot.ease, local);
  const from = shot.from;
  const to = shot.to ?? shot.from;
  const look = shot.look;
  const lookTo = shot.lookTo ?? shot.look;

  const seconds = frame / fps;
  const amp = shot.shake ?? 0;
  const shakeX = Math.sin(seconds * 7.3) * 0.6 + Math.sin(seconds * 3.1 + 1.7) * 0.4;
  const shakeY = Math.cos(seconds * 5.9 + 0.6) * 0.6 + Math.sin(seconds * 2.3 + 2.4) * 0.4;

  return {
    position: [
      lerp(from[0], to[0], t) + shakeX * amp,
      lerp(from[1], to[1], t) + shakeY * amp,
      lerp(from[2], to[2], t),
    ],
    target: [lerp(look[0], lookTo[0], t), lerp(look[1], lookTo[1], t), lerp(look[2], lookTo[2], t)],
    fov: shot.fov ?? 38,
    focus: shot.focus ?? 6,
    roll: (shot.roll ?? 0) * t + shakeX * amp * 0.02,
  };
};

export const ShotCamera: React.FC<{shots: Shot[]; frame: number; fps: number}> = ({shots, frame, fps}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const {position, target, fov, roll} = sampleShots(shots, frame, fps);
  camera.position.set(position[0], position[1], position[2]);
  camera.up.set(0, 1, 0);
  camera.lookAt(target[0], target[1], target[2]);
  if (roll) camera.rotateZ(roll);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  return null;
};
