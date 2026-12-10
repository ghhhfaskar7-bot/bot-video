import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {loadFont} from '@remotion/google-fonts/Cairo';
import {buildTown} from './layout';
import {
  BlockPerson,
  BuildingMesh,
  CarMesh,
  CloudMesh,
  ContactShadow,
  LampMesh,
  SunGlow,
  TreeMesh,
} from './blocks';

const {fontFamily: cairo} = loadFont('normal', {weights: ['400', '800'], subsets: ['latin']});

/**
 * Camera move. Derived from the frame number alone: the renderer draws frames
 * out of order and in parallel, so nothing may depend on the previous frame.
 */
const cameraAt = (frame: number, total: number) => {
  const t = total <= 1 ? 0 : frame / (total - 1);
  const ease = Easing.inOut(Easing.cubic)(t);
  return {
    position: [
      Math.sin(t * Math.PI) * 1.1 - 0.3,
      2.35 - 0.45 * ease,
      14.2 - 2.6 * ease,
    ] as [number, number, number],
    target: [0.2 - 0.2 * ease, 3.1 + 0.2 * ease, -12] as [number, number, number],
  };
};

const CameraRig: React.FC<{frame: number; total: number}> = ({frame, total}) => {
  const camera = useThree((state) => state.camera);
  const {position, target} = cameraAt(frame, total);
  camera.position.set(position[0], position[1], position[2]);
  camera.lookAt(target[0], target[1], target[2]);
  return null;
};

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

const TownWorld: React.FC<{frame: number; total: number}> = ({frame, total}) => {
  const town = useMemo(() => buildTown(), []);
  const {palette} = town;

  const t = total <= 1 ? 0 : frame / (total - 1);
  const walkZ = interpolate(t, [0, 1], [-11, -1.6]);
  const walkX = 0.55 + Math.sin(t * Math.PI * 2) * 0.22;
  const phase = t * Math.PI * 2 * 5.5;

  return (
    <>
      <color attach="background" args={[palette.sky]} />
      <fog attach="fog" args={[palette.fog, 26, 78]} />

      {/* low sun at the end of the street, drawn without fog so it stays bright */}
      <SunGlow x={-1.2} y={5.4} z={-52} size={34} />

      <ambientLight intensity={0.55} color="#FFE7CC" />
      <hemisphereLight args={['#FFD2A0', '#6E7A52', 0.55]} />
      <directionalLight position={[-9, 13, 9]} intensity={1.45} color="#FFE0B0" />
      <directionalLight position={[7, 6, -11]} intensity={0.35} color="#A8C0E0" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -20]}>
        <planeGeometry args={[220, 220]} />
        <meshLambertMaterial color={palette.ground} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -20]}>
        <planeGeometry args={[5.8, 160]} />
        <meshLambertMaterial color={palette.road} />
      </mesh>

      {town.dashes.map((z, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, z]}>
          <planeGeometry args={[0.13, 1.6]} />
          <meshLambertMaterial color={palette.line} />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 3.4, 0.07, -20]}>
          <boxGeometry args={[1.1, 0.14, 160]} />
          <meshLambertMaterial color={palette.sidewalk} />
        </mesh>
      ))}

      {town.buildings.map((b) => (
        <BuildingMesh key={b.id} b={b} />
      ))}
      {town.trees.map((tr) => (
        <TreeMesh key={tr.id} t={tr} />
      ))}
      {town.cars.map((c) => (
        <CarMesh key={c.id} c={c} />
      ))}
      {town.lamps.map((l) => (
        <LampMesh key={l.id} l={l} />
      ))}
      {town.clouds.map((c) => (
        <CloudMesh key={c.id} c={c} offset={t * 3.2 * c.drift} />
      ))}

      <BlockPerson x={walkX} z={walkZ} phase={phase} />
      <ContactShadow x={walkX} z={walkZ} radius={0.8} opacity={0.5} />
    </>
  );
};

export const Town: React.FC = () => {
  const frame = useCurrentFrame();
  const {width, height, durationInFrames} = useVideoConfig();
  const fadeIn = interpolate(frame, [0, 18], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{backgroundColor: '#F4C08C'}}>
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1}
        camera={{position: [0, 4.5, 13.6], fov: 52, near: 0.1, far: 200}}
        gl={{antialias: false, alpha: false, powerPreference: 'default'}}
        style={{position: 'absolute', inset: 0}}
      >
        <CameraRig frame={frame} total={durationInFrames} />
        <TownWorld frame={frame} total={durationInFrames} />
      </ThreeCanvas>

      <AbsoluteFill style={{pointerEvents: 'none'}}>
        <div
          style={{
            position: 'absolute',
            left: 84,
            bottom: 132,
            opacity: fadeIn,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 26,
          }}
        >
          <div style={{width: 6, height: 118, background: '#2A2320', borderRadius: 3}} />
          <div>
            <div
              style={{
                fontFamily: cairo,
                fontWeight: 800,
                fontSize: 92,
                lineHeight: 0.98,
                letterSpacing: 2,
                color: '#FFF6E6',
                textShadow: '0 4px 24px rgba(40,24,10,0.55)',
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
                fontSize: 30,
                letterSpacing: 6,
                marginTop: 16,
                color: 'rgba(255,246,230,0.82)',
                textShadow: '0 3px 18px rgba(40,24,10,0.5)',
                textTransform: 'uppercase',
              }}
            >
              built in code
            </div>
          </div>
        </div>
      </AbsoluteFill>

      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 50% 42%, rgba(0,0,0,0) 45%, rgba(30,20,12,0.30) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: 'linear-gradient(to top, rgba(24,14,8,0.46) 0%, rgba(24,14,8,0) 24%)',
        }}
      />
    </AbsoluteFill>
  );
};
