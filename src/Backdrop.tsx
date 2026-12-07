import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import type {Theme} from './types';

const rgba = (hex: string, alpha: number): string => {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * Background is one static gradient layer that is slowly translated.
 * A CSS blur() here is the single biggest render-time cost in headless Chrome,
 * so the softness comes from radial gradients instead (same look, ~10x cheaper).
 */
export const Backdrop: React.FC<{theme: Theme}> = ({theme}) => {
  const frame = useCurrentFrame();
  const {colors} = theme;

  const background = useMemo(
    () =>
      [
        `radial-gradient(circle at 28% 22%, ${rgba(colors.accent2, 0.5)} 0%, ${rgba(colors.accent2, 0)} 58%)`,
        `radial-gradient(circle at 78% 80%, ${rgba(colors.accent, 0.22)} 0%, ${rgba(colors.accent, 0)} 55%)`,
        `linear-gradient(165deg, ${colors.bg} 0%, ${colors.bg2} 100%)`,
      ].join(', '),
    [colors.accent, colors.accent2, colors.bg, colors.bg2],
  );

  const dx = Math.sin(frame / 140) * 18;
  const dy = Math.cos(frame / 170) * 14;

  return (
    <AbsoluteFill style={{background: colors.bg, overflow: 'hidden'}}>
      <div
        style={{
          position: 'absolute',
          top: '-8%',
          left: '-8%',
          width: '116%',
          height: '116%',
          background,
          transform: `translate(${dx}px, ${dy}px)`,
        }}
      />
    </AbsoluteFill>
  );
};

export const Vignette: React.FC<{theme: Theme}> = ({theme}) => {
  if (theme.vignette <= 0) return null;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 35%, rgba(0,0,0,${theme.vignette}) 100%)`,
        pointerEvents: 'none',
      }}
    />
  );
};
