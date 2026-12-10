import React, {useMemo} from 'react';
import * as THREE from 'three';
import {box, mat, mulberry32, range, shade} from '../util';
import {plasterTexture, woodTexture, clockTexture} from '../textures';
import {Door} from './door';

/**
 * The hallway, from the inside. One wooden door on the back wall, a bulb, a
 * window with the night in it, the coat hooks, the clock, the shoes by the
 * door. The strip of light under the door is a prop of its own, because a
 * shadow crossing it is the cheapest scare in the film.
 */

const W = 2.7; // half width
const D = 2.4; // half depth
const H = 3.0;

const Clock: React.FC<{minutes: number}> = ({minutes}) => {
  const face = useMemo(() => clockTexture(), []);
  const hourAngle = ((minutes / 60) % 12) * (Math.PI / 6);
  const minuteAngle = (minutes % 60) * (Math.PI / 30);
  return (
    <group>
      <mesh position={[0, 0, 0]} material={mat('#2A211A', {roughness: 0.7})}>
        <cylinderGeometry args={[0.42, 0.42, 0.1, 28]} />
      </mesh>
      <mesh position={[0, 0, 0.052]} rotation={[0, 0, 0]}>
        <circleGeometry args={[0.4, 32]} />
        <meshStandardMaterial map={face} roughness={0.6} />
      </mesh>
      <group rotation={[0, 0, -minuteAngle]}>
        <mesh position={[0, 0.15, 0.07]} material={mat('#1A1410', {roughness: 0.5})}>
          <boxGeometry args={[0.028, 0.3, 0.012]} />
        </mesh>
      </group>
      <group rotation={[0, 0, -hourAngle]}>
        <mesh position={[0, 0.09, 0.078]} material={mat('#1A1410', {roughness: 0.5})}>
          <boxGeometry args={[0.042, 0.2, 0.012]} />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.08]} material={mat('#8A2B22', {roughness: 0.4})}>
        <cylinderGeometry args={[0.03, 0.03, 0.02, 12]} />
      </mesh>
    </group>
  );
};

