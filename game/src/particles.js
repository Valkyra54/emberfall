// Particles, pooled: embers, leaves, hit sparks, fireflies and wolf-eye
// glints. One fixed pool, no allocation inside the loop — dead particles are
// reused, never garbage-collected mid-frame.
const POOL_SIZE = 320;

/** Fresh particle pool: all slots dead until spawned. */
export function createParticles() {
  const pool = [];
  for (let i = 0; i < POOL_SIZE; i += 1) {
    pool.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff', gravity: 0, kind: 'spark' });
  }
  return { pool, next: 0 };
}

/** Spawn one particle, reusing the oldest pool slot. */
export function spawn(particles, x, y, vx, vy, life, size, color, kind, gravity) {
  const p = particles.pool[particles.next];
  particles.next = (particles.next + 1) % POOL_SIZE;
  p.alive = true;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy;
  p.life = life; p.maxLife = life;
  p.size = size; p.color = color; p.kind = kind || 'spark';
  p.gravity = gravity || 0;
}

/** A burst of hit sparks where the axe lands. */
export function burstSparks(particles, x, y, color) {
  for (let i = 0; i < 10; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 120;
    spawn(particles, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40, 0.3 + Math.random() * 0.25, 2 + Math.random() * 2, color, 'spark', 220);
  }
}

/** Embers rising off a lit campfire, one per few frames. */
export function spawnEmber(particles, x, y) {
  spawn(particles, x + (Math.random() - 0.5) * 22, y - 6,
    (Math.random() - 0.5) * 14, -30 - Math.random() * 40,
    0.9 + Math.random() * 0.7, 2 + Math.random() * 2.5,
    Math.random() < 0.5 ? '#ff9a2e' : '#ffd76a', 'ember', -30);
}

/** A drifting leaf, amber in the day, dim at night. */
export function spawnLeaf(particles, x, y) {
  spawn(particles, x, y, (Math.random() - 0.5) * 20, 12 + Math.random() * 18,
    2.5 + Math.random() * 2, 3 + Math.random() * 2,
    Math.random() < 0.5 ? '#c98a2e' : '#8a6a2e', 'leaf', 6);
}

/** A pale smoke puff rising off a lit campfire. */
export function spawnSmoke(particles, x, y) {
  spawn(particles, x + (Math.random() - 0.5) * 16, y - 18,
    (Math.random() - 0.5) * 8, -26 - Math.random() * 18,
    1.6 + Math.random() * 0.8, 6 + Math.random() * 5,
    '#c8c8d0', 'smoke', -12);
}

/** Fireflies that only come out after dark, near the camp. */
export function spawnFirefly(particles, x, y) {
  spawn(particles, x, y, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24,
    1.5 + Math.random() * 1.5, 2.5, '#cfe86a', 'firefly', 0);
}

/** Advance every live particle one step. */
export function stepParticles(particles, dt) {
  for (const p of particles.pool) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'firefly') {
      p.vx += (Math.random() - 0.5) * 30 * dt;
      p.vy += (Math.random() - 0.5) * 30 * dt;
    }
  }
}
