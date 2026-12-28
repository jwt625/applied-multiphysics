// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic (Bloch / Floquet) unit cells in 2D (DevLog-050 s.1.3): split the boundaries of one periodic condition into
// its two opposite sides, find the lattice translation from side A to side B, and pair the mesh nodes of the two sides.
// The sides must be straight and parallel; side A is the one with the smaller offset along the common normal, the
// normal being oriented along +x (or +y when the sides are horizontal). The translation d maps side A onto side B,
// including a tangential shift (parallelogram cells). Deterministic: no randomness, ties broken by coordinates.

import type { Mesh } from '@amp/geom';
import { FRESH } from '@amp/spec/fresh';

export interface PeriodicSides {
  /** unit normal of the sides (+x, or +y for horizontal sides) and unit tangent t = (-n_y, n_x) */
  n: [number, number];
  t: [number, number];
  /** offsets n . x of side A (smaller) and side B */
  offA: number;
  offB: number;
  /** lattice translation from side A to side B (m) */
  d: [number, number];
  /** per input segment: 0 = side A, 1 = side B */
  side: Uint8Array;
  /** absolute tolerance used (m) */
  tol: number;
  /** sides turned against each other (turnedSides); n, t, offA, offB and d are then those of side A, and zero */
  turn?: SideTurn;
}

/** Sides that a turn about `centre` maps onto each other: side B = side A turned counter-clockwise by 2 pi / sectors. */
export interface SideTurn {
  centre: [number, number];
  sectors: number;
  /** cosine and sine of the angle */
  cos: number; sin: number;
  /** unit vectors from the centre along side A and side B */
  a: [number, number];
  b: [number, number];
}

const fmt = (v: number) => Number(v.toPrecision(6));
const pt = (x: number, y: number) => `(${fmt(x)}, ${fmt(y)}) m`;

/**
 * Split straight segments (x0, y0, x1, y1 per segment) into two parallel sides and compute the translation between
 * them. `what` names the condition in error messages. Throws when the segments are not two straight, parallel,
 * equally long sides.
 */
export function periodicSides(segs: ArrayLike<number>, what: string, tolRel = 1e-9): PeriodicSides {
  const ns = Math.floor(segs.length / 4);
  if (ns < 2) throw new Error(`${what}: a periodic condition needs boundaries on two opposite sides (got ${ns} segment${ns === 1 ? '' : 's'})`);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let s = 0; s < ns; s++) for (const o of [0, 2]) {
    const x = segs[4 * s + o]!, y = segs[4 * s + o + 1]!;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const L = Math.hypot(x1 - x0, y1 - y0);
  const tol = tolRel * L;
  // direction from the longest segment (deterministic: first one on ties)
  let best = -1, bl = 0;
  for (let s = 0; s < ns; s++) {
    const l = Math.hypot(segs[4 * s + 2]! - segs[4 * s]!, segs[4 * s + 3]! - segs[4 * s + 1]!);
    if (l > bl * (1 + 1e-12)) { bl = l; best = s; }
  }
  if (!(bl > tol)) throw new Error(`${what}: the selected boundaries have zero length`);
  let tx = (segs[4 * best + 2]! - segs[4 * best]!) / bl, ty = (segs[4 * best + 3]! - segs[4 * best + 1]!) / bl;
  let nx = -ty, ny = tx;
  if (nx < -1e-12 || (Math.abs(nx) <= 1e-12 && ny < 0)) { nx = -nx; ny = -ny; }
  tx = -ny; ty = nx;
  const off = new Float64Array(ns);
  for (let s = 0; s < ns; s++) {
    const ax = segs[4 * s]!, ay = segs[4 * s + 1]!, bx = segs[4 * s + 2]!, by = segs[4 * s + 3]!;
    const oa = nx * ax + ny * ay, ob = nx * bx + ny * by;
    if (Math.abs(oa - ob) > tol) throw new Error(`${what}: the boundary piece from ${pt(ax, ay)} to ${pt(bx, by)} is not parallel to the others; a periodic condition needs two straight, parallel sides`);
    off[s] = 0.5 * (oa + ob);
  }
  const vals = Array.from(off).sort((a, b) => a - b);
  const groups: number[] = [vals[0]!];
  for (const v of vals) if (v - groups[groups.length - 1]! > tol) groups.push(v);
  if (groups.length !== 2) throw new Error(`${what}: the selected boundaries lie on ${groups.length} parallel line${groups.length === 1 ? '' : 's'}; select the two opposite sides of the cell (both sides in one periodic condition)`);
  const offA = groups[0]!, offB = groups[1]!;
  const side = new Uint8Array(ns);
  let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
  for (let s = 0; s < ns; s++) {
    side[s] = Math.abs(off[s]! - offA) <= Math.abs(off[s]! - offB) ? 0 : 1;
    for (const o of [0, 2]) {
      const v = tx * segs[4 * s + o]! + ty * segs[4 * s + o + 1]!;
      if (side[s] === 0) { aMin = Math.min(aMin, v); aMax = Math.max(aMax, v); } else { bMin = Math.min(bMin, v); bMax = Math.max(bMax, v); }
    }
  }
  if (Math.abs((aMax - aMin) - (bMax - bMin)) > tol) throw new Error(`${what}: the two sides have different lengths (${fmt(aMax - aMin)} m and ${fmt(bMax - bMin)} m); periodic sides must be translates of each other`);
  const dn = offB - offA, dt = bMin - aMin;
  return { ...FRESH, n: [nx, ny], t: [tx, ty], offA, offB, d: [dn * nx + dt * tx, dn * ny + dt * ty], side, tol };
}

