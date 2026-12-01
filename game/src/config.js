// EMBERFALL — every tuning number lives here. The playtest, not a feeling,
// decides whether a number is right; change a value here and nothing else.
// Canvas is the frame: 1280x720. The world is bigger than the frame.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1600 };
export const STEP = 1 / 60;

// One full day: 150 s (day 100 s / dusk 20 s / night 30 s). A day fits a playtest.
export const DAY_LENGTH = 150;
export const DAY_PARTS = { day: 100, dusk: 20, night: 30 };
export const DAYS_TO_WIN = 5;

// The forager.
export const PLAYER = {
  radius: 20,
  walkSpeed: 175,
  sprintSpeed: 265,
  gatherRange: 150,
  gatherTime: 0.55, // seconds per gather swing without an axe
  axeGatherTime: 0.3,
  sprintDrain: 22, // stamina per second
  chopStamina: 9,
  staminaRegen: 16, // per second; doubled near the campfire
  catchRange: 110,
  drawScale: 3.75, // visual only; the collision radius stays 20 px
};

// Meters. Hunger 100 -> 0 in about 6 minutes, so food matters from day 1.
export const METERS = {
  healthMax: 100,
  hungerMax: 100,
  staminaMax: 100,
  hungerDrain: 100 / 360, // per second
  starveDamage: 1, // HP per second while hunger is 0
  darknessDamage: 2, // HP per second outside firelight at night
  wolfDamage: 8,
};

// What a gather gives. Wood is fuel AND wall AND torch material: every
// choice spends the same pile.
export const YIELDS = {
  pineWood: 2, // per chop
  rockStone: 1,
  bushBerries: 2,
  grassFiber: 1,
  rabbitMeat: 2,
};

// Food: berries now, or meat cooked at the fire for much more.
export const FOOD = {
  berry: 10,
  rawMeat: 6,
  cookedMeat: 30,
};

// Crafting: a chain, not a list. Each recipe answers a danger the night brings.
export const RECIPES = [
  { id: 'axe', name: 'Stone Axe', cost: { stone: 2, wood: 1 }, hint: 'Chop twice as fast' },
  { id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, hint: 'Light, warmth, cooking' },
  { id: 'torch', name: 'Torch', cost: { wood: 1, fiber: 1 }, hint: 'A small light that walks' },
  { id: 'palisade', name: 'Palisade', cost: { wood: 8 }, hint: 'Stakes wolves cannot cross' },
  { id: 'beacon', name: 'Signal Beacon', cost: { wood: 10, stone: 5, torch: 1 }, hint: 'Light it on Day 5 to be rescued' },
];

// The night's threat. One wolf the first night, one more each night, cap 4.
export const WOLF = {
  radius: 18,
  speed: 205, // slower than the player's sprint, faster than the walk
  damage: 8,
  attackCooldown: 1.0,
  firstNightCount: 1,
  perNightExtra: 1,
  maxCount: 4,
  stalkDistance: 300, // how far out wolves circle at dusk
  // Readability at small sizes: pale body, big eyes, strong rim, glow disc.
  // Top-5 fix: body lightened so it reads on dark ground at 300 px; the
  // alpha (night 4+) is a darker, redder reskin of the same wolf.
  body: '#3a3352',
  bodyDark: '#2c2544',
  alphaBody: '#4a2e3d',
  alphaBodyDark: '#38222e',
  alphaEye: '#ff7a3a',
  eyeCore: 6,
  eyeHalo: 16,
  eyeHaloAlpha: 0.6,
  rimWidth: 3,
  rimAlpha: 0.8,
};

// Rabbits: catchable, but skittish. Flee speed below the player's sprint so
// a chase can succeed; the trigger radius is small so they can be approached.
export const RABBIT = {
  fleeSpeed: 210,
  fleeRadius: 100,
  calmDistance: 160,
};

// Light is the game: the campfire's warm circle is the only safe ground.
// The flame breathes — the light radius pulses with it, never a dead disc.
export const LIGHT = {
  campfireRadius: 265,
  torchRadius: 130,
  shotMinDiameter: 420, // night shots must show a light circle this wide
  flicker: 0.05, // light-radius pulse amplitude
  torchFlicker: 0.08,
};

// Dusk is its own mood, not just less day: warm purple-orange, brief.
export const DUSK_TINT = { top: [72, 32, 96], topAlpha: 0.20, bottom: [255, 120, 40], bottomAlpha: 0.12 };

// The camp clearing: the one place that is yours. Everything built goes here.
export const CAMP = { x: 1280, y: 800, radius: 120 };
// The beacon stands on a cleared spot east of the fire, nothing tall near it.
export const BEACON_SPOT = { x: 1280 + 150, y: 800 - 110 };

export const PALETTE = {
  grass: '#3d6b34',
  grassDark: '#33592c',
  grassLight: '#4a7d3e',
  dirt: '#6b5233',
  dirtDark: '#54401f',
  pine: '#1e4d2a',
  pineDark: '#163d20',
  pineLight: '#2a6b38',
  trunk: '#4a3220',
  rock: '#8a8d94',
  rockDark: '#6e7178',
  berry: '#c0392b',
  pond: '#2e6f8e',
  pondLight: '#3a8ab0',
  fire: '#ff9a2e',
  fireCore: '#ffd76a',
  ember: '#ff6a1a',
  night: '#0a0e24',
  dusk: '#2a1e3f',
  wolfEye: '#ffb02e',
  player: '#4a5fd5',
  playerDark: '#33418f',
  hood: '#2c355e',
  hudBg: 'rgba(10, 12, 24, 0.72)',
  hudText: '#f2ead8',
  barHealth: '#d84a3a',
  barHunger: '#e8a13a',
  barStamina: '#4a9e5c',
  banner: '#ffd76a',
};
