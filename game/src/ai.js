// The drivers that are not you: each AI car chases a point ahead on the racing line, brakes
// for the corner it can see coming, and keeps the field close with a little rubber-banding.
// The same steering brain drives the player's car in the screenshot scenes.
import { LOOKAHEAD_SAMPLES } from './config.js';
import { SAMPLES, lateralOffset } from './track.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The sharpest bend in the next `ahead` samples, as curvature (1/px). */
export function curvatureAhead(track, fromIndex, ahead) {
  let worst = 0;
  for (let i = 0; i < ahead; i += 1) {
    const c = track.curvature[(fromIndex + i) % SAMPLES];
    if (c > worst) worst = c;
  }
  return worst;
}

/**
 * The speed the corner ahead allows. Two limits bind: the car's turn rate (it must be able to
 * rotate fast enough to follow the bend, v <= turn * radius) and lateral grip (v <= sqrt(a*R)).
 * A hairpin (R ~ 50 px) allows ~130 px/s; a sweeper (R ~ 300 px) is flat out.
 */
export function cornerSpeed(car, bend) {
  if (bend < 0.0004) return car.def.maxSpeed;
  const radius = 1 / bend;
  const byTurn = car.def.turn * radius * 0.95;
  const byGrip = Math.sqrt(1500 * radius);
  return clamp(Math.min(byTurn, byGrip), 120, car.def.maxSpeed);
}

/**
 * Steer and pedal for `car`. `lane` is the car's preferred offset from the centreline (px,
 * negative inside), `wobble` a small per-driver noise so the field does not drive in lockstep,
 * and `pace` a 0..1+ multiplier for rubber-banding. Returns { throttle, brake, steer, handbrake }.
 */
export function driveCar(track, car, lane, wobble, pace) {
  const ahead = (car.sampleIndex + LOOKAHEAD_SAMPLES) % SAMPLES;
  const target = track.points[ahead];
  const angle = track.angles[ahead];
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const tx = target[0] + nx * lane;
  const ty = target[1] + ny * lane;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDelta(want, car.angle);
  const steer = clamp(diff * 2.4 + wobble * 0.12, -1, 1);

  const bend = curvatureAhead(track, car.sampleIndex, 60);
  let targetSpeed = cornerSpeed(car, bend) * pace;
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  // A car pointed at the wall brakes harder than one pointed down the road.
  if (Math.abs(diff) > 0.9) targetSpeed = Math.min(targetSpeed, 170);

  let throttle = 0;
  let brake = 0;
  if (forward < targetSpeed) throttle = 1;
  else if (forward > targetSpeed + 24) brake = 1;
  return { throttle, brake, steer, handbrake: false };
}

/**
 * The AI's control for one step. `rival` is the player's car (for rubber-banding and for
 * lifting off when tucked behind a slower car); `rand` supplies the driver's wobble.
 */
export function aiControl(track, car, ai, rival, rand, raceTime) {
  const wobble = Math.sin(raceTime * 0.7 + ai.wobbleSeed) * 0.5;
  // Rubber-band: a car a lap down gets a little pace, a runaway leader gives a little back,
  // so the field stays close for the whole race.
  const gap = rival ? (rival.lap * SAMPLES + rival.sampleIndex) - (car.lap * SAMPLES + car.sampleIndex) : 0;
  const pace = clamp(1 + gap * 0.00012, 0.92, 1.12) * ai.skill;
  // Hold a lane off the centreline; drift toward the inside as a corner approaches.
  const bend = curvatureAhead(track, car.sampleIndex, 40);
  const lane = ai.lane + (bend > 0.004 ? -Math.sign(ai.lane) * 14 : 0);
  const control = driveCar(track, car, lane, wobble, pace);
  // Do not ram the car ahead: lift off when something is right in front of the nose. A car
  // on its cool-down lap still moves, so following it is fine; only a car that has stopped
  // (there is none — finished cars keep circulating) would trap the field behind it.
  if (rival && !rival.finished) {
    const dx = rival.x - car.x;
    const dy = rival.y - car.y;
    const aheadDist = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const sideDist = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (aheadDist > 0 && aheadDist < 52 && sideDist < 26) {
      control.throttle = 0;
      if (aheadDist < 34) control.brake = 0.6;
    }
  }
  return control;
}

/** The autopilot that drives the player's car in the screenshot scenes. */
export function autopilotControl(track, car, raceTime) {
  const lane = Math.sin(car.sampleIndex * 0.02) * 8;
  return driveCar(track, car, lane, 0, 1);
}

/** The player's current offset from the centreline, for the HUD's position bar. */
export function playerLane(track, car) {
  return lateralOffset(track, car.x, car.y, car.sampleIndex);
}
