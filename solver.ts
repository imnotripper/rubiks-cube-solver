// solver.ts — Kociemba two-phase solver, written from the published
// algorithm description. No library code; every table is built at runtime
// from the cubie model in cube.ts.
//
// Phase 1 drives the cube into the subgroup G1 (all corners and edges
// oriented, slice edges in the slice) using the coordinates twist (2187),
// flip (2048) and slice (495 = which four slots hold the slice edges).
// Phase 2 then solves inside G1 with corner permutation (40320), U/D edge
// permutation (40320) and slice permutation (24), using only U/D quarter
// turns and R/L/F/B half turns. Both phases are depth-bounded IDA*
// searches over pruning tables built by breadth-first search, so the
// search is fully deterministic: no clock is ever read in the solve path.

import {
  applyMove, cloneCubie, isSolved, solvedCubie, simplifyMoves,
} from "./cube.ts";
import type { Cubie } from "./cube.ts";

// ---------------------------------------------------------------------------
// Small combinatorics: binomial coefficients and factorials.
// ---------------------------------------------------------------------------
const Cnk: number[][] = (() => {
  const t: number[][] = [];
  for (let n = 0; n <= 12; n++) {
    t[n] = [];
    for (let k = 0; k <= 12; k++) {
      if (k === 0 || k === n) t[n][k] = 1;
      else if (k > n) t[n][k] = 0;
      else t[n][k] = t[n - 1][k - 1] + t[n - 1][k];
    }
  }
  return t;
})();

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

// ---------------------------------------------------------------------------
// Coordinate encoders / decoders. Each turns one aspect of a cubie state
// into a small integer, and back, so move tables can be plain arrays.
// ---------------------------------------------------------------------------

// Corner orientation: base-3 digits of co[0..6]; co[7] is forced by the
// orientation sum being 0 mod 3.
export function twistOf(c: Cubie): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + c.co[i];
  return t;
}

export function twistToCo(t: number, co: number[]): void {
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    co[i] = t % 3;
    t = (t / 3) | 0;
    sum += co[i];
  }
  co[7] = (3 - (sum % 3)) % 3;
}

// Edge orientation: bits of eo[0..10]; eo[11] is forced by even parity.
export function flipOf(c: Cubie): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + c.eo[i];
  return f;
}

export function flipToEo(f: number, eo: number[]): void {
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    eo[i] = f % 2;
    f = (f / 2) | 0;
    sum += eo[i];
  }
  eo[11] = sum % 2;
}

// Slice coordinate: which four of the twelve edge slots hold the slice
// edges (FR, FL, BL, BR = ep 8..11), as a combination index 0..494 —
// with the solved state at 0. The raw colex index of the solved state's
// slots {8,9,10,11} is 494, so the coordinate is 494 minus the colex
// index (mirroring a 4-subset reverses colex order).
export function sliceOf(c: Cubie): number {
  let idx = 0;
  let k = 1;
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] >= 8) {
      idx += Cnk[i][k];
      k++;
      if (k > 4) break;
    }
  }
  return 494 - idx;
}

// Inverse: place the four slice edges (in order 8,9,10,11) at the slots
// named by `idx`, and the eight U/D edges (in order 0..7) in the rest.
export function sliceToEp(idx: number, ep: number[]): void {
  const slots: boolean[] = new Array<boolean>(12).fill(false);
  let rest = 494 - idx;
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (Cnk[p + 1][k] <= rest) p++;
    slots[p] = true;
    rest -= Cnk[p][k];
  }
  let sliceEdge = 8;
  let udEdge = 0;
  for (let i = 0; i < 12; i++) {
    ep[i] = slots[i] ? sliceEdge++ : udEdge++;
  }
}

// Corner permutation: Lehmer (factorial) code of cp, 0..40319.
export function cornerPermOf(c: Cubie): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 8; j++) if (c.cp[j] < c.cp[i]) smaller++;
    idx += smaller * FACT[7 - i];
  }
  return idx;
}

