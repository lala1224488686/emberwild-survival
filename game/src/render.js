// Emberwild — the painter. One file, one job: draw the world, the creatures, the night and
// the HUD onto the canvas, plus the title and game-over screens. It only reads game state.

import { VIEW, WORLD, PLAYER, FIRE, COLORS } from './config.js';
import { nightFactor, clockLabel, score, SCREEN_TITLE, SCREEN_OVER } from './game.js';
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

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
  ctx.fill();
  ctx.fillStyle = '#2a2f26';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, x, y, Math.max(6, w * clamp(frac, 0, 1)), h, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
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

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot + (r.shake > 0 ? Math.sin(Date.now() / 30) * r.shake * 0.1 : 0));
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
function drawLighting(ctx, game) {
  const night = nightFactor(game);
  if (night <= 0.02) return;
  const cam = game.camera;
  const lights = [{ x: game.player.x, y: game.player.y, r: 240 }];
  for (const f of game.fires) lights.push({ x: f.x, y: f.y, r: FIRE.lightRadius });
  const off = document.createElement('canvas');
  off.width = VIEW.width;
  off.height = VIEW.height;
  const o = off.getContext('2d');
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

function drawHud(ctx, game) {
  const p = game.player;
  const night = nightFactor(game);
  // Top bar.
  ctx.fillStyle = COLORS.hudBg;
  roundRect(ctx, 12, 12, 400, 74, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  bar(ctx, 24, 22, 220, 18, p.hp / PLAYER.maxHp, COLORS.hp, `HP ${Math.ceil(p.hp)}`);
  bar(ctx, 24, 48, 220, 18, p.hunger / PLAYER.maxHunger, COLORS.hunger, `Hunger ${Math.ceil(p.hunger)}`);
  ctx.fillStyle = COLORS.cream;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${game.day}`, 260, 32);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = night > 0.5 ? '#9db8ff' : COLORS.gold;
  ctx.fillText(night > 0.5 ? `Night ${clockLabel(game)}` : `Day ${clockLabel(game)}`, 260, 54);
  // Sun/moon dial.
  const dialX = 392;
  const dialY = 40;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(dialX, dialY, 13, 0, Math.PI * 2);
  ctx.stroke();
  const a = -Math.PI / 2 + game.dayT * Math.PI * 2;
  ctx.fillStyle = night > 0.5 ? '#dfe8ff' : COLORS.gold;
  ctx.beginPath();
  ctx.arc(dialX + Math.cos(a) * 13, dialY + Math.sin(a) * 13, 5, 0, Math.PI * 2);
  ctx.fill();

  // Score, top right.
  ctx.fillStyle = COLORS.hudBg;
  roundRect(ctx, VIEW.width - 212, 12, 200, 74, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudEdge;
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${score(game)}`, VIEW.width - 28, 44);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('SCORE', VIEW.width - 28, 64);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`Wolves slain ${game.stats.slain}`, VIEW.width - 28, 80);

  // Inventory, bottom left.
  const chips = [
    [`Wood ${game.inv.wood}`, '#a8e063'],
    [`Stone ${game.inv.stone}`, '#d5d5dd'],
    [`Food ${game.inv.food}`, '#ff8fb0'],
  ];
  let ix = 12;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const [label, color] of chips) {
    const w = ctx.measureText(label).width + 30;
    ctx.fillStyle = COLORS.hudBg;
    roundRect(ctx, ix, VIEW.height - 46, w, 34, 9);
    ctx.fill();
    ctx.strokeStyle = COLORS.hudEdge;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ix + 13, VIEW.height - 29, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.cream;
    ctx.fillText(label, ix + 24, VIEW.height - 28);
    ix += w + 8;
  }
  // Build hints, bottom right.
  ctx.fillStyle = COLORS.hudBg;
  const hint = game.buildMode
    ? `Placing ${game.buildMode} — click open ground · Esc cancel`
    : '1 Campfire (5 wood+2 stone) · 2 Spikes (4 wood) · Q Eat · M Mute';
  ctx.font = '13px system-ui, sans-serif';
  const hw = ctx.measureText(hint).width + 24;
  roundRect(ctx, VIEW.width - hw - 12, VIEW.height - 46, hw, 34, 9);
  ctx.fill();
  ctx.strokeStyle = game.buildMode ? '#ffb347' : COLORS.hudEdge;
  ctx.stroke();
  ctx.fillStyle = game.buildMode ? '#ffd9a0' : '#d8d2c0';
  ctx.textAlign = 'left';
  ctx.fillText(hint, VIEW.width - hw, VIEW.height - 28);

  // Toasts, centre top.
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  game.toasts.forEach((t, i) => {
    const y = 104 + i * 26;
    ctx.globalAlpha = clamp(t.life, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const w = ctx.measureText(t.text).width + 24;
    roundRect(ctx, VIEW.width / 2 - w / 2, y - 15, w, 26, 8);
    ctx.fill();
    ctx.fillStyle = COLORS.cream;
    ctx.fillText(t.text, VIEW.width / 2, y + 3);
  });
  ctx.globalAlpha = 1;

  // Build ghost.
  if (game.buildGhost) {
    const g = game.buildGhost;
    const sx = g.x - game.camera.x;
    const sy = g.y - game.camera.y;
    ctx.strokeStyle = g.ok ? 'rgba(168, 224, 99, 0.9)' : 'rgba(229, 72, 77, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (game.buildMode === 'campfire') {
      ctx.fillStyle = g.ok ? 'rgba(255, 179, 71, 0.5)' : 'rgba(229, 72, 77, 0.4)';
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 14, 10, 0.82)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(6, 10, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 330, 92, 660, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERWILD', VIEW.width / 2, 178);
  ctx.fillStyle = '#ff9d5c';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('— Last Light of the Vale —', VIEW.width / 2, 214);
  ctx.fillStyle = COLORS.cream;
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'One survivor. One vale. Every night, the wolves come.',
    'Chop wood, mine stone, pick berries — and build a fire',
    'before dark, or the dark builds a grave for you.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, VIEW.width / 2, 254 + i * 26));
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('HOW TO SURVIVE', VIEW.width / 2, 360);
  ctx.fillStyle = '#e8e0cc';
  ctx.font = '15px system-ui, sans-serif';
  const controls = [
    'WASD / Arrows — walk      Click — chop, mine, pick, attack',
    'E — gather nearby      F — spear swing      Q — eat berries',
    '1 — build campfire (heals, holds wolves off)',
    '2 — build spike trap (4 wood)      R — restart after death',
  ];
  controls.forEach((l, i) => ctx.fillText(l, VIEW.width / 2, 388 + i * 26));
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to begin', VIEW.width / 2, 522);
  ctx.globalAlpha = 1;
  if (game.best > 0) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Best score: ${game.best}`, VIEW.width / 2, 548);
  }
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10, 4, 4, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 300, 130, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('THE WILD CLAIMS YOU', VIEW.width / 2, 200);
  ctx.fillStyle = COLORS.cream;
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText(game.overReason, VIEW.width / 2, 234);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`Score  ${score(game)}`, VIEW.width / 2, 292);
  ctx.fillStyle = '#e8e0cc';
  ctx.font = '16px system-ui, sans-serif';
  const rows = [
    `Days survived: ${game.day - 1}  (night ${game.day} unfinished)`,
    `Wolves slain: ${game.stats.slain}    Resources gathered: ${game.stats.gathered}`,
    `Built: ${game.stats.built}    Berries eaten: ${game.stats.eaten}`,
  ];
  rows.forEach((l, i) => ctx.fillText(l, VIEW.width / 2, 330 + i * 28));
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW.width / 2, 470);
  ctx.globalAlpha = 1;
  if (game.best > 0) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Best score: ${game.best}`, VIEW.width / 2, 500);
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
  for (const r of game.world.rocks) if (r.hp > 0) drawables.push({ y: r.y, draw: () => drawRock(ctx, r) });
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
}
