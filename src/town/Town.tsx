import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {loadFont} from '@remotion/google-fonts/Cairo';
import {AVATARS, buildTown} from './layout';
import {BuildingMesh, CarMesh, CloudMesh, LampMesh, PropMesh, SunDisc, TreeMesh} from './blocks';
import {Avatar} from './avatars';
import {makeEnvironment, makePavingTexture, makeRoadTexture} from './textures';
import {Post} from './post';
import {budgetFor, type TownQuality} from './quality';

const {fontFamily: cairo} = loadFont('normal', {weights: ['400', '800'], subsets: ['latin']});

const TOTAL_SECONDS = 7;

/** Where the sun is. The key light sits on this line, so shadows agree with it. */
const SUN = new THREE.Vector3(-9, 13.5, -58);
const SUN_DIR = SUN.clone().normalize();

/**
 * Camera move: a push-in with a slight drift, derived from the frame number
 * alone. Remotion draws frames out of order and in parallel, so nothing may
 * depend on the previous frame.
 */
const cameraAt = (frame: number, total: number) => {
  const t = total <= 1 ? 0 : frame / (total - 1);
  const ease = Easing.inOut(Easing.cubic)(t);
  return {
    position: [
      Math.sin(t * Math.PI) * 0.8 - 0.2,
      1.95 - 0.35 * ease,
      13.9 - 2.7 * ease,
    ] as [number, number, number],
    target: [0.1 - 0.15 * ease, 3.4 + 0.2 * ease, -12] as [number, number, number],
  };
};

const CameraRig: React.FC<{frame: number; total: number}> = ({frame, total}) => {
  const camera = useThree((state) => state.camera);
  const {position, target} = cameraAt(frame, total);
  camera.position.set(position[0], position[1], position[2]);
  camera.lookAt(target[0], target[1], target[2]);
  camera.updateMatrixWorld();
  return null;
};

