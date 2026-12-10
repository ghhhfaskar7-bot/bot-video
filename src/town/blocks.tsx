import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mulberry32} from './rng';
import {makeFacadeTextures, makeGlowTexture, makeStripeTexture} from './textures';
import type {Building, Car, Cloud, Lamp, Prop, Tree} from './layout';

/**
 * The meshes of the town. Everything casts a real shadow: the sun is a
 * shadow-casting directional light, so these only need castShadow /
 * receiveShadow flags and the light does the rest.
 */

const ROUGH = 0.82;

/** Shared geometry so the renderer does not upload a box per prop. */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 12);
const ICO = new THREE.IcosahedronGeometry(1, 1);

const useRounded = (w: number, h: number, d: number, radius: number, segments = 2) =>
  useMemo(() => new RoundedBoxGeometry(w, h, d, segments, radius), [w, h, d, radius, segments]);

export const BuildingMesh: React.FC<{b: Building}> = ({b}) => {
  const front = useMemo(
    () =>
      makeFacadeTextures({
        cols: b.cols,
        floors: b.floors,
        base: b.base,
        trim: b.trim,
        seed: b.seed,
        litChance: b.litChance,
        storefront: b.row === 0,
        sign: b.sign,
        style: b.style,
      }),
    [b],
  );

  const sideTex = useMemo(
    () =>
      makeFacadeTextures({
        cols: b.colsSide,
        floors: b.floors,
        base: b.base,
        trim: b.trim,
        seed: b.seed + 77,
        litChance: b.litChance * 0.8,
        storefront: false,
        sign: b.sign,
        style: b.style,
      }),
    [b],
  );

  const mats = useMemo(() => {
    const facade = new THREE.MeshStandardMaterial({
      map: front.map,
      emissiveMap: front.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.15,
      roughness: ROUGH,
      metalness: 0,
      envMapIntensity: 0.45,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex.map,
      emissiveMap: sideTex.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.15,
      roughness: ROUGH,
      metalness: 0,
      envMapIntensity: 0.45,
    });
    const roof = new THREE.MeshStandardMaterial({
      color: b.roof,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.3,
    });
    const base = new THREE.MeshStandardMaterial({
      color: '#4C4740',
      roughness: 0.95,
      envMapIntensity: 0.2,
    });
    // BoxGeometry group order: +x, -x, +y, -y, +z, -z
    return [facade, facade, roof, base, sideMat, sideMat];
  }, [b.roof, front, sideTex]);

  const stripeTex = useMemo(
    () => (b.awning ? makeStripeTexture(b.awning.color, b.awning.stripe) : null),
    [b.awning],
  );

  const faceX = b.x - b.side * (b.depth / 2);

  return (
    <group>
      <mesh position={[b.x, b.height / 2, b.z]} material={mats} castShadow receiveShadow>
        <boxGeometry args={[b.depth, b.height, b.frontage]} />
      </mesh>

      {/* parapet: a thin lip round the roof, which reads as a real roof edge */}
      {b.parapet && (
        <group position={[b.x, b.height, b.z]}>
          <mesh castShadow receiveShadow position={[0, 0.13, b.frontage / 2 - 0.06]}>
            <boxGeometry args={[b.depth, 0.26, 0.12]} />
            <meshStandardMaterial color={b.roof} roughness={0.9} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.13, -b.frontage / 2 + 0.06]}>
            <boxGeometry args={[b.depth, 0.26, 0.12]} />
            <meshStandardMaterial color={b.roof} roughness={0.9} />
          </mesh>
          <mesh castShadow receiveShadow position={[b.depth / 2 - 0.06, 0.13, 0]}>
            <boxGeometry args={[0.12, 0.26, b.frontage]} />
            <meshStandardMaterial color={b.roof} roughness={0.9} />
          </mesh>
          <mesh castShadow receiveShadow position={[-b.depth / 2 + 0.06, 0.13, 0]}>
            <boxGeometry args={[0.12, 0.26, b.frontage]} />
            <meshStandardMaterial color={b.roof} roughness={0.9} />
          </mesh>
        </group>
      )}

      {/* rooftop clutter */}
      {b.details.map((d, i) => {
        const y = b.height + d.h / 2;
        const px = b.x + d.x;
        const pz = b.z + d.z;
        if (d.kind === 'tank') {
          return (
            <group key={i} position={[px, b.height, pz]}>
              <mesh castShadow position={[0, d.h / 2 + 0.12, 0]} scale={[d.w / 2, d.h, d.d / 2]}>
                <cylinderGeometry args={[1, 1, 1, 12]} />
                <meshStandardMaterial color="#8E8577" roughness={0.7} metalness={0.15} />
              </mesh>
              <mesh castShadow position={[0, d.h + 0.16, 0]} scale={[d.w / 2, 0.08, d.d / 2]}>
                <cylinderGeometry args={[1, 1, 1, 12]} />
                <meshStandardMaterial color="#6F685D" roughness={0.8} />
              </mesh>
            </group>
          );
        }
        if (d.kind === 'antenna') {
          return (
            <group key={i} position={[px, b.height, pz]}>
              <mesh castShadow position={[0, d.h / 2, 0]} scale={[0.05, d.h, 0.05]}>
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial color="#5A5E68" roughness={0.6} metalness={0.3} />
              </mesh>
              <mesh castShadow position={[0, d.h, 0]} scale={[0.22, 0.1, 0.22]}>
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial color="#D9564F" roughness={0.6} />
              </mesh>
            </group>
          );
        }
        return (
          <mesh key={i} castShadow receiveShadow position={[px, y, pz]} scale={[d.w, d.h, d.d]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={d.kind === 'bulkhead' ? b.roof : '#9AA0A8'}
              roughness={0.9}
            />
          </mesh>
        );
      })}

      {/* shop awning over the pavement */}
      {b.awning && stripeTex && (
        <group position={[faceX - b.side * 0.42, 1.95, b.z]} rotation={[0, 0, b.side * 0.2]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.07, b.awning.width]} />
            <meshStandardMaterial map={stripeTex} roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[b.side * 0.4, -0.16, 0]}>
            <boxGeometry args={[0.06, 0.26, b.awning.width]} />
            <meshStandardMaterial color={b.awning.color} roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
    </group>
  );
};

