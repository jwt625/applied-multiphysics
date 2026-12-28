// SPDX-License-Identifier: GPL-3.0-or-later
// Result datasets that chain (DevLog-087): the body made from a solution by array, mirror and revolution. The solution is
// never copied: a point x of the body belongs to one point q of the solved mesh,
//   x = R_o (revolve_phi (R_i q + t_i)) + t_o,
// i = inner image (operations on the solution itself), o = outer image (operations after a revolution). Without a
// revolution there are inner images only. Values at such points: mapped.ts. Here: the images, the place of a point, the
// pieces of a straight line. Angles are the only place where functions beyond + - * / and sqrt are used.

import type { SideTurn } from '@amp/mesh';
import type { Mesh, Solution } from '@amp/spec/types';
import { NPC } from '@amp/physics/common/mesh';
import { FRESH } from '@amp/spec/fresh';
import { cellCopies, cellFactors, factorOf, turnedCopies, type CellPeriod, type Factor } from './array.ts';
import { lineCrossings, type LineDataset, type QuadSet } from './datasets.ts';
import { locatorFor } from './evaluate.ts';
import { overlapReason } from './touching.ts';
import type { PointSet } from './points.ts';

export type SpaceOp =
  | { type: 'array'; copies: readonly number[]; offsets?: readonly (readonly number[])[] | null; phase?: 'floquet' | 'off' | readonly number[] }
  | { type: 'mirror'; planes: readonly { point?: readonly number[] | null; normal: readonly number[] }[]; parity?: Readonly<Record<string, readonly number[]>> }
  | { type: 'revolve'; start?: number; sweep: number; layers: number };

/** One copy of the mesh (inner) or of the revolved body (outer): x = R q + t. */
export interface Image {
  /** row-major, d x d with d = 2 or 3 */
  R: number[];
  t: number[];
  det: 1 | -1;
  /** copy numbers per array of the chain, per direction */
  n: number[][];
  /** per mirror of the chain: bit k set = reflected in plane k */
  bits: number[];
}
interface ArrayOp { counts: number[]; d: number[][]; own: boolean; phase: 'floquet' | 'off' | number[]; /** before a revolution */ inner: boolean }
interface MirrorOp { normals: number[][]; parity: Readonly<Record<string, readonly number[]>>; inner: boolean }

export interface Space {
  mesh: Mesh;
  /** coordinates of a point of the body */
  dim: 2 | 3;
  /** still a meridional section (r, z) */
  axisym: boolean;
  inner: Image[];
  outer: Image[];
  revolve: { start: number; sweep: number; layers: number } | null;
  arrays: ArrayOp[];
  mirrors: MirrorOp[];
  periods: CellPeriod[];
  /** what the reader of a value should know about this body */
  notes: string[];
}

/** Where the points of a set lie in the body: outer coordinates, images, azimuth. */
export interface PointMap { space: Space; X: Float64Array; outer: Int32Array; inner: Int32Array; phi: Float64Array | null }
export type MappedSet = PointSet & { map: PointMap };

const TAU = 2 * Math.PI;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };
const eye = (d: number) => Array.from({ length: d * d }, (_, i) => (i % (d + 1) === 0 ? 1 : 0));
const mul = (A: readonly number[], B: readonly number[], d: number) => Array.from({ length: d * d }, (_, i) => { let s = 0; for (let k = 0; k < d; k++) s += A[d * Math.floor(i / d) + k]! * B[d * k + (i % d)]!; return s; });
const apply = (R: readonly number[], x: ArrayLike<number>, d: number) => Array.from({ length: d }, (_, i) => { let s = 0; for (let k = 0; k < d; k++) s += R[d * i + k]! * x[k]!; return s; });
/** R^T (x - t) */
const back = (g: Image, x: ArrayLike<number>, d: number) => Array.from({ length: d }, (_, i) => { let s = 0; for (let k = 0; k < d; k++) s += g.R[d * k + i]! * (x[k]! - g.t[k]!); return s; });

const boxes = new WeakMap<Mesh, { lo: number[]; hi: number[]; size: number }>();
/** Bounding box of the mesh and its largest side. */
export function boxOf(mesh: Mesh): { lo: number[]; hi: number[]; size: number } {
  let b = boxes.get(mesh);
  if (!b) {
    const d = mesh.dim, lo = new Array<number>(d).fill(Infinity), hi = new Array<number>(d).fill(-Infinity), X = mesh.nodes;
    for (let i = 0; i < X.length; i++) { const k = i % d; if (X[i]! < lo[k]!) lo[k] = X[i]!; if (X[i]! > hi[k]!) hi[k] = X[i]!; }
    b = { ...FRESH, lo, hi, size: Math.max(...hi.map((h, k) => h - lo[k]!)) };
    boxes.set(mesh, b);
  }
  return b;
}

