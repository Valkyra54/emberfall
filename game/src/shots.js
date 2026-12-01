// The screenshot scenes behind ?shot=cover|night|build|title. Each one drives
// the real game forward with scripted inputs, then stages the exact frame the
// spec's shot plan asks for — same seed, same frame, every time.
import { CAMP, STEP } from './config.js';
import { craft } from './craft.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * Names: cover (day 1 chop), night (night 1 wolves at the fire), build
 * (day 3 dusk, the camp works), title. Any other name is the title scene.
 */
export function stageShot(name, state) {
  if (name === 'cover') return stageCover(state);
  if (name === 'night') return stageNight(state);
  if (name === 'build') return stageBuild(state);
  return stageTitle(state);
}

/** Day 1 morning: the forager mid-chop on a pine, WOOD +2 popping. */
function stageCover(state) {
  state.clock.day = 1;
  state.clock.time = 18;
  state.clock.phase = 'day';
  state.clock.phaseT = 18;
  // Put the player beside a pine east of camp, facing it, mid-swing.
  const pine = state.world.pines.find((p) => p.x > CAMP.x + 60 && p.x < CAMP.x + 320 && Math.abs(p.y - CAMP.y) < 120 && p.hp > 0)
    || state.world.pines[0];
  state.player.x = pine.x - 70;
  state.player.y = pine.y + 40;
  state.player.facing = 1;
  state.player.gatherTarget = { kind: 'pine', node: pine, dist: 80 };
  state.player.gatherProgress = 0.55;
  state.player.swingTimer = 0.1;
  state.inventory.wood = 2;
  state.inventory.stone = 1;
  state.inventory.berry = 2;
  state.inventory.fiber = 1;
  state.popups.push({ text: 'WOOD +2', x: pine.x, y: pine.y - 60, life: 0.9, maxLife: 1 });
  // A rabbit in open ground near the player, visible, not behind trees.
  const rabbit = state.world.rabbits[0];
  rabbit.x = state.player.x + 150;
  rabbit.y = state.player.y - 90;
  rabbit.state = 'idle';
  // Frame the shot on the player, clear of the HUD corners.
  state.renderer.camX = Math.max(0, Math.min(2560 - 1280, state.player.x - 640));
  state.renderer.camY = Math.max(0, Math.min(1600 - 720, state.player.y - 380));
  // Nit 5: fell pines whose trunks would show through the translucent
  // hotbar strip at the bottom of the frame (a felled pine draws as a low
  // stump, which the HUD covers cleanly). The chopped pine is far above
  // the strip, so the gather target is untouched.
  const stripTop = state.renderer.camY + 580;
  const stripBottom = state.renderer.camY + 720;
  for (const p of state.world.pines) {
    if (p.hp > 0 && p.y > stripTop && p.y < stripBottom) p.hp = 0;
  }
  return { screen: SCREEN_PLAY };
}

/**
 * Night 1: campfire lit, forager with torch, four wolves at the light's
 * edge — three pack wolves plus one alpha. Top-5 fix: wolves at radius
 * ~160 (inside the brightest firelight), drawn 1.4x / alpha 1.8x. D5 fix:
 * plausible leftovers in the hotbar.
 */
