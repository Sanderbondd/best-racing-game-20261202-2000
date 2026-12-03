// The track: a closed Catmull-Rom spline through the control points, sampled into a centreline
// the cars race on. It answers the three questions the game keeps asking: where is the road,
// how far along it is a car, and how sharp is the corner ahead.
import { makeRandom, randomRange } from './random.js';

export const SAMPLES = 600;

/** One Catmull-Rom segment between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample a closed Catmull-Rom spline through `points` into `count` evenly spaced points. */
export function sampleSpline(points, count) {
  const n = points.length;
  const raw = [];
  const per = 24;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < per; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  // Resample by arc length so samples are evenly spaced along the road.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const out = [];
  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const target = (total * i) / count;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg += 1;
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    const a = raw[seg % raw.length];
    const b = raw[(seg + 1) % raw.length];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { points: out, length: total };
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Build everything the game needs from a track definition: centreline, curvature, checkpoints. */
export function buildTrack(def, seed) {
  const { points, length } = sampleSpline(def.points, SAMPLES);
  const halfWidth = def.width / 2;
  const angles = [];
  const curvature = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = points[(i - 1 + SAMPLES) % SAMPLES];
    const b = points[(i + 1) % SAMPLES];
    angles.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  for (let i = 0; i < SAMPLES; i += 1) {
    const turn = Math.abs(angleDelta(angles[(i + 1) % SAMPLES], angles[(i - 1 + SAMPLES) % SAMPLES]));
    const stepLen = length / SAMPLES;
    curvature.push(turn / (2 * stepLen));
  }
  // Four sector gates: a lap only counts after the car has passed each one in order.
  const checkpoints = [Math.floor(SAMPLES * 0.25), Math.floor(SAMPLES * 0.5), Math.floor(SAMPLES * 0.75)];
  const rand = makeRandom(seed * 7919 + 13);
  // Decorations: trees and tyre stacks scattered on the grass, never on the road.
  const trees = [];
  const stacks = [];
  let guard = 0;
  while (trees.length < 46 && guard < 900) {
    guard += 1;
    const x = randomRange(rand, 40, 1240);
    const y = randomRange(rand, 40, 760);
    const near = nearestSample(points, x, y);
    if (near.dist < halfWidth + 34) continue;
    trees.push({ x, y, r: randomRange(rand, 9, 16), shade: rand() });
  }
  guard = 0;
  while (stacks.length < 10 && guard < 600) {
    guard += 1;
    const i = Math.floor(rand() * SAMPLES);
    const side = rand() < 0.5 ? -1 : 1;
    const nx = Math.cos(angles[i] + Math.PI / 2) * side;
    const ny = Math.sin(angles[i] + Math.PI / 2) * side;
    const d = halfWidth + randomRange(rand, 16, 30);
    stacks.push({ x: points[i][0] + nx * d, y: points[i][1] + ny * d });
  }
  return {
    def, points, angles, curvature, length, halfWidth, checkpoints, trees, stacks,
    startIndex: 0,
  };
}

/** Full scan for the nearest centreline sample to (x, y). Used for placement and decorations. */
export function nearestSample(points, x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

/**
 * Fast local search around a car's last known sample. Cars move a few pixels a step, so a
 * window of +-48 samples always contains the truth; fall back to a full scan if it does not.
 */
export function nearestSampleNear(track, x, y, lastIndex) {
  const { points } = track;
  let best = lastIndex;
  let bestDist = Infinity;
  for (let k = -48; k <= 48; k += 1) {
    const i = (lastIndex + k + SAMPLES) % SAMPLES;
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (bestDist > 70 * 70) return nearestSample(points, x, y);
  return { index: best, dist: Math.sqrt(bestDist) };
}

/** How far a car has travelled along the road, in samples, for ranking the field. */
export function trackProgress(car) {
  return car.lap * SAMPLES + car.sampleIndex;
}

/** Signed distance of a point from the centreline: negative is inside the corner, positive out. */
export function lateralOffset(track, x, y, index) {
  const p = track.points[index];
  const a = track.angles[index];
  const dx = x - p[0];
  const dy = y - p[1];
  return -dx * Math.sin(a) + dy * Math.cos(a);
}
