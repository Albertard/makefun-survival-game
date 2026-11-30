// input.js — keyboard + mouse state, translated into game actions.
// The game reads this each frame; nothing here knows about game rules.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since last consume
  const mouse = {
    x: 0,
    y: 0,
    down: false,
    clicked: false, // a fresh left click, consumed by the game
    rightClicked: false,
    worldX: 0,
    worldY: 0,
  };

  const keyName = (event) => {
    const k = event.key;
    if (k === ' ') return 'Space';
    if (k.length === 1) return k.toLowerCase();
    return k; // ArrowUp, Escape, etc.
  };

  const onKeyDown = (event) => {
    const name = keyName(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(name)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(name);
    keys.add(name);
  };
  const onKeyUp = (event) => keys.delete(keyName(event));
  const onBlur = () => {
    keys.clear();
    pressed.clear();
    mouse.down = false;
  };

  const updateMouse = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    mouse.x = (event.clientX - rect.left) * scaleX;
    mouse.y = (event.clientY - rect.top) * scaleY;
  };

  const onMouseMove = (event) => updateMouse(event);
  const onMouseDown = (event) => {
    updateMouse(event);
    if (event.button === 0) {
      mouse.down = true;
      mouse.clicked = true;
    } else if (event.button === 2) {
      mouse.rightClicked = true;
    }
  };
  const onMouseUp = (event) => {
    if (event.button === 0) mouse.down = false;
  };
  const onContextMenu = (event) => event.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    keys,
    mouse,

    // True while the key is held down.
    isDown(name) {
      return keys.has(name);
    },

    // True once per physical press; the game consumes it each frame.
    wasPressed(name) {
      return pressed.has(name);
    },

    // Movement vector from WASD / arrows, normalised.
    moveVector() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.sqrt(2);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },

    // Direction the player is facing from movement, or from the mouse.
    facingAngle(playerX, playerY) {
      const mv = this.moveVector();
      if (mv.x !== 0 || mv.y !== 0) return Math.atan2(mv.y, mv.x);
      return Math.atan2(mouse.worldY - playerY, mouse.worldX - playerX);
    },

    // Clear one-frame flags at the end of each update.
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
      mouse.rightClicked = false;
    },

    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
