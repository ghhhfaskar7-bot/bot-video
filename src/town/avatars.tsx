import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {makeFaceTexture} from './textures';
import type {AvatarSpec} from './layout';

/**
 * Blocky avatars, built from primitives in the classic proportions: a 1.3 cube
 * head on a 2 x 2 x 1 torso, with 1 x 2 x 1 arms and legs. Original designs,
 * nothing borrowed: the face is drawn here, the clothes are flat colours, and
 * every pose is a pure function of the clock handed in.
 *
 * One stud is STUD units. A whole avatar is about 1.8 units tall, which reads
 * clearly in a 1080x1920 frame from the camera distance the scene uses.
 */
const STUD = 0.34;

/** One geometry per distinct size, shared by every avatar. */
const geoCache = new Map<string, THREE.BufferGeometry>();
const part = (w: number, h: number, d: number) => {
  const key = `${w}|${h}|${d}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.06);
  geoCache.set(key, geo);
  return geo;
};

const mat = (color: string, extra?: {roughness?: number; metalness?: number}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: extra?.roughness ?? 0.72,
    metalness: extra?.metalness ?? 0,
    envMapIntensity: 0.5,
  });

export const Avatar: React.FC<{spec: AvatarSpec; seconds: number; progress: number}> = ({
  spec,
  seconds,
  progress,
}) => {
  const {palette, headgear} = spec;
  const moving = spec.gait > 0.01;
  const phase = seconds * spec.gait * Math.PI * 2;

  const travel = spec.travel * progress;
  const x = spec.x + Math.sin(spec.rotY) * travel;
  const z = spec.z + Math.cos(spec.rotY) * travel;

  const swing = moving ? Math.sin(phase) : 0;
  const bob = moving ? Math.abs(Math.sin(phase)) * 0.045 : Math.sin(seconds * 1.6) * 0.012;

  const materials = useMemo(() => {
    const shirt = mat(palette.shirt);
    const shirtAlt = mat(palette.shirtAlt);
    const pants = mat(palette.pants);
    const skin = mat(palette.skin, {roughness: 0.8});
    const shoe = mat(palette.shoe, {roughness: 0.6});
    const hair = mat(palette.hair, {roughness: 0.9});
    const accent = mat(palette.accent);
    return {shirt, shirtAlt, pants, skin, shoe, hair, accent};
  }, [palette]);

  const faceTex = useMemo(
    () => makeFaceTexture(palette.skin, spec.seed),
    [palette.skin, spec.seed],
  );

  const headMats = useMemo(() => {
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.8,
      envMapIntensity: 0.5,
    });
    // BoxGeometry order: +x, -x, +y, -y, +z, -z. The face is on +z.
    return [materials.skin, materials.skin, materials.skin, materials.skin, faceMat, materials.skin];
  }, [faceTex, materials.skin]);

  return (
    <group position={[x, bob, z]} rotation={[0, spec.rotY, 0]}>
      {/* legs, pivoting at the hip */}
      <group position={[0.5 * STUD, 2 * STUD, 0]} rotation={[swing * 0.52, 0, 0]}>
        <mesh
          geometry={part(1 * STUD, 2 * STUD, 1 * STUD)}
          material={materials.pants}
          position={[0, -1 * STUD, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={part(1.02 * STUD, 0.4 * STUD, 1.1 * STUD)}
          material={materials.shoe}
          position={[0, -1.85 * STUD, 0.05 * STUD]}
          castShadow
        />
      </group>
      <group position={[-0.5 * STUD, 2 * STUD, 0]} rotation={[-swing * 0.52, 0, 0]}>
        <mesh
          geometry={part(1 * STUD, 2 * STUD, 1 * STUD)}
          material={materials.pants}
          position={[0, -1 * STUD, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={part(1.02 * STUD, 0.4 * STUD, 1.1 * STUD)}
          material={materials.shoe}
          position={[0, -1.85 * STUD, 0.05 * STUD]}
          castShadow
        />
      </group>

      {/* torso */}
      <group position={[0, 3 * STUD, 0]} rotation={[0, 0, moving ? swing * 0.04 : 0]}>
        <mesh
          geometry={part(2 * STUD, 2 * STUD, 1 * STUD)}
          material={materials.shirt}
          castShadow
          receiveShadow
        />
        {/* collar and a chest stripe so the front is not a bare block */}
        <mesh
          geometry={part(2.02 * STUD, 0.28 * STUD, 1.02 * STUD)}
          material={materials.shirtAlt}
          position={[0, 0.86 * STUD, 0]}
          castShadow
        />
        <mesh
          geometry={part(0.9 * STUD, 0.22 * STUD, 0.06 * STUD)}
          material={materials.accent}
          position={[0, 0.18 * STUD, 0.52 * STUD]}
        />
        {spec.pack && (
          <mesh
            geometry={part(1.5 * STUD, 1.5 * STUD, 0.5 * STUD)}
            material={materials.accent}
            position={[0, -0.1 * STUD, -0.72 * STUD]}
            castShadow
          />
        )}
      </group>

      {/* arms, pivoting at the shoulder */}
      <group position={[1.5 * STUD, 4 * STUD, 0]} rotation={[-swing * 0.42, 0, 0]}>
        <mesh
          geometry={part(1 * STUD, 2 * STUD, 1 * STUD)}
          material={materials.shirtAlt}
          position={[0, -1 * STUD, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={part(0.92 * STUD, 0.44 * STUD, 0.92 * STUD)}
          material={materials.skin}
          position={[0, -1.82 * STUD, 0]}
          castShadow
        />
      </group>
      <group position={[-1.5 * STUD, 4 * STUD, 0]} rotation={[swing * 0.42, 0, 0]}>
        <mesh
          geometry={part(1 * STUD, 2 * STUD, 1 * STUD)}
          material={materials.shirtAlt}
          position={[0, -1 * STUD, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={part(0.92 * STUD, 0.44 * STUD, 0.92 * STUD)}
          material={materials.skin}
          position={[0, -1.82 * STUD, 0]}
          castShadow
        />
      </group>

      {/* head */}
      <group position={[0, 4.66 * STUD, 0]} rotation={[moving ? swing * 0.03 : 0, 0, 0]}>
        <mesh
          geometry={part(1.3 * STUD, 1.3 * STUD, 1.3 * STUD)}
          material={headMats}
          castShadow
          receiveShadow
        />
        {headgear === 'cap' && (
          <>
            <mesh
              geometry={part(1.36 * STUD, 0.3 * STUD, 1.36 * STUD)}
              material={materials.accent}
              position={[0, 0.62 * STUD, 0]}
              castShadow
            />
            <mesh
              geometry={part(1.3 * STUD, 0.1 * STUD, 0.55 * STUD)}
              material={materials.accent}
              position={[0, 0.5 * STUD, 0.85 * STUD]}
              castShadow
            />
          </>
        )}
        {headgear === 'beanie' && (
          <>
            <mesh
              geometry={part(1.36 * STUD, 0.42 * STUD, 1.36 * STUD)}
              material={materials.accent}
              position={[0, 0.6 * STUD, 0]}
              castShadow
            />
            <mesh
              geometry={part(0.4 * STUD, 0.28 * STUD, 0.4 * STUD)}
              material={materials.accent}
              position={[0, 0.92 * STUD, 0]}
              castShadow
            />
          </>
        )}
        {headgear === 'phones' && (
          <>
            <mesh
              geometry={part(1.45 * STUD, 0.14 * STUD, 0.3 * STUD)}
              material={materials.accent}
              position={[0, 0.66 * STUD, 0]}
              castShadow
            />
            {[0.72, -0.72].map((sx) => (
              <mesh
                key={sx}
                geometry={part(0.2 * STUD, 0.5 * STUD, 0.5 * STUD)}
                material={materials.accent}
                position={[sx * STUD, 0.02 * STUD, 0]}
                castShadow
              />
            ))}
          </>
        )}
        {/* a little hair at the back, so the back of the head is not blank */}
        <mesh
          geometry={part(1.32 * STUD, 0.5 * STUD, 0.28 * STUD)}
          material={materials.hair}
          position={[0, 0.28 * STUD, -0.56 * STUD]}
          castShadow
        />
      </group>
    </group>
  );
};
