import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {asTexture, makeCanvas, mulberry32, range} from './util';
import type {Mood} from './types';

/**
 * One lighting rig per mood. Each rig is a key light that casts shadows, a fill
 * on the camera side so the shadow side is blue rather than black, a rim to
 * separate the actors from the background, fog for depth, and a sky dome.
 *
 * The env map is a tiny painted gradient run through PMREM: it is what stops
 * Standard materials reading as flat cardboard.
 */

export type MoodSpec = {
  skyTop: string;
  skyHorizon: string;
  fog: string;
  fogDensity: number;
  /** key light */
  key: {color: string; intensity: number; position: [number, number, number]; shadow: number};
  fill: {color: string; intensity: number; position: [number, number, number]};
  rim: {color: string; intensity: number; position: [number, number, number]};
  ambient: {color: string; intensity: number};
  /** how much of the sky lands on the surfaces */
  envIntensity: number;
  stars?: number;
  moon?: {position: [number, number, number]; size: number; color: string} | null;
  sun?: {position: [number, number, number]; size: number; color: string} | null;
};

export const MOODS: Record<Mood, MoodSpec> = {
  night: {
    skyTop: '#04060C',
    skyHorizon: '#101A2B',
    fog: '#080C14',
    fogDensity: 0.028,
    key: {color: '#9CC0EE', intensity: 1.15, position: [-7, 12, -6], shadow: 1024},
    fill: {color: '#2E4260', intensity: 0.95, position: [6, 4, 9]},
    rim: {color: '#7FA2D8', intensity: 0.7, position: [3, 6, -10]},
    ambient: {color: '#1A2436', intensity: 1.5},
    envIntensity: 0.35,
    stars: 220,
    moon: {position: [13, 17, -26], size: 1.6, color: '#DCE6F5'},
    sun: null,
  },
  lamplight: {
    skyTop: '#07070A',
    skyHorizon: '#14100E',
    fog: '#0A0908',
    fogDensity: 0.02,
    key: {color: '#FFB570', intensity: 1.5, position: [2.2, 2.4, 1.2], shadow: 1024},
    fill: {color: '#3A3748', intensity: 0.7, position: [-3, 2, 4]},
    rim: {color: '#8A97B8', intensity: 0.8, position: [-2, 3, -6]},
    ambient: {color: '#241E18', intensity: 1.9},
    envIntensity: 0.25,
    stars: 0,
    moon: null,
    sun: null,
  },
  dusk: {
    skyTop: '#1A2340',
    skyHorizon: '#E08A5A',
    fog: '#2A2A38',
    fogDensity: 0.022,
    key: {color: '#FFB07A', intensity: 1.15, position: [-8, 5, -12], shadow: 1024},
    fill: {color: '#3B4A6B', intensity: 0.45, position: [6, 3, 8]},
    rim: {color: '#FFD0A0', intensity: 0.4, position: [-2, 4, -8]},
    ambient: {color: '#242838', intensity: 1},
    envIntensity: 0.5,
    stars: 40,
    moon: null,
    sun: {position: [-10, 3.4, -22], size: 2.4, color: '#FFC48A'},
  },
  day: {
    skyTop: '#2E7BC4',
    skyHorizon: '#BFE3F5',
    fog: '#C9E2F0',
    fogDensity: 0.014,
    key: {color: '#FFF3DC', intensity: 1.9, position: [-6, 14, 6], shadow: 1024},
    fill: {color: '#9DC4E8', intensity: 0.55, position: [7, 4, 8]},
    rim: {color: '#FFFFFF', intensity: 0.35, position: [0, 8, -12]},
    ambient: {color: '#8FB4D8', intensity: 1.1},
    envIntensity: 0.75,
    stars: 0,
    moon: null,
    sun: {position: [-14, 16, -18], size: 2.2, color: '#FFF6E0'},
  },
  goldenhour: {
    skyTop: '#2B5E96',
    skyHorizon: '#FFD3A0',
    fog: '#E7C79E',
    fogDensity: 0.016,
    key: {color: '#FFD09A', intensity: 1.7, position: [-10, 7, -10], shadow: 1024},
    fill: {color: '#7FA8D8', intensity: 0.5, position: [8, 4, 8]},
    rim: {color: '#FFE6C0', intensity: 0.5, position: [-4, 5, -10]},
    ambient: {color: '#6E7A90', intensity: 1.05},
    envIntensity: 0.7,
    stars: 0,
    moon: null,
    sun: {position: [-12, 5, -20], size: 2.6, color: '#FFD9A6'},
  },
  fairnight: {
    skyTop: '#060614',
    skyHorizon: '#1C1330',
    fog: '#0C0A18',
    fogDensity: 0.024,
    key: {color: '#B9A6FF', intensity: 0.6, position: [-6, 11, -8], shadow: 1024},
    fill: {color: '#3A2E58', intensity: 0.5, position: [7, 4, 9]},
    rim: {color: '#FF9BC8', intensity: 0.45, position: [2, 5, -11]},
    ambient: {color: '#1B1430', intensity: 1},
    envIntensity: 0.4,
    stars: 180,
    moon: {position: [8, 15, -20], size: 1.3, color: '#E6DCFF'},
    sun: null,
  },
};

