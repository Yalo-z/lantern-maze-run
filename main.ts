// Lantern Maze Run — hand-in program.
// Copies game/ and screenshots/ beside this file into the output directory
// (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it) and writes
// dossier.json with the kit's buildDossier. Node standard library only.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const gameDir = join(here, "game");
const screenshotsDir = join(here, "screenshots");

mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, "game"), { recursive: true });
cpSync(screenshotsDir, join(outDir, "screenshots"), { recursive: true });

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(here, caps);
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log("Lantern Maze Run handed in: game/, screenshots/, dossier.json ->", outDir);