export const TreeMesh: React.FC<{t: Tree}> = ({t}) => {
  const rand = useMemo(() => mulberry32(t.seed), [t.seed]);
  const foliage = useMemo(() => {
    const tints = ['#5E9E52', '#6FAD5C', '#548F4A', '#77B263'];
    return tints[Math.floor(rand() * tints.length)];
  }, [rand]);
  const lean = useMemo(() => (rand() - 0.5) * 0.12, [rand]);

  return (
    <group position={[t.x, 0, t.z]} scale={t.scale} rotation={[0, 0, lean]}>
      <mesh castShadow position={[0, 0.7, 0]} scale={[0.13, 1.4, 0.13]}>
        <cylinderGeometry args={[1, 1.25, 1, 8]} />
        <meshStandardMaterial color="#7A5A3A" roughness={0.95} />
      </mesh>
      {t.kind === 'round' ? (
        <>
          <mesh castShadow receiveShadow position={[0, 1.95, 0]} scale={[0.85, 0.78, 0.85]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color={foliage} roughness={0.9} flatShading />
          </mesh>
          <mesh castShadow receiveShadow position={[0.24, 2.5, -0.12]} scale={[0.55, 0.5, 0.55]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color={foliage} roughness={0.9} flatShading />
          </mesh>
        </>
      ) : (
        <>
          <mesh castShadow receiveShadow position={[0, 1.7, 0]} scale={[0.62, 0.9, 0.62]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color={foliage} roughness={0.9} flatShading />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 2.45, 0]} scale={[0.44, 0.7, 0.44]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color={foliage} roughness={0.9} flatShading />
          </mesh>
        </>
      )}
    </group>
  );
};

export const CarMesh: React.FC<{c: Car}> = ({c}) => {
  const body = useRounded(0.84, 0.46, 2.0, 0.12, 2);
  const cabin = useRounded(0.78, 0.42, 1.05, 0.1, 2);
  return (
    <group position={[c.x, 0, c.z]} rotation={[0, c.dir < 0 ? Math.PI : 0, 0]}>
      <mesh geometry={body} castShadow receiveShadow position={[0, 0.52, 0]}>
        <meshStandardMaterial color={c.body} roughness={0.42} metalness={0.25} envMapIntensity={0.8} />
      </mesh>
      <mesh geometry={cabin} castShadow receiveShadow position={[0, 0.92, -0.12]}>
        <meshStandardMaterial color={c.trim} roughness={0.18} metalness={0.5} envMapIntensity={1} />
      </mesh>
      <mesh castShadow position={[0, 1.13, -0.12]} scale={[0.8, 0.06, 0.96]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={c.body} roughness={0.42} metalness={0.25} />
      </mesh>
      {/* headlights and tail lights */}
      <mesh position={[0.24, 0.56, 1.0]} scale={[0.17, 0.1, 0.03]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#FFF6DC" emissive="#FFF0C8" emissiveIntensity={2.4} />
      </mesh>
      <mesh position={[-0.24, 0.56, 1.0]} scale={[0.17, 0.1, 0.03]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#FFF6DC" emissive="#FFF0C8" emissiveIntensity={2.4} />
      </mesh>
      <mesh position={[0.26, 0.56, -1.0]} scale={[0.15, 0.09, 0.03]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8C2B26" emissive="#FF4B3E" emissiveIntensity={1.4} />
      </mesh>
      <mesh position={[-0.26, 0.56, -1.0]} scale={[0.15, 0.09, 0.03]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8C2B26" emissive="#FF4B3E" emissiveIntensity={1.4} />
      </mesh>
      {[-0.43, 0.43].map((wx) =>
        [-0.66, 0.66].map((wz) => (
          <mesh
            key={`${wx}-${wz}`}
            castShadow
            position={[wx, 0.27, wz]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.27, 0.17, 0.27]}
          >
            <cylinderGeometry args={[1, 1, 1, 12]} />
            <meshStandardMaterial color="#23262E" roughness={0.85} />
          </mesh>
        )),
      )}
    </group>
  );
};

export const LampMesh: React.FC<{l: Lamp}> = ({l}) => {
  const glow = useMemo(
    () =>
      makeGlowTexture([
        [0, 'rgba(255,244,214,0.95)'],
        [0.2, 'rgba(255,222,160,0.55)'],
        [0.5, 'rgba(255,198,130,0.16)'],
        [1, 'rgba(255,190,120,0)'],
      ]),
    [],
  );
  const armDir = l.side > 0 ? -1 : 1;
  return (
    <group position={[l.x, 0, l.z]}>
      <mesh castShadow position={[0, 1.65, 0]} scale={[0.065, 3.3, 0.065]}>
        <cylinderGeometry args={[1, 1.3, 1, 8]} />
        <meshStandardMaterial color="#33363E" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh castShadow position={[armDir * 0.28, 3.28, 0]} scale={[0.56, 0.08, 0.08]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#33363E" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh castShadow position={[armDir * 0.52, 3.2, 0]} scale={[0.34, 0.14, 0.28]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#FFE9BC"
          emissive="#FFC877"
          emissiveIntensity={3.2}
          roughness={0.4}
        />
      </mesh>
      <sprite position={[armDir * 0.52, 3.16, 0]} scale={[1.5, 1.5, 1]}>
        <spriteMaterial
          map={glow}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          opacity={0.5}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
};

export const CloudMesh: React.FC<{c: Cloud; offset: number}> = ({c, offset}) => (
  <group position={[c.x + offset, c.y, c.z]} scale={c.scale}>
    <mesh castShadow={false}>
      <boxGeometry args={[3.6, 1.1, 1.7]} />
      <meshStandardMaterial color="#FFF3E4" emissive="#FFD7B4" emissiveIntensity={0.55} roughness={1} />
    </mesh>
    <mesh position={[0.8, 0.6, 0.06]}>
      <boxGeometry args={[1.7, 1.0, 1.35]} />
      <meshStandardMaterial color="#FFF6EA" emissive="#FFDDBE" emissiveIntensity={0.55} roughness={1} />
    </mesh>
    <mesh position={[-1.15, 0.38, -0.06]}>
      <boxGeometry args={[1.4, 0.86, 1.25]} />
      <meshStandardMaterial color="#FFF3E4" emissive="#FFD7B4" emissiveIntensity={0.55} roughness={1} />
    </mesh>
  </group>
);

const Bench: React.FC<{p: Prop; cast?: boolean}> = ({p, cast = true}) => (
  <group position={[p.x, 0, p.z]} rotation={[0, p.side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
    <mesh castShadow={cast} receiveShadow position={[0, 0.44, 0]} scale={[1.7, 0.07, 0.44]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#A9793F" roughness={0.85} />
    </mesh>
    <mesh castShadow={cast} position={[0, 0.68, -0.2]} rotation={[0.18, 0, 0]} scale={[1.7, 0.4, 0.07]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#A9793F" roughness={0.85} />
    </mesh>
    {[-0.7, 0.7].map((x) => (
      <mesh key={x} castShadow={cast} position={[x, 0.22, 0]} scale={[0.07, 0.44, 0.4]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#3C4048" roughness={0.7} metalness={0.3} />
      </mesh>
    ))}
  </group>
);

const Bin: React.FC<{p: Prop}> = ({p}) => (
  <group position={[p.x, 0, p.z]}>
    <mesh receiveShadow position={[0, 0.42, 0]} scale={[0.26, 0.84, 0.26]}>
      <cylinderGeometry args={[1, 0.92, 1, 10]} />
      <meshStandardMaterial color="#3E5A48" roughness={0.75} metalness={0.2} />
    </mesh>
    <mesh position={[0, 0.87, 0]} scale={[0.28, 0.06, 0.28]}>
      <cylinderGeometry args={[1, 1, 1, 10]} />
      <meshStandardMaterial color="#2C3F33" roughness={0.7} />
    </mesh>
  </group>
);

const Planter: React.FC<{p: Prop}> = ({p}) => {
  const rand = useMemo(() => mulberry32(p.seed), [p.seed]);
  const green = useMemo(() => (rand() > 0.5 ? '#6FA35A' : '#5E8E4E'), [rand]);
  return (
    <group position={[p.x, 0, p.z]}>
      <mesh receiveShadow position={[0, 0.22, 0]} scale={[0.62, 0.44, 0.62]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#B8A48C" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.62, 0]} scale={[0.34, 0.34, 0.34]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color={green} roughness={0.9} flatShading />
      </mesh>
    </group>
  );
};

const Hydrant: React.FC<{p: Prop}> = ({p}) => (
  <group position={[p.x, 0, p.z]}>
    <mesh position={[0, 0.24, 0]} scale={[0.13, 0.48, 0.13]}>
      <cylinderGeometry args={[1, 1.1, 1, 8]} />
      <meshStandardMaterial color="#C9553F" roughness={0.6} />
    </mesh>
    <mesh position={[0, 0.5, 0]} scale={[0.1, 0.08, 0.1]}>
      <cylinderGeometry args={[1, 1, 1, 8]} />
      <meshStandardMaterial color="#A83F30" roughness={0.6} />
    </mesh>
    <mesh position={[0, 0.32, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.07, 0.3, 0.07]}>
      <cylinderGeometry args={[1, 1, 1, 8]} />
      <meshStandardMaterial color="#C9553F" roughness={0.6} />
    </mesh>
  </group>
);

const Bollard: React.FC<{p: Prop}> = ({p}) => (
  <group position={[p.x, 0, p.z]}>
    <mesh receiveShadow position={[0, 0.34, 0]} scale={[0.075, 0.68, 0.075]}>
      <cylinderGeometry args={[1, 1, 1, 8]} />
      <meshStandardMaterial color="#3C4048" roughness={0.55} metalness={0.35} />
    </mesh>
    <mesh position={[0, 0.66, 0]} scale={[0.078, 0.06, 0.078]}>
      <cylinderGeometry args={[1, 1, 1, 8]} />
      <meshStandardMaterial color="#E8DFCB" roughness={0.7} />
    </mesh>
  </group>
);

const Cafe: React.FC<{p: Prop}> = ({p}) => {
  const rand = useMemo(() => mulberry32(p.seed), [p.seed]);
  const umbrella = useMemo(() => (rand() > 0.5 ? '#E4695F' : '#4E7C6A'), [rand]);
  return (
    <group position={[p.x, 0, p.z]} rotation={[0, p.rot, 0]}>
      <mesh castShadow position={[0, 0.38, 0]} scale={[0.5, 0.05, 0.5]}>
        <cylinderGeometry args={[1, 1, 1, 12]} />
        <meshStandardMaterial color="#E4DACB" roughness={0.7} />
      </mesh>
      <mesh castShadow position={[0, 0.19, 0]} scale={[0.05, 0.38, 0.05]}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial color="#5A5E68" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh castShadow position={[0, 1.35, 0]} scale={[0.045, 1.9, 0.045]}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial color="#6B6154" roughness={0.7} />
      </mesh>
      <mesh castShadow position={[0, 2.05, 0]} scale={[0.82, 0.34, 0.82]}>
        <cylinderGeometry args={[0.12, 1, 1, 10]} />
        <meshStandardMaterial color={umbrella} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {[0, Math.PI].map((a) => (
        <group key={a} rotation={[0, a, 0]}>
          <mesh castShadow position={[0.62, 0.22, 0]} scale={[0.26, 0.06, 0.26]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#8C7B62" roughness={0.9} />
          </mesh>
          <mesh castShadow position={[0.62, 0.44, -0.14]} scale={[0.26, 0.4, 0.05]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#8C7B62" roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const BusStop: React.FC<{p: Prop; cast?: boolean}> = ({p, cast = true}) => (
  <group position={[p.x, 0, p.z]} rotation={[0, p.side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
    {[-1.1, 1.1].map((x) => (
      <mesh key={x} castShadow={cast} position={[x, 1.1, 0]} scale={[0.07, 2.2, 0.07]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#3C4048" roughness={0.5} metalness={0.4} />
      </mesh>
    ))}
    <mesh castShadow={cast} position={[0, 2.24, 0.1]} scale={[2.7, 0.1, 0.9]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#4A5A66" roughness={0.5} metalness={0.3} />
    </mesh>
    <mesh position={[0, 1.35, -0.3]} scale={[2.4, 1.6, 0.05]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color="#BFD4DC"
        transparent
        opacity={0.35}
        roughness={0.1}
        metalness={0.1}
      />
    </mesh>
    <mesh castShadow={cast} position={[0.7, 1.0, -0.34]} scale={[0.5, 0.7, 0.04]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#F3EADB" emissive="#FFD9A8" emissiveIntensity={0.5} />
    </mesh>
  </group>
);

const Scooter: React.FC<{p: Prop}> = ({p}) => (
  <group position={[p.x, 0, p.z]} rotation={[0, p.rot + 1.5, 0]}>
    <mesh castShadow position={[0, 0.28, 0]} scale={[0.1, 0.1, 0.9]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={p.color} roughness={0.5} metalness={0.3} />
    </mesh>
    <mesh castShadow position={[0, 0.5, 0.36]} scale={[0.08, 0.9, 0.08]}>
      <cylinderGeometry args={[1, 1, 1, 6]} />
      <meshStandardMaterial color="#3C4048" roughness={0.5} metalness={0.4} />
    </mesh>
    {[-0.42, 0.42].map((z) => (
      <mesh key={z} castShadow position={[0, 0.16, z]} rotation={[0, 0, Math.PI / 2]} scale={[0.17, 0.05, 0.17]}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshStandardMaterial color="#23262E" roughness={0.85} />
      </mesh>
    ))}
  </group>
);

const Crate: React.FC<{p: Prop}> = ({p}) => (
  <group position={[p.x, 0, p.z]} rotation={[0, p.rot, 0]}>
    <mesh receiveShadow position={[0, 0.22, 0]} scale={[0.44, 0.44, 0.44]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#A9793F" roughness={0.95} />
    </mesh>
    <mesh position={[0.16, 0.58, 0.1]} scale={[0.3, 0.3, 0.3]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#8E6633" roughness={0.95} />
    </mesh>
  </group>
);

export const PropMesh: React.FC<{p: Prop; cast?: boolean}> = ({p, cast = false}) => {
  switch (p.kind) {
    case 'bench':
      return <Bench p={p} cast={cast} />;
    case 'bin':
      return <Bin p={p} />;
    case 'planter':
      return <Planter p={p} />;
    case 'hydrant':
      return <Hydrant p={p} />;
    case 'bollard':
      return <Bollard p={p} />;
    case 'cafe':
      return <Cafe p={p} />;
    case 'busstop':
      return <BusStop p={p} cast={cast} />;
    case 'scooter':
      return <Scooter p={p} />;
    case 'crate':
      return <Crate p={p} />;
    default:
      return null;
  }
};

/** The sun itself: a bright disc, not tone mapped, so the bloom picks it up. */
export const SunDisc: React.FC<{x: number; y: number; z: number; size: number}> = ({
  x,
  y,
  z,
  size,
}) => {
  const tex = useMemo(
    () =>
      makeGlowTexture([
        [0, 'rgba(255,252,240,1)'],
        [0.1, 'rgba(255,247,224,1)'],
        [0.2, 'rgba(255,226,178,0.85)'],
        [0.4, 'rgba(255,196,138,0.3)'],
        [0.7, 'rgba(255,176,120,0.07)'],
        [1, 'rgba(255,170,110,0)'],
      ]),
    [],
  );
  return (
    <sprite position={[x, y, z]} scale={[size, size, 1]}>
      <spriteMaterial
        map={tex}
        transparent
        depthWrite={false}
        fog={false}
        toneMapped={false}
        blending={THREE.AdditiveBlending}
      />
    </sprite>
  );
};

export {BOX, CYL, ICO};
