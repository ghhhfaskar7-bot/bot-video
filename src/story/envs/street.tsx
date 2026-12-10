import React, {useMemo} from 'react';
import * as THREE from 'three';
import {box, mat, mulberry32, range, shade} from '../util';
import {cobbleTexture, facadeTexture, plasterTexture, woodTexture} from '../textures';
import {Door} from './door';

/**
 * A dead-end alley at night: the hero house at the end with its wooden door,
 * one street lamp, wet cobbles, and enough clutter to keep the frame from
 * reading as a box. The lamp is the scene's shadow caster, so anything standing
 * in its pool of light lands its shadow on the wall and the door.
 */

const Glow: React.FC<{position: [number, number, number]; size: number; color: string; opacity?: number}> = ({
  position,
  size,
  color,
  opacity = 0.55,
}) => {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, color);
    g.addColorStop(0.35, `${color}88`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [color]);

  return (
    <sprite position={position} scale={[size, size, 1]}>
      <spriteMaterial map={tex} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </sprite>
  );
};


/**
 * A spot whose target actually points where you asked.
 *
 * R3F's `target-position` prop moves the light's target object, but that object
 * is not in the scene graph, so its world matrix never updates and the beam
 * keeps aiming at the origin. Building the light by hand and parenting the
 * target to it is the reliable version.
 */
const Spot: React.FC<{
  position: [number, number, number];
  target: [number, number, number];
  color: string;
  intensity: number;
  angle: number;
  penumbra?: number;
  distance?: number;
  shadow?: boolean;
}> = ({position, target, color, intensity, angle, penumbra = 0.55, distance = 20, shadow = true}) => {
  const light = useMemo(() => {
    const l = new THREE.SpotLight(color, intensity, distance, angle, penumbra, 2);
    l.position.set(position[0], position[1], position[2]);
    l.target.position.set(target[0] - position[0], target[1] - position[1], target[2] - position[2]);
    l.add(l.target);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.camera.near = 0.4;
      l.shadow.camera.far = Math.max(12, distance);
      l.shadow.bias = -0.0015;
      l.shadow.normalBias = 0.03;
    }
    return l;
  }, [position[0], position[1], position[2], target[0], target[1], target[2], color, intensity, angle, penumbra, distance, shadow]);
  return <primitive object={light} />;
};


/**
 * The shadow on the door.
 *
 * The direction is that whatever is outside is never seen, only its shadow, so
 * the shadow is the actor: a silhouette drawn on a canvas and laid on the door,
 * with the edges blurred the way a shadow from a lamp at a distance is. It is
 * also the one part of this shot that has to be readable on every frame, which
 * is easier to guarantee with a texture than with a shadow map and a light
 * frustum.
 */
