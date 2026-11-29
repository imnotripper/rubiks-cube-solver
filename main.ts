// main.ts — entry point for rubiks-cube-solver-01-run-20261129.
//
// Reads every instance under <input>/<id>/cube.txt (a 54-letter facelet
// string), solves each cube with the from-scratch Kociemba two-phase
// solver in solver.ts, and writes <output>/<id>/solution.txt with the
// moves, whitespace separated. The input/output roots come from
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR and default to /input /output.
//
// Determinism: the solver is bounded by search depth and by fixed node
// budgets only. It never reads the wall clock or any environment value as
// a source of variation in the solve path, so two runs on the same set
// write byte-identical outputs.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fromFacelets, movesToString } from "./cube.ts";
import { initTables, solve } from "./solver.ts";

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Build the move and pruning tables once, before any cube is solved, so
// the one-time table build never lands inside a per-cube budget.
initTables();

const ids = readdirSync(INPUT_DIR).sort();
for (const id of ids) {
  const facelets = readFileSync(join(INPUT_DIR, id, "cube.txt"), "utf8").trim();
  const cube = fromFacelets(facelets);
  // A cube that cannot be solved still gets an (empty, zero-scoring)
  // answer file, so one bad instance can never take down the other nine.
  let moves: number[] = [];
  if (cube !== null) {
    try {
      moves = solve(cube);
    } catch {
      moves = [];
    }
  }
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, "solution.txt"), movesToString(moves) + "\n");
}
