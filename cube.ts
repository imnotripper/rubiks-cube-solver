// cube.ts — cubie model for the 3x3x3 cube, written from the Kociemba
// conventions: faces in the order U, R, F, D, L, B; corners URF, UFL, ULB,
// UBR, DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR, DF, DL, DB, FR, FL,
// BL, BR. A move is a face index (0..5) times 3 plus a power (0 = quarter
// clockwise, 1 = half turn, 2 = counter-clockwise quarter), 18 in all.
//
// A cube is four arrays: cp/co for the 8 corners, ep/eo for the 12 edges.
// Applying a face turn m to a cube c means: the cubie now sitting at slot
// `to` is the one that used to sit at slot m.cp[to], twisted by m.co[to]
// (and likewise for edges). That one convention drives everything below.

export const FACES = "URFDLB";
export const FACE_NAMES = ["U", "R", "F", "D", "L", "B"];

// Corner and edge colour names, in slot order. The first letter of each
// corner colour is its U/D face colour; the first letter of each edge
// colour is its U/D colour for the eight U/D edges and its F/B colour for
// the four middle-slice edges. That is what fixes orientation.
export const CORNER_COLORS = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
export const EDGE_COLORS = ["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"];

// Facelet index of a face letter + position 1..9 (row-major, face seen
// from outside, U on top for the side faces).
const fl = (face: string, n: number): number => 9 * FACES.indexOf(face) + (n - 1);

// Where each corner cubie shows its three stickers in the 54-facelet
// string. The first entry of each triple is the sticker on the U or D face.
export const CORNER_FACELETS: number[][] = [
  [fl("U", 9), fl("R", 1), fl("F", 3)],
  [fl("U", 7), fl("F", 1), fl("L", 3)],
  [fl("U", 1), fl("L", 1), fl("B", 3)],
  [fl("U", 3), fl("B", 1), fl("R", 3)],
  [fl("D", 3), fl("F", 9), fl("R", 7)],
  [fl("D", 1), fl("L", 9), fl("F", 7)],
  [fl("D", 7), fl("B", 9), fl("L", 7)],
  [fl("D", 9), fl("R", 9), fl("B", 7)],
];

// Where each edge cubie shows its two stickers. The first entry is the
// sticker on the U/D face (or the F/B face for the four slice edges).
export const EDGE_FACELETS: number[][] = [
  [fl("U", 6), fl("R", 2)],
  [fl("U", 8), fl("F", 2)],
  [fl("U", 4), fl("L", 2)],
  [fl("U", 2), fl("B", 2)],
  [fl("D", 6), fl("R", 8)],
  [fl("D", 2), fl("F", 8)],
  [fl("D", 4), fl("L", 8)],
  [fl("D", 8), fl("B", 8)],
  [fl("F", 6), fl("R", 4)],
  [fl("F", 4), fl("L", 6)],
  [fl("B", 6), fl("L", 4)],
  [fl("B", 4), fl("R", 6)],
];

