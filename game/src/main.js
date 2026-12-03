// Boot and the game loop. The page reads ?shot=start|race|drift|finish for the deterministic
// screenshot scenes (and ?seed=, ?track=, ?car=); otherwise it runs the title screen, the
// countdown and the race, at a fixed 60 Hz step, with keyboard and mouse input.
import { CARS, STEP, TRACKS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { makeInput } from './input.js';
import { makeRenderer } from './render.js';
import { makeSound } from './audio.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, makeWorld, resetPlayerToTrack, resetWorld, startRace, stepWorld } from './world.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const trackIndex = Math.min(TRACKS.length - 1, Math.max(0, Number(params.get('track') ?? 1) || 0));
const carIndex = Math.min(CARS.length - 1, Math.max(0, Number(params.get('car') ?? 0) || 0));

let world = makeWorld(trackIndex, carIndex, seed);
const input = makeInput(canvas);
const renderer = makeRenderer(canvas);
const sound = makeSound();
let paused = false;
let last = performance.now();
let accumulator = 0;

function announce(text) {
  if (status) status.textContent = text;
}

function clickButton(button) {
  if (button.id === 'start' || button.id === 'again') {
    world = resetWorld(world, world.selection.track, world.selection.car);
    startRace(world, sound);
    announce('Race started. Three laps.');
  } else if (button.id.startsWith('track:')) {
    const index = Number(button.id.slice(6));
    world.selection.track = index;
    world = resetWorld(world, index, world.selection.car);
  } else if (button.id.startsWith('car:')) {
    const index = Number(button.id.slice(4));
    world.selection.car = index;
    world = resetWorld(world, world.selection.track, index);
  }
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    sound.unlock();
    for (const button of renderer.buttons) {
      if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
        clickButton(button);
        return;
      }
    }
  }
}

function handleMenuKeys() {
  if (input.any('Enter', 'NumpadEnter')) {
    input.keys.delete('Enter');
    input.keys.delete('NumpadEnter');
    world = resetWorld(world, world.selection.track, world.selection.car);
    startRace(world, sound);
    announce('Race started. Three laps.');
    return;
  }
  if (input.any('Digit1', 'Digit2', 'Digit3')) {
    const index = input.any('Digit1') ? 0 : input.any('Digit2') ? 1 : 2;
    if (index !== world.selection.track) {
      world.selection.track = index;
      world = resetWorld(world, index, world.selection.car);
    }
    input.keys.delete('Digit1');
    input.keys.delete('Digit2');
    input.keys.delete('Digit3');
  }
  if (input.any('ArrowLeft', 'KeyA')) {
    input.keys.delete('ArrowLeft');
    input.keys.delete('KeyA');
    world.selection.car = (world.selection.car + CARS.length - 1) % CARS.length;
    world = resetWorld(world, world.selection.track, world.selection.car);
  }
  if (input.any('ArrowRight', 'KeyD')) {
    input.keys.delete('ArrowRight');
    input.keys.delete('KeyD');
    world.selection.car = (world.selection.car + 1) % CARS.length;
    world = resetWorld(world, world.selection.track, world.selection.car);
  }
  if (input.any('ArrowUp', 'KeyW')) {
    input.keys.delete('ArrowUp');
    input.keys.delete('KeyW');
    const next = (world.selection.track + TRACKS.length - 1) % TRACKS.length;
    world.selection.track = next;
    world = resetWorld(world, next, world.selection.car);
  }
  if (input.any('ArrowDown', 'KeyS')) {
    input.keys.delete('ArrowDown');
    input.keys.delete('KeyS');
    const next = (world.selection.track + 1) % TRACKS.length;
    world.selection.track = next;
    world = resetWorld(world, next, world.selection.car);
  }
}

function handleRaceKeys() {
  if (input.any('KeyP', 'Escape')) {
    input.keys.delete('KeyP');
    input.keys.delete('Escape');
    paused = !paused;
    announce(paused ? 'Paused.' : 'Racing.');
  }
  if (input.any('KeyM')) {
    input.keys.delete('KeyM');
    sound.toggleMute();
  }
  if (input.any('KeyR')) {
    input.keys.delete('KeyR');
    if (world.phase === PHASE_FINISHED) {
      world = resetWorld(world, world.trackIndex, world.carIndex);
      startRace(world, sound);
    } else {
      resetPlayerToTrack(world);
    }
  }
  if (input.any('KeyT')) {
    input.keys.delete('KeyT');
    paused = false;
    world = resetWorld(world, world.trackIndex, world.carIndex);
  }
}

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleClicks();
  if (world.phase === PHASE_TITLE) handleMenuKeys();
  else handleRaceKeys();
  if (!paused) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      stepWorld(world, input.drive(), sound);
    }
  }
  const player = world.player;
  const forward = player.vx * Math.cos(player.angle) + player.vy * Math.sin(player.angle);
  sound.engine(forward, player.drifting, world.phase === PHASE_RACING);
  renderer.draw(world, now / 1000, paused);
  requestAnimationFrame(frame);
}

// A small hook for the automated play-test: a snapshot of the race that proves the game runs.
window.__game = {
  get world() {
    return world;
  },
  state() {
    const player = world.player;
    return {
      phase: world.phase,
      track: TRACKS[world.trackIndex].name,
      car: CARS[world.carIndex].name,
      lap: player.lap,
      raceTime: Number(world.raceTime.toFixed(2)),
      speedKmh: Math.round(Math.abs(player.vx * Math.cos(player.angle) + player.vy * Math.sin(player.angle)) * 0.55),
      x: Math.round(player.x),
      y: Math.round(player.y),
      offTrack: player.offTrack,
      drifting: player.drifting,
      finished: player.finished,
      results: world.results,
      cars: world.cars.map((car) => ({
        name: car.name, lap: car.lap, sample: car.sampleIndex,
        x: Math.round(car.x), y: Math.round(car.y), finished: car.finished,
      })),
    };
  },
};

const shot = params.get('shot');
if (shot) {
  // A screenshot scene: stage it synchronously, draw one frame, and stop. No loop, no input.
  stageShot(shot, world, null);
  renderer.draw(world, 0, false);
  announce(`Apex Ridge GP: ${shot} scene.`);
} else {
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  requestAnimationFrame(frame);
}