/**
 * Split straight segments (as in periodicSides) into two sides that a turn maps onto each other. Each side lies on one
 * ray from the common centre; the angle must be a full turn divided by a whole number. Pieces that all lie on one line are
 * the two sides of a half turn about the middle of that line.
 */
export function turnedSides(segs: ArrayLike<number>, what: string, tolRel = 1e-9): PeriodicSides {
  const ns = Math.floor(segs.length / 4), need = 'with an azimuthal number m a periodic condition needs two straight sides that a turn about one point (3D: about an axis along z) maps onto each other';
  if (ns < 2) throw new Error(`${what}: ${need} (got ${ns} segment${ns === 1 ? '' : 's'})`);
  const P = Array.from({ length: ns }, (_, s) => [segs[4 * s]!, segs[4 * s + 1]!, segs[4 * s + 2]!, segs[4 * s + 3]!] as [number, number, number, number]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of P) { x0 = Math.min(x0, p[0], p[2]); x1 = Math.max(x1, p[0], p[2]); y0 = Math.min(y0, p[1], p[3]); y1 = Math.max(y1, p[1], p[3]); }
  const tol = tolRel * Math.hypot(x1 - x0, y1 - y0);
  // the two lines, each from its longest piece
  const line = (from: number[]) => { let best = from[0]!, bl = -1; for (const s of from) { const p = P[s]!, l = Math.hypot(p[2] - p[0], p[3] - p[1]); if (l > bl * (1 + 1e-12)) { bl = l; best = s; } } const p = P[best]!; return { p, u: [(p[2] - p[0]) / bl, (p[3] - p[1]) / bl] as [number, number] }; };
  const off = (l: { p: number[]; u: [number, number] }, x: number, y: number) => Math.abs(l.u[0] * (y - l.p[1]!) - l.u[1] * (x - l.p[0]!));
  const all = P.map((_, i) => i), l1 = line(all), rest = all.filter((s) => Math.max(off(l1, P[s]![0], P[s]![1]), off(l1, P[s]![2], P[s]![3])) > tol);
  if (!rest.length) {
    const u = l1.u, at = (x: number, y: number) => u[0] * (x - l1.p[0]!) + u[1] * (y - l1.p[1]!), r = P.map((p) => [at(p[0], p[1]), at(p[2], p[3])] as const), lo = Math.min(...r.flat()), hi = Math.max(...r.flat()), mid = (lo + hi) / 2;
    const c: [number, number] = [l1.p[0]! + mid * u[0], l1.p[1]! + mid * u[1]];
    for (const d of [0, 1] as const) if (Math.abs(c[d]) <= tol) c[d] = 0;
    if (r.some(([a, b]) => Math.min(a, b) < mid - tol && Math.max(a, b) > mid + tol)) throw new Error(`${what}: ${need}; the selected boundaries lie on one line, which stands for a half turn about its middle at ${pt(c[0], c[1])}. Put a corner of the drawing there`);
    const side = Uint8Array.from(r, ([a, b]) => (a + b > 2 * mid ? 0 : 1));
    return { ...FRESH, n: [-u[1], u[0]], t: u, offA: 0, offB: 0, d: [0, 0], side, tol, turn: { ...FRESH, centre: c, sectors: 2, cos: -1, sin: 0, a: u, b: [-u[0], -u[1]] } };
  }
  const l2 = line(rest), odd = rest.find((s) => Math.max(off(l2, P[s]![0], P[s]![1]), off(l2, P[s]![2], P[s]![3])) > tol);
  if (odd !== undefined) throw new Error(`${what}: ${need}; the boundary piece from ${pt(P[odd]![0], P[odd]![1])} to ${pt(P[odd]![2], P[odd]![3])} lies on neither of the two lines of the others`);
  const det = l1.u[0] * l2.u[1] - l1.u[1] * l2.u[0];
  if (Math.abs(det) < 1e-6) throw new Error(`${what}: ${need}; these are parallel. For a cell that is repeated along a line give k instead of m`);
  const s1 = ((l2.p[0] - l1.p[0]) * l2.u[1] - (l2.p[1] - l1.p[1]) * l2.u[0]) / det;
  let c: [number, number] = [l1.p[0] + s1 * l1.u[0], l1.p[1] + s1 * l1.u[1]];
  if (Math.hypot(...c) <= tol) c = [0, 0];
  const side = new Uint8Array(ns); for (const s of rest) side[s] = 1;
  const ray = (k: number): { u: [number, number]; lo: number; hi: number } => {
    const l = k ? l2 : l1, r = P.flatMap((p, s) => (side[s] === k ? [[p[0], p[1]], [p[2], p[3]]] : [])).map(([x, y]) => l.u[0] * (x! - c[0]) + l.u[1] * (y! - c[1]));
    const lo = Math.min(...r), hi = Math.max(...r);
    if (lo < -tol && hi > tol) throw new Error(`${what}: ${need}; one of them runs through the centre at ${pt(c[0], c[1])}`);
    return hi > tol ? { u: l.u, lo, hi } : { u: [-l.u[0], -l.u[1]], lo: -hi, hi: -lo };
  };
  let A = ray(0), B = ray(1);
  if (A.u[0] * B.u[1] - A.u[1] * B.u[0] < 0) { [A, B] = [B, A]; for (let s = 0; s < ns; s++) side[s] = 1 - side[s]!; }
  const ang = Math.atan2(A.u[0] * B.u[1] - A.u[1] * B.u[0], A.u[0] * B.u[0] + A.u[1] * B.u[1]), sectors = Math.round((2 * Math.PI) / ang);
  if (Math.abs(ang * sectors - 2 * Math.PI) > 1e-9 * sectors) throw new Error(`${what}: the two sides are turned by ${fmt((ang * 180) / Math.PI)} degrees; this must be 360 degrees divided by a whole number`);
  if (Math.abs(A.lo - B.lo) > tol || Math.abs(A.hi - B.hi) > tol) throw new Error(`${what}: the two sides reach from ${fmt(A.lo)} to ${fmt(A.hi)} m and from ${fmt(B.lo)} to ${fmt(B.hi)} m from the centre; they must be alike`);
  const w = (2 * Math.PI) / sectors;
  return { ...FRESH, n: [-A.u[1], A.u[0]], t: A.u, offA: 0, offB: 0, d: [0, 0], side, tol, turn: { ...FRESH, centre: c, sectors, cos: Math.cos(w), sin: Math.sin(w), a: A.u, b: B.u } };
}

