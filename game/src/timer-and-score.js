// Levels, the run timer and scoring for Lantern Maze Run.
//
// Each level is bigger, asks for more keys before the exit will open, and
// gives the lantern less oil per step of solution — so later mazes are
// harder for a reason: longer routes, more forced detours, tighter light.
// A wrong turn costs twice: the steps themselves, and the backtrack count
// the score subtracts for retracing your own trail.

export const LEVELS = [
  { name: "Ember Lane", cols: 15, rows: 12, keys: 1, torches: 2, stars: 3, portals: false, loops: 4, oil: 100 },
  { name: "Hedge Hollow", cols: 18, rows: 14, keys: 2, torches: 3, stars: 4, portals: true, loops: 6, oil: 95 },
  { name: "The Sunken Court", cols: 21, rows: 16, keys: 2, torches: 3, stars: 5, portals: true, loops: 8, oil: 90 },
  { name: "Runewood Deep", cols: 24, rows: 18, keys: 3, torches: 4, stars: 6, portals: true, loops: 10, oil: 85 },
  { name: "The Last Lantern", cols: 27, rows: 20, keys: 3, torches: 4, stars: 7, portals: true, loops: 12, oil: 80 },
];

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(s / 60);
  const seconds = s % 60;
  return minutes + ":" + String(seconds).padStart(2, "0");
}

// Par is the honest solution walk plus the key detours, at a brisk pace.
export function parSeconds(maze, level) {
  return Math.round((maze.solutionLength + level.keys * 14) * 0.55) + 20;
}

// Score for a finished run. Stars and spare oil reward exploring well;
// every backtracked step and every hint is a real, visible cost.
export function computeScore(run, maze, level) {
  const par = parSeconds(maze, level);
  const timeBonus = Math.max(0, (par - run.elapsed) * 8);
  const stepBonus = Math.max(0, (maze.solutionLength * 2 - run.steps) * 2);
  const parts = {
    base: 1000 + level.keys * 250,
    timeBonus: Math.round(timeBonus),
    stepBonus: Math.round(stepBonus),
    stars: run.stars * 150,
    oilLeft: Math.round(run.oil) * 3,
    backtracks: -run.backtracks * 6,
    hints: -run.hints * 200,
  };
  const total = Math.max(
    50,
    Object.values(parts).reduce((sum, v) => sum + v, 0),
  );
  return { total, parts, par };
}

export function starRating(score, maze, level) {
  const par = parSeconds(maze, level);
  if (score.parts.hints === 0 && score.parts.backtracks > -60) return 3;
  if (score.total >= 1000 + level.keys * 250) return 2;
  return par > 0 ? 1 : 1;
}
