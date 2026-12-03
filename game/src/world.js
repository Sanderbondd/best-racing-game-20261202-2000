// The race itself: phases (title, countdown, racing, finished), the six cars, lap times,
// positions, collisions and results. Render draws this state; it never mutates it.
import { AI_DRIVERS, CARS, LAPS_TO_WIN, PHYSICS, RACERS, STEP, TRACKS } from './config.js';
import { buildTrack, trackProgress } from './track.js';
import { aiControl, autopilotControl, driveCar } from './ai.js';
import { checkCheckpoint, checkLap, makeCar, stepCar } from './physics.js';
import { makeRandom } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const COUNTDOWN_TOTAL = 3.0;

/** A fresh race on track `trackIndex` with the player's car `carIndex`, seeded by `seed`. */
export function makeWorld(trackIndex, carIndex, seed) {
  const trackDef = TRACKS[trackIndex];
  const track = buildTrack(trackDef, seed);
  const rand = makeRandom(seed * 31 + 7);
  const cars = [];  for (let i = 0; i < AI_DRIVERS.length; i += 1) {
    const driver = AI_DRIVERS[i];
    const def = CARS[driver.car];
    cars.push(makeCar(track, def, i, driver.colour, driver.dark, driver.number, driver.name));
  }
  const playerDef = CARS[carIndex];
  const player = makeCar(track, playerDef, RACERS - 1, playerDef.colour, playerDef.dark, playerDef.number, 'You');
  cars.push(player);
  const aiMeta = AI_DRIVERS.map((driver, i) => ({
    lane: (i % 3 - 1) * 22,
    wobbleSeed: rand() * 10,
    skill: driver.skill,
  }));
  return {
    trackIndex,
    carIndex,
    seed,
    rand,
    track,
    cars,
    player,
    aiMeta,
    phase: PHASE_TITLE,
    selection: { track: trackIndex, car: carIndex },
    countdown: 0,
    lights: 0,
    raceTime: 0,
    finishedAt: null,
    autopilot: false,
    driftShot: false,
    flash: null,
    results: null,
    skids: [],
    smoke: [],
    wallHits: 0,
  };
}

/** Rank the field: finished cars by time, the rest by how far along the road they are. */
export function standings(world) {
  const done = world.cars.filter((car) => car.finished).sort((a, b) => a.finishTime - b.finishTime);
  const racing = world.cars.filter((car) => !car.finished).sort((a, b) => trackProgress(b) - trackProgress(a));
  return [...done, ...racing];
}

/** 1-based position of `car` in the field. */
export function positionOf(world, car) {
  return standings(world).indexOf(car) + 1;
}

function setFlash(world, text, seconds) {
  world.flash = { text, until: world.raceTime + seconds };
}

function pushCarsApart(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = PHYSICS.carRadius * 2;
  if (dist >= min || dist === 0) return false;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    a.vx += nx * rel * 0.4;
    a.vy += ny * rel * 0.4;
    b.vx -= nx * rel * 0.4;
    b.vy -= ny * rel * 0.4;
  }
  return true;
}

function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/**
 * One fixed step of the race. `control` is the player's input for this step; `sound` is the
 * sound engine (may be null in the screenshot scenes, which run silent).
 */
