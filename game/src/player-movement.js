// Player movement, pickups and route tools for Lantern Maze Run.
//
// One step is one cell. Bumping a wall is free but shakes the lantern;
// stepping back onto a cell you have already walked counts as a backtrack
// (the visible cost of a wrong turn). Keys open the exit gate, torches
// refill the lantern oil that drains as you walk, stars are score, and the
// paired teleport runes swap you across the maze — shortcut or trap,
// depending on which end you found first.

import { cellIndex, dirByName, openNeighbours } from "./maze-generation.js";

export function createPlayer(maze) {
  return {
    x: maze.start.x,
    y: maze.start.y,
    px: maze.start.x,
    py: maze.start.y,
    facing: "east",
    trail: [{ x: maze.start.x, y: maze.start.y }],
    visited: new Set([cellIndex(maze, maze.start.x, maze.start.y)]),
    portalCooldown: 0,
    bump: 0,
  };
}

export function exitUnlocked(state) {
  return state.run.keys >= state.level.keys;
}

// Attempt one step. Returns an event describing what happened so the caller
// can play sounds, show messages and end the run:
//   { kind: "wall" | "step" | "key" | "torch" | "star" | "portal"
//           | "locked-exit" | "exit", ... }
export function tryMove(state, dirName) {
  const { maze, player, run } = state;
  const dir = dirByName(dirName);
  player.facing = dirName;
  const cell = maze.cells[cellIndex(maze, player.x, player.y)];
  if (cell.walls[dir.wall]) {
    player.bump = 1;
    return { kind: "wall" };
  }
  const nx = player.x + dir.dx;
  const ny = player.y + dir.dy;

  // The exit gate stays chained until every key is in hand. Stepping up to
  // it early is allowed — it tells you exactly what is missing.
  if (nx === maze.exit.x && ny === maze.exit.y && !exitUnlocked(state)) {
    player.bump = 1;
    return { kind: "locked-exit", missing: state.level.keys - run.keys };
  }

  player.x = nx;
  player.y = ny;
  run.steps++;
  run.oil = Math.max(0, run.oil - 0.22);
  const idx = cellIndex(maze, nx, ny);
  if (player.visited.has(idx)) {
    run.backtracks++;
  } else {
    player.visited.add(idx);
  }
  player.trail.push({ x: nx, y: ny });
  if (player.trail.length > 400) player.trail.shift();

  if (nx === maze.exit.x && ny === maze.exit.y) {
    return { kind: "exit" };
  }
  for (const key of maze.keys) {
    if (!key.taken && key.x === nx && key.y === ny) {
      key.taken = true;
      run.keys++;
      return { kind: "key", keys: run.keys, needed: state.level.keys };
    }
  }
  for (const torch of maze.torches) {
    if (!torch.taken && torch.x === nx && torch.y === ny) {
      torch.taken = true;
      run.oil = Math.min(100, run.oil + 45);
      run.torches++;
      return { kind: "torch", oil: run.oil };
    }
  }
  for (const star of maze.stars) {
    if (!star.taken && star.x === nx && star.y === ny) {
      star.taken = true;
      run.stars++;
      return { kind: "star", stars: run.stars };
    }
  }
  if (player.portalCooldown <= 0 && maze.portals.length === 2) {
    const [a, b] = maze.portals;
    const other =
      a.x === nx && a.y === ny ? b : b.x === nx && b.y === ny ? a : null;
    if (other) {
      player.x = other.x;
      player.y = other.y;
      player.px = other.x;
      player.py = other.y;
      player.portalCooldown = 2;
      player.visited.add(cellIndex(maze, other.x, other.y));
      player.trail.push({ x: other.x, y: other.y });
      return { kind: "portal", x: other.x, y: other.y };
    }
  }
  if (player.portalCooldown > 0) player.portalCooldown--;
  return { kind: "step" };
}

// Click-to-walk: shortest open route to a target cell, as direction names.
// The locked exit is not routed through until its keys are held.
export function findRoute(state, tx, ty) {
  const { maze, player } = state;
  const prev = new Map();
  const seen = new Set([cellIndex(maze, player.x, player.y)]);
  const queue = [{ x: player.x, y: player.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const isExit = next.x === maze.exit.x && next.y === maze.exit.y;
      if (isExit && !exitUnlocked(state)) continue;
      const i = cellIndex(maze, next.x, next.y);
      if (!seen.has(i)) {
        seen.add(i);
        prev.set(i, { from: cur, dir: next.dir.name });
        queue.push(next);
      }
    }
  }
  if (!seen.has(cellIndex(maze, tx, ty))) return null;
  const dirs = [];
  let cur = { x: tx, y: ty };
  while (!(cur.x === player.x && cur.y === player.y)) {
    const step = prev.get(cellIndex(maze, cur.x, cur.y));
    if (!step) return null;
    dirs.push(step.dir);
    cur = step.from;
  }
  return dirs.reverse();
}

// Lantern radius in cells: full oil lights a wide diamond; a dying lantern
// still shows the cell you stand in and its neighbours.
export function lanternRadius(run) {
  if (run.oil > 55) return 4;
  if (run.oil > 25) return 3;
  if (run.oil > 0) return 2;
  return 1;
}
