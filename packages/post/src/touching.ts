// SPDX-License-Identifier: GPL-3.0-or-later
// Do the copies of an array overlap? A doubled place would count twice in every integral, so all pairs of copies are tested
// (DevLog-087). Two copies differ by a sum of whole numbers of offsets; only differences that let the boxes meet are looked
// at, nearest first. Then cell against cell: two convex cells overlap when no edge (2D) or face normal and edge product (3D)
// separates them by more than rounding. Curved cells whose corners cannot tell are halved, both of a pair, until the bend of
// their pieces is below rounding or the work is spent; what is still open then is said in a note.
// Revolved bodies on parallel axes: at one height two cells are rings of radii [a1, a2] and [b1, b2] at the distance D of the
// axes; they overlap when a2 + b2 > D and the radii can differ by less than D.
import type { CellType, Mesh } from '@amp/spec/types';
import { NPC, nCells } from '@amp/physics/common/mesh';
import { FRESH } from '@amp/spec/fresh';
import { boxOf, spaceBox, type Image, type Space } from './space.ts';

/** pairs of cells looked at before the test gives up */
export const MAX_PAIRS = 4_000_000;

const FACES: Partial<Record<CellType, number[][]>> = {
  tet4: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]], hex8: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
  prism6: [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]],
};
FACES.tet10 = FACES.tet4!;
const EDGE_MID: Partial<Record<CellType, number[][]>> = { tri6: [[0, 1, 3], [1, 2, 4], [2, 0, 5]], tet10: [[0, 1, 4], [1, 2, 5], [0, 2, 6], [0, 3, 7], [1, 3, 8], [2, 3, 9]] };
const cornersOf = (t: CellType) => (t === 'tri6' ? 3 : t === 'tet10' ? 4 : NPC[t]);

