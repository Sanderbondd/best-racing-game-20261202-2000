// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays the real race
// forward from a fresh grid with the autopilot driving the player's car, so the frame is what
// a short game really looks like — and the same seed always gives the same frame.
import { PHASE_FINISHED, PHASE_RACING, startRace, stepWorld } from './world.js';
import { STEP } from './config.js';

const RACE_SECONDS = 26;
const DRIFT_SECONDS = 0.7;
const FINISH_LIMIT_SECONDS = 240;
const NO_CONTROL = { throttle: 0, brake: 0, steer: 0, handbrake: false };

/** Run the countdown out (3 seconds of lights) and return the world racing. */
function launch(world, sound) {
  startRace(world, sound);
  for (let i = 0; i < 3.1 / STEP; i += 1) stepWorld(world, NO_CONTROL, sound);
}

/** The sharpest corner on the second half of the track, for the drift scene. */
function sharpestCornerIndex(track) {
  let best = Math.floor(track.curvature.length * 0.5);
  let worst = 0;
  for (let i = Math.floor(track.curvature.length * 0.5); i < track.curvature.length; i += 1) {
    if (track.curvature[i] > worst) {
      worst = track.curvature[i];
      best = i;
    }
  }
  return best;
}

/**
 * Set `world` to the named scene and return the phase to draw. Unknown names are the start
 * scene. The world is always driven by its own autopilot, never by scripted positions.
 */
export function stageShot(name, world, sound) {
  world.autopilot = true;
  if (name === 'start') {
    launch(world, sound);
    for (let i = 0; i < 0.6 / STEP; i += 1) stepWorld(world, NO_CONTROL, sound);
    return world.phase;
  }
  if (name === 'drift') {
    launch(world, sound);
    const corner = sharpestCornerIndex(world.track);
    for (let i = 0; i < 120 / STEP; i += 1) {
      stepWorld(world, NO_CONTROL, sound);
      // Start the slide on the approach, while the car is still fast: at the apex it is
      // already down to hairpin speed and there is nothing left to slide with.
      const toCorner = (corner - world.player.sampleIndex + 600) % 600;
      if (toCorner < 60) break;
    }
    world.driftShot = true;
    for (let i = 0; i < DRIFT_SECONDS / STEP; i += 1) stepWorld(world, NO_CONTROL, sound);
    // Leave the handbrake on: the captured frame is the car mid-slide, smoke fresh behind it.
    return world.phase;
  }
  if (name === 'finish') {
    launch(world, sound);
    for (let i = 0; i < FINISH_LIMIT_SECONDS / STEP; i += 1) {
      stepWorld(world, NO_CONTROL, sound);
      if (world.phase === PHASE_FINISHED) break;
    }
    return world.phase;
  }
  // 'race' and anything else: a mid-race frame, lap 2, the field spread out.
  launch(world, sound);
  for (let i = 0; i < RACE_SECONDS / STEP; i += 1) {
    stepWorld(world, NO_CONTROL, sound);
    if (world.phase !== PHASE_RACING) break;
  }
  return world.phase;
}