export interface PeriodicPairs {
  /** paired nodes: node b[i] = node a[i] translated by d (ordered along the side) */
  a: Int32Array;
  b: Int32Array;
  d: [number, number];
  sides: PeriodicSides;
  /** nodes on the axis of a turn: on both sides at once */
  axis?: number[];
}

const turned = (T: SideTurn, x: number, y: number, back = false): [number, number] => { const u = x - T.centre[0], v = y - T.centre[1], s = back ? -T.sin : T.sin; return [T.centre[0] + T.cos * u - s * v, T.centre[1] + s * u + T.cos * v]; };

/**
 * Pair the nodes of the two sides of one periodic condition (facets of the condition's selection, both sides).
 * Every node on side A must have a node on side B at x + d (tolerance tolRel x the size of the selection); otherwise a
 * plain error names the first unmatched node.
 */
export function pairPeriodicNodes(mesh: Mesh, facets: ArrayLike<number>, what = 'periodic condition', tolRel = 1e-9, turn = false): PeriodicPairs {
  if (mesh.dim !== 2) throw new Error(`${what}: periodic conditions are implemented for 2D meshes`);
  const kf = mesh.facets.type === 'line3' ? 3 : 2;
  const nf = facets.length;
  const segs = new Float64Array(4 * nf);
  for (let i = 0; i < nf; i++) {
    const f = facets[i]!;
    const a = mesh.facets.conn[kf * f]!, b = mesh.facets.conn[kf * f + 1]!;
    segs.set([mesh.nodes[2 * a]!, mesh.nodes[2 * a + 1]!, mesh.nodes[2 * b]!, mesh.nodes[2 * b + 1]!], 4 * i);
  }
  const S = (turn ? turnedSides : periodicSides)(segs, what, tolRel), T = S.turn, axis: number[] = [];
  const setA = new Set<number>(), setB = new Set<number>();
  for (let i = 0; i < nf; i++) for (let q = 0; q < kf; q++) (S.side[i] ? setB : setA).add(mesh.facets.conn[kf * facets[i]! + q]!);
  if (T) for (const n of [...setA]) if (setB.has(n) && Math.hypot(mesh.nodes[2 * n]! - T.centre[0], mesh.nodes[2 * n + 1]! - T.centre[1]) <= S.tol) { axis.push(n); setA.delete(n); setB.delete(n); }
  for (const n of setA) if (setB.has(n)) throw new Error(`${what}: node at ${pt(mesh.nodes[2 * n]!, mesh.nodes[2 * n + 1]!)} lies on both sides`);
  const [tx, ty] = S.t, [dx, dy] = S.d;
  const to = (n: number, back: boolean): [number, number] => { const x = mesh.nodes[2 * n]!, y = mesh.nodes[2 * n + 1]!; return T ? turned(T, x, y, back) : back ? [x - dx, y - dy] : [x + dx, y + dy]; };
  const sOf = (n: number, shift: boolean) => T ? Math.hypot(mesh.nodes[2 * n]! - T.centre[0], mesh.nodes[2 * n + 1]! - T.centre[1]) : tx * (mesh.nodes[2 * n]! - (shift ? dx : 0)) + ty * (mesh.nodes[2 * n + 1]! - (shift ? dy : 0));
  const A = [...setA].map((n) => ({ n, s: sOf(n, false) })).sort((p, q) => p.s - q.s || p.n - q.n);
  const B = [...setB].map((n) => ({ n, s: sOf(n, true) })).sort((p, q) => p.s - q.s || p.n - q.n);
  const a: number[] = [], b: number[] = [];
  let i = 0, j = 0;
  const miss = (n: number, fromB: boolean) => {
    const x = mesh.nodes[2 * n]!, y = mesh.nodes[2 * n + 1]!;
    const [px, py] = to(n, fromB);
    return new Error(`${what}: the node at ${pt(x, y)} has no partner at ${pt(px, py)} on the opposite side, so the two sides are meshed differently. A spec with this periodic condition meshes both sides alike; a mesh made without it cannot be used`);
  };
  while (i < A.length || j < B.length) {
    if (i >= A.length) throw miss(B[j]!.n, true);
    if (j >= B.length) throw miss(A[i]!.n, false);
    const pa = A[i]!, pb = B[j]!;
    if (Math.abs(pa.s - pb.s) <= S.tol) {
      const [px, py] = to(pa.n, false), ex = px - mesh.nodes[2 * pb.n]!, ey = py - mesh.nodes[2 * pb.n + 1]!;
      if (Math.hypot(ex, ey) > S.tol) throw miss(pa.n, false);
      a.push(pa.n); b.push(pb.n); i++; j++;
    } else if (pa.s < pb.s) throw miss(pa.n, false);
    else throw miss(pb.n, true);
  }
  return { a: Int32Array.from(a), b: Int32Array.from(b), d: S.d, sides: S, ...(T ? { axis } : {}) };
}