/** Cells as convex shapes. */
interface Body { type: CellType; d: number; k: number; n: number; /** corners, d each */ P: Float64Array; /** all nodes of curved cells */ X: Float64Array | null; /** box of each cell with its bend */ lo: Float64Array; hi: Float64Array; /** farthest a point of the cell lies from the straight cell of its corners */ bend: Float64Array; faces: number[][] | null; edges: number[][]; box: { lo: number[]; hi: number[] } }
/** `X`: all nodes of n cells, one after the other. */
function shapes(t: CellType, d: number, n: number, X: Float64Array): Body {
  const k = cornersOf(t), np = NPC[t], P = np === k ? X : new Float64Array(n * k * d), lo = new Float64Array(n * d).fill(Infinity), hi = new Float64Array(n * d).fill(-Infinity), bend = new Float64Array(n), mids = EDGE_MID[t];
  const box = { lo: new Array<number>(d).fill(Infinity), hi: new Array<number>(d).fill(-Infinity) }, faces = d === 3 ? FACES[t] ?? null : null;
  if (d === 3 && !faces) throw new Error(`copies of ${t} cells are not tested for overlap`);
  for (let c = 0; c < n; c++) {
    const at = np * d * c;
    if (mids) for (let i = 0; i < k * d; i++) P[k * d * c + i] = X[at + i]!;
    let far = 0;
    for (const [a, b, m] of mids ?? []) { let s = 0; for (let e = 0; e < d; e++) s += (X[at + d * m! + e]! - (X[at + d * a! + e]! + X[at + d * b! + e]!) / 2) ** 2; far = Math.max(far, s); }
    // the sum of 4 La Lb over the edges is at most 4/3 in a triangle, 3/2 in a tetrahedron
    bend[c] = (d === 2 ? 4 / 3 : 1.5) * Math.sqrt(far);
    for (let q = 0; q < d; q++) {
      for (let a = 0; a < k; a++) { const v = X[at + d * a + q]!; if (v < lo[d * c + q]!) lo[d * c + q] = v; if (v > hi[d * c + q]!) hi[d * c + q] = v; }
      lo[d * c + q]! -= bend[c]!; hi[d * c + q]! += bend[c]!;
      if (lo[d * c + q]! < box.lo[q]!) box.lo[q] = lo[d * c + q]!;
      if (hi[d * c + q]! > box.hi[q]!) box.hi[q] = hi[d * c + q]!;
    }
  }
  const edges = faces ? [...new Set(faces.flatMap((F) => F.map((a, i) => [a, F[(i + 1) % F.length]!].sort((x, y) => x - y).join())))].map((s) => s.split(',').map(Number)) : [...Array(k).keys()].map((a) => [a, (a + 1) % k]);
  return { ...FRESH, type: t, d, k, n, P, X: mids ? X : null, lo, hi, bend, faces, edges, box };
}
/** Cells of one image. */
function body(mesh: Mesh, g: Pick<Image, 'R' | 't'>): Body {
  const d = mesh.dim, C = mesh.cells.conn, N = mesh.nodes, X = new Float64Array(C.length * d);
  for (let a = 0; a < C.length; a++) for (let q = 0; q < d; q++) { let v = g.t[q]!; for (let e = 0; e < d; e++) v += g.R[d * q + e]! * N[d * C[a]! + e]!; X[d * a + q] = v; }
  return shapes(mesh.cells.type, d, nCells(mesh), X);
}
/** The halves of a curved cell: which nodes of it are the corners of each. */
const PARTS: Partial<Record<CellType, number[][]>> = { tri6: [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]], tet10: [[0, 4, 6, 7], [4, 1, 5, 8], [6, 5, 2, 9], [7, 8, 9, 3], [4, 9, 5, 6], [4, 9, 6, 7], [4, 9, 7, 8], [4, 9, 8, 5]] };
const weights = new Map<CellType, Float64Array>();
/** Weights of the nodes of a cell at every node of its halves. */
function halving(t: CellType): Float64Array {
  let W = weights.get(t);
  if (W) return W;
  const E = EDGE_MID[t]!, k = cornersOf(t), np = NPC[t], L = Array.from({ length: np }, (_, a) => { const l = new Array<number>(k).fill(0), e = E.find((x) => x[2] === a); if (e) l[e[0]!] = l[e[1]!] = 0.5; else l[a] = 1; return l; });
  W = new Float64Array(PARTS[t]!.length * np * np);
  PARTS[t]!.forEach((v, p) => {
    for (let a = 0; a < np; a++) {
      const e = E.find((x) => x[2] === a), l = e ? L[v[e[0]!]!]!.map((x, i) => (x + L[v[e[1]!]!]![i]!) / 2) : L[v[a]!]!, o = np * (np * p + a);
      for (let b = 0; b < k; b++) W![o + b] = l[b]! * (2 * l[b]! - 1);
      for (const [x, y, m] of E) W![o + m!] = 4 * l[x!]! * l[y!]!;
    }
  });
  weights.set(t, W);
  return W;
}
function split(B: Body, c: number): Body {
  const np = NPC[B.type], W = halving(B.type), n = PARTS[B.type]!.length, X = new Float64Array(n * np * B.d);
  for (let a = 0; a < n * np; a++) for (let b = 0; b < np; b++) { const w = W[np * a + b]!; if (w) for (let q = 0; q < B.d; q++) X[B.d * a + q]! += w * B.X![B.d * (np * c + b) + q]!; }
  return shapes(B.type, B.d, n, X);
}

