// Rendering for Lantern Maze Run: one 1280x800 canvas, drawn with a small
// plain-canvas vocabulary (rects, circles, lines, text, alpha).
//
// The maze fills the left two thirds so the stonework reads at a glance;
// the right rail is the run itself — timer, steps, backtracks, keys, oil,
// and the fog-of-war chart filling in as you walk. The exit is always the
// brightest green thing on screen: worth finding, never hard to spot.

import { cellIndex } from "./maze-generation.js";
import { drawMinimap, exploredPercent } from "./fog-of-war-map.js";
import { exitUnlocked, lanternRadius } from "./player-movement.js";
import { formatTime, parSeconds } from "./timer-and-score.js";

export const VIEW = {
  w: 1280,
  h: 800,
  mazeBox: { x: 28, y: 104, w: 836, h: 664 },
  sideBox: { x: 888, y: 104, w: 364, h: 664 },
  minimapBox: { x: 912, y: 402, w: 316, h: 196 },
};

export const BUTTONS = [
  { id: "hint", label: "HINT  (H)", x: 912, y: 664, w: 100, h: 40 },
  { id: "restart", label: "RESTART (R)", x: 1022, y: 664, w: 108, h: 40 },
  { id: "mute", label: "SOUND (M)", x: 1140, y: 664, w: 88, h: 40 },
];

const INK = "#e9eef7";
const DIM = "#9fb0cc";
const GOLD = "#ffd23f";
const GREEN = "#2fbf71";

export function mazeGeometry(state) {
  const box = VIEW.mazeBox;
  const cell = Math.min(box.w / state.maze.cols, box.h / state.maze.rows);
  const w = cell * state.maze.cols;
  const h = cell * state.maze.rows;
  return { cell, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export function cellAtPoint(state, px, py) {
  const geo = mazeGeometry(state);
  const cx = Math.floor((px - geo.x) / geo.cell);
  const cy = Math.floor((py - geo.y) / geo.cell);
  if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) return null;
  return { x: cx, y: cy };
}

function text(ctx, value, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || "left";
  ctx.fillText(value, x, y);
}

function panel(ctx, box, fill, border) {
  ctx.fillStyle = fill;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
}

function drawBackdrop(ctx, state) {
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Deterministic starfield: same sky every frame, no flicker.
  ctx.fillStyle = "#cfe0ff";
  for (let i = 0; i < 90; i++) {
    const sx = (Math.sin(i * 127.1) * 0.5 + 0.5) * VIEW.w;
    const sy = (Math.sin(i * 311.7) * 0.5 + 0.5) * 96;
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 16;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Moon, top right.
  ctx.fillStyle = "#f4ead0";
  ctx.beginPath();
  ctx.arc(1218, 46, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0b1220";
  ctx.beginPath();
  ctx.arc(1206, 38, 20, 0, Math.PI * 2);
  ctx.fill();

  text(ctx, "LANTERN MAZE RUN", 28, 52, "700 40px Georgia, serif", GOLD);
  const objective = exitUnlocked(state)
    ? "The gate is open — run for the green EXIT!"
    : "Find " + state.level.keys + (state.level.keys === 1 ? " key" : " keys") +
      " to unchain the EXIT gate. Wrong turns cost backtracks.";
  text(ctx, objective, 30, 82, "400 19px Verdana, sans-serif", INK);
  text(ctx, "LEVEL " + (state.levelIndex + 1) + " / 5", 1152, 52,
    "700 24px Verdana, sans-serif", INK, "right");
}

function drawFloors(ctx, state, geo) {
  const { maze, explored } = state;
  panel(ctx, VIEW.mazeBox, "#111c30", "#3d4a63");
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const lit = explored[cellIndex(maze, x, y)];
      ctx.fillStyle = lit ? "#54432a" : "#1a2742";
      ctx.fillRect(geo.x + x * geo.cell, geo.y + y * geo.cell, geo.cell, geo.cell);
    }
  }
  // Your own trail, so a repeated corridor is visible before you pay for it.
  ctx.fillStyle = GOLD;
  for (const step of state.player.trail) {
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(geo.x + (step.x + 0.5) * geo.cell, geo.y + (step.y + 0.5) * geo.cell,
      Math.max(2, geo.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWalls(ctx, state, geo) {
  const { maze } = state;
  const passes = [
    { color: "#2c3a58", width: geo.cell * 0.3 },
    { color: "#7d92ba", width: geo.cell * 0.19 },
    { color: "#a9bde0", width: geo.cell * 0.07 },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const cell = maze.cells[cellIndex(maze, x, y)];
        const px = geo.x + x * geo.cell;
        const py = geo.y + y * geo.cell;
        if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + geo.cell, py); }
        if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + geo.cell); }
        if (x === maze.cols - 1 && cell.walls.e) {
          ctx.moveTo(px + geo.cell, py); ctx.lineTo(px + geo.cell, py + geo.cell);
        }
        if (y === maze.rows - 1 && cell.walls.s) {
          ctx.moveTo(px, py + geo.cell); ctx.lineTo(px + geo.cell, py + geo.cell);
        }
      }
    }
    ctx.stroke();
  }
}