function support(mesh: Mesh, n: readonly number[]): number {
  const d = mesh.dim, X = mesh.nodes;
  let m = -Infinity;
  for (let i = 0; i < X.length; i += d) { let s = 0; for (let k = 0; k < d; k++) s += n[k]! * X[i + k]!; if (s > m) m = s; }
  return m;
}
const inSweep = (rv: { start: number; sweep: number }, phi: number, tol = 1e-9): boolean => { if (rv.sweep >= TAU - 1e-12) return true; let a = (phi - rv.start) % TAU; if (a < 0) a += TAU; return a <= rv.sweep + tol || a >= TAU - tol; };

/** Largest n . x over the body. */
export function reach(sp: Space, n: readonly number[]): number {
  const memo = new Map<string, number>();
  const sup = (v: number[]) => { const k = v.map((x) => x.toPrecision(12)).join(); let s = memo.get(k); if (s === undefined) { s = support(sp.mesh, v); memo.set(k, s); } return s; };
  const inner = (v: readonly number[]) => { const d = sp.mesh.dim; let m = -Infinity; for (const g of sp.inner) { const u = Array.from({ length: d }, (_, i) => { let s = 0; for (let k = 0; k < d; k++) s += g.R[d * k + i]! * v[k]!; return s; }); m = Math.max(m, sup(u) + dot(v, g.t)); } return m; };
  if (!sp.revolve) return inner(n);
  let m = -Infinity;
  for (const g of sp.outer) {
    const v = [0, 1, 2].map((i) => g.R[i]! * n[0]! + g.R[3 + i]! * n[1]! + g.R[6 + i]! * n[2]!), h = Math.hypot(v[0]!, v[1]!), a = Math.atan2(v[1]!, v[0]!);
    const { start, sweep } = sp.revolve, c = inSweep(sp.revolve, a, 0) ? h : Math.max(...[start, start + sweep].map((p) => v[0]! * Math.cos(p) + v[1]! * Math.sin(p)));
    m = Math.max(m, inner([c, v[2]!]) + dot(n, g.t));
  }
  return m;
}
/** Box of the body and its largest side. */
export function spaceBox(sp: Space): { lo: number[]; hi: number[]; size: number } {
  const ax = Array.from({ length: sp.dim }, (_, i) => Array.from({ length: sp.dim }, (_, k) => (k === i ? 1 : 0)));
  const hi = ax.map((n) => reach(sp, n)), lo = ax.map((n) => -reach(sp, n.map((x) => (x ? -1 : 0))));
  return { lo, hi, size: Math.max(...hi.map((h, i) => h - lo[i]!)) };
}

const one = (d: number): Image => ({ R: eye(d), t: new Array<number>(d).fill(0), det: 1, n: [], bits: [] });
export const solutionSpace = (mesh: Mesh, periods: CellPeriod[] = []): Space => ({ mesh, dim: mesh.dim as 2 | 3, axisym: !!mesh.axisym, inner: [one(mesh.dim)], outer: [one(3)], revolve: null, arrays: [], mirrors: [], periods, notes: [] });

/** Body of a chain of operations on the solution, the first applied first. An error is a sentence for the user. */
export function buildSpace(mesh: Mesh, ops: readonly SpaceOp[], periods: CellPeriod[] = []): Space {
  let sp = solutionSpace(mesh, periods);
  for (const op of ops) sp = op.type === 'array' ? addArray(sp, op) : op.type === 'mirror' ? addMirror(sp, op) : addRevolve(sp, op);
  return sp;
}

function addRevolve(sp: Space, op: Extract<SpaceOp, { type: 'revolve' }>): Space {
  if (!sp.axisym) throw new Error('a revolution needs an axisymmetric section (r, z)');
  if (!(op.sweep > 0) || op.sweep > TAU * (1 + 1e-9)) throw new Error('the angle of a revolution lies above 0 and up to 360 degrees');
  return { ...sp, dim: 3, axisym: false, revolve: { ...FRESH, start: op.start ?? 0, sweep: Math.min(op.sweep, TAU), layers: Math.max(1, Math.round(op.layers)) } };
}

