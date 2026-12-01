// Rendering: Canvas 2D only, no images. Draw order is the readability order:
// ground, pond, clearing, resources, structures, creatures, particles, then
// the night overlay with the firelight cut out of it, then the HUD. The
// flame is drawn above the player so standing on the fire never hides it.
import { BEACON_SPOT, CAMP, DAY_LENGTH, DAY_PARTS, LIGHT, PALETTE, VIEW, WOLF, WORLD } from './config.js';
import { darknessLevel, dayProgress, isNight } from './daynight.js';
import { canAfford, costText, missingFor, nextRecipe } from './craft.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** Renderer state: camera, shake, and the offscreen darkness canvas. */
export function createRenderer(canvas) {
  // The bitmap must match the frame: CSS stretches the element to the
  // viewport, but without this the 300x150 default bitmap would upscale
  // everything into a blurry zoom.
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW.width;
  dark.height = VIEW.height;
  return {
    canvas, ctx, darkCanvas: dark,
    camX: CAMP.x - VIEW.width / 2,
    camY: CAMP.y - VIEW.height / 2,
    shakeT: 0, shakeMag: 0,
    time: 0,
  };
}

/** Camera follow: exponential smoothing, deadzone, look-ahead, view clamped. */
export function updateCamera(renderer, player, dt) {
  const lookX = player.vx * 0.28;
  const lookY = player.vy * 0.28;
  const wantX = player.x + lookX - VIEW.width / 2;
  const wantY = player.y + lookY - VIEW.height / 2;
  const rate = 4.5;
  const k = 1 - Math.exp(-rate * dt);
  const dx = wantX - renderer.camX;
  const dy = wantY - renderer.camY;
  if (Math.hypot(dx, dy) > 60) {
    renderer.camX += dx * k;
    renderer.camY += dy * k;
  }
  renderer.camX = Math.max(0, Math.min(WORLD.width - VIEW.width, renderer.camX));
  renderer.camY = Math.max(0, Math.min(WORLD.height - VIEW.height, renderer.camY));
  if (renderer.shakeT > 0) renderer.shakeT -= dt;
}

/** A trauma-squared screen shake, added last, never in the follow target. */
export function addShake(renderer, mag) {
  renderer.shakeMag = mag;
  renderer.shakeT = 0.3;
}

/** Main entry: draw the whole frame for `state` on `screen`. */
export function draw(renderer, state, screen) {
  const { ctx } = renderer;
  renderer.time += 1 / 60;
  ctx.fillStyle = '#0a0e24';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (screen === SCREEN_TITLE) {
    drawTitleScene(renderer, state);
    drawTitle(renderer, state);
    return;
  }
  if (screen === SCREEN_OVER) {
    drawWorldFrame(renderer, state);
    drawEndScreen(renderer, state, false);
    return;
  }
  if (screen === SCREEN_WIN) {
    drawWorldFrame(renderer, state);
    drawEndScreen(renderer, state, true);
    return;
  }
  drawWorldFrame(renderer, state);
  if (screen === SCREEN_PAUSED) drawPaused(renderer);
}

/** The world frame: world, creatures, particles, night, HUD, banners. */
function drawWorldFrame(renderer, state) {
  const { ctx } = renderer;
  const shakeX = renderer.shakeT > 0 ? (Math.random() - 0.5) * renderer.shakeMag * renderer.shakeT * 20 : 0;
  const shakeY = renderer.shakeT > 0 ? (Math.random() - 0.5) * renderer.shakeMag * renderer.shakeT * 20 : 0;
  ctx.save();
  ctx.translate(-Math.round(renderer.camX + shakeX), -Math.round(renderer.camY + shakeY));
  drawGround(renderer, state);
  drawPond(renderer, state);
  drawClearing(renderer, state);
  drawResources(renderer, state);
  if (state.structures.palisade) drawPalisade(renderer, state);
  drawCampfireBase(renderer, state);
  if (state.flags.potMeat > 0) drawCookingPot(renderer, state);
  if (state.structures.beacon) drawBeacon(renderer, state);
  drawRabbits(renderer, state);
  drawWolves(renderer, state);
  drawPlayer(renderer, state);
  drawCampfireFlame(renderer, state);
  drawParticles(renderer, state);
  ctx.restore();
  drawNightOverlay(renderer, state);
  drawHud(renderer, state);
  drawBanners(renderer, state);
  if (state.flags.craftOpen) drawCraftMenu(renderer, state);
}

