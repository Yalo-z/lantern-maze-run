// The fog-of-war map: the sidebar chart that fills in as you walk.
//
// The main view always shows the stonework (you can plan), but only cells
// your lantern has actually lit are charted on the map, and only charted
// corridors glow warm in the main view. The map is therefore a record of
// where you have really been — dead ends you paid for stay visible, which
// is what makes a wrong turn cheap to learn from and costly to repeat.

import { cellIndex, inBounds } from "./maze-generation.js";

export function createExplored(maze) {
  return new Array(maze.cols * maze.rows).fill(false);
}

// Light every cell within the lantern's radius (Manhattan distance, so the
// lit patch is a diamond, like light spilling down corridors).
export function revealAround(maze, explored, cx, cy, radius) {
  let newly = 0;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (!inBounds(maze, x, y)) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) > radius) continue;
      const i = cellIndex(maze, x, y);
      if (!explored[i]) {
        explored[i] = true;
        newly++;
      }
    }
  }
  return newly;
}

export function exploredPercent(explored) {
  if (explored.length === 0) return 0;
  const lit = explored.filter(Boolean).length;
  return Math.round((lit / explored.length) * 100);
}

// Draw the charted map into a box. Unexplored cells stay dark parchment;
// explored corridors are inked with their open passages, the player is a
// lantern dot, the exit a green gate, and found keys/torches are marked.
export function drawMinimap(ctx, state, box) {
  const { maze, explored, player } = state;
  const cw = box.w / maze.cols;
  const ch = box.h / maze.rows;

  ctx.fillStyle = "#101827";
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = "#3d4a63";
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.w, box.h);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored[cellIndex(maze, x, y)]) continue;
      const px = box.x + x * cw;
      const py = box.y + y * ch;
      ctx.fillStyle = "#e8d9ae";
      ctx.fillRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      // Ink the walls that remain, so the chart reads as a real floor plan.
      const cell = maze.cells[cellIndex(maze, x, y)];
      ctx.strokeStyle = "#5a4a2f";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cw, py); }
      if (cell.walls.s) { ctx.moveTo(px, py + ch); ctx.lineTo(px + cw, py + ch); }
      if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + ch); }
      if (cell.walls.e) { ctx.moveTo(px + cw, py); ctx.lineTo(px + cw, py + ch); }
      ctx.stroke();
    }
  }

  const mark = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(box.x + (cx + 0.5) * cw, box.y + (cy + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of maze.keys) if (!key.taken && explored[cellIndex(maze, key.x, key.y)]) mark(key.x, key.y, "#e8a91c", 3);
  for (const torch of maze.torches) if (!torch.taken && explored[cellIndex(maze, torch.x, torch.y)]) mark(torch.x, torch.y, "#e8641c", 2.6);
  for (const portal of maze.portals) if (explored[cellIndex(maze, portal.x, portal.y)]) mark(portal.x, portal.y, "#9b5de5", 3);
  // The exit is always charted: worth finding, never hidden.
  mark(maze.exit.x, maze.exit.y, "#2fbf71", Math.max(3.4, cw * 0.34));
  mark(maze.start.x, maze.start.y, "#7fb3d5", 2.6);
  mark(player.x, player.y, "#ffd23f", Math.max(3.4, cw * 0.36));
  ctx.strokeStyle = "#7a4d00";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(box.x + (player.x + 0.5) * cw, box.y + (player.y + 0.5) * ch, Math.max(3.4, cw * 0.36), 0, Math.PI * 2);
  ctx.stroke();
}
