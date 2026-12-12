# Lantern Maze Run

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Yalo-z/lantern-maze-run/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Yalo-z/lantern-maze-run/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Five night mazes, one lantern, and every wrong turn counted. You walk a
seeded stone maze by lantern light: golden keys unchain the green EXIT
gate, torches refill the oil that drains as you walk, purple teleport
runes swap you across the maze, and stars reward the dead ends worth
checking. The charted map on the right fills in as you explore, while the
timer, step count and backtrack count keep score of the run in the open.

Later mazes are bigger, ask for more keys, and start with less oil, so
the difficulty comes from longer routes and more forced detours — not
from darker corridors. Retracing your own trail counts as backtracks,
and a hint (the blue trail) costs 200 points, so a clean run is a real
achievement.

## How to play

- **Walk:** arrow keys / WASD (hold to keep walking), or click any cell
  to walk there along the shortest open route.
- **Goal:** collect every key, then reach the EXIT gate.
- **H** hint (-200) · **R** restart level · **M** mute · **Enter** advance.

## Run it

The game is static files with no build step and no network requests.
Serve the `game/` folder with any static HTTP server and open it in a
desktop browser, for example:

```sh
npx serve game
# or
python3 -m http.server --directory game 8080
```

Deterministic showcase states (the scenes in `screenshots/`):
`?shot=start`, `?shot=play`, `?shot=end`, each optionally with `&seed=N`.

`main.ts` is the make.fun hand-in program: it copies `game/` and
`screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` with the kit's `buildDossier`.

## Source layout

- `game/src/maze-generation.js` — seeded maze carving, braiding, placement
- `game/src/player-movement.js` — steps, pickups, portals, click-to-walk
- `game/src/fog-of-war-map.js` — explored cells and the charted minimap
- `game/src/timer-and-score.js` — levels, par times, scoring
- `game/src/rendering.js` — the whole canvas scene and HUD
- `game/src/input-controls.js` — keyboard and mouse
- `game/src/sound-effects.js` — synthesized WebAudio cues, no audio files
- `game/src/main.js` — game state, screens, showcase states, main loop
