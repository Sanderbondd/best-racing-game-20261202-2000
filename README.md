# Apex Ridge GP — a racing game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Sanderbondd/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Sanderbondd/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Six cars, three laps, one finish line — seen whole from above, so every corner of
the circuit is on screen at once. You start last. Fight through five rivals who
brake for the corners, hold their lanes and stay close all race, and take the
chequered flag first.

An entry for [make.fun's "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server — `node serve.ts` — and open http://localhost:8080). No network, no build
step, no libraries — plain canvas and vanilla JS, with sounds synthesised by
WebAudio.

| Action | Input |
| --- | --- |
| Accelerate / brake & reverse | ↑ / ↓ or W / S |
| Steer | ← / → or A / D |
| Drift (handbrake) | Space |
| Pick a track (title screen) | 1–3 or ↑ / ↓ (or click a card) |
| Pick a car (title screen) | ← / → (or click a card) |
| Start the race | Enter (or click Start Race) |
| Reset to the road | R |
| Pause / mute | P / M |
| Back to the title screen | T |

## The race

Three circuits, three cars — and they play differently. The Falcon GT flies on
the Sunset Oval's straights; the Terrier R claws the time back in Harbour Loop's
tight corners; the Comet S splits the difference on the twisty Ridge Circuit.

| Track | Character |
| --- | --- |
| Sunset Oval | Flat out: two long straights, four sweepers, slipstream duels |
| Ridge Circuit | An S through the valley and a hairpin that bites |
| Harbour Loop | Street-circuit tight: brake late, clip the kerbs, mind the walls |

| Car | Top speed | Acceleration | Grip |
| --- | --- | --- | --- |
| Comet S | 220 km/h | quick | balanced |
| Falcon GT | 235 km/h | slow to wake | loose |
| Terrier R | 205 km/h | darts off the line | sticks in corners |

Corners reward braking early: the racing line slows for the bend ahead, and so
do the five AI drivers — Mara, Juno, Theo, Iris and Kai — each with their own
pace, lane and wobble, rubber-banded so the field stays close for the whole
race. Run wide and the grass drags you down; lean on the wall and you bounce
off it. Cross the chequered line after three laps and the results table shows
every driver's time and best lap.

## Layout

- `game/index.html` — the page; `game/src/` holds the game, one file per job:
  `config.js` (tunables, tracks, cars), `random.js` (seeded RNG), `track.js`
  (spline centreline, curvature, checkpoints), `physics.js` (car movement,
  drift, walls, laps), `ai.js` (racing line, corner speed, rubber-banding),
  `audio.js` (synthesised engine, skid and beeps), `input.js` (keyboard &
  mouse), `world.js` (race phases, standings, collisions, results),
  `render.js` (static circuit layer, cars, HUD, menus), `shots.js`
  (deterministic screenshot scenes), `main.js` (boot and the game loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.
- `shots.json` — the four deterministic screenshot scenes (`?shot=race|start|drift|finish`).
- `serve.ts` — a tiny static server for local play-testing.
