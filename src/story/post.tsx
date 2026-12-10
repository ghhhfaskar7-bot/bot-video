import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useFrame, useThree} from '@react-three/fiber';
import {BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, FXAAEffect, RenderPass} from 'postprocessing';
import {N8AOPostPass} from 'n8ao';
import {budgetFor, type TownQuality} from '../town/quality';

/**
 * The post chain for the story engine, same order as the town: contact shadows,
 * depth of field on the subject, bloom on the practical lights, then FXAA.
 *
 * Each scene can turn a stage off. A close-up of a face does not need depth of
 * field, and on a software rasteriser the passes you skip are frames per second
 * you get back.
 */
export const StoryPost: React.FC<{
  focus: number;
  quality?: TownQuality;
  ao?: boolean;
  dof?: boolean;
  bloom?: boolean;
}> = ({focus, quality = 'fast', ao = true, dof = true, bloom = true}) => {
  const {gl, scene, camera, size} = useThree();
  const budget = budgetFor(quality);

  const parts = useMemo(() => {
    const composer = new EffectComposer(gl, {multisampling: 0, frameBufferType: THREE.HalfFloatType});
    composer.addPass(new RenderPass(scene, camera));

    if (ao) {
      const n8 = new N8AOPostPass(scene, camera, size.width, size.height);
      n8.setQualityMode('Performance');
      n8.configuration.halfRes = true;
      n8.configuration.aoRadius = 1.1;
      n8.configuration.intensity = 2.4;
      n8.configuration.distanceFalloff = 1;
      n8.configuration.denoiseIterations = budget.aoDenoiseIterations;
      n8.configuration.color = new THREE.Color('#0A0A10');
      composer.addPass(n8);
    }

    let dofEffect: DepthOfFieldEffect | null = null;
    if (dof) {
      dofEffect = new DepthOfFieldEffect(camera, {
        focusDistance: focus,
        focalLength: 0.05,
        bokehScale: 1.15,
        resolutionScale: budget.dofResolutionScale,
      });
      composer.addPass(new EffectPass(camera, dofEffect));
    }

    if (bloom) {
      const bloomEffect = new BloomEffect({
        intensity: 0.5,
        luminanceThreshold: 0.72,
        luminanceSmoothing: 0.2,
        mipmapBlur: true,
        radius: 0.6,
        levels: budget.bloomLevels,
      });
      composer.addPass(new EffectPass(camera, bloomEffect));
    }

    composer.addPass(new EffectPass(camera, new FXAAEffect()));
    composer.setSize(size.width, size.height);
    return {composer, dofEffect};
  }, [gl, scene, camera, size.width, size.height, budget, ao, dof, bloom]);

  if (parts.dofEffect) (parts.dofEffect as unknown as {focusDistance: number}).focusDistance = focus;

  useFrame((_, delta) => {
    parts.composer.render(delta);
  }, 1);

  useEffect(() => () => parts.composer.dispose(), [parts]);

  return null;
};