function addArray(sp: Space, op: Extract<SpaceOp, { type: 'array' }>): Space {
  if (sp.arrays.length) throw new Error('an array of an array is not supported: give one array a second direction');
  const d = sp.dim, own = !!op.offsets?.length, T = own ? undefined : sp.periods.find((p) => p.turn)?.turn;
  if (T) return addSectors(sp, op, T);
  const lift = (v: readonly number[]) => (v.length === d ? [...v] : d === 3 && v.length === 2 ? [0, 0, v[1]!] : [...v]);
  const D = own ? op.offsets!.map((v) => [...v]) : sp.periods.map((p) => lift(p.d));
  if (!D.length) throw new Error('the model has no periodic pair of faces: state the offsets of the array');
  if (D.some((v) => v.length !== d)) throw new Error(`the offsets of the array need ${d} components`);
  if (D.some((v) => !(Math.hypot(...v) > 0))) throw new Error('an offset of the array is zero');
  const { size } = boxOf(sp.mesh);
  if (sp.axisym && D.some((v) => Math.abs(v[0]!) > 1e-9 * size)) throw new Error('copies of an axisymmetric section can only be shifted along the axis (z)');
  const counts = D.map((_, i) => Math.max(1, Math.round(op.copies[i] ?? 1)));
  // periods of the solved cell stay periods of a mirrored body only along the mirror planes
  if (!own) for (const m of sp.mirrors) for (const n of m.normals) if (D.some((v, i) => counts[i]! > 1 && Math.abs(dot(v, n)) > 1e-6 * Math.hypot(...v))) throw new Error('the body is mirrored across the direction of its periodic faces: state the offsets of the array');
  const notes = [...sp.notes];
  if (own) { const why = overlapReason(sp, D, counts, notes); if (why) throw new Error(why); }
  const zero = D.map(() => ({ ...FRESH, re: 1, im: 0 }));
  const add = (gs: Image[], dd: number) => cellCopies(counts, D, zero).flatMap((c) => gs.map((g): Image => ({ ...g, t: g.t.map((x, k) => (k < dd ? x + c.off[k]! : x)), n: [...g.n, c.n] })));
  const phase = op.phase === undefined || op.phase === 'floquet' || op.phase === 'off' ? (op.phase ?? 'floquet') : [...op.phase];
  const arrays = [...sp.arrays, { ...FRESH, counts, d: D, own, phase, inner: !sp.revolve }];
  return sp.revolve ? { ...sp, notes, arrays, outer: add(sp.outer, 3) } : { ...sp, notes, arrays, inner: add(sp.inner, d) };
}

/** Copies of a sector, turned about its axis (along z in 3D). */
function addSectors(sp: Space, op: Extract<SpaceOp, { type: 'array' }>, T: SideTurn): Space {
  const d = sp.dim, count = Math.max(1, Math.round(op.copies[0] ?? 1));
  if (sp.periods.length > 1 || sp.mirrors.length) throw new Error('a sector is repeated around its axis only, before any mirror');
  if (count > T.sectors) throw new Error(`${count} copies are more than the ${T.sectors} sectors of the ring`);
  if (op.phase !== undefined && op.phase !== 'floquet' && op.phase !== 'off') throw new Error('a sector takes its phase from the number of waves around the ring, not from a wave vector');
  const c = [T.centre[0]!, T.centre[1]!, 0].slice(0, d), { lo, hi } = boxOf(sp.mesh);
  const inner = turnedCopies(count, T, { ...FRESH, re: 1, im: 0 }, c).flatMap(({ rot, n }) => {
    const R: number[] = eye(d), [cos, sin] = rot!;
    R[0] = cos; R[1] = -sin; R[d] = sin; R[d + 1] = cos;
    const t = apply(R, c, d).map((x, k) => c[k]! - x);
    return sp.inner.map((g): Image => ({ ...g, R: mul(R, g.R, d), t: apply(R, g.t, d).map((x, k) => x + t[k]!), n: [...g.n, n] }));
  });
  // the way of the outermost point from one copy to the next stands for the offset
  const way = 2 * Math.sin(Math.PI / T.sectors) * Math.hypot(...[0, 1].map((k) => Math.max(hi[k]! - c[k]!, c[k]! - lo[k]!)));
  return { ...sp, inner, arrays: [{ ...FRESH, counts: [count], d: [Array.from({ length: d }, (_, k) => (k < 2 ? way / Math.SQRT2 : 0))], own: false, phase: op.phase ?? 'floquet', inner: true }] };
}

function addMirror(sp: Space, op: Extract<SpaceOp, { type: 'mirror' }>): Space {
  const d = sp.dim, { size } = boxOf(sp.mesh);
  const P = op.planes.map(({ point, normal }) => { const l = Math.hypot(...normal); if (!(l > 0) || normal.length !== d) throw new Error(`the normal of a mirror plane needs ${d} components, not all zero`); const n = normal.map((x) => x / l); return { n, c: point ? dot(n, point) : 0 }; });
  for (const [i, a] of P.entries()) {
    if (sp.axisym && Math.abs(a.n[0]!) > 1e-9) throw new Error('an axisymmetric section can only be mirrored in a plane across the axis (normal along z)');
    for (const b of P.slice(0, i)) if (Math.abs(dot(a.n, b.n)) > 1e-9) throw new Error('the planes of one mirror must be at right angles to each other');
    const hi = reach(sp, a.n) - a.c, lo = -reach(sp, a.n.map((x) => -x)) - a.c;
    if (hi > 1e-6 * size && lo < -1e-6 * size) throw new Error('the mirror plane cuts through the body, so the two halves would overlap: place it on the flat side of the body');
  }
  const turn = (g: Image, bits: number): Image => {
    let { R, t } = g, det: number = g.det;
    P.forEach(({ n, c }, k) => {
      if (!(bits & (1 << k))) return;
      const M = Array.from({ length: d * d }, (_, i) => (i % (d + 1) === 0 ? 1 : 0) - 2 * n[Math.floor(i / d)]! * n[i % d]!);
      R = mul(M, R, d); t = apply(M, t, d).map((x, i) => x + 2 * c * n[i]!); det = -det;
    });
    return { ...g, R, t, det: det as 1 | -1, bits: [...g.bits, bits] };
  };
  const all = (gs: Image[]) => Array.from({ length: 1 << P.length }, (_, b) => b).flatMap((b) => gs.map((g) => turn(g, b)));
  const mirrors = [...sp.mirrors, { ...FRESH, normals: P.map((p) => p.n), parity: op.parity ?? {}, inner: !sp.revolve }];
  return sp.revolve ? { ...sp, mirrors, outer: all(sp.outer) } : { ...sp, mirrors, inner: all(sp.inner) };
}