/** The sky: a gradient dome, a disc for the moon or sun, and stars at night. */
const SkyDome: React.FC<{mood: MoodSpec}> = ({mood}) => {
  const uniforms = useMemo(
    () => ({
      top: {value: new THREE.Color(mood.skyTop)},
      bottom: {value: new THREE.Color(mood.skyHorizon)},
    }),
    [mood.skyTop, mood.skyHorizon],
  );

  const stars = useMemo(() => {
    if (!mood.stars) return null;
    const rand = mulberry32(99);
    const positions: number[] = [];
    for (let i = 0; i < mood.stars; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(range(rand, 0.05, 0.95));
      const r = 90;
      positions.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) * 0.9 + 6,
        r * Math.sin(phi) * Math.sin(theta),
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }, [mood.stars]);

  return (
    <group>
      <mesh>
        <sphereGeometry args={[120, 32, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={uniforms}
          vertexShader={`varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
          fragmentShader={`
            uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
            void main(){
              float h = clamp(normalize(vP).y * 1.15 + 0.06, 0.0, 1.0);
              vec3 c = mix(bottom, top, pow(h, 0.75));
              gl_FragColor = vec4(c, 1.0);
            }`}
        />
      </mesh>
      {stars && (
        <points geometry={stars}>
          <pointsMaterial color="#DCE6FF" size={0.34} sizeAttenuation transparent opacity={0.75} />
        </points>
      )}
      {mood.moon && (
        <mesh position={mood.moon.position}>
          <sphereGeometry args={[mood.moon.size, 24, 24]} />
          <meshBasicMaterial color={mood.moon.color} />
        </mesh>
      )}
      {mood.sun && (
        <mesh position={mood.sun.position}>
          <sphereGeometry args={[mood.sun.size, 24, 24]} />
          <meshBasicMaterial color={mood.sun.color} />
        </mesh>
      )}
    </group>
  );
};

/** The environment map: a painted gradient, run through PMREM once. */
const EnvMap: React.FC<{mood: MoodSpec}> = ({mood}) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const tex = useMemo(() => {
    const {canvas, ctx} = makeCanvas(64, 32);
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, mood.skyTop);
    g.addColorStop(0.5, mood.skyHorizon);
    g.addColorStop(0.58, mood.fog);
    g.addColorStop(1, '#0A0A0C');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 32);
    // a warm blob where the key light is, so wet surfaces catch a highlight
    const rg = ctx.createRadialGradient(48, 10, 0, 48, 10, 12);
    rg.addColorStop(0, mood.key.color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 64, 32);
    const equirect = asTexture(canvas);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const target = pmrem.fromEquirectangular(equirect);
    pmrem.dispose();
    equirect.dispose();
    return target.texture;
  }, [gl, mood]);

  scene.environment = tex;
  return null;
};

export const Rig: React.FC<{mood: Mood; envIntensity?: number}> = ({mood, envIntensity}) => {
  const spec = MOODS[mood];
  const scene = useThree((s) => s.scene);
  scene.fog = useMemo(() => new THREE.FogExp2(new THREE.Color(spec.fog).getHex(), spec.fogDensity), [spec]);
  scene.background = useMemo(() => new THREE.Color(spec.skyHorizon), [spec.skyHorizon]);
  const gl = useThree((s) => s.gl);
  gl.toneMappingExposure = mood === 'night' || mood === 'fairnight' ? 1.45 : mood === 'lamplight' ? 1.3 : 1.05;

  return (
    <group>
      <EnvMap mood={spec} />
      <SkyDome mood={spec} />
      <ambientLight color={spec.ambient.color} intensity={spec.ambient.intensity} />
      <hemisphereLight
        color={spec.skyHorizon}
        groundColor={spec.fog}
        intensity={0.35}
      />
      <directionalLight
        color={spec.key.color}
        intensity={spec.key.intensity}
        position={spec.key.position}
        castShadow
        shadow-mapSize-width={spec.key.shadow}
        shadow-mapSize-height={spec.key.shadow}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={0.5}
        shadow-camera-far={60}
        shadow-bias={-0.0012}
        shadow-normalBias={0.02}
      />
      <directionalLight color={spec.fill.color} intensity={spec.fill.intensity} position={spec.fill.position} />
      <directionalLight color={spec.rim.color} intensity={spec.rim.intensity} position={spec.rim.position} />
    </group>
  );
};
