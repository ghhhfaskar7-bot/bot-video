import React, {useMemo} from 'react';
import * as THREE from 'three';
import {mulberry32} from './rng';
import type {Building, Car, Cloud, Lamp, Tree} from './layout';

/**
 * Facade texture: flat colour + a grid of windows, some lit.
 * Drawing this once per building on a 2D canvas is far cheaper than adding
 * hundreds of window meshes, which matters when the GPU is software.
 */
const makeFacadeTexture = (b: Building): THREE.CanvasTexture => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for the facade texture');

  ctx.fillStyle = b.base;
  ctx.fillRect(0, 0, size, size);

  // A faint darker band along the bottom grounds the building against the road.
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.fillRect(0, size - 10, size, 10);

  const rand = mulberry32(b.seed);
  const padX = 14;
  const padY = 12;
  const cellW = (size - padX * 2) / b.cols;
  const cellH = (size - padY * 2) / b.floors;

  for (let f = 0; f < b.floors; f++) {
    for (let c = 0; c < b.cols; c++) {
      const lit = rand() > 0.42;
      ctx.fillStyle = lit ? '#FFD98A' : '#3A4150';
      const w = cellW * 0.62;
      const h = cellH * 0.46;
      ctx.fillRect(
        padX + c * cellW + (cellW - w) / 2,
        padY + f * cellH + (cellH - h) / 2,
        w,
        h,
      );
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 1;
  return tex;
};

/** A soft blob used as a fake contact shadow. Cheaper than a shadow map. */
const makeShadowTexture = (): THREE.CanvasTexture => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for the shadow texture');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

const useShadowTexture = () => useMemo(makeShadowTexture, []);

/** Soft sun: one gradient sprite instead of stacked circles, which leave a visible rim. */
const makeGlowTexture = (): THREE.CanvasTexture => {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for the glow texture');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,250,235,1)');
  g.addColorStop(0.28, 'rgba(255,244,214,1)');
  g.addColorStop(0.34, 'rgba(255,233,190,0.85)');
  g.addColorStop(0.52, 'rgba(255,214,158,0.32)');
  g.addColorStop(1, 'rgba(255,205,150,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

export const SunGlow: React.FC<{x: number; y: number; z: number; size: number}> = ({
  x,
  y,
  z,
  size,
}) => {
  const tex = useMemo(makeGlowTexture, []);
  return (
    <mesh position={[x, y, z]} renderOrder={-1}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial
        map={tex}
        transparent
        depthWrite={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
};

export const ContactShadow: React.FC<{
  x: number;
  z: number;
  radius: number;
  opacity?: number;
}> = ({x, z, radius, opacity = 0.9}) => {
  const tex = useShadowTexture();
  return (
    <mesh position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

export const BuildingMesh: React.FC<{b: Building}> = ({b}) => {
  const mats = useMemo(() => {
    const facade = new THREE.MeshLambertMaterial({map: makeFacadeTexture(b)});
    const roof = new THREE.MeshLambertMaterial({color: b.roof});
    const floor = new THREE.MeshLambertMaterial({color: '#5B5347'});
    // BoxGeometry group order: +x, -x, +y, -y, +z, -z
    return [facade, facade, roof, floor, facade, facade];
  }, [b]);

  return (
    <group>
      <mesh position={[b.x, b.height / 2, b.z]} material={mats}>
        <boxGeometry args={[b.width, b.height, b.depth]} />
      </mesh>
      <ContactShadow x={b.x} z={b.z} radius={Math.max(b.width, b.depth) * 0.85} />
    </group>
  );
};

export const TreeMesh: React.FC<{t: Tree}> = ({t}) => {
  const rand = useMemo(() => mulberry32(t.seed), [t.seed]);
  const foliage = useMemo(() => {
    const tints = ['#5E9E52', '#6FAD5C', '#548F4A'];
    return tints[Math.floor(rand() * tints.length)];
  }, [rand]);

  return (
    <group position={[t.x, 0, t.z]} scale={t.scale}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[0.26, 1.1, 0.26]} />
        <meshLambertMaterial color="#7A5A3A" />
      </mesh>
      <mesh position={[0, 1.55, 0]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[1.35, 1.15, 1.35]} />
        <meshLambertMaterial color={foliage} />
      </mesh>
      <mesh position={[0.1, 2.25, -0.05]} rotation={[0, -0.3, 0]}>
        <boxGeometry args={[0.85, 0.8, 0.85]} />
        <meshLambertMaterial color={foliage} />
      </mesh>
      <ContactShadow x={0} z={0} radius={0.95} opacity={0.6} />
    </group>
  );
};

export const CarMesh: React.FC<{c: Car}> = ({c}) => (
  <group position={[c.x, 0, c.z]} rotation={[0, c.rotate, 0]}>
    <mesh position={[0, 0.42, 0]}>
      <boxGeometry args={[1.6, 0.44, 0.86]} />
      <meshLambertMaterial color={c.body} />
    </mesh>
    <mesh position={[-0.06, 0.8, 0]}>
      <boxGeometry args={[0.86, 0.38, 0.78]} />
      <meshLambertMaterial color="#CBD8E2" />
    </mesh>
    {[-0.45, 0.45].map((wx) =>
      [-0.4, 0.4].map((wz) => (
        <mesh key={`${wx}-${wz}`} position={[wx, 0.16, wz]}>
          <boxGeometry args={[0.34, 0.32, 0.2]} />
          <meshLambertMaterial color="#2E323C" />
        </mesh>
      )),
    )}
    <ContactShadow x={0} z={0} radius={1.15} opacity={0.7} />
  </group>
);

export const LampMesh: React.FC<{l: Lamp}> = ({l}) => (
  <group position={[l.x, 0, l.z]}>
    <mesh position={[0, 1.35, 0]}>
      <boxGeometry args={[0.13, 2.7, 0.13]} />
      <meshLambertMaterial color="#3C3F48" />
    </mesh>
    <mesh position={[0, 2.78, 0]}>
      <boxGeometry args={[0.44, 0.16, 0.44]} />
      <meshLambertMaterial color="#FFE3A8" emissive="#FFCF7A" emissiveIntensity={0.9} />
    </mesh>
  </group>
);

export const CloudMesh: React.FC<{c: Cloud; offset: number}> = ({c, offset}) => (
  <group position={[c.x + offset, c.y, c.z]} scale={c.scale}>
    <mesh>
      <boxGeometry args={[3.2, 1.1, 1.6]} />
      <meshLambertMaterial color="#FFFDF7" emissive="#FFEBD2" emissiveIntensity={0.7} />
    </mesh>
    <mesh position={[0.7, 0.62, 0.05]}>
      <boxGeometry args={[1.6, 1.0, 1.3]} />
      <meshLambertMaterial color="#FFFDF7" emissive="#FFF2E0" emissiveIntensity={0.7} />
    </mesh>
    <mesh position={[-1.05, 0.4, -0.05]}>
      <boxGeometry args={[1.3, 0.85, 1.2]} />
      <meshLambertMaterial color="#FFFDF7" emissive="#FFF2E0" emissiveIntensity={0.7} />
    </mesh>
  </group>
);

/**
 * A blocky character. Every part is positioned from `phase` only, so the pose
 * is a pure function of the frame number.
 */
export const BlockPerson: React.FC<{
  x: number;
  z: number;
  phase: number;
  shirt?: string;
  pants?: string;
  skin?: string;
  scale?: number;
}> = ({x, z, phase, shirt = '#E04F5F', pants = '#2E3A59', skin = '#E8B98C', scale = 1}) => {
  const swing = Math.sin(phase);
  const bob = Math.abs(Math.sin(phase)) * 0.045;

  return (
    <group position={[x, bob, z]} scale={scale}>
      {/* legs pivot at the hip */}
      <group position={[0.14, 0.86, 0]} rotation={[swing * 0.55, 0, 0]}>
        <mesh position={[0, -0.4, 0]}>
          <boxGeometry args={[0.2, 0.8, 0.2]} />
          <meshLambertMaterial color={pants} />
        </mesh>
      </group>
      <group position={[-0.14, 0.86, 0]} rotation={[-swing * 0.55, 0, 0]}>
        <mesh position={[0, -0.4, 0]}>
          <boxGeometry args={[0.2, 0.8, 0.2]} />
          <meshLambertMaterial color={pants} />
        </mesh>
      </group>

      {/* torso */}
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[0.56, 0.68, 0.32]} />
        <meshLambertMaterial color={shirt} />
      </mesh>

      {/* arms pivot at the shoulder */}
      <group position={[0.36, 1.5, 0]} rotation={[-swing * 0.5, 0, 0]}>
        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[0.15, 0.62, 0.15]} />
          <meshLambertMaterial color={shirt} />
        </mesh>
      </group>
      <group position={[-0.36, 1.5, 0]} rotation={[swing * 0.5, 0, 0]}>
        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[0.15, 0.62, 0.15]} />
          <meshLambertMaterial color={shirt} />
        </mesh>
      </group>

      {/* head */}
      <mesh position={[0, 1.75, 0]}>
        <boxGeometry args={[0.4, 0.4, 0.4]} />
        <meshLambertMaterial color={skin} />
      </mesh>
      <mesh position={[0, 1.96, 0]}>
        <boxGeometry args={[0.42, 0.1, 0.42]} />
        <meshLambertMaterial color="#2A2320" />
      </mesh>

      <ContactShadow x={0} z={0} radius={0.75} opacity={0.55} />
    </group>
  );
};