function drawExit(ctx, state, geo) {
  const { maze } = state;
  const cx = geo.x + (maze.exit.x + 0.5) * geo.cell;
  const cy = geo.y + (maze.exit.y + 0.5) * geo.cell;
  const unlocked = exitUnlocked(state);
  // Glow first, so the gate is findable from anywhere on screen.
  ctx.fillStyle = GREEN;
  for (const [r, alpha] of [[geo.cell * 1.5, 0.14], [geo.cell * 1.0, 0.2]]) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const w = geo.cell * 0.72;
  const h = geo.cell * 0.86;
  ctx.fillStyle = unlocked ? "#1d7a4a" : "#14532d";
  ctx.fillRect(cx - w / 2, cy - h / 2 + geo.cell * 0.12, w, h);
  ctx.beginPath();
  ctx.arc(cx, cy - h / 2 + geo.cell * 0.12, w / 2, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(cx - w / 2, cy - h / 2 + geo.cell * 0.12, w, h);
  ctx.beginPath();
  ctx.arc(cx, cy - h / 2 + geo.cell * 0.12, w / 2, Math.PI, 0);
  ctx.stroke();
  if (unlocked) {
    ctx.fillStyle = "#d9ffe9";
    ctx.fillRect(cx - 2, cy - h / 2 + geo.cell * 0.2, 4, h * 0.8);
  } else {
    // Chain and padlock until every key is held.
    ctx.strokeStyle = "#c7cedb";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - 4);
    ctx.lineTo(cx + w / 2, cy + 6);
    ctx.moveTo(cx - w / 2, cy + 6);
    ctx.lineTo(cx + w / 2, cy - 4);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.fillRect(cx - 7, cy - 2, 14, 12);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 6, Math.PI, 0);
    ctx.stroke();
  }
  const labelY = maze.exit.y === 0 ? cy + geo.cell * 0.92 : cy - geo.cell * 0.72;
  text(ctx, "EXIT", cx, labelY, "700 17px Verdana, sans-serif", GREEN, "center");
}