/** Point of the body for q in the mesh. */
export function place(sp: Space, o: number, i: number, q: ArrayLike<number>, phi: number): number[] {
  const d = sp.mesh.dim, g = sp.inner[i]!, p = apply(g.R, q, d).map((x, k) => x + g.t[k]!);
  if (!sp.revolve) return p;
  const G = sp.outer[o]!;
  return apply(G.R, [p[0]! * Math.cos(phi), p[0]! * Math.sin(phi), p[1]!], 3).map((x, k) => x + G.t[k]!);
}

/** Place of a body point in outer image o and inner image i: mesh coordinates and azimuth; null outside the sweep. */
export function unplace(sp: Space, o: number, i: number, x: ArrayLike<number>): { q: number[]; phi: number } | null {
  if (!sp.revolve) return { q: back(sp.inner[i]!, x, sp.mesh.dim), phi: 0 };
  const y = back(sp.outer[o]!, x, 3), r = Math.hypot(y[0]!, y[1]!), { size } = boxOf(sp.mesh);
  const phi = r > 1e-12 * size ? Math.atan2(y[1]!, y[0]!) : sp.revolve.start;
  if (r > 1e-12 * size && !inSweep(sp.revolve, phi)) return null;
  return { ...FRESH, q: back(sp.inner[i]!, [r, y[2]!], 2), phi };
}

function emptySet(sp: Space, n: number): MappedSet {
  return { mesh: sp.mesh, n, x: new Float64Array(sp.mesh.dim * n), cell: new Int32Array(n).fill(-1), ref: new Float64Array(3 * n), map: { space: sp, X: new Float64Array(sp.dim * n), outer: new Int32Array(n), inner: new Int32Array(n), phi: sp.revolve ? new Float64Array(n) : null } };
}
function setPoint(ps: MappedSet, j: number, X: ArrayLike<number>, o: number, i: number, u: { q: number[]; phi: number } | null, cell: number, ref: ArrayLike<number> | null): void {
  const { map: m } = ps, d = ps.mesh.dim, D = m.space.dim;
  for (let k = 0; k < D; k++) m.X[D * j + k] = X[k]!;
  m.outer[j] = o; m.inner[j] = i;
  if (u) { for (let k = 0; k < d; k++) ps.x[d * j + k] = u.q[k]!; if (m.phi) m.phi[j] = u.phi; }
  ps.cell[j] = cell;
  if (ref) for (let k = 0; k < 3; k++) ps.ref[3 * j + k] = ref[k] ?? 0;
}

/** Points of the body (dim coordinates each) with the cell that holds each. A point that lies in two copies belongs to the one whose middle is nearest. */
export function locateIn(sp: Space, X: ArrayLike<number>, o: { snap?: number } = {}): MappedSet {
  const D = sp.dim, d = sp.mesh.dim, n = X.length / D, ps = emptySet(sp, n), L = locatorFor(sp.mesh), { lo, hi, size } = boxOf(sp.mesh);
  if (!Number.isInteger(n)) throw new Error(`points: ${X.length} coordinates is not a multiple of ${D}`);
  const tol = 1e-9 * size, x = new Array<number>(D);
  const mids = sp.outer.map((_, a) => (sp.revolve ? place(sp, a, 0, lo.map((l, k) => (k ? (l + hi[k]!) / 2 : 0)), 0) : null));
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < D; k++) x[k] = X[D * j + k]!;
    const near: Array<{ o: number; i: number; u: { q: number[]; phi: number }; w: number }> = [];
    for (let a = 0; a < (sp.revolve ? sp.outer.length : 1); a++) for (let i = 0; i < sp.inner.length; i++) {
      const u = unplace(sp, a, i, x);
      if (!u || u.q.some((v, k) => v < lo[k]! - tol || v > hi[k]! + tol)) continue;
      let w = 0;
      for (let k = 0; k < d; k++) w += ((u.q[k]! - (lo[k]! + hi[k]!) / 2) / (hi[k]! - lo[k]! || 1)) ** 2;
      const c = mids[a];
      if (c) for (let k = 0; k < 3; k++) w += ((x[k]! - c[k]!) / size) ** 2;
      near.push({ ...FRESH, o: a, i, u, w: Math.round(w * 1e9) });
    }
    near.sort((p, q) => p.w - q.w);
    let done = false;
    for (const snap of o.snap ? [0, o.snap] : [0]) {
      for (const c of near) { const at = L.locate(c.u.q, snap); if (at) { setPoint(ps, j, x, c.o, c.i, c.u, at.cell, at.ref); done = true; break; } }
      if (done) break;
    }
    if (!done) setPoint(ps, j, x, near[0]?.o ?? 0, near[0]?.i ?? 0, near[0]?.u ?? null, -1, null);
  }
  return ps;
}