const ShadowFigure: React.FC<{x?: number; height?: number; sway?: number; opacity?: number}> = ({
  x = -1.3,
  height = 2.9,
  sway = 0,
  opacity = 0.9,
}) => {
  const tex = useMemo(() => {
    // A shadow, not a figure: a head a little too long, shoulders that slope,
    // arms hanging past where arms end, legs with daylight between them. One
    // silhouette, so it reads at a glance on a lit door.
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 400;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 200, 400);
    ctx.filter = 'blur(3px)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
    const poly = (pts: number[][]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]);
      ctx.closePath();
      ctx.fill();
    };
    ctx.beginPath();
    ctx.ellipse(100, 58, 27, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(90, 84, 20, 18);
    poly([[58, 100], [142, 100], [128, 246], [72, 246]]);
    poly([[46, 104], [58, 100], [70, 250], [56, 252]]);
    poly([[154, 104], [142, 100], [130, 250], [144, 252]]);
    poly([[74, 244], [98, 244], [96, 400], [70, 400]]);
    poly([[102, 244], [126, 244], [130, 400], [104, 400]]);
    ctx.filter = 'none';
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  return (
    <mesh position={[x + sway * 0.05, height / 2, 0.13]}>
      <planeGeometry args={[height * 0.5, height]} />
      <meshBasicMaterial map={tex} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
};

const Puddle: React.FC<{position: [number, number, number]; scale: [number, number]; rot?: number}> = ({
  position,
  scale,
  rot = 0,
}) => (
  <mesh position={[position[0], 0.012, position[2]]} rotation={[-Math.PI / 2, 0, rot]} scale={[scale[0], scale[1], 1]}>
    <circleGeometry args={[1, 20]} />
    <meshStandardMaterial color="#33465C" roughness={0.22} metalness={0.25} envMapIntensity={1.6} />
  </mesh>
);

const HouseWall: React.FC<{
  width: number;
  height: number;
  position: [number, number, number];
  rotationY?: number;
  color: string;
  seed: number;
  litChance?: number;
  cols?: number;
  rows?: number;
}> = ({width, height, position, rotationY = 0, color, seed, litChance = 0.3, cols = 3, rows = 2}) => {
  const wall = useMemo(() => plasterTexture(color, seed), [color, seed]);
  const facade = useMemo(
    () => facadeTexture(shade(color, -0.04), {cols, rows, litChance, seed, warm: '#FFB86B'}),
    [color, cols, rows, litChance, seed],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={box(width, height, 0.4)} position={[0, height / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={facade} roughness={0.92} envMapIntensity={0.3} />
      </mesh>
      {/* parapet */}
      <mesh geometry={box(width + 0.16, 0.22, 0.56)} position={[0, height + 0.1, 0]} material={mat(shade(color, -0.08), {roughness: 0.95})} castShadow />
      {/* damp base */}
      <mesh geometry={box(width + 0.02, 0.5, 0.44)} position={[0, 0.25, 0]} material={mat(shade(color, -0.2), {roughness: 0.98})} receiveShadow />
      <mesh visible={false} material={new THREE.MeshStandardMaterial({map: wall})} />
    </group>
  );
};

export const Street: React.FC<{state?: Record<string, number | string | boolean>; time: number}> = ({state = {}, time}) => {
  const doorOpen = Number(state.doorOpen ?? 0);
  const porch = Number(state.porchLight ?? 0.2);
  const lampOn = Number(state.lampOn ?? 1);
  const flicker = 1 - 0.06 * Math.abs(Math.sin(time * 3.1) * Math.sin(time * 7.7));

  const groundTex = useMemo(() => {
    const t = cobbleTexture('#4A4744', 61);
    t.repeat.set(26, 36);
    return t;
  }, []);

  const crates = useMemo(() => {
    const rand = mulberry32(77);
    return Array.from({length: 5}, () => ({
      x: range(rand, 2.6, 3.9),
      z: range(rand, -6.6, -5.2),
      s: range(rand, 0.3, 0.46),
      r: range(rand, -0.4, 0.4),
    }));
  }, []);

  return (
    <group>
      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -4]} receiveShadow>
        <planeGeometry args={[34, 48]} />
        <meshStandardMaterial map={groundTex} roughness={0.86} metalness={0.05} envMapIntensity={0.7} color="#8E8C88" />
      </mesh>

      {/* puddles, wet night */}
      <Puddle position={[-1.1, 0, -6.1]} scale={[1.5, 0.85]} rot={0.3} />
      <Puddle position={[0.9, 0, -5.2]} scale={[0.95, 0.55]} rot={-0.6} />
      <Puddle position={[-2.6, 0, -4.2]} scale={[0.7, 0.4]} rot={1.1} />
      <Puddle position={[2.2, 0, -2.1]} scale={[0.6, 0.34]} rot={0.2} />
      <Puddle position={[-1.0, 0, -7.0]} scale={[1.05, 0.5]} rot={0.15} />

      {/* the house at the end */}
      <group position={[0, 0, -8.2]}>
        <HouseWall width={10} height={7.2} position={[0, 0, 0]} color="#6E6157" seed={5} litChance={0.28} cols={4} rows={2} />
        {/* door, slightly recessed */}
        <group position={[-1.3, 0.02, 0.22]}>
          <Door open={doorOpen} hinge={-1} underLight={0} wood="#4E3320" />
          {Number(state.shadowFigure ?? 0) > 0 && (
            <ShadowFigure x={0} height={Number(state.shadowHeight ?? 2.9)} sway={Math.sin(time * 0.7)} opacity={Number(state.shadowFigure)} />
          )}
          {/* porch light above the door */}
          <mesh position={[0, 2.55, 0.16]} material={mat('#2A2622', {roughness: 0.7})} castShadow>
            <boxGeometry args={[0.22, 0.12, 0.2]} />
          </mesh>
          <mesh position={[0, 2.47, 0.17]}>
            <boxGeometry args={[0.16, 0.05, 0.14]} />
            <meshStandardMaterial color="#FFC98A" emissive="#FFB05A" emissiveIntensity={porch * 3.2} toneMapped={false} />
          </mesh>
          {porch > 0.05 && (
            <>
              <pointLight position={[0, 2.35, 0.35]} color="#FFB570" intensity={porch * 6} distance={7} decay={2} />
              <Glow position={[0, 2.45, 0.3]} size={1.5} color="#FFC078" opacity={0.28 * porch} />
            </>
          )}
          {/* number plate */}
          <mesh position={[0.85, 1.75, 0.2]} material={mat('#D8D2C4', {roughness: 0.6})}>
            <boxGeometry args={[0.22, 0.16, 0.03]} />
          </mesh>
          {/* step */}
          <mesh geometry={box(1.7, 0.14, 0.6)} position={[0, 0.07, 0.42]} material={mat('#4C4842', {roughness: 0.95})} receiveShadow castShadow />
          {/* potted plant */}
          <group position={[1.1, 0, 0.55]}>
            <mesh geometry={box(0.3, 0.34, 0.3)} position={[0, 0.17, 0]} material={mat('#7A4A32', {roughness: 0.9})} castShadow />
            <mesh geometry={box(0.36, 0.3, 0.36)} position={[0, 0.46, 0]} material={mat('#2F5A34', {roughness: 0.95})} castShadow />
          </group>
        </group>

        {/* windows either side of the door */}
        {[
          {x: -4.0, lit: true},
          {x: 2.4, lit: false},
          {x: 4.6, lit: true},
        ].map((w, i) => (
          <group key={i} position={[w.x, 3.4, 0.21]}>
            <mesh geometry={box(1.1, 1.3, 0.06)} material={mat('#1A1512', {roughness: 0.9})} />
            <mesh position={[0, 0, 0.04]}>
              <planeGeometry args={[0.95, 1.15]} />
              <meshStandardMaterial
                color={w.lit ? '#FFC078' : '#101722'}
                emissive={w.lit ? '#FF9E4A' : '#000000'}
                emissiveIntensity={w.lit ? 1.5 : 0}
                roughness={0.35}
                metalness={0.1}
              />
            </mesh>
            {/* bars */}
            {[-0.3, 0, 0.3].map((x) => (
              <mesh key={x} geometry={box(0.045, 1.2, 0.05)} position={[x, 0, 0.07]} material={mat('#2B2723', {metalness: 0.5, roughness: 0.6})} />
            ))}
            {w.lit && <Glow position={[0, 0, 0.4]} size={2.6} color="#FF9C4A" opacity={0.2} />}
            {/* sill */}
            <mesh geometry={box(1.26, 0.1, 0.24)} position={[0, -0.68, 0.1]} material={mat('#5C564E', {roughness: 0.9})} castShadow />
          </group>
        ))}

        {/* drainpipe */}
        <mesh geometry={box(0.12, 6.6, 0.12)} position={[5.0, 3.3, 0.26]} material={mat('#4C4A46', {roughness: 0.8})} castShadow />

        {/* wires */}
        {[0.35, 0.5].map((f, i) => (
          <mesh key={i} rotation={[0, 0, 0]} position={[0, 7.2 * f, 0.5]} material={mat('#0E0E10', {roughness: 1})}>
            <boxGeometry args={[10, 0.02, 0.02]} />
          </mesh>
        ))}
      </group>

      {/* side walls, framing the alley */}
      <HouseWall width={11} height={6.4} position={[-5.4, 0, -3.2]} rotationY={Math.PI / 2} color="#5E564E" seed={9} litChance={0.22} cols={3} rows={2} />
      <HouseWall width={11} height={6.9} position={[5.4, 0, -3.2]} rotationY={-Math.PI / 2} color="#665A50" seed={13} litChance={0.18} cols={3} rows={2} />

      {/* distant blocks past the alley mouth, for depth through the fog */}
      {[
        {x: -12, z: -22, w: 8, h: 12},
        {x: 4, z: -26, w: 10, h: 15},
        {x: 14, z: -20, w: 9, h: 10},
      ].map((b, i) => (
        <mesh key={i} geometry={box(b.w, b.h, b.w)} position={[b.x, b.h / 2, b.z]} material={mat('#2A2A30', {roughness: 1})} />
      ))}

      {/* street lamp */}
      <group position={[2.35, 0, -4.4]}>
        <mesh geometry={box(0.5, 0.16, 0.5)} position={[0, 0.08, 0]} material={mat('#2E2C29', {roughness: 0.9})} castShadow receiveShadow />
        <mesh geometry={box(0.12, 4.4, 0.12)} position={[0, 2.2, 0]} material={mat('#26241F', {roughness: 0.75, metalness: 0.3})} castShadow />
        <mesh geometry={box(0.12, 0.12, 0.9)} position={[0, 4.36, -0.42]} material={mat('#26241F', {roughness: 0.75, metalness: 0.3})} castShadow />
        <group position={[0, 4.2, -0.8]}>
          <mesh geometry={box(0.42, 0.14, 0.42)} material={mat('#2A2722', {roughness: 0.8})} castShadow />
          <mesh position={[0, -0.09, 0]}>
            <boxGeometry args={[0.34, 0.06, 0.34]} />
            <meshStandardMaterial color="#FFE0B0" emissive="#FFC27A" emissiveIntensity={lampOn * 4 * flicker} toneMapped={false} />
          </mesh>
          <Glow position={[0, -0.12, 0]} size={3.2} color="#FFC98A" opacity={0.75 * lampOn} />
          {lampOn > 0.01 && (
            <>
              <pointLight color="#FFD3A0" intensity={34 * lampOn * flicker} distance={20} decay={2} />
              <Spot
                position={[2.35, 4.0, -5.2]}
                target={[1.2, 0, -7.4]}
                color="#FFD3A0"
                intensity={70 * lampOn * flicker}
                distance={22}
                angle={0.85}
              />
            </>
          )}
        </group>
      </group>

      {/* the reveal: a cold spot down the alley, aimed along the door, so anything
          standing in front of it throws a long shadow across the door */}
      {Number(state.shadowLight ?? 0) > 0 && (
        <group position={[-0.6, 0, -3.4]}>
          <mesh geometry={box(0.1, 1.8, 0.1)} position={[0, 0.9, 0]} material={mat('#2A2723', {roughness: 0.8})} castShadow />
          <mesh geometry={box(0.22, 0.16, 0.24)} position={[0, 1.78, 0]} material={mat('#2A2723', {roughness: 0.8})} castShadow />
          <Spot
            position={[-0.6, 1.75, -3.4]}
            target={[-1.25, 1.5, -7.95]}
            color="#C6D8F2"
            intensity={34}
            distance={16}
            angle={0.5}
            penumbra={0.45}
          />
        </group>
      )}

      {/* clutter along the right wall */}
      {crates.map((c, i) => (
        <mesh key={i} geometry={box(c.s, c.s, c.s)} position={[c.x, c.s / 2, c.z]} rotation={[0, c.r, 0]} castShadow receiveShadow>
          <meshStandardMaterial map={woodTexture('#6B4A2C', 100 + i, 3, true)} roughness={0.9} />
        </mesh>
      ))}
      <group position={[-3.6, 0, -6.4]}>
        <mesh geometry={box(0.5, 0.7, 0.5)} position={[0, 0.35, 0]} material={mat('#2F4038', {roughness: 0.9})} castShadow receiveShadow />
        <mesh geometry={box(0.56, 0.06, 0.56)} position={[0, 0.72, 0]} material={mat('#26332C', {roughness: 0.9})} castShadow />
      </group>
      {/* bollard */}
      <mesh geometry={box(0.16, 0.8, 0.16)} position={[-1.9, 0.4, 0.4]} material={mat('#3A3733', {roughness: 0.9})} castShadow />
    </group>
  );
};