function drawPickups(ctx, state, geo) {
  const { maze } = state;
  const centre = (c) => ({
    x: geo.x + (c.x + 0.5) * geo.cell,
    y: geo.y + (c.y + 0.5) * geo.cell,
  });
  // Start flag.
  const s = centre(maze.start);
  ctx.strokeStyle = "#7fb3d5";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(s.x - 4, s.y + geo.cell * 0.3);
  ctx.lineTo(s.x - 4, s.y - geo.cell * 0.32);
  ctx.stroke();
  ctx.fillStyle = "#7fb3d5";
  ctx.beginPath();
  ctx.moveTo(s.x - 4, s.y - geo.cell * 0.32);
  ctx.lineTo(s.x + geo.cell * 0.3, s.y - geo.cell * 0.18);
  ctx.lineTo(s.x - 4, s.y - geo.cell * 0.04);
  ctx.closePath();
  ctx.fill();

  for (const portal of maze.portals) {
    const p = centre(portal);
    ctx.strokeStyle = "#9b5de5";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, geo.cell * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#d0a2ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, geo.cell * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#e9d5ff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const torch of maze.torches) {
    if (torch.taken) continue;
    const p = centre(torch);
    ctx.fillStyle = "#e8641c";
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(p.x, p.y, geo.cell * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#8a5a2b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + geo.cell * 0.32);
    ctx.lineTo(p.x, p.y - geo.cell * 0.02);
    ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(p.x, p.y - geo.cell * 0.16, geo.cell * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(p.x, p.y - geo.cell * 0.2, geo.cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const star of maze.stars) {
    if (star.taken) continue;
    const p = centre(star);
    const r = geo.cell * 0.3;
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r : r * 0.45;
      const px = p.x + Math.cos(angle) * rad;
      const py = p.y + Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  for (const key of maze.keys) {
    if (key.taken) continue;
    const p = centre(key);
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, geo.cell * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x - geo.cell * 0.14, p.y - geo.cell * 0.08, geo.cell * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - geo.cell * 0.02, p.y + geo.cell * 0.02);
    ctx.lineTo(p.x + geo.cell * 0.3, p.y + geo.cell * 0.3);
    ctx.moveTo(p.x + geo.cell * 0.18, p.y + geo.cell * 0.18);
    ctx.lineTo(p.x + geo.cell * 0.3, p.y + geo.cell * 0.1);
    ctx.moveTo(p.x + geo.cell * 0.27, p.y + geo.cell * 0.27);
    ctx.lineTo(p.x + geo.cell * 0.38, p.y + geo.cell * 0.18);
    ctx.stroke();
  }
}

function drawHint(ctx, state, geo) {
  if (!state.hintPath || state.now > state.hintUntil) return;
  ctx.fillStyle = "#7dd3fc";
  for (const cell of state.hintPath) {
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(geo.x + (cell.x + 0.5) * geo.cell, geo.y + (cell.y + 0.5) * geo.cell,
      Math.max(2.4, geo.cell * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, state, geo) {
  const { player, run } = state;
  const shake = player.bump > 0 ? Math.sin(state.now * 60) * 3 * player.bump : 0;
  const cx = geo.x + (player.px + 0.5) * geo.cell + shake;
  const cy = geo.y + (player.py + 0.5) * geo.cell;
  // Lantern light: wide warm pools that shrink as the oil runs out.
  const radius = Math.min(185, lanternRadius(run) * geo.cell);
  ctx.fillStyle = "#ffb703";
  for (const [scale, alpha] of [[1, 0.07], [0.66, 0.1], [0.4, 0.14]]) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const r = Math.max(9, geo.cell * 0.34);
  // Cloak.
  ctx.fillStyle = "#0f766e";
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.18, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#134e4a";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = "#14b8a6";
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.28, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c9a0";
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.2, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#263238";
  ctx.beginPath();
  ctx.arc(cx - r * 0.18, cy - r * 0.24, 1.8, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.18, cy - r * 0.24, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, held toward the facing side.
  const offsets = { north: [r * 0.8, -r * 0.7], south: [r * 0.8, r * 0.7], east: [r * 1.05, r * 0.15], west: [-r * 1.05, r * 0.15] };
  const [ox, oy] = offsets[player.facing] || offsets.east;
  ctx.fillStyle = GOLD;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(cx + ox, cy + oy, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fff3bf";
  ctx.fillRect(cx + ox - 4.5, cy + oy - 6, 9, 12);
  ctx.strokeStyle = "#7a4d00";
  ctx.lineWidth = 2;
  ctx.strokeRect(cx + ox - 4.5, cy + oy - 6, 9, 12);
}

function stat(ctx, label, value, x, y, color) {
  text(ctx, label, x, y, "700 14px Verdana, sans-serif", DIM);
  text(ctx, value, x, y + 30, "700 27px Verdana, sans-serif", color || INK);
}

function drawSidebar(ctx, state) {
  const { run, level } = state;
  panel(ctx, VIEW.sideBox, "#111c30", "#3d4a63");
  const x = 912;
  text(ctx, "LEVEL " + (state.levelIndex + 1) + " — " + level.name.toUpperCase(),
    x, 140, "700 17px Georgia, serif", GOLD);
  text(ctx, "Maze " + level.cols + " x " + level.rows +
    "  ·  shortest route " + state.maze.solutionLength + " steps",
    x, 164, "400 14px Verdana, sans-serif", DIM);

  stat(ctx, "TIME", formatTime(run.elapsed), x, 196, INK);
  stat(ctx, "PAR", formatTime(parSeconds(state.maze, level)), x + 112, 196, DIM);
  stat(ctx, "SCORE PACE", String(Math.max(0, 1000 + level.keys * 250 +
    run.stars * 150 - run.backtracks * 6 - run.hints * 200)), x + 208, 196, GOLD);

  stat(ctx, "STEPS", String(run.steps), x, 262, INK);
  stat(ctx, "BACKTRACKS", String(run.backtracks), x + 98, 262,
    run.backtracks > 12 ? "#f87171" : INK);
  stat(ctx, "KEYS", run.keys + " / " + level.keys, x + 238, 262,
    exitUnlocked(state) ? GREEN : GOLD);

  // Lantern oil bar.
  text(ctx, "LANTERN OIL", x, 330, "700 14px Verdana, sans-serif", DIM);
  text(ctx, Math.round(run.oil) + "%" + (run.oil <= 0 ? " — find a torch!" : ""),
    x + 316, 330, "700 14px Verdana, sans-serif",
    run.oil > 25 ? GOLD : "#f87171", "right");
  ctx.fillStyle = "#26334f";
  ctx.fillRect(x, 340, 316, 16);
  ctx.fillStyle = run.oil > 25 ? "#f59e0b" : "#ef4444";
  ctx.fillRect(x, 340, 316 * Math.max(0, Math.min(100, run.oil)) / 100, 16);
  ctx.strokeStyle = "#3d4a63";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x, 340, 316, 16);

  text(ctx, "CHARTED MAP", x, 390,
    "700 14px Verdana, sans-serif", DIM);
  text(ctx, exploredPercent(state.explored) + "%", x + 316, 390,
    "700 16px Verdana, sans-serif", GOLD, "right");
  drawMinimap(ctx, state, VIEW.minimapBox);

  // Legend: one glance tells you what every mark means.
  const legend = [
    ["#ffd23f", "you / key"], ["#2fbf71", "exit gate"],
    ["#e8641c", "torch = oil"], ["#9b5de5", "teleport rune"],
  ];
  legend.forEach(([color, label], i) => {
    const lx = x + (i % 2) * 168;
    const ly = 622 + Math.floor(i / 2) * 22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx + 6, ly - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, label, lx + 20, ly, "400 14px Verdana, sans-serif", INK);
  });

  for (const button of BUTTONS) {
    const label = button.id === "mute" && state.muted ? "MUTED (M)" : button.label;
    panel(ctx, button, "#1d2c49", "#54709e");
    text(ctx, label, button.x + button.w / 2, button.y + 26,
      "700 14px Verdana, sans-serif", INK, "center");
  }
  text(ctx, "Arrows / WASD walk · click a cell to walk there",
    x, 732, "400 14px Verdana, sans-serif", DIM);
  text(ctx, "Stars " + run.stars + " / " + level.stars +
    " · torches lit " + run.torches + " · hints used " + run.hints,
    x, 754, "400 14px Verdana, sans-serif", DIM);
}

function drawMessage(ctx, state) {
  if (!state.message) return;
  const box = { x: 166, y: 104, w: 560, h: 40 };
  ctx.fillStyle = "#0b1220";
  ctx.globalAlpha = 0.82;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.globalAlpha = 1;
  text(ctx, state.message, box.x + box.w / 2, box.y + 27,
    "700 19px Verdana, sans-serif", GOLD, "center");
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = "#050a14";
  ctx.globalAlpha = 0.72;
  ctx.fillRect(VIEW.mazeBox.x, VIEW.mazeBox.y, VIEW.mazeBox.w, VIEW.mazeBox.h);
  ctx.globalAlpha = 1;
  const box = {
    x: VIEW.mazeBox.x + (VIEW.mazeBox.w - w) / 2,
    y: VIEW.mazeBox.y + (VIEW.mazeBox.h - h) / 2,
    w, h,
  };
  panel(ctx, box, "#16233d", GOLD);
  return box;
}

function drawStartOverlay(ctx, state) {
  const box = overlayPanel(ctx, 640, 470);
  const cx = box.x + box.w / 2;
  text(ctx, "LANTERN MAZE RUN", cx, box.y + 74, "700 44px Georgia, serif", GOLD, "center");
  text(ctx, "Five night mazes. One lantern. Every wrong turn is counted.",
    cx, box.y + 112, "italic 400 19px Georgia, serif", INK, "center");
  const lines = [
    ["Walk", "Arrow keys / WASD, or click any cell to walk there"],
    ["Keys", "Golden keys unchain the green EXIT gate"],
    ["Oil", "Your lantern drains as you walk — torches refill it"],
    ["Runes", "Purple teleport runes swap you across the maze"],
    ["Cost", "Retracing your trail counts as backtracks"],
    ["Map", "The chart on the right fills in as you explore"],
  ];
  lines.forEach(([head, body], i) => {
    const y = box.y + 162 + i * 36;
    text(ctx, head, box.x + 64, y, "700 19px Verdana, sans-serif", GOLD);
    text(ctx, body, box.x + 150, y, "400 18px Verdana, sans-serif", INK);
  });
  text(ctx, "Click or press Enter to light the lantern",
    cx, box.y + 424, "700 21px Verdana, sans-serif", GREEN, "center");
}

function drawCompleteOverlay(ctx, state) {
  const box = overlayPanel(ctx, 600, 500);
  const cx = box.x + box.w / 2;
  const { run, score } = state;
  const last = state.levelIndex >= 4;
  text(ctx, last ? "THE LAST LANTERN IS LIT!" : "LEVEL COMPLETE!",
    cx, box.y + 70, "700 38px Georgia, serif", GOLD, "center");
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * 58;
    const sy = box.y + 104;
    const r = 24;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const angle = -Math.PI / 2 + (k * Math.PI) / 5;
      const rad = k % 2 === 0 ? r : r * 0.45;
      const px = sx + Math.cos(angle) * rad;
      const py = sy + Math.sin(angle) * rad;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (i < state.rating) {
      ctx.fillStyle = GOLD;
      ctx.fill();
    } else {
      ctx.strokeStyle = DIM;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }
  const rows = [
    ["Time", formatTime(run.elapsed) + "  (par " + formatTime(score.par) + ")"],
    ["Steps", String(run.steps) + "  ·  shortest " + state.maze.solutionLength],
    ["Backtracks", String(run.backtracks)],
    ["Keys / stars", run.keys + " keys · " + run.stars + " stars"],
    ["Map charted", exploredPercent(state.explored) + "%"],
    ["Score", String(score.total)],
  ];
  rows.forEach(([label, value], i) => {
    const y = box.y + 172 + i * 38;
    text(ctx, label, box.x + 90, y, "400 20px Verdana, sans-serif", DIM);
    text(ctx, value, box.x + box.w - 90, y, "700 20px Verdana, sans-serif", INK, "right");
  });
  text(ctx, "Campaign score: " + state.totalScore, cx, box.y + 424,
    "700 22px Verdana, sans-serif", GOLD, "center");
  text(ctx, last ? "Press Enter to run the five mazes again"
    : "Press Enter or click for level " + (state.levelIndex + 2),
    cx, box.y + 462, "700 19px Verdana, sans-serif", GREEN, "center");
}

export function drawGame(ctx, state) {
  drawBackdrop(ctx, state);
  const geo = mazeGeometry(state);
  drawFloors(ctx, state, geo);
  drawHint(ctx, state, geo);
  drawPickups(ctx, state, geo);
  drawWalls(ctx, state, geo);
  drawExit(ctx, state, geo);
  drawPlayer(ctx, state, geo);
  drawSidebar(ctx, state);
  if (state.screen === "start") drawStartOverlay(ctx, state);
  else if (state.screen === "complete") drawCompleteOverlay(ctx, state);
  else drawMessage(ctx, state);
}