// ------------------------------------------------------------------------------------------------- factor of a copy

export interface Phases { inner: Factor[]; outer: Factor[]; /** every copy carries the factor 1 */ unity: boolean; arrays: Array<{ factors: Factor[]; periods: CellPeriod[] }> }
const phaseMemo = new WeakMap<Space, { sol: Solution; at: Map<number, Phases> }>();

/** Factors of the copies at a step of the solution. */
export function phasesAt(sp: Space, sol: Solution, step: number): Phases {
  let m = phaseMemo.get(sp);
  if (!m || m.sol !== sol) { m = { sol, at: new Map() }; phaseMemo.set(sp, m); }
  const hit = m.at.get(step);
  if (hit) return hit;
  const lift = (k: readonly number[], n: number) => (k.length === n ? [...k] : [0, 0, k[1] ?? 0]);
  const arrays = sp.arrays.map((a) => {
    const ones = a.d.map(() => ({ ...FRESH, re: 1, im: 0 }));
    if (a.phase === 'off' || a.counts.every((n) => n <= 1)) return { factors: ones, periods: a.own ? [] : sp.periods, off: true };
    if (Array.isArray(a.phase)) { const k = a.phase; return { factors: a.d.map((d) => factorOf(k, d)), periods: a.own ? [] : sp.periods, off: false }; }
    if (!sp.periods.length) return { factors: ones, periods: [], off: true };
    const f = cellFactors(sol, step, sp.mesh, sp.periods, 'floquet');
    if ('error' in f) throw new Error(f.error);
    if (!a.own) return { factors: f.factors, periods: sp.periods, off: false };
    if (f.k) { const k = f.k; return { factors: a.d.map((d) => factorOf(lift(k, d.length), d)), periods: [], off: false }; }
    if (f.factors.some((x) => Math.hypot(x.re - 1, x.im) > 1e-6)) throw new Error('the solution does not state its wave vector, so the phase of the stated offsets is not known: leave the offsets out, or state the wave vector');
    return { factors: ones, periods: [], off: false };
  });
  for (const [i, a] of sp.arrays.entries()) for (const mr of sp.mirrors) for (const n of mr.normals)
    if (a.d.some((d, j) => a.counts[j]! > 1 && d.length === n.length && Math.abs(dot(d, n)) > 1e-6 * Math.hypot(...d) && Math.hypot(arrays[i]!.factors[j]!.re - 1, arrays[i]!.factors[j]!.im) > 1e-9)) throw new Error('the phase changes from cell to cell across the mirror plane, so the mirrored field is not a solution: mirror along another direction, or set the phase to off');
  const of = (g: Image): Factor => {
    let re = 1, im = 0;
    g.n.forEach((ns, i) => ns.forEach((n, j) => { const f = arrays[i]!.factors[j]!, r = Math.hypot(f.re, f.im) ** n, t = n * Math.atan2(f.im, f.re), a = r * Math.cos(t), b = r * Math.sin(t); [re, im] = [re * a - im * b, re * b + im * a]; }));
    return { ...FRESH, re, im };
  };
  // a chain holds at most one array: its copies are the inner images, or the outer ones after a revolution
  const inner = sp.inner.map(of), outer = sp.outer.map(of);
  const out: Phases = { inner, outer, unity: [...inner, ...outer].every((f) => Math.hypot(f.re - 1, f.im) < 1e-12), arrays };
  m.at.set(step, out);
  return out;
}

/** Largest change of phase per metre from one copy to the next, rad/m (0: all copies move together). */
export function phaseSlope(sp: Space, sol: Solution, step: number): number {
  const F = phasesAt(sp, sol, step).arrays;
  return Math.max(0, ...sp.arrays.flatMap((a, i) => a.d.map((d, j) => (a.counts[j]! > 1 ? Math.abs(Math.atan2(F[i]!.factors[j]!.im, F[i]!.factors[j]!.re)) / Math.hypot(...d) : 0))));
}