/** Smallest overlap of the corners of two cells over all directions that could separate them (negative: the gap); `s` moves the second. */
function depth(A: Body, a: number, B: Body, b: number, s: readonly number[], enough: number): number {
  const { d, k } = A, K = d * k;
  let best = Infinity;
  const along = (x: number, y: number, z: number): boolean => {
    const l = Math.hypot(x, y, z);
    if (!(l > 0)) return false;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < k; i++) {
      const p = K * a + d * i, q = K * b + d * i, u = (x * A.P[p]! + y * A.P[p + 1]! + (d === 3 ? z * A.P[p + 2]! : 0)) / l, v = (x * (B.P[q]! + s[0]!) + y * (B.P[q + 1]! + s[1]!) + (d === 3 ? z * (B.P[q + 2]! + s[2]!) : 0)) / l;
      if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v;
    }
    best = Math.min(best, a1 - b0, b1 - a0);
    return best <= enough;
  };
  const edge = (X: Body, c: number, e: readonly number[]) => [0, 1, 2].map((q) => (q < d ? X.P[K * c + d * e[1]! + q]! - X.P[K * c + d * e[0]! + q]! : 0));
  if (d === 2) { for (const [X, c] of [[A, a], [B, b]] as const) for (const e of X.edges) { const u = edge(X, c, e); if (along(-u[1]!, u[0]!, 0)) return best; } return best; }
  for (const [X, c] of [[A, a], [B, b]] as const) for (const F of X.faces!) { const u = edge(X, c, [F[0]!, F[1]!]), v = edge(X, c, [F[0]!, F[2]!]); if (along(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!)) return best; }
  const E = A.edges.map((e) => edge(A, a, e)), G = B.edges.map((e) => edge(B, b, e));
  for (const u of E) for (const v of G) {
    const x = u[1]! * v[2]! - u[2]! * v[1]!, y = u[2]! * v[0]! - u[0]! * v[2]!, z = u[0]! * v[1]! - u[1]! * v[0]!;
    // parallel edges give no direction
    if (Math.hypot(x, y, z) > 1e-9 * Math.hypot(...u) * Math.hypot(...v) && along(x, y, z)) return best;
  }
  return best;
}

interface Budget { pairs: number; /** left open: the largest size of what could lie in two copies */ open: number }
/** Pairs of pieces kept at a time while curved cells are halved, and the halvings */
const MOST_OPEN = 20_000, HALVINGS = 12;
type Pair = [Body, number, Body, number];
/**
 * Do any of these cells overlap by more than `tol`? `judge`: the overlap of two straight cells, or -Infinity when they lie
 * apart also with their bends. A pair that its bends leave open is halved.
 */
function decide(pairs: Pair[], judge: (p: Pair, enough: number) => number, tol: number, budget: Budget): boolean {
  let left: Pair[] = [];
  const look = (p: Pair): boolean => {
    const b = p[0].bend[p[1]]! + p[2].bend[p[3]]!, v = judge(p, tol - b);
    if (v > tol + b) return true;
    // with bends below rounding nothing is left to ask
    if (v > tol - b && b > tol) left.push(p);
    return false;
  };
  for (const p of pairs) if (look(p)) return true;
  for (let l = 0; left.length && l < HALVINGS && left.length <= MOST_OPEN; l++) {
    const now = left;
    left = [];
    for (const [A, a, B, b] of now) {
      const X = A.bend[a]! > tol / 4 ? split(A, a) : null, Y = B.bend[b]! > tol / 4 ? split(B, b) : null;
      for (let i = 0; i < (X?.n ?? 1); i++) for (let j = 0; j < (Y?.n ?? 1); j++) if (look([X ?? A, X ? i : a, Y ?? B, Y ? j : b])) return true;
      if (left.length > 4 * MOST_OPEN) break;
    }
  }
  for (const [A, a, B, b] of left) budget.open = Math.max(budget.open, A.bend[a]! + B.bend[b]!);
  return false;
}
const spend = (b: Budget) => { if (++b.pairs > MAX_PAIRS) throw new Error('the copies lie so close that they could not be tested for overlap: fewer copies, larger offsets or a coarser mesh'); };

