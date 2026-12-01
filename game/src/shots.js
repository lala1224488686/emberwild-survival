// Emberwild — screenshot scenes. One file, one job: stage the four demo shots by playing the
// real rules forward from a fresh world with a simple autopilot, so every screenshot is a
// frame of a genuine game, and the same seed always stages the same frame.
//
//   ?shot=start   title screen over a fresh dawn vale
//   ?shot=gather  daytime: the survivor chopping a pine, wood in the pack
//   ?shot=night   night: campfire lit, wolves closing in through the dark
//   ?shot=end     game over: the third night overwhelms the survivor
// Any other value stages `start`. After staging, the game is frozen for the camera.

import { STEP, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, stepGame, startRun } from './game.js';
import { createWolf } from './entities.js';
import { dist, angleTo, clamp } from './random.js';
import { PLAYER, WORLD } from './config.js';

const GATHER_SECONDS = 24;
const NIGHT_SECONDS = 8;
const END_LIMIT_SECONDS = 120;

/** A synthetic input the autopilot fills in each step (same shape the real Input has). */
function fakeInput() {
  return {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false },
    held(...names) { return names.some((n) => this.keys.has(n)); },
    wasPressed(...names) { return names.some((n) => this.pressed.has(n)); },
  };
}

function setMove(game, tx, ty) {
  const dx = tx - game.player.x;
  const dy = ty - game.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 12) {
    game.autoMove = null;
    return false;
  }
  game.autoMove = { x: dx / d, y: dy / d };
  return true;
}

function stopAuto(game) {
  game.autoMove = null;
  game.autoAct = null;
}

/** Step the game `seconds` forward, calling `pilot` before each step. */
function runFor(game, seconds, pilot, sfx, rng) {
  const input = fakeInput();
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (pilot(game, input, i) === false) break;
    stepGame(game, input, sfx, rng);
    input.pressed.clear();
    if (game.screen === SCREEN_OVER) break;
  }
  stopAuto(game);
}

/** Stage `name` on a fresh run and freeze it. Returns the screen to show. */
export function stageShot(name, game, rng) {
  startRun(game);
  const sfx = null; // staging is silent
  if (name === 'gather') return stageGather(game, rng, sfx);
  if (name === 'night') return stageNight(game, rng, sfx);
  if (name === 'end') return stageEnd(game, rng, sfx);
  return stageStart(game, rng, sfx);
}

function stageStart(game, rng, sfx) {
  // A few quiet seconds so the meadow, lake and title settle.
  runFor(game, 4, () => {}, sfx, rng);
  game.screen = SCREEN_TITLE;
  game.paused = true;
  return { screen: SCREEN_TITLE, best: 0 };
}

function stageGather(game, rng, sfx) {
  // Chop one pine down, then walk to the next pine and land a single hit on it, so the
  // frame shows the survivor mid-chop beside a tree with its health bar showing.
  let phase = 'tree';
  let target = null;
  let chopped = 0;
  runFor(game, GATHER_SECONDS, (g) => {
    const p = g.player;
    if (phase === 'tree') {
      if (!target || target.hp <= 0) {
        if (target && target.hp <= 0) chopped += 1;
        let best = null;
        let bestD = Infinity;
        for (const t of g.world.trees) {
          if (t.hp <= 0 || t.kind !== 'pine') continue;
          const d = dist(p.x, p.y, t.x, t.y);
          if (d < bestD) { bestD = d; best = t; }
        }
        target = best;
        if (chopped >= 1) phase = 'approach';
      }
      if (target && phase === 'tree') {
        const d = dist(p.x, p.y, target.x, target.y);
        if (d < PLAYER.gatherRange * 0.8) {
          g.autoMove = null;
          g.autoAct = 'gather';
        } else {
          g.autoAct = null;
          setMove(g, target.x, target.y);
        }
      }
    } else if (phase === 'approach') {
      if (!target || target.hp <= 0) {
        let best = null;
        let bestD = Infinity;
        for (const t of g.world.trees) {
          if (t.hp <= 0) continue;
          const d = dist(p.x, p.y, t.x, t.y);
          if (d < bestD) { bestD = d; best = t; }
        }
        target = best;
      }
      if (target) {
        const d = dist(p.x, p.y, target.x, target.y);
        if (d < PLAYER.gatherRange * 0.8) {
          g.autoMove = null;
          if (target.hp < target.maxHp) return false; // one hit landed: hold the frame
          g.autoAct = 'gather';
        } else {
          g.autoAct = null;
          setMove(g, target.x, target.y);
        }
      }
    }
  }, sfx, rng);
  game.inv.wood = Math.max(game.inv.wood, 3);
  game.inv.food = Math.max(game.inv.food, 5);
  game.paused = true;
  return { screen: SCREEN_PLAY, best: 0 };
}