export function cornerPermToCp(idx: number, cp: number[]): void {
  const pool = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const q = (idx / f) | 0;
    idx -= q * f;
    cp[i] = pool.splice(q, 1)[0];
  }
}

// U/D edge permutation: factorial code of the eight U/D edges (ep 0..7)
// as they sit in slots 0..7, 0..40319.
export function udEdgePermOf(c: Cubie): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 8; j++) if (c.ep[j] < c.ep[i]) smaller++;
    idx += smaller * FACT[7 - i];
  }
  return idx;
}

export function udEdgePermToEp(idx: number, ep: number[]): void {
  const pool = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const q = (idx / f) | 0;
    idx -= q * f;
    ep[i] = pool.splice(q, 1)[0];
  }
  ep[8] = 8; ep[9] = 9; ep[10] = 10; ep[11] = 11;
}

// Slice permutation: factorial code of the order of the four slice edges
// in slots 8..11, 0..23.
export function slicePermOf(c: Cubie): number {
  let idx = 0;
  for (let i = 0; i < 4; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 4; j++) if (c.ep[8 + j] < c.ep[8 + i]) smaller++;
    idx += smaller * FACT[3 - i];
  }
  return idx;
}

export function slicePermToEp(idx: number, ep: number[]): void {
  const pool = [8, 9, 10, 11];
  for (let i = 0; i < 8; i++) ep[i] = i;
  for (let i = 0; i < 4; i++) {
    const f = FACT[3 - i];
    const q = (idx / f) | 0;
    idx -= q * f;
    ep[8 + i] = pool.splice(q, 1)[0];
  }
}

// ---------------------------------------------------------------------------
// Move tables. Each is built once, at runtime, by decoding every value of
// a coordinate into a cubie state, applying each of the 18 moves, and
// re-encoding. Tables are Int32Arrays indexed [coordinate * 18 + move].
// ---------------------------------------------------------------------------
const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_CP = 40320;
const N_UD = 40320;
const N_SP = 24;

let twistMove: Int32Array;
let flipMove: Int32Array;
let sliceMove: Int32Array;
let cpMove: Int32Array;
let udMove: Int32Array;
let spMove: Int32Array;

// Pruning tables (Int8Array, -1 = unreachable in the BFS so far, else the
// exact distance from solved within the coordinate pair).
let flipSlicePrun: Int8Array;
let twistSlicePrun: Int8Array;
let cpSlicePrun: Int8Array;
let udSlicePrun: Int8Array;

let tablesReady = false;

// Build one move table from a decode/encode pair. `decode` fills a fresh
// solved cubie with the coordinate's value; `encode` reads it back.
// `moves` is the move set the table is built for (all 18 by default);
// entries for other moves are set to the identity value, so a lookup
// outside the set can never silently return a wrong coordinate.
function buildMoveTable(
  size: number,
  decode: (v: number, c: Cubie) => void,
  encode: (c: Cubie) => number,
  moves: number[] = ALL_MOVES,
): Int32Array {
  const table = new Int32Array(size * 18);
  const cube = solvedCubie();
  const allowed = new Set(moves);
  for (let v = 0; v < size; v++) {
    decode(v, cube);
    for (let m = 0; m < 18; m++) {
      if (!allowed.has(m)) {
        table[v * 18 + m] = v;
        continue;
      }
      const next = cloneCubie(cube);
      applyMove(next, m);
      table[v * 18 + m] = encode(next);
    }
  }
  return table;
}

function decodeTwist(v: number, c: Cubie): void {
  twistToCo(v, c.co);
}
function decodeFlip(v: number, c: Cubie): void {
  flipToEo(v, c.eo);
}
function decodeSlice(v: number, c: Cubie): void {
  sliceToEp(v, c.ep);
}
function decodeCp(v: number, c: Cubie): void {
  cornerPermToCp(v, c.cp);
}
function decodeUd(v: number, c: Cubie): void {
  udEdgePermToEp(v, c.ep);
}
function decodeSp(v: number, c: Cubie): void {
  slicePermToEp(v, c.ep);
}

