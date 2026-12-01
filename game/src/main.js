// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, paused, game over and win.
//
// ?seed=N fixes the world. ?shot=cover|night|build|title (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { CAMP, RABBIT, STEP, VIEW, WORLD } from './config.js';
import { createWorld } from './world.js';
import { createPlayer, stepPlayer, stepGather, stepMeters, nearestGatherable, eat, computeInLight, computeNearFire } from './player.js';
import { spawnWolves, stepWolves } from './enemies.js';
import { createInventory, createStructures, craft, cookAtFire, lightBeacon } from './craft.js';
import { createClock, stepClock } from './daynight.js';
import { ensureAudio, sfxChop, sfxPickup, sfxEat, sfxCraft, sfxError, sfxGrowl, sfxBite, sfxBeacon, sfxWin, sfxNight, startCrackle } from './audio.js';
import { createParticles, stepParticles, spawnEmber, spawnLeaf, spawnFirefly, spawnSmoke, burstSparks } from './particles.js';
import { createRenderer, draw, updateCamera, addShake, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

/** The whole game in one object: world, player, clock, inventory, wolves. */
export function createGame(seedValue) {
  const world = createWorld(seedValue);
  return {
    seed: seedValue,
    world,
    player: createPlayer(),
    clock: createClock(),
    inventory: createInventory(),
    structures: createStructures(),
    wolves: [],
    particles: createParticles(),
    popups: [],
    banners: [],
    flags: { inLight: false, torchLit: false, craftOpen: false, potMeat: 0, nightSpawned: false, won: false, winTimer: 0 },
    camera: null,
    renderer: null,
    emberTimer: 0,
    leafTimer: 0,
    fireflyTimer: 0,
    time: 0,
  };
}

const state = createGame(seed);
const renderer = createRenderer(canvas);
state.renderer = renderer;
state.camera = renderer;
// Title pose: the forager stands below the fire until the game starts;
// startGame builds a fresh game, so this never leaks into play.
state.player.x = CAMP.x + 30;
state.player.y = CAMP.y + 190;

function addPopup(text, x, y) {
  state.popups.push({ text, x, y, life: 1.1, maxLife: 1.1 });
  if (state.popups.length > 6) state.popups.shift();
}

function addBanner(text, sub) {
  state.banners.push({ text, sub: sub || '', life: 3.2, maxLife: 3.2 });
}

function announce(message) {
  status.textContent = message;
}

/** Rabbit AI: idle, graze, flee from the player. D4: flee 210, radius 100. */
function stepRabbits(dt) {
  const p = state.player;
  for (const rabbit of state.world.rabbits) {
    if (rabbit.hp <= 0) continue;
    rabbit.timer -= dt;
    const d = Math.hypot(rabbit.x - p.x, rabbit.y - p.y);
    if (d < RABBIT.fleeRadius) rabbit.state = 'flee';
    else if (rabbit.timer <= 0) {
      rabbit.state = rabbit.state === 'idle' ? 'graze' : 'idle';
      rabbit.timer = 1 + Math.random() * 2;
    }
    if (rabbit.state === 'flee') {
      const len = d || 1;
      rabbit.vx = ((rabbit.x - p.x) / len) * RABBIT.fleeSpeed;
      rabbit.vy = ((rabbit.y - p.y) / len) * RABBIT.fleeSpeed;
      rabbit.x += rabbit.vx * dt;
      rabbit.y += rabbit.vy * dt;
      rabbit.x = Math.max(30, Math.min(WORLD.width - 30, rabbit.x));
      rabbit.y = Math.max(30, Math.min(WORLD.height - 30, rabbit.y));
      if (d > RABBIT.calmDistance) rabbit.state = 'idle';
    } else if (rabbit.state === 'graze') {
      rabbit.x += Math.sin(state.time * 2 + rabbit.y) * 6 * dt;
    }
  }
}

/** One fixed step of the whole game while playing. `input` is read once per
 * frame by the caller and passed in — never re-read here, or one-shot
 * actions (E, C, Q, digits) would be consumed before this step sees them. */
function stepGame(dt, input) {
  state.time += dt;
  const player = state.player;

  if (state.flags.craftOpen) {
    handleCraftKeys(input);
  } else {
    stepPlayer(player, input, dt, state.world);
  }

  // Gather: hold E or click to work the nearest thing in range.
  if (input.gatherHeld && !state.flags.craftOpen) {
    if (!player.gatherTarget) {
      const target = nearestGatherable(state);
      if (target) {
        player.gatherTarget = target;
        player.gatherProgress = 0;
      }
    }
    const done = stepGather(state, dt);
    if (done) {
      addPopup(done, player.x, player.y - 60);
      sfxChop();
      const t = player.gatherTarget;
      if (t) burstSparks(state.particles, t.node.x, t.node.y, '#ffd76a');
      if (t && t.node.hp <= 0) {
        sfxPickup();
        player.gatherTarget = null;
      }
    }
  } else if (player.gatherTarget) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
  }

  // Eat keys: 1 berry, 2 raw meat, 3 cooked meat.
  if (input.eatBerry) {
    const msg = eat(state, 'berry');
    if (msg) { addPopup(msg, player.x, player.y - 60); sfxEat(); }
  }
  if (input.eatMeat) {
    const msg = eat(state, 'meat');
    if (msg) { addPopup(msg, player.x, player.y - 60); sfxEat(); }
  }
  if (input.eatCooked) {
    const msg = eat(state, 'cooked');
    if (msg) { addPopup(msg, player.x, player.y - 60); sfxEat(); }
  }
  // Cook at the fire with F.
  if (input.cook) {
    const msg = cookAtFire(state);
    if (msg) { addPopup(msg, player.x, player.y - 60); sfxEat(); }
  }
  // Craft menu with C, craft with 1-5 inside it.
  if (input.toggleCraft) {
    state.flags.craftOpen = !state.flags.craftOpen;
    sfxCraft();
  }
  // Torch toggle with Q.
  if (input.toggleTorch && state.inventory.torch > 0) {
    state.flags.torchLit = !state.flags.torchLit;
    sfxCraft();
  }
  // Beacon: E near the beacon spot lights it on Day 5.
  if (input.interact) {
    const dBeacon = Math.hypot(player.x - (CAMP.x + 150), player.y - (CAMP.y - 110));
    if (state.structures.beacon && dBeacon < 120) {
      const msg = lightBeacon(state);
      if (msg) {
        addPopup(msg, player.x, player.y - 60);
        if (state.structures.beaconLit) sfxBeacon();
        else sfxError();
      }
    }
  }

  // Clock and phase changes.
  const change = stepClock(state.clock, dt);
  if (change === 'dusk') {
    addBanner(`DUSK — DAY ${state.clock.day}`, 'The wolves will be out soon');
    sfxGrowl();
  } else if (change === 'night') {
    addBanner(`NIGHT ${state.clock.day} — STAY IN THE LIGHT`, 'The dark bites beyond the fire');
    sfxNight();
    spawnWolves(state);
    state.flags.nightSpawned = true;
  } else if (change === 'dawn') {
    state.wolves = [];
    state.flags.nightSpawned = false;
    if (state.clock.day > 5 && !state.structures.beaconLit) {
      // Day 6 with no beacon: the rescue has passed; the game ends.
      state.flags.won = false;
      clearStepFlags();
      return 'over';
    }
    addBanner(`DAY ${state.clock.day}`, state.clock.day >= 5 ? 'Light the beacon — today is the day' : 'Gather, craft, be ready for night');
  }

  // Wolves.
  if (state.wolves.length > 0) {
    const bite = stepWolves(state, dt);
    if (bite) {
      addShake(renderer, 6);
      sfxBite();
      addPopup('-8', player.x, player.y - 60);
    }
  }

  stepRabbits(dt);
  state.flags.inLight = computeInLight(state);
  player.nearFire = computeNearFire(state);
  stepMeters(state, dt);
  stepParticles(state.particles, dt);

  // Ambient particles: embers and smoke off the fire, leaves by day,
  // fireflies by night.
  state.emberTimer -= dt;
  if (state.structures.campfire && state.emberTimer <= 0) {
    spawnEmber(state.particles, CAMP.x, CAMP.y - 10);
    if (Math.random() < 0.4) spawnSmoke(state.particles, CAMP.x, CAMP.y - 10);
    state.emberTimer = 0.12;
  }
  state.leafTimer -= dt;
  if (state.clock.phase === 'day' && state.leafTimer <= 0) {
    spawnLeaf(state.particles, player.x + (Math.random() - 0.5) * 900, player.y - 300);
    state.leafTimer = 0.7;
  }
  state.fireflyTimer -= dt;
  if (state.clock.phase === 'night' && state.fireflyTimer <= 0) {
    spawnFirefly(state.particles, CAMP.x + (Math.random() - 0.5) * 500, CAMP.y + (Math.random() - 0.5) * 400);
    state.fireflyTimer = 0.5;
  }

  // Popups and banners fade.
  for (const pop of state.popups) pop.life -= dt;
  state.popups = state.popups.filter((p) => p.life > 0);
  for (const b of state.banners) b.life -= dt;
  state.banners = state.banners.filter((b) => b.life > 0);

  // Win: beacon lit, rescue arrives after a short wait.
  if (state.structures.beaconLit) {
    state.flags.winTimer += dt;
    if (state.flags.winTimer > 1.6) {
      state.flags.won = true;
      clearStepFlags();
      return 'win';
    }
  }
  if (player.health <= 0) {
    clearStepFlags();
    return 'over';
  }
  updateCamera(renderer, player, dt);
  clearStepFlags();
  return null;
}

