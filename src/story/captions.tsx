import React, {useEffect, useMemo, useState} from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';
import type {CaptionSpec, Word} from './types';

/**
 * The captions: a chunk of two or three words, centred low in the frame, with
 * the word being spoken lit yellow and pushed up a few percent. Arabic is set
 * right to left with the Cairo face that ships in public/fonts, so it renders
 * the same on a laptop and on a CI runner with no fonts installed.
 */

export const useStoryFont = () => {
  const [handle] = useState(() => delayRender('Loading the Cairo face for captions'));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const face = new FontFace('StoryCairo', `url(${staticFile('fonts/Cairo-800.ttf')})`, {weight: '800'});
    face
      .load()
      .then((loaded) => {
        if (cancelled) return;
        (document.fonts as unknown as {add: (f: FontFace) => void}).add(loaded);
        setReady(true);
        continueRender(handle);
      })
      .catch(() => {
        // a missing font must not hang the render: fall back to the system face
        if (!cancelled) {
          setReady(true);
          continueRender(handle);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [handle]);

  return ready;
};

type Chunk = {words: Word[]; start: number; end: number};

const chunkWords = (words: Word[], size: number): Chunk[] => {
  const chunks: Chunk[] = [];
  let current: Word[] = [];
  const flush = () => {
    if (!current.length) return;
    chunks.push({
      words: current,
      start: current[0].t,
      end: current[current.length - 1].t + current[current.length - 1].d,
    });
    current = [];
  };
  for (const w of words) {
    current.push(w);
    const endsSentence = /[.!?؟،:]$/.test(w.w);
    if (current.length >= size || endsSentence) flush();
  }
  flush();
  return chunks;
};

export const Caption: React.FC<{
  words: Word[];
  time: number;
  caption?: CaptionSpec;
  width: number;
  height: number;
}> = ({words, time, caption, width, height}) => {
  const size = caption?.chunk ?? 3;
  const chunks = useMemo(() => chunkWords(words, size), [words, size]);
  if (!words.length) return null;

  const active = chunks.findIndex((c) => time >= c.start - 0.05 && time < c.end + 0.06);
  const index = active === -1 ? (time < chunks[0].start ? 0 : chunks.length - 1) : active;
  const chunk = chunks[index];
  if (!chunk) return null;

  const visible = time >= chunk.start - 0.12 && time < chunk.end + 0.12;
  const y = (caption?.y ?? 0.74) * height;
  const fontSize = caption?.size ?? Math.round(width * 0.088);

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: y,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: visible ? 1 : 0,
        direction: 'rtl',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'nowrap',
          gap: `${fontSize * 0.22}px`,
          fontFamily: 'StoryCairo, "Cairo", sans-serif',
          fontWeight: 800,
          fontSize,
          lineHeight: 1.15,
          letterSpacing: '-0.01em',
          transform: 'translateY(-50%)',
          maxWidth: width * 0.9,
          textAlign: 'center',
          justifyContent: 'center',
        }}
      >
        {chunk.words.map((w, i) => {
          const speaking = time >= w.t - 0.02 && time < w.t + w.d;
          const said = time >= w.t + w.d;
          const pop = speaking ? 1.06 : 1;
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                color: speaking ? '#FFD400' : said ? '#FFFFFF' : 'rgba(255,255,255,0.82)',
                transform: `scale(${pop})`,
                transformOrigin: 'center bottom',
                textShadow: speaking
                  ? '0 0 18px rgba(255,190,0,0.55), 0 3px 0 rgba(0,0,0,0.55)'
                  : '0 3px 0 rgba(0,0,0,0.5)',
                WebkitTextStroke: `${Math.max(2, fontSize * 0.055)}px rgba(8,8,10,0.92)`,
                paintOrder: 'stroke fill',
              }}
            >
              {w.w}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** The outro card: the story's call to action, in the same blocky voice. */
export const EndCard: React.FC<{text: string; sub?: string; width: number; height: number; progress: number}> = ({
  text,
  sub,
  width,
  height,
  progress,
}) => {
  const t = Math.min(1, Math.max(0, progress));
  const scale = 0.94 + 0.06 * Math.min(1, t * 3);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: height * 0.02,
        background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.15), rgba(0,0,0,0.72))',
        opacity: Math.min(1, t * 2.2),
      }}
    >
      <div
        style={{
          fontFamily: 'StoryCairo, "Cairo", sans-serif',
          fontWeight: 800,
          fontSize: Math.round(width * 0.115),
          color: '#FFFFFF',
          WebkitTextStroke: `${Math.round(width * 0.006)}px rgba(0,0,0,0.9)`,
          paintOrder: 'stroke fill',
          transform: `scale(${scale})`,
          direction: 'rtl',
          textAlign: 'center',
        }}
      >
        {text}
      </div>
      {sub && (
        <div
          style={{
            marginTop: height * 0.012,
            padding: `${height * 0.008}px ${width * 0.055}px`,
            borderRadius: 999,
            background: '#FFD400',
            color: '#111111',
            fontFamily: 'StoryCairo, "Cairo", sans-serif',
            fontWeight: 800,
            fontSize: Math.round(width * 0.048),
            direction: 'rtl',
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
};
