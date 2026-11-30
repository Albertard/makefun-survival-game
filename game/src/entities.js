// entities.js — wolves, buildings, particles and floating text.
// Wolves are the night's threat: they spawn at dusk, chase Wren,
// bite, and fear campfire light. Buildings are what Wren makes.

import { CONFIG } from './config.js';
import { clamp, dist, range, rangeInt } from './random.js';

// ---------------------------------------------------------------- wolves

export function spawnWolf(x, y, rng) {
  return {
    kind: 'wolf',
    x,
    y,
    hp: CONFIG.wolfHealth,
    maxHp: CONFIG.wolfHealth,
    speed: CONFIG.wolfSpeed * range(rng, 0.9, 1.15),
    attackCooldown: 0,
    facing: 0,
    state: 'chase', // chase | flee | stagger
    stagger: 0,
    growlCooldown: range(rng, 2, 6),
    bobPhase: range(rng, 0, Math.PI * 2),
    hitFlash: 0,
  };
}

// Spawn the night's pack just outside the player's view, in the dark.
export function spawnNightPack(player, day, rng, world) {
  const count = Math.min(2 + day, 5);
  const wolves = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + range(rng, -0.4, 0.4);
    const radius = range(rng, 620, 760);
    const x = clamp(player.x + Math.cos(angle) * radius, 60, CONFIG.worldWidth - 60);
    const y = clamp(player.y + Math.sin(angle) * radius, 60, CONFIG.worldHeight - 60);
    if (world.inPond(x, y)) continue;
    wolves.push(spawnWolf(x, y, rng));
  }
  return wolves;
}

// One wolf's brain, run every frame.
export function updateWolf(wolf, dt, player, buildings, fences, rng) {
  wolf.bobPhase += dt * 10;
  if (wolf.hitFlash > 0) wolf.hitFlash = Math.max(0, wolf.hitFlash - dt * 5);
  if (wolf.attackCooldown > 0) wolf.attackCooldown -= dt;
  if (wolf.growlCooldown > 0) wolf.growlCooldown -= dt;
  if (wolf.stagger > 0) {
    wolf.stagger -= dt;
    return 'stagger';
  }

  const dPlayer = dist(wolf.x, wolf.y, player.x, player.y);

  // A lit campfire is a wall of light: wolves circle outside it.
  let nearestFire = null;
  let fireDist = Infinity;
  for (const b of buildings) {
    if (b.kind !== 'campfire' || b.fuel <= 0) continue;
    const d = dist(wolf.x, wolf.y, b.x, b.y);
    if (d < fireDist) {
      fireDist = d;
      nearestFire = b;
    }
  }
  const fearsFire = nearestFire && fireDist < CONFIG.wolfFearRadius;

  // Thorn fences push wolves back on contact.
  for (const f of fences) {
    const d = dist(wolf.x, wolf.y, f.x, f.y);
    if (d < CONFIG.fenceRadius + 16) {
      const away = Math.atan2(wolf.y - f.y, wolf.x - f.x);
      wolf.x = f.x + Math.cos(away) * (CONFIG.fenceRadius + 16);
      wolf.y = f.y + Math.sin(away) * (CONFIG.fenceRadius + 16);
    }
  }

  let tx;
  let ty;
  let speed = wolf.speed;
  if (fearsFire) {
    // Back away from the fire, circling, until out of the light.
    const away = Math.atan2(wolf.y - nearestFire.y, wolf.x - nearestFire.x);
    tx = wolf.x + Math.cos(away) * 100;
    ty = wolf.y + Math.sin(away) * 100;
    speed *= 0.9;
    wolf.state = 'flee';
  } else {
    tx = player.x;
    ty = player.y;
    wolf.state = 'chase';
  }

  const d = dist(wolf.x, wolf.y, tx, ty);
  if (d > 1) {
    const step = Math.min(speed * dt, d);
    wolf.x += ((tx - wolf.x) / d) * step;
    wolf.y += ((ty - wolf.y) / d) * step;
    wolf.facing = Math.atan2(ty - wolf.y, tx - wolf.x);
  }
  wolf.x = clamp(wolf.x, 30, CONFIG.worldWidth - 30);
  wolf.y = clamp(wolf.y, 30, CONFIG.worldHeight - 30);

  // Bite when close enough and the cooldown has run out.
  if (!fearsFire && dPlayer <= CONFIG.wolfAttackRange && wolf.attackCooldown <= 0) {
    wolf.attackCooldown = CONFIG.wolfAttackCooldown;
    return 'bite';
  }
  if (wolf.growlCooldown <= 0) {
    wolf.growlCooldown = range(rng, 5, 11);
    return 'growl';
  }
  return wolf.state;
}