export const Room: React.FC<{state?: Record<string, number | string | boolean>; time: number}> = ({state = {}, time}) => {
  const doorOpen = Number(state.doorOpen ?? 0);
  const underLight = Number(state.underLight ?? 0.55);
  const underShadow = Number(state.underShadow ?? 0);
  const bulb = Number(state.bulb ?? 1);
  const clockMinutes = Number(state.clock ?? 23 * 60 + 59);
  const flicker = 1 - 0.08 * Math.abs(Math.sin(time * 2.3) * Math.sin(time * 5.1));

  const floorTex = useMemo(() => {
    const t = woodTexture('#5B3A22', 71, 6, false);
    t.repeat.set(3, 3);
    return t;
  }, []);
  const wallTex = useMemo(() => {
    const t = plasterTexture('#7C7062', 73);
    t.repeat.set(2, 1.4);
    return t;
  }, []);

  const dust = useMemo(() => {
    const rand = mulberry32(88);
    return Array.from({length: 26}, () => ({
      p: [range(rand, -2.2, 2.2), range(rand, 0.3, 2.6), range(rand, -2.0, 2.0)] as [number, number, number],
      s: range(rand, 0.006, 0.014),
      ph: range(rand, 0, 6.28),
    }));
  }, []);

  return (
    <group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[W * 2, D * 2]} />
        <meshStandardMaterial map={floorTex} roughness={0.72} metalness={0.05} envMapIntensity={0.5} color="#9A8C7C" />
      </mesh>
      {/* ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, H, 0]} receiveShadow>
        <planeGeometry args={[W * 2, D * 2]} />
        <meshStandardMaterial map={wallTex} color="#6C6256" roughness={0.95} />
      </mesh>

      {/* back wall, with a hole for the door */}
      <group position={[0, 0, -D]}>
        {[
          {x: -(W / 2 + 0.68), w: W - 1.36, h: H},
          {x: W / 2 + 0.68, w: W - 1.36, h: H},
        ].map((p, i) => (
          <mesh key={i} geometry={box(p.w, p.h, 0.18)} position={[p.x, p.h / 2, 0]} receiveShadow>
            <meshStandardMaterial map={wallTex} roughness={0.95} color="#C6BAA8" />
          </mesh>
        ))}
        <mesh geometry={box(1.36, H - 2.34, 0.18)} position={[0, 2.34 + (H - 2.34) / 2, 0]} receiveShadow>
          <meshStandardMaterial map={wallTex} roughness={0.95} color="#C6BAA8" />
        </mesh>
      </group>

      {/* side walls */}
      <mesh geometry={box(0.16, H, D * 2)} position={[-W, H / 2, 0]} receiveShadow>
        <meshStandardMaterial map={wallTex} roughness={0.95} color="#B6AA98" />
      </mesh>
      <mesh geometry={box(0.16, H, D * 2)} position={[W, H / 2, 0]} receiveShadow>
        <meshStandardMaterial map={wallTex} roughness={0.95} color="#B6AA98" />
      </mesh>
      {/* front wall, behind camera */}
      <mesh geometry={box(W * 2, H, 0.16)} position={[0, H / 2, D]} receiveShadow>
        <meshStandardMaterial map={wallTex} roughness={0.95} color="#A89C8A" />
      </mesh>

      {/* the door, inside face */}
      <group position={[0, 0.02, -D + 0.1]}>
        <Door open={doorOpen} hinge={-1} wood="#4A2F1C" underLight={underLight} underShadow={underShadow} />
      </group>
      <pointLight position={[0, 0.12, -2.0]} color="#FFD9A0" intensity={2.4 * underLight} distance={3.4} decay={2} />
      {/* skirting */}
      <mesh geometry={box(1.5, 0.1, 0.04)} position={[0, 0.05, -D + 0.2]} material={mat('#3B322A', {roughness: 0.95})} receiveShadow />
      <mesh geometry={box(W * 2, 0.14, 0.05)} position={[0, 0.07, -D + 0.04]} material={mat('#3B322A', {roughness: 0.95})} receiveShadow />
      {/* chain lock and bolt by the door */}
      <mesh geometry={box(0.05, 0.28, 0.04)} position={[0.42, 1.35, -D + 0.14]} material={mat('#8E8A84', {metalness: 0.8, roughness: 0.35})} />
      <mesh geometry={box(0.12, 0.06, 0.05)} position={[0.42, 1.55, -D + 0.14]} material={mat('#8E8A84', {metalness: 0.8, roughness: 0.35})} />

      {/* hanging bulb */}
      <group position={[0.7, 0, -0.4]}>
        <mesh geometry={box(0.015, 0.62, 0.015)} position={[0, H - 0.31, 0]} material={mat('#141414')} />
        <mesh position={[0, H - 0.68, 0]}>
          <sphereGeometry args={[0.075, 16, 12]} />
          <meshStandardMaterial color="#FFE7C0" emissive="#FFC77A" emissiveIntensity={3.4 * bulb * flicker} toneMapped={false} />
        </mesh>
        <mesh position={[0, H - 0.6, 0]} material={mat('#2A2622', {metalness: 0.5, roughness: 0.5})}>
          <cylinderGeometry args={[0.035, 0.045, 0.1, 10]} />
        </mesh>
        {bulb > 0.01 && (
          <pointLight
            color="#FFC182"
            intensity={22 * bulb * flicker}
            distance={13}
            decay={2}
            position={[0, H - 0.7, 0]}
            castShadow={false}
          />
        )}
      </group>

      {/* window on the right wall, night outside */}
      <group position={[W - 0.1, 1.85, 0.2]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={box(1.5, 1.5, 0.1)} material={mat('#3A322A', {roughness: 0.9})} />
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[1.28, 1.28]} />
          <meshStandardMaterial color="#0E1A2A" emissive="#12213A" emissiveIntensity={0.7} roughness={0.2} metalness={0.3} />
        </mesh>
        {[-0.32, 0.32].map((x) => (
          <mesh key={x} geometry={box(0.05, 1.28, 0.04)} position={[x, 0, 0.08]} material={mat('#2E2822', {roughness: 0.8})} />
        ))}
        <mesh geometry={box(1.28, 0.05, 0.04)} position={[0, 0, 0.08]} material={mat('#2E2822', {roughness: 0.8})} />
        {/* curtain */}
        <mesh geometry={box(0.34, 1.7, 0.12)} position={[-0.82, 0, 0.12]} material={mat('#4A2A2C', {roughness: 0.95})} castShadow />
        <mesh geometry={box(0.34, 1.7, 0.12)} position={[0.82, 0, 0.12]} material={mat('#4A2A2C', {roughness: 0.95})} castShadow />
      </group>

      {/* clock on the left wall, by the door */}
      <group position={[-1.55, 1.95, -D + 0.12]} rotation={[0, 0, 0]}>
        <Clock minutes={clockMinutes} />
      </group>

      {/* coat hooks with a jacket */}
      <group position={[1.75, 0, -D + 0.14]}>
        <mesh geometry={box(0.6, 0.08, 0.06)} position={[0, 1.72, 0]} material={mat('#3A2E24', {roughness: 0.9})} />
        {[-0.2, 0, 0.2].map((x) => (
          <mesh key={x} geometry={box(0.04, 0.12, 0.1)} position={[x, 1.64, 0.05]} material={mat('#8E8A84', {metalness: 0.7, roughness: 0.4})} />
        ))}
        <mesh geometry={box(0.44, 0.86, 0.16)} position={[0, 1.2, 0.1]} material={mat('#2F3B33', {roughness: 0.95})} castShadow />
        <mesh geometry={box(0.2, 0.3, 0.16)} position={[0, 1.6, 0.1]} material={mat('#2F3B33', {roughness: 0.95})} castShadow />
      </group>

      {/* small table with a glass of tea */}
      <group position={[-1.5, 0, 0.9]}>
        <mesh geometry={box(0.7, 0.06, 0.7)} position={[0, 0.62, 0]} material={mat('#5A3E26', {roughness: 0.85})} castShadow receiveShadow />
        {[
          [-0.28, -0.28],
          [0.28, -0.28],
          [-0.28, 0.28],
          [0.28, 0.28],
        ].map(([x, z], i) => (
          <mesh key={i} geometry={box(0.06, 0.6, 0.06)} position={[x, 0.3, z]} material={mat('#4A3220', {roughness: 0.9})} castShadow />
        ))}
        <mesh position={[0.12, 0.72, 0.05]} material={mat('#C9C2B4', {roughness: 0.25, metalness: 0.1})}>
          <cylinderGeometry args={[0.05, 0.042, 0.14, 12]} />
        </mesh>
        <mesh position={[0.12, 0.665, 0.05]} material={mat('#8A4A20', {roughness: 0.3})}>
          <cylinderGeometry args={[0.04, 0.038, 0.04, 12]} />
        </mesh>
        {/* saucer */}
        <mesh position={[0.12, 0.645, 0.05]} material={mat('#D8D2C4', {roughness: 0.4})}>
          <cylinderGeometry args={[0.09, 0.08, 0.015, 16]} />
        </mesh>
      </group>

      {/* rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.008, 0.6]} receiveShadow>
        <planeGeometry args={[1.9, 1.2]} />
        <meshStandardMaterial color="#5A2E2A" roughness={0.98} />
      </mesh>
      {/* shoes by the door */}
      {[-0.18, 0.14].map((x, i) => (
        <mesh key={i} geometry={box(0.14, 0.09, 0.28)} position={[x + 0.9, 0.045, -D + 0.55]} material={mat('#1E1B19', {roughness: 0.7})} castShadow />
      ))}

      {/* dust in the bulb light */}
      {dust.map((d, i) => (
        <mesh key={i} position={[d.p[0] + Math.sin(time * 0.4 + d.ph) * 0.12, d.p[1] + Math.sin(time * 0.31 + d.ph) * 0.08, d.p[2]]}>
          <sphereGeometry args={[d.s, 6, 4]} />
          <meshBasicMaterial color="#FFD9A8" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  );
};
