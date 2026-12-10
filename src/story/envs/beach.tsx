import React, {useMemo} from 'react';
import * as THREE from 'three';
import {box, mat, mulberry32, range} from '../util';
import {sandTexture, woodTexture} from '../textures';

/**
 * The shore: sand, a slow sea, palms, an umbrella, a wooden pier. Day or golden
 * hour. Kept as one of the engine's ready environments so a story can cut from
 * the alley to the sea without new geometry.
 */

const Sea: React.FC<{time: number}> = ({time}) => {
  const uniforms = useMemo(() => ({uTime: {value: 0}}), []);
  uniforms.uTime.value = time;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, -26]}>
      <planeGeometry args={[140, 90, 1, 1]} />
      <shaderMaterial
        transparent={false}
        uniforms={uniforms}
        vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={`
          uniform float uTime; varying vec2 vUv;
          void main(){
            float d = vUv.y;
            vec3 deep = vec3(0.035, 0.16, 0.24);
            vec3 shallow = vec3(0.10, 0.44, 0.50);
            vec3 c = mix(shallow, deep, smoothstep(0.0, 0.55, d));
            float w = sin(vUv.x * 120.0 + uTime * 1.6) * 0.5 + 0.5;
            float w2 = sin(vUv.x * 60.0 - uTime * 1.1 + vUv.y * 30.0) * 0.5 + 0.5;
            float sparkle = pow(w * w2, 8.0);
            c += vec3(1.0, 0.93, 0.82) * sparkle * 0.55;
            float foam = smoothstep(0.045, 0.0, abs(vUv.y - 0.02 - sin(uTime * 0.7 + vUv.x * 20.0) * 0.01));
            c = mix(c, vec3(0.92, 0.95, 0.95), foam * 0.7);
            gl_FragColor = vec4(c, 1.0);
          }`}
      />
    </mesh>
  );
};

const Palm: React.FC<{position: [number, number, number]; scale?: number; seed: number}> = ({position, scale = 1, seed}) => {
  const rand = mulberry32(seed);
  const lean = range(rand, -0.12, 0.12);
  const segments = 7;
  return (
    <group position={position} scale={scale}>
      {Array.from({length: segments}, (_, i) => (
        <mesh
          key={i}
          geometry={box(0.22 - i * 0.012, 0.42, 0.22 - i * 0.012)}
          position={[Math.sin(i * 0.4) * lean * i * 0.6, 0.21 + i * 0.4, 0]}
          material={mat(i % 2 ? '#6B4A2E' : '#5C3F27', {roughness: 0.95})}
          castShadow
        />
      ))}
      <group position={[Math.sin(6 * 0.4) * lean * 3, 0.42 + segments * 0.4, 0]}>
        {Array.from({length: 7}, (_, i) => {
          const a = (i / 7) * Math.PI * 2;
          return (
            <mesh
              key={i}
              geometry={box(1.5, 0.06, 0.4)}
              position={[Math.cos(a) * 0.7, -0.1 - Math.abs(Math.sin(a)) * 0.1, Math.sin(a) * 0.7]}
              rotation={[0, -a, -0.22]}
              material={mat(i % 2 ? '#2E6B32' : '#37803B', {roughness: 0.9})}
              castShadow
            />
          );
        })}
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={box(0.16, 0.16, 0.16)} position={[Math.cos(i) * 0.12, -0.16, Math.sin(i) * 0.12]} material={mat('#4A3218', {roughness: 0.9})} castShadow />
        ))}
      </group>
    </group>
  );
};

const stripedTexture = (a: string, b: string) => {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = b;
  for (let i = 0; i < 8; i++) ctx.fillRect(i * 16, 0, 8, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

export const Beach: React.FC<{state?: Record<string, number | string | boolean>; time: number}> = ({time}) => {
  const sand = useMemo(() => {
    const t = sandTexture('#D8C08C', 91);
    t.repeat.set(10, 10);
    return t;
  }, []);
  const planks = useMemo(() => woodTexture('#8A6A44', 93, 4, false), []);
  const umbrellaTex = useMemo(() => stripedTexture('#F2EDE4', '#E0574A'), []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[140, 60]} />
        <meshStandardMaterial map={sand} roughness={0.95} color="#EAD8AE" />
      </mesh>
      <Sea time={time} />

      {/* pier */}
      <group position={[3.2, 0, -8]}>
        {Array.from({length: 14}, (_, i) => (
          <mesh key={i} geometry={box(1.6, 0.08, 0.44)} position={[0, 0.36, -i * 0.48]} material={new THREE.MeshStandardMaterial({map: planks, roughness: 0.9})} castShadow receiveShadow />
        ))}
        {Array.from({length: 5}, (_, i) => (
          <mesh key={i} geometry={box(0.14, 1.1, 0.14)} position={[0.6, 0.1, -i * 1.6]} material={mat('#6A4E30', {roughness: 0.95})} castShadow />
        ))}
      </group>

      {/* palms */}
      <Palm position={[-4.4, 0, -1.5]} scale={1.05} seed={3} />
      <Palm position={[-6.2, 0, 1.6]} scale={0.9} seed={7} />
      <Palm position={[5.6, 0, -2.2]} scale={1.15} seed={11} />

      {/* umbrella and a towel */}
      <group position={[-2.2, 0, 2.2]}>
        <mesh geometry={box(0.07, 1.9, 0.07)} position={[0, 0.95, 0]} material={mat('#D8D2C4', {roughness: 0.7})} castShadow />
        <mesh position={[0, 1.92, 0]} castShadow>
          <coneGeometry args={[1.35, 0.55, 10, 1, true]} />
          <meshStandardMaterial map={umbrellaTex} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0.2]} position={[0.9, 0.01, 0.3]} receiveShadow>
          <planeGeometry args={[1.2, 0.7]} />
          <meshStandardMaterial color="#E4B84A" roughness={0.95} />
        </mesh>
      </group>

      {/* distant island */}
      <mesh geometry={box(16, 3.2, 10)} position={[-16, 0.6, -46]} material={mat('#3C5C46', {roughness: 1})} />
      <mesh geometry={box(9, 1.8, 7)} position={[18, 0.2, -50]} material={mat('#3A5A44', {roughness: 1})} />

      {/* rocks */}
      {Array.from({length: 5}, (_, i) => {
        const rand = mulberry32(40 + i);
        const s = range(rand, 0.3, 0.8);
        return <mesh key={i} geometry={box(s, s * 0.7, s)} position={[range(rand, -7, 7), s * 0.3, range(rand, -6.5, -4.5)]} rotation={[0, range(rand, 0, 3), 0]} material={mat('#6E6A62', {roughness: 1})} castShadow receiveShadow />;
      })}
    </group>
  );
};
