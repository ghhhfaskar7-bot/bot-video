import React, {useMemo} from 'react';
import * as THREE from 'three';
import {faceTexture} from './textures';
import {box} from './util';
import type {ActorSpec, Expression, Pose} from './types';

/**
 * Blocky actors: a 0.46 head on a 0.56 x 0.68 torso, 0.16 limbs, a drawn face
 * and a flat-colour wardrobe. Proportions are deliberately toy-like, because a
 * big head is what reads at 576 px wide. Every pose is a pure function of the
 * time handed in, so frames can render out of order and in parallel.
 *
 * A `shadowOnly` actor is invisible in the picture and still throws its shadow:
 * that is how the thing on the other side of the door is shown.
 */

const HEAD = 0.46;
const TORSO_W = 0.56;
const TORSO_H = 0.68;
const TORSO_D = 0.3;
const ARM_W = 0.15;
const ARM_H = 0.6;
const LEG_W = 0.2;
const LEG_H = 0.8;

const HIP_Y = LEG_H;
const TORSO_CY = HIP_Y + TORSO_H / 2;
const SHOULDER_Y = HIP_Y + TORSO_H - 0.06;
const HEAD_CY = HIP_Y + TORSO_H + HEAD / 2 + 0.02;

/** One material for every invisible shadow caster: colour off, depth off. */
const INVISIBLE = new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false});

const standard = (color: string, roughness = 0.8) =>
  new THREE.MeshStandardMaterial({color, roughness, metalness: 0, envMapIntensity: 0.5});

type PoseSpec = {
  armX: [number, number];
  armZ: [number, number];
  elbow: [number, number];
  legX: [number, number];
  lean: number;
  headPitch: number;
};

const POSES: Record<Pose, PoseSpec> = {
  stand: {armX: [0, 0], armZ: [0.06, -0.06], elbow: [0.06, 0.06], legX: [0, 0], lean: 0, headPitch: 0},
  reach: {armX: [-1.15, 0.1], armZ: [0.12, -0.1], elbow: [0.35, 0.1], legX: [0.05, -0.05], lean: 0.06, headPitch: 0.05},
  fear: {armX: [-1.35, -1.2], armZ: [-0.42, 0.42], elbow: [1.5, 1.4], legX: [-0.12, 0.1], lean: -0.08, headPitch: -0.05},
  'hand-on-door': {armX: [-1.5, 0.05], armZ: [0.06, -0.06], elbow: [0.55, 0.05], legX: [0.08, -0.06], lean: 0.1, headPitch: 0.08},
  sit: {armX: [-0.5, -0.5], armZ: [0.1, -0.1], elbow: [0.9, 0.9], legX: [-1.4, -1.4], lean: 0.05, headPitch: 0},
  walk: {armX: [0, 0], armZ: [0.06, -0.06], elbow: [0.2, 0.2], legX: [0, 0], lean: 0.02, headPitch: 0},
  guard: {armX: [-0.32, -0.28], armZ: [0.3, -0.3], elbow: [1.15, 1.05], legX: [-0.08, 0.06], lean: -0.05, headPitch: -0.03},
  'turn-away': {armX: [0.08, -0.05], armZ: [0.1, -0.1], elbow: [0.2, 0.15], legX: [0.06, -0.06], lean: -0.03, headPitch: 0},
};

