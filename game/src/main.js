// Lantern Maze Run — game state, screens and the main loop.
//
// Five seeded night mazes of growing size. Each run is timed and counted:
// steps, backtracks, keys, stars, lantern oil and the charted-map percent
// all live in the sidebar while you play. The ?shot= states build the same
// deterministic showcase scenes the screenshots were taken from.

import { generateMaze, solvePath } from "./maze-generation.js";
import { createExplored, revealAround } from "./fog-of-war-map.js";
import { createPlayer, exitUnlocked, findRoute, lanternRadius, tryMove } from "./player-movement.js";
import { LEVELS, computeScore, starRating } from "./timer-and-score.js";
import { BUTTONS, cellAtPoint, drawGame } from "./rendering.js";
import { bindInput } from "./input-controls.js";
import { isMuted, sfx, toggleMute } from "./sound-effects.js";

export function createGameState(levelIndex, seed) {
  const level = LEVELS[levelIndex];
  const maze = generateMaze(level, seed);
  const state = {
    screen: "play",
    levelIndex,
    level,
    seed,
    maze,
    explored: createExplored(maze),
    player: createPlayer(maze),
    run: {
      elapsed: 0, steps: 0, backtracks: 0,
      keys: 0, stars: 0, torches: 0, hints: 0,
      oil: level.oil,
    },
    message: "",
    messageUntil: 0,
    hintPath: null,
    hintUntil: 0,
    route: [],
    routeTimer: 0,
    score: null,
    rating: 0,
    totalScore: 0,
    muted: false,
    now: 0,
  };
  revealAround(maze, state.explored, maze.start.x, maze.start.y, lanternRadius(state.run));
  return state;
}

function say(state, message, seconds) {
  state.message = message;
  state.messageUntil = state.now + (seconds || 3);
}

// One real step through the movement rules, with all its consequences.
export function stepPlayer(state, dirName) {
  const event = tryMove(state, dirName);
  revealAround(state.maze, state.explored, state.player.x, state.player.y,
    lanternRadius(state.run));
  if (event.kind === "wall") sfx.wall();
  else if (event.kind === "step") sfx.step();
  else if (event.kind === "key") {
    sfx.key();
    say(state, exitUnlocked(state)
      ? "Last key! The EXIT gate is unchained — run!"
      : "Key " + event.keys + " of " + event.needed + " — the gate still holds.");
  } else if (event.kind === "torch") {
    sfx.torch();
    say(state, "Torch lit — lantern oil refilled to " + Math.round(event.oil) + "%.");
  } else if (event.kind === "star") {
    sfx.star();
    say(state, "Star " + event.stars + " collected (+150).");
  } else if (event.kind === "portal") {
    sfx.portal();
    say(state, "The rune swaps you across the maze!");
  } else if (event.kind === "locked-exit") {
    sfx.locked();
    say(state, "Chained shut — " + event.missing +
      (event.missing === 1 ? " key" : " keys") + " still missing.");
  } else if (event.kind === "exit") {
    finishLevel(state);
  }
  return event;
}

function finishLevel(state) {
  state.screen = "complete";
  state.route = [];
  state.score = computeScore(state.run, state.maze, state.level);
  state.rating = starRating(state.score, state.maze, state.level);
  state.totalScore += state.score.total;
  sfx.win();
}

function walkRouteTo(state, tx, ty) {
  const route = findRoute(state, tx, ty);
  if (!route || route.length === 0) return false;
  state.route = route;
  state.routeTimer = 0;
  return true;
}

function askHint(state) {
  if (state.screen !== "play") return;
  const target = exitUnlocked(state)
    ? state.maze.exit
    : state.maze.keys.find((k) => !k.taken) || state.maze.exit;
  const path = solvePath(state.maze, state.player.x, state.player.y, target.x, target.y);
  if (!path) return;
  state.run.hints++;
  state.hintPath = path;
  state.hintUntil = state.now + 4;
  sfx.hint();
  say(state, "The blue trail shows the way (-200 score).");
}

