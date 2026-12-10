/**
 * Deterministic pseudo-random numbers.
 *
 * Every frame of a Remotion render is drawn in a fresh page, so anything that
 * comes from Math.random() would differ between frames and the town would
 * flicker. All layout randomness goes through a seeded generator instead, so
 * frame 12 and frame 187 describe exactly the same town.
 */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Random float in [min, max) from a seeded generator. */
export const range = (rand: () => number, min: number, max: number): number =>
  min + rand() * (max - min);

/** Random element of a list from a seeded generator. */
export const pick = <T,>(rand: () => number, items: readonly T[]): T =>
  items[Math.min(items.length - 1, Math.floor(rand() * items.length))];