export const Actor: React.FC<{spec: ActorSpec; time: number}> = ({spec, time}) => {
  const pose = POSES[spec.pose ?? 'stand'] ?? POSES.stand;
  const phase = spec.phase ?? 0;
  const t = time + phase;
  const walking = spec.pose === 'walk';
  const swing = walking ? Math.sin(t * 5.2) : 0;
  const idle = Math.sin(t * 1.5);

  const expression: Expression = spec.expression ?? 'neutral';
  const shadowOnly = !!spec.shadowOnly;

  const materials = useMemo(() => {
    if (shadowOnly) {
      return {
        shirt: INVISIBLE,
        shirtAlt: INVISIBLE,
        pants: INVISIBLE,
        skin: INVISIBLE,
        shoe: INVISIBLE,
        hair: INVISIBLE,
        accent: INVISIBLE,
      };
    }
    const p = spec.palette;
    return {
      shirt: standard(p.shirt),
      shirtAlt: standard(p.shirtAlt, 0.85),
      pants: standard(p.pants, 0.85),
      skin: standard(p.skin, 0.85),
      shoe: standard(p.shoe, 0.6),
      hair: standard(p.hair, 0.95),
      accent: standard(p.accent, 0.75),
    };
  }, [shadowOnly, spec.palette]);

  const faceTex = useMemo(
    () => faceTexture(expression, spec.palette.skin, spec.name.length + 3),
    [expression, spec.palette.skin, spec.name],
  );

  const headMats = useMemo(() => {
    if (shadowOnly) return [INVISIBLE, INVISIBLE, INVISIBLE, INVISIBLE, INVISIBLE, INVISIBLE];
    const skin = standard(spec.palette.skin, 0.8);
    const face = new THREE.MeshStandardMaterial({map: faceTex, roughness: 0.8, envMapIntensity: 0.5});
    return [skin, skin, skin, skin, face, skin];
  }, [faceTex, spec.palette.skin, shadowOnly]);

  const armX = [pose.armX[0] + swing * 0.55 + idle * 0.02, pose.armX[1] - swing * 0.55 - idle * 0.02];
  const armZ = [pose.armZ[0] + idle * 0.015, pose.armZ[1] - idle * 0.015];
  const legX = [pose.legX[0] + swing * 0.5, pose.legX[1] - swing * 0.5];
  const headYaw = spec.headYaw ?? 0;
  const headPitch = pose.headPitch + (spec.headPitch ?? 0) + idle * 0.01;

  return (
    <group position={spec.at} rotation={[0, spec.rotY ?? 0, 0]} scale={spec.scale ?? 1}>
      {[-1, 1].map((s) => (
        <group key={`leg${s}`} position={[s * (LEG_W / 2 + 0.03), HIP_Y, 0]} rotation={[legX[s < 0 ? 0 : 1], 0, 0]}>
          <mesh
            geometry={box(LEG_W, LEG_H, LEG_W + 0.03)}
            position={[0, -LEG_H / 2, 0]}
            material={materials.pants}
            castShadow
            receiveShadow={!shadowOnly}
          />
          <mesh
            geometry={box(LEG_W + 0.02, 0.09, LEG_W + 0.09)}
            position={[0, -LEG_H - 0.03, 0.03]}
            material={materials.shoe}
            castShadow
          />
        </group>
      ))}

      <mesh
        geometry={box(TORSO_W, TORSO_H, TORSO_D)}
        position={[0, TORSO_CY, 0]}
        rotation={[pose.lean, 0, 0]}
        material={materials.shirt}
        castShadow
        receiveShadow={!shadowOnly}
      />
      {spec.accessory === 'hood' && (
        <mesh
          geometry={box(TORSO_W + 0.06, 0.16, TORSO_D + 0.06)}
          position={[0, TORSO_CY + TORSO_H / 2 - 0.02, -0.02]}
          material={materials.shirtAlt}
          castShadow
        />
      )}
      <mesh
        geometry={box(TORSO_W + 0.004, 0.1, TORSO_D + 0.004)}
        position={[0, TORSO_CY + 0.08, 0]}
        material={materials.shirtAlt}
      />

      {[-1, 1].map((s) => {
        const i = s < 0 ? 0 : 1;
        return (
          <group
            key={`arm${s}`}
            position={[s * (TORSO_W / 2 + ARM_W / 2), SHOULDER_Y, 0]}
            rotation={[armX[i], 0, armZ[i] * s]}
          >
            <mesh
              geometry={box(ARM_W, ARM_H, ARM_W)}
              position={[0, -ARM_H / 2, 0]}
              material={materials.shirt}
              castShadow
              receiveShadow={!shadowOnly}
            />
            <group position={[0, -ARM_H, 0]} rotation={[pose.elbow[i], 0, 0]}>
              <mesh
                geometry={box(ARM_W * 0.88, ARM_H * 0.72, ARM_W * 0.88)}
                position={[0, -ARM_H * 0.36, 0]}
                material={materials.skin}
                castShadow
                receiveShadow={!shadowOnly}
              />
              {/* the hand: a block at the wrist, so the arm ends in something */}
              <mesh
                geometry={box(ARM_W * 0.96, ARM_W * 0.92, ARM_W * 1.25)}
                position={[0, -ARM_H * 0.76, 0.005]}
                material={materials.skin}
                castShadow
                receiveShadow={!shadowOnly}
              />
            </group>
          </group>
        );
      })}

      <mesh
        geometry={box(0.16, 0.08, 0.16)}
        position={[0, HIP_Y + TORSO_H + 0.01, 0]}
        material={materials.skin}
        castShadow
      />

      <group position={[0, HEAD_CY, 0]} rotation={[headPitch, headYaw, 0]}>
        <mesh geometry={box(HEAD, HEAD, HEAD)} material={headMats} castShadow receiveShadow={!shadowOnly} />
        {spec.hair !== 'bald' && (
          <mesh
            geometry={box(HEAD + 0.02, spec.hair === 'buzz' ? 0.06 : 0.12, HEAD + 0.02)}
            position={[0, HEAD / 2 - (spec.hair === 'buzz' ? 0 : 0.02), 0]}
            material={materials.hair}
            castShadow
          />
        )}
        {spec.hair !== 'bald' && spec.hair !== 'buzz' && (
          <mesh
            geometry={box(HEAD + 0.02, HEAD * 0.92, 0.06)}
            position={[0, HEAD * 0.12, -HEAD / 2 - 0.01]}
            material={materials.hair}
            castShadow
          />
        )}
        {spec.hair === 'curly' &&
          [-1, 0, 1].map((i) => (
            <mesh
              key={i}
              geometry={box(HEAD * 0.34, HEAD * 0.3, HEAD * 0.34)}
              position={[i * HEAD * 0.3, HEAD / 2 + 0.05, -HEAD * 0.24]}
              material={materials.hair}
              castShadow
            />
          ))}
        {spec.accessory === 'cap' && (
          <>
            <mesh
              geometry={box(HEAD + 0.03, 0.11, HEAD + 0.03)}
              position={[0, HEAD / 2 + 0.03, 0]}
              material={materials.accent}
              castShadow
            />
            <mesh
              geometry={box(HEAD + 0.02, 0.035, HEAD * 0.5)}
              position={[0, HEAD / 2 - 0.02, HEAD / 2 + HEAD * 0.2]}
              material={materials.accent}
              castShadow
            />
          </>
        )}
        {spec.accessory === 'glasses' && (
          <mesh
            geometry={box(HEAD * 0.92, 0.07, 0.02)}
            position={[0, HEAD * 0.06, HEAD / 2 + 0.012]}
            material={materials.accent}
          />
        )}
      </group>
    </group>
  );
};
