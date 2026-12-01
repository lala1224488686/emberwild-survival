// Emberwild — the rules. One file, one job: own the whole game state and advance it one
// fixed step at a time (movement, gathering, building, hunger, day/night, wolves, scoring).
// The renderer only reads this state; it never changes it.

import {
  VIEW, WORLD, DAY_LENGTH, NIGHT_START, NIGHT_END, PLAYER, TREE, ROCK, BUSH,
  COST, FIRE, SPIKE, WOLF, SCORE,
} from './config.js';
import { generateWorld, nearestResource, collideWorld, inLake } from './world.js';
import { createPlayer, createWolf, stepWolf, spawnBurst, spawnFloat, stepParticles, stepFloats, clampStat } from './entities.js';
import { clamp, dist, angleTo, angleDiff } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

export const STEP = 1 / 60;

/** A fresh game for `seed`. Nothing here reads the clock or the DOM: it is pure state. */
export function createGame(seed) {
  const world = generateWorld(seed);
  const game = {
    seed,
    world,
    screen: SCREEN_TITLE,
    paused: false,
    time: 0, // seconds since the run started
    day: 1,
    dayT: 0.08, // 0 = 06:00 dawn, 0.5 = 18:00 dusk
    player: createPlayer(world.spawn),
    inv: { wood: 0, stone: 0, food: 3 },
    fires: [],
    spikes: [],
    wolves: [],
    particles: [],
    floats: [],
    toasts: [],
    stats: { gathered: 0, built: 0, slain: 0, eaten: 0, chopped: 0 },
    best: 0,
    spawnTimer: 6, // first wolf of a night waits a few seconds after dark
    wasNight: false,
    buildMode: null, // 'campfire' | 'spikes' | null
    buildGhost: null, // {x, y, ok} while placing
    overReason: '',
    warnedHunger: false,
    userPaused: false, // P toggles this during play; the shot-mode freeze is `paused`
    muted: false,
    camera: { x: clamp(world.spawn.x - VIEW.width / 2, 0, WORLD.width - VIEW.width), y: clamp(world.spawn.y - VIEW.height / 2, 0, WORLD.height - VIEW.height) },
    autoMove: null, // {x, y} unit vector, set by the demo autopilot
    autoAct: null, // 'gather' | 'attack', set by the demo autopilot
  };
  return game;
}

/** 0 = full daylight … 1 = deepest night. Drives the renderer's darkness and the wolves. */
export function nightFactor(game) {
  const t = game.dayT;
  if (t < NIGHT_START) return 0;
  if (t < NIGHT_START + 0.08) return (t - NIGHT_START) / 0.08;
  if (t < NIGHT_END) return 1;
  return 1 - (t - NIGHT_END) / (1 - NIGHT_END);
}

