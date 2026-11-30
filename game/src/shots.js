// shots.js — deterministic screenshot scenes for ?shot=start|play|end.
// Each scene sets the game up exactly, waits one rendered frame, then
// sets window.__shotReady so the screenshot tool knows it is safe.
// No randomness here beyond the seeded world: seed=1 always.

import { CONFIG } from './config.js';
import { spawnWolf } from './entities.js';
import { dist } from './random.js';

// Put a campfire, some resources and a wolf pack around the player.
function stageNightCamp(game) {
  const s = game.state;
  const p = game.player;
  // Campfire just left of the player, fully fuelled and lit.
  const fire = { kind: 'campfire', x: p.x - 130, y: p.y + 40, fuel: 110, maxFuel: 120, flicker: 0.7, builtAtDay: 1 };
  s.buildings.push(fire);
  // A thorn fence on the other side.
  s.buildings.push({ kind: 'fence', x: p.x + 150, y: p.y - 60, hp: 60, maxHp: 60 });
  // A generous inventory, as if Wren has been gathering all day.
  s.inventory = { wood: 7, stone: 5, berry: 4, mushroom: 2 };
  s.stats.gathered = 18;
  s.stats.built = 2;
  // Three wolves closing in from the dark, just outside the firelight.
  const pack = [
    spawnWolf(p.x + 320, p.y - 120, () => 0.5),
    spawnWolf(p.x + 360, p.y + 60, () => 0.5),
    spawnWolf(p.x + 260, p.y + 180, () => 0.5),
  ];
  // spawnWolf uses range(rng,...) — give it a tiny deterministic rng.
  for (const w of pack) {
    w.facing = Math.atan2(p.y - w.y, p.x - w.x);
    w.state = 'chase';
  }
  s.wolves.push(...pack);
  s.selectedBuild = 'campfire';
}

export function applyShot(game, shot, audio) {
  const s = game.state;
  if (shot === 'start') {
    // Title screen over a bright morning wood.
    s.screen = 'title';
    s.day = 1;
    s.dayTime = 20;
    // Shift the camera so Wren stands visible left of the title panel.
    s.camera.x = game.player.x + 480;
    s.camera.y = game.player.y;
    s.health = 100;
    s.hunger = 92;
  } else if (shot === 'play') {
    // Night 1, campfire lit, wolves closing in, full HUD.
    s.screen = 'playing';
    s.day = 1;
    s.dayTime = 96; // just after dark (night starts at 90)
    s.nightSpawned = true;
    s.health = 78;
    s.hunger = 64;
    s.camera.x = game.player.x;
    s.camera.y = game.player.y;
    stageNightCamp(game);
    s.message = 'Night 1 — wolves! Stay near the fire!';
    s.messageTimer = 30;
  } else if (shot === 'end') {
    // Game over screen after a hard night.
    s.screen = 'over';
    s.day = 2;
    s.dayTime = 40;
    s.health = 0;
    s.hunger = 12;
    s.deathReason = 'Taken by the wolves.';
    s.stats.gathered = 24;
    s.stats.built = 2;
    s.stats.wolvesKilled = 1;
    s.stats.eaten = 3;
    s.camera.x = game.player.x;
    s.camera.y = game.player.y;
  }
  // Silence audio in screenshot mode; the game must never need a click.
  if (audio && audio.stopMusic) audio.stopMusic();
}

// Signal readiness after the scene has rendered at least once.
export function markShotReady() {
  window.__shotReady = true;
}