/** Two sets of cells overlap somewhere by more than `tol`, the second moved by s. */
function meet(A: Body, B: Body, s: readonly number[], tol: number, budget: Budget): boolean {
  const { d } = A, lo = new Array<number>(d), hi = new Array<number>(d);
  for (let q = 0; q < d; q++) { lo[q] = Math.max(A.box.lo[q]!, B.box.lo[q]! + s[q]!); hi[q] = Math.min(A.box.hi[q]!, B.box.hi[q]! + s[q]!); if (hi[q]! - lo[q]! <= tol) return false; }
  const inside = (X: Body, at: readonly number[]) => { const out: number[] = []; for (let c = 0; c < X.n; c++) { let ok = true; for (let q = 0; q < d && ok; q++) ok = X.lo[d * c + q]! + at[q]! < hi[q]! && X.hi[d * c + q]! + at[q]! > lo[q]!; if (ok) out.push(c); } return out; };
  const ca = inside(A, new Array<number>(d).fill(0)), cb = inside(B, s);
  if (!ca.length || !cb.length) return false;
  // a grid as wide as the cells; each cell is entered in every box it touches
  const w = new Array<number>(d).fill(0);
  for (const c of ca) for (let q = 0; q < d; q++) w[q]! += (A.hi[d * c + q]! - A.lo[d * c + q]!) / ca.length;
  const m = w.map((x, q) => Math.max(1, Math.min(d === 2 ? 1000 : 100, Math.ceil((hi[q]! - lo[q]!) / (x || 1))))), grid = new Map<number, number[]>();
  const each = (X: Body, c: number, at: readonly number[], f: (key: number) => boolean): boolean => {
    const r = [0, 1, 2].map((q) => (q < d ? [X.lo[d * c + q]! + at[q]!, X.hi[d * c + q]! + at[q]!].map((v) => Math.max(0, Math.min(m[q]! - 1, Math.floor(((v - lo[q]!) / (hi[q]! - lo[q]!)) * m[q]!)))) : [0, 0]));
    for (let z = r[2]![0]!; z <= r[2]![1]!; z++) for (let y = r[1]![0]!; y <= r[1]![1]!; y++) for (let x = r[0]![0]!; x <= r[0]![1]!; x++) if (f(x + m[0]! * (y + (m[1] ?? 1) * z))) return true;
    return false;
  };
  for (const c of ca) each(A, c, [0, 0, 0], (key) => { const g = grid.get(key); if (g) g.push(c); else grid.set(key, [c]); return false; });
  const judge = ([X, a, Y, b]: Pair, enough: number): number => {
    for (let q = 0; q < d; q++) if (Math.min(X.hi[d * a + q]!, Y.hi[d * b + q]! + s[q]!) - Math.max(X.lo[d * a + q]!, Y.lo[d * b + q]! + s[q]!) <= tol) return -Infinity;
    return depth(X, a, Y, b, s, enough);
  };
  const curved: Pair[] = [];
  for (const c of cb) {
    const done = new Set<number>();
    if (each(B, c, s, (key) => (grid.get(key) ?? []).some((a) => {
      if (done.has(a)) return false;
      done.add(a); spend(budget);
      if (A.bend[a]! + B.bend[c]! <= tol / 4) return judge([A, a, B, c], tol) > tol;
      curved.push([A, a, B, c]);
      return false;
    }))) return true;
  }
  return decide(curved, judge, tol, budget);
}