/** Human clock for the HUD: dayT 0 → 06:00, 0.5 → 18:00. */
export function clockLabel(game) {
  const hours = 6 + game.dayT * 24;
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function score(game) {
  return (game.day - 1) * SCORE.perDay + game.stats.slain * SCORE.perWolf
    + game.stats.gathered * SCORE.perGather + game.stats.built * SCORE.perBuild;
}

export function toast(game, text) {
  game.toasts.push({ text, life: 3.2 });
  if (game.toasts.length > 4) game.toasts.shift();
}

function canAfford(game, cost) {
  return game.inv.wood >= (cost.wood || 0) && game.inv.stone >= (cost.stone || 0);
}

function pay(game, cost) {
  game.inv.wood -= cost.wood || 0;
  game.inv.stone -= cost.stone || 0;
}

function freeSpot(game, x, y, minDist) {
  if (inLake(x, y, game.world.lake)) return false;
  if (dist(x, y, game.player.x, game.player.y) < 70) return false;
  for (const f of game.fires) if (dist(x, y, f.x, f.y) < minDist) return false;
  for (const s of game.spikes) if (dist(x, y, s.x, s.y) < minDist) return false;
  for (const t of game.world.trees) if (t.hp > 0 && dist(x, y, t.x, t.y) < 50) return false;
  for (const r of game.world.rocks) if (r.hp > 0 && dist(x, y, r.x, r.y) < 50) return false;
  return true;
}

/** Try to place the pending build at the mouse position; returns true when placed. */
export function tryBuild(game, wx, wy, sfx, rng) {
  const kind = game.buildMode;
  if (!kind) return false;
  const cost = COST[kind];
  if (!canAfford(game, cost)) {
    toast(game, kind === 'campfire' ? 'Need 5 wood + 2 stone for a campfire' : 'Need 4 wood for spikes');
    return false;
  }
  if (!freeSpot(game, wx, wy, 70)) {
    toast(game, 'No room to build here');
    return false;
  }
  pay(game, cost);
  if (kind === 'campfire') {
    game.fires.push({ x: wx, y: wy, born: game.time });
    spawnBurst(game.particles, wx, wy, '#ffb347', 14, 90, 0.8, 5, rng);
    spawnFloat(game.floats, wx, wy - 20, 'Campfire built!', '#ffb347');
    toast(game, 'Campfire lit — warmth heals you, wolves keep their distance');
  } else {
    game.spikes.push({ x: wx, y: wy, born: game.time });
    spawnBurst(game.particles, wx, wy, '#c9a06a', 10, 80, 0.6, 4, rng);
    spawnFloat(game.floats, wx, wy - 20, 'Spikes set!', '#e8c890');
    toast(game, 'Spike trap set — wolves that step on it bleed');
  }
  game.stats.built += 1;
  if (sfx) sfx.build();
  game.buildMode = null;
  game.buildGhost = null;
  return true;
}

/** One axe/swing hit on the nearest resource in range. */
function gatherHit(game, sfx, rng) {
  const p = game.player;
  const found = nearestResource(game.world, p.x, p.y, PLAYER.gatherRange);
  if (!found) return false;
  const { item, kind } = found;
  if (kind === 'bush') {
    game.inv.food += BUSH.berries;
    item.berries = 0;
    item.regrow = BUSH.regrowSeconds;
    game.stats.gathered += BUSH.berries;
    spawnBurst(game.particles, item.x, item.y - 8, '#c93a5e', 10, 90, 0.6, 4, rng);
    spawnFloat(game.floats, item.x, item.y - 24, `+${BUSH.berries} Berries`, '#ff8fb0');
    if (sfx) sfx.pickup();
    return true;
  }
  item.hp -= 1;
  item.shake = 0.25;
  if (kind === 'tree') {
    spawnBurst(game.particles, item.x, item.y, '#7ec850', 8, 110, 0.55, 4, rng);
    if (sfx) sfx.chop();
  } else {
    spawnBurst(game.particles, item.x, item.y, '#b9b9c0', 8, 110, 0.55, 4, rng);
    if (sfx) sfx.mine();
  }
  if (item.hp <= 0) {
    if (kind === 'tree') {
      game.inv.wood += TREE.wood;
      game.stats.gathered += TREE.wood;
      game.stats.chopped += 1;
      spawnFloat(game.floats, item.x, item.y - 30, `+${TREE.wood} Wood`, '#a8e063');
      spawnBurst(game.particles, item.x, item.y - 10, '#8a5a2b', 16, 150, 0.8, 5, rng);
    } else {
      game.inv.stone += ROCK.stone;
      game.stats.gathered += ROCK.stone;
      spawnFloat(game.floats, item.x, item.y - 30, `+${ROCK.stone} Stone`, '#d5d5dd');
      spawnBurst(game.particles, item.x, item.y - 10, '#9a9aa2', 16, 150, 0.8, 5, rng);
    }
    if (sfx) sfx.pickup();
  }
  return true;
}

/** One spear swing: hits wolves inside the arc in front of the player. */
function attack(game, sfx, rng) {
  const p = game.player;
  if (p.attackCd > 0) return;
  p.attackCd = PLAYER.attackCooldown;
  p.swing = 0.28;
  p.swingAngle = p.facing;
  if (sfx) sfx.swing();
  let hitAny = false;
  for (let i = game.wolves.length - 1; i >= 0; i -= 1) {
    const w = game.wolves[i];
    const d = dist(p.x, p.y, w.x, w.y);
    if (d > PLAYER.attackRange + w.radius) continue;
    const a = angleTo(p.x, p.y, w.x, w.y);
    if (Math.abs(angleDiff(p.facing, a)) > PLAYER.attackArc / 2 + 0.25) continue;
    w.hp -= PLAYER.attackDamage;
    w.flash = 0.18;
    const kb = 12;
    w.x += Math.cos(a) * kb;
    w.y += Math.sin(a) * kb;
    spawnBurst(game.particles, w.x, w.y, '#e5484d', 10, 130, 0.5, 4, rng);
    hitAny = true;
    if (w.hp <= 0) {
      game.wolves.splice(i, 1);
      game.stats.slain += 1;
      game.inv.food += WOLF.meatDrop;
      spawnFloat(game.floats, w.x, w.y - 20, `Wolf down! +${WOLF.meatDrop} Meat`, '#ffd166');
      spawnBurst(game.particles, w.x, w.y, '#8a5a2b', 14, 140, 0.7, 5, rng);
      if (sfx) sfx.wolfDie();
    }
  }
  if (hitAny && sfx) sfx.hit();
}

function spawnWolves(game, rng) {
  const night = nightFactor(game) > 0.6;
  if (!night) return;
  const cap = Math.min(2 + game.day, 7);
  if (game.wolves.length >= cap) return;
  game.spawnTimer -= STEP;
  if (game.spawnTimer > 0) return;
  game.spawnTimer = Math.max(2.2, 6 - game.day * 0.5);
  const p = game.player;
  const a = rng.range(0, Math.PI * 2);
  const r = 560 + rng.range(0, 120);
  const x = clamp(p.x + Math.cos(a) * r, 60, WORLD.width - 60);
  const y = clamp(p.y + Math.sin(a) * r, 60, WORLD.height - 60);
  game.wolves.push(createWolf(x, y, game.day, rng));
  toast(game, game.day === 1 ? 'Something moves in the dark… wolves!' : 'More wolves close in!');
}

/**
 * Advance the game one fixed step. `input` may be null (demo autopilot passes its own
 * synthetic input). `sfx` may be null (headless staging stays silent).
 */
export function stepGame(game, input, sfx, rng) {
  game.time += STEP;
  const p = game.player;

  // --- clock & day/night -------------------------------------------------
  game.dayT += STEP / DAY_LENGTH;
  if (game.dayT >= 1) {
    game.dayT -= 1;
    game.day += 1;
    game.wolves.length = 0; // dawn sends the pack home at once, no stragglers
    game.spawnTimer = 6; // every night's first wolf waits a few seconds after dark
    toast(game, `Day ${game.day} — you survived the night!  +${SCORE.perDay} pts`);
    if (sfx) sfx.dawn();
  }
  const night = nightFactor(game);
  if (night > 0.6 && !game.wasNight) {
    toast(game, 'Night falls — stay near your fire, spear ready');
    if (sfx) sfx.dusk();
  }
  game.wasNight = night > 0.6;

  // --- player movement ---------------------------------------------------
  let mx = 0;
  let my = 0;
  if (input) {
    if (input.held('a', 'arrowleft')) mx -= 1;
    if (input.held('d', 'arrowright')) mx += 1;
    if (input.held('w', 'arrowup')) my -= 1;
    if (input.held('s', 'arrowdown')) my += 1;
  }
  if (game.autoMove) {
    mx = game.autoMove.x;
    my = game.autoMove.y;
  }
  const moving = mx !== 0 || my !== 0;
  p.moving = moving;
  if (moving) {
    const len = Math.hypot(mx, my);
    const nx = p.x + (mx / len) * PLAYER.speed * STEP;
    const ny = p.y + (my / len) * PLAYER.speed * STEP;
    const fixed = collideWorld(game.world, nx, ny, PLAYER.radius);
    p.x = fixed.x;
    p.y = fixed.y;
    p.facing = Math.atan2(my, mx);
    p.walkPhase += STEP * 11;
  }

  // --- build ghost follows the mouse --------------------------------------
  if (game.buildMode && input) {
    const wx = game.camera.x + input.mouse.x;
    const wy = game.camera.y + input.mouse.y;
    game.buildGhost = { x: wx, y: wy, ok: freeSpot(game, wx, wy, 70) && canAfford(game, COST[game.buildMode]) };
  } else {
    game.buildGhost = null;
  }

  // --- actions -------------------------------------------------------------
  if (input) {
    if (input.wasPressed('q')) {
      if (game.inv.food > 0 && p.hunger < PLAYER.maxHunger) {
        game.inv.food -= 1;
        p.hunger = clampStat(p.hunger + PLAYER.eatHunger, PLAYER.maxHunger);
        game.stats.eaten += 1;
        spawnFloat(game.floats, p.x, p.y - 30, `+${PLAYER.eatHunger} Hunger`, '#ffb347');
        if (sfx) sfx.eat();
      } else if (game.inv.food <= 0) {
        toast(game, 'No food — pick berries from the bushes');
      }
    }
    if (input.wasPressed('1')) {
      game.buildMode = game.buildMode === 'campfire' ? null : 'campfire';
      if (game.buildMode) toast(game, 'Placing campfire — click open ground (5 wood + 2 stone)');
    }
    if (input.wasPressed('2')) {
      game.buildMode = game.buildMode === 'spikes' ? null : 'spikes';
      if (game.buildMode) toast(game, 'Placing spikes — click open ground (4 wood)');
    }
    if (input.wasPressed('escape')) game.buildMode = null;
    if (input.wasPressed('m')) {
      game.muted = sfx ? sfx.toggleMute() : !game.muted;
      toast(game, game.muted ? 'Sound off' : 'Sound on');
    }
    if (input.mouse.clicked) {
      if (game.buildMode) {
        const wx = game.camera.x + input.mouse.x;
        const wy = game.camera.y + input.mouse.y;
        tryBuild(game, wx, wy, sfx, rng);
      } else {
        // Aim the spear at the click, then swing. A click on a resource gathers it.
        const wx = game.camera.x + input.mouse.x;
        const wy = game.camera.y + input.mouse.y;
        p.facing = angleTo(p.x, p.y, wx, wy);
        // A click on a resource in reach gathers it; any other click swings the spear.
        const near = nearestResource(game.world, p.x, p.y, PLAYER.gatherRange);
        if (near && dist(p.x, p.y, near.item.x, near.item.y) < PLAYER.gatherRange + near.item.radius) {
          gatherHit(game, sfx, rng);
        } else {
          attack(game, sfx, rng);
        }
      }
    }
    if (input.wasPressed('e', ' ')) gatherHit(game, sfx, rng);
    if (input.wasPressed('f')) attack(game, sfx, rng);
  }
  if (game.autoAct === 'gather' && game.gatherCd <= 0) {
    gatherHit(game, sfx, rng);
    game.gatherCd = 0.45;
  }
  if (game.autoAct === 'attack') attack(game, sfx, rng);
  game.gatherCd = Math.max(0, (game.gatherCd || 0) - STEP);

  // --- hunger & health ------------------------------------------------------
  p.hunger = clampStat(p.hunger - PLAYER.hungerDrain * STEP, PLAYER.maxHunger);
  if (p.hunger < 20 && !game.warnedHunger) {
    game.warnedHunger = true;
    toast(game, 'You are starving — eat berries (Q) before your health drains!');
  } else if (p.hunger > 30) {
    game.warnedHunger = false;
  }
  if (p.hunger <= 0) {
    p.hp -= PLAYER.starveDps * STEP;
  }
  let nearFire = false;
  for (const f of game.fires) {
    if (dist(p.x, p.y, f.x, f.y) < FIRE.healRadius) nearFire = true;
  }
  if (nearFire && p.hp > 0) {
    p.hp = clampStat(p.hp + PLAYER.healNearFire * STEP, PLAYER.maxHp);
  }
  p.attackCd = Math.max(0, p.attackCd - STEP);
  p.swing = Math.max(0, p.swing - STEP);
  p.hurtFlash = Math.max(0, p.hurtFlash - STEP);

  // --- bushes regrow ---------------------------------------------------------
  for (const b of game.world.bushes) {
    if (b.berries <= 0) {
      b.regrow -= STEP;
      if (b.regrow <= 0) b.berries = BUSH.berries;
    }
  }
  for (const t of game.world.trees) t.shake = Math.max(0, t.shake - STEP);
  for (const r of game.world.rocks) r.shake = Math.max(0, r.shake - STEP);

  // --- wolves -----------------------------------------------------------------
  spawnWolves(game, rng);
  for (let i = game.wolves.length - 1; i >= 0; i -= 1) {
    const w = game.wolves[i];
    const d = stepWolf(w, p, game.fires, game.time, STEP);
    // Spike traps bite.
    for (const s of game.spikes) {
      if (dist(w.x, w.y, s.x, s.y) < SPIKE.radius + w.radius * 0.5) {
        w.hp -= SPIKE.damage * STEP * 2;
        w.slowUntil = game.time + SPIKE.slowSeconds;
        if (rng.next() < STEP * 6) spawnBurst(game.particles, w.x, w.y, '#e8c890', 3, 80, 0.4, 3, rng);
        if (w.hp <= 0) {
          game.wolves.splice(i, 1);
          game.stats.slain += 1;
          game.inv.food += WOLF.meatDrop;
          spawnFloat(game.floats, w.x, w.y - 20, `Trap kill! +${WOLF.meatDrop} Meat`, '#ffd166');
          if (sfx) sfx.wolfDie();
          break; // the wolf is gone: stop checking the other spikes this step
        }
      }
    }
    if (w.hp <= 0) continue; // killed by a trap above: no posthumous bite
    // Contact attack.
    if (d < 30 + w.radius && w.attackCd <= 0 && p.hp > 0) {
      w.attackCd = WOLF.attackCooldown;
      w.retreatUntil = game.time + 0.9;
      p.hp -= w.damage;
      p.hurtFlash = 0.35;
      const a = angleTo(w.x, w.y, p.x, p.y);
      const fixed = collideWorld(game.world, p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34, PLAYER.radius);
      p.x = fixed.x;
      p.y = fixed.y;
      spawnBurst(game.particles, p.x, p.y, '#e5484d', 8, 120, 0.5, 4, rng);
      if (sfx) sfx.hurt();
    }
  }

  // --- particles, floats, toasts ----------------------------------------------
  stepParticles(game.particles, STEP);
  stepFloats(game.floats, STEP);
  for (let i = game.toasts.length - 1; i >= 0; i -= 1) {
    game.toasts[i].life -= STEP;
    if (game.toasts[i].life <= 0) game.toasts.splice(i, 1);
  }

  // --- death --------------------------------------------------------------------
  if (p.hp <= 0 && game.screen === SCREEN_PLAY) {
    p.hp = 0;
    game.screen = SCREEN_OVER;
    game.overReason = p.hunger <= 0
      ? 'Starved in the wild — the belly betrays before the teeth do.'
      : 'The wolves of the vale drag you down.';
    game.best = Math.max(game.best, score(game));
    if (sfx) sfx.gameOver();
  }

  // --- camera ----------------------------------------------------------------------
  const camX = clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
  const camY = clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
  game.camera = { x: camX, y: camY };
}

/** Start a fresh run from the title screen (keeps the best score). */
export function startRun(game) {
  const best = game.best;
  const fresh = createGame(game.seed);
  fresh.best = best;
  fresh.screen = SCREEN_PLAY;
  Object.keys(fresh).forEach((k) => { game[k] = fresh[k]; });
}