// ------------------------------------------------------------------------------------------------------ straight line

const G3X = [0.5 - 0.5 * Math.sqrt(0.6), 0.5, 0.5 + 0.5 * Math.sqrt(0.6)], G3W = [5 / 18, 8 / 18, 5 / 18];
const edgeMemo = new WeakMap<Mesh, Int32Array>();
/** Edges of a 2D mesh once: ends and middle node (-1: straight). */
function edges2(mesh: Mesh): Int32Array {
  let e = edgeMemo.get(mesh);
  if (e) return e;
  const t = mesh.cells.type, k = NPC[t], C = mesh.cells.conn, nn = mesh.nodes.length / 2, out: number[] = [], seen = new Set<number>();
  const L = t === 'quad4' ? [[0, 1, -1], [1, 2, -1], [2, 3, -1], [3, 0, -1]] : t === 'tri6' ? [[0, 1, 3], [1, 2, 4], [2, 0, 5]] : [[0, 1, -1], [1, 2, -1], [2, 0, -1]];
  for (let c = 0; c * k < C.length; c++) for (const [a, b, m] of L as Array<[number, number, number]>) {
    const p = C[k * c + a]!, q = C[k * c + b]!, key = Math.min(p, q) * nn + Math.max(p, q);
    if (!seen.has(key)) { seen.add(key); out.push(p, q, m < 0 ? -1 : C[k * c + m]!); }
  }
  e = Int32Array.from(out);
  edgeMemo.set(mesh, e);
  return e;
}

/** Parameters t in (0, 1) where the line p + t d (body frame of outer image o) crosses an edge of the revolved section i. */
function revolvedCrossings(sp: Space, o: number, i: number, p0: readonly number[], p1: readonly number[]): Float64Array {
  const rv = sp.revolve!, a = back(sp.outer[o]!, p0, 3), b = back(sp.outer[o]!, p1, 3), d = b.map((v, k) => v - a[k]!), out: number[] = [0, 1];
  const A = d[0]! ** 2 + d[1]! ** 2, B = a[0]! * d[0]! + a[1]! * d[1]!, C = a[0]! ** 2 + a[1]! ** 2, g = sp.inner[i]!, X = sp.mesh.nodes, { size } = boxOf(sp.mesh);
  const s = g.R[3]!, z0 = s * (a[2]! - g.t[1]!), zd = s * d[2]!;   // height in the solved section
  const r = (t: number) => Math.sqrt(Math.max(0, A * t * t + 2 * B * t + C)), push = (t: number) => { if (t > 0 && t < 1) out.push(t); };
  // ends of the sweep, and the closest approach to the axis (the azimuth jumps there)
  if (rv.sweep < TAU - 1e-12) for (const f of [rv.start, rv.start + rv.sweep]) { const u = d[0]! * Math.sin(f) - d[1]! * Math.cos(f); if (Math.abs(u) > 1e-14 * size) push((a[1]! * Math.cos(f) - a[0]! * Math.sin(f)) / u); }
  if (A > 0 && r(-B / A) < 1e-9 * size) push(-B / A);
  const chord = (R0: number, Z0: number, R1: number, Z1: number): number[] => {
    const al = Z1 - Z0, be = R0 - R1, ga = al * R0 + be * Z0, l = Math.hypot(al, be), roots: number[] = [];
    if (Math.abs(al) < 1e-12 * l) { if (be * zd !== 0) roots.push((ga - be * z0) / (be * zd)); }
    else {
      const u = ga - be * z0, w = -be * zd, qa = al * al * A - w * w, qb = al * al * B - u * w, qc = al * al * C - u * u;
      if (Math.abs(qa) <= 1e-14 * (al * al * A + w * w)) { if (qb !== 0) roots.push(-qc / (2 * qb)); }
      else { const D = qb * qb - qa * qc; if (D >= 0) { const q = -(qb + (qb >= 0 ? 1 : -1) * Math.sqrt(D)); roots.push(q / qa); if (q !== 0) roots.push(qc / q); } }
    }
    return roots.filter((t) => { if (!(t > -1e-9 && t < 1 + 1e-9)) return false; const x = r(t), z = z0 + t * zd, v = ((x - R0) * (R1 - R0) + (z - Z0) * (Z1 - Z0)) / (l * l); return Math.abs(al * x + be * z - ga) < 1e-7 * l * size && v > -1e-6 && v < 1 + 1e-6; });
  };
  const E = edges2(sp.mesh);
  for (let e = 0; e < E.length; e += 3) {
    const P = E[e]!, Q = E[e + 1]!, M = E[e + 2]!, x0 = X[2 * P]!, y0 = X[2 * P + 1]!, x1 = X[2 * Q]!, y1 = X[2 * Q + 1]!;
    if (M < 0) { for (const t of chord(x0, y0, x1, y1)) push(t); continue; }
    const xm = X[2 * M]!, ym = X[2 * M + 1]!, bend = Math.hypot(xm - (x0 + x1) / 2, ym - (y0 + y1) / 2);
    if (bend < 1e-9 * Math.hypot(x1 - x0, y1 - y0)) { for (const t of chord(x0, y0, x1, y1)) push(t); continue; }
    // a curved edge: from its two chords by Newton on (position on the edge, position on the line)
    for (const [t0, h] of [...chord(x0, y0, xm, ym).map((t) => [t, 0.25] as const), ...chord(xm, ym, x1, y1).map((t) => [t, 0.75] as const)]) {
      let t = t0, u: number = h;
      for (let k = 0; k < 12; k++) {
        const N = [(1 - u) * (1 - 2 * u), u * (2 * u - 1), 4 * u * (1 - u)], dN = [4 * u - 3, 4 * u - 1, 4 - 8 * u], R = r(t) || 1e-300;
        const fx = N[0]! * x0 + N[1]! * x1 + N[2]! * xm - R, fy = N[0]! * y0 + N[1]! * y1 + N[2]! * ym - (z0 + t * zd), a1 = dN[0]! * x0 + dN[1]! * x1 + dN[2]! * xm, a2 = dN[0]! * y0 + dN[1]! * y1 + dN[2]! * ym, b1 = -(A * t + B) / R, b2 = -zd, det = a1 * b2 - a2 * b1;
        if (!(Math.abs(det) > 0)) break;
        u -= (fx * b2 - fy * b1) / det; t -= (a1 * fy - a2 * fx) / det;
      }
      push(Number.isFinite(t) && Math.abs(t - t0) < 0.1 ? t : t0);
    }
  }
  out.sort((x, y) => x - y);
  return Float64Array.from(out.filter((t, k) => k === 0 || t - out[k - 1]! > 1e-11));
}