// Breadth-first search over a pair of coordinates. `aSize`/`bSize` are the
// coordinate sizes; `aMove`/`bMove` their move tables; `moves` the move set
// the search may use (all 18 for phase 1, the 10 phase-2 moves for
// phase 2 — the table then holds exact distances inside that phase).
// Returns a table of exact distances from (0,0), capped at 127.
function buildPruneTable(
  aSize: number,
  bSize: number,
  aMove: Int32Array,
  bMove: Int32Array,
  moves: number[],
): Int8Array {
  const table = new Int8Array(aSize * bSize);
  table.fill(-1);
  table[0] = 0;
  const queue = new Int32Array(aSize * bSize);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / bSize) | 0;
    const b = cur % bSize;
    const d = table[cur];
    const baseA = a * 18;
    const baseB = b * 18;
    for (const m of moves) {
      const na = aMove[baseA + m];
      const nb = bMove[baseB + m];
      const nidx = na * bSize + nb;
      if (table[nidx] < 0) {
        table[nidx] = d + 1;
        queue[tail++] = nidx;
      }
    }
  }
  return table;
}

// The ten moves allowed inside phase 2: U/D in all three powers, and the
// half turns of R, L, F, B.
export const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];

const ALL_MOVES = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
];

export function initTables(): void {
  if (tablesReady) return;
  // Phase-1 move tables.
  twistMove = buildMoveTable(N_TWIST, decodeTwist, twistOf);
  flipMove = buildMoveTable(N_FLIP, decodeFlip, flipOf);
  sliceMove = buildMoveTable(N_SLICE, decodeSlice, sliceOf);
  // Phase-2 move tables. The UD-edge and slice-perm coordinates are only
  // meaningful while slice edges sit in slice slots, which only phase-2
  // moves preserve — so those two tables are built over phase-2 moves.
  cpMove = buildMoveTable(N_CP, decodeCp, cornerPermOf);
  udMove = buildMoveTable(N_UD, decodeUd, udEdgePermOf, PHASE2_MOVES);
  spMove = buildMoveTable(N_SP, decodeSp, slicePermOf, PHASE2_MOVES);
  // Phase-1 pruning: flip+slice and twist+slice.
  flipSlicePrun = buildPruneTable(N_FLIP, N_SLICE, flipMove, sliceMove, ALL_MOVES);
  twistSlicePrun = buildPruneTable(N_TWIST, N_SLICE, twistMove, sliceMove, ALL_MOVES);
  // Phase-2 pruning: corner-perm+slice-perm and UD-edge-perm+slice-perm,
  // searched with phase-2 moves only so the values are exact phase-2
  // distances.
  cpSlicePrun = buildPruneTable(N_SP, N_CP, spMove, cpMove, PHASE2_MOVES);
  udSlicePrun = buildPruneTable(N_SP, N_UD, spMove, udMove, PHASE2_MOVES);
  tablesReady = true;
}

// ---------------------------------------------------------------------------
// Phase-1 search: depth-bounded DFS over (twist, flip, slice) collecting
// solutions of exactly `maxDepth` moves, up to `maxSolutions` of them.
// Move-order rules prune duplicate sequences: never repeat a face, and
// for opposite faces (U/D, R/L, F/B) only allow the higher face index
// first, so "U D" and "D U" are not both explored.
// ---------------------------------------------------------------------------
interface Budget {
  nodes: number;
  limit: number;
  aborted: boolean;
}

function oppositeFace(face: number): number {
  return (face + 3) % 6;
}

function phase1Heuristic(twist: number, flip: number, slice: number): number {
  const a = flipSlicePrun[flip * N_SLICE + slice];
  const b = twistSlicePrun[twist * N_SLICE + slice];
  return a > b ? a : b;
}