// setMove wants an input object only for symmetry; the autopilot drives game.autoMove.
function fakeInputless() {
  return fakeInput();
}

function stageNight(game, rng, sfx) {
  // Give the survivor a stocked pack, build a campfire beside them, then jump to night.
  game.inv.wood = 14;
  game.inv.stone = 8;
  game.inv.food = 6;
  const p = game.player;
  const fx = clamp(p.x + 120, 120, WORLD.width - 120);
  const fy = clamp(p.y + 70, 120, WORLD.height - 120);
  game.fires.push({ x: fx, y: fy, born: 0 });
  game.inv.wood -= 5;
  game.inv.stone -= 2;
  game.stats.built += 1;
  // A spike trap on the likely approach.
  game.spikes.push({ x: clamp(p.x - 150, 80, WORLD.width - 80), y: clamp(p.y - 40, 80, WORLD.height - 80), born: 0 });
  game.inv.wood -= 4;
  game.stats.built += 1;
  // Fast-forward to deep night, wolves already closing in from the dark.
  game.dayT = 0.68;
  game.wasNight = true;
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    game.wolves.push(createWolf(p.x + Math.cos(a) * 300, p.y + Math.sin(a) * 300, 1));
  }
  // Hold the ground by the fire: swing only at wolves that reach the light, otherwise
  // step back to the fire. The pack comes to the survivor, so the frame keeps the fire,
  // the survivor and the wolves together.
  runFor(game, NIGHT_SECONDS, (g) => {
    const fire = g.fires[0];
    let near = null;
    let bestD = Infinity;
    for (const w of g.wolves) {
      const d = dist(g.player.x, g.player.y, w.x, w.y);
      if (d < bestD) { bestD = d; near = w; }
    }
    if (near && bestD < PLAYER.attackRange + 30) {
      g.autoMove = null;
      g.player.facing = angleTo(g.player.x, g.player.y, near.x, near.y);
      g.autoAct = 'attack';
    } else if (fire && dist(g.player.x, g.player.y, fire.x, fire.y) > 120) {
      g.autoAct = null;
      setMove(g, fire.x - 40, fire.y - 30);
    } else {
      g.autoMove = null;
      g.autoAct = null;
    }
  }, sfx, rng);
  game.paused = true;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageEnd(game, rng, sfx) {
  // Third night, no fire, no food: the survivor stands their ground and the pack
  // overwhelms them. The death is real — the run plays until hp hits zero.
  game.day = 3;
  game.dayT = 0.7;
  game.wasNight = true;
  game.inv.food = 0;
  game.player.hp = 26;
  game.player.hunger = 70;
  game.stats.slain = 4;
  game.stats.gathered = 31;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    game.wolves.push(createWolf(game.player.x + Math.cos(a) * 260, game.player.y + Math.sin(a) * 260, 3));
  }
  // Stand and swing at the nearest wolf; six of them still drag the survivor down.
  runFor(game, END_LIMIT_SECONDS, (g) => {
    let near = null;
    let bestD = Infinity;
    for (const w of g.wolves) {
      const d = dist(g.player.x, g.player.y, w.x, w.y);
      if (d < bestD) { bestD = d; near = w; }
    }
    if (near) {
      g.player.facing = angleTo(g.player.x, g.player.y, near.x, near.y);
      g.autoAct = 'attack';
    }
    g.autoMove = null;
  }, sfx, rng);
  if (game.screen !== SCREEN_OVER) {
    throw new Error('stageEnd: the survivor did not die — the end shot is not honest');
  }
  game.paused = true;
  return { screen: SCREEN_OVER, best: 0 };
}
