// Everything the eye sees: a pre-rendered static layer (grass, asphalt, kerbs, start line,
// grandstand, trees) drawn once per track, then the moving parts — skid marks, smoke, cars —
// and the HUD, menus and results on top. The HUD panels sit in the corners, on grass, so the
// road is never covered.
import { CARS, LAPS_TO_WIN, RACERS, TRACKS, UI, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, formatTime, positionOf, standings } from './world.js';
import { SAMPLES } from './track.js';
import { makeRandom, randomRange } from './random.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function edgePoints(track, offset) {
  const pts = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const p = track.points[i];
    const a = track.angles[i];
    pts.push([p[0] - Math.sin(a) * offset, p[1] + Math.cos(a) * offset]);
  }
  return pts;
}

function strokePolyline(ctx, pts, width, colour) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** The static picture of one track: everything that never moves. Built once, blitted per frame. */
function buildStaticLayer(track, seed) {
  const layer = document.createElement('canvas');
  layer.width = VIEW_WIDTH;
  layer.height = VIEW_HEIGHT;
  const ctx = layer.getContext('2d');
  const rand = makeRandom(seed * 101 + 5);

  // Grass with mow stripes and speckles.
  ctx.fillStyle = UI.grassLight;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  for (let y = 0; y < VIEW_HEIGHT; y += 80) {
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, VIEW_WIDTH, 40);
  }
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rand() * VIEW_WIDTH, rand() * VIEW_HEIGHT, 3, 3);
  }

  // Run-off: a gravel-coloured halo under the asphalt.
  strokePolyline(ctx, track.points, track.def.width + 26, '#8a7f5e');
  // Asphalt.
  strokePolyline(ctx, track.points, track.def.width, UI.asphalt);
  // Centre dashes.
  ctx.setLineDash([20, 26]);
  strokePolyline(ctx, track.points, 3, 'rgba(255,255,255,0.4)');
  ctx.setLineDash([]);
  // Edge lines.
  strokePolyline(ctx, edgePoints(track, track.halfWidth - 5), 3, UI.asphaltEdge);
  strokePolyline(ctx, edgePoints(track, -(track.halfWidth - 5)), 3, UI.asphaltEdge);

  // Kerbs on the outside of the sharp corners: alternating red and white blocks.
  const half = track.halfWidth;
  let i = 0;
  while (i < SAMPLES) {
    if (track.curvature[i] <= 0.0032) {
      i += 1;
      continue;
    }
    let j = i;
    let turn = 0;
    while (j < i + 200 && track.curvature[j % SAMPLES] > 0.0022) {
      const a = track.angles[j % SAMPLES];
      const b = track.angles[(j + 1) % SAMPLES];
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
      j += 1;
    }
    const side = turn > 0 ? -1 : 1;
    const edge = edgePoints(track, side * (half + 2));
    let run = 0;
    let red = true;
    ctx.lineWidth = 11;
    ctx.lineCap = 'butt';
    for (let k = i; k < j; k += 1) {
      const a = edge[k % SAMPLES];
      const b = edge[(k + 1) % SAMPLES];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = red ? UI.kerbRed : UI.kerbWhite;
      ctx.stroke();
      run += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (run > 16) {
        run = 0;
        red = !red;
      }
    }
    i = j;
  }

  // Start/finish: a checkered band across the road at the start line.
  const s = track.points[track.startIndex];
  const a = track.angles[track.startIndex];
  const px = Math.cos(a);
  const py = Math.sin(a);
  const nx = -py;
  const ny = px;
  const cell = 9;
  const cols = Math.floor(track.def.width / cell);
  ctx.save();
  ctx.translate(s[0], s[1]);
  ctx.rotate(a);
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-track.def.width / 2 + col * cell, -cell + row * cell, cell, cell);
    }
  }
  ctx.restore();
  // Gantry over the start line.
  ctx.save();
  ctx.translate(s[0], s[1]);
  ctx.rotate(a);
  ctx.fillStyle = '#22262d';
  ctx.fillRect(-track.def.width / 2 - 14, -10, 10, 20);
  ctx.fillRect(track.def.width / 2 + 4, -10, 10, 20);
  ctx.fillStyle = '#ffc233';
  ctx.fillRect(-track.def.width / 2 - 14, -34, track.def.width + 28, 24);
  ctx.fillStyle = '#16181d';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX RIDGE GP', 0, -22);
  ctx.restore();

  // Grid slot markings: follow the centreline back from the line, like the cars do.
  const spacing = track.length / 600;
  for (let slot = 0; slot < RACERS; slot += 1) {
    const behind = 46 + slot * 42;
    const lane = slot % 2 === 0 ? -26 : 26;
    const index = (((track.startIndex - Math.round(behind / spacing)) % 600) + 600) % 600;
    const p = track.points[index];
    const ang = track.angles[index];
    const gx = p[0] - Math.sin(ang) * lane;
    const gy = p[1] + Math.cos(ang) * lane;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(ang);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-17, -9, 34, 18);
    ctx.restore();
  }

  // Trees and tyre stacks.
  for (const tree of track.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(tree.x + 3, tree.y + 4, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tree.shade < 0.5 ? '#2f5b26' : '#3a6e2e';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const stack of track.stacks) {
    ctx.fillStyle = '#20242a';
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Grandstand beside the start straight.
  const gx = s[0] + nx * (track.halfWidth + 78);
  const gy = s[1] + ny * (track.halfWidth + 78);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(a);
  ctx.fillStyle = '#2b313b';
  ctx.fillRect(-70, -26, 140, 52);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      ctx.fillStyle = ['#e8352c', '#f5f5f5', '#2c6fe8', '#f5a623'][(row * 12 + col) % 4];
      ctx.fillRect(-64 + col * 11, -20 + row * 15, 8, 10);
    }
  }
  ctx.restore();
  return layer;
}