/** Periodic selections of a spec: the `select` of every `periodic` condition of every physics, in spec order; `turn` for sides turned about an axis (azimuthal number m given). */
export function periodicSelections(spec: Record<string, unknown>): Array<{ id: string; select: string[]; turn?: true }> {
  const out: Array<{ id: string; select: string[]; turn?: true }> = [];
  for (const p of (spec.physics ?? []) as Array<{ bcs?: Array<{ id: string; type: string; select?: string[]; settings?: { m?: unknown } }> }>)
    for (const b of p.bcs ?? []) if (b.type === 'periodic' && b.select?.length) out.push({ ...FRESH, id: b.id, select: [...b.select], ...(b.settings?.m !== undefined ? { turn: true as const } : {}) });
  return out;
}

/**
 * Pair the nodes of two opposite flat faces of a 3D cell (facets of one periodic condition, both faces): node b[i] =
 * node a[i] + d. The faces must be parallel and translates of each other; every node must have its partner.
 */
export function pairPeriodicFaces(mesh: Mesh, facets: ArrayLike<number>, what = 'periodic condition', tolRel = 1e-9): { a: Int32Array; b: Int32Array; d: [number, number, number] } {
  const kf = { tri3: 3, tri6: 6, quad4: 4 }[mesh.facets.type as string];
  if (mesh.dim !== 3 || !kf) throw new Error(`${what}: internal: 3D faces expected, got ${mesh.dim}D ${mesh.facets.type}`);
  const X = mesh.nodes, C = mesh.facets.conn, nf = facets.length;
  if (nf < 2) throw new Error(`${what}: a periodic condition needs boundaries on two opposite faces of the cell`);
  const p3 = (v: number) => `(${fmt(X[3 * v]!)}, ${fmt(X[3 * v + 1]!)}, ${fmt(X[3 * v + 2]!)}) m`;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nf; i++) for (let q = 0; q < kf; q++) { const v = C[kf * facets[i]! + q]!; for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c]!, X[3 * v + c]!); hi[c] = Math.max(hi[c]!, X[3 * v + c]!); } }
  const tol = tolRel * Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
  // normal of the largest facet, its largest component positive
  let n = [0, 0, 0], big = 0;
  for (let i = 0; i < nf; i++) {
    const [a, b, c] = [0, 1, 2].map((q) => C[kf * facets[i]! + q]!) as [number, number, number];
    const u = [0, 1, 2].map((k) => X[3 * b + k]! - X[3 * a + k]!), v = [0, 1, 2].map((k) => X[3 * c + k]! - X[3 * a + k]!);
    const m = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...m);
    if (l > big * (1 + 1e-9)) { big = l; n = m.map((t) => t / l); }
  }
  const lead = n.reduce((m, t, i) => (Math.abs(t) > Math.abs(n[m]!) + 1e-9 ? i : m), 0);
  if (n[lead]! < 0) n = n.map((t) => -t);
  const at = (v: number) => n[0]! * X[3 * v]! + n[1]! * X[3 * v + 1]! + n[2]! * X[3 * v + 2]!;
  let oA = Infinity, oB = -Infinity;
  for (let i = 0; i < nf; i++) for (let q = 0; q < kf; q++) { const o = at(C[kf * facets[i]! + q]!); oA = Math.min(oA, o); oB = Math.max(oB, o); }
  if (oB - oA <= tol) throw new Error(`${what}: the selected boundaries lie on one plane; select the two opposite faces of the cell (both in one periodic condition)`);
  const A = new Set<number>(), B = new Set<number>();
  for (let i = 0; i < nf; i++) {
    const vs = Array.from({ length: kf }, (_, q) => C[kf * facets[i]! + q]!), onA = vs.every((v) => at(v) - oA <= tol), onB = vs.every((v) => oB - at(v) <= tol);
    if (!onA && !onB) throw new Error(`${what}: the boundary piece at ${p3(vs[0]!)} lies on neither of two parallel planes; a periodic condition needs two flat, parallel faces`);
    for (const v of vs) (onA ? A : B).add(v);
  }
  // the translation maps the corner of the box around face A to that of face B
  const box = (s: Set<number>) => { const m = [Infinity, Infinity, Infinity]; for (const v of s) for (let c = 0; c < 3; c++) m[c] = Math.min(m[c]!, X[3 * v + c]!); return m; };
  const mA = box(A), mB = box(B), d = mA.map((t, c) => mB[c]! - t) as [number, number, number];
  // nodes of B by position, in bins much wider than the tolerance and much narrower than a cell
  const w = 1e3 * tol, bin = (x: number) => Math.round(x / w), bins = new Map<string, number[]>();
  for (const v of B) { const k = [0, 1, 2].map((c) => bin(X[3 * v + c]! - mB[c]!)).join(','); const l = bins.get(k); if (l) l.push(v); else bins.set(k, [v]); }
  const a: number[] = [], b: number[] = [], left = new Set(B);
  const miss = (v: number, s: 1 | -1) => new Error(`${what}: the node at ${p3(v)} has no partner at (${[0, 1, 2].map((c) => fmt(X[3 * v + c]! + s * d[c]!)).join(', ')}) m on the opposite face. The two faces must have the same shape and the same pieces`);
  for (const v of [...A].sort((x, y) => x - y)) {
    const g = [0, 1, 2].map((c) => X[3 * v + c]! - mA[c]!);
    let hit = -1;
    for (let i = -1; i <= 1 && hit < 0; i++) for (let j = -1; j <= 1 && hit < 0; j++) for (let k = -1; k <= 1 && hit < 0; k++)
      for (const u of bins.get(`${bin(g[0]!) + i},${bin(g[1]!) + j},${bin(g[2]!) + k}`) ?? []) if (Math.hypot(...[0, 1, 2].map((c) => X[3 * u + c]! - X[3 * v + c]! - d[c]!)) <= tol) { hit = u; break; }
    if (hit < 0) throw miss(v, 1);
    a.push(v); b.push(hit); left.delete(hit);
  }
  for (const v of left) throw miss(v, -1);
  return { ...FRESH, a: Int32Array.from(a), b: Int32Array.from(b), d };
}

