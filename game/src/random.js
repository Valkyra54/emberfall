// Seeded randomness for EMBERFALL. One mulberry32 stream per system, so adding
// a decoration roll never reshuffles the world layout: world, loot and
// decoration each get their own child stream from the same seed.

/** mulberry32: a small, fast, deterministic PRNG. `seed` is any 32-bit integer. */
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** Integer in [min, max] inclusive. */
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    /** Pick one element of `items`. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** A child stream: same seed family, independent sequence. */
    child(salt) {
      return createRandom((seed ^ Math.imul(salt, 0x9e3779b1)) >>> 0);
    },
    /** True with probability `p` (0..1). */
    chance(p) {
      return next() < p;
    },
  };
}