/** Draw one car, top down, with steering front wheels and a number roundel. */
function drawCar(ctx, car, isPlayer, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -15, -8, 34, 20, 6);
  ctx.fill();
  // Wheels: the fronts turn with the steering, the rears stay straight.
  ctx.fillStyle = '#14161a';
  const steer = car.steerVisual || 0;
  for (const [wx, wy, front] of [[11, -10, true], [11, 10, true], [-11, -10, false], [-11, 10, false]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(steer * 0.45);
    roundRect(ctx, -5, -3, 10, 6, 2);
    ctx.fill();
    ctx.restore();
  }
  // Body.
  ctx.fillStyle = car.dark;
  roundRect(ctx, -17, -9, 36, 18, 7);
  ctx.fill();
  ctx.fillStyle = car.colour;
  roundRect(ctx, -16, -8, 34, 16, 6);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(8, -2, 8, 4);
  ctx.fillStyle = '#101318';
  roundRect(ctx, -4, -6, 12, 12, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,210,255,0.85)';
  roundRect(ctx, -2, -5, 7, 10, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.dark;
  ctx.fillRect(-18, -10, 4, 20);
  // Number roundel.
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath();
  ctx.arc(-8, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16181d';
  ctx.font = 'bold 8px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -8, 0.5);
  ctx.restore();

  if (isPlayer) {
    const bob = Math.sin(time * 4) * 2;
    ctx.fillStyle = UI.accent;
    ctx.beginPath();
    ctx.moveTo(car.x - 7, car.y - 30 + bob);
    ctx.lineTo(car.x + 7, car.y - 30 + bob);
    ctx.lineTo(car.x, car.y - 20 + bob);
    ctx.closePath();
    ctx.fill();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = UI.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = UI.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

/** The HUD during a race: lap, position, speed, times and the live standings. */
function drawHud(ctx, world, time) {
  const { player } = world;
  const pos = positionOf(world, player);
  const speedKmh = Math.round(Math.abs(player.vx * Math.cos(player.angle) + player.vy * Math.sin(player.angle)) * 0.55);

  panel(ctx, 16, 14, 250, 108);
  text(ctx, `LAP ${Math.min(player.lap + 1, LAPS_TO_WIN)}/${LAPS_TO_WIN}`, 32, 48, 30, UI.text);
  text(ctx, `P${pos} / ${RACERS}`, 32, 82, 20, pos === 1 ? UI.accent : UI.dim);
  text(ctx, formatTime(world.raceTime), 32, 108, 20, UI.dim);

  panel(ctx, VIEW_WIDTH - 266, 14, 250, 108);
  text(ctx, `${speedKmh}`, VIEW_WIDTH - 36, 72, 52, UI.text, 'right');
  text(ctx, 'km/h', VIEW_WIDTH - 36, 100, 16, UI.dim, 'right');
  const speedFrac = Math.min(1, speedKmh / 235);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, VIEW_WIDTH - 250, 112, 218, 6, 3);
  ctx.fill();
  ctx.fillStyle = player.offTrack ? '#e8352c' : UI.accent;
  roundRect(ctx, VIEW_WIDTH - 250, 112, 218 * speedFrac, 6, 3);
  ctx.fill();

  panel(ctx, 16, VIEW_HEIGHT - 118, 250, 104);
  text(ctx, 'LAST LAP', 32, VIEW_HEIGHT - 88, 13, UI.dim);
  text(ctx, formatTime(player.lastLap), 150, VIEW_HEIGHT - 88, 16, UI.text);
  text(ctx, 'BEST LAP', 32, VIEW_HEIGHT - 60, 13, UI.dim);
  text(ctx, formatTime(player.bestLap), 150, VIEW_HEIGHT - 60, 16, UI.accent);
  text(ctx, 'TOP SPEED', 32, VIEW_HEIGHT - 32, 13, UI.dim);
  text(ctx, `${Math.round(player.topSpeed * 0.55)} km/h`, 150, VIEW_HEIGHT - 32, 16, UI.text);

  const order = standings(world);
  // A slim strip across the top centre: the road's top edge never reaches y < 90 on any track.
  const stripW = 640;
  const stripX = VIEW_WIDTH / 2 - stripW / 2;
  panel(ctx, stripX, 14, stripW, 44);
  let sx = stripX + 18;
  text(ctx, 'FIELD', sx, 42, 12, UI.dim);
  sx += 52;
  order.forEach((car, i) => {
    const isPlayer = car === player;
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(sx + 6, 36, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}`, sx + 16, 41, 14, isPlayer ? UI.accent : UI.dim);
    const name = car.name === 'You' ? 'You' : car.name.split(' ')[0];
    text(ctx, name, sx + 30, 41, 14, isPlayer ? UI.text : UI.dim);
    sx += 30 + ctx.measureText(name).width + 22;
  });

  if (player.offTrack && world.phase === PHASE_RACING) {
    text(ctx, 'OFF TRACK', VIEW_WIDTH / 2, 745, 22, '#ff6b5e', 'center');
  }
  if (world.phase === PHASE_RACING && world.raceTime < 6) {
    text(ctx, '↑ accelerate · ← → steer · SPACE drift · R reset · P pause', VIEW_WIDTH / 2, VIEW_HEIGHT - 16, 14, 'rgba(255,255,255,0.75)', 'center', 400);
  }
}

/** Big centre messages: countdown lights, GO, lap calls, FINISH. */
function drawCentre(ctx, world) {
  if (world.phase === PHASE_COUNTDOWN) {
    const cx = VIEW_WIDTH / 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx - 56 + i * 56, 300, 26, 0, Math.PI * 2);
      ctx.fillStyle = i < world.lights ? '#ff2e1f' : 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    text(ctx, world.lights > 0 ? String(4 - world.lights) : 'READY', cx, 380, 44, UI.text, 'center');
    return;
  }
  if (world.flash && world.raceTime < world.flash.until) {
    const alpha = Math.min(1, (world.flash.until - world.raceTime) * 2);
    ctx.globalAlpha = alpha;
    text(ctx, world.flash.text, VIEW_WIDTH / 2, 300, 64, UI.accent, 'center');
    ctx.globalAlpha = 1;
  }
}

/** The title screen: track and car cards over the live grid. */
function drawTitle(ctx, world, buttons) {
  ctx.fillStyle = 'rgba(8, 12, 16, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  text(ctx, 'APEX RIDGE GP', VIEW_WIDTH / 2, 108, 64, UI.text, 'center');
  text(ctx, 'Six cars. Three laps. One finish line.', VIEW_WIDTH / 2, 146, 20, UI.dim, 'center', 400);
  text(ctx, 'CHOOSE YOUR TRACK', VIEW_WIDTH / 2, 196, 15, UI.accent, 'center');
  TRACKS.forEach((track, i) => {
    const x = 190 + i * 310;
    const y = 210;
    const selected = world.selection.track === i;
    ctx.fillStyle = selected ? 'rgba(255,194,51,0.16)' : UI.panel;
    roundRect(ctx, x, y, 280, 96, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? UI.accent : UI.panelEdge;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    text(ctx, track.name, x + 16, y + 32, 20, UI.text);
    text(ctx, track.blurb, x + 16, y + 58, 12, UI.dim, 'left', 400);
    text(ctx, `${i + 1}`, x + 262, y + 32, 16, UI.dim, 'right');
    buttons.push({ id: `track:${i}`, x, y, w: 280, h: 96 });
  });
  text(ctx, 'CHOOSE YOUR CAR', VIEW_WIDTH / 2, 348, 15, UI.accent, 'center');
  CARS.forEach((car, i) => {
    const x = 190 + i * 310;
    const y = 362;
    const selected = world.selection.car === i;
    ctx.fillStyle = selected ? 'rgba(255,194,51,0.16)' : UI.panel;
    roundRect(ctx, x, y, 280, 96, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? UI.accent : UI.panelEdge;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(x + 28, y + 30, 12, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, car.name, x + 52, y + 36, 20, UI.text);
    text(ctx, car.blurb, x + 16, y + 66, 12, UI.dim, 'left', 400);
    buttons.push({ id: `car:${i}`, x, y, w: 280, h: 96 });
  });
  const bx = VIEW_WIDTH / 2 - 130;
  const by = 492;
  ctx.fillStyle = UI.accent;
  roundRect(ctx, bx, by, 260, 56, 12);
  ctx.fill();
  text(ctx, 'START RACE  ⏎', VIEW_WIDTH / 2, by + 37, 22, '#16181d', 'center');
  buttons.push({ id: 'start', x: bx, y: by, w: 260, h: 56 });
  text(ctx, 'Arrows / WASD drive · Space drifts · P pauses · M mutes · R resets to the road', VIEW_WIDTH / 2, 596, 14, UI.dim, 'center', 400);
  text(ctx, 'You start last. Fight through the field — the pack stays close all race.', VIEW_WIDTH / 2, 624, 14, UI.dim, 'center', 400);
}

/** The results table after the chequered flag. */
function drawResults(ctx, world, buttons) {
  ctx.fillStyle = 'rgba(8, 12, 16, 0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const me = world.results.findIndex((r) => r.name === 'You');
  text(ctx, me === 0 ? 'YOU WIN!' : `P${me + 1} — RACE COMPLETE`, VIEW_WIDTH / 2, 120, 52, me === 0 ? UI.accent : UI.text, 'center');
  text(ctx, `${TRACKS[world.trackIndex].name} · ${CARS[world.carIndex].name} · ${LAPS_TO_WIN} laps`, VIEW_WIDTH / 2, 156, 18, UI.dim, 'center', 400);
  panel(ctx, VIEW_WIDTH / 2 - 300, 190, 600, 60 + world.results.length * 34);
  text(ctx, 'POS', VIEW_WIDTH / 2 - 280, 224, 14, UI.dim);
  text(ctx, 'DRIVER', VIEW_WIDTH / 2 - 230, 224, 14, UI.dim);
  text(ctx, 'BEST LAP', VIEW_WIDTH / 2 + 90, 224, 14, UI.dim);
  text(ctx, 'TIME', VIEW_WIDTH / 2 + 210, 224, 14, UI.dim);
  world.results.forEach((row, i) => {
    const y = 224 + 34 + i * 34;
    const isPlayer = row.name === 'You';
    text(ctx, `${i + 1}`, VIEW_WIDTH / 2 - 280, y, 18, isPlayer ? UI.accent : UI.text);
    ctx.fillStyle = row.colour;
    ctx.beginPath();
    ctx.arc(VIEW_WIDTH / 2 - 246, y - 6, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, row.name, VIEW_WIDTH / 2 - 230, y, 18, isPlayer ? UI.text : UI.dim);
    text(ctx, formatTime(row.bestLap), VIEW_WIDTH / 2 + 90, y, 16, UI.text);
    text(ctx, row.finished ? formatTime(row.time) : 'DNF', VIEW_WIDTH / 2 + 210, y, 16, row.finished ? UI.text : UI.dim);
  });
  const bx = VIEW_WIDTH / 2 - 130;
  const by = 190 + 60 + world.results.length * 34 + 24;
  ctx.fillStyle = UI.accent;
  roundRect(ctx, bx, by, 260, 52, 12);
  ctx.fill();
  text(ctx, 'RACE AGAIN  (R)', VIEW_WIDTH / 2, by + 34, 20, '#16181d', 'center');
  buttons.push({ id: 'again', x: bx, y: by, w: 260, h: 52 });
  text(ctx, 'T — back to the title screen', VIEW_WIDTH / 2, by + 84, 14, UI.dim, 'center', 400);
}

/** Build a renderer for one canvas. Keeps a static layer per track object. */
export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const layers = new Map();
  const buttons = [];

  function layerFor(world) {
    let layer = layers.get(world.track);
    if (!layer) {
      layer = buildStaticLayer(world.track, world.seed);
      layers.set(world.track, layer);
    }
    return layer;
  }

  return {
    buttons,
    draw(world, time, paused) {
      buttons.length = 0;
      ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      ctx.drawImage(layerFor(world), 0, 0);
      // Skid marks, fading.
      for (const skid of world.skids) {
        ctx.strokeStyle = `rgba(15,15,15,${skid.a.toFixed(3)})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(skid.x1, skid.y1);
        ctx.lineTo(skid.x2, skid.y2);
        ctx.stroke();
      }
      // Smoke.
      for (const puff of world.smoke) {
        ctx.fillStyle = `rgba(220,220,220,${puff.a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cars, backmarkers first so the leaders draw on top.
      const order = [...world.cars].sort((a, b) => a.lap * SAMPLES + a.sampleIndex - (b.lap * SAMPLES + b.sampleIndex));
      for (const car of order) drawCar(ctx, car, car === world.player, time);
      if (world.phase === PHASE_RACING || world.phase === PHASE_COUNTDOWN) drawHud(ctx, world, time);
      drawCentre(ctx, world);
      if (world.phase === PHASE_TITLE) drawTitle(ctx, world, buttons);
      if (world.phase === PHASE_FINISHED) drawResults(ctx, world, buttons);
      if (paused && world.phase === PHASE_RACING) {
        ctx.fillStyle = 'rgba(8, 12, 16, 0.55)';
        ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
        text(ctx, 'PAUSED', VIEW_WIDTH / 2, 380, 56, UI.text, 'center');
        text(ctx, 'P — resume · R — restart · T — title', VIEW_WIDTH / 2, 424, 18, UI.dim, 'center', 400);
      }
    },
  };
}