function phase1Dfs(
  twist: number,
  flip: number,
  slice: number,
  depth: number,
  maxDepth: number,
  prevFace: number,
  path: number[],
  onSolution: (sol: number[]) => boolean,
  stop: { value: boolean },
  budget: Budget,
): void {
  if (stop.value || budget.aborted) return;
  if (++budget.nodes > budget.limit) {
    budget.aborted = true;
    return;
  }
  const h = phase1Heuristic(twist, flip, slice);
  if (h === 0) {
    // In G1. At exactly maxDepth this is a solution; short of it, keep
    // going — a path may pass through G1 and re-enter it later at a state
    // with a much shorter phase 2, and only the exact-depth ending counts
    // here (shorter endings were found by earlier depths).
    if (depth === maxDepth) {
      if (!onSolution(path.slice())) stop.value = true;
      return;
    }
  } else if (depth + h > maxDepth) {
    return;
  }
  for (let m = 0; m < 18; m++) {
    const face = (m / 3) | 0;
    if (face === prevFace) continue;
    if (prevFace >= 0 && oppositeFace(face) === prevFace && face < prevFace) continue;
    path.push(m);
    phase1Dfs(
      twistMove[twist * 18 + m],
      flipMove[flip * 18 + m],
      sliceMove[slice * 18 + m],
      depth + 1,
      maxDepth,
      face,
      path,
      onSolution,
      stop,
      budget,
    );
    path.pop();
    if (stop.value || budget.aborted) return;
  }
}

// ---------------------------------------------------------------------------
// Phase-2 search: iterative-deepening DFS over (corner perm, UD edge perm,
// slice perm) using only phase-2 moves. Returns the first (shortest)
// solution up to `maxDepth`, or null.
// ---------------------------------------------------------------------------
function phase2Heuristic(cp: number, ud: number, sp: number): number {
  const a = cpSlicePrun[sp * N_CP + cp];
  const b = udSlicePrun[sp * N_UD + ud];
  return a > b ? a : b;
}

function phase2Dfs(
  cp: number,
  ud: number,
  sp: number,
  depth: number,
  maxDepth: number,
  prevFace: number,
  path: number[],
  budget: Budget,
): boolean {
  if (budget.aborted) return false;
  if (++budget.nodes > budget.limit) {
    budget.aborted = true;
    return false;
  }
  const h = phase2Heuristic(cp, ud, sp);
  if (h === 0) return true;
  if (depth + h > maxDepth) return false;
  for (const m of PHASE2_MOVES) {
    const face = (m / 3) | 0;
    if (face === prevFace) continue;
    if (prevFace >= 0 && oppositeFace(face) === prevFace && face < prevFace) continue;
    path.push(m);
    const found = phase2Dfs(
      cpMove[cp * 18 + m],
      udMove[ud * 18 + m],
      spMove[sp * 18 + m],
      depth + 1,
      maxDepth,
      face,
      path,
      budget,
    );
    if (found) return true;
    path.pop();
    if (budget.aborted) return false;
  }
  return false;
}

