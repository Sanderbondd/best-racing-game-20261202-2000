// The car: one step of arcade physics. A velocity vector split into forward and lateral parts:
// throttle and brakes work on the forward part, grip bleeds the lateral part away, and a
// handbrake (or a hard steer at speed) lets the lateral part live, which is a drift.
import { PHYSICS } from './config.js';
import { nearestSampleNear } from './track.js';

/** A fresh car on the grid: `slot` 0 is the front row, higher is further back. Slots follow the
 * centreline back from the start line (the road bends behind the line, so a straight tangent
 * would park the back rows on the grass) and alternate lanes. */
export function makeCar(track, carDef, slot, colour, dark, number, name) {
  const spacing = track.length / 600;
  const behind = 46 + slot * 42;
  const lane = slot % 2 === 0 ? -26 : 26;
  const behindSamples = Math.round(behind / spacing);
  const index = (((track.startIndex - behindSamples) % 600) + 600) % 600;
  const start = track.points[index];
  const angle = track.angles[index];
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  return {
    name, colour, dark, number, def: carDef,
    x: start[0] + nx * lane,
    y: start[1] + ny * lane,
    angle,
    vx: 0, vy: 0,
    sampleIndex: index,
    distFromCentre: Math.abs(lane),
    offTrack: false,
    drifting: false,
    lap: 0,
    nextCheckpoint: 0,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    raceTime: 0,
    topSpeed: 0,
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * Move one car one step. `control` is { throttle 0..1, brake 0..1, steer -1..1, handbrake bool }.
 * Returns nothing; the car is updated in place, including its lap bookkeeping.
 */
export function stepCar(car, control, track, dt, raceTime) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;

  const onRoad = car.distFromCentre <= track.halfWidth + 6;
  car.offTrack = !onRoad;
  const maxSpeed = def.maxSpeed * (onRoad ? 1 : PHYSICS.offTrackMax);

  if (control.throttle > 0) forward += def.accel * control.throttle * dt * (forward < 0 ? 1.6 : 1);
  if (control.brake > 0) {
    if (forward > 8) forward -= def.brake * control.brake * dt;
    else forward -= def.accel * 0.55 * control.brake * dt;
  }
  forward -= forward * PHYSICS.drag * dt;
  forward -= Math.sign(forward) * PHYSICS.rollingDrag * dt;
  if (!onRoad) forward -= forward * PHYSICS.offTrackDrag * dt;
  if (forward > maxSpeed) forward = Math.max(maxSpeed, forward - 900 * dt);
  if (forward < -PHYSICS.reverseMax) forward = -PHYSICS.reverseMax;
  if (Math.abs(forward) < 2 && control.throttle === 0 && control.brake === 0) forward = 0;

  const speedFactor = clamp(Math.abs(forward) / 140, 0, 1);
  const steering = control.steer * def.turn * speedFactor * (forward < 0 ? -1 : 1);

  const grip = control.handbrake
    ? PHYSICS.handbrakeGrip
    : Math.abs(control.steer) > 0.85 && Math.abs(forward) > 240
      ? PHYSICS.driftGrip
      : def.grip;
  lateral *= Math.exp(-grip * dt);
  car.drifting = Math.abs(lateral) > 80 && Math.abs(forward) > 100;

  // Recompose the velocity on the heading the car had when this step began: the velocity
  // keeps its direction in the world, and only the grip bleed pulls it around the corner.
  // Rotating the heading first would rotate the velocity with it, so a slide could never
  // form and the handbrake would do nothing. The heading turns after the velocity is set.
  car.vx = fx * forward - fy * lateral;
  car.vy = fy * forward + fx * lateral;
  car.angle += steering * dt * (car.drifting ? 1.25 : 1);
  car.steerVisual = control.steer;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const near = nearestSampleNear(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.distFromCentre = near.dist;

  // The barrier: a run-off strip of grass, then a wall that bounces the car back onto the road.
  const limit = track.halfWidth + 96;
  if (near.dist > limit) {
    const p = track.points[near.index];
    const dx = car.x - p[0];
    const dy = car.y - p[1];
    const d = Math.hypot(dx, dy) || 1;
    car.x = p[0] + (dx / d) * limit;
    car.y = p[1] + (dy / d) * limit;
    const outward = (car.vx * dx + car.vy * dy) / d;
    if (outward > 0) {
      car.vx -= (dx / d) * outward * (1 + PHYSICS.wallBounce);
      car.vy -= (dy / d) * outward * (1 + PHYSICS.wallBounce);
    }
  }

  car.topSpeed = Math.max(car.topSpeed, Math.abs(forward));
  car.raceTime = raceTime;
}

/** Did the car just cross the start line, and did it earn the lap (all sectors passed)? */
export function checkLap(car, track, prevIndex) {
  const crossed = prevIndex > 480 && car.sampleIndex < 120;
  if (!crossed) return false;
  if (car.nextCheckpoint !== track.checkpoints.length) return false;
  car.lap += 1;
  car.nextCheckpoint = 0;
  return true;
}

/** Has the car passed its next sector gate? Call after stepCar, before checkLap. */
export function checkCheckpoint(car, track) {
  if (car.nextCheckpoint >= track.checkpoints.length) return;
  const gate = track.checkpoints[car.nextCheckpoint];
  const diff = (car.sampleIndex - gate + 600) % 600;
  if (diff < 40) car.nextCheckpoint += 1;
}
