// The world: one pine forest, one camp clearing, one pond. Generated from a
// seed into plain data (lists of things), separate from rendering. A flood
// fill from the spawn proves the camp and the resources are reachable.
import { CAMP, BEACON_SPOT, WORLD } from './config.js';
import { createRandom } from './random.js';

/** A resource node the player can gather from: pine, rock, bush, grass tuft. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const layout = rng.child(11);
  const decor = rng.child(23);
  const critters = rng.child(37);

  const pines = [];
  const rocks = [];
  const bushes = [];
  const grass = [];
  const rabbits = [];

  // Keep the camp clearing and the beacon spot open: nothing tall grows there.
  function clearOfCamp(x, y, pad) {
    const dc = Math.hypot(x - CAMP.x, y - CAMP.y);
    const db = Math.hypot(x - BEACON_SPOT.x, y - BEACON_SPOT.y);
    return dc > CAMP.radius + pad && db > 80 + pad;
  }

  // Pines in loose groves: pick grove centres, then scatter around them.
  for (let g = 0; g < 14; g += 1) {
    const gx = layout.range(120, WORLD.width - 120);
    const gy = layout.range(120, WORLD.height - 120);
    const count = layout.int(5, 10);
    for (let i = 0; i < count; i += 1) {
      const x = gx + layout.range(-160, 160);
      const y = gy + layout.range(-120, 120);
      if (x < 60 || x > WORLD.width - 60 || y < 60 || y > WORLD.height - 60) continue;
      if (!clearOfCamp(x, y, 26)) continue;
      pines.push({ x, y, hp: 3, size: layout.range(0.85, 1.25), sway: layout.range(0, Math.PI * 2) });
    }
  }
  // A few lone pines so the forest never reads as empty rows.
  for (let i = 0; i < 26; i += 1) {
    const x = layout.range(80, WORLD.width - 80);
    const y = layout.range(80, WORLD.height - 80);
    if (!clearOfCamp(x, y, 26)) continue;
    pines.push({ x, y, hp: 3, size: layout.range(0.8, 1.2), sway: layout.range(0, Math.PI * 2) });
  }

  for (let i = 0; i < 22; i += 1) {
    const x = layout.range(90, WORLD.width - 90);
    const y = layout.range(90, WORLD.height - 90);
    if (!clearOfCamp(x, y, 30)) continue;
    rocks.push({ x, y, hp: 2, size: layout.range(0.8, 1.3) });
  }
  for (let i = 0; i < 16; i += 1) {
    const x = layout.range(90, WORLD.width - 90);
    const y = layout.range(90, WORLD.height - 90);
    if (!clearOfCamp(x, y, 30)) continue;
    bushes.push({ x, y, hp: 2, size: layout.range(0.9, 1.2) });
  }
  // Grass tufts (fiber) grow near the clearing so the first torch is close.
  for (let i = 0; i < 30; i += 1) {
    const angle = decor.range(0, Math.PI * 2);
    const dist = decor.range(CAMP.radius + 20, 420);
    const x = CAMP.x + Math.cos(angle) * dist;
    const y = CAMP.y + Math.sin(angle) * dist;
    if (x < 60 || x > WORLD.width - 60 || y < 60 || y > WORLD.height - 60) continue;
    grass.push({ x, y, hp: 1, size: decor.range(0.8, 1.2) });
  }
  for (let i = 0; i < 5; i += 1) {
    const angle = critters.range(0, Math.PI * 2);
    const dist = critters.range(180, 520);
    rabbits.push({
      x: CAMP.x + Math.cos(angle) * dist,
      y: CAMP.y + Math.sin(angle) * dist,
      vx: 0, vy: 0, state: 'idle', timer: critters.range(0, 2), hp: 1,
    });
  }

  // The pond: a still blue patch in the north-west, decoration only.
  const pond = { x: 420, y: 300, rx: 190, ry: 120 };

  // Nothing gatherable grows in the pond: drop nodes that landed in it.
  function inPond(x, y) {
    const dx = (x - pond.x) / pond.rx;
    const dy = (y - pond.y) / pond.ry;
    return dx * dx + dy * dy < 1;
  }
  for (const list of [pines, rocks, bushes, grass]) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (inPond(list[i].x, list[i].y)) list.splice(i, 1);
    }
  }

  const world = { pines, rocks, bushes, grass, rabbits, pond, seed };
  world.reachable = floodFillOk(world);
  return world;
}

/**
 * Flood fill on a coarse grid from the camp: pines block, everything else is
 * open. True when at least 90% of the open cells are reachable — the forest
 * never walls the player in.
 */
export function floodFillOk(world) {
  const cell = 80;
  const cols = Math.ceil(WORLD.width / cell);
  const rows = Math.ceil(WORLD.height / cell);
  const blocked = new Uint8Array(cols * rows);
  for (const pine of world.pines) {
    const cx = Math.floor(pine.x / cell);
    const cy = Math.floor(pine.y / cell);
    if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) blocked[cy * cols + cx] = 1;
  }
  const startX = Math.floor(CAMP.x / cell);
  const startY = Math.floor(CAMP.y / cell);
  const seen = new Uint8Array(cols * rows);
  const stack = [startY * cols + startX];
  seen[startY * cols + startX] = 1;
  let reached = 0;
  let open = 0;
  for (let i = 0; i < cols * rows; i += 1) if (!blocked[i]) open += 1;
  while (stack.length > 0) {
    const at = stack.pop();
    reached += 1;
    const x = at % cols;
    const y = Math.floor(at / cols);
    const neighbours = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of neighbours) {
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const idx = ny * cols + nx;
      if (blocked[idx] || seen[idx]) continue;
      seen[idx] = 1;
      stack.push(idx);
    }
  }
  return open === 0 || reached / open >= 0.9;
}

/** Distance from a point to the nearest pine trunk (for spawn safety checks). */
export function nearestPine(world, x, y) {
  let best = Infinity;
  for (const pine of world.pines) {
    const d = Math.hypot(pine.x - x, pine.y - y);
    if (d < best) best = d;
  }
  return best;
}
