// Emberwild — the painter. One file, one job: draw the world, the creatures and the night
// onto the canvas. The HUD, title screen and game-over screen are delegated to ui.js.
// It only reads game state.

import { VIEW, WORLD, PLAYER, FIRE, COLORS } from './config.js';
import { nightFactor, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './game.js';
import { drawHud, drawTitle, drawGameOver, drawPaused } from './ui.js';
import { inLake } from './world.js';
import { clamp, lerp } from './random.js';

const groundCache = new WeakMap();

/** Pre-render the static ground (grass, dirt, lake, flowers, tufts) once per world. */
function groundCanvas(world) {
  let cached = groundCache.get(world);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = WORLD.width;
  c.height = WORLD.height;
  const g = c.getContext('2d');
  g.fillStyle = COLORS.grassA;
  g.fillRect(0, 0, WORLD.width, WORLD.height);
  // Mottled meadow patches.
  let seed = world.seed * 7 + 13;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 260; i += 1) {
    const x = rnd() * WORLD.width;
    const y = rnd() * WORLD.height;
    const r = 40 + rnd() * 130;
    g.fillStyle = rnd() < 0.5 ? COLORS.grassB : COLORS.grassC;
    g.globalAlpha = 0.25 + rnd() * 0.3;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.62, rnd() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // A worn dirt clearing around the spawn.
  g.fillStyle = COLORS.dirt;
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(world.spawn.x, world.spawn.y, 190, 130, 0.3, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  // The lake, with a pale shore and deep centre.
  const lake = world.lake;
  g.fillStyle = '#c9b183';
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx + 16, lake.ry + 14, 0, 0, Math.PI * 2);
  g.fill();
  const grad = g.createRadialGradient(lake.x, lake.y, 10, lake.x, lake.y, lake.rx);
  grad.addColorStop(0, COLORS.waterDeep);
  grad.addColorStop(1, COLORS.water);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2);
  g.fill();
  // Shoreline reeds.
  g.strokeStyle = '#4d7a35';
  g.lineWidth = 3;
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const x = lake.x + Math.cos(a) * (lake.rx + 6);
    const y = lake.y + Math.sin(a) * (lake.ry + 6);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 8, y - 14 - rnd() * 10);
    g.stroke();
  }
  // Grass tufts.
  g.strokeStyle = '#4a7439';
  g.lineWidth = 2;
  for (const t of world.grassTufts) {
    const sway = Math.sin(t.phase) * 2;
    g.beginPath();
    g.moveTo(t.x, t.y);
    g.lineTo(t.x - 3 + sway, t.y - t.len);
    g.moveTo(t.x + 2, t.y);
    g.lineTo(t.x + 4 + sway, t.y - t.len * 0.8);
    g.stroke();
  }
  // Flowers.
  for (const f of world.flowers) {
    g.fillStyle = f.kind === 'a' ? COLORS.flowerA : COLORS.flowerB;
    for (let p = 0; p < 5; p += 1) {
      const a = (p / 5) * Math.PI * 2;
      g.beginPath();
      g.arc(f.x + Math.cos(a) * 3.4, f.y + Math.sin(a) * 3.4, 2.6, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#fff3c4';
    g.beginPath();
    g.arc(f.x, f.y, 2.2, 0, Math.PI * 2);
    g.fill();
  }
  groundCache.set(world, c);
  return c;
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 0.9 + t.sway) * 0.02 + (t.shake > 0 ? Math.sin(time * 40) * t.shake * 0.12 : 0);
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(sway);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(6, 6, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trunk.
  ctx.fillStyle = COLORS.oakTrunk;
  ctx.fillRect(-5, -6, 10, 22);
  if (t.kind === 'pine') {
    ctx.fillStyle = COLORS.pineDark;
    triangle(ctx, 0, -78, 30, -18);
    ctx.fillStyle = COLORS.pine;
    triangle(ctx, 0, -92, 26, -34);
    triangle(ctx, 0, -66, 22, -6);
  } else {
    ctx.fillStyle = COLORS.oak;
    ctx.beginPath();
    ctx.arc(-14, -34, 22, 0, Math.PI * 2);
    ctx.arc(14, -36, 24, 0, Math.PI * 2);
    ctx.arc(0, -52, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5d8a3e';
    ctx.beginPath();
    ctx.arc(-8, -44, 12, 0, Math.PI * 2);
    ctx.arc(10, -48, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  // Health pips while being chopped.
  if (t.hp < t.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-16, -104, 32, 6);
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(-16, -104, 32 * (t.hp / t.maxHp), 6);
  }
  ctx.restore();
}

function triangle(ctx, cx, topY, halfW, baseY) {
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx - halfW, baseY);
  ctx.lineTo(cx + halfW, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawRock(ctx, r, time) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot + (r.shake > 0 ? Math.sin(time * 40) * r.shake * 0.1 : 0));
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(4, 6, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.rockDark;
  ctx.beginPath();
  ctx.moveTo(-24, 8);
  ctx.lineTo(-16, -14);
  ctx.lineTo(4, -20);
  ctx.lineTo(22, -8);
  ctx.lineTo(20, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.rock;
  ctx.beginPath();
  ctx.moveTo(-18, 4);
  ctx.lineTo(-12, -12);
  ctx.lineTo(4, -16);
  ctx.lineTo(16, -6);
  ctx.lineTo(14, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c9c9d1';
  ctx.beginPath();
  ctx.moveTo(-8, -10);
  ctx.lineTo(2, -13);
  ctx.lineTo(8, -6);
  ctx.lineTo(-2, -3);
  ctx.closePath();
  ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-16, -30, 32, 6);
    ctx.fillStyle = '#d5d5dd';
    ctx.fillRect(-16, -30, 32 * (r.hp / r.maxHp), 6);
  }
  ctx.restore();
}

function drawBush(ctx, b, time) {
  const sway = Math.sin(time * 1.1 + b.sway) * 0.03;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(sway);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(4, 5, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d6b2e';
  ctx.beginPath();
  ctx.arc(-12, -6, 15, 0, Math.PI * 2);
  ctx.arc(10, -8, 16, 0, Math.PI * 2);
  ctx.arc(0, -16, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4d7a35';
  ctx.beginPath();
  ctx.arc(-6, -12, 10, 0, Math.PI * 2);
  ctx.arc(8, -12, 9, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = COLORS.berry;
    const spots = [[-14, -10], [4, -18], [14, -6], [-2, -4], [10, -14]];
    for (const [x, y] of spots) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff7d9c';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.berry;
    }
  }
  ctx.restore();
}

function drawFire(ctx, f, time) {
  const flick = Math.sin(time * 9 + f.x) * 0.5 + Math.sin(time * 13.7 + f.y) * 0.5;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 30, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stone ring.
  ctx.fillStyle = COLORS.rockDark;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 22, Math.sin(a) * 14 + 2, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#5a3a1e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(12, -2);
  ctx.moveTo(12, 4);
  ctx.lineTo(-12, -2);
  ctx.stroke();
  // Flame: three layered teardrops.
  const h = 34 + flick * 5;
  flame(ctx, 0, -4, 15, h, '#ff7a1a');
  flame(ctx, 0, -2, 10, h * 0.72, '#ffb347');
  flame(ctx, 0, 0, 5.5, h * 0.45, '#ffe9a8');
  ctx.restore();
}

function flame(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.bezierCurveTo(x + w, y - h * 0.45, x + w * 0.7, y, x, y);
  ctx.bezierCurveTo(x - w * 0.7, y, x - w, y - h * 0.45, x, y - h);
  ctx.fill();
}

function drawSpikes(ctx, s) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * 13;
    const y = Math.sin(a) * 9;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 4);
    ctx.lineTo(x, y - 16);
    ctx.lineTo(x + 4, y + 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWolf(ctx, w, time) {
  const bob = Math.sin(w.walkPhase) * 2;
  ctx.save();
  ctx.translate(w.x, w.y + bob * 0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const flash = w.flash > 0;
  ctx.fillStyle = flash ? '#e8e8e8' : '#5a5a66';
  // Body.
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head (faces the player: draw toward facing via walk direction is complex; face left/right by x sign).
  const dir = Math.cos(w.facing || 0) >= 0 ? 1 : -1;
  ctx.beginPath();
  ctx.arc(16 * dir, -8, 11, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  triangle(ctx, 10 * dir, -26, 5, -14);
  triangle(ctx, 20 * dir, -26, 5, -14);
  // Snout.
  ctx.fillStyle = flash ? '#e8e8e8' : '#3f3f48';
  ctx.beginPath();
  ctx.ellipse(26 * dir, -6, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glowing eyes.
  ctx.fillStyle = '#ff5340';
  ctx.beginPath();
  ctx.arc(14 * dir, -10, 2.2, 0, Math.PI * 2);
  ctx.arc(20 * dir, -10, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = flash ? '#e8e8e8' : '#4a4a55';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-20, -2);
  ctx.quadraticCurveTo(-30, -10 + bob, -28, -18 + bob);
  ctx.stroke();
  // Legs.
  ctx.strokeStyle = flash ? '#d8d8d8' : '#484854';
  ctx.lineWidth = 4;
  for (const lx of [-12, -4, 6, 14]) {
    const lift = Math.sin(w.walkPhase + lx) * 3;
    ctx.beginPath();
    ctx.moveTo(lx, 6);
    ctx.lineTo(lx, 12 - Math.max(0, lift));
    ctx.stroke();
  }
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(-18, -34, 36, 5);
    ctx.fillStyle = '#e5484d';
    ctx.fillRect(-18, -34, 36 * (w.hp / w.maxHp), 5);
  }
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : Math.sin(time * 2) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.25);
  if (p.hurtFlash > 0) {
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 40);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = '#7a5c2e';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(14, -8, 13, 12);
  ctx.quadraticCurveTo(0, 16, -13, 12);
  ctx.quadraticCurveTo(-14, -8, 0, -16);
  ctx.fill();
  ctx.fillStyle = '#8f6d38';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(9, -8, 8, 10);
  ctx.quadraticCurveTo(0, 13, -8, 10);
  ctx.quadraticCurveTo(-9, -8, 0, -16);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#5d4522';
  ctx.beginPath();
  ctx.arc(0, -20, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(Math.cos(p.facing) * 3, -20 + Math.sin(p.facing) * 3, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath();
  ctx.arc(Math.cos(p.facing) * 4 - Math.sin(p.facing) * 2.5, -21 + Math.sin(p.facing) * 4, 1.4, 0, Math.PI * 2);
  ctx.arc(Math.cos(p.facing) * 4 + Math.sin(p.facing) * 2.5, -21 + Math.sin(p.facing) * 4, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Spear: held along the facing, swung wide while attacking.
  const swingA = p.swing > 0 ? p.swingAngle + Math.sin((0.28 - p.swing) / 0.28 * Math.PI) * 0.9 - 0.45 : p.facing;
  const sx = Math.cos(swingA);
  const sy = Math.sin(swingA);
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-sx * 8, -sy * 8 - 4);
  ctx.lineTo(sx * 30, sy * 30 - 4);
  ctx.stroke();
  ctx.fillStyle = '#c9c9d1';
  ctx.beginPath();
  ctx.moveTo(sx * 30, sy * 30 - 4);
  ctx.lineTo(sx * 40, sy * 40 - 4);
  ctx.lineTo(sx * 30 - sy * 5, sy * 30 - 4 + sx * 5);
  ctx.closePath();
  ctx.fill();
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -4, 44, p.swingAngle - 0.8, p.swingAngle + 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloats(ctx, floats) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const f of floats) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(f.text, f.x + 1, f.y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

/** The vignette + night darkness, with warm light punched out around the player and fires. */
// The night-lighting layer is one reused canvas, cleared each frame — allocating a
// fresh 1280x720 canvas 60 times a second was the frame-rate sink at night.
let lightCanvas = null;
let lightCtx = null;

function drawLighting(ctx, game) {
  const night = nightFactor(game);
  if (night <= 0.02) return;
  const cam = game.camera;
  const lights = [{ x: game.player.x, y: game.player.y, r: 240 }];
  for (const f of game.fires) lights.push({ x: f.x, y: f.y, r: FIRE.lightRadius });
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
    lightCtx = lightCanvas.getContext('2d');
  }
  const off = lightCanvas;
  const o = lightCtx;
  o.clearRect(0, 0, VIEW.width, VIEW.height);
  o.globalCompositeOperation = 'source-over';
  o.fillStyle = `rgba(8, 12, 34, ${0.78 * night})`;
  o.fillRect(0, 0, VIEW.width, VIEW.height);
  o.globalCompositeOperation = 'destination-out';
  for (const L of lights) {
    const sx = L.x - cam.x;
    const sy = L.y - cam.y;
    const g = o.createRadialGradient(sx, sy, 10, sx, sy, L.r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    o.fillStyle = g;
    o.beginPath();
    o.arc(sx, sy, L.r, 0, Math.PI * 2);
    o.fill();
  }
  ctx.drawImage(off, 0, 0);
  // Warm fire glow tint.
  for (const f of game.fires) {
    const sx = f.x - cam.x;
    const sy = f.y - cam.y;
    const g = ctx.createRadialGradient(sx, sy, 8, sx, sy, FIRE.lightRadius * 0.7);
    g.addColorStop(0, 'rgba(255, 170, 60, 0.20)');
    g.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - FIRE.lightRadius, sy - FIRE.lightRadius, FIRE.lightRadius * 2, FIRE.lightRadius * 2);
  }
}

/** Draw one frame of the game. `time` is the wall-clock seconds for animations. */
export function drawGame(ctx, game, time) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const cam = game.camera;
  // Ground.
  ctx.drawImage(groundCanvas(game.world), -cam.x, -cam.y);
  // Lake shimmer.
  const lake = game.world.lake;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const yy = lake.y - lake.ry * 0.4 + i * 34 + Math.sin(time * 0.8 + i * 2) * 4;
    ctx.beginPath();
    ctx.ellipse(lake.x, yy, lake.rx * (0.5 + i * 0.16), 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Y-sorted drawables: trees, rocks, bushes, fires, spikes, wolves, player.
  const drawables = [];
  for (const t of game.world.trees) if (t.hp > 0) drawables.push({ y: t.y, draw: () => drawTree(ctx, t, time) });
  for (const r of game.world.rocks) if (r.hp > 0) drawables.push({ y: r.y, draw: () => drawRock(ctx, r, time) });
  for (const b of game.world.bushes) drawables.push({ y: b.y, draw: () => drawBush(ctx, b, time) });
  for (const f of game.fires) drawables.push({ y: f.y, draw: () => drawFire(ctx, f, time) });
  for (const s of game.spikes) drawables.push({ y: s.y, draw: () => drawSpikes(ctx, s) });
  for (const w of game.wolves) drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, time) });
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game.player, time) });
  drawables.sort((a, b) => a.y - b.y);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const d of drawables) d.draw();
  drawParticles(ctx, game.particles);
  drawFloats(ctx, game.floats);
  ctx.restore();
  drawLighting(ctx, game);
  if (game.screen !== SCREEN_TITLE) drawHud(ctx, game);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, game);
  if (game.screen === SCREEN_OVER) drawGameOver(ctx, game);
  if (game.screen === SCREEN_PLAY) drawPaused(ctx, game);
}
