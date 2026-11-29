[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/imnotripper/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/imnotripper/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

# Rubik's Cube Solver

A from-scratch Kociemba two-phase solver for the 3×3×3 cube, written in
pure TypeScript with zero dependencies. It answers a whole set of 10
scrambled cubes in one run, in about 2 seconds total.

## How it works

The solver works in the cubie model (corner/edge permutation +
orientation) and runs Herbert Kociemba's two-phase algorithm:

- **Phase 1** drives the cube into the subgroup G1 (all corners and edges
  oriented, slice edges in the slice) using the coordinates twist (2187),
  flip (2048) and slice (495), with exact-distance pruning tables built
  by breadth-first search.
- **Phase 2** solves inside G1 using only U/D quarter turns and R/L/F/B
  half turns, over corner permutation (40320), U/D edge permutation
  (40320) and slice permutation (24), again with BFS pruning tables.

Both phases are depth-bounded IDA* searches: the search streams up to
300 phase-1 candidates per depth and keeps the shortest merged solution,
aiming first for 22 moves or fewer (the house baseline caps at 22). All
move and pruning tables are built at runtime (~1.2 s, once) — nothing is
shipped, so the whole repository is a few tens of kilobytes.

The search is bounded by depth and by fixed node budgets only. It never
reads the wall clock, so two runs on the same set write byte-identical
outputs.

## How to run

Requires Node 22 or later (type stripping is built in; no install step):

```sh
node main.ts
```

It reads `/input/<id>/cube.txt` (a 54-letter facelet string, Kociemba
order U R F D L B) for each instance and writes
`/output/<id>/solution.txt` (moves whitespace-separated). For local
testing the roots can be overridden:

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `main.ts` — entry point: reads the set, solves each cube, writes answers.
- `cube.ts` — cubie model, the six face turns, facelet conversion, notation.
- `solver.ts` — coordinate encoders, runtime move/pruning tables, the
  two-phase IDA* search.

## Measured performance

- 120 random 25-move scrambles: 120/120 solved and verified, average
  20.6 moves (max 22), average ~100 ms per cube (max ~300 ms).
- Practice set (kit): score **602,055** vs the house two-phase 1.0.0
  baseline's **564,967**; all 10 instances answered, two runs
  byte-identical.
