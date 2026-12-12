// Maze generation for Lantern Maze Run.
//
// A seeded recursive-backtracker carves a perfect maze, then a few extra
// walls are knocked down ("braiding") so the maze has loops: a wrong turn
// can be recovered from instead of forcing a full retreat, but dead ends
// still hold the keys, torches and stars that make detours worthwhile.
// Everything is deterministic for a given seed, which the screenshot
// showcase states and the headless solvability tests rely on.

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function dirByName(name) {
  return DIRS.find((d) => d.name === name);
}

// Small, fast, seedable PRNG (mulberry32). Same seed, same maze, everywhere.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Open neighbours of a cell: directions with no wall between the cells.
export function openNeighbours(maze, x, y) {
  const cell = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!cell.walls[dir.wall] && inBounds(maze, nx, ny)) {
      out.push({ dir, x: nx, y: ny });
    }
  }
  return out;
}

// Breadth-first distances from (sx, sy) over open passages. -1 = unreachable.
export function bfsDistances(maze, sx, sy) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const next of openNeighbours(maze, x, y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = dist[cellIndex(maze, x, y)] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open path from start to goal as a list of cells, or null.
export function solvePath(maze, sx, sy, gx, gy) {
  const prev = new Map();
  const seen = new Set([cellIndex(maze, sx, sy)]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === gx && cur.y === gy) break;
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (!seen.has(i)) {
        seen.add(i);
        prev.set(i, cur);
        queue.push(next);
      }
    }
  }
  if (!seen.has(cellIndex(maze, gx, gy))) return null;
  const path = [];
  let cur = { x: gx, y: gy };
  while (cur) {
    path.push(cur);
    if (cur.x === sx && cur.y === sy) break;
    cur = prev.get(cellIndex(maze, cur.x, cur.y));
  }
  return path.reverse();
}

function carvePassages(maze, rng) {
  const visited = new Array(maze.cols * maze.rows).fill(false);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)]) {
        options.push({ dir, x: nx, y: ny });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    maze.cells[cellIndex(maze, cur.x, cur.y)].walls[pick.dir.wall] = false;
    maze.cells[cellIndex(maze, pick.x, pick.y)].walls[pick.dir.opposite] = false;
    visited[cellIndex(maze, pick.x, pick.y)] = true;
    stack.push({ x: pick.x, y: pick.y });
  }
}

// Knock down a few interior walls so routes loop. Braiding is kept modest:
// enough to reward a player who spots a shortcut, not enough to make the
// maze trivial.
function braidLoops(maze, rng, count) {
  let opened = 0;
  let guard = count * 40;
  while (opened < count && guard-- > 0) {
    const x = Math.floor(rng() * maze.cols);
    const y = Math.floor(rng() * maze.rows);
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    const cell = maze.cells[cellIndex(maze, x, y)];
    if (!cell.walls[dir.wall]) continue;
    cell.walls[dir.wall] = false;
    maze.cells[cellIndex(maze, nx, ny)].walls[dir.opposite] = false;
    opened++;
  }
}

function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

// Pick spread-out cells from a candidate list, far from start and each other.
function pickSpread(candidates, dist, maze, count, minGap) {
  const sorted = [...candidates].sort(
    (a, b) => dist[cellIndex(maze, b.x, b.y)] - dist[cellIndex(maze, a.x, a.y)],
  );
  const picked = [];
  for (const cand of sorted) {
    if (picked.length >= count) break;
    const farEnough = picked.every(
      (p) => Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y) >= minGap,
    );
    if (farEnough) picked.push(cand);
  }
  // Top up without the gap rule if the maze is too small to spread out.
  for (const cand of sorted) {
    if (picked.length >= count) break;
    if (!picked.includes(cand)) picked.push(cand);
  }
  return picked;
}

// Build one level's maze plus everything placed inside it.
// level: { cols, rows, keys, torches, stars, portals, loops }
export function generateMaze(level, seed) {
  const rng = makeRng(seed);
  const maze = { cols: level.cols, rows: level.rows, cells: [] };
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      maze.cells.push({ x, y, walls: { n: true, e: true, s: true, w: true } });
    }
  }
  carvePassages(maze, rng);
  braidLoops(maze, rng, level.loops);

  const start = { x: 0, y: level.rows - 1 };
  const dist = bfsDistances(maze, start.x, start.y);

  // The exit is the farthest reachable cell from the start: the longest
  // honest walk the maze can ask for.
  let exit = start;
  let best = -1;
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > best) {
        best = d;
        exit = { x, y };
      }
    }
  }

  const solution = solvePath(maze, start.x, start.y, exit.x, exit.y) || [];
  const onSolution = new Set(solution.map((c) => cellIndex(maze, c.x, c.y)));
  const ends = deadEnds(maze).filter(
    (c) =>
      !(c.x === start.x && c.y === start.y) &&
      !(c.x === exit.x && c.y === exit.y) &&
      dist[cellIndex(maze, c.x, c.y)] > 3,
  );
  const offPathEnds = ends.filter((c) => !onSolution.has(cellIndex(maze, c.x, c.y)));
  const keySpots = pickSpread(
    offPathEnds.length >= level.keys ? offPathEnds : ends,
    dist, maze, level.keys, 5,
  );
  const used = new Set(keySpots.map((c) => cellIndex(maze, c.x, c.y)));
  const rest = ends.filter((c) => !used.has(cellIndex(maze, c.x, c.y)));
  const torchSpots = pickSpread(rest, dist, maze, level.torches, 4);
  for (const c of torchSpots) used.add(cellIndex(maze, c.x, c.y));
  const starSpots = pickSpread(
    ends.filter((c) => !used.has(cellIndex(maze, c.x, c.y))),
    dist, maze, level.stars, 3,
  );

  // A pair of teleport runes: one in the nearer half, one in the farther
  // half, both off the solution path so using them is a real decision.
  let portals = [];
  if (level.portals) {
    const mid = best / 2;
    const near = ends.find(
      (c) => !used.has(cellIndex(maze, c.x, c.y)) &&
        dist[cellIndex(maze, c.x, c.y)] > 4 &&
        dist[cellIndex(maze, c.x, c.y)] < mid,
    );
    const far = [...ends].reverse().find(
      (c) => !used.has(cellIndex(maze, c.x, c.y)) &&
        dist[cellIndex(maze, c.x, c.y)] > mid &&
        (!near || c.x !== near.x || c.y !== near.y),
    );
    if (near && far) portals = [near, far];
  }

  return {
    ...maze,
    start,
    exit,
    solution,
    solutionLength: Math.max(0, solution.length - 1),
    keys: keySpots.map((c) => ({ ...c, taken: false })),
    torches: torchSpots.map((c) => ({ ...c, taken: false })),
    stars: starSpots.map((c) => ({ ...c, taken: false })),
    portals,
  };
}
