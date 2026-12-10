import React, {useMemo} from 'react';
import * as THREE from 'three';
import {box, mat, shade} from '../util';
import {woodTexture} from '../textures';

/**
 * The door. One component, used from both sides: the street sees its outside
 * face, the hallway sees the inside. It opens around a real hinge, so the shot
 * through an open doorway lines up with the shot of the closed door.
 */
export const Door: React.FC<{
  /** 0 closed, 1 fully open */
  open?: number;
  /** hinge side: -1 left, +1 right */
  hinge?: -1 | 1;
  width?: number;
  height?: number;
  wood?: string;
  /** the light strip under the door, from whatever is on the other side */
  underLight?: number;
  /** a shadow crossing that light strip, 0..1 */
  underShadow?: number;
  /** handle and hinges in a dark metal */
  hardware?: string;
}> = ({open = 0, hinge = -1, width = 1.18, height = 2.16, wood = '#5A3B22', underLight = 0.0, underShadow = 0, hardware = '#B08A4A'}) => {
  const tex = useMemo(() => woodTexture(wood, 41, 4, true), [wood]);
  const dark = useMemo(() => woodTexture(shade(wood, -0.14), 43, 2, true), [wood]);
  const hingeX = (hinge * width) / 2;

  return (
    <group>
      {/* frame */}
      <mesh geometry={box(0.1, height + 0.16, 0.22)} position={[-width / 2 - 0.05, (height + 0.16) / 2, 0]} material={mat(shade(wood, -0.1), {roughness: 0.9})} castShadow receiveShadow />
      <mesh geometry={box(0.1, height + 0.16, 0.22)} position={[width / 2 + 0.05, (height + 0.16) / 2, 0]} material={mat(shade(wood, -0.1), {roughness: 0.9})} castShadow receiveShadow />
      <mesh geometry={box(width + 0.3, 0.12, 0.24)} position={[0, height + 0.12, 0]} material={mat(shade(wood, -0.12), {roughness: 0.9})} castShadow receiveShadow />
      {/* threshold */}
      <mesh geometry={box(width + 0.34, 0.06, 0.4)} position={[0, 0.03, 0]} material={mat('#3A3733', {roughness: 0.95})} receiveShadow />

      {/* the leaf, hinged */}
      <group position={[hingeX, 0, 0]} rotation={[0, -hinge * open * Math.PI * 0.52, 0]}>
        <group position={[-hingeX, 0, 0]}>
          <mesh geometry={box(width, height, 0.08)} position={[0, height / 2, 0]} material={[mat(wood, {roughness: 0.92}), mat(wood, {roughness: 0.92}), mat(wood), mat(wood), new THREE.MeshStandardMaterial({map: tex, roughness: 0.9, envMapIntensity: 0.35}), new THREE.MeshStandardMaterial({map: dark, roughness: 0.9, envMapIntensity: 0.3})]} castShadow receiveShadow />
          {/* raised panels on both faces */}
          {[0.055, -0.055].map((z, i) => (
            <React.Fragment key={i}>
              <mesh geometry={box(width * 0.6, height * 0.28, 0.015)} position={[0, height * 0.69, z]} material={mat(shade(wood, -0.1), {roughness: 0.92})} castShadow />
              <mesh geometry={box(width * 0.6, height * 0.28, 0.015)} position={[0, height * 0.3, z]} material={mat(shade(wood, -0.1), {roughness: 0.92})} castShadow />
              <mesh geometry={box(width * 0.66, height * 0.32, 0.008)} position={[0, height * 0.69, z * 1.02]} material={mat(shade(wood, -0.16), {roughness: 0.85})} />
              <mesh geometry={box(width * 0.66, height * 0.32, 0.008)} position={[0, height * 0.3, z * 1.02]} material={mat(shade(wood, -0.16), {roughness: 0.85})} />
            </React.Fragment>
          ))}
          {/* handle */}
          <mesh geometry={box(0.1, 0.1, 0.06)} position={[-hinge * (width / 2 - 0.14), height * 0.46, 0.07]} material={mat(hardware, {metalness: 0.85, roughness: 0.3})} castShadow />
          <mesh geometry={box(0.05, 0.05, 0.14)} position={[-hinge * (width / 2 - 0.14), height * 0.46, 0.13]} material={mat(hardware, {metalness: 0.85, roughness: 0.3})} castShadow />
          {/* keyhole plate */}
          <mesh geometry={box(0.07, 0.16, 0.03)} position={[-hinge * (width / 2 - 0.14), height * 0.38, 0.06]} material={mat('#2B2622', {metalness: 0.6, roughness: 0.4})} />
          {/* hinges */}
          {[0.24, 0.76].map((f) => (
            <mesh key={f} geometry={box(0.05, 0.14, 0.04)} position={[hinge * (width / 2 - 0.03), height * f, 0.055]} material={mat('#2B2622', {metalness: 0.7, roughness: 0.4})} />
          ))}
        </group>
      </group>

      {/* the strip of light under the door */}
      {underLight > 0.001 && (
        <mesh position={[0, 0.065, 0.06]}>
          <planeGeometry args={[width * 0.98, 0.05]} />
          <meshBasicMaterial color="#FFD9A0" transparent opacity={Math.min(1, underLight)} />
        </mesh>
      )}
      {underShadow > 0.001 && (
        <mesh position={[-width / 2 + width * underShadow, 0.066, 0.075]}>
          <planeGeometry args={[width * 0.5, 0.055]} />
          <meshBasicMaterial color="#05060A" transparent opacity={Math.min(1, underShadow)} />
        </mesh>
      )}
    </group>
  );
};
