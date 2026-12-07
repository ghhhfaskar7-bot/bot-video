import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type {Scene, Theme} from './types';

const isRemote = (src: string) => /^(https?:|data:|blob:)/i.test(src);
export const resolveSrc = (src: string) => (isRemote(src) ? src : staticFile(src));

/** heading size shrinks a little as the string gets long, so long titles never overflow */
const fitSize = (size: number, text: string | undefined, minFactor = 0.62) => {
  const len = (text ?? '').trim().length;
  if (len <= 22) return size;
  const factor = Math.max(minFactor, 1 - (len - 22) * 0.012);
  return Math.round(size * factor);
};

const useEnter = (theme: Theme, delayFrames: number) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const durationInFrames = Math.max(6, Math.round((fps * 0.9) / Math.max(0.25, theme.motion.speed)));
  const progress = spring({frame: frame - delayFrames, fps, durationInFrames, config: {damping: 200}});
  const clamped = Math.min(1, Math.max(0, progress));
  if (theme.motion.style === 'none') return {opacity: 1, transform: 'none'};
  const translateY = theme.motion.style === 'slide-up' ? interpolate(clamped, [0, 1], [58, 0]) : 0;
  const scale = theme.motion.style === 'scale' ? interpolate(clamped, [0, 1], [0.94, 1]) : 1;
  return {opacity: clamped, transform: `translateY(${translateY}px) scale(${scale})`};
};

type Ctx = {theme: Theme; k: number; align: 'left' | 'center'; rtl: boolean};

