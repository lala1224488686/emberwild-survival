// Emberwild — the vale itself. One file, one job: build the world from a seed (trees, rocks,
// berry bushes, a lake, flowers, stumps) and answer the spatial questions the rules ask
// (what resource is nearest, is a point blocked, is it in the lake).

import { WORLD, TREE, ROCK, BUSH } from './config.js';
import { makeRng, clamp, dist } from './random.js';

/**
 * Generate a fresh world for `seed`. Everything is placed by the seeded RNG, so the same
 * seed always grows the same vale. The player spawns near the centre, on open ground.
 */
export function generateWorld(seed) {
  const rng = makeRng(seed);
  const lake = { x: WORLD.width * 0.78, y: WORLD.height * 0.24, rx: 300, ry: 190 };
  const spawn = { x: WORLD.width / 2, y: WORLD.height / 2 };

  const farFrom = (x, y, min) =>
    dist(x, y, spawn.x, spawn.y) > min && dist(x, y, lake.x, lake.y) / 1 > min * 0.7;

  const trees = [];
  for (let i = 0; i < 74; i += 1) {
    const x = rng.range(60, WORLD.width - 60);
    const y = rng.range(60, WORLD.height - 60);
    if (!farFrom(x, y, 170)) continue;
    if (inLake(x, y, lake)) continue;
    trees.push({
      x, y,
      kind: rng.chance(0.55) ? 'pine' : 'oak',
      hp: TREE.hits,
      maxHp: TREE.hits,
      radius: TREE.radius,
      sway: rng.range(0, Math.PI * 2),
      shake: 0,
    });
  }

  const rocks = [];
  for (let i = 0; i < 30; i += 1) {
    const x = rng.range(60, WORLD.width - 60);
    const y = rng.range(60, WORLD.height - 60);
    if (!farFrom(x, y, 150)) continue;
    if (inLake(x, y, lake)) continue;
    rocks.push({ x, y, hp: ROCK.hits, maxHp: ROCK.hits, radius: ROCK.radius, shake: 0, rot: rng.range(0, Math.PI * 2) });
  }

  const bushes = [];
  for (let i = 0; i < 26; i += 1) {
    const x = rng.range(60, WORLD.width - 60);
    const y = rng.range(60, WORLD.height - 60);
    if (!farFrom(x, y, 130)) continue;
    if (inLake(x, y, lake)) continue;
    bushes.push({ x, y, berries: BUSH.berries, regrow: 0, radius: BUSH.radius, sway: rng.range(0, Math.PI * 2) });
  }

  // A few guaranteed resources near spawn, so the first minute always has something to do.
  const near = [
    { x: spawn.x - 190, y: spawn.y - 120, kind: 'pine' },
    { x: spawn.x + 210, y: spawn.y - 90, kind: 'oak' },
    { x: spawn.x - 150, y: spawn.y + 170, kind: 'pine' },
  ];
  for (const t of near) trees.push({ ...t, hp: TREE.hits, maxHp: TREE.hits, radius: TREE.radius, sway: 0, shake: 0 });
  bushes.push({ x: spawn.x + 130, y: spawn.y + 150, berries: BUSH.berries, regrow: 0, radius: BUSH.radius, sway: 0 });
  rocks.push({ x: spawn.x + 260, y: spawn.y + 60, hp: ROCK.hits, maxHp: ROCK.hits, radius: ROCK.radius, shake: 0, rot: 0.6 });

  const flowers = [];
  for (let i = 0; i < 130; i += 1) {
    const x = rng.range(30, WORLD.width - 30);
    const y = rng.range(30, WORLD.height - 30);
    if (inLake(x, y, lake)) continue;
    flowers.push({ x, y, kind: rng.chance(0.5) ? 'a' : 'b', phase: rng.range(0, Math.PI * 2) });
  }

  const grassTufts = [];
  for (let i = 0; i < 420; i += 1) {
    const x = rng.range(20, WORLD.width - 20);
    const y = rng.range(20, WORLD.height - 20);
    if (inLake(x, y, lake)) continue;
    grassTufts.push({ x, y, phase: rng.range(0, Math.PI * 2), len: rng.range(7, 14) });
  }

  return { seed, lake, spawn, trees, rocks, bushes, flowers, grassTufts };
}

/** True when the point is inside the lake ellipse (with a small margin). */
export function inLake(x, y, lake) {
  const dx = (x - lake.x) / (lake.rx + 12);
  const dy = (y - lake.y) / (lake.ry + 12);
  return dx * dx + dy * dy < 1;
}

/** The nearest living resource of any kind to (x, y), or null when none is close. */
export function nearestResource(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  const consider = (item, kind) => {
    if (kind === 'bush' && item.berries <= 0) return;
    const d = dist(x, y, item.x, item.y) - item.radius;
    if (d < bestD) {
      bestD = d;
      best = { item, kind };
    }
  };
  for (const t of world.trees) if (t.hp > 0) consider(t, 'tree');
  for (const r of world.rocks) if (r.hp > 0) consider(r, 'rock');
  for (const b of world.bushes) consider(b, 'bush');
  return best;
}

/** Keep a walker out of tree trunks, rocks and the lake; returns the corrected position. */
export function collideWorld(world, x, y, radius) {
  let nx = clamp(x, 30, WORLD.width - 30);
  let ny = clamp(y, 30, WORLD.height - 30);
  for (const t of world.trees) {
    if (t.hp <= 0) continue;
    pushOut(t, 14);
  }
  for (const r of world.rocks) {
    if (r.hp <= 0) continue;
    pushOut(r, r.radius * 0.8);
  }
  function pushOut(ob, solidR) {
    const d = dist(nx, ny, ob.x, ob.y);
    const min = solidR + radius;
    if (d > 0.01 && d < min) {
      const push = (min - d) / d;
      nx += (nx - ob.x) * push;
      ny += (ny - ob.y) * push;
    }
  }
  if (inLake(nx, ny, world.lake)) {
    // Slide back out along the lake's edge: push radially from the lake centre.
    const dx = (nx - world.lake.x) / world.lake.rx;
    const dy = (ny - world.lake.y) / world.lake.ry;
    const len = Math.hypot(dx, dy) || 1;
    nx = world.lake.x + (dx / len) * (world.lake.rx + radius + 4);
    ny = world.lake.y + (dy / len) * (world.lake.ry + radius + 4);
  }
  return { x: nx, y: ny };
}