/** Smallest and largest radius of a cell of a section at height z. */
function radii(X: Body, c: number, z: number): [number, number] {
  let a = Infinity, b = -Infinity;
  for (let i = 0; i < X.k; i++) {
    const p = 2 * (X.k * c + i), q = 2 * (X.k * c + ((i + 1) % X.k)), z0 = X.P[p + 1]!, z1 = X.P[q + 1]!;
    if ((z0 < z && z1 < z) || (z0 > z && z1 > z)) continue;
    for (const r of z0 === z1 ? [X.P[p]!, X.P[q]!] : [X.P[p]! + ((z - z0) / (z1 - z0)) * (X.P[q]! - X.P[p]!)]) { if (r < a) a = r; if (r > b) b = r; }
  }
  return [a, b];
}
/** Two revolved sections on parallel axes at the distance D overlap. */
function ringsMeet(A: Body, B: Body, dz: number, D: number, tol: number, budget: Budget): boolean {
  const z0 = Math.max(A.box.lo[1]!, B.box.lo[1]! + dz), z1 = Math.min(A.box.hi[1]!, B.box.hi[1]! + dz), rA = A.box.hi[0]!, rB = B.box.hi[0]!;
  if (z1 - z0 <= tol || rA + rB <= D + tol) return false;
  const pick = (X: Body, at: number, other: number) => { const out: number[] = []; for (let c = 0; c < X.n; c++) if (X.hi[2 * c]! + other > D && X.lo[2 * c + 1]! + at < z1 && X.hi[2 * c + 1]! + at > z0) out.push(c); return out.sort((p, q) => X.lo[2 * p + 1]! - X.lo[2 * q + 1]!); };
  const ca = pick(A, 0, rB), cb = pick(B, dz, rA);
  /** overlap of the rings of two cells: along the radius at the best height, or their common height when that is less */
  const judge = ([X, a, Y, b]: Pair): number => {
    const [r0, r1, s0, s1] = [X.lo[2 * a]!, X.hi[2 * a]!, Y.lo[2 * b]!, Y.hi[2 * b]!], u0 = Math.max(X.lo[2 * a + 1]!, Y.lo[2 * b + 1]! + dz), v0 = Math.min(X.hi[2 * a + 1]!, Y.hi[2 * b + 1]! + dz);
    if (v0 - u0 <= tol || r1 + s1 - D <= tol || D - Math.max(0, r0 - s1, s0 - r1) <= tol) return -Infinity;
    // between the corners alone, without the bends
    let u = Math.max(X.lo[2 * a + 1]! + X.bend[a]!, Y.lo[2 * b + 1]! + Y.bend[b]! + dz), v = Math.min(X.hi[2 * a + 1]! - X.bend[a]!, Y.hi[2 * b + 1]! - Y.bend[b]! + dz);
    // side by side, or one just above the other: the bends may still close the gap
    if (v - u <= tol) return 0;
    const bend = X.bend[a]! + Y.bend[b]!, tall = v - u, t = tol + bend;
    // concave in z: narrowed down to its largest value
    const h = (z: number) => { const [a1, a2] = radii(X, a, z), [b1, b2] = radii(Y, b, z - dz); return Math.min(tall, a2 + b2 - D, D - Math.max(0, a1 - b2, b1 - a2)); };
    let best = -Infinity;
    for (let i = 0; i < 40 && v - u > 1e-3 * t && best <= t; i++) { const p = u + (v - u) / 3, q = v - (v - u) / 3, x = h(p), y = h(q); best = Math.max(best, x, y); if (x < y) u = p; else v = q; }
    // apart along the radius says nothing about a neighbour height reached by a bend
    return bend > tol / 4 ? Math.max(best, 0) : best;
  };
  const curved: Pair[] = [];
  for (const a of ca) for (const b of cb) {
    if (B.lo[2 * b + 1]! + dz >= A.hi[2 * a + 1]!) break;
    if (A.hi[2 * a]! + B.hi[2 * b]! - D <= tol || B.hi[2 * b + 1]! + dz <= A.lo[2 * a + 1]!) continue;
    spend(budget);
    if (A.bend[a]! + B.bend[b]! > tol / 4) curved.push([A, a, B, b]);
    else if (judge([A, a, B, b]) > tol) return true;
  }
  return decide(curved, judge, tol, budget);
}

