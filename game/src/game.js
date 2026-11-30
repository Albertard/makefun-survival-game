// game.js — the heart of Ashenwood: the clock, the rules, the screens.
// Screens: title → playing ⇄ paused → over / win. One day is 150 s
// (90 s day, 60 s night); survive until dawn of day 4 to win.

import { CONFIG, BUILDINGS } from './config.js';
import { createWorld } from './world.js';
import {
  spawnNightPack,
  updateWolf,
  damageWolf,
  makeCampfire,
  makeFence,
  canAfford,
  payCost,
  placementValid,
  createParticles,
  createFloaters,
} from './entities.js';
import { clamp, dist, mulberry32, range } from './random.js';

export function createGame(seed, audio) {
  const rng = mulberry32(seed * 7919 + 13);
  let world = createWorld(seed);
  let particles = createParticles();
  let floaters = createFloaters();

  const player = {
    x: CONFIG.worldWidth / 2,
    y: CONFIG.worldHeight / 2,
    radius: CONFIG.playerRadius,
    facing: -Math.PI / 2,
    walkPhase: 0,
    moving: false,
    swing: 0, // seconds left of the axe-swing animation
    swingCooldown: 0,
    swingTarget: null, // {x, y} of the last swing, for particles
  };

  const state = {
    screen: 'title', // title | playing | paused | over | win
    day: 1,
    dayTime: 20, // seconds into the current day (starts mid-morning)
    health: CONFIG.playerMaxHealth,
    hunger: CONFIG.playerMaxHunger,
    hungerTimer: 0,
    inventory: { wood: 0, stone: 0, berry: 2, mushroom: 0 },
    selectedBuild: null, // 'campfire' | 'fence' | null
    buildings: [],
    wolves: [],
    nightSpawned: false,
    howled: false,
    stats: {
      gathered: 0,
      woodChopped: 0,
      stoneMined: 0,
      berriesPicked: 0,
      mushroomsPicked: 0,
      built: 0,
      wolvesDrivenOff: 0,
      wolvesKilled: 0,
      eaten: 0,
      nightsSurvived: 0,
    },
    message: '',
    messageTimer: 0,
    elapsed: 0,
    camera: { x: player.x, y: player.y },
    timeScale: 1,
  };

  // ------------------------------------------------------------ helpers

  function say(text, seconds) {
    state.message = text;
    state.messageTimer = seconds || 2.4;
  }

  function isNight() {
    return state.dayTime >= CONFIG.daySeconds;
  }

  function clockString() {
    // Day starts at 06:00; 150 s of game time = 24 h of clock time.
    const hours = 6 + (state.dayTime / CONFIG.dayLength) * 24;
    const h = Math.floor(hours) % 24;
    const m = Math.floor((hours - Math.floor(hours)) * 60);
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function nearestCampfire(maxRange) {
    let best = null;
    let bestD = maxRange;
    for (const b of state.buildings) {
      if (b.kind !== 'campfire') continue;
      const d = dist(player.x, player.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  function nearFireLit() {
    const fire = nearestCampfire(CONFIG.fireHealRadius);
    return fire && fire.fuel > 0 ? fire : null;
  }

  // ------------------------------------------------------------ actions

  function startGame() {
    state.screen = 'playing';
    audio.unlock();
    audio.startMusic();
    say('Day 1 — gather wood and stone before dark.', 3.5);
  }

  function restart() {
    const fresh = createGame(seed, audio);
    // Swap the fresh game's internals into this object so the renderer
    // and the window handle keep pointing at the same state object.
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, fresh.state);
    Object.keys(player).forEach((k) => delete player[k]);
    Object.assign(player, fresh.player);
    world = fresh.world;
    particles = fresh.particles;
    floaters = fresh.floaters;
    api.world = world;
    api.particles = particles;
    api.floaters = floaters;
    state.screen = 'playing';
    say('Day 1 — gather wood and stone before dark.', 3.5);
  }

  function gameOver(reason) {
    state.screen = 'over';
    state.deathReason = reason;
    audio.stopMusic();
    audio.lose();
  }

  function winGame() {
    state.screen = 'win';
    audio.stopMusic();
    audio.win();
  }

  function eat() {
    if (state.inventory.berry > 0) {
      state.inventory.berry -= 1;
      state.hunger = clamp(state.hunger + CONFIG.berryHunger, 0, CONFIG.playerMaxHunger);
      state.health = clamp(state.health + CONFIG.berryHealth, 0, CONFIG.playerMaxHealth);
      state.stats.eaten += 1;
      floaters.add(player.x, player.y - 34, '+25 hunger', '#8fd694');
      audio.eat();
      say('Ate a berry. Sweet, a little tart.');
      return true;
    }
    if (state.inventory.mushroom > 0) {
      state.inventory.mushroom -= 1;
      state.hunger = clamp(state.hunger + CONFIG.mushroomHunger, 0, CONFIG.playerMaxHunger);
      state.health = clamp(state.health + CONFIG.mushroomHealth, 0, CONFIG.playerMaxHealth);
      state.stats.eaten += 1;
      floaters.add(player.x, player.y - 34, '+15 hunger', '#d8a7e8');
      audio.eat();
      say('Ate a mushroom. Earthy. Filling enough.');
      return true;
    }
    say('Nothing to eat — pick berries from bushes.');
    audio.error();
    return false;
  }

  function feedFire() {
    const fire = nearestCampfire(130);
    if (!fire) {
      say('No campfire nearby to feed.');
      return false;
    }
    if (state.inventory.wood <= 0) {
      say('No wood — chop a tree first.');
      audio.error();
      return false;
    }
    state.inventory.wood -= 1;
    fire.fuel = Math.min(fire.maxFuel, fire.fuel + CONFIG.campfireRefuelSeconds);
    floaters.add(fire.x, fire.y - 30, '+60s fire', '#f2a541');
    audio.build();
    say('Fed the fire. It burns brighter.');
    return true;
  }

  function tryBuildAt(wx, wy) {
    const kind = state.selectedBuild;
    if (!kind) return false;
    const blueprint = BUILDINGS[kind];
    if (!canAfford(state.inventory, blueprint.cost)) {
      const costText = Object.entries(blueprint.cost)
        .map(([item, n]) => `${n} ${item}`)
        .join(' + ');
      say(`Need ${costText} to build a ${blueprint.name}.`);
      audio.error();
      return false;
    }
    if (!placementValid(wx, wy, world, state.buildings)) {
      say('Cannot build here — find clear ground.');
      audio.error();
      return false;
    }
    payCost(state.inventory, blueprint.cost);
    const building = kind === 'campfire' ? makeCampfire(wx, wy) : makeFence(wx, wy);
    building.builtAtDay = state.day;
    state.buildings.push(building);
    state.stats.built += 1;
    particles.burst(wx, wy, '#c9a86a', 12, 100);
    floaters.add(wx, wy - 34, `${blueprint.name} built!`, '#f2d06b');
    audio.build();
    say(`${blueprint.name} built.`);
    return true;
  }

  // One axe swing: hits the nearest wolf in range, else gathers the
  // nearest resource in range, else just swings at the air.
  function swingAxe() {
    if (player.swingCooldown > 0) return;
    player.swingCooldown = CONFIG.swingCooldown;
    player.swing = CONFIG.swingSeconds;
    player.facing = Math.atan2(
      state.mouseWorldY - player.y,
      state.mouseWorldX - player.x,
    );
    player.swingTarget = { x: state.mouseWorldX, y: state.mouseWorldY };

    // Wolves first — self-defence beats foraging.
    let nearestWolf = null;
    let nearestD = CONFIG.axeRange;
    for (const w of state.wolves) {
      const d = dist(player.x, player.y, w.x, w.y);
      if (d < nearestD) {
        nearestD = d;
        nearestWolf = w;
      }
    }
    if (nearestWolf) {
      const died = damageWolf(nearestWolf, CONFIG.axeDamage);
      const away = Math.atan2(nearestWolf.y - player.y, nearestWolf.x - player.x);
      nearestWolf.x += Math.cos(away) * 26;
      nearestWolf.y += Math.sin(away) * 26;
      particles.blood(nearestWolf.x, nearestWolf.y);
      floaters.add(nearestWolf.x, nearestWolf.y - 26, `-${CONFIG.axeDamage}`, '#ff8a7a');
      audio.wolfHit();
      if (died) {
        state.wolves.splice(state.wolves.indexOf(nearestWolf), 1);
        state.stats.wolvesKilled += 1;
        particles.poof(nearestWolf.x, nearestWolf.y);
        floaters.add(nearestWolf.x, nearestWolf.y - 26, 'Wolf driven off!', '#f2d06b');
        audio.wolfDie();
        say('The wolf yelps and melts back into the dark.');
      }
      return;
    }

    // Then resources.
    const resource = world.nearestResource(player.x, player.y, CONFIG.gatherRange);
    if (resource) {
      const yielded = world.harvest(resource);
      if (yielded) {
        state.inventory[yielded] = (state.inventory[yielded] || 0) + 1;
        state.stats.gathered += 1;
        if (yielded === 'wood') state.stats.woodChopped += 1;
        if (yielded === 'stone') state.stats.stoneMined += 1;
        if (yielded === 'berry') state.stats.berriesPicked += 1;
        if (yielded === 'mushroom') state.stats.mushroomsPicked += 1;
        if (resource.kind === 'tree') {
          particles.leaf(resource.x, resource.y - 20);
          audio.chop();
          floaters.add(resource.x, resource.y - 40, '+1 wood', '#c9a86a');
        } else if (resource.kind === 'rock') {
          particles.stone(resource.x, resource.y);
          audio.chop();
          floaters.add(resource.x, resource.y - 30, '+1 stone', '#b8b8b8');
        } else if (resource.kind === 'bush') {
          particles.berry(resource.x, resource.y);
          audio.gather();
          floaters.add(resource.x, resource.y - 30, '+1 berry', '#c9a7eb');
        } else {
          particles.berry(resource.x, resource.y);
          audio.gather();
          floaters.add(resource.x, resource.y - 26, '+1 mushroom', '#e8b4d8');
        }
        if (resource.hits <= 0) say(`${resource.kind} cleared.`);
      }
      return;
    }

    // Air swing — a soft whoosh so the player feels the axe.
    audio.chop();
  }

  // ------------------------------------------------------------ update

  function updatePlaying(dt, input) {
    state.elapsed += dt;
    state.dayTime += dt * state.timeScale;

    // Dawn: a new day begins; surviving to day 4 wins the game.
    if (state.dayTime >= CONFIG.dayLength) {
      state.dayTime = 0;
      state.day += 1;
      state.nightSpawned = false;
      state.howled = false;
      if (state.day >= CONFIG.winDay) {
        state.stats.nightsSurvived = 3;
        winGame();
        return;
      }
      state.stats.nightsSurvived = state.day - 1;
      say(`Day ${state.day} — dawn breaks over the Ashenwood.`, 3.5);
      audio.dawn();
    }

    // Night falls: the pack arrives, once per night, with a howl.
    if (isNight() && !state.nightSpawned) {
      state.nightSpawned = true;
      const pack = spawnNightPack(player, state.day, rng, world);
      state.wolves.push(...pack);
      if (pack.length > 0) {
        say(`Night ${state.day} — wolves! Stay near the fire!`, 3.5);
        audio.howl();
        state.howled = true;
      }
    }

    // Hunger ticks down; starvation eats health.
    state.hungerTimer += dt;
    while (state.hungerTimer >= CONFIG.hungerTickSeconds) {
      state.hungerTimer -= CONFIG.hungerTickSeconds;
      state.hunger = Math.max(0, state.hunger - CONFIG.hungerTickAmount);
    }
    if (state.hunger <= 0) {
      state.health -= CONFIG.starvingHealthPerSecond * dt;
      if (Math.random() < dt * 0.3) say('Starving! Eat berries or mushrooms.');
    }

    // A lit campfire nearby slowly heals.
    const fire = nearFireLit();
    if (fire) state.health = clamp(state.health + CONFIG.fireHealPerSecond * dt, 0, CONFIG.playerMaxHealth);

    if (state.health <= 0) {
      state.health = 0;
      gameOver(state.hunger <= 0 ? 'Starved in the Ashenwood.' : 'Taken by the wolves.');
      return;
    }

    // ---- movement
    const mv = input.moveVector();
    player.moving = mv.x !== 0 || mv.y !== 0;
    if (player.moving) {
      player.x = clamp(player.x + mv.x * CONFIG.playerSpeed * dt, 30, CONFIG.worldWidth - 30);
      player.y = clamp(player.y + mv.y * CONFIG.playerSpeed * dt, 30, CONFIG.worldHeight - 30);
      player.facing = Math.atan2(mv.y, mv.x);
      player.walkPhase += dt * 11;
    }

    // Keep the player out of ponds (wading is slow and cold — just block).
    if (world.inPond(player.x, player.y)) {
      player.x = clamp(player.x - mv.x * CONFIG.playerSpeed * dt, 30, CONFIG.worldWidth - 30);
      player.y = clamp(player.y - mv.y * CONFIG.playerSpeed * dt, 30, CONFIG.worldHeight - 30);
    }

    // ---- mouse world position (for ghost previews and aiming)
    state.mouseWorldX = input.mouse.x + state.camera.x - CONFIG.canvasWidth / 2;
    state.mouseWorldY = input.mouse.y + state.camera.y - CONFIG.canvasHeight / 2;

    // ---- keys
    if (input.wasPressed('1')) {
      state.selectedBuild = state.selectedBuild === 'campfire' ? null : 'campfire';
      audio.click();
      say(state.selectedBuild ? 'Campfire selected — click clear ground to build (3 wood + 2 stone).' : 'Build cancelled.');
    }
    if (input.wasPressed('2')) {
      state.selectedBuild = state.selectedBuild === 'fence' ? null : 'fence';
      audio.click();
      say(state.selectedBuild ? 'Thorn fence selected — click clear ground to build (2 wood).' : 'Build cancelled.');
    }
    if (input.wasPressed('f')) eat();
    if (input.wasPressed('e')) feedFire();
    if (input.wasPressed('Space')) swingAxe();
    if (input.mouse.rightClicked) eat();
    if (input.mouse.clicked) {
      audio.unlock();
      if (state.selectedBuild) {
        tryBuildAt(state.mouseWorldX, state.mouseWorldY);
      } else {
        swingAxe();
      }
    }

    // ---- cooldowns
    if (player.swing > 0) player.swing -= dt;
    if (player.swingCooldown > 0) player.swingCooldown -= dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    // ---- campfires burn down; embers flicker.
    for (const b of state.buildings) {
      if (b.kind === 'campfire') {
        b.flicker += dt * 9;
        if (b.fuel > 0) {
          b.fuel -= dt;
          if (Math.random() < dt * 14) particles.fire(b.x, b.y - 6);
        }
      }
    }

    // ---- wolves
    for (let i = state.wolves.length - 1; i >= 0; i--) {
      const wolf = state.wolves[i];
      const result = updateWolf(wolf, dt, player, state.buildings, state.buildings.filter((b) => b.kind === 'fence'), rng);
      if (result === 'bite') {
        state.health -= CONFIG.wolfDamage;
        particles.blood(player.x, player.y);
        floaters.add(player.x, player.y - 34, `-${CONFIG.wolfDamage} HP`, '#ff8a7a');
        audio.hurt();
        say('A wolf bit you! Swing your axe (click / Space)!');
        if (state.health <= 0) {
          state.health = 0;
          gameOver('Taken by the wolves.');
          return;
        }
      } else if (result === 'growl') {
        audio.growl();
      }
    }
    // At dawn the pack gives up and leaves.
    if (!isNight() && state.wolves.length > 0) {
      state.stats.wolvesDrivenOff += state.wolves.length;
      state.wolves = [];
    }

    // ---- world + effects
    world.update(dt);
    particles.update(dt);
    floaters.update(dt);

    // ---- camera follows the player, clamped to the world.
    const targetX = clamp(player.x, CONFIG.canvasWidth / 2, CONFIG.worldWidth - CONFIG.canvasWidth / 2);
    const targetY = clamp(player.y, CONFIG.canvasHeight / 2, CONFIG.worldHeight - CONFIG.canvasHeight / 2);
    state.camera.x += (targetX - state.camera.x) * Math.min(1, dt * 6);
    state.camera.y += (targetY - state.camera.y) * Math.min(1, dt * 6);
  }

  function update(dt, input) {
    // Global keys, available on every screen.
    if (input.wasPressed('m')) {
      const muted = audio.toggleMute();
      say(muted ? 'Muted.' : 'Sound on.');
    }
    if (input.wasPressed('Escape')) {
      if (state.screen === 'playing') {
        state.screen = 'paused';
        audio.stopMusic();
      } else if (state.screen === 'paused') {
        state.screen = 'playing';
        audio.startMusic();
      }
      return;
    }

    if (state.screen === 'title') {
      world.update(dt);
      particles.update(dt);
      // Title screen idles over a slow pan of the morning wood.
      state.camera.x = CONFIG.worldWidth / 2 + Math.sin(state.elapsed * 0.05) * 120;
      state.camera.y = CONFIG.worldHeight / 2;
      state.elapsed += dt;
      if (input.mouse.clicked || input.wasPressed('Enter')) {
        audio.unlock();
        audio.click();
        startGame();
      }
      return;
    }

    if (state.screen === 'paused') {
      if (input.wasPressed('r')) restart();
      return;
    }

    if (state.screen === 'over' || state.screen === 'win') {
      particles.update(dt);
      floaters.update(dt);
      if (input.wasPressed('r') || input.mouse.clicked) {
        audio.click();
        restart();
      }
      return;
    }

    if (state.screen === 'playing') updatePlaying(dt, input);
  }

  const api = {
    state,
    player,
    world,
    particles,
    floaters,
    isNight,
    clockString,
    startGame,
    restart,
    update,
    // Exposed for tests and the deterministic screenshot scenes.
    _debug: { eat, feedFire, tryBuildAt, swingAxe, nearestCampfire },
  };
  return api;
}