/** Cut line through the body: per element piece in its copy; the same dataset as `cutLine` gives for the solution itself. */
export function lineIn(sp: Space, p0: readonly number[], p1: readonly number[], o: { n?: number; mode?: 'uniform' | 'crossing'; snap?: number } = {}): LineDataset {
  const D = sp.dim, L = locatorFor(sp.mesh), box = boxOf(sp.mesh), snap = o.snap ?? 0;
  if (p0.length !== D || p1.length !== D) throw new Error(`the ends of the line need ${D} coordinates`);
  const d = p1.map((v, k) => v - p0[k]!), length = Math.hypot(...d);
  if (!(length > 0)) throw new Error('the line has no length: its ends coincide');
  const at = (t: number) => p0.map((v, k) => v + t * d[k]!);
  type Piece = { a: number; b: number; o: number; i: number; c: number };
  const found: Piece[] = [];
  for (let a = 0; a < (sp.revolve ? sp.outer.length : 1); a++) for (let i = 0; i < sp.inner.length; i++) {
    let br: Float64Array;
    if (sp.revolve) br = revolvedCrossings(sp, a, i, p0, p1);
    else {
      const q0 = back(sp.inner[i]!, p0, D), q1 = back(sp.inner[i]!, p1, D);
      let t0 = 0, t1 = 1;
      for (let k = 0; k < D; k++) { const v = q1[k]! - q0[k]!, tol = 1e-9 * box.size, u = (box.lo[k]! - tol - q0[k]!) / v, w = (box.hi[k]! + tol - q0[k]!) / v; if (Math.abs(v) < 1e-300) { if (q0[k]! < box.lo[k]! - tol || q0[k]! > box.hi[k]! + tol) t1 = -1; } else { t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); } }
      if (t1 <= t0) continue;
      br = lineCrossings(sp.mesh, q0, q1);
    }
    for (let k = 0; k + 1 < br.length; k++) {
      const u = unplace(sp, a, i, at(0.5 * (br[k]! + br[k + 1]!))), hit = u && L.locate(u.q, snap);
      if (hit) found.push({ ...FRESH, a: br[k]!, b: br[k + 1]!, o: a, i, c: hit.cell });
    }
  }
  // a line along the border of two copies lies in both: each stretch counts once
  found.sort((p, q) => p.a - q.a || p.o - q.o || p.i - q.i);
  const pieces: Piece[] = [];
  let end = -1;
  for (const p of found) { if (p.b <= end + 1e-9) continue; pieces.push(p.a < end - 1e-9 ? { ...p, a: end } : p); end = p.b; }
  const fill = (ts: ReadonlyArray<readonly [number, Piece]>): MappedSet => {
    const ps = emptySet(sp, ts.length), ref = new Float64Array(3);
    ts.forEach(([t, p], j) => {
      const X = at(t), u = unplace(sp, p.o, p.i, X) ?? unplace(sp, p.o, p.i, at(t + (t < 0.5 * (p.a + p.b) ? 1 : -1) * 1e-9 * (p.b - p.a)));
      if (u && L.inCell(p.c, u.q, ref, 1e-7)) setPoint(ps, j, X, p.o, p.i, u, p.c, ref);
      else { const l = u && L.locate(u.q, Math.max(snap, 1e-6)); setPoint(ps, j, X, p.o, p.i, u, l ? l.cell : -1, l ? l.ref : null); }
    });
    ps.tangent = new Float64Array(D * ts.length);
    for (let j = 0; j < ts.length; j++) for (let k = 0; k < D; k++) ps.tangent[D * j + k] = d[k]! / length;
    return ps;
  };
  const gt = pieces.flatMap((p) => G3X.map((g) => [p.a + g * (p.b - p.a), p] as const));
  let points: PointSet, s: Float64Array;
  if (o.mode === 'crossing') { const ts = pieces.flatMap((p) => [p.a, 0.5 * (p.a + p.b), p.b].map((t) => [t, p] as const)); points = fill(ts); s = Float64Array.from(ts, ([t]) => t * length); }
  else {
    const n = o.n ?? 200, X = new Float64Array(D * n);
    if (!(Number.isInteger(n) && n >= 2)) throw new Error('the number of points on a line is an integer from 2');
    s = new Float64Array(n);
    for (let j = 0; j < n; j++) { X.set(at(j / (n - 1)), D * j); s[j] = (j / (n - 1)) * length; }
    points = locateIn(sp, X, { ...FRESH, snap });
    points.tangent = new Float64Array(D * n);
    for (let j = 0; j < D * n; j++) points.tangent[j] = d[j % D]! / length;
  }
  const quad: QuadSet = { points: fill(gt), w: Float64Array.from(pieces.flatMap((p) => G3W.map((w) => w * (p.b - p.a) * length))), s: Float64Array.from(gt, ([t]) => t * length), rdim: 1 };
  return { ...FRESH, kind: 'line', mesh: sp.mesh, p0: [...p0], p1: [...p1], length, covered: pieces.reduce((q, p) => q + (p.b - p.a) * length, 0), mode: o.mode ?? 'uniform', points, s, pieces: Float64Array.from(pieces.flatMap((p) => [p.a * length, p.b * length])), quad };
}

