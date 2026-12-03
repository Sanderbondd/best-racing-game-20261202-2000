// Tunables for Apex Ridge GP: canvas size, physics, the three tracks and the three cars.
// One file, one job: every number the rest of the game balances against lives here.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;
export const STEP = 1 / 60;
export const LAPS_TO_WIN = 3;
export const RACERS = 6;

/** How far ahead, in centreline samples, the autopilot and the AI look. */
export const LOOKAHEAD_SAMPLES = 26;

/**
 * A track is a closed loop of control points (world pixels, y down). The spline in track.js
 * smooths them into the centreline the cars race on. Keep every point at least 90 px from the
 * canvas edge so the HUD panels sit on grass, never on the road.
 */
export const TRACKS = [
  {
    id: 'sunset-oval',
    name: 'Sunset Oval',
    blurb: 'Flat out. Two long straights, four sweepers — a slipstreaming duel.',
    width: 104,
    points: [
      [300, 190], [640, 150], [980, 190], [1105, 400],
      [980, 615], [640, 655], [300, 615], [175, 400],
    ],
  },
  {
    id: 'ridge-circuit',
    name: 'Ridge Circuit',
    blurb: 'The home circuit. An S through the valley and a hairpin that bites.',
    width: 96,
    points: [
      [300, 195], [600, 150], [880, 195], [1050, 305],
      [1020, 480], [860, 600], [700, 555], [620, 660],
      [430, 650], [300, 540], [200, 420], [230, 280],
    ],
  },
  {
    id: 'harbour-loop',
    name: 'Harbour Loop',
    blurb: 'Street-circuit tight. Brake late, clip the kerbs, mind the walls.',
    width: 88,
    points: [
      [280, 250], [520, 165], [790, 175], [1010, 240],
      [1110, 400], [1000, 555], [800, 635], [610, 580],
      [470, 655], [280, 600], [185, 430], [220, 300],
    ],
  },
];

/**
 * The cars. Each one trades top speed for acceleration and grip, so the same track plays
 * differently: the Falcon flies on Sunset Oval, the Terrier claws back on Harbour Loop.
 * maxSpeed is px/s; the HUD shows it as km/h (x0.55).
 */
export const CARS = [
  {
    id: 'comet-s',
    name: 'Comet S',
    blurb: 'Balanced. Quick everywhere, master of nothing.',
    colour: '#e8352c', dark: '#8f130c', number: 7,
    maxSpeed: 400, accel: 300, brake: 520, grip: 5.2, turn: 2.55,
  },
  {
    id: 'falcon-gt',
    name: 'Falcon GT',
    blurb: 'Top speed 235 km/h. Slow to wake, unstoppable once rolling.',
    colour: '#2c6fe8', dark: '#123a8f', number: 21,
    maxSpeed: 428, accel: 258, brake: 500, grip: 4.6, turn: 2.35,
  },
  {
    id: 'terrier-r',
    name: 'Terrier R',
    blurb: 'Darts off the line and sticks in corners. Tops out early.',
    colour: '#f5a623', dark: '#9a5f04', number: 33,
    maxSpeed: 372, accel: 348, brake: 560, grip: 6.0, turn: 2.8,
  },
];

/** The AI field. Names and colours are original; the player starts last, behind all five. */
export const AI_DRIVERS = [
  { name: 'Mara Voss', colour: '#2fae5f', dark: '#14663a', number: 4, skill: 0.98, car: 0 },
  { name: 'Juno Park', colour: '#8e44e8', dark: '#4d1d8f', number: 12, skill: 0.96, car: 1 },
  { name: 'Theo Lind', colour: '#19b8c4', dark: '#0a5f68', number: 27, skill: 0.94, car: 2 },
  { name: 'Iris Cole', colour: '#e86aa8', dark: '#8f2a5e', number: 55, skill: 0.91, car: 1 },
  { name: 'Kai Osei', colour: '#7a8a99', dark: '#3c4a57', number: 88, skill: 0.89, car: 0 },
];

/** Physics shared by every car. */
export const PHYSICS = {
  reverseMax: 120,
  drag: 0.22,
  rollingDrag: 14,
  offTrackMax: 0.42,
  offTrackDrag: 0.9,
  driftGrip: 1.5,
  handbrakeGrip: 1.1,
  wallBounce: 0.55,
  carRadius: 15,
  carLength: 34,
  carWidth: 18,
};

/** HUD and menu colours. */
export const UI = {
  grassLight: '#5d8a46',
  grassDark: '#527c3d',
  asphalt: '#3a3f46',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2f2f2',
  panel: 'rgba(12, 16, 22, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f6f8',
  dim: '#aab4c0',
  accent: '#ffc233',
};
