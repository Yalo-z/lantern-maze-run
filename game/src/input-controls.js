// Keyboard and mouse input for Lantern Maze Run.
//
// Arrows / WASD walk, H asks for a hint, R restarts the level, M mutes,
// Enter advances. The mouse clicks cells to walk there, clicks the sidebar
// buttons, and can hold a direction pad button to keep walking. Input only
// reports intentions through callbacks; the game state lives in main.js.

const KEY_DIRS = {
  ArrowUp: "north", KeyW: "north",
  ArrowRight: "east", KeyD: "east",
  ArrowDown: "south", KeyS: "south",
  ArrowLeft: "west", KeyA: "west",
};

export function bindInput(canvas, handlers) {
  const held = new Set();
  let holdTimer = null;

  function stopHold() {
    if (holdTimer) clearInterval(holdTimer);
    holdTimer = null;
  }
  function startHold(dir) {
    stopHold();
    handlers.onDirection(dir);
    // A short delay, then a steady walk — tapping stays one cell.
    holdTimer = setTimeout(() => {
      holdTimer = setInterval(() => handlers.onDirection(dir), 150);
    }, 260);
  }

  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      held.add(event.code);
      startHold(dir);
      return;
    }
    if (event.code === "KeyH") handlers.onHint();
    else if (event.code === "KeyR") handlers.onRestart();
    else if (event.code === "KeyM") handlers.onMute();
    else if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      handlers.onConfirm();
    }
  });
  window.addEventListener("keyup", (event) => {
    held.delete(event.code);
    if (held.size === 0) stopHold();
  });
  // Losing focus mid-hold must not leave the lantern walking on its own.
  window.addEventListener("blur", () => {
    held.clear();
    stopHold();
  });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener("mousedown", (event) => {
    const point = canvasPoint(event);
    handlers.onPointerDown(point.x, point.y);
  });
  canvas.addEventListener("mouseup", () => handlers.onPointerUp());
  canvas.addEventListener("mouseleave", () => handlers.onPointerUp());
}