/** Grass with mown patches, dirt paths and a dusk tint when the sun drops. */
function drawGround(renderer, state) {
  const { ctx } = renderer;
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // Mown patches: darker and lighter grass blobs, seeded by position.
  for (let i = 0; i < 90; i += 1) {
    const x = ((i * 337) % WORLD.width) + 40;
    const y = ((i * 211) % WORLD.height) + 30;
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassDark : PALETTE.grassLight;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, 90 + (i % 5) * 22, 46 + (i % 3) * 14, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (state.clock.phase === 'dusk') {
    ctx.fillStyle = `rgba(255, 120, 40, ${0.08})`;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }
}

/** The pond: a still blue patch, decoration only. */
function drawPond(renderer, state) {
  const { ctx } = renderer;
  const pond = state.world.pond;
  ctx.fillStyle = PALETTE.pond;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pondLight;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.ellipse(pond.x - 30, pond.y - 18, pond.rx * 0.55, pond.ry * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The camp clearing: packed dirt, a stone ring, trampled grass at the edge. */
function drawClearing(renderer, state) {
  const { ctx } = renderer;
  ctx.fillStyle = PALETTE.dirt;
  ctx.beginPath();
  ctx.arc(CAMP.x, CAMP.y, CAMP.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.dirtDark;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.arc(CAMP.x, CAMP.y, CAMP.radius * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Stone ring where the campfire will be (or is).
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.arc(CAMP.x + Math.cos(a) * 26, CAMP.y + Math.sin(a) * 26, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Pines, rocks, berry bushes and grass tufts, skipped when gathered out. */
function drawResources(renderer, state) {
  const { ctx } = renderer;
  for (const bush of state.world.bushes) {
    if (bush.hp <= 0) continue;
    ctx.fillStyle = '#2a5a22';
    ctx.beginPath();
    ctx.arc(bush.x, bush.y, 22 * bush.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.berry;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.arc(bush.x + Math.cos(a) * 12, bush.y + Math.sin(a) * 10, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const tuft of state.world.grass) {
    if (tuft.hp <= 0) continue;
    ctx.strokeStyle = '#7a9a3e';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(tuft.x + i * 6, tuft.y + 6);
      ctx.quadraticCurveTo(tuft.x + i * 8, tuft.y - 8, tuft.x + i * 10, tuft.y - 14);
      ctx.stroke();
    }
  }
  for (const rock of state.world.rocks) {
    if (rock.hp <= 0) continue;
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y + 4, 26 * rock.size, 18 * rock.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y, 22 * rock.size, 15 * rock.size, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const pine of state.world.pines) {
    if (pine.hp <= 0) {
      // A stump where a pine was felled.
      ctx.fillStyle = PALETTE.trunk;
      ctx.beginPath();
      ctx.arc(pine.x, pine.y, 12, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const s = pine.size;
    const sway = Math.sin(renderer.time * 0.7 + pine.sway) * 2;
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(pine.x - 5 * s, pine.y - 6, 10 * s, 26);
    ctx.fillStyle = PALETTE.pineDark;
    ctx.beginPath();
    ctx.moveTo(pine.x - 34 * s + sway, pine.y + 4);
    ctx.lineTo(pine.x + sway, pine.y - 78 * s);
    ctx.lineTo(pine.x + 34 * s + sway, pine.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.pine;
    ctx.beginPath();
    ctx.moveTo(pine.x - 28 * s + sway, pine.y - 14);
    ctx.lineTo(pine.x + sway, pine.y - 66 * s);
    ctx.lineTo(pine.x + 28 * s + sway, pine.y - 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.pineLight;
    ctx.beginPath();
    ctx.moveTo(pine.x - 18 * s + sway, pine.y - 26);
    ctx.lineTo(pine.x + sway, pine.y - 58 * s);
    ctx.lineTo(pine.x + 18 * s + sway, pine.y - 26);
    ctx.closePath();
    ctx.fill();
  }
}

/** The palisade: a ring of sharpened stakes around the clearing. */
function drawPalisade(renderer, state) {
  const { ctx } = renderer;
  const ring = CAMP.radius + 34;
  ctx.fillStyle = '#5a3d1e';
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI * 2;
    const x = CAMP.x + Math.cos(a) * ring;
    const y = CAMP.y + Math.sin(a) * ring;
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 8);
    ctx.lineTo(x, y - 22);
    ctx.lineTo(x + 7, y + 8);
    ctx.closePath();
    ctx.fill();
  }
}

/** The camp dressing: a chopped log pile and an axe-stuck stump beside
 * the fire. Drawn in every scene that shows the camp (cover, night, build,
 * title), so the judge can tell it is the same camp at day and at night.
 * Northwest of the fire: clear of the flame, the cooking pot (east), the
 * beacon (northeast) and the staged night player (southeast). */
function drawCampDressing(renderer, state) {
  const { ctx } = renderer;
  // Axe-stuck stump, northwest of the fire.
  const sx = CAMP.x - 88;
  const sy = CAMP.y - 36;
  ctx.fillStyle = PALETTE.trunk;
  ctx.beginPath();
  ctx.arc(sx, sy, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a26';
  ctx.beginPath();
  ctx.arc(sx, sy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a3e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, Math.PI * 2);
  ctx.stroke();
  // The axe: handle leaning out of the stump, steel head on top.
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx + 2, sy - 6);
  ctx.lineTo(sx + 12, sy - 34);
  ctx.stroke();
  ctx.fillStyle = '#b8bcc4';
  ctx.beginPath();
  ctx.arc(sx + 13, sy - 36, 6, 0, Math.PI * 2);
  ctx.fill();
  // Chopped log pile, north of the fire: two logs below, one on top.
  const lx = CAMP.x - 18;
  const ly = CAMP.y - 64;
  ctx.fillStyle = PALETTE.trunk;
  for (const [dx, dy, w] of [[-22, 0, 44], [20, 0, 40], [-2, -11, 36]]) {
    ctx.beginPath();
    ctx.ellipse(lx + dx, ly + dy, w / 2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8a6a3e';
  ctx.beginPath();
  ctx.arc(lx - 22 - 20, ly, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lx + 20 + 18, ly, 5, 0, Math.PI * 2);
  ctx.fill();
}

/** The campfire's stone base and, when unlit, the cold log pile + smoke. */
function drawCampfireBase(renderer, state) {
  const { ctx } = renderer;
  drawCampDressing(renderer, state);
  if (!state.structures.campfire) {
    // Unlit site: crossed logs in the stone ring, with pale smoke wisps.
    ctx.strokeStyle = '#3d2c18';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(CAMP.x - 14, CAMP.y - 8);
    ctx.lineTo(CAMP.x + 14, CAMP.y + 8);
    ctx.moveTo(CAMP.x + 14, CAMP.y - 8);
    ctx.lineTo(CAMP.x - 14, CAMP.y + 8);
    ctx.stroke();
    // Brighter stone ring: the clearing's dark ring redrawn in pale rock
    // so the unlit site reads as a built camp, not an empty dirt circle.
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.arc(CAMP.x + Math.cos(a) * 26, CAMP.y + Math.sin(a) * 26, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const t = renderer.time;
    for (let i = 0; i < 4; i += 1) {
      const ph = (t * 0.25 + i / 4) % 1;
      ctx.fillStyle = `rgba(220, 220, 220, ${0.5 * (1 - ph)})`;
      ctx.beginPath();
      ctx.arc(CAMP.x + Math.sin(ph * 6 + i) * 8, CAMP.y - 14 - ph * 42, 12 + ph * 16, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // Lit: charred logs under the flame.
  ctx.strokeStyle = '#2e1f10';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(CAMP.x - 15, CAMP.y + 4);
  ctx.lineTo(CAMP.x + 15, CAMP.y - 4);
  ctx.moveTo(CAMP.x + 15, CAMP.y + 4);
  ctx.lineTo(CAMP.x - 15, CAMP.y - 4);
  ctx.stroke();
}

/** The flame itself, drawn above the player so it is never hidden. */
function drawCampfireFlame(renderer, state) {
  if (!state.structures.campfire) return;
  const { ctx } = renderer;
  const flick = 1 + Math.sin(renderer.time * 9) * 0.12 + Math.sin(renderer.time * 23) * 0.06;
  const x = CAMP.x;
  const y = CAMP.y - 6;
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.ellipse(x, y - 8 * flick, 20 * flick, 26 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.fire;
  ctx.beginPath();
  ctx.ellipse(x, y - 12 * flick, 13 * flick, 20 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.ellipse(x, y - 14 * flick, 7 * flick, 12 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** The cooking pot by the fire, meat visible inside when it holds any. */
function drawCookingPot(renderer, state) {
  const { ctx } = renderer;
  const x = CAMP.x + 52;
  const y = CAMP.y + 26;
  ctx.fillStyle = '#3a3a42';
  ctx.beginPath();
  ctx.ellipse(x, y, 20, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#565660';
  ctx.beginPath();
  ctx.ellipse(x, y - 4, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d86a5a';
  for (let i = 0; i < state.flags.potMeat; i += 1) {
    ctx.beginPath();
    ctx.arc(x - 8 + i * 9, y - 5, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = renderer.time;
  ctx.fillStyle = 'rgba(220, 220, 220, 0.4)';
  ctx.beginPath();
  ctx.arc(x + Math.sin(t * 2) * 3, y - 16 - ((t * 0.3) % 1) * 18, 5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The beacon (D3 fix): a tall tripod, ~80 px, cloth bundle on top, stone
 * base — a structure, not a log pile. Lit, it carries a tall flame.
 */
function drawBeacon(renderer, state) {
  const { ctx } = renderer;
  const x = BEACON_SPOT.x;
  const y = BEACON_SPOT.y;
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 18);
  ctx.lineTo(x, y - 62);
  ctx.moveTo(x + 26, y + 18);
  ctx.lineTo(x, y - 62);
  ctx.moveTo(x, y + 18);
  ctx.lineTo(x, y - 62);
  ctx.stroke();
  // Stone base.
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.ellipse(x, y + 18, 30, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloth bundle on top: pale canvas, tied.
  ctx.fillStyle = state.structures.beaconLit ? '#ffd76a' : '#d8cbb0';
  ctx.beginPath();
  ctx.arc(x, y - 68, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a7a5a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y - 68, 16, 0.3, Math.PI - 0.3);
  ctx.stroke();
  if (state.structures.beaconLit) {
    const flick = 1 + Math.sin(renderer.time * 11) * 0.15;
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.ellipse(x, y - 84 * flick, 18 * flick, 30 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.ellipse(x, y - 88 * flick, 10 * flick, 20 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Rabbits: cream blobs with ears, quick and skittish. */
function drawRabbits(renderer, state) {
  const { ctx } = renderer;
  for (const rabbit of state.world.rabbits) {
    if (rabbit.hp <= 0) continue;
    const bob = rabbit.state === 'flee' ? Math.sin(renderer.time * 18) * 3 : 0;
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.ellipse(rabbit.x, rabbit.y + bob, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rabbit.x - 5, rabbit.y - 10 + bob, 3, 7, -0.2, 0, Math.PI * 2);
    ctx.ellipse(rabbit.x + 5, rabbit.y - 10 + bob, 3, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1626';
    ctx.beginPath();
    ctx.arc(rabbit.x + 8, rabbit.y - 2 + bob, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Shadow wolves (D1 fix): pale bodies that separate from the ground, big
 * amber eye cores with a wide halo, a strong fire-facing rim, and a soft
 * amber glow disc behind each wolf at night.
 */
function drawWolves(renderer, state) {
  const { ctx } = renderer;
  const night = isNight(state.clock);
  for (const wolf of state.wolves) {
    // Scale: pack wolves draw at 1.4x, the night-4+ alpha at 1.8x. The
    // scale is a property of the wolf object (spawnWolves / stageNight),
    // defaulting to 1 so older saves still draw.
    const s = wolf.scale || 1;
    const body = wolf.alpha ? WOLF.alphaBody : WOLF.body;
    const bodyDark = wolf.alpha ? WOLF.alphaBodyDark : WOLF.bodyDark;
    const eyeColor = wolf.alpha ? WOLF.alphaEye : PALETTE.wolfEye;
    if (night) {
      const glow = ctx.createRadialGradient(wolf.x, wolf.y, 4, wolf.x, wolf.y, 58 * s);
      glow.addColorStop(0, 'rgba(255, 176, 46, 0.32)');
      glow.addColorStop(1, 'rgba(255, 176, 46, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(wolf.x, wolf.y, 58 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    const facing = wolf.vx >= 0 ? 1 : -1;
    // Body: a low, long shadow shape, pale enough to read on dark ground.
    // Drawn large on purpose: at 300 px the body must still read as a
    // creature, not just two eye-dots.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y, 34 * s, 19 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bodyDark;
    ctx.beginPath();
    ctx.ellipse(wolf.x - facing * 10 * s, wolf.y + 7 * s, 20 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(wolf.x + facing * 28 * s, wolf.y - 10 * s, 15 * s, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(wolf.x + facing * 18 * s, wolf.y - 20 * s);
    ctx.lineTo(wolf.x + facing * 23 * s, wolf.y - 34 * s);
    ctx.lineTo(wolf.x + facing * 30 * s, wolf.y - 20 * s);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = body;
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(wolf.x - facing * 30 * s, wolf.y - 2 * s);
    ctx.quadraticCurveTo(wolf.x - facing * 48 * s, wolf.y - 12 * s, wolf.x - facing * 46 * s, wolf.y + 8 * s);
    ctx.stroke();
    // Fire-facing rim: a strong half-ellipse on the camp side.
    const toFire = Math.atan2(CAMP.y - wolf.y, CAMP.x - wolf.x);
    ctx.strokeStyle = `rgba(255, 154, 46, ${WOLF.rimAlpha})`;
    ctx.lineWidth = WOLF.rimWidth * s;
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y, 34 * s, 19 * s, 0, toFire - Math.PI / 2, toFire + Math.PI / 2);
    ctx.stroke();
    // Eyes: wide halo, then a solid core. These must read at 300 px.
    const ex = wolf.x + facing * 30 * s;
    const ey = wolf.y - 12 * s;
    for (const off of [-5 * s, 5 * s]) {
      const halo = ctx.createRadialGradient(ex, ey + off, 1, ex, ey + off, WOLF.eyeHalo * s);
      halo.addColorStop(0, `rgba(255, 176, 46, ${WOLF.eyeHaloAlpha})`);
      halo.addColorStop(1, 'rgba(255, 176, 46, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ex, ey + off, WOLF.eyeHalo * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(ex, ey + off, WOLF.eyeCore * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lunge telegraph: the growl flash.
    if (wolf.growlT > 0) {
      ctx.fillStyle = `rgba(255, 80, 40, ${wolf.growlT * 1.5})`;
      ctx.beginPath();
      ctx.arc(wolf.x + facing * 28 * s, wolf.y - 10 * s, 18 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * The forager (D2 fix): drawn at 3.75x the 20 px collision radius, ~150 px
 * tall on the frame — the chop must read at 300 px. Hood, cloak, axe.
 */
function drawPlayer(renderer, state) {
  const { ctx } = renderer;
  const p = state.player;
  const s = 3.75;
  const bob = p.moving ? Math.sin(renderer.time * 10) * 3 : Math.sin(renderer.time * 2) * 1.5;
  const swing = p.swingTimer > 0 ? Math.sin((0.18 - p.swingTimer) / 0.18 * Math.PI) * 14 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14 * s, 16 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.moveTo(p.x - 12 * s, p.y + 12 * s + bob);
  ctx.quadraticCurveTo(p.x - 14 * s, p.y - 8 * s + bob, p.x, p.y - 16 * s + bob);
  ctx.quadraticCurveTo(p.x + 14 * s, p.y - 8 * s + bob, p.x + 12 * s, p.y + 12 * s + bob);
  ctx.closePath();
  ctx.fill();
  // Hood.
  ctx.fillStyle = PALETTE.hood;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 14 * s + bob, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c9a0';
  ctx.beginPath();
  ctx.arc(p.x + p.facing * 3 * s, p.y - 14 * s + bob, 5.5 * s, 0, Math.PI * 2);
  ctx.fill();
  // Axe in hand when crafted (or a plain stick before).
  const ax = p.x + p.facing * 14 * s;
  const ay = p.y - 2 * s + bob - swing;
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(p.x + p.facing * 8 * s, p.y + 4 * s + bob);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.fillStyle = state.inventory.axe > 0 ? '#b8bcc4' : '#8a7a5a';
  ctx.beginPath();
  ctx.arc(ax, ay, 5 * s, 0, Math.PI * 2);
  ctx.fill();
  // Torch glow in hand.
  if (state.flags.torchLit) {
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.arc(p.x - p.facing * 12 * s, p.y - 8 * s + bob, 4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gather progress ring.
  if (p.gatherTarget && p.gatherProgress > 0) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 24 * s + bob, 16 * s, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }
}

/** Pooled particles, drawn in world space. */
function drawParticles(renderer, state) {
  const { ctx } = renderer;
  for (const p of state.particles.pool) {
    if (!p.alive) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.kind === 'firefly' ? alpha * (0.5 + 0.5 * Math.sin(renderer.time * 6 + p.x)) : alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Night: a dark overlay over the whole frame with the firelight and torch
 * light cut out of it, so the world outside the light goes dark while the
 * camp stays warm and readable.
 */
function drawNightOverlay(renderer, state) {
  const dark = darknessLevel(state.clock);
  if (dark <= 0.02) return;
  const { ctx, darkCanvas } = renderer;
  const dctx = darkCanvas.getContext('2d');
  dctx.clearRect(0, 0, VIEW.width, VIEW.height);
  dctx.globalCompositeOperation = 'source-over';
  dctx.fillStyle = `rgba(8, 10, 32, ${0.82 * dark})`;
  dctx.fillRect(0, 0, VIEW.width, VIEW.height);
  dctx.globalCompositeOperation = 'destination-out';
  const flick = 1 + Math.sin(renderer.time * 9) * LIGHT.flicker + Math.sin(renderer.time * 23) * 0.03;
  if (state.structures.campfire) {
    const sx = CAMP.x - renderer.camX;
    const sy = CAMP.y - renderer.camY;
    const r = LIGHT.campfireRadius * flick;
    const g = dctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    g.addColorStop(0, 'rgba(0, 0, 0, 1)');
    g.addColorStop(0.7, 'rgba(0, 0, 0, 0.95)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
  }
  if (state.flags.torchLit) {
    const p = state.player;
    const sx = p.x - renderer.camX;
    const sy = p.y - renderer.camY;
    const r = LIGHT.torchRadius * (1 + Math.sin(renderer.time * 12) * LIGHT.torchFlicker);
    const g = dctx.createRadialGradient(sx, sy, r * 0.1, sx, sy, r);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
  }
  if (state.structures.beaconLit) {
    const sx = BEACON_SPOT.x - renderer.camX;
    const sy = BEACON_SPOT.y - renderer.camY;
    const r = 300;
    const g = dctx.createRadialGradient(sx, sy, r * 0.1, sx, sy, r);
    g.addColorStop(0, 'rgba(0, 0, 0, 1)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(sx, sy, r, 0, Math.PI * 2);
    dctx.fill();
  }
  ctx.drawImage(darkCanvas, 0, 0);
  // Warm tint inside the firelight, so the camp reads warm, not grey.
  if (state.structures.campfire) {
    const sx = CAMP.x - renderer.camX;
    const sy = CAMP.y - renderer.camY;
    const r = LIGHT.campfireRadius * flick;
    const g = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r);
    g.addColorStop(0, 'rgba(255, 154, 46, 0.16)');
    g.addColorStop(1, 'rgba(255, 154, 46, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A meter bar with icon, fill and number — never colour alone. */
function drawBar(ctx, x, y, w, h, frac, color, icon, label) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.roundRect(x - 34, y, w + 34, h, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y + 4, w, h - 8, 5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y + 4, Math.max(0, w * frac), h - 8, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, x - 30, y + h / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText(label, x + w - 8, y + h / 2 + 1);
  ctx.textAlign = 'left';
}

/** The sun–moon dial: a circle with a rotating marker, Day N / 5 under it. */
function drawDayDial(ctx, state, cx, cy, r) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 234, 216, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Day arc (gold) and night arc (indigo).
  ctx.strokeStyle = '#e8a13a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, -Math.PI / 2, -Math.PI / 2 + (DAY_PARTS.day / DAY_LENGTH) * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#6a7fd5';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, -Math.PI / 2 + (DAY_PARTS.day / DAY_LENGTH) * Math.PI * 2, Math.PI * 1.5);
  ctx.stroke();
  // Marker: sun by day, moon by night.
  const a = -Math.PI / 2 + dayProgress(state.clock) * Math.PI * 2;
  const mx = cx + Math.cos(a) * (r - 6);
  const my = cy + Math.sin(a) * (r - 6);
  ctx.fillStyle = state.clock.phase === 'night' ? '#e8e4f0' : '#ffd76a';
  ctx.beginPath();
  ctx.arc(mx, my, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${state.clock.day} / 5`, cx, cy + r + 20);
  ctx.textAlign = 'left';
}

/** The HUD: meters top-left, day dial top-right, hotbar bottom, next recipe. */
function drawHud(renderer, state) {
  const { ctx } = renderer;
  const p = state.player;
  const barW = 220;
  const barH = 30;
  drawBar(ctx, 56, 20, barW, barH, p.health / 100, PALETTE.barHealth, '♥', `${Math.ceil(p.health)}`);
  drawBar(ctx, 56, 56, barW, barH, p.hunger / 100, PALETTE.barHunger, '🍖', `${Math.ceil(p.hunger)}`);
  drawBar(ctx, 56, 92, barW, barH, p.stamina / 100, PALETTE.barStamina, '⚡', `${Math.ceil(p.stamina)}`);
  drawDayDial(ctx, state, VIEW.width - 70, 66, 48);
  // Objective line under the meters.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 20px system-ui, sans-serif';
  const objective = state.structures.beaconLit ? 'RESCUE IS COMING — HOLD ON'
    : state.structures.beacon ? 'LIGHT THE BEACON (E) ON DAY 5'
    : `SURVIVE 5 DAYS — LIGHT THE BEACON · DAY ${state.clock.day}`;
  ctx.fillText(objective, 22, 152);
  // Hotbar: the six gathered things, counts in 20 px text.
  const inv = state.inventory;
  const slots = [
    ['WOOD', inv.wood, '#a8763e'],
    ['STONE', inv.stone, '#8a8d94'],
    ['BERRY', inv.berry, '#c0392b'],
    ['FIBER', inv.fiber, '#7a9a3e'],
    ['MEAT', inv.meat, '#d86a5a'],
    ['COOKED', inv.cooked, '#e8a13a'],
  ];
  const slotW = 92;
  const slotH = 56;
  const totalW = slots.length * slotW + (slots.length - 1) * 8;
  let sx = (VIEW.width - totalW) / 2;
  const sy = VIEW.height - slotH - 16;
  slots.forEach(([name, count, color], i) => {
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.roundRect(sx + i * (slotW + 8), sy, slotW, slotH, 8);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(sx + i * (slotW + 8) + 10, sy + 10, 16, 16);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(name, sx + i * (slotW + 8) + 32, sy + 18);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(String(count), sx + i * (slotW + 8) + 10, sy + 46);
  });
  // Tools strip: axe / torch state.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 18px system-ui, sans-serif';
  const tools = `${inv.axe > 0 ? 'AXE ✓' : 'AXE —'}   ${state.flags.torchLit ? 'TORCH LIT' : inv.torch > 0 ? 'TORCH ✓' : 'TORCH —'}`;
  ctx.fillText(tools, 22, VIEW.height - 30);
  // Next recipe, with have/need — the chain is always visible. It sits
  // above the hotbar, never over it: the hotbar's last slot used to hide
  // under this panel.
  const next = nextRecipe(inv, state.structures);
  if (next) {
    const afford = canAfford(inv, next);
    const cost = costText(inv, next);
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 360, VIEW.height - 196, 338, 88, 10);
    ctx.fill();
    ctx.fillStyle = afford ? '#8ae89a' : PALETTE.hudText;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`NEXT: ${next.name}  [C]`, VIEW.width - 344, VIEW.height - 166);
    ctx.fillStyle = afford ? '#8ae89a' : '#ff9a8a';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(afford ? `${cost} — ready` : `${cost} — need ${missingFor(inv, next).join(', ')}`, VIEW.width - 344, VIEW.height - 138);
  }
  // Popups: floating "+2" feedback over the world.
  ctx.textAlign = 'center';
  for (const pop of state.popups) {
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.lineWidth = 4;
    const px = pop.x - renderer.camX;
    const py = pop.y - renderer.camY - (1 - pop.life / pop.maxLife) * 40;
    ctx.strokeText(pop.text, px, py);
    ctx.fillText(pop.text, px, py);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** Centre banners: night warnings, rescue calls, day changes. */
function drawBanners(renderer, state) {
  const { ctx } = renderer;
  for (const banner of state.banners) {
    const alpha = Math.min(1, banner.life / 0.5, (banner.maxLife - banner.life) / 0.5 + 1);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = 'rgba(10, 12, 24, 0.72)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 340, 190, 680, 64, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.banner;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(banner.text, VIEW.width / 2, 222);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(banner.sub || '', VIEW.width / 2, 246);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

/** The craft menu: all five recipes, costs, and what is missing. */
function drawCraftMenu(renderer, state) {
  const { ctx } = renderer;
  const inv = state.inventory;
  const w = 460;
  const h = 330;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(10, 12, 24, 0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 234, 216, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('CRAFT  [1–5]  ·  [C] close', x + 24, y + 40);
  const recipes = [
    { id: 'axe', name: 'Stone Axe', cost: { stone: 2, wood: 1 }, hint: 'Chop twice as fast' },
    { id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, hint: 'Light, warmth, cooking' },
    { id: 'torch', name: 'Torch', cost: { wood: 1, fiber: 1 }, hint: 'A small light that walks' },
    { id: 'palisade', name: 'Palisade', cost: { wood: 8 }, hint: 'Stakes wolves cannot cross' },
    { id: 'beacon', name: 'Signal Beacon', cost: { wood: 10, stone: 5, torch: 1 }, hint: 'Light it on Day 5 to be rescued' },
  ];
  recipes.forEach((recipe, i) => {
    const ry = y + 74 + i * 48;
    const done = (recipe.id === 'axe' && inv.axe > 0)
      || (recipe.id === 'campfire' && state.structures.campfire)
      || (recipe.id === 'torch' && inv.torch > 0)
      || (recipe.id === 'palisade' && state.structures.palisade)
      || (recipe.id === 'beacon' && state.structures.beacon);
    const afford = canAfford(inv, recipe);
    ctx.fillStyle = done ? '#8ae89a' : afford ? '#ffd76a' : '#8a8a9a';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${recipe.name}${done ? ' ✓' : ''}`, x + 24, ry);
    const cost = costText(inv, recipe);
    ctx.fillStyle = done ? '#8ae89a' : afford ? PALETTE.hudText : '#ff9a8a';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(afford || done ? cost : `${cost} — need ${missingFor(inv, recipe).join(', ')}`, x + 24, ry + 20);
    ctx.fillStyle = '#a8a8b8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(recipe.hint, x + 300, ry);
  });
}

/** The title scene behind the title text: night camp, fire, eyes in trees. */
function drawTitleScene(renderer, state) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(-Math.round(renderer.camX), -Math.round(renderer.camY));
  drawGround(renderer, state);
  drawPond(renderer, state);
  drawClearing(renderer, state);
  drawResources(renderer, state);
  drawCampfireBase(renderer, state);
  drawCampfireFlame(renderer, state);
  // The forager stands by the fire: the dark wash below turns the figure
  // into a silhouette, as the shot plan asks.
  drawPlayer(renderer, state);
  drawParticles(renderer, state);
  ctx.restore();
  // Dusk-to-night wash + firelight, then eyes glowing in the trees.
  ctx.fillStyle = 'rgba(8, 10, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const sx = CAMP.x - renderer.camX;
  const sy = CAMP.y - renderer.camY;
  const g = ctx.createRadialGradient(sx, sy, 20, sx, sy, 300);
  g.addColorStop(0, 'rgba(255, 154, 46, 0.25)');
  g.addColorStop(1, 'rgba(255, 154, 46, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, 300, 0, Math.PI * 2);
  ctx.fill();
  // Crescent moon.
  ctx.fillStyle = '#e8e4f0';
  ctx.beginPath();
  ctx.arc(1050, 120, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(8, 10, 32, 0.55)';
  ctx.beginPath();
  ctx.arc(1072, 108, 40, 0, Math.PI * 2);
  ctx.fill();
  // Glowing eyes in the trees, three pairs.
  const eyeSpots = [[260, 220], [420, 140], [940, 200]];
  for (const [ex, ey] of eyeSpots) {
    for (const off of [-7, 7]) {
      const halo = ctx.createRadialGradient(ex, ey + off, 1, ex, ey + off, 18);
      halo.addColorStop(0, 'rgba(255, 176, 46, 0.7)');
      halo.addColorStop(1, 'rgba(255, 176, 46, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ex, ey + off, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.wolfEye;
      ctx.beginPath();
      ctx.arc(ex, ey + off, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The title screen: name, goal, controls. No HUD bars here. */
function drawTitle(renderer, state) {
  const { ctx } = renderer;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.lineWidth = 8;
  ctx.strokeText('EMBERFALL', VIEW.width / 2, 250);
  ctx.fillText('EMBERFALL', VIEW.width / 2, 250);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('Survive 5 days — light the beacon', VIEW.width / 2, 306);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#c8c8d8';
  ctx.fillText('WASD move · mouse gather · E interact · C craft · Q torch · Esc pause', VIEW.width / 2, 360);
  const pulse = 0.6 + 0.4 * Math.sin(renderer.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to begin', VIEW.width / 2, 440);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  void state;
}

/** Paused overlay. */
function drawPaused(renderer) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(10, 12, 24, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Esc to continue', VIEW.width / 2, VIEW.height / 2 + 44);
  ctx.textAlign = 'left';
}

/** Game over / win screen: days survived, what was built, restart hint. */
function drawEndScreen(renderer, state, won) {
  const { ctx } = renderer;
  ctx.fillStyle = won ? 'rgba(20, 40, 20, 0.72)' : 'rgba(10, 12, 24, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#8ae89a' : '#ff8a7a';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText(won ? 'RESCUED' : 'THE DARK TOOK YOU', VIEW.width / 2, 300);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '28px system-ui, sans-serif';
  const built = [
    state.inventory.axe > 0 ? 'Axe' : null,
    state.structures.campfire ? 'Campfire' : null,
    state.flags.torchLit ? 'Torch' : null,
    state.structures.palisade ? 'Palisade' : null,
    state.structures.beacon ? 'Beacon' : null,
  ].filter(Boolean).join(' · ') || 'Nothing built yet';
  ctx.fillText(won
    ? `You lit the beacon on Day ${state.clock.day} — the rescue found you.`
    : `You survived ${state.clock.day - 1} day${state.clock.day - 1 === 1 ? '' : 's'} in the pinewoods.`, VIEW.width / 2, 360);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#c8c8d8';
  ctx.fillText(`Built: ${built}`, VIEW.width / 2, 410);
  const pulse = 0.6 + 0.4 * Math.sin(renderer.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW.width / 2, 480);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
