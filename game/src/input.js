// Input: keyboard and mouse, in one place. The game reads `keys` (a Set of codes held down)
// and `clicks` (a queue of {x, y} canvas clicks, consumed by the menus); the render code
// never touches the DOM events itself.
export function makeInput(canvas) {
  const keys = new Set();
  const clicks = [];
  let lastKeyAt = 0;

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      keys.add(event.code);
      lastKeyAt = performance.now();
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('mousedown', (event) => {
    clicks.push(toCanvas(event));
    lastKeyAt = performance.now();
  });

  const held = (code) => keys.has(code);

  return {
    keys,
    clicks,
    get lastKeyAt() {
      return lastKeyAt;
    },
    /** The player's pedal and steering from the keyboard, as physics.js expects. */
    drive() {
      const throttle = held('ArrowUp') || held('KeyW') ? 1 : 0;
      const brake = held('ArrowDown') || held('KeyS') ? 1 : 0;
      const left = held('ArrowLeft') || held('KeyA') ? 1 : 0;
      const right = held('ArrowRight') || held('KeyD') ? 1 : 0;
      return {
        throttle,
        brake,
        steer: right - left,
        handbrake: held('Space'),
      };
    },
    pressed(code) {
      return keys.has(code);
    },
    /** Take and clear the click queue. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    /** True if any of these codes is held. */
    any(...codes) {
      return codes.some((code) => keys.has(code));
    },
  };
}
