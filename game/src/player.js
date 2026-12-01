// The forager: movement, gathering, eating, and the three meters. Gathering
// is one action (E or mouse click) aimed at the nearest thing in range —
// and a rabbit in range always wins over a plant, so hunting is reachable.
import { CAMP, FOOD, LIGHT, METERS, PLAYER, WOLF, YIELDS } from './config.js';

/** Fresh player state at the camp's edge, facing the forest. */
export function createPlayer() {
  return {
    x: CAMP.x - 40,
    y: CAMP.y + 60,
    vx: 0, vy: 0,
    facing: 1, // -1 left, 1 right
    health: METERS.healthMax,
    hunger: METERS.hungerMax,
    stamina: METERS.staminaMax,
    gatherTarget: null, // the resource node being worked, or null
    gatherProgress: 0,
    gatherKind: null,
    swingTimer: 0,
    moving: false,
    sprinting: false,
    nearFire: false,
  };
}

/** Move the player with WASD; sprint on Shift while stamina lasts. */
export function stepPlayer(player, input, dt, world) {
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(dx, dy);
  const wantSprint = input.sprint && player.stamina > 1 && len > 0;
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  player.sprinting = wantSprint;
  player.moving = len > 0;
  if (len > 0) {
    player.vx = (dx / len) * speed;
    player.vy = (dy / len) * speed;
    if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
  } else {
    player.vx = 0;
    player.vy = 0;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  // Pine trunks are solid: push out of any trunk the player walks into.
  for (const pine of world.pines) {
    const d = Math.hypot(pine.x - player.x, pine.y - player.y);
    const min = 26 + PLAYER.radius * 0.6;
    if (d > 0.01 && d < min) {
      const push = (min - d) / d;
      player.x += (player.x - pine.x) * push;
      player.y += (player.y - pine.y) * push;
    }
  }
  player.x = Math.max(30, Math.min(2530, player.x));
  player.y = Math.max(30, Math.min(1570, player.y));

  if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  else {
    const regen = player.nearFire ? PLAYER.staminaRegen * 2 : PLAYER.staminaRegen;
    player.stamina = Math.min(METERS.staminaMax, player.stamina + regen * dt);
  }
  if (player.swingTimer > 0) player.swingTimer -= dt;
}

/** The nearest gatherable thing within range, rabbit first (D4 fix). */
export function nearestGatherable(state) {
  const p = state.player;
  // A rabbit in catch range beats any plant: hunting must be reachable.
  let bestRabbit = null;
  let bestRabbitD = Infinity;
  for (const rabbit of state.world.rabbits) {
    const d = Math.hypot(rabbit.x - p.x, rabbit.y - p.y);
    if (d < PLAYER.catchRange && d < bestRabbitD) {
      bestRabbit = rabbit;
      bestRabbitD = d;
    }
  }
  if (bestRabbit) return { kind: 'rabbit', node: bestRabbit, dist: bestRabbitD };

  let best = null;
  let bestD = Infinity;
  const lists = [
    ['pine', state.world.pines],
    ['rock', state.world.rocks],
    ['bush', state.world.bushes],
    ['grass', state.world.grass],
  ];
  for (const [kind, list] of lists) {
    for (const node of list) {
      if (node.hp <= 0) continue;
      const d = Math.hypot(node.x - p.x, node.y - p.y);
      if (d < PLAYER.gatherRange && d < bestD) {
        best = { kind, node, dist: d };
        bestD = d;
      }
    }
  }
  return best;
}

/**
 * Work the current gather target for one step. Returns a popup string when a
 * node is finished ("WOOD +2"), or null. Chopping costs stamina; the axe
 * halves the swing time.
 */
export function stepGather(state, dt) {
  const player = state.player;
  const target = player.gatherTarget;
  if (!target || target.node.hp <= 0) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return null;
  }
  const d = Math.hypot(target.node.x - player.x, target.node.y - player.y);
  const range = target.kind === 'rabbit' ? PLAYER.catchRange : PLAYER.gatherRange;
  if (d > range + 20) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return null;
  }
  const swing = state.inventory.axe > 0 ? PLAYER.axeGatherTime : PLAYER.gatherTime;
  player.gatherProgress += dt / swing;
  if (player.gatherProgress < 1) return null;
  player.gatherProgress = 0;
  player.stamina = Math.max(0, player.stamina - PLAYER.chopStamina);
  player.swingTimer = 0.18;
  return finishGather(state, target);
}

function finishGather(state, target) {
  const inv = state.inventory;
  const node = target.node;
  node.hp -= 1;
  switch (target.kind) {
    case 'pine':
      inv.wood += YIELDS.pineWood;
      return `WOOD +${YIELDS.pineWood}`;
    case 'rock':
      inv.stone += YIELDS.rockStone;
      return `STONE +${YIELDS.rockStone}`;
    case 'bush':
      inv.berry += YIELDS.bushBerries;
      return `BERRIES +${YIELDS.bushBerries}`;
    case 'grass':
      inv.fiber += YIELDS.grassFiber;
      return `FIBER +${YIELDS.grassFiber}`;
    case 'rabbit':
      inv.meat += YIELDS.rabbitMeat;
      node.hp = 0;
      return `MEAT +${YIELDS.rabbitMeat}`;
    default:
      return null;
  }
}

/** Eat from the inventory: berries raw, meat raw, or cooked meat at the fire. */
export function eat(state, kind) {
  const inv = state.inventory;
  const player = state.player;
  if (kind === 'berry' && inv.berry > 0) {
    inv.berry -= 1;
    player.hunger = Math.min(METERS.hungerMax, player.hunger + FOOD.berry);
    return 'ATE BERRY +10';
  }
  if (kind === 'meat' && inv.meat > 0) {
    inv.meat -= 1;
    player.hunger = Math.min(METERS.hungerMax, player.hunger + FOOD.rawMeat);
    player.health = Math.max(1, player.health - 2);
    return 'RAW MEAT +6, -2 HEALTH';
  }
  if (kind === 'cooked' && inv.cooked > 0) {
    inv.cooked -= 1;
    player.hunger = Math.min(METERS.hungerMax, player.hunger + FOOD.cookedMeat);
    return 'COOKED MEAT +30';
  }
  return null;
}

/** Per-second meter decay: hunger always, starvation and darkness at night. */
export function stepMeters(state, dt) {
  const player = state.player;
  player.hunger = Math.max(0, player.hunger - METERS.hungerDrain * dt);
  if (player.hunger <= 0) player.health -= METERS.starveDamage * dt;
  const night = state.clock.phase === 'night';
  if (night && !state.flags.inLight) player.health -= METERS.darknessDamage * dt;
  player.health = Math.max(0, Math.min(METERS.healthMax, player.health));
}

/** Is the player inside any light (campfire or torch) right now? */
export function computeInLight(state) {
  const p = state.player;
  if (state.structures.campfire) {
    const d = Math.hypot(p.x - CAMP.x, p.y - CAMP.y);
    if (d < LIGHT.campfireRadius) return true;
  }
  if (state.inventory.torch > 0 && state.flags.torchLit) return true;
  return false;
}

/** Is the player close enough to the campfire for the doubled stamina rest? */
export function computeNearFire(state) {
  if (!state.structures.campfire) return false;
  const p = state.player;
  return Math.hypot(p.x - CAMP.x, p.y - CAMP.y) < LIGHT.campfireRadius;
}
