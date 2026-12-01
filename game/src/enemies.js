// Shadow wolves: they stalk at dusk, hunt at night, and never cross the
// campfire's light. The light radius is a hard rule, not a suggestion — a
// wolf's closest approach is the fire's edge plus a margin.
import { CAMP, LIGHT, WOLF } from './config.js';

/** How many wolves tonight: one the first night, one more each night, cap 4. */
export function wolvesForNight(day) {
  return Math.min(WOLF.maxCount, WOLF.firstNightCount + (day - 1) * WOLF.perNightExtra);
}

/** Spawn tonight's pack at the stalk ring, spread around the camp. */
export function spawnWolves(state) {
  const count = wolvesForNight(state.clock.day);
  state.wolves = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.6;
    const dist = WOLF.stalkDistance + i * 24;
    state.wolves.push({
      x: CAMP.x + Math.cos(angle) * dist,
      y: CAMP.y + Math.sin(angle) * dist,
      vx: 0, vy: 0,
      mode: 'stalk', // stalk | hunt | lunge | flee
      cooldown: 0,
      lungeT: 0,
      lungeX: 0, lungeY: 0,
      growlT: 0,
      angle,
      scale: 1.4, // top-5 fix: wolves draw bigger so they read at 300 px
    });
  }
  // Night 4+: the pack's lead wolf is an alpha — 1.8x, darker and redder.
  // A reskin, not a new boss: same speed, damage and AI, so the same hard
  // rules apply (torch pushes it back, the palisade blocks it, the fire
  // keeps it out) and it stays survivable with torch + palisade.
  if (state.clock.day >= 4 && state.wolves.length > 0) {
    state.wolves[0].alpha = true;
    state.wolves[0].scale = 1.8;
  }
}

/** One step of wolf AI. Returns 'bite' when a wolf lands a hit. */
export function stepWolves(state, dt) {
  const player = state.player;
  const fireOn = state.structures.campfire;
  const fireEdge = fireOn ? LIGHT.campfireRadius + 8 : 0;
  const palisade = state.structures.palisade;
  let bite = false;

  // Hard rule, applied to every mode including the lunge: a wolf is never
  // inside the firelight, and never inside the palisade ring. The +1 keeps
  // the floor above float noise, so the edge is a real margin, not a rounding.
  function clampToSafeGround(wolf) {
    if (fireOn) {
      const edge = fireEdge + 1;
      const d = Math.hypot(CAMP.x - wolf.x, CAMP.y - wolf.y);
      if (d < edge) {
        const nx = (wolf.x - CAMP.x) / (d || 1);
        const ny = (wolf.y - CAMP.y) / (d || 1);
        wolf.x = CAMP.x + nx * edge;
        wolf.y = CAMP.y + ny * edge;
      }
    }
    if (palisade) {
      const d = Math.hypot(CAMP.x - wolf.x, CAMP.y - wolf.y);
      const ring = CAMP.radius + 34;
      if (d < ring) {
        const nx = (wolf.x - CAMP.x) / (d || 1);
        const ny = (wolf.y - CAMP.y) / (d || 1);
        wolf.x = CAMP.x + nx * ring;
        wolf.y = CAMP.y + ny * ring;
      }
    }
  }

  for (const wolf of state.wolves) {
    if (wolf.cooldown > 0) wolf.cooldown -= dt;
    if (wolf.growlT > 0) wolf.growlT -= dt;
    const distPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    const distCamp = Math.hypot(CAMP.x - wolf.x, CAMP.y - wolf.y);

    if (wolf.mode === 'lunge') {
      wolf.lungeT -= dt;
      wolf.x += wolf.vx * dt;
      wolf.y += wolf.vy * dt;
      clampToSafeGround(wolf);
      if (wolf.lungeT <= 0) wolf.mode = 'hunt';
      continue;
    }

    // Torch light pushes a hunting wolf back one step.
    const torchPush = state.flags.torchLit && distPlayer < LIGHT.torchRadius + 30;
    if (state.clock.phase === 'dusk') wolf.mode = 'stalk';
    else if (state.clock.phase === 'night') wolf.mode = torchPush ? 'flee' : 'hunt';
    else wolf.mode = 'stalk';

    let tx = 0;
    let ty = 0;
    if (wolf.mode === 'stalk') {
      // Circle the camp at the stalk ring, slow and visible.
      const want = WOLF.stalkDistance;
      const radial = distCamp - want;
      const tx2 = CAMP.x + Math.cos(wolf.angle) * want;
      const ty2 = CAMP.y + Math.sin(wolf.angle) * want;
      wolf.angle += dt * 0.12;
      tx = (tx2 - wolf.x) * 0.6 + (CAMP.x - wolf.x) * 0.02 * Math.sign(radial);
      ty = (ty2 - wolf.y) * 0.6 + (CAMP.y - wolf.y) * 0.02 * Math.sign(radial);
    } else if (wolf.mode === 'flee') {
      tx = wolf.x - player.x;
      ty = wolf.y - player.y;
    } else {
      // Hunt: close on the player, but stop at the fire's edge. Each wolf
      // aims at its own point around the player so the pack never stacks.
      const spread = (wolf.angle % 1) * 70 - 35;
      tx = player.x + spread - wolf.x;
      ty = player.y + (spread * 0.6) - wolf.y;
    }
    const len = Math.hypot(tx, ty);
    if (len > 0.01) {
      const speed = wolf.mode === 'flee' ? WOLF.speed * 1.1 : WOLF.speed;
      wolf.vx = (tx / len) * speed;
      wolf.vy = (ty / len) * speed;
      wolf.x += wolf.vx * dt;
      wolf.y += wolf.vy * dt;
    }

    // Hard rule: never inside the firelight, never inside the palisade ring.
    clampToSafeGround(wolf);

    // Bite: close enough, cooldown ready, and the player is not in the light.
    const inLight = fireOn && Math.hypot(player.x - CAMP.x, player.y - CAMP.y) < LIGHT.campfireRadius;
    if (wolf.mode === 'hunt' && distPlayer < 34 && wolf.cooldown <= 0 && !inLight) {
      wolf.mode = 'lunge';
      wolf.lungeT = 0.28;
      wolf.growlT = 0.4;
      wolf.lungeX = player.x;
      wolf.lungeY = player.y;
      const lx = player.x - wolf.x;
      const ly = player.y - wolf.y;
      const ll = Math.hypot(lx, ly) || 1;
      wolf.vx = (lx / ll) * WOLF.speed * 1.9;
      wolf.vy = (ly / ll) * WOLF.speed * 1.9;
      wolf.cooldown = WOLF.attackCooldown;
      player.health -= WOLF.damage;
      bite = true;
    }
  }
  return bite;
}
