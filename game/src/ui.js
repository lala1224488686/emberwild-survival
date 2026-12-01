// Emberwild — the screens over the world. One file, one job: the HUD (health, hunger,
// day clock, score, inventory, hints), the title screen and the game-over screen. It only
// reads game state; the world itself is drawn by render.js.

import { VIEW, PLAYER, COLORS, SCORE } from './config.js';
import { nightFactor, clockLabel, score } from './game.js';
import { clamp } from './random.js';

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

export function drawHud(ctx, game) {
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
    : '1 Campfire (5 wood+2 stone) · 2 Spikes (4 wood) · Q Eat · P Pause · M Mute';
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

export function drawTitle(ctx, game) {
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
    'P — pause',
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

export function drawGameOver(ctx, game) {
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
  ctx.fillStyle = '#b8b09a';
  ctx.font = '14px system-ui, sans-serif';
  const parts = [
    `Days ${(game.day - 1) * SCORE.perDay}`,
    `Wolves ${game.stats.slain * SCORE.perWolf}`,
    `Gathered ${game.stats.gathered * SCORE.perGather}`,
    `Built ${game.stats.built * SCORE.perBuild}`,
  ];
  ctx.fillText(parts.join('  ·  '), VIEW.width / 2, 418);
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW.width / 2, 452);
  ctx.globalAlpha = 1;
  if (game.best > 0) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Best score: ${game.best}`, VIEW.width / 2, 484);
  }
}


/** "Paused" veil over a live game (the shot-mode freeze uses `paused`, not this). */
export function drawPaused(ctx, game) {
  if (!game.userPaused) return;
  ctx.fillStyle = 'rgba(6, 10, 6, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.cream;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 8);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 28);
}
