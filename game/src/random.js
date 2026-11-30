// random.js — tiny seeded RNG (mulberry32) plus helpers.
// Every run with the same ?seed= produces the same Ashenwood,
// which is what makes the screenshots deterministic.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Read ?seed= from the page URL; default 1. Any integer works.
export function seedFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const raw = params.get('seed');
  const n = raw === null ? 1 : parseInt(raw, 10);
  return Number.isFinite(n) ? n : 1;
}

// Read ?shot= from the page URL: start | play | end | null.
export function shotFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const shot = params.get('shot');
  return shot === 'start' || shot === 'play' || shot === 'end' ? shot : null;
}

// Clamp a number into [min, max].
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

// Linear interpolation.
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Distance between two points.
export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

// Pick a random element with a seeded rng.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// Random float in [min, max) with a seeded rng.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Random integer in [min, max] with a seeded rng.
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
