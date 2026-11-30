// main.js — entry point. Wires input, audio, game state and renderer
// into a requestAnimationFrame loop, and applies ?shot= scenes.

import { CONFIG } from './config.js';
import { seedFromUrl, shotFromUrl } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { createRenderer } from './render.js';
import { applyShot, markShotReady } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;

const seed = seedFromUrl(window.location.search);
const shot = shotFromUrl(window.location.search);
const audio = createAudio();
const input = createInput(canvas);
const game = createGame(seed, audio);
const renderer = createRenderer(canvas);

// Handle for play-tests and debugging (read-only use in tests).
window.__game = game;
window.__shotReady = false;

if (shot) {
  applyShot(game, shot, audio);
  if (shot === 'play') {
    // Park the mouse over clear ground near Wren so the build ghost
    // preview (campfire) is visible in the screenshot.
    input.mouse.x = 700;
    input.mouse.y = 500;
  }
}

let last = performance.now();
let frames = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  // In screenshot scenes the world is staged, not simulated: freeze the
  // clock so the scene never drifts between runs.
  if (!shot) {
    game.update(dt, input);
  } else if (game.state.screen === 'playing') {
    // Keep particles/flicker alive for a lively still, but do not advance
    // the clock, hunger or wolves.
    game.world.update(dt);
    game.particles.update(dt);
    game.floaters.update(dt);
    for (const b of game.state.buildings) {
      if (b.kind === 'campfire') {
        b.flicker += dt * 9;
        if (b.fuel > 0 && Math.random() < dt * 14) game.particles.fire(b.x, b.y - 6);
      }
    }
  }
  input.mouse.worldX = input.mouse.x + game.state.camera.x - CONFIG.canvasWidth / 2;
  input.mouse.worldY = input.mouse.y + game.state.camera.y - CONFIG.canvasHeight / 2;
  renderer.render(game, now / 1000, input.mouse);
  input.endFrame();
  frames++;
  if (shot && frames >= 3) markShotReady();
  if (statusEl) {
    statusEl.textContent =
      game.state.screen === 'playing'
        ? `Day ${game.state.day} · ${game.clockString()} · HP ${Math.ceil(game.state.health)} · Hunger ${Math.ceil(game.state.hunger)}`
        : `Ashenwood — ${game.state.screen}`;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
