import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useFrame, useThree} from '@react-three/fiber';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  FXAAEffect,
  RenderPass,
} from 'postprocessing';
import {N8AOPostPass} from 'n8ao';
import {budgetFor, type TownQuality} from './quality';

/**
 * The post chain, in the order the reference "in this town" renders use:
 *
 *   scene -> N8AO (contact shadows in the corners) -> depth of field (the town
 *   behind has to read as background) -> bloom (sun, lit windows, lamps) -> FXAA
 *   (the scene renders without MSAA because software GL pays for every sample).
 *
 * The composer is built here rather than through the React wrapper: the wrapper
 * creates it in an effect, and Remotion advances the frame before that effect
 * runs, which leaves a still frame blank. Built in a memo it exists for the
 * first advance.
 */
export const Post: React.FC<{focusDistance: number; quality?: TownQuality}> = ({
  focusDistance,
  quality,
}) => {
  const {gl, scene, camera, size} = useThree();
  const budget = budgetFor(quality);

  const parts = useMemo(() => {
    const composer = new EffectComposer(gl, {
      multisampling: 0,
      frameBufferType: THREE.HalfFloatType,
    });
    composer.addPass(new RenderPass(scene, camera));

    const ao = new N8AOPostPass(scene, camera, size.width, size.height);
    ao.setQualityMode('Performance');
    ao.configuration.halfRes = true;
    ao.configuration.aoRadius = 1.25;
    ao.configuration.intensity = 2.6;
    ao.configuration.distanceFalloff = 1;
    ao.configuration.denoiseIterations = budget.aoDenoiseIterations;
    ao.configuration.color = new THREE.Color('#0D0910');
    composer.addPass(ao);

    const dof = new DepthOfFieldEffect(camera, {
      focusDistance,
      focalLength: 0.055,
      bokehScale: 1.3,
      resolutionScale: budget.dofResolutionScale,
    });
    composer.addPass(new EffectPass(camera, dof));

    const bloom = new BloomEffect({
      intensity: 0.45,
      luminanceThreshold: 0.85,
      luminanceSmoothing: 0.18,
      mipmapBlur: true,
      radius: 0.5,
      levels: budget.bloomLevels,
    });
    composer.addPass(new EffectPass(camera, bloom));

    composer.addPass(new EffectPass(camera, new FXAAEffect()));
    composer.setSize(size.width, size.height);
    return {composer, dof};
  }, [gl, scene, camera, size.width, size.height, budget]);

  // focus follows the hero in, and the town behind stays soft the whole way
  (parts.dof as unknown as {focusDistance: number}).focusDistance = focusDistance;

  useFrame((_, delta) => {
    parts.composer.render(delta);
  }, 1);

  useEffect(() => () => parts.composer.dispose(), [parts]);

  return null;
};