const Frame: React.FC<{ctx: Ctx; children: React.ReactNode}> = ({ctx, children}) => {
  const {theme, k, align, rtl} = ctx;
  return (
    <AbsoluteFill
      style={{
        padding: theme.layout.padding * k,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 26 * k,
        direction: rtl ? 'rtl' : 'ltr',
        textAlign: align === 'center' ? 'center' : rtl ? 'right' : 'left',
        alignItems: align === 'center' ? 'center' : 'stretch',
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Kicker: React.FC<{ctx: Ctx; text: string; delay: number}> = ({ctx, text, delay}) => {
  const {theme, k} = ctx;
  const enter = useEnter(theme, delay);
  return (
    <div
      style={{
        ...enter,
        fontSize: theme.layout.bodySize * 0.5 * k,
        fontWeight: 700,
        letterSpacing: theme.font.letterSpacing + 2,
        color: theme.colors.accent,
        textTransform: theme.font.uppercase ? 'uppercase' : 'none',
      }}
    >
      {text}
    </div>
  );
};

const Heading: React.FC<{ctx: Ctx; text: string; delay: number; scale?: number}> = ({
  ctx,
  text,
  delay,
  scale = 1,
}) => {
  const {theme, k} = ctx;
  const enter = useEnter(theme, delay);
  return (
    <div
      style={{
        ...enter,
        fontSize: fitSize(theme.layout.titleSize * scale, text) * k,
        fontWeight: theme.font.headingWeight,
        lineHeight: 1.18,
        color: theme.colors.fg,
        letterSpacing: theme.font.letterSpacing,
      }}
    >
      {text}
    </div>
  );
};

const Body: React.FC<{ctx: Ctx; text: string; delay: number; muted?: boolean}> = ({
  ctx,
  text,
  delay,
  muted,
}) => {
  const {theme, k} = ctx;
  const enter = useEnter(theme, delay);
  return (
    <div
      style={{
        ...enter,
        fontSize: theme.layout.bodySize * k,
        fontWeight: theme.font.bodyWeight,
        lineHeight: 1.45,
        color: muted ? theme.colors.muted : theme.colors.fg,
        opacity: (enter.opacity ?? 1) * 0.94,
      }}
    >
      {text}
    </div>
  );
};

const TitleScene: React.FC<{scene: Scene; ctx: Ctx}> = ({scene, ctx}) => {
  const {theme} = ctx;
  return (
    <Frame ctx={ctx}>
      {scene.kicker ? <Kicker ctx={ctx} text={scene.kicker} delay={0} /> : null}
      {scene.heading ? <Heading ctx={ctx} text={scene.heading} delay={theme.motion.stagger * 30} /> : null}
      {scene.text ? <Body ctx={ctx} text={scene.text} delay={theme.motion.stagger * 60} muted /> : null}
    </Frame>
  );
};

const BulletsScene: React.FC<{scene: Scene; ctx: Ctx}> = ({scene, ctx}) => {
  const {theme, k} = ctx;
  const items = scene.items ?? [];
  return (
    <Frame ctx={ctx}>
      {scene.heading ? <Heading ctx={ctx} text={scene.heading} delay={0} scale={0.86} /> : null}
      <div style={{display: 'flex', flexDirection: 'column', gap: 30 * k, marginTop: 10 * k}}>
        {items.map((item, i) => (
          <Bullet key={`${i}-${item.slice(0, 12)}`} ctx={ctx} text={item} delay={theme.motion.stagger * 30 * (i + 1)} />
        ))}
      </div>
    </Frame>
  );
};

const Bullet: React.FC<{ctx: Ctx; text: string; delay: number}> = ({ctx, text, delay}) => {
  const {theme, k} = ctx;
  const enter = useEnter(theme, delay);
  return (
    <div style={{...enter, display: 'flex', alignItems: 'flex-start', gap: 22 * k}}>
      <div
        style={{
          flex: '0 0 auto',
          width: 18 * k,
          height: 18 * k,
          borderRadius: 6 * k,
          marginTop: 22 * k,
          background: theme.colors.accent,
        }}
      />
      <div
        style={{
          fontSize: theme.layout.bodySize * k,
          fontWeight: theme.font.bodyWeight,
          lineHeight: 1.4,
          color: theme.colors.fg,
        }}
      >
        {text}
      </div>
    </div>
  );
};

const TextScene: React.FC<{scene: Scene; ctx: Ctx}> = ({scene, ctx}) => {
  const {theme} = ctx;
  return (
    <Frame ctx={ctx}>
      {scene.kicker ? <Kicker ctx={ctx} text={scene.kicker} delay={0} /> : null}
      {scene.heading ? (
        <Heading ctx={ctx} text={scene.heading} delay={theme.motion.stagger * 30} scale={0.8} />
      ) : null}
      {scene.text ? <Body ctx={ctx} text={scene.text} delay={theme.motion.stagger * 60} /> : null}
    </Frame>
  );
};

const ImageScene: React.FC<{scene: Scene; ctx: Ctx}> = ({scene, ctx}) => {
  const {theme, k} = ctx;
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const src = scene.src ? resolveSrc(scene.src) : null;
  const fit = scene.fit ?? 'cover';
  const zoom = scene.zoom === false ? 1 : interpolate(frame, [0, durationInFrames], [1, 1.07], {
    extrapolateRight: 'clamp',
    easing: Easing.linear,
  });
  const enter = useEnter(theme, 0);

  if (!src) return null;

  const inset = fit === 'contain' ? theme.layout.padding * k : 0;

  return (
    <AbsoluteFill style={{...enter}}>
      <AbsoluteFill style={{padding: inset}}>
        <div
          style={{
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            borderRadius: fit === 'contain' ? theme.layout.radius * k : 0,
          }}
        >
          <Img
            src={src}
            style={{
              width: '100%',
              height: '100%',
              objectFit: fit,
              transform: `scale(${zoom})`,
            }}
          />
        </div>
      </AbsoluteFill>
      {scene.caption ? (
        <AbsoluteFill
          style={{
            justifyContent: 'flex-end',
            padding: theme.layout.padding * k,
            paddingBottom: theme.layout.padding * 1.4 * k,
            background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 42%)',
            direction: theme.font.rtl ? 'rtl' : 'ltr',
            textAlign: theme.font.rtl ? 'right' : 'left',
          }}
        >
          <div
            style={{
              fontSize: theme.layout.bodySize * k,
              fontWeight: 600,
              lineHeight: 1.35,
              color: '#FFFFFF',
            }}
          >
            {scene.caption}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

const QuoteScene: React.FC<{scene: Scene; ctx: Ctx}> = ({scene, ctx}) => {
  const {theme, k} = ctx;
  return (
    <Frame ctx={ctx}>
      <div
        style={{
          width: 120 * k,
          height: 8 * k,
          borderRadius: 8 * k,
          background: theme.colors.accent,
          alignSelf: ctx.align === 'center' ? 'center' : 'flex-start',
          marginBottom: 10 * k,
        }}
      />
      {scene.text ? <Heading ctx={ctx} text={scene.text} delay={6} scale={0.62} /> : null}
      {scene.author ? (
        <Body ctx={ctx} text={scene.author} delay={theme.motion.stagger * 60} muted />
      ) : null}
    </Frame>
  );
};

const CtaScene: React.FC<{scene: Scene; ctx: Ctx}> = ({scene, ctx}) => {
  const {theme, k} = ctx;
  const enter = useEnter(theme, theme.motion.stagger * 90);
  return (
    <Frame ctx={ctx}>
      {scene.kicker ? <Kicker ctx={ctx} text={scene.kicker} delay={0} /> : null}
      {scene.heading ? (
        <Heading ctx={ctx} text={scene.heading} delay={theme.motion.stagger * 30} scale={0.9} />
      ) : null}
      {scene.text ? <Body ctx={ctx} text={scene.text} delay={theme.motion.stagger * 60} muted /> : null}
      {scene.button ? (
        <div style={{...enter, marginTop: 18 * k, display: 'flex'}}>
          <div
            style={{
              background: theme.colors.accent,
              color: '#101018',
              fontWeight: 800,
              fontSize: theme.layout.bodySize * 0.78 * k,
              padding: `${20 * k}px ${44 * k}px`,
              borderRadius: 999,
            }}
          >
            {scene.button}
          </div>
        </div>
      ) : null}
    </Frame>
  );
};

export const SceneContent: React.FC<{scene: Scene; theme: Theme; k: number}> = ({
  scene,
  theme,
  k,
}) => {
  const align: 'left' | 'center' = scene.align ?? theme.layout.align;
  const ctx: Ctx = {theme, k, align, rtl: theme.font.rtl};

  switch (scene.type) {
    case 'title':
      return <TitleScene scene={scene} ctx={ctx} />;
    case 'bullets':
      return <BulletsScene scene={scene} ctx={ctx} />;
    case 'text':
      return <TextScene scene={scene} ctx={ctx} />;
    case 'image':
      return <ImageScene scene={scene} ctx={ctx} />;
    case 'quote':
      return <QuoteScene scene={scene} ctx={ctx} />;
    case 'cta':
      return <CtaScene scene={scene} ctx={ctx} />;
    default:
      return <TextScene scene={{...scene, type: 'text', heading: scene.heading ?? scene.text}} ctx={ctx} />;
  }
};
