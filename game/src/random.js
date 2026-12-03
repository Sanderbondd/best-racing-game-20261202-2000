// A tiny seeded random generator (mulberry32) so the track decorations, the AI wobble and the
// screenshot scenes are the same on every load for a given seed.
export function makeRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [min, max] from `rand`. */
export function randomInt(rand, min, max) {
  return min + Math.floor(rand() * (max - min + 1));
}

/** A float in [min, max) from `rand`. */
export function randomRange(rand, min, max) {
  return min + rand() * (max - min);
}

/** Pick one element of `items` from `rand`. */
export function randomPick(rand, items) {
  return items[Math.floor(rand() * items.length)];
}
