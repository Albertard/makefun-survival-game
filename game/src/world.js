// world.js — the Ashenwood itself: seeded placement of trees, rocks,
// berry bushes, mushrooms and ponds, plus resource harvesting.
// Nothing here moves; game.js owns the clock and the creatures.

import { CONFIG } from './config.js';
import { mulberry32, range, rangeInt, dist } from './random.js';

// One harvestable thing in the world.
function makeResource(kind, x, y, rng) {
  const base = {
    tree: { hits: CONFIG.treeHits, maxHits: CONFIG.treeHits, radius: 26, yield: 'wood' },
    rock: { hits: CONFIG.rockHits, maxHits: CONFIG.rockHits, radius: 24, yield: 'stone' },
    bush: { hits: CONFIG.bushHits, maxHits: CONFIG.bushHits, radius: 22, yield: 'berry' },
    mushroom: { hits: CONFIG.mushroomHits, maxHits: CONFIG.mushroomHits, radius: 14, yield: 'mushroom' },
  }[kind];
  return {
    id: `${kind}-${Math.floor(x)}-${Math.floor(y)}`,
    kind,
    x,
    y,
    hits: base.hits,
    maxHits: base.maxHits,
    radius: base.radius,
    yield: base.yield,
    // Visual variety: which of a few drawn variants to use.
    variant: rangeInt(rng, 0, 2),
    sway: range(rng, 0, Math.PI * 2),
    shake: 0, // set to 1 on a hit, decays in update
  };
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const margin = 90;
  const resources = [];
  const ponds = [];
  const grassTufts = [];
  const flowers = [];

  const clearOfPonds = (x, y, r) => ponds.every((p) => dist(x, y, p.x, p.y) > p.r + r + 30);
  const clearOfSpawn = (x, y) => dist(x, y, CONFIG.worldWidth / 2, CONFIG.worldHeight / 2) > 180;

  function scatter(count, minGap) {
    const points = [];
    let guard = 0;
    while (points.length < count && guard < count * 60) {
      guard++;
      const x = range(rng, margin, CONFIG.worldWidth - margin);
      const y = range(rng, margin, CONFIG.worldHeight - margin);
      if (!clearOfPonds(x, y, 40)) continue;
      if (!clearOfSpawn(x, y)) continue;
      if (points.some((p) => dist(x, y, p.x, p.y) < minGap)) continue;
      points.push({ x, y });
    }
    return points;
  }

  // Ponds first, so nothing else spawns inside them.
  for (let i = 0; i < CONFIG.pondCount; i++) {
    ponds.push({
      x: range(rng, 300, CONFIG.worldWidth - 300),
      y: range(rng, 300, CONFIG.worldHeight - 300),
      r: range(rng, 70, 120),
      seed: range(rng, 0, Math.PI * 2),
    });
  }

  for (const p of scatter(CONFIG.treeCount, 70)) resources.push(makeResource('tree', p.x, p.y, rng));
  for (const p of scatter(CONFIG.rockCount, 80)) resources.push(makeResource('rock', p.x, p.y, rng));
  for (const p of scatter(CONFIG.bushCount, 70)) resources.push(makeResource('bush', p.x, p.y, rng));
  for (const p of scatter(CONFIG.mushroomCount, 60)) resources.push(makeResource('mushroom', p.x, p.y, rng));

  // Decorative grass and flowers: pure scenery, never harvested.
  for (let i = 0; i < 260; i++) {
    const x = range(rng, 40, CONFIG.worldWidth - 40);
    const y = range(rng, 40, CONFIG.worldHeight - 40);
    if (!clearOfPonds(x, y, 10)) continue;
    grassTufts.push({ x, y, variant: rangeInt(rng, 0, 2), phase: range(rng, 0, Math.PI * 2) });
  }
  for (let i = 0; i < 70; i++) {
    const x = range(rng, 60, CONFIG.worldWidth - 60);
    const y = range(rng, 60, CONFIG.worldHeight - 60);
    if (!clearOfPonds(x, y, 10)) continue;
    flowers.push({ x, y, color: ['#e8a0b4', '#f2d06b', '#c9a7eb', '#f5f0e6'][rangeInt(rng, 0, 3)] });
  }

  return {
    seed,
    resources,
    ponds,
    grassTufts,
    flowers,

    update(dt) {
      for (const r of resources) {
        if (r.shake > 0) r.shake = Math.max(0, r.shake - dt * 4);
      }
    },

    // Nearest living resource of any kind within range of a point.
    nearestResource(x, y, maxRange) {
      let best = null;
      let bestD = maxRange;
      for (const r of resources) {
        if (r.hits <= 0) continue;
        const d = dist(x, y, r.x, r.y);
        if (d < bestD) {
          bestD = d;
          best = r;
        }
      }
      return best;
    },

    // Hit a resource once. Returns what it yielded, or null if it was gone.
    // A tree gives 1 wood per chop (up to 3 per tree); a bush 1 berry per
    // pick (up to 2); a rock 1 stone; a mushroom 1 mushroom.
    harvest(resource) {
      if (!resource || resource.hits <= 0) return null;
      resource.hits -= 1;
      resource.shake = 1;
      const yielded = resource.yield;
      if (resource.hits <= 0) {
        const index = resources.indexOf(resource);
        if (index >= 0) resources.splice(index, 1);
      }
      return yielded;
    },

    countByKind(kind) {
      let n = 0;
      for (const r of resources) if (r.kind === kind) n++;
      return n;
    },

    // Is a point inside a pond (slows nothing, but nothing spawns there)?
    inPond(x, y) {
      return ponds.some((p) => dist(x, y, p.x, p.y) < p.r);
    },
  };
}
