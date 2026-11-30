// Ashenwood — Survive Three Nights
// config.js — every tunable number for the game, in one place.
// The world is a clearing in the Ashenwood: a forager named Wren must
// gather by day, build a campfire, and survive three nights of wolves.

export const CONFIG = {
  // Canvas and world.
  canvasWidth: 1280,
  canvasHeight: 720,
  worldWidth: 2400,
  worldHeight: 1800,

  // Player.
  playerSpeed: 230,
  playerRadius: 18,
  playerMaxHealth: 100,
  playerMaxHunger: 100,

  // A day lasts 150 seconds: 90 s of daylight, 60 s of night.
  dayLength: 150,
  daySeconds: 90,
  nightSeconds: 60,

  // Hunger drains 1 point every 1.5 s; empty hunger eats health.
  hungerTickSeconds: 1.5,
  hungerTickAmount: 1,
  starvingHealthPerSecond: 2.5,

  // Resting near a lit campfire slowly heals.
  fireHealPerSecond: 2,
  fireHealRadius: 190,

  // Gathering.
  gatherRange: 110,
  swingSeconds: 0.32,
  swingCooldown: 0.38,
  treeHits: 3,
  rockHits: 3,
  bushHits: 2,
  mushroomHits: 1,

  // Food.
  berryHunger: 25,
  berryHealth: 5,
  mushroomHunger: 15,
  mushroomHealth: 2,

  // Buildings.
  campfireCost: { wood: 3, stone: 2 },
  campfireFuelSeconds: 120,
  campfireRefuelSeconds: 60,
  campfireLightRadius: 260,
  fenceCost: { wood: 2 },
  fenceRadius: 26,

  // Wolves.
  wolfHealth: 40,
  wolfDamage: 8,
  wolfSpeed: 165,
  wolfAttackRange: 46,
  wolfAttackCooldown: 1.1,
  wolfFearRadius: 200,
  axeDamage: 20,
  axeRange: 95,

  // World population (seeded, so every seed gives the same wood).
  treeCount: 46,
  rockCount: 26,
  bushCount: 22,
  mushroomCount: 18,
  pondCount: 3,

  // Scoring / stats.
  winDay: 4,
};

// Building blueprints shown in the hotbar.
export const BUILDINGS = {
  campfire: {
    key: '1',
    name: 'Campfire',
    cost: CONFIG.campfireCost,
    description: 'Light, warmth and healing. Wolves fear its glow.',
  },
  fence: {
    key: '2',
    name: 'Thorn Fence',
    cost: CONFIG.fenceCost,
    description: 'A spiky barricade. Wolves will not push through it.',
  },
};

// Hotbar slots, in display order.
export const HOTBAR = [
  { id: 'wood', label: 'Wood', icon: '🪵', hint: 'Chop trees' },
  { id: 'stone', label: 'Stone', icon: '🪨', hint: 'Mine rocks' },
  { id: 'berry', label: 'Berry', icon: '🫐', hint: 'F: eat (+25 hunger)' },
  { id: 'mushroom', label: 'Mushroom', icon: '🍄', hint: 'F: eat (with berry)' },
  { id: 'build', label: 'Build', icon: '🔨', hint: '1 campfire · 2 fence' },
];

export const CONTROLS = [
  ['W A S D / Arrows', 'Move Wren'],
  ['Mouse click', 'Gather · attack · place building'],
  ['Space', 'Swing axe at a nearby wolf'],
  ['1 / 2', 'Choose campfire / thorn fence to build'],
  ['F', 'Eat a berry (or mushroom)'],
  ['E', 'Feed wood to a nearby campfire'],
  ['Esc', 'Pause'],
  ['R', 'Restart after game over / victory'],
  ['M', 'Mute / unmute'],
];