function stageNight(state) {
  state.clock.day = 1;
  state.clock.time = 132;
  state.clock.phase = 'night';
  state.clock.phaseT = 12;
  // Fund the crafts first, then leave plausible leftovers (D5 fix): the
  // campfire (5 wood + 3 stone) and torch (1 wood + 1 fiber) are paid for
  // out of this pile, leaving wood 2, stone 1, berry 2, axe 1.
  state.inventory.wood = 8;
  state.inventory.stone = 4;
  state.inventory.berry = 2;
  state.inventory.fiber = 1;
  state.inventory.meat = 0;
  state.inventory.cooked = 0;
  state.inventory.axe = 1;
  craft(state, 'campfire');
  craft(state, 'torch');
  state.flags.torchLit = true;
  state.player.x = CAMP.x + 60;
  state.player.y = CAMP.y + 70;
  state.player.facing = -1;
  state.player.hunger = 34;
  state.player.health = 86;
  // Four wolves, staged at radius ~160, inside the brightest firelight:
  // three pack wolves at 1.4x and one alpha at 1.8x. Angles keep every wolf
  // clear of the centre banner (screen y 190-254: no wolf in the top arc,
  // ears included) and clear of the player at screen (700, 430). Screen
  // positions (camp at 640, 360): alpha (-0.15) at (798, 336), pack 0.6 at
  // (772, 450), 1.7 at (619, 519), 2.6 at (503, 442).
  state.wolves = [];
  const packAngles = [0.6, 1.7, 2.6];
  for (let i = 0; i < 3; i += 1) {
    const a = packAngles[i];
    state.wolves.push({
      x: CAMP.x + Math.cos(a) * 160,
      y: CAMP.y + Math.sin(a) * 160,
      vx: 0, vy: 0, mode: 'stalk', cooldown: 0, lungeT: 0,
      lungeX: 0, lungeY: 0, growlT: 0, angle: a, scale: 1.4,
    });
  }
  const aa = -0.15;
  state.wolves.push({
    x: CAMP.x + Math.cos(aa) * 160,
    y: CAMP.y + Math.sin(aa) * 160,
    vx: 0, vy: 0, mode: 'stalk', cooldown: 0, lungeT: 0,
    lungeX: 0, lungeY: 0, growlT: 0, angle: aa, scale: 1.8, alpha: true,
  });
  state.banners.push({ text: 'NIGHT 1 — STAY IN THE LIGHT', sub: 'The dark bites beyond the fire', life: 2.2, maxLife: 2.2 });
  state.renderer.camX = Math.max(0, Math.min(2560 - 1280, CAMP.x - 640));
  state.renderer.camY = Math.max(0, Math.min(1600 - 720, CAMP.y - 360));
  return { screen: SCREEN_PLAY };
}

/** Day 3 dusk: fire, palisade ring, cooking pot with meat, beacon frame. */
function stageBuild(state) {
  state.clock.day = 3;
  state.clock.time = 112;
  state.clock.phase = 'dusk';
  state.clock.phaseT = 12;
  // Fund the whole camp first (campfire 5 wood + 3 stone, torch 1 + 1,
  // palisade 8 wood, beacon 10 wood + 5 stone + 1 torch), then set the
  // display pile to a plausible day-3 leftover.
  state.inventory.wood = 30;
  state.inventory.stone = 10;
  state.inventory.berry = 3;
  state.inventory.fiber = 2;
  state.inventory.meat = 1;
  state.inventory.cooked = 2;
  state.inventory.axe = 1;
  craft(state, 'campfire');
  craft(state, 'torch');
  craft(state, 'palisade');
  craft(state, 'beacon');
  // Top-5 fix: the beacon recipe consumes the torch, which made the HUD
  // offer "NEXT: Torch — ready" while a torch was already crafted. Fund a
  // spare torch so the chain reads complete and the NEXT panel hides.
  state.inventory.torch = 1;
  state.inventory.wood = 4;
  state.inventory.stone = 2;
  state.inventory.fiber = 1;
  state.flags.torchLit = false;
  // Top-5 fix: the build shot shows the open craft menu over the camp —
  // the menu is the clearest depth evidence in the game (5 recipes, costs,
  // descriptions) and appeared in no screenshot. Dusk + fire + palisade
  // still read around the panel edges.
  state.flags.craftOpen = true;
  state.player.hunger = 62;
  state.player.health = 94;
  // Cooking pot with meat, by the fire.
  state.flags.potMeat = 2;
  // Frame the camp to the RIGHT of the craft menu: the menu is screen-
  // centred (x 410-870, y 195-525), so the camp sits at screen (920, 520)
  // with the fire, palisade ring, beacon and cooking pot visible around
  // the panel edges, and the player clear of both the menu and the hotbar.
  state.player.x = CAMP.x + 60;
  state.player.y = CAMP.y + 120;
  state.player.facing = -1;
  state.renderer.camX = Math.max(0, Math.min(2560 - 1280, CAMP.x - 920));
  state.renderer.camY = Math.max(0, Math.min(1600 - 720, CAMP.y - 520));
  return { screen: SCREEN_PLAY };
}

/** Title: night camp, fire lit, eyes in the trees, crescent moon. */
function stageTitle(state) {
  state.clock.day = 1;
  state.clock.time = 135;
  state.clock.phase = 'night';
  state.clock.phaseT = 15;
  state.structures.campfire = true;
  // The forager stands below the fire, clear of the title text block.
  state.player.x = CAMP.x + 30;
  state.player.y = CAMP.y + 190;
  state.player.facing = 1;
  state.renderer.camX = Math.max(0, Math.min(2560 - 1280, CAMP.x - 640));
  state.renderer.camY = Math.max(0, Math.min(1600 - 720, CAMP.y - 360));
  return { screen: SCREEN_TITLE };
}