/** The sky: a gradient dome, tone mapped the same way the geometry is. */
const SkyDome: React.FC = () => {
  const uniforms = useMemo(
    () => ({
      uTop: {value: new THREE.Color('#1C2452')},
      uMid: {value: new THREE.Color('#7A4E72')},
      uHorizon: {value: new THREE.Color('#FF9455')},
      uGround: {value: new THREE.Color('#6A5A44')},
      uSunDir: {value: SUN_DIR.clone()},
      uSunColor: {value: new THREE.Color('#FFD9A6')},
    }),
    [],
  );

  return (
    <mesh scale={[150, 150, 150]} renderOrder={-100} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 uTop;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uGround;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          varying vec3 vDir;

          vec3 aces(vec3 x) {
            return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
          }

          void main() {
            vec3 dir = normalize(vDir);
            float h = dir.y;
            vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.26, h));
            col = mix(col, uTop, smoothstep(0.16, 0.85, h));
            col = mix(uGround, col, smoothstep(-0.05, 0.015, h));

            // haze thickens towards the horizon
            float d = max(dot(dir, uSunDir), 0.0);
            col += uSunColor * pow(d, 12.0) * 0.09;
            col += uSunColor * pow(d, 70.0) * 0.28;
            col += uSunColor * pow(d, 700.0) * 1.0;

            gl_FragColor = vec4(aces(col), 1.0);
          }
        `}
      />
    </mesh>
  );
};

/** Environment map: the sky bounce that keeps Standard materials from going flat. */
const Environment: React.FC = () => {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const tex = useMemo(() => makeEnvironment(gl), [gl]);
  scene.environment = tex;
  scene.environmentIntensity = 0.22;
  return null;
};

const TownWorld: React.FC<{frame: number; total: number; quality?: TownQuality}> = ({
  frame,
  total,
  quality,
}) => {
  const town = useMemo(() => buildTown(), []);
  const budget = budgetFor(quality);
  const {palette} = town;

  const road = useMemo(() => makeRoadTexture(), []);
  const paving = useMemo(() => makePavingTexture(), []);
  road.repeat.set(1, 46);
  paving.repeat.set(1.4, 62);

  const t = total <= 1 ? 0 : frame / (total - 1);
  const seconds = frame / 30;

  const walkSpan = 170;
  const sidewalkX = (3.16 + town.walkOuter) / 2;
  const sidewalkW = town.walkOuter - 3.16;

  return (
    <>
      <color attach="background" args={[palette.sky]} />
      <fog attach="fog" args={[palette.fog, 50, 190]} />
      <SkyDome />
      <Environment />

      {/* The sunset. One shadow-casting key, two fills, and a cool ambient so
          the shaded sides are blue rather than black. */}
      <directionalLight
        castShadow
        position={[SUN.x, SUN.y, SUN.z]}
        intensity={4.2}
        color="#FFC082"
        shadow-mapSize-width={budget.shadowMapSize}
        shadow-mapSize-height={budget.shadowMapSize}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-camera-near={1}
        shadow-camera-far={150}
        shadow-bias={-0.0007}
        shadow-normalBias={0.035}
        shadow-radius={2.5}
      />
      <directionalLight position={[16, 9, 18]} intensity={0.35} color="#9FBEE8" />
      <directionalLight position={[-12, 3.2, 16]} intensity={0.25} color="#FFAE7A" />
      <ambientLight intensity={0.1} color="#6D7CA8" />
      <hemisphereLight args={['#FFC896', '#4E4A38', 0.22]} />

      <SunDisc x={SUN.x} y={SUN.y} z={SUN.z} size={11} />

      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -20]} receiveShadow>
        <planeGeometry args={[260, 260]} />
        <meshStandardMaterial color={palette.ground} roughness={1} envMapIntensity={0.35} />
      </mesh>

      {/* road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -20]} receiveShadow>
        <planeGeometry args={[town.roadHalf * 2, walkSpan]} />
        <meshStandardMaterial
          map={road}
          color="#767A88"
          roughness={0.92}
          metalness={0}
          envMapIntensity={0.3}
        />
      </mesh>

      {/* lane dashes */}
      {town.dashes.map((z, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, z]} receiveShadow>
          <planeGeometry args={[0.14, 1.7]} />
          <meshStandardMaterial color={palette.line} roughness={0.8} />
        </mesh>
      ))}

      {/* sidewalks + kerbs */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[side * sidewalkX, 0.075, -20]}
            receiveShadow
            castShadow
          >
            <boxGeometry args={[sidewalkW, 0.15, walkSpan]} />
            <meshStandardMaterial
              map={paving}
              roughness={0.9}
              metalness={0}
              envMapIntensity={0.35}
            />
          </mesh>
          <mesh position={[side * (3.16 - 0.06), 0.085, -20]} receiveShadow>
            <boxGeometry args={[0.13, 0.17, walkSpan]} />
            <meshStandardMaterial color={palette.kerb} roughness={0.85} />
          </mesh>
        </group>
      ))}

      {town.buildings.map((b) => (
        <BuildingMesh key={b.id} b={b} />
      ))}
      {town.trees.map((tr) => (
        <TreeMesh key={tr.id} t={tr} />
      ))}
      {town.cars.map((c) => (
        <CarMesh
          key={c.id}
          c={c.moving ? {...c, z: c.z + Math.min(9, t * 9)} : c}
        />
      ))}
      {town.lamps.map((l) => (
        <LampMesh key={l.id} l={l} />
      ))}
      {town.props.map((p) => (
        <PropMesh key={p.id} p={p} cast={budget.propShadows} />
      ))}
      {town.clouds.map((c) => (
        <CloudMesh key={c.id} c={c} offset={t * 3.0 * c.drift} />
      ))}

      {AVATARS.map((spec) => (
        <Avatar key={spec.id} spec={spec} seconds={seconds} progress={t} />
      ))}
    </>
  );
};

/**
 * The post chain mounts its composer in an effect, which runs after Remotion's
 * own frame advance. Without this nudge the very first advance renders with no
 * composer and a still comes out blank.
 */
const RenderKick: React.FC = () => {
  const advance = useThree((state) => state.advance);
  const frame = useCurrentFrame();
  useEffect(() => {
    advance(performance.now());
  }, [advance, frame]);
  return null;
};

const TownInner: React.FC<{
  frame: number;
  total: number;
  focus: number;
  quality?: TownQuality;
}> = ({frame, total, focus, quality}) => (
  <>
    <CameraRig frame={frame} total={total} />
    <TownWorld frame={frame} total={total} quality={quality} />
    <Post focusDistance={focus} quality={quality} />
    <RenderKick />
  </>
);

/**
 * One-shot report of the WebGL backend this page got. On GitHub Actions this
 * should say SwiftShader, which is the evidence that the 3D really ran on the
 * runner's CPU instead of a GPU.
 */
if (typeof document !== 'undefined') {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    console.warn(
      '[town] webgl',
      gl.getParameter(gl.VERSION),
      '|',
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
  } else {
    console.warn('[town] webgl unavailable in this browser');
  }
}

export const Town: React.FC<{quality?: TownQuality}> = ({quality = 'fast'}) => {
  const frame = useCurrentFrame();
  const {width, height, durationInFrames} = useVideoConfig();
  const t = durationInFrames <= 1 ? 0 : frame / (durationInFrames - 1);

  const fadeIn = interpolate(frame, [4, 26], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const rise = interpolate(frame, [4, 30], [26, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  // focus tracks the hero as it walks toward the camera, so the town behind
  // stays soft the whole way in
  const camera = cameraAt(frame, durationInFrames);
  const heroZ = -12.6 + 10.4 * t;
  const focus = Math.hypot(camera.position[2] - heroZ, camera.position[1] - 1.0);

  return (
    <AbsoluteFill style={{backgroundColor: '#F4C08C'}}>
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1}
        shadows="soft"
        camera={{position: [0, 1.95, 13.9], fov: 50, near: 0.1, far: 260}}
        gl={{antialias: false, alpha: false, powerPreference: 'default'}}
        onCreated={({gl}) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.92;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
        style={{position: 'absolute', inset: 0}}
      >
        <TownInner frame={frame} total={durationInFrames} focus={focus} quality={quality} />
      </ThreeCanvas>

      {/* title */}
      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <div
          style={{
            position: 'absolute',
            left: 84,
            bottom: 132,
            opacity: fadeIn,
            transform: `translateY(${rise}px)`,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 26,
          }}
        >
          <div
            style={{
              width: 7,
              height: 132,
              background: '#F4C24E',
              borderRadius: 4,
              boxShadow: '0 0 28px rgba(244,194,78,0.55)',
            }}
          />
          <div>
            <div
              style={{
                fontFamily: cairo,
                fontWeight: 800,
                fontSize: 96,
                lineHeight: 0.96,
                letterSpacing: 1,
                color: '#FFF6E6',
                textShadow: '0 6px 30px rgba(30,16,6,0.72), 0 2px 6px rgba(30,16,6,0.5)',
                textTransform: 'uppercase',
              }}
            >
              In this
              <br />
              town
            </div>
            <div
              style={{
                fontFamily: cairo,
                fontWeight: 400,
                fontSize: 29,
                letterSpacing: 7,
                marginTop: 18,
                color: 'rgba(255,246,230,0.86)',
                textShadow: '0 3px 20px rgba(30,16,6,0.7)',
                textTransform: 'uppercase',
              }}
            >
              built in code
            </div>
          </div>
        </div>
      </AbsoluteFill>

      {/* grade: vignette, warm lift at the horizon, cool shadows, a touch of grain */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 42%, rgba(24,14,20,0.34) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: 'linear-gradient(to top, rgba(20,12,10,0.44) 0%, rgba(20,12,10,0) 26%)',
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background:
            'linear-gradient(to bottom, rgba(38,44,92,0.16) 0%, rgba(38,44,92,0) 38%, rgba(255,150,86,0.06) 100%)',
          mixBlendMode: 'soft-light',
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          backgroundImage: 'url(/img/grain.png)',
          backgroundSize: '512px 512px',
          opacity: 0.055,
          mixBlendMode: 'overlay',
        }}
      />
    </AbsoluteFill>
  );
};