/** Reason why the copies of `sp` at whole numbers of the offsets D overlap; '' when none do. `sp`: the body that is repeated. `notes`: gets a sentence where touching and overlapping could not be told apart. */
export function overlapReason(sp: Space, D: readonly (readonly number[])[], counts: readonly number[], notes: string[] = []): string {
  const d = sp.dim, box = spaceBox(sp), size = boxOf(sp.mesh).size, tol = 1e-6 * size, wide = box.hi.map((h, q) => h - box.lo[q]!), cand: Array<{ n: number[]; s: number[]; l: number }> = [];
  // differences of two copies, one of each opposite pair
  const walk = (i: number, n: number[], s: number[], sign: boolean): boolean => {
    if (i === D.length) {
      if (!sign || s.some((x, q) => Math.abs(x) >= wide[q]! - tol)) return true;
      const l = Math.hypot(...s);
      cand.push({ ...FRESH, n, s, l });
      // one hit at the same place is enough
      return l > tol;
    }
    for (let k = sign ? 1 - counts[i]! : 0; k < counts[i]!; k++) if (!walk(i + 1, [...n, k], s.map((x, q) => x + k * D[i]![q]!), sign || k > 0)) return false;
    return true;
  };
  walk(0, [], new Array<number>(d).fill(0), false);
  if (!cand.length) return '';
  cand.sort((a, b) => a.l - b.l);
  const say = (c: { n: number[] }) => { const k = c.n.findIndex((x) => x !== 0), one = c.n.filter((x) => x !== 0).length === 1 && Math.abs(c.n[k]!) === 1; return one ? `the copies overlap: the offset of direction ${k + 1} is shorter than the body` : `copies overlap: the one ${c.n.map((x, i) => `${x} x direction ${i + 1}`).filter((_, i) => c.n[i] !== 0).join(' and ')} away lies partly in the same place`; };
  if (cand[0]!.l <= tol) return `two copies stand at the same place: the offsets of the array are not independent (${cand[0]!.n.map((x, i) => `${x} x direction ${i + 1}`).join(' and ')} is no move)`;
  const told = () => { if (budget.open) notes.push(`the copies touch along curved sides: on this mesh an overlap of up to ${Number((1e6 * budget.open).toPrecision(2))} um cannot be told from touching, and would count twice`); return ''; };
  const budget: Budget = { pairs: 0, open: 0 }, made = new Map<number, Body>();
  if (!sp.revolve) {
    const of = (i: number) => { let b = made.get(i); if (!b) { b = body(sp.mesh, sp.inner[i]!); made.set(i, b); } return b; };
    for (const c of cand) for (let a = 0; a < sp.inner.length; a++) for (let b = 0; b < sp.inner.length; b++) if (meet(of(a), of(b), c.s, tol, budget)) return say(c);
    return told();
  }
  // the axis of each outer image: upright or turned over, at (x, y), from the height t on
  const G = sp.outer.map((g) => ({ up: g.R[8]!, x: g.t[0]!, y: g.t[1]!, z: g.t[2]!, turn: g.R }));
  if (G.some((g) => Math.abs(Math.abs(g.up) - 1) > 1e-9)) return 'the axis of the body is turned by a slanted mirror plane, so its copies cannot be tested for overlap: larger offsets';
  const of = (i: number, up: number) => { const key = 2 * i + (up > 0 ? 1 : 0); let b = made.get(key); if (!b) { const g = sp.inner[i]!, s = Math.sign(up); b = body(sp.mesh, { R: [g.R[0]!, g.R[1]!, s * g.R[2]!, s * g.R[3]!], t: [g.t[0]!, s * g.t[1]!] }); made.set(key, b); } return b; };
  const part = sp.revolve.sweep < 2 * Math.PI - 1e-12;
  for (const c of cand) for (const A of G) for (const B of G) {
    const far = Math.hypot(B.x + c.s[0]! - A.x, B.y + c.s[1]! - A.y), dz = B.z + c.s[2]! - A.z;
    // on one axis two parts of a turn that are mirrored in a plane through the axis lie beside each other
    if (part && far <= tol && A.turn.some((x, q) => q % 3 < 2 && q < 6 && Math.abs(x - B.turn[q]!) > 1e-9)) continue;
    for (let a = 0; a < sp.inner.length; a++) for (let b = 0; b < sp.inner.length; b++) {
      const X = of(a, A.up), Y = of(b, B.up);
      // heights are counted from the foot of the first
      if (far <= tol ? meet(X, Y, [0, dz], tol, budget) : ringsMeet(X, Y, dz, far, tol, budget)) return part && far > tol ? 'copies of a part of a turn can stand beside each other only where their full turns would not overlap: larger offsets' : say(c);
    }
  }
  return told();
}