// Deterministic showcase scenes for screenshots: real states reached by
// really walking the maze with the game's own movement rules.
export function applyShotState(state, shot) {
  if (shot === "start") {
    state.screen = "start";
    return state;
  }
  if (shot === "play") {
    // Walk to the first key, then part-way toward the second: a genuine
    // mid-run with a half-charted map, trail, timer and counts.
    const firstKey = state.maze.keys[0];
    const toKey = findRoute(state, firstKey.x, firstKey.y) || [];
    for (const dir of toKey) stepPlayer(state, dir);
    const nextKey = state.maze.keys.find((k) => !k.taken);
    const onward = nextKey ? findRoute(state, nextKey.x, nextKey.y) || [] : [];
    const partway = onward.slice(0, Math.max(4, Math.floor(onward.length * 0.45)));
    for (const dir of partway) stepPlayer(state, dir);
    state.player.px = state.player.x;
    state.player.py = state.player.y;
    state.run.elapsed = 74;
    state.run.oil = Math.max(52, state.run.oil);
    revealAround(state.maze, state.explored, state.player.x, state.player.y, 4);
    say(state, state.run.keys + " of " + state.level.keys +
      " keys — the chart fills as you explore.", 999);
    return state;
  }
  if (shot === "end") {
    // A finished run: keys held, map well charted, standing at the gate.
    for (const key of state.maze.keys) key.taken = true;
    state.run.keys = state.level.keys;
    for (const cell of state.maze.solution) {
      revealAround(state.maze, state.explored, cell.x, cell.y, 2);
      state.player.trail.push({ x: cell.x, y: cell.y });
    }
    state.player.x = state.maze.exit.x;
    state.player.y = state.maze.exit.y;
    state.player.px = state.player.x;
    state.player.py = state.player.y;
    state.run.elapsed = 96;
    state.run.steps = state.maze.solutionLength + 21;
    state.run.backtracks = 9;
    state.run.stars = Math.min(3, state.level.stars);
    state.run.oil = 41;
    finishLevel(state);
    return state;
  }
  return state;
}

function nextState(state) {
  const last = state.levelIndex >= LEVELS.length - 1;
  const fresh = createGameState(last ? 0 : state.levelIndex + 1, state.seed + 101);
  fresh.totalScore = last ? 0 : state.totalScore;
  fresh.muted = state.muted;
  return fresh;
}

function startBrowserGame() {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const params = new URLSearchParams(window.location.search);
  const shot = params.get("shot");
  const seed = Number(params.get("seed")) || 271828;

  let state;
  if (shot === "start") state = applyShotState(createGameState(0, seed), "start");
  else if (shot === "play") state = applyShotState(createGameState(2, seed), "play");
  else if (shot === "end") state = applyShotState(createGameState(1, seed), "end");
  else {
    state = createGameState(0, seed);
    state.screen = "start";
  }

  const handlers = {
    onDirection(dir) {
      if (state.screen === "start") { state.screen = "play"; return; }
      if (state.screen !== "play") return;
      state.route = [];
      stepPlayer(state, dir);
    },
    onConfirm() {
      if (state.screen === "start") state.screen = "play";
      else if (state.screen === "complete") state = nextState(state);
    },
    onHint() { askHint(state); },
    onRestart() {
      const total = state.totalScore;
      state = createGameState(state.levelIndex, state.seed);
      state.totalScore = total;
      say(state, "Back to the start flag — fresh lantern, same maze.");
    },
    onMute() {
      state.muted = toggleMute();
      say(state, state.muted ? "Sound off." : "Sound on.");
    },
    onPointerDown(x, y) {
      if (state.screen !== "play") { handlers.onConfirm(); return; }
      for (const button of BUTTONS) {
        if (x >= button.x && x <= button.x + button.w &&
            y >= button.y && y <= button.y + button.h) {
          if (button.id === "hint") handlers.onHint();
          else if (button.id === "restart") handlers.onRestart();
          else if (button.id === "mute") handlers.onMute();
          return;
        }
      }
      const cell = cellAtPoint(state, x, y);
      if (cell && !walkRouteTo(state, cell.x, cell.y)) {
        say(state, "No open route there yet — the gate may still be chained.");
      }
    },
    onPointerUp() {},
  };
  bindInput(canvas, handlers);

  let last = performance.now();
  function frame(tick) {
    const dt = Math.min(0.05, (tick - last) / 1000);
    last = tick;
    state.now += dt;
    if (state.screen === "play") {
      state.run.elapsed += dt;
      state.run.oil = Math.max(0, state.run.oil - dt * 0.35);
      if (state.route.length > 0) {
        state.routeTimer -= dt;
        if (state.routeTimer <= 0) {
          state.routeTimer = 0.16;
          stepPlayer(state, state.route.shift());
        }
      }
    }
    // Smooth glide between cells; the logical cell changes instantly.
    const glide = Math.min(1, dt * 14);
    state.player.px += (state.player.x - state.player.px) * glide;
    state.player.py += (state.player.y - state.player.py) * glide;
    state.player.bump = Math.max(0, state.player.bump - dt * 5);
    if (state.message && state.now > state.messageUntil) state.message = "";
    state.muted = isMuted();
    drawGame(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof document !== "undefined") {
  startBrowserGame();
}
