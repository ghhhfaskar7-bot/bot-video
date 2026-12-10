import React, {useMemo} from 'react';
import * as THREE from 'three';
import {box, mat, mulberry32, range} from '../util';
import {plasterTexture, woodTexture} from '../textures';

/**
 * A small fair at night: a turning wheel with bulbs, striped stalls, string
 * lights and bunting. Second of the engine's ready environments.
 */

const bulb = (color: string, intensity = 4) => (
  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={intensity} toneMapped={false} />
);

const Wheel: React.FC<{time: number; position: [number, number, number]}> = ({time, position}) => {
  const spin = time * 0.16;
  const cabins = 10;
  const radius = 5.2;
  return (
    <group position={position}>
      {/* legs */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={box(0.22, 6.4, 0.22)} position={[s * 1.6, 3.0, 0]} rotation={[0, 0, s * 0.24]} material={mat('#3A3A44', {metalness: 0.4, roughness: 0.6})} castShadow />
      ))}
      <group position={[0, 6.2, 0]} rotation={[0, 0, spin]}>
        <mesh>
          <torusGeometry args={[radius, 0.1, 6, 40]} />
          <meshStandardMaterial color="#4A4A58" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh>
          <torusGeometry args={[radius * 0.55, 0.07, 6, 30]} />
          <meshStandardMaterial color="#4A4A58" metalness={0.5} roughness={0.5} />
        </mesh>
        {Array.from({length: cabins}, (_, i) => {
          const a = (i / cabins) * Math.PI * 2;
          const x = Math.cos(a) * radius;
          const y = Math.sin(a) * radius;
          return (
            <group key={i} position={[x, y, 0]} rotation={[0, 0, -spin - a]}>
              <mesh geometry={box(0.1, radius, 0.1)} position={[-x / 2, -y / 2, 0]} rotation={[0, 0, Math.atan2(-x, -y)]} material={mat('#4A4A58', {metalness: 0.5, roughness: 0.5})} />
              <mesh geometry={box(0.72, 0.6, 0.72)} position={[0, -0.42, 0]} material={mat(i % 2 ? '#C24E52' : '#3E7BB5', {roughness: 0.7})} castShadow />
              <mesh geometry={box(0.76, 0.08, 0.76)} position={[0, -0.14, 0]} material={mat('#E8E2D2', {roughness: 0.8})} />
              <mesh position={[0, 0.0, 0]}>
                <sphereGeometry args={[0.08, 8, 6]} />
                {bulb('#FFE0A8', 5)}
              </mesh>
            </group>
          );
        })}
        {Array.from({length: 22}, (_, i) => {
          const a = (i / 22) * Math.PI * 2;
          return (
            <mesh key={`b${i}`} position={[Math.cos(a) * radius, Math.sin(a) * radius, 0.06]}>
              <sphereGeometry args={[0.09, 8, 6]} />
              {bulb(i % 3 === 0 ? '#FFD27A' : i % 3 === 1 ? '#FF9BC8' : '#9BE0FF', 5)}
            </mesh>
          );
        })}
      </group>
      <pointLight position={[0, 6.2, 1.2]} color="#FFD8A8" intensity={16} distance={26} decay={2} />
    </group>
  );
};

const Stall: React.FC<{position: [number, number, number]; rotationY?: number; a: string; b: string; seed: number}> = ({
  position,
  rotationY = 0,
  a,
  b,
  seed,
}) => {
  const rand = mulberry32(seed);
  const canopy = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = b;
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 16, 0, 8, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [a, b]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={box(2.6, 1.0, 1.4)} position={[0, 0.5, 0]} material={mat('#6A4A32', {roughness: 0.9})} castShadow receiveShadow />
      <mesh geometry={box(2.7, 0.08, 1.5)} position={[0, 1.02, 0]} material={mat('#8A6A44', {roughness: 0.85})} receiveShadow />
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} geometry={box(0.1, 2.3, 0.1)} position={[x, 1.15, -0.6]} material={mat('#4A3A2A', {roughness: 0.9})} castShadow />
      ))}
      <mesh position={[0, 2.4, 0]} rotation={[-0.18, 0, 0]} castShadow>
        <boxGeometry args={[2.9, 0.06, 1.7]} />
        <meshStandardMaterial map={canopy} roughness={0.9} />
      </mesh>
      {/* goods on the counter */}
      {Array.from({length: 4}, (_, i) => (
        <mesh key={i} geometry={box(0.2, range(rand, 0.14, 0.3), 0.2)} position={[range(rand, -0.9, 0.9), 1.12, range(rand, -0.4, 0.4)]} material={mat(i % 2 ? '#D8B44A' : '#C25A4A', {roughness: 0.8})} castShadow />
      ))}
      <pointLight position={[0, 1.9, 0.5]} color="#FFC98A" intensity={4} distance={6} decay={2} />
    </group>
  );
};

export const Fair: React.FC<{state?: Record<string, number | string | boolean>; time: number}> = ({time}) => {
  const ground = useMemo(() => {
    const t = plasterTexture('#4A4640', 55);
    t.repeat.set(14, 14);
    return t;
  }, []);
  const bunting = useMemo(() => {
    const rand = mulberry32(19);
    return Array.from({length: 18}, (_, i) => ({x: -8 + i * 0.95, y: 3.1 - Math.sin((i / 17) * Math.PI) * 0.55, c: ['#E0574A', '#F2C14A', '#4A9BE0', '#8ED06A'][Math.floor(rand() * 4)]}));
  }, []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[70, 70]} />
        <meshStandardMaterial map={ground} roughness={0.95} color="#7A7468" />
      </mesh>

      <Wheel time={time} position={[0, 0, -12]} />

      <Stall position={[-5.2, 0, -4]} rotationY={0.5} a="#E8E2D2" b="#C24E52" seed={5} />
      <Stall position={[5.4, 0, -3.4]} rotationY={-0.55} a="#E8E2D2" b="#3E7BB5" seed={9} />

      {/* bunting across the ground */}
      {bunting.map((f, i) => (
        <mesh key={i} geometry={box(0.22, 0.3, 0.02)} position={[f.x, f.y, 2.2]} rotation={[0, 0, 0.1]} material={mat(f.c, {roughness: 0.9})} />
      ))}

      {/* string lights on poles */}
      {[-7.5, 7.5].map((x) => (
        <group key={x} position={[x, 0, 1]}>
          <mesh geometry={box(0.12, 4.4, 0.12)} position={[0, 2.2, 0]} material={mat('#3A3A40', {metalness: 0.4, roughness: 0.7})} castShadow />
          {Array.from({length: 9}, (_, i) => {
            const t = i / 8;
            return (
              <mesh key={i} position={[(x > 0 ? -1 : 1) * t * 7.5, 4.2 - Math.sin(t * Math.PI) * 0.7, 1]}>
                <sphereGeometry args={[0.1, 8, 6]} />
                {bulb(i % 2 ? '#FFD27A' : '#FFE9C0', 4)}
              </mesh>
            );
          })}
        </group>
      ))}

      {/* a few crates and a barrel */}
      {Array.from({length: 4}, (_, i) => {
        const rand = mulberry32(200 + i);
        const s = range(rand, 0.34, 0.5);
        return <mesh key={i} geometry={box(s, s, s)} position={[range(rand, -3.2, 3.2), s / 2, range(rand, 1.2, 3.4)]} rotation={[0, range(rand, 0, 3), 0]} material={new THREE.MeshStandardMaterial({map: woodTexture('#7A5432', 300 + i, 3, true), roughness: 0.9})} castShadow receiveShadow />;
      })}
    </group>
  );
};