export interface Cubie {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export function solvedCubie(): Cubie {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneCubie(c: Cubie): Cubie {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

export function isSolved(c: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

// ---------------------------------------------------------------------------
// The six basic quarter turns. Each entry says, for every slot, which slot
// the cubie now there came from, and how much it twisted on the way.
// Derived by tracking the four corners and four edges of one face as it
// turns clockwise seen from outside that face. U and D turns twist no
// corner and flip no edge; R, L, F, B turns twist corners and (F, B only)
// flip edges, per the standard orientation conventions above.
// ---------------------------------------------------------------------------
export interface FaceTurn {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export const BASIC_TURNS: FaceTurn[] = [
  // U: URF->UFL->ULB->UBR cycle on corners, UR->UF->UL->UB on edges.
  {
    cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // R: URF->DFR->DRB->UBR on corners; UR->FR->DR->BR on edges.
  {
    cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // F: URF->UFL->DLF->DFR on corners; UF->FL->DF->FR on edges.
  {
    cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  },
  // D: DFR->DLF->DBL->DRB on corners, DR->DF->DL->DB on edges.
  {
    cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // L: UFL->ULB->DBL->DLF on corners; UL->BL->DL->FL on edges.
  {
    cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // B: ULB->UBR->DRB->DBL on corners; UB->BR->DB->BL on edges.
  {
    cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
  },
];

// Apply one basic quarter turn of face `face` (0..5) in place.
export function applyFace(c: Cubie, face: number): void {
  const m = BASIC_TURNS[face];
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  for (let to = 0; to < 8; to++) {
    const from = m.cp[to];
    cp[to] = c.cp[from];
    co[to] = (c.co[from] + m.co[to]) % 3;
  }
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let to = 0; to < 12; to++) {
    const from = m.ep[to];
    ep[to] = c.ep[from];
    eo[to] = (c.eo[from] + m.eo[to]) % 2;
  }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
}

// Apply one of the 18 moves (face*3 + power) in place.
export function applyMove(c: Cubie, move: number): void {
  const face = (move / 3) | 0;
  const power = move % 3;
  for (let k = 0; k <= power; k++) applyFace(c, face);
}

export function applyMoves(c: Cubie, moves: number[]): void {
  for (const m of moves) applyMove(c, m);
}

// ---------------------------------------------------------------------------
// Notation: "U", "U2", "U'" ... in face order U R F D L B.
// ---------------------------------------------------------------------------
export const MOVE_NAMES: string[] = (() => {
  const out: string[] = [];
  for (const f of FACE_NAMES) for (const s of ["", "2", "'"]) out.push(f + s);
  return out;
})();

export function moveFace(move: number): number { return (move / 3) | 0; }
export function movePower(move: number): number { return move % 3; }

export function parseMoveToken(tok: string): number {
  if (tok.length < 1 || tok.length > 2) throw new Error("bad move token: " + tok);
  const face = FACES.indexOf(tok[0]);
  if (face < 0) throw new Error("bad move token: " + tok);
  if (tok.length === 1) return face * 3;
  if (tok[1] === "2") return face * 3 + 1;
  if (tok[1] === "'") return face * 3 + 2;
  throw new Error("bad move token: " + tok);
}

export function parseSequence(text: string): number[] {
  const toks = text.trim().split(/\s+/).filter((t) => t.length > 0);
  return toks.map(parseMoveToken);
}

export function invertMove(move: number): number {
  const face = moveFace(move);
  const power = movePower(move);
  // quarter -> counter-quarter, half stays half, counter -> quarter.
  return face * 3 + (power === 1 ? 1 : 2 - power);
}

export function invertSequence(moves: number[]): number[] {
  const out: number[] = [];
  for (let i = moves.length - 1; i >= 0; i--) out.push(invertMove(moves[i]));
  return out;
}

// Merge consecutive moves of the same face (e.g. U followed by U' cancels,
// U followed by U2 becomes U'). Returns a new list.
export function simplifyMoves(moves: number[]): number[] {
  const out: number[] = [];
  for (const m of moves) {
    const top = out.length - 1;
    if (top >= 0 && moveFace(out[top]) === moveFace(m)) {
      // Quarter turns add up mod 4; power p means p+1 quarter turns.
      const total = (movePower(out[top]) + 1 + (movePower(m) + 1)) % 4;
      out.pop();
      if (total !== 0) out.push(moveFace(m) * 3 + (total - 1));
    } else {
      out.push(m);
    }
  }
  return out;
}

export function movesToString(moves: number[]): string {
  return moves.map((m) => MOVE_NAMES[m]).join(" ");
}

// ---------------------------------------------------------------------------
// Facelet string <-> cubie state. The string is 54 letters, faces U R F D
// L B, nine facelets each, row-major as seen from outside the face.
// ---------------------------------------------------------------------------

// The cubie whose colours are exactly the given set, for corners.
function cornerFromColors(a: string, b: string, c: string): number {
  for (let j = 0; j < 8; j++) {
    const col = CORNER_COLORS[j];
    if (
      (col[0] === a || col[0] === b || col[0] === c) &&
      (col[1] === a || col[1] === b || col[1] === c) &&
      (col[2] === a || col[2] === b || col[2] === c)
    ) return j;
  }
  return -1;
}

function edgeFromColors(a: string, b: string): number {
  for (let j = 0; j < 12; j++) {
    const col = EDGE_COLORS[j];
    if ((col[0] === a && col[1] === b) || (col[0] === b && col[1] === a)) return j;
  }
  return -1;
}

// Parse a 54-letter facelet string into a cubie state. Returns null when
// the string names no reachable cube (wrong colours / bad orientation sums
// are the caller's problem to reject; here we only fail on bad letters).
export function fromFacelets(s: string): Cubie | null {
  const str = s.trim();
  if (str.length !== 54) return null;
  for (const ch of str) if (FACES.indexOf(ch) < 0) return null;
  const c = solvedCubie();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELETS[i];
    const a = str[f[0]], b = str[f[1]], d = str[f[2]];
    const cubie = cornerFromColors(a, b, d);
    if (cubie < 0) return null;
    c.cp[i] = cubie;
    // The U/D colour of the cubie sits at facelet (co); find which of the
    // three facelets carries a U or D letter.
    const ud = CORNER_COLORS[cubie][0];
    c.co[i] = a === ud ? 0 : b === ud ? 1 : 2;
  }
  for (let i = 0; i < 12; i++) {
    const f = EDGE_FACELETS[i];
    const a = str[f[0]], b = str[f[1]];
    const edge = edgeFromColors(a, b);
    if (edge < 0) return null;
    c.ep[i] = edge;
    // Orientation: 0 when the sticker on the reference face (U/D, or F/B
    // for slice edges) carries that face's colour, i.e. the edge's first
    // colour letter.
    c.eo[i] = a === EDGE_COLORS[edge][0] ? 0 : 1;
  }
  return c;
}

// Render a cubie state back to its 54-letter facelet string.
export function toFacelets(c: Cubie): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) {
      out[CORNER_FACELETS[i][(n + c.co[i]) % 3]] = CORNER_COLORS[c.cp[i]][n];
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) {
      out[EDGE_FACELETS[i][(n + c.eo[i]) % 2]] = EDGE_COLORS[c.ep[i]][n];
    }
  }
  return out.join("");
}