export function damageWolf(wolf, amount) {
  wolf.hp -= amount;
  wolf.hitFlash = 1;
  wolf.stagger = 0.25;
  // Knockback away from the player is applied by the caller via facing.
  return wolf.hp <= 0;
}

// ---------------------------------------------------------------- buildings

export function makeCampfire(x, y) {
  return {
    kind: 'campfire',
    x,
    y,
    fuel: CONFIG.campfireFuelSeconds,
    maxFuel: CONFIG.campfireFuelSeconds,
    flicker: Math.random() * Math.PI * 2,
    builtAtDay: 0,
  };
}

export function makeFence(x, y) {
  return { kind: 'fence', x, y, hp: 60, maxHp: 60 };
}

export function canAfford(inventory, cost) {
  return Object.entries(cost).every(([item, amount]) => (inventory[item] || 0) >= amount);
}

export function payCost(inventory, cost) {
  for (const [item, amount] of Object.entries(cost)) inventory[item] -= amount;
}

// A building spot is valid if it is on land, not in a pond, not on top
// of another building or a resource, and inside the world.
export function placementValid(x, y, world, buildings) {
  if (x < 50 || y < 50 || x > CONFIG.worldWidth - 50 || y > CONFIG.worldHeight - 50) return false;
  if (world.inPond(x, y)) return false;
  for (const b of buildings) if (dist(x, y, b.x, b.y) < 70) return false;
  for (const r of world.resources) if (dist(x, y, r.x, r.y) < 46) return false;
  return true;
}

// ---------------------------------------------------------------- particles

export function createParticles() {
  const list = [];
  return {
    list,
    burst(x, y, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        list.push({
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v - 30,
          life: 0.5 + Math.random() * 0.5,
          maxLife: 1,
          size: 2 + Math.random() * 4,
          color,
        });
      }
    },
    leaf(x, y) {
      this.burst(x, y, '#7fb069', 8, 90);
      this.burst(x, y, '#a3c98a', 5, 60);
    },
    stone(x, y) {
      this.burst(x, y, '#9a9a9a', 8, 110);
    },
    berry(x, y) {
      this.burst(x, y, '#b565d8', 7, 80);
    },
    poof(x, y) {
      this.burst(x, y, '#d8d8d8', 10, 70);
    },
    blood(x, y) {
      this.burst(x, y, '#c0392b', 10, 130);
    },
    fire(x, y) {
      list.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: (Math.random() - 0.5) * 12,
        vy: -40 - Math.random() * 40,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        size: 3 + Math.random() * 4,
        color: Math.random() < 0.5 ? '#f2a541' : '#e25822',
      });
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) {
          list.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 60 * dt;
      }
      if (list.length > 400) list.splice(0, list.length - 400);
    },
  };
}

// ---------------------------------------------------------------- floating text

export function createFloaters() {
  const list = [];
  return {
    list,
    add(x, y, text, color) {
      list.push({ x, y, text, color: color || '#ffffff', life: 1.1, maxLife: 1.1 });
      if (list.length > 24) list.shift();
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i];
        f.life -= dt;
        f.y -= 34 * dt;
        if (f.life <= 0) list.splice(i, 1);
      }
    },
  };
}

export { rangeInt };