/** Set of mesh points (cells and reference coordinates given) put into one image at one azimuth. */
export function imageOf(sp: Space, ps: PointSet, o: number, i: number, phi: number): MappedSet {
  const D = sp.dim, d = sp.mesh.dim, X = new Float64Array(D * ps.n), g = sp.inner[i]!, G = sp.outer[o]!, c = Math.cos(phi), s = Math.sin(phi), p = [0, 0, 0];
  for (let j = 0; j < ps.n; j++) {
    for (let a = 0; a < d; a++) { let v = g.t[a]!; for (let b = 0; b < d; b++) v += g.R[d * a + b]! * ps.x[d * j + b]!; p[a] = v; }
    if (!sp.revolve) { for (let a = 0; a < D; a++) X[D * j + a] = p[a]!; continue; }
    const y = [p[0]! * c, p[0]! * s, p[1]!];
    for (let a = 0; a < 3; a++) X[3 * j + a] = G.R[3 * a]! * y[0]! + G.R[3 * a + 1]! * y[1]! + G.R[3 * a + 2]! * y[2]! + G.t[a]!;
  }
  return { ...FRESH, mesh: ps.mesh, n: ps.n, x: ps.x, cell: ps.cell, ref: ps.ref, map: { space: sp, X, outer: new Int32Array(ps.n).fill(o), inner: new Int32Array(ps.n).fill(i), phi: sp.revolve ? new Float64Array(ps.n).fill(phi) : null } };
}

/** Azimuths and weights of the integral over the sweep: exact for products of cos and sin up to order 31 on a full turn. */
export function sweepRule(sp: Space, m = 0): Array<[number, number]> {
  const rv = sp.revolve;
  if (!rv) return [[0, 1]];
  if (rv.sweep >= TAU - 1e-12) { const n = 32 + 8 * m; return Array.from({ length: n }, (_, k) => [rv.start + (TAU * (k + 0.5)) / n, TAU / n]); }
  // 8-point Gauss rule per part of at most 45 degrees (less for a high azimuthal order)
  const gx = [0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363], gw = [0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763];
  const parts = Math.ceil((rv.sweep / (Math.PI / 4)) * (1 + m / 4) - 1e-9), h = rv.sweep / parts, out: Array<[number, number]> = [];
  for (let p = 0; p < parts; p++) for (let k = 0; k < 4; k++) for (const s of [-1, 1]) out.push([rv.start + h * (p + 0.5 + 0.5 * s * gx[k]!), 0.5 * h * gw[k]!]);
  return out;
}
