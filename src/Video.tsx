import React, {useMemo} from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Cairo';
import {Backdrop, Vignette} from './Backdrop';
import {SceneContent, resolveSrc} from './SceneContent';
import {normalizeProps} from './normalize';
import {buildTimeline, overlapFor} from './timeline';
import type {Theme, VideoProps} from './types';

const {fontFamily: cairo} = loadFont('normal', {
  weights: ['400', '600', '800'],
  subsets: ['arabic', 'latin'],
});

const SceneShell: React.FC<{
  theme: Theme;
  durationInFrames: number;
  fade: number;
  children: React.ReactNode;
}> = ({theme, durationInFrames, fade, children}) => {
  const frame = useCurrentFrame();
  const opacity =
    fade > 0
      ? Math.min(
          interpolate(frame, [0, fade], [0, 1], {extrapolateRight: 'clamp'}),
          interpolate(frame, [durationInFrames - fade, durationInFrames], [1, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          }),
        )
      : 1;

  const slide =
    theme.transition === 'slide' && fade > 0
      ? interpolate(frame, [0, fade], [70, 0], {
          extrapolateRight: 'clamp',
          easing: Easing.out(Easing.cubic),
        })
      : 0;

  return (
    <AbsoluteFill style={{opacity, transform: `translateY(${slide}px)`}}>{children}</AbsoluteFill>
  );
};

export const BotVideo: React.FC<VideoProps> = (raw) => {
  const p = useMemo(() => normalizeProps(raw), [raw]);
  const {fps, width, durationInFrames} = useVideoConfig();
  const frame = useCurrentFrame();
  const theme = p.theme;
  const k = width / 1080;

  const overlap = overlapFor(theme, fps, p.scenes);
  const {items} = useMemo(() => buildTimeline(p.scenes, fps, overlap, p.theme.pacing?.defaultSceneSeconds), [p.scenes, fps, overlap]);
  const fade = theme.transition === 'none' ? 0 : Math.max(overlap, Math.round(fps * 0.35));

  const audio = p.audio;
  const fadeInFrames = Math.max(1, Math.round((audio?.fadeIn ?? 0.6) * fps));
  const fadeOutFrames = Math.max(1, Math.round((audio?.fadeOut ?? 1) * fps));
  const baseVolume = audio?.volume ?? 0.4;

  return (
    <AbsoluteFill
      style={{
        fontFamily: `${cairo}, ${theme.font.family}, sans-serif`,
        color: theme.colors.fg,
      }}
    >
      <Backdrop theme={theme} />

      {items.map((item, index) => (
        <Sequence
          key={`${index}-${item.from}`}
          from={item.from}
          durationInFrames={item.durationInFrames}
          name={`${index + 1}. ${item.scene.type}`}
        >
          <SceneShell theme={theme} durationInFrames={item.durationInFrames} fade={fade}>
            <SceneContent scene={item.scene} theme={theme} k={k} />
          </SceneShell>
        </Sequence>
      ))}

      <Vignette theme={theme} />

      {theme.showProgress ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            height: 8 * k,
            width: `${Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100)}%`,
            background: theme.colors.accent,
            opacity: 0.85,
          }}
        />
      ) : null}

      {audio ? (
        <Audio
          src={resolveSrc(audio.src)}
          loop={audio.loop}
          volume={(f) => {
            const inV = interpolate(f, [0, fadeInFrames], [0, baseVolume], {
              extrapolateRight: 'clamp',
            });
            const outV = interpolate(
              f,
              [durationInFrames - fadeOutFrames, durationInFrames],
              [baseVolume, 0],
              {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
            );
            return Math.max(0, Math.min(inV, outV));
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