export function stepWorld(world, control, sound) {
  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown += STEP;
    const lights = Math.min(3, Math.floor(world.countdown / 0.8) + 1);
    if (lights !== world.lights) {
      world.lights = lights;
      if (sound) sound.countBeep(false);
    }
    if (world.countdown >= COUNTDOWN_TOTAL) {
      world.phase = PHASE_RACING;
      world.raceTime = 0;
      world.cars.forEach((car) => {
        car.lapStart = 0;
      });
      if (sound) sound.countBeep(true);
      setFlash(world, 'GO!', 1.2);
    }
    return;
  }
  if (world.phase !== PHASE_RACING) return;

  world.raceTime += STEP;
  const { track } = world;
  const playerControl = world.autopilot ? autopilotControl(track, world.player, world.raceTime) : control;
  const finalControl = world.driftShot
    ? { throttle: 0.85, brake: 0, steer: -0.7, handbrake: true }
    : playerControl;

  for (let i = 0; i < world.cars.length; i += 1) {
    const car = world.cars[i];
    const prevIndex = car.sampleIndex;
    const isPlayer = car === world.player;
    // A finished car does not park on the racing line: it keeps circulating slowly (a victory
    // lap for the player, a cool-down for the field), so the cars behind can still finish.
    // Its lap is no longer counted.
    let ctl;
    if (car.finished) {
      ctl = isPlayer
        ? finalControl
        : driveCar(track, car, world.aiMeta[i].lane, Math.sin(world.raceTime * 0.7 + world.aiMeta[i].wobbleSeed) * 0.5, 0.5);
      stepCar(car, ctl, track, STEP, world.raceTime);
    } else {
      ctl = isPlayer ? finalControl : aiControl(track, car, world.aiMeta[i], world.player, null, world.raceTime);
      stepCar(car, ctl, track, STEP, world.raceTime);
    }
    // Skid marks and smoke: the rear axle leaves a trace while the car drifts.
    const rearX = car.x - Math.cos(car.angle) * 12;
    const rearY = car.y - Math.sin(car.angle) * 12;
    if (car.drifting) {
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      for (const side of [-8, 8]) {
        if (car.prevRear) {
          world.skids.push({
            x1: car.prevRear.x + px * side, y1: car.prevRear.y + py * side,
            x2: rearX + px * side, y2: rearY + py * side, a: 0.65,
          });
        }
      }
      if (world.smoke.length < 140 && world.rand() < 0.75) {
        world.smoke.push({
          x: rearX, y: rearY, r: 6 + world.rand() * 5, a: 0.42,
          vx: (world.rand() - 0.5) * 12, vy: (world.rand() - 0.5) * 12,
        });
      }
    }
    car.prevRear = { x: rearX, y: rearY };
    // Lap bookkeeping only while the car is still racing; a finished car keeps circulating
    // but its lap count and times are already set.
    if (car.finished) continue;
    checkCheckpoint(car, track);
    if (checkLap(car, track, prevIndex)) {
      const lapTime = world.raceTime - car.lapStart;
      car.lastLap = lapTime;
      car.bestLap = car.bestLap === null ? lapTime : Math.min(car.bestLap, lapTime);
      car.lapStart = world.raceTime;
      if (isPlayer) {
        if (sound) sound.lapBeep();
        if (car.lap === LAPS_TO_WIN) {
          car.finished = true;
          car.finishTime = world.raceTime;
          setFlash(world, 'FINISH!', 2.5);
          if (sound) sound.finishJingle();
        } else if (car.lap === LAPS_TO_WIN - 1) {
          setFlash(world, 'FINAL LAP', 2);
        } else {
          setFlash(world, `LAP ${car.lap + 1}`, 1.6);
        }
      } else if (car.lap === LAPS_TO_WIN) {
        car.finished = true;
        car.finishTime = world.raceTime;
      }
    }
  }

  // Skid marks fade slowly; smoke drifts and thins out.
  for (const skid of world.skids) skid.a -= STEP * 0.02;
  if (world.skids.length > 800) world.skids.splice(0, world.skids.length - 800);
  else world.skids = world.skids.filter((skid) => skid.a > 0.03);
  for (const puff of world.smoke) {
    puff.x += puff.vx * STEP;
    puff.y += puff.vy * STEP;
    puff.r += 14 * STEP;
    puff.a -= STEP * 0.55;
  }
  world.smoke = world.smoke.filter((puff) => puff.a > 0.01);

  // The field is physical: cars bump each other instead of driving through. Finished cars
  // still count: they are circulating slowly on their cool-down, not parked.
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      const a = world.cars[i];
      const b = world.cars[j];
      if (pushCarsApart(a, b) && (a === world.player || b === world.player) && sound) {
        sound.thud();
      }
    }
  }

  if (world.player.finished && world.finishedAt === null) world.finishedAt = world.raceTime;
  const allDone = world.cars.every((car) => car.finished);
  if (allDone || (world.finishedAt !== null && world.raceTime - world.finishedAt > 30)) {
    world.phase = PHASE_FINISHED;
    world.results = standings(world).map((car) => ({
      name: car.name,
      number: car.number,
      colour: car.colour,
      finished: car.finished,
      time: car.finishTime,
      bestLap: car.bestLap,
    }));
  }
}

/** Start the countdown for the current selection. */
export function startRace(world, sound) {
  world.phase = PHASE_COUNTDOWN;
  world.countdown = 0;
  world.lights = 0;
  world.raceTime = 0;
  world.finishedAt = null;
  world.results = null;
  world.flash = null;
  if (sound) sound.unlock();
}

/** Back to the title screen with a fresh grid for the current selection. */
export function resetWorld(world, trackIndex, carIndex) {
  const fresh = makeWorld(trackIndex, carIndex, world.seed);
  fresh.selection = { track: trackIndex, car: carIndex };
  return fresh;
}

/** Put the player back on the centreline at its current spot, stopped. For when it gets stuck. */
export function resetPlayerToTrack(world) {
  const { track, player } = world;
  const p = track.points[player.sampleIndex];
  const angle = track.angles[player.sampleIndex];
  player.x = p[0];
  player.y = p[1];
  player.angle = angle;
  player.vx = 0;
  player.vy = 0;
}

export { formatTime };
