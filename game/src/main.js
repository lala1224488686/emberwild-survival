// Emberwild — boot and loop. One file, one job: size the canvas, own the animation loop,
// translate URL demo parameters (?shot=…&seed=…) into a staged scene, and hand keys,
// clicks and sound to the game.
//
// Play it: open game/index.html from any static server (node serve.ts) and press ENTER.
// Demo shots: ?shot=start|gather|night|end&seed=1 freezes a staged scene for the camera.

import { VIEW } from './config.js';
import { createGame, stepGame, startRun, STEP, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './game.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261130') >>> 0 || 20261130;
const shotName = params.get('shot');
const rng = makeRng((seed ^ 0x9e3779b9) >>> 0);

const game = createGame(seed);
const input = new Input(canvas);
const sfx = new Sfx();
input.onFirstGesture = () => sfx.unlock();

function fitCanvas() {
  // The game renders at a fixed 1280x720 and scales to the window; input coordinates
  // are scaled back by the same factor.
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  input.setViewScale(VIEW.width / canvas.getBoundingClientRect().width);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let shot = null;
if (shotName) {
  shot = stageShot(shotName, game, rng);
  announce(shot.screen === SCREEN_OVER ? 'Game over screen' : shot.screen === SCREEN_TITLE ? 'Title screen' : 'Gameplay');
} else {
  announce('Title screen. Press Enter to play Emberwild.');
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.paused) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      // Title / game-over keys.
      if (game.screen === SCREEN_TITLE && (input.wasPressed('enter', ' ') || input.mouse.clicked)) {
        startRun(game);
        announce('Playing. Gather wood, stone and food before nightfall.');
      } else if (game.screen === SCREEN_OVER && input.wasPressed('r')) {
        startRun(game);
        announce('Playing. Gather wood, stone and food before nightfall.');
      }
      if (game.screen === SCREEN_PLAY && input.wasPressed('p')) {
        game.userPaused = !game.userPaused;
        announce(game.userPaused ? 'Paused. Press P to resume.' : 'Playing.');
      }
      if (game.screen === SCREEN_PLAY && !game.userPaused) stepGame(game, input, sfx, rng);
      else if (game.screen === SCREEN_TITLE) game.time += STEP;
      else if (game.screen === SCREEN_OVER) game.time += STEP; // game over: no pause state, keep the prompt pulsing
    }
    input.endFrame();
  }
  drawGame(ctx, game, game.time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Expose a tiny handle for play-testing and screenshots.
window.__emberwild = { game, seed, shot: shotName };
