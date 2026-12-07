import React, {useEffect, useMemo, useState} from 'react';
import {
  AbsoluteFill,
  Easing,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

/* --------------------------------------------------------------- types */

export type KineticCard = {
  heading: string;
  /** word inside heading that gets the coloured bar behind it */
  highlight?: string;
  subtitle?: string;
  /** small label above the heading */
  kicker?: string;
  /** cream | crimson | ink, or any css colour */
  bg?: string;
  /** overrides the accent for this card */
  accent?: string;
  icon?: 'key' | 'none';
  duration?: number;
};

export type KineticProps = {
  cards: KineticCard[];
  accent?: string;
  width?: number;
  height?: number;
  fps?: number;
  showWaveform?: boolean;
  grain?: number;
  rtl?: boolean;
  /** one loudness value per frame, from scripts/audio-bars.mjs */
  bars?: number[];
  /** repo path of the audio track the render workflow muxes under the video */
  audio?: string;
};

/* --------------------------------------------------------------- fonts */

const FONTS = [
  {family: 'KufiLocal', file: 'fonts/NotoKufiArabic-900.ttf', weight: '900'},
  {family: 'CairoLocal', file: 'fonts/Cairo-800.ttf', weight: '800'},
];

let fontsLoaded = false;

/** loads the bundled ttf files before the first frame, so nothing renders in a fallback face */
const useBundledFonts = () => {
  const [ready, setReady] = useState(fontsLoaded);

  useEffect(() => {
    if (fontsLoaded) return;
    const handle = delayRender('bundled arabic fonts');
    Promise.all(
      FONTS.map(async (font) => {
        const face = new FontFace(font.family, `url(${staticFile(font.file)})`, {weight: font.weight});
        await face.load();
        (document.fonts as unknown as {add: (f: FontFace) => void}).add(face);
      }),
    )
      .then(() => {
        fontsLoaded = true;
        setReady(true);
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
  }, []);

  return ready;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** seconds between words; multiplied by fps at render time so 30 and 60 fps feel the same */
const WORD_STAGGER_SECONDS = 0.113;
/** the first word waits this long */
const WORD_LEAD_SECONDS = 0.066;

/* ------------------------------------------------------------- palette */

const BACKGROUNDS: Record<string, {bg: string; glow: string; fg: string; muted: string; kicker: string}> = {
  cream: {
    bg: 'linear-gradient(135deg, #F9F1E5 0%, #F4E7D4 55%, #F1E2CD 100%)',
    glow: 'rgba(255, 198, 120, 0.42)',
    fg: '#0B0B0B',
    muted: 'rgba(11, 11, 11, 0.82)',
    kicker: '#0B0B0B',
  },
  crimson: {
    bg: 'radial-gradient(ellipse at 50% 45%, #3A0509 0%, #1A0204 45%, #080001 100%)',
    glow: 'rgba(190, 30, 40, 0.45)',
    fg: '#F6EBDC',
    muted: 'rgba(246, 235, 220, 0.78)',
    kicker: '#F0B429',
  },
  ink: {
    bg: 'radial-gradient(ellipse at 50% 40%, #14202B 0%, #0A1116 55%, #05080A 100%)',
    glow: 'rgba(120, 190, 255, 0.28)',
    fg: '#F3F5F7',
    muted: 'rgba(243, 245, 247, 0.72)',
    kicker: '#7FD1FF',
  },
};

const resolvePalette = (bg: string | undefined) => {
  if (!bg) return BACKGROUNDS.cream;
  if (BACKGROUNDS[bg]) return BACKGROUNDS[bg];
  return {
    bg: `radial-gradient(ellipse at 50% 45%, ${bg} 0%, #000000 130%)`,
    glow: 'rgba(255,255,255,0.08)',
    fg: '#FFFFFF',
    muted: 'rgba(255,255,255,0.78)',
    kicker: '#FFFFFF',
  };
};

/* --------------------------------------------------------------- pieces */

const Grain: React.FC<{amount: number}> = ({amount}) => {
  if (amount <= 0) return null;
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url(${staticFile('img/grain.png')})`,
        backgroundRepeat: 'repeat',
        backgroundSize: '240px 240px',
        opacity: amount,
        mixBlendMode: 'overlay',
        pointerEvents: 'none',
      }}
    />
  );
};

const Waveform: React.FC<{frame: number; fps: number; k: number; dot?: string; count?: number; amp?: number | null}> = ({
  frame,
  fps,
  k,
  dot = '#E23B2E',
  count = 30,
  amp = null,
}) => {
  const height = 46 * k;
  // synthetic motion is authored at 30fps; rescale so 60fps does not look twice as fast
  const t = frame * (30 / fps);
  const reactive = typeof amp === 'number';
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 2.2 * k,
        background: '#0A0A0A',
        borderRadius: 999,
        padding: `${9 * k}px ${18 * k}px`,
        boxShadow: `0 ${6 * k}px ${18 * k}px rgba(0,0,0,0.28)`,
        transform: `scale(${reactive ? 1 + (amp as number) * 0.05 : 1})`,
      }}
    >
      <div
        style={{
          width: 9 * k,
          height: 9 * k,
          borderRadius: 999,
          background: dot,
          opacity: 0.6 + 0.4 * Math.abs(Math.sin(t / 9)),
        }}
      />
      {Array.from({length: count}).map((_, i) => {
        const synthetic =
          Math.abs(Math.sin(i * 0.62 + t * 0.21) * Math.cos(i * 0.31 - t * 0.14)) * 0.75 +
          Math.abs(Math.sin(i * 1.7 + t * 0.4)) * 0.25;
        // with a real track the envelope comes from the audio, the per-bar shape keeps it looking like a waveform
        const shape = 0.55 + 0.45 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37));
        const live = reactive
          ? Math.pow(amp as number, 0.8) * shape * (0.94 + 0.06 * Math.sin(i * 2.1 + t * 0.5))
          : synthetic;
        const h = Math.max(0.12, Math.min(1, live)) * height;
        return (
          <div
            key={i}
            style={{
              width: 2.4 * k,
              height: h,
              borderRadius: 2 * k,
              background: '#FFFFFF',
            }}
          />
        );
      })}
    </div>
  );
};

const KeyIcon: React.FC<{frame: number; delay: number; fps: number; k: number}> = ({frame, delay, fps, k}) => {
  const pop = spring({frame: frame - delay, fps, config: {damping: 200}, durationInFrames: Math.round(fps * 0.7)});
  const scale = interpolate(pop, [0, 1], [0.4, 1]);
  const rotate = interpolate(pop, [0, 1], [-70, -18]);
  return (
    <svg
      viewBox="0 0 64 64"
      width={70 * k}
      height={70 * k}
      style={{transform: `scale(${scale}) rotate(${rotate}deg)`, opacity: Math.min(1, pop * 1.4)}}
    >
      <g fill="none" stroke="#E23B2E" strokeWidth="7" strokeLinecap="round">
        <circle cx="17" cy="22" r="9" />
        <path d="M26 22 L54 22" />
        <path d="M44 22 L44 34" />
        <path d="M54 22 L54 31" />
      </g>
    </svg>
  );
};

/** one word: masked rise + blur-to-sharp + a motion smear while it moves, with the optional highlight bar behind it */
const Word: React.FC<{
  text: string;
  index: number;
  highlight: boolean;
  frame: number;
  fps: number;
  k: number;
  fontSize: number;
  fg: string;
  accent: string;
  rtl: boolean;
  speed: number;
}> = ({text, index, highlight, frame, fps, k, fontSize, fg, accent, rtl, speed}) => {
  const stagger = (fps * WORD_STAGGER_SECONDS) / speed;
  const delay = Math.round(fps * WORD_LEAD_SECONDS) + index * stagger;
  const dur = Math.max(6, Math.round((fps * 0.92) / speed));
  const cfg = {damping: 21, mass: 0.75, stiffness: 95};
  const at = (f: number) => clamp01(spring({frame: f, fps, config: cfg, durationInFrames: dur}));

  const enter = at(frame - delay);
  const prev = at(frame - delay - 1);
  // how fast the word is travelling this frame -> drives the smear strength.
  // the per-frame delta halves when fps doubles, so scale it back to a 30fps reference
  const motion = Math.min(1, Math.max(0, enter - prev) * 7 * (fps / 30));

  const rise = interpolate(enter, [0, 1], [fontSize * 0.52, 0]);
  const blur = interpolate(enter, [0, 1], [13 * k, 0]);
  const smear = motion > 0.04 ? `0 ${Math.round(11 * k * motion)}px ${Math.round(7 * k * motion)}px currentColor` : 'none';

  // the bar sweeps in while the word is landing, not before it
  const barStart = delay + Math.round(fps * 0.24);
  const barSpan = Math.max(5, Math.round(fps * 0.32));
  const bar = Math.min(1.06, interpolate(frame, [barStart, barStart + barSpan], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.back(1.35)),
  }));
  const barLine = interpolate(frame, [barStart, barStart + barSpan], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-block',
        overflow: 'hidden',
        // padding gives the blur and smear room inside the mask, margins put the layout back
        padding: `0 ${fontSize * 0.07}px ${fontSize * 0.1}px`,
        margin: `0 -${fontSize * 0.07}px -${fontSize * 0.1}px`,
      }}
    >
      <span
        style={{
          display: 'inline-block',
          transform: `translateY(${rise}px)`,
          opacity: clamp01(enter * 1.35),
          filter: blur > 0.15 ? `blur(${blur}px)` : 'none',
          textShadow: smear,
          position: 'relative',
          zIndex: 1,
          color: fg,
        }}
      >
        {text}
      </span>
      {highlight ? (
        <span
          style={{
            position: 'absolute',
            left: -fontSize * 0.015,
            right: -fontSize * 0.015,
            top: fontSize * 0.52,
            height: fontSize * 0.46,
            background: accent,
            transform: `scaleX(${bar})`,
            transformOrigin: rtl ? 'right center' : 'left center',
            zIndex: 0,
            borderRadius: 2 * k,
          }}
        >
          {/* soft leading edge: the bar wipes in with a blurred head, like the reference */}
          <span
            style={{
              position: 'absolute',
              top: -fontSize * 0.06,
              bottom: -fontSize * 0.06,
              width: fontSize * 0.22,
              [rtl ? 'right' : 'left']: -fontSize * 0.08,
              background: accent,
              filter: `blur(${7 * k}px)`,
              opacity: 0.85 * (1 - barLine),
            }}
          />
        </span>
      ) : null}
    </span>
  );
};

/* ---------------------------------------------------------------- card */

const Card: React.FC<{
  card: KineticCard;
  frame: number;
  durationInFrames: number;
  fps: number;
  width: number;
  height: number;
  defaultAccent: string;
  showWaveform: boolean;
  grain: number;
  rtl: boolean;
  globalFrame: number;
  bars?: number[];
  enterP: number;
  exitP: number;
}> = ({
  card,
  frame,
  durationInFrames,
  fps,
  width,
  height,
  defaultAccent,
  showWaveform,
  grain,
  rtl,
  globalFrame,
  bars,
  enterP,
  exitP,
}) => {
  const palette = resolvePalette(card.bg);
  const accent = card.accent || defaultAccent;
  const k = width / 1152;

  const words = useMemo(() => card.heading.split(/\s+/).filter(Boolean), [card.heading]);
  const highlightIndex = useMemo(() => {
    if (!card.highlight) return -1;
    const target = card.highlight.trim();
    const exact = words.findIndex((w) => w === target);
    if (exact >= 0) return exact;
    return words.findIndex((w) => w.includes(target) || target.includes(w));
  }, [card.highlight, words]);

  // vertical wants big stacked lines, landscape wants one line like the reference
  const isVertical = height > width;
  const contentWidth = width - width * 0.07 * 2;
  const longestWord = words.reduce((max, w) => Math.max(max, w.length), 1);
  const fitLongest = (contentWidth / (longestWord * 0.58)) * 0.96;
  const headingSize = Math.round(
    Math.max(width * 0.06, Math.min(width * (isVertical ? 0.19 : 0.125), fitLongest)),
  );
  const subtitleSize = Math.round(width * 0.046);
  const kickerSize = Math.round(width * 0.026);

  // the heading has to settle before the small type arrives
  const settle = Math.round(fps * WORD_LEAD_SECONDS) + words.length * fps * WORD_STAGGER_SECONDS + Math.round(fps * 0.5);
  const ease = Easing.out(Easing.cubic);
  const kickerEnter = interpolate(
    frame,
    [settle - Math.round(fps * 0.06), settle + Math.round(fps * 0.42)],
    [0, 1],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease},
  );
  const subtitleEnter = interpolate(
    frame,
    [settle + Math.round(fps * 0.16), settle + Math.round(fps * 0.66)],
    [0, 1],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease},
  );

  const padding = width * 0.07;
  // cards cross-dissolve through a short blur + scale instead of a hard dip to black
  const opacity = Math.min(enterP, exitP);
  const cardBlur = (1 - enterP) * 7 + (1 - exitP) * 7;
  const cardScale = (0.968 + 0.032 * enterP) * (1 + 0.045 * (1 - exitP));

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `scale(${cardScale})`,
        filter: cardBlur > 0.15 ? `blur(${cardBlur}px)` : 'none',
        background: palette.bg,
      }}
    >
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 55%, ${palette.glow} 0%, rgba(0,0,0,0) 62%)`,
        }}
      />
      <Grain amount={grain} />

      {card.icon === 'key' ? (
        <div style={{position: 'absolute', top: padding * 0.7, right: padding * 0.55}}>
          <KeyIcon frame={frame} delay={Math.round(fps * 0.5)} fps={fps} k={k} />
        </div>
      ) : null}

      <AbsoluteFill
        style={{
          padding,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          gap: width * 0.022,
          direction: rtl ? 'rtl' : 'ltr',
          textAlign: 'center',
        }}
      >
        {card.kicker ? (
          <div
            style={{
              fontFamily: 'CairoLocal',
              fontWeight: 800,
              fontSize: kickerSize,
              color: palette.kicker,
              letterSpacing: 1,
              opacity: kickerEnter,
              filter: `blur(${interpolate(kickerEnter, [0, 1], [9 * k, 0])}px)`,
              transform: `translateY(${interpolate(kickerEnter, [0, 1], [10, 0])}px)`,
              marginBottom: width * 0.006,
            }}
          >
            {card.kicker}
          </div>
        ) : null}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'flex-end',
            columnGap: headingSize * 0.22,
            rowGap: headingSize * 0.06,
            maxWidth: width - padding * 1.15,
            fontFamily: 'KufiLocal',
            fontWeight: 900,
            fontSize: headingSize,
            lineHeight: 1.16,
          }}
        >
          {words.map((word, index) => (
            <Word
              key={`${index}-${word}`}
              text={word}
              index={index}
              highlight={index === highlightIndex}
              frame={frame}
              fps={fps}
              k={k}
              fontSize={headingSize}
              fg={palette.fg}
              accent={accent}
              rtl={rtl}
              speed={1}
            />
          ))}
        </div>

        {card.subtitle ? (
          <div
            style={{
              fontFamily: 'CairoLocal',
              fontWeight: 800,
              fontSize: subtitleSize,
              color: palette.muted,
              opacity: subtitleEnter,
              filter: `blur(${interpolate(subtitleEnter, [0, 1], [11 * k, 0])}px)`,
              transform: `translateY(${interpolate(subtitleEnter, [0, 1], [16, 0])}px)`,
              maxWidth: width - padding * 2,
              marginTop: width * 0.012,
            }}
          >
            {card.subtitle}
          </div>
        ) : null}
      </AbsoluteFill>

      {showWaveform ? (
        <div
          style={{
            position: 'absolute',
            bottom: height > width ? height * 0.075 : height * 0.05,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <Waveform
            frame={globalFrame}
            fps={fps}
            k={k}
            amp={bars && bars.length > 0 ? bars[Math.min(bars.length - 1, Math.max(0, globalFrame))] ?? 0 : null}
          />
        </div>
      ) : null}

      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.22) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- main */

export const Kinetic: React.FC<KineticProps> = (props) => {
  useBundledFonts();
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();

  const cards = props.cards && props.cards.length > 0 ? props.cards : [{heading: 'no cards'}];
  const defaultAccent = props.accent || '#F0B429';
  const rtl = props.rtl !== false;
  const grain = typeof props.grain === 'number' ? props.grain : 0.09;

  let cursor = 0;
  const timed = cards.map((card) => {
    const durationInFrames = Math.max(1, Math.round((card.duration ?? 5) * fps));
    const from = cursor;
    cursor += durationInFrames;
    return {card, from, durationInFrames};
  });

  // cards overlap by a third of a second so one blurs out while the next blurs in
  const overlap = Math.max(4, Math.round(fps * 0.34));

  return (
    <AbsoluteFill style={{backgroundColor: '#000000'}}>
      {timed.map((item, index) => {
        const local = frame - item.from;
        if (local < -overlap || local >= item.durationInFrames + overlap) return null;
        const enterP =
          index === 0
            ? 1
            : interpolate(local, [-overlap, 0], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
                easing: Easing.out(Easing.cubic),
              });
        const exitP = interpolate(local, [item.durationInFrames - overlap, item.durationInFrames], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.in(Easing.cubic),
        });
        return (
          <Card
            key={index}
            card={item.card}
            enterP={enterP}
            exitP={exitP}
            frame={Math.max(0, local + Math.round(overlap * 0.55))}
            durationInFrames={item.durationInFrames}
            fps={fps}
            width={width}
            height={height}
            defaultAccent={defaultAccent}
            showWaveform={props.showWaveform !== false}
            grain={grain}
            rtl={rtl}
            globalFrame={frame}
            bars={props.bars}
          />
        );
      })}
    </AbsoluteFill>
  );
};
