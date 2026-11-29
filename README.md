[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/imnotripper/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/imnotripper/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

# Rubik's Cube Solver

A from-scratch Kociemba two-phase solver for the 3×3×3 cube, written in
pure TypeScript with zero dependencies. It answers a whole set of 10
scrambled cubes in one run, in about 9 seconds total — the competition
scores solution length alone, so the spare wall clock is spent entirely
on finding shorter solutions.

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
  Phase 2 is solved to optimality for each phase-1 ending.

On top of the base algorithm, three layers shorten the result:

- **Two frames.** The cube is solved both as given and as its inverse
  state (solving the inverse and inverting the answer gives an
  independent family of decompositions); the shorter frame wins.
- **Deep improvement sweeps.** After a fast incumbent is in hand, a
  fixed budget of 7,000,000 search nodes is spent on sweeps that
  enumerate every phase-1 depth up to 13 with no candidate cap,
  accepting only totals strictly shorter than the incumbent, down to a
  floor of 14 moves. The identity frame may use at most 60% of the
  budget before the inverse frame gets its turn.
- **Sequence reduction.** The winning sequence is shortened further by
  merging same-face moves across a commuting opposite face
  (R L R' collapses to L), iterated to a fixpoint, and verified by
  replaying it on the scrambled cube before it is returned.

All move and pruning tables are built at runtime (~1.3 s, once) —
nothing is shipped, so the whole repository is a few tens of kilobytes.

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

- Practice set (kit): score **654,622** vs the house two-phase 1.0.0
  baseline's **564,967**; all 10 instances answered, two runs
  byte-identical. (The first version of this entry scored 602,055.)
- 300 drawn scrambles of 16–18 moves (the competition's own generator
  shape): 300/300 solved and verified, average 19.1 moves, estimated
  score ≈ 697,000; average ~0.65 s per cube, worst ~1.7 s.
- 200 random 25-move scrambles: 200/200 solved and verified, average
  19.9 moves.
- A full 10-cube set, table build included, finishes in ~9 s of the
  60 s wall budget.