/** Craft keys 1-5 while the menu is open. */
function handleCraftKeys(input) {
  const ids = ['axe', 'campfire', 'torch', 'palisade', 'beacon'];
  for (let i = 0; i < ids.length; i += 1) {
    if (input.craftSlot === i + 1) {
      const msg = craft(state, ids[i]);
      if (msg) {
        addPopup(msg, state.player.x, state.player.y - 60);
        sfxCraft();
        if (ids[i] === 'campfire') startCrackle();
      } else {
        sfxError();
      }
      state.flags.craftOpen = false;
    }
  }
}

// ---- input: held keys + one-shot action flags, read via event.code ----
const keys = new Set();
const mouse = { x: 0, y: 0, down: false };
const oneShot = { interact: false, toggleCraft: false, toggleTorch: false, cook: false, eatBerry: false, eatMeat: false, eatCooked: false, craftSlot: 0, confirm: false, pause: false, restart: false };

/** An empty input for scripted time advances: no keys, no actions. */
function blankInput() {
  return {
    left: false, right: false, up: false, down: false, sprint: false,
    gatherHeld: false, interact: false, toggleCraft: false, toggleTorch: false,
    cook: false, eatBerry: false, eatMeat: false, eatCooked: false,
    craftSlot: 0, confirm: false, pause: false, restart: false,
  };
}