/**
 * Pair the nodes of two flat walls of a 3D sector that a turn about an axis along z maps onto each other: node b[i] is
 * node a[i] turned by 2 pi / sectors. Nodes on the axis belong to both walls and come in `axis`.
 */
export function pairTurnedFaces(mesh: Mesh, facets: ArrayLike<number>, what = 'periodic condition', tolRel = 1e-9): { a: Int32Array; b: Int32Array; turn: SideTurn; axis: number[] } {
  const kf = { tri3: 3, tri6: 6, quad4: 4 }[mesh.facets.type as string];
  if (mesh.dim !== 3 || !kf) throw new Error(`${what}: internal: 3D faces expected, got ${mesh.dim}D ${mesh.facets.type}`);
  const X = mesh.nodes, C = mesh.facets.conn, nf = facets.length, nc = kf === 4 ? 4 : 3, segs = new Float64Array(4 * nf);
  const p3 = (x: number, y: number, z: number) => `(${fmt(x)}, ${fmt(y)}, ${fmt(z)}) m`;
  // trace of each piece on the plane z = 0: its longest horizontal extent; a wall along z has no area there
  for (let i = 0; i < nf; i++) {
    const v = Array.from({ length: nc }, (_, q) => C[kf * facets[i]! + q]!);
    let l = -1, area = 0;
    for (let p = 0; p < nc; p++) for (let q = p + 1; q < nc; q++) { const d = Math.hypot(X[3 * v[q]!]! - X[3 * v[p]!]!, X[3 * v[q]! + 1]! - X[3 * v[p]! + 1]!); if (d > l) { l = d; segs.set([X[3 * v[p]!]!, X[3 * v[p]! + 1]!, X[3 * v[q]!]!, X[3 * v[q]! + 1]!], 4 * i); } }
    for (let q = 1; q + 1 < nc; q++) area += Math.abs((X[3 * v[q]!]! - X[3 * v[0]!]!) * (X[3 * v[q + 1]! + 1]! - X[3 * v[0]! + 1]!) - (X[3 * v[q]! + 1]! - X[3 * v[0]! + 1]!) * (X[3 * v[q + 1]!]! - X[3 * v[0]!]!));
    if (area > 1e-7 * l * l) throw new Error(`${what}: the boundary piece at ${p3(X[3 * v[0]!]!, X[3 * v[0]! + 1]!, X[3 * v[0]! + 2]!)} does not stand along z; the sides of a sector are flat walls through an axis along z`);
  }
  const S = turnedSides(segs, what, tolRel), T = S.turn!;
  let z0 = Infinity, z1 = -Infinity;
  const A = new Set<number>(), B = new Set<number>(), axis: number[] = [];
  for (let i = 0; i < nf; i++) for (let q = 0; q < kf; q++) { const v = C[kf * facets[i]! + q]!; (S.side[i] ? B : A).add(v); z0 = Math.min(z0, X[3 * v + 2]!); z1 = Math.max(z1, X[3 * v + 2]!); }
  const tol = Math.max(S.tol, tolRel * (z1 - z0)), rad = (v: number) => Math.hypot(X[3 * v]! - T.centre[0], X[3 * v + 1]! - T.centre[1]);
  for (const v of [...A]) if (B.has(v)) { if (rad(v) > tol) throw new Error(`${what}: the node at ${p3(X[3 * v]!, X[3 * v + 1]!, X[3 * v + 2]!)} lies on both sides`); axis.push(v); A.delete(v); B.delete(v); }
  const w = 1e3 * tol, bins = new Map<string, number[]>(), bin = (x: number) => Math.round(x / w);
  for (const v of B) { const k = `${bin(rad(v))},${bin(X[3 * v + 2]! - z0)}`, l = bins.get(k); if (l) l.push(v); else bins.set(k, [v]); }
  const a: number[] = [], b: number[] = [], left = new Set(B);
  const miss = (v: number, back: boolean) => { const p = turned(T, X[3 * v]!, X[3 * v + 1]!, back); return new Error(`${what}: the node at ${p3(X[3 * v]!, X[3 * v + 1]!, X[3 * v + 2]!)} has no partner at ${p3(p[0], p[1], X[3 * v + 2]!)} on the other side of the sector. The two walls must have the same shape and the same pieces`); };
  for (const v of [...A].sort((x, y) => x - y)) {
    const p = turned(T, X[3 * v]!, X[3 * v + 1]!), i0 = bin(rad(v)), j0 = bin(X[3 * v + 2]! - z0);
    let hit = -1;
    for (let i = -1; i <= 1 && hit < 0; i++) for (let j = -1; j <= 1 && hit < 0; j++) for (const u of bins.get(`${i0 + i},${j0 + j}`) ?? []) if (Math.hypot(X[3 * u]! - p[0], X[3 * u + 1]! - p[1], X[3 * u + 2]! - X[3 * v + 2]!) <= 4 * tol) { hit = u; break; }
    if (hit < 0) throw miss(v, false);
    a.push(v); b.push(hit); left.delete(hit);
  }
  for (const v of left) throw miss(v, true);
  return { ...FRESH, a: Int32Array.from(a), b: Int32Array.from(b), turn: T, axis };
}
