// render.js — everything the player sees, drawn on one canvas.
// Day: warm sun, green wood. Night: a dark overlay with a circle of
// light around Wren and a warm glow around every lit campfire.
// All HUD (health, hunger, clock, hotbar) is drawn on the canvas so
// screenshots capture the whole game exactly as played.

import { CONFIG, HOTBAR, CONTROLS, BUILDINGS } from './config.js';
import { placementValid, canAfford } from './entities.js';
import { clamp, lerp, dist } from './random.js';

// Soft daylight colour by time of day (0 = dawn, 1 = dusk).
function daylightColor(dayTime) {
  const t = dayTime / CONFIG.dayLength;
  if (t < 0.6) return { sky: '#8ec9e8', ground: '#6da85c' };
  if (t < 0.75) return { sky: '#e8a56b', ground: '#5d8f4e' };
  return { sky: '#2b3a67', ground: '#3d5a3f' };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;

  function drawGround(game, camX, camY) {
    const world = game.world;
    // Base grass.
    ctx.fillStyle = '#6da85c';
    ctx.fillRect(0, 0, W, H);
    // Mown patches for texture, drawn in world space.
    ctx.save();
    ctx.translate(-camX, -camY);
    for (let i = 0; i < world.grassTufts.length; i++) {
      const g = world.grassTufts[i];
      if (g.x < camX - 40 || g.x > camX + W + 40 || g.y < camY - 40 || g.y > camY + H + 40) continue;
      ctx.strokeStyle = i % 3 === 0 ? '#5d9a4e' : '#7cb86a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x + 3, g.y - 9);
      ctx.moveTo(g.x + 5, g.y);
      ctx.lineTo(g.x + 8, g.y - 7);
      ctx.stroke();
    }
    for (const f of world.flowers) {
      if (f.x < camX - 20 || f.x > camX + W + 20 || f.y < camY - 20 || f.y > camY + H + 20) continue;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ponds.
    for (const p of world.ponds) {
      ctx.fillStyle = '#4a90c2';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.72, p.seed, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(p.x - p.r * 0.25, p.y - p.r * 0.18, p.r * 0.45, p.r * 0.28, p.seed, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawResource(r, time) {
    const shakeX = r.shake > 0 ? Math.sin(time * 40) * r.shake * 4 : 0;
    const x = r.x + shakeX;
    const y = r.y;
    const worn = r.hits / r.maxHits; // thinner as it is harvested
    if (r.kind === 'tree') {
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(x - 5, y - 18, 10, 26);
      ctx.fillStyle = r.variant === 0 ? '#2f6b2a' : r.variant === 1 ? '#3a7d33' : '#27613f';
      ctx.beginPath();
      ctx.moveTo(x, y - 78 * worn - 8);
      ctx.lineTo(x - 26 * worn, y - 12);
      ctx.lineTo(x + 26 * worn, y - 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, y - 96 * worn);
      ctx.lineTo(x - 18 * worn, y - 46);
      ctx.lineTo(x + 18 * worn, y - 46);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'rock') {
      ctx.fillStyle = '#8d8d8d';
      ctx.beginPath();
      ctx.moveTo(x - 22 * worn, y + 6);
      ctx.lineTo(x - 12 * worn, y - 20 * worn);
      ctx.lineTo(x + 10 * worn, y - 24 * worn);
      ctx.lineTo(x + 22 * worn, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a8a8a8';
      ctx.beginPath();
      ctx.moveTo(x - 12 * worn, y - 20 * worn);
      ctx.lineTo(x + 2, y - 26 * worn);
      ctx.lineTo(x + 10 * worn, y - 14);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'bush') {
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(x - 10, y - 6, 13 * worn + 2, 0, Math.PI * 2);
      ctx.arc(x + 10, y - 6, 13 * worn + 2, 0, Math.PI * 2);
      ctx.arc(x, y - 14, 14 * worn + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b565d8';
      for (let i = 0; i < r.hits; i++) {
        const bx = x - 12 + i * 12;
        ctx.beginPath();
        ctx.arc(bx, y - 12 + (i % 2) * 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (r.kind === 'mushroom') {
      ctx.fillStyle = '#e8e0d0';
      ctx.fillRect(x - 3, y - 10, 6, 12);
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(x, y - 10, 11, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5f0e6';
      ctx.beginPath();
      ctx.arc(x - 4, y - 14, 2, 0, Math.PI * 2);
      ctx.arc(x + 4, y - 12, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Remaining hits as small pips above the resource.
    if (r.maxHits > 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < r.maxHits; i++) {
        ctx.beginPath();
        ctx.arc(x - (r.maxHits - 1) * 5 + i * 10, y - 104, 3, 0, Math.PI * 2);
        ctx.fillStyle = i < r.hits ? '#ffffff' : 'rgba(255,255,255,0.25)';
        ctx.fill();
      }
    }
  }

  function drawBuilding(b, time) {
    if (b.kind === 'campfire') {
      // Stone ring.
      ctx.fillStyle = '#8d8d8d';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Logs.
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x - 12, b.y - 4);
      ctx.lineTo(b.x + 12, b.y + 4);
      ctx.moveTo(b.x + 12, b.y - 4);
      ctx.lineTo(b.x - 12, b.y + 4);
      ctx.stroke();
      if (b.fuel > 0) {
        // Flame: three layered, flickering tongues.
        const flick = 1 + Math.sin(b.flicker) * 0.18;
        const flame = (scale, color) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(b.x - 10 * scale, b.y);
          ctx.quadraticCurveTo(b.x - 8 * scale, b.y - 26 * scale * flick, b.x, b.y - 34 * scale * flick);
          ctx.quadraticCurveTo(b.x + 8 * scale, b.y - 26 * scale * flick, b.x + 10 * scale, b.y);
          ctx.closePath();
          ctx.fill();
        };
        flame(1, '#e25822');
        flame(0.65, '#f2a541');
        flame(0.35, '#f7dc6f');
      } else {
        ctx.fillStyle = '#5a5a5a';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 4, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Fuel bar.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(b.x - 22, b.y + 22, 44, 6);
      ctx.fillStyle = b.fuel > 30 ? '#f2a541' : '#e25822';
      ctx.fillRect(b.x - 21, b.y + 23, 42 * clamp(b.fuel / b.maxFuel, 0, 1), 4);
    } else {
      // Thorn fence: crossed stakes with spikes.
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(b.x - 18, b.y + 10);
      ctx.lineTo(b.x + 18, b.y - 14);
      ctx.moveTo(b.x + 18, b.y + 10);
      ctx.lineTo(b.x - 18, b.y - 14);
      ctx.stroke();
      ctx.strokeStyle = '#2f6b2a';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(b.x + i * 12, b.y + 12);
        ctx.lineTo(b.x + i * 12 + 5, b.y - 16);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(game, time) {
    const p = game.player;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(time * 2) * 1;
    const x = p.x;
    const y = p.y + bob * 0.4;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, p.y + 16, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak (Wren wears a deep green hooded cloak).
    ctx.fillStyle = '#2e5d43';
    ctx.beginPath();
    ctx.moveTo(x, y - 26);
    ctx.quadraticCurveTo(x - 15, y - 6, x - 12, y + 14);
    ctx.lineTo(x + 12, y + 14);
    ctx.quadraticCurveTo(x + 15, y - 6, x, y - 26);
    ctx.closePath();
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#24493a';
    ctx.beginPath();
    ctx.arc(x, y - 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.facing) * 3, y - 21, 7, 0, Math.PI * 2);
    ctx.fill();
    // Eyes.
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(x - 3 + Math.cos(p.facing) * 3, y - 22, 1.4, 0, Math.PI * 2);
    ctx.arc(x + 3 + Math.cos(p.facing) * 3, y - 22, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Axe: held out while swinging, resting on the shoulder otherwise.
    const swingT = p.swing > 0 ? 1 - p.swing / CONFIG.swingSeconds : 0;
    const axeAngle = p.swing > 0 ? p.facing - 1.6 + swingT * 2.6 : p.facing + 0.5;
    const handX = x + Math.cos(p.facing) * 12;
    const handY = y - 4;
    const axeX = handX + Math.cos(axeAngle) * 20;
    const axeY = handY + Math.sin(axeAngle) * 20;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(axeX, axeY);
    ctx.stroke();
    ctx.fillStyle = '#b8c4cc';
    ctx.beginPath();
    ctx.arc(axeX, axeY, 7, 0, Math.PI * 2);
    ctx.fill();
    // Direction tick so the player can tell where Wren faces.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(p.facing) * 14, y + Math.sin(p.facing) * 14);
    ctx.lineTo(x + Math.cos(p.facing) * 20, y + Math.sin(p.facing) * 20);
    ctx.stroke();
  }

  function drawWolf(wolf, time) {
    const x = wolf.x;
    const y = wolf.y + Math.sin(wolf.bobPhase) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, wolf.y + 12, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = wolf.hitFlash > 0 ? '#e8e8e8' : '#5a5a66';
    // Body.
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    const hx = x + Math.cos(wolf.facing) * 20;
    const hy = y + Math.sin(wolf.facing) * 4 - 4;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 6);
    ctx.lineTo(hx - 8, hy - 14);
    ctx.lineTo(hx - 1, hy - 8);
    ctx.moveTo(hx + 6, hy - 6);
    ctx.lineTo(hx + 8, hy - 14);
    ctx.lineTo(hx + 1, hy - 8);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = wolf.hitFlash > 0 ? '#e8e8e8' : '#5a5a66';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(wolf.facing) * 20, y);
    ctx.quadraticCurveTo(x - Math.cos(wolf.facing) * 32, y - 8, x - Math.cos(wolf.facing) * 34, y + 2);
    ctx.stroke();
    // Glowing eyes — the threat you see first at night.
    ctx.fillStyle = wolf.state === 'flee' ? '#f2d06b' : '#ff5a3c';
    ctx.beginPath();
    ctx.arc(hx + Math.cos(wolf.facing) * 4 - 2, hy - 2, 1.8, 0, Math.PI * 2);
    ctx.arc(hx + Math.cos(wolf.facing) * 4 + 3, hy - 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Health bar when hurt.
    if (wolf.hp < wolf.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - 18, y - 26, 36, 5);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(x - 17, y - 25, 34 * clamp(wolf.hp / wolf.maxHp, 0, 1), 3);
    }
  }

  function drawParticles(game) {
    for (const p of game.particles.list) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloaters(game) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of game.floaters.list) {
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // Night overlay, drawn on a scratch canvas first: darkness everywhere
  // except lit circles. (Cutting the holes on the main canvas would
  // erase the world and the player too — destination-out eats everything
  // beneath it, so the overlay must live on its own layer.)
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = W;
  nightCanvas.height = H;
  const nctx = nightCanvas.getContext('2d');

  function drawNight(game, camX, camY) {
    const s = game.state;
    const nightT = clamp((s.dayTime - CONFIG.daySeconds) / 6, 0, 1);
    const dawnT = clamp((CONFIG.dayLength - s.dayTime) / 6, 0, 1);
    const darkness = Math.min(nightT, dawnT);
    if (darkness <= 0) return;
    const alpha = 0.72 * darkness;
    nctx.clearRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'source-over';
    nctx.fillStyle = `rgba(8, 12, 34, ${alpha})`;
    nctx.fillRect(0, 0, W, H);
    // Cut holes of light with destination-out (only on the overlay).
    nctx.globalCompositeOperation = 'destination-out';
    const cut = (wx, wy, r) => {
      const sx = wx - camX;
      const sy = wy - camY;
      const grad = nctx.createRadialGradient(sx, sy, 10, sx, sy, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = grad;
      nctx.beginPath();
      nctx.arc(sx, sy, r, 0, Math.PI * 2);
      nctx.fill();
    };
    cut(game.player.x, game.player.y, 150);
    for (const b of s.buildings) {
      if (b.kind === 'campfire' && b.fuel > 0) cut(b.x, b.y, CONFIG.campfireLightRadius);
    }
    nctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(nightCanvas, 0, 0);
    // Warm tint around lit fires, drawn back over the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of s.buildings) {
      if (b.kind !== 'campfire' || b.fuel <= 0) continue;
      const sx = b.x - camX;
      const sy = b.y - camY;
      const flick = 0.10 + Math.sin(b.flicker) * 0.02;
      const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, CONFIG.campfireLightRadius * 0.8);
      grad.addColorStop(0, `rgba(242, 165, 65, ${flick + 0.08})`);
      grad.addColorStop(1, 'rgba(242, 165, 65, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, CONFIG.campfireLightRadius * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 8, y + h / 2 + 4.5);
  }

  function drawHUD(game) {
    const s = game.state;
    const night = s.dayTime >= CONFIG.daySeconds;
    // Top-left: vitals.
    bar(16, 14, 220, 22, s.health / CONFIG.playerMaxHealth, s.health > 30 ? '#e05252' : '#ff2e2e', `♥ ${Math.ceil(s.health)}`);
    bar(16, 42, 220, 22, s.hunger / CONFIG.playerMaxHunger, '#e8a33d', `🍗 ${Math.ceil(s.hunger)}`);
    // Top-right: clock + day.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(W - 216, 14, 200, 50, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    const icon = night ? '🌙' : '☀️';
    ctx.fillText(`${icon} ${game.clockString()}`, W - 28, 36);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#f2d06b';
    ctx.fillText(`Day ${s.day} of 3 nights`, W - 28, 56);
    // Top-centre: message.
    if (s.messageTimer > 0 && s.message) {
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(s.message).width + 24;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2, 14, tw, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.message, W / 2, 33);
    }
    // Bottom: hotbar.
    const inv = s.inventory;
    const slotW = 92;
    const slotH = 56;
    const totalW = HOTBAR.length * slotW + (HOTBAR.length - 1) * 8;
    let x = (W - totalW) / 2;
    const y = H - slotH - 14;
    HOTBAR.forEach((slot, i) => {
      const selected = slot.id === 'build' && s.selectedBuild;
      ctx.fillStyle = selected ? 'rgba(242, 208, 107, 0.9)' : 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.roundRect(x, y, slotW, slotH, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#f2d06b' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.font = '20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(slot.icon, x + slotW / 2, y + 24);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = selected ? '#1a1a1a' : '#ffffff';
      let countText = '';
      if (slot.id === 'wood') countText = `Wood ×${inv.wood}`;
      if (slot.id === 'stone') countText = `Stone ×${inv.stone}`;
      if (slot.id === 'berry') countText = `Berry ×${inv.berry}`;
      if (slot.id === 'mushroom') countText = `Shroom ×${inv.mushroom}`;
      if (slot.id === 'build') {
        countText = s.selectedBuild === 'campfire' ? '🔥 Campfire' : s.selectedBuild === 'fence' ? '🌵 Fence' : '1🔥 2🌵';
      }
      ctx.fillText(countText, x + slotW / 2, y + 44);
      x += slotW + 8;
    });
    // Bottom-left: objective reminder.
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('F eat · E feed fire · Esc pause · M mute', 16, H - 18);
  }

  function drawGhost(game, camX, camY, mouse) {
    const s = game.state;
    if (!s.selectedBuild) return;
    // mouse.x/y are screen pixels; the world spot is mouse + camera.
    const wx = mouse.x + camX;
    const wy = mouse.y + camY;
    const ok = placementValid(wx, wy, game.world, s.buildings);
    const affordable = canAfford(s.inventory, BUILDINGS[s.selectedBuild].cost);
    // Draw the ghost at the mouse's screen position.
    const gx = mouse.x;
    const gy = mouse.y;
    ctx.save();
    ctx.globalAlpha = 0.55;
    if (s.selectedBuild === 'campfire') {
      ctx.fillStyle = ok && affordable ? '#7fd67f' : '#ff6b5e';
      ctx.beginPath();
      ctx.arc(gx, gy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a2a1a';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔥', gx, gy + 4);
    } else {
      ctx.strokeStyle = ok && affordable ? '#7fd67f' : '#ff6b5e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx - 18, gy + 10);
      ctx.lineTo(gx + 18, gy - 14);
      ctx.moveTo(gx + 18, gy + 10);
      ctx.lineTo(gx - 18, gy - 14);
      ctx.stroke();
    }
    ctx.restore();
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ok && affordable ? '#ffffff' : '#ff8a7a';
    const costText = Object.entries(BUILDINGS[s.selectedBuild].cost)
      .map(([item, n]) => `${n} ${item}`)
      .join(' + ');
    ctx.fillText(`${BUILDINGS[s.selectedBuild].name} — ${costText}`, gx, gy - 30);
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 16, 12, 0.82)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 340, 110, 680, 440, 16);
    ctx.fill();
    ctx.strokeStyle = accent || '#f2d06b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || '#f2d06b';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(title, W / 2, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, W / 2, 210 + i * 28));
  }

  function drawTitle(game) {
    const s = game.state;
    ctx.fillStyle = 'rgba(8, 14, 10, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2d06b';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('ASHENWOOD', W / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px Georgia, serif';
    ctx.fillText('— Survive Three Nights —', W / 2, 228);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = '#e8e8e8';
    ctx.fillText('Wren the forager is alone in a wood that wakes hungry after dark.', W / 2, 268);
    ctx.fillText('Gather by day. Build a campfire. Do not let the wolves find you alone.', W / 2, 294);
    // Controls table.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 260, 320, 520, CONTROLS.length * 24 + 24, 12);
    ctx.fill();
    ctx.font = '14px system-ui, sans-serif';
    CONTROLS.forEach(([key, action], i) => {
      const y = 344 + i * 24;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f2d06b';
      ctx.fillText(key, W / 2 - 20, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(action, W / 2 + 20, y);
    });
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const pulse = 0.65 + Math.sin(s.elapsed * 4) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillText('Click or press Enter to begin', W / 2, 640);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 12, 10, 0.6)';
    ctx.fillRect(0, 0, W, H);
    panel('Paused', ['Take a breath. The wood waits.', '', 'Esc — resume', 'R — restart from Day 1']);
  }

  function drawOver(game) {
    const s = game.state;
    const st = s.stats;
    panel('The Wood Claims You', [
      s.deathReason || 'Your journey ends here.',
      '',
      `You survived to Day ${s.day} · gathered ${st.gathered} resources`,
      `Built ${st.built} structures · drove off ${st.wolvesKilled} wolves`,
      `Ate ${st.eaten} meals in the wild`,
      '',
      'Press R or click to try again',
    ], '#e05252');
  }

  function drawWin(game) {
    const s = game.state;
    const st = s.stats;
    panel('You Survived Ashenwood', [
      'Dawn of Day 4 breaks gold over the trees. The wolves are gone.',
      'Wren walks out of the wood — hungry, tired, alive.',
      '',
      `Gathered ${st.gathered} resources · built ${st.built} structures`,
      `Drove off ${st.wolvesKilled} wolves · ate ${st.eaten} meals`,
      '',
      'Press R or click to play again',
    ], '#7fd67f');
  }

  function drawWorld(game, time, mouse) {
    const s = game.state;
    const camX = clamp(s.camera.x - W / 2, 0, CONFIG.worldWidth - W);
    const camY = clamp(s.camera.y - H / 2, 0, CONFIG.worldHeight - H);
    drawGround(game, camX, camY);
    ctx.save();
    ctx.translate(-camX, -camY);
    // World edge: a ring of dark pines marking the boundary.
    ctx.strokeStyle = '#2f4a2a';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, CONFIG.worldWidth - 40, CONFIG.worldHeight - 40);
    const drawables = [];
    for (const r of game.world.resources) drawables.push({ y: r.y, draw: () => drawResource(r, time) });
    for (const b of s.buildings) drawables.push({ y: b.y, draw: () => drawBuilding(b, time) });
    for (const w of s.wolves) drawables.push({ y: w.y, draw: () => drawWolf(w, time) });
    drawables.push({ y: game.player.y, draw: () => drawPlayer(game, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    drawParticles(game);
    drawFloaters(game);
    ctx.restore();
    // Night darkness + firelight, over the world but under the HUD.
    if (s.screen === 'playing' || s.screen === 'paused') drawNight(game, camX, camY);
    return { camX, camY };
  }

  return {
    render(game, time, mouse) {
      const s = game.state;
      ctx.clearRect(0, 0, W, H);
      const { camX } = drawWorld(game, time, mouse);
      if (s.screen === 'playing') {
        drawGhost(game, camX, clamp(s.camera.y - H / 2, 0, CONFIG.worldHeight - H), mouse);
        drawHUD(game);
      } else if (s.screen === 'title') {
        drawTitle(game);
      } else if (s.screen === 'paused') {
        drawHUD(game);
        drawPaused();
      } else if (s.screen === 'over') {
        drawOver(game);
      } else if (s.screen === 'win') {
        drawWin(game);
      }
    },
  };
}
