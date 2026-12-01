// Emberwild — the living things. One file, one job: factories and tiny updates for the player,
// the wolves, and the particles and floating text that make hits feel like hits.

import { PLAYER, WOLF, FIRE } from './config.js';
import { clamp, dist, angleTo } from './random.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    facing: -Math.PI / 2,
    moving: false,
    swing: 0, // seconds left of the spear swing animation
    swingAngle: 0,
    attackCd: 0,
    hurtFlash: 0,
    walkPhase: 0,
  };
}

export function createWolf(x, y, day, rng) {
  return {
    x, y,
    radius: WOLF.radius,
    // Gait phase from the seeded RNG so the same seed walks the same way.
    walkPhase: rng.range(0, 6), // rng is required, like in spawnBurst
    hp: WOLF.baseHp + WOLF.hpPerDay * (day - 1),
    maxHp: WOLF.baseHp + WOLF.hpPerDay * (day - 1),
    speed: WOLF.speed + WOLF.speedPerDay * (day - 1),
    damage: WOLF.damage + WOLF.damagePerDay * (day - 1),
    attackCd: 0,
    retreatUntil: 0, // after a bite the wolf backs off a beat, so bites stagger
    slowUntil: 0,
    flash: 0,
    state: 'hunt',
    facing: 0,
  };
}

/** Move a wolf one step toward the player, unless slowed or kept out by a campfire. */
export function stepWolf(wolf, player, fires, now, dt) {
  const slowed = now < wolf.slowUntil;
  let speed = wolf.speed * (slowed ? 0.45 : 1);
  let tx = player.x;
  let ty = player.y;
  // After a bite the wolf backs off a beat instead of chewing non-stop.
  if (now < wolf.retreatUntil) {
    const a = angleTo(player.x, player.y, wolf.x, wolf.y);
    tx = wolf.x + Math.cos(a) * 120;
    ty = wolf.y + Math.sin(a) * 120;
  }
  // Wolves will not step inside a campfire's keep-out ring.
  for (const fire of fires) {
    const d = dist(wolf.x, wolf.y, fire.x, fire.y);
    if (d < FIRE.wolfKeepOut) {
      const a = angleTo(fire.x, fire.y, wolf.x, wolf.y);
      tx = fire.x + Math.cos(a) * (FIRE.wolfKeepOut + 50);
      ty = fire.y + Math.sin(a) * (FIRE.wolfKeepOut + 50);
    }
  }
  const a = angleTo(wolf.x, wolf.y, tx, ty);
  wolf.facing = a;
  const d = dist(wolf.x, wolf.y, tx, ty);
  // A wolf that closes in lunges: the last stretch is a sprint, so a survivor who
  // waits for the pack to arrive trades blows instead of stunlocking it at range.
  if (d < WOLF.lungeRange) speed *= WOLF.lungeMultiplier;
  const step = Math.min(speed * dt, Math.max(0, d - 26));
  wolf.x += Math.cos(a) * step;
  wolf.y += Math.sin(a) * step;
  wolf.walkPhase += dt * 9;
  wolf.attackCd = Math.max(0, wolf.attackCd - dt);
  wolf.flash = Math.max(0, wolf.flash - dt);
  // Return the distance to the player (not to the wolf's current target, which can be
  // a retreat or fire-avoidance point): the bite check must measure player proximity.
  return dist(wolf.x, wolf.y, player.x, player.y);
}

/** A short-lived speck: wood chips, leaves, blood, embers, sparkles. */
export function spawnBurst(particles, x, y, color, count, speed = 120, life = 0.6, size = 4, rng) {
  const rnd = () => rng.next(); // rng is required: particles stay seeded, no silent fallback
  for (let i = 0; i < count; i += 1) {
    const a = rnd() * Math.PI * 2;
    const v = speed * (0.4 + rnd() * 0.8);
    particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 30,
      life: life * (0.6 + rnd() * 0.7),
      maxLife: life,
      size: size * (0.7 + rnd() * 0.6),
      color,
      gravity: 160,
    });
  }
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

/** Floating "+3 Wood" text that rises and fades. */
export function spawnFloat(floats, x, y, text, color = '#ffe9a8') {
  floats.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

export function stepFloats(floats, dt) {
  for (let i = floats.length - 1; i >= 0; i -= 1) {
    const f = floats[i];
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) floats.splice(i, 1);
  }
}

/** Clamp a value, shared by the simulation for health and hunger. */
export function clampStat(v, max) {
  return clamp(v, 0, max);
}