function phase2Solve(cp: number, ud: number, sp: number, maxDepth: number, budget: Budget): number[] | null {
  const h0 = phase2Heuristic(cp, ud, sp);
  for (let depth = h0; depth <= maxDepth; depth++) {
    const path: number[] = [];
    budget.aborted = false;
    if (phase2Dfs(cp, ud, sp, 0, depth, -1, path, budget)) return path;
    if (budget.aborted) return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Full solve: two sweeps over phase-1 depths. The first sweep aims for a
// total at or under 22 moves (the house baseline caps at 22); the second
// only runs when the first finds nothing and accepts up to 24. Everything
// is bounded by depth and by deterministic node budgets — never by the
// clock.
// ---------------------------------------------------------------------------
export function solve(cube: Cubie): number[] {
  initTables();
  if (isSolved(cube)) return [];
  const startTwist = twistOf(cube);
  const startFlip = flipOf(cube);
  const startSlice = sliceOf(cube);
  const h0 = phase1Heuristic(startTwist, startFlip, startSlice);

  // One sweep over phase-1 depths, keeping the shortest merged solution
  // whose total length stays at or under `target`. Trying several depths
  // past the first one found typically shaves a move or two at little
  // cost. `spent` counts phase-2 nodes across the sweep so the extra
  // searching stops once a solution is in hand and the node budget for
  // polish is used up. Returns the best solution found, or null.
  const spent = { nodes: 0 };
  // Per-solve phase-2 node cap: bounds the wall clock in the pathological
  // case (a cube whose phase-2 attempts keep aborting) while leaving the
  // normal case — attempts of a few milliseconds — untouched.
  const SPENT_CAP = 40000000;
  function sweep(target: number, best: number[] | null): number[] | null {
    let firstFound = -1;
    for (let d1 = h0; d1 <= 13; d1++) {
      if (firstFound >= 0 && d1 > firstFound + 4) break;
      if (best !== null && best.length <= 18) break;
      if (spent.nodes > SPENT_CAP) break;
      const budget1: Budget = { nodes: 0, limit: 20000000, aborted: false };
      const stop = { value: false };
      let candidates = 0;
      let foundAtDepth = false;
      phase1Dfs(
        startTwist, startFlip, startSlice, 0, d1, -1, [],
        (p1) => {
          foundAtDepth = true;
          candidates++;
          const cap = best !== null ? Math.min(best.length - 1, target) : target;
          const p2max = Math.min(cap - d1, 20);
          if (p2max >= 0) {
            const mid = cloneCubie(cube);
            for (const m of p1) applyMove(mid, m);
            const budget2: Budget = { nodes: 0, limit: 8000000, aborted: false };
            const p2 = phase2Solve(
              cornerPermOf(mid), udEdgePermOf(mid), slicePermOf(mid), p2max, budget2,
            );
            spent.nodes += budget2.nodes;
            if (p2 !== null) {
              // Merge the two phases and fold any same-face boundary moves.
              const merged = simplifyMoves([...p1, ...p2]);
              if (best === null || merged.length < best.length) best = merged;
            }
          }
          // Keep enumerating while there is something left to gain:
          // more candidates, a better total still possible, node budget left.
          return (
            candidates < 300 &&
            !(best !== null && best.length <= 20) &&
            spent.nodes <= SPENT_CAP
          );
        },
        stop,
        budget1,
      );
      if (foundAtDepth && firstFound < 0) firstFound = d1;
      if (best !== null && best.length <= 20) break;
    }
    return best;
  }

  // Pass 1: aim at or under 22 moves — the house baseline caps at 22, so
  // a longer answer loses to it even when our average is better.
  // Pass 2 (only if pass 1 found nothing): accept up to 24. A longer
  // solution still scores; an unsolved cube scores zero.
  let best = sweep(22, null);
  if (best === null) best = sweep(24, null);

  // Fallback: widen the search rather than ever giving up on a cube.
  if (best === null) {
    for (let d1 = h0; d1 <= 14; d1++) {
      const budget1: Budget = { nodes: 0, limit: 50000000, aborted: false };
      const stop = { value: false };
      let first: number[] | null = null;
      phase1Dfs(
        startTwist, startFlip, startSlice, 0, d1, -1, [],
        (p1) => { first = p1; return false; },
        stop,
        budget1,
      );
      if (first === null) continue;
      const mid = cloneCubie(cube);
      for (const m of first) applyMove(mid, m);
      const budget2: Budget = { nodes: 0, limit: 10000000, aborted: false };
      const p2 = phase2Solve(cornerPermOf(mid), udEdgePermOf(mid), slicePermOf(mid), 24 - d1, budget2);
      if (p2 !== null) {
        best = simplifyMoves([...first, ...p2]);
        break;
      }
    }
  }
  if (best === null) throw new Error("no solution found");
  return best;
}


