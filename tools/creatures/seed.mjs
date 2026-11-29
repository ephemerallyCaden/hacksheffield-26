// Seeded randomness for the creature pipeline: every random choice is a pure function of style.seed and the id.

/** mulberry32: a small seeded PRNG returning floats in [0, 1). */
export function seededRandom(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs `build` (sync or async) with `Math.random` replaced by `random`, so even code that calls it is seeded. */
export async function withSeededRandom(random, build) {
  const unseeded = Math.random;
  Math.random = random;
  try {
    return await build();
  } finally {
    Math.random = unseeded;
  }
}

/** FNV-1a over a string: the per-creature seed is `hashString(`${style.seed}:${id}`)`. */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** A float in [0, 1) from integer coordinates, so equal coordinates always get the same value. */
export function hashPoint(x, y, z, salt) {
  let h = salt | 0;
  for (const v of [x, y, z]) {
    h = Math.imul(h ^ v, 0x5bd1e995);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
}