function readInput() {
  // Held keys plus one-shot flags. Nothing is cleared here: a one-shot flag
  // must survive until a step actually runs with it — clearing it in the
  // frame that reads it would drop the action whenever the accumulator is
  // short of a step that frame. stepGame clears the step flags after using
  // them; the frame loop clears the frame flags after the screen handling.
  return {
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    up: keys.has('KeyW') || keys.has('ArrowUp'),
    down: keys.has('KeyS') || keys.has('ArrowDown'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    gatherHeld: keys.has('KeyE') || mouse.down,
    interact: oneShot.interact,
    toggleCraft: oneShot.toggleCraft,
    toggleTorch: oneShot.toggleTorch,
    cook: oneShot.cook,
    eatBerry: oneShot.eatBerry,
    eatMeat: oneShot.eatMeat,
    eatCooked: oneShot.eatCooked,
    craftSlot: oneShot.craftSlot,
    confirm: oneShot.confirm,
    pause: oneShot.pause,
    restart: oneShot.restart,
  };
}

/** Clear the step-level one-shot flags after a step has used them. */
function clearStepFlags() {
  oneShot.interact = false;
  oneShot.toggleCraft = false;
  oneShot.toggleTorch = false;
  oneShot.cook = false;
  oneShot.eatBerry = false;
  oneShot.eatMeat = false;
  oneShot.eatCooked = false;
  oneShot.craftSlot = 0;
}

/** Clear the frame-level one-shot flags after the screen handling used them. */
function clearFrameFlags() {
  oneShot.confirm = false;
  oneShot.pause = false;
  oneShot.restart = false;
}

function bindInput() {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyE') oneShot.interact = true;
    if (event.code === 'KeyC') oneShot.toggleCraft = true;
    if (event.code === 'KeyQ') oneShot.toggleTorch = true;
    if (event.code === 'KeyF') oneShot.cook = true;
    // Digits do double duty: inside the craft menu they pick a recipe (1-5),
    // outside it 1-3 eat. The menu state at keypress time decides.
    if (event.code.startsWith('Digit')) {
      const n = Number(event.code.slice(5));
      if (state.flags.craftOpen && n >= 1 && n <= 5) oneShot.craftSlot = n;
      else if (n === 1) oneShot.eatBerry = true;
      else if (n === 2) oneShot.eatMeat = true;
      else if (n === 3) oneShot.eatCooked = true;
    }
    if (event.code === 'Enter' || event.code === 'Space') oneShot.confirm = true;
    if (event.code === 'Escape') oneShot.pause = true;
    if (event.code === 'KeyR') oneShot.restart = true;
    ensureAudio();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  canvas.addEventListener('mousedown', (event) => {
    mouse.down = true;
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    oneShot.confirm = true;
    ensureAudio();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
}

let screen = SCREEN_TITLE;

function startGame() {
  const fresh = createGame(seed);
  Object.assign(state, fresh);
  state.renderer = renderer;
  state.camera = renderer;
  renderer.camX = CAMP.x - VIEW.width / 2;
  renderer.camY = CAMP.y - VIEW.height / 2;
  screen = SCREEN_PLAY;
  announce('Playing. Gather wood, stone and berries before night.');
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    draw(renderer, state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  bindInput();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const input = readInput();
    if (input.confirm && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (input.restart && (screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (input.pause && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (input.pause && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    clearFrameFlags();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        // Fresh input per step: a one-shot flag belongs to the first step
        // that runs with it. Reusing the frame's snapshot would let a second
        // step in the same frame re-fire it (a C press toggling the menu
        // open and then shut again in one frame).
        const result = stepGame(STEP, readInput());
        accumulator -= STEP;
        if (result === 'over') {
          screen = SCREEN_OVER;
          announce(`The dark took you. You survived ${state.clock.day - 1} days.`);
          break;
        }
        if (result === 'win') {
          screen = SCREEN_WIN;
          sfxWin();
          announce(`Rescued on Day ${state.clock.day}.`);
          break;
        }
      }
    } else {
      accumulator = 0;
      if (screen === SCREEN_TITLE) {
        state.time += 1 / 60;
        stepParticles(state.particles, 1 / 60);
        if (Math.random() < 0.02) spawnEmber(state.particles, CAMP.x, CAMP.y - 10);
      }
    }
    draw(renderer, state, screen);
  }

  announce('EMBERFALL. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

// ---- test hooks: deterministic playtesting without touching the game ----
window.__GAME__ = {
  state,
  get screen() { return screen; },
  advanceTime(seconds) {
    const steps = Math.floor(seconds / STEP);
    for (let i = 0; i < steps; i += 1) {
      const result = stepGame(STEP, blankInput());
      if (result === 'over') { screen = SCREEN_OVER; return 'over'; }
      if (result === 'win') { screen = SCREEN_WIN; return 'win'; }
    }
    return screen;
  },
  setDay(day, time) {
    state.clock.day = day;
    state.clock.time = time;
    state.clock.phase = time < 100 ? 'day' : time < 120 ? 'dusk' : 'night';
    state.clock.phaseT = 0;
    if (state.clock.phase === 'night' && state.wolves.length === 0) spawnWolves(state);
  },
  give(items) {
    for (const [k, v] of Object.entries(items)) state.inventory[k] = (state.inventory[k] ?? 0) + v;
  },
  teleport(x, y) {
    state.player.x = x;
    state.player.y = y;
    renderer.camX = Math.max(0, Math.min(WORLD.width - VIEW.width, x - VIEW.width / 2));
    renderer.camY = Math.max(0, Math.min(WORLD.height - VIEW.height, y - VIEW.height / 2));
  },
  start() { startGame(); },
  render_game_to_text() {
    const p = state.player;
    return [
      `screen=${screen}`,
      `day=${state.clock.day} time=${state.clock.time.toFixed(1)} phase=${state.clock.phase}`,
      `player=(${p.x.toFixed(0)},${p.y.toFixed(0)}) hp=${p.health.toFixed(0)} hunger=${p.hunger.toFixed(0)} stamina=${p.stamina.toFixed(0)}`,
      `inv=wood:${state.inventory.wood} stone:${state.inventory.stone} berry:${state.inventory.berry} fiber:${state.inventory.fiber} meat:${state.inventory.meat} cooked:${state.inventory.cooked} axe:${state.inventory.axe} torch:${state.inventory.torch}`,
      `campfire=${state.structures.campfire} palisade=${state.structures.palisade} beacon=${state.structures.beacon} beaconLit=${state.structures.beaconLit}`,
      `wolves=${state.wolves.length} inLight=${state.flags.inLight}`,
    ].join('\n');
  },
};

if (shot) runShot(shot);
else runGame();
