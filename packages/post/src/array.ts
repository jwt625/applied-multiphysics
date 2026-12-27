// SPDX-License-Identifier: GPL-3.0-or-later
// Array of the periodic cells of a solution (lane array-and-animate, 2026-12-27): the periods of the model's periodic
// conditions, the factor of a neighbouring cell, and the copies to draw. Convention of the solvers (common/bloch.ts):
// u(x + d) = u(x) exp(-j k.d) with the time factor exp(+j omega t), so the copy n = (n_1, n_2, ..) is
// u(x + sum n_i d_i) = u(x) prod f_i^n_i, f_i = exp(-j k.d_i).
// The factor comes from the wave vector the solver used at the step (band studies: the k of the field step; port
// periodic cells: the tangential wavenumber; else the factor between the two sides of the solved field), and it is
// always checked against the solved field at the paired nodes: a factor that does not fit is refused, never drawn.
// A real field without an imaginary part repeats only when its own values agree on both sides.

import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { pairPeriodicFaces, pairPeriodicNodes, pairTurnedFaces, periodicSelections, type SideTurn } from '@amp/mesh';
import { facetsOn } from '@amp/physics/common/mesh';
import { FRESH } from '@amp/spec/fresh';

export interface CellPeriod {
  /** periodic condition */
  id: string;
  /** translation of one side onto the other (m) */
  d: number[];
  /** paired nodes: node b[i] = node a[i] + d */
  a: Int32Array;
  b: Int32Array;
  /** the sides of a sector: node b[i] = node a[i] turned about an axis along z by 2 pi / sectors (then d is zero) */
  turn?: SideTurn;
}
export interface Factor { re: number; im: number }
export interface CellCopy extends Factor {
  /** index of the copy per direction (0 = the solved cell) */
  n: number[];
  /** translation of the copy (m); of a turned copy: of the point the copies are placed by (`turnedCopies`) */
  off: number[];
  /** cosine and sine of the turn about z of a copy of a sector: x -> x0 + off + turn(x - x0) */
  rot?: [number, number];
}
/** where the factors come from; `sides` = read from the two sides of the solved field */
export type FactorSource = 'bands' | 'port' | 'sides' | 'stated' | 'off';
export interface CellFactors { factors: Factor[]; source: FactorSource; /** wave vector (1/m) when the source states one */ k: number[] | null }

/** largest relative mismatch between the two sides that still counts as the same field (pair error of the mesh and solver) */
export const FIT_TOL = 1e-6;

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };

/** Periods of the cell: one per independent translation of the model's periodic conditions, in the order of the model. */
export function cellPeriods(spec: unknown, mesh: Mesh): CellPeriod[] {
  const out: CellPeriod[] = [], base: number[][] = [];
  for (const { id, select, turn } of periodicSelections((spec ?? {}) as Record<string, unknown>)) {
    if (turn) {
      if (out.some((p) => p.turn)) continue;
      try {
        const facets = facetsOn(mesh, select);
        if (mesh.dim === 3) { const p = pairTurnedFaces(mesh, facets, id); out.push({ ...FRESH, id, d: [0, 0, 0], a: p.a, b: p.b, turn: p.turn }); }
        else { const p = pairPeriodicNodes(mesh, facets, id, 1e-9, true); out.push({ ...FRESH, id, d: [0, 0], a: p.a, b: p.b, turn: p.sides.turn! }); }
      } catch { /* sides that do not fit: the solver says so */ }
      continue;
    }
    let p: { a: Int32Array; b: Int32Array; d: ArrayLike<number> };
    try {
      const facets = facetsOn(mesh, select);
      p = mesh.dim === 3 ? pairPeriodicFaces(mesh, facets, id) : pairPeriodicNodes(mesh, facets, id);
    } catch { continue; }
    const d = Array.from(p.d);
    // the part not spanned by the translations before (a second physics names the same pair again)
    const r = d.slice();
    for (const e of base) { const c = dot(r, e); for (let i = 0; i < r.length; i++) r[i]! -= c * e[i]!; }
    const l = Math.hypot(...r);
    if (!(l > 1e-6 * Math.hypot(...d))) continue;
    base.push(r.map((x) => x / l));
    out.push({ ...FRESH, id, d, a: p.a, b: p.b });
  }
  return out;
}

export const factorOf = (k: ArrayLike<number>, d: ArrayLike<number>): Factor => { const t = dot(k, d); return { re: Math.cos(t), im: -Math.sin(t) }; };

/** (x, y, ..) turned about z by the angle of cosine r[0] and sine r[1]; `back`: the other way */
export const turnZ = (v: ArrayLike<number>, r: readonly [number, number] | undefined, back = false): number[] => { const o = Array.from(v); if (r) { const s = back ? -r[1] : r[1]; o[0] = r[0] * v[0]! - s * v[1]!; o[1] = s * v[0]! + r[0] * v[1]!; } return o; };
/** a vector on side a as it stands on side b: turned with the sector */
const carried = (p: CellPeriod, f: Pair, n: number, j: number, of: ArrayLike<number>): number => {
  const c = f.components, T = p.turn;
  if (!T || c < 2 || j > 1) return of[c * n + j]!;
  return j ? T.sin * of[c * n]! + T.cos * of[c * n + 1]! : T.cos * of[c * n]! - T.sin * of[c * n + 1]!;
};

type Pair = { re: ArrayLike<number>; im: ArrayLike<number> | null; components: number };
const covers = (p: CellPeriod, f: Pair) => { const n = f.re.length / f.components; for (const x of p.b) if (x >= n) return false; for (const x of p.a) if (x >= n) return false; return p.a.length > 0; };

/** Best factor between the two sides of a nodal complex field, and what it leaves: |u_b - f u_a| over |u_a| + |u_b| (null: the field is zero there, or not nodal). */
export function sideFactor(p: CellPeriod, f: Pair): (Factor & { misfit: number }) | null {
  if (!covers(p, f)) return null;
  let sr = 0, si = 0, aa = 0, bb = 0, all = 0;
  const c = f.components, R = f.re, I = f.im;
  for (let i = 0; i < R.length; i++) all = Math.max(all, Math.abs(R[i]!), I ? Math.abs(I[i]!) : 0);
  for (let q = 0; q < p.a.length; q++) for (let j = 0; j < c; j++) {
    const b = c * p.b[q]! + j, ar = carried(p, f, p.a[q]!, j, R), ai = I ? carried(p, f, p.a[q]!, j, I) : 0, br = R[b]!, bi = I ? I[b]! : 0;
    sr += ar * br + ai * bi; si += ar * bi - ai * br; aa += ar * ar + ai * ai; bb += br * br + bi * bi;
  }
  if (!(aa > (1e-9 * all) ** 2 * p.a.length)) return null;
  const re = sr / aa, im = si / aa;
  return { ...FRESH, re, im, misfit: misfit(p, f, { ...FRESH, re, im })! };
}

/** |u_b - f u_a| over the larger of |u_a|, |u_b| (rms over the paired nodes); null when the field has no values there. */
export function misfit(p: CellPeriod, f: Pair, k: Factor): number | null {
  if (!covers(p, f)) return null;
  let e = 0, aa = 0, bb = 0, all = 0;
  const c = f.components, R = f.re, I = f.im;
  for (let i = 0; i < R.length; i++) all = Math.max(all, Math.abs(R[i]!), I ? Math.abs(I[i]!) : 0);
  for (let q = 0; q < p.a.length; q++) for (let j = 0; j < c; j++) {
    const b = c * p.b[q]! + j, ar = carried(p, f, p.a[q]!, j, R), ai = I ? carried(p, f, p.a[q]!, j, I) : 0, br = R[b]!, bi = I ? I[b]! : 0;
    e += (br - (k.re * ar - k.im * ai)) ** 2 + (bi - (k.re * ai + k.im * ar)) ** 2; aa += ar * ar + ai * ai; bb += br * br + bi * bi;
  }
  // a field that vanishes on the sides is measured against its size in the cell
  const ref = Math.max(aa, bb, (1e-3 * all) ** 2 * p.a.length);
  return ref > 0 ? Math.sqrt(e / ref) : 0;
}

/** The complex nodal field that carries the Bloch factor at a step (the first stored pair), or null. */
export function primaryPair(sol: Solution, step: number, mesh: Mesh): (Pair & { name: string }) | null {
  const nn = mesh.nodes.length / mesh.dim;
  for (const f of sol.fields) {
    if (!f.name.endsWith('_re') || (f.step ?? 0) !== step || f.space === 'DG0') continue;
    const im = sol.fields.find((x) => x.name === `${f.name.slice(0, -3)}_im` && (x.step ?? 0) === step && x.physics === f.physics);
    if (im && im.data.length === f.data.length && f.data.length <= nn * f.components) return { name: f.name.slice(0, -3), re: f.data, im: im.data, components: f.components };
  }
  return null;
}

interface Wave2 { bands?: { turn?: { sectors: number; m: number }; k?: number[][]; fieldSteps?: Array<{ step: number; k: number }> }; perFrequency?: Array<{ orders?: { kt?: number } }> }

/** Wave vector (1/m) the solver used at a step, when the solution states it. */
export function solvedWavevector(sol: Solution, step: number, periods: CellPeriod[]): { k: number[]; source: 'bands' | 'port' } | null {
  const w = (sol as unknown as { wave2d?: Wave2 }).wave2d, b = w?.bands;
  // of a sector the solution states the azimuthal number, not a wave vector (cellFactors)
  if (b?.turn) return null;
  if (b?.k) { const fs = b.fieldSteps?.find((x) => x.step === step), k = fs ? b.k[fs.k] : undefined; if (k) return { k: Array.from(k), source: 'bands' }; }
  const kt = w?.perFrequency?.[step]?.orders?.kt;
  if (typeof kt === 'number' && periods.length === 1) { const d = periods[0]!.d, l = Math.hypot(...d); return { k: d.map((x) => (kt * x) / l), source: 'port' }; }
  return null;
}

/**
 * Factors of a step, one per period. `phase`: 'floquet' (the wave vector the physics used), 'off' (plain repeat) or a
 * stated wave vector (1/m). `field`: the field to check against (default: the first stored complex field of the step).
 * An error is a sentence for the user.
 */
export function cellFactors(sol: Solution, step: number, mesh: Mesh, periods: CellPeriod[], phase: 'floquet' | 'off' | number[], field?: Pair | null): CellFactors | { error: string } {
  const T = periods.find((p) => p.turn);
  if (T && phase !== 'off') {
    if (periods.length > 1) return { error: 'a sector is repeated around its axis only' };
    if (Array.isArray(phase)) return { error: 'the copies of a sector carry the phase of its azimuthal number; a wave vector does not apply' };
    const t = (sol as unknown as { wave2d?: Wave2 }).wave2d?.bands?.turn, P = field ?? primaryPair(sol, step, mesh);
    if (t) {
      const w = (2 * Math.PI * t.m) / t.sectors, f = { ...FRESH, re: Math.cos(w), im: -Math.sin(w) }, e = P ? misfit(T, P, f) : null;
      if (e !== null && e > FIT_TOL) return { error: `the solved field does not repeat with the azimuthal number ${t.m} of this solution along '${T.id}' (mismatch ${e.toPrecision(2)})` };
      return { ...FRESH, factors: [f], source: 'bands', k: null };
    }
  }
  if (phase === 'off') return { ...FRESH, factors: periods.map(() => ({ re: 1, im: 0 })), source: 'off', k: null };
  if (Array.isArray(phase)) return { ...FRESH, factors: periods.map((p) => factorOf(phase, p.d)), source: 'stated', k: phase };
  const P = field ?? primaryPair(sol, step, mesh), known = solvedWavevector(sol, step, periods);
  if (known) {
    const factors = periods.map((p) => factorOf(known.k, p.d));
    if (P) for (const [i, p] of periods.entries()) { const e = misfit(p, P, factors[i]!); if (e !== null && e > FIT_TOL) return { error: `the solved field does not repeat with the wave vector of this step along '${p.id}' (mismatch ${e.toPrecision(2)})` }; }
    return { ...FRESH, factors, source: known.source, k: known.k };
  }
  // no complex field: a real solution has the same values on both sides (k = 0), or is checked by the caller
  if (!P) return { ...FRESH, factors: periods.map(() => ({ re: 1, im: 0 })), source: 'sides', k: null };
  const factors: Factor[] = [];
  for (const p of periods) {
    const f = sideFactor(p, P);
    if (!f) return { error: `the field is zero on the sides of '${p.id}', so its phase from cell to cell is not known` };
    if (f.misfit > FIT_TOL) return { error: `the two sides of '${p.id}' do not carry the same field up to one factor (mismatch ${f.misfit.toPrecision(2)})` };
    factors.push({ re: f.re, im: f.im });
  }
  return { ...FRESH, factors, source: 'sides', k: null };
}

/** Why a real field without an imaginary part cannot be repeated with these factors ('' when it can). */
export function realRepeat(f: FieldData, periods: CellPeriod[], factors: Factor[]): string {
  if (factors.every((x) => Math.hypot(x.re - 1, x.im) < FIT_TOL)) return '';
  const flat = factors.every((x) => Math.abs(Math.hypot(x.re, x.im) - 1) < FIT_TOL);
  if (flat && f.space !== 'DG0' && periods.every((p) => { const e = misfit(p, { re: f.data, im: null, components: f.components }, { re: 1, im: 0 }); return e !== null && e <= FIT_TOL; })) return '';
  // magnitudes stored per cell: the factor has modulus 1
  if (flat && f.space === 'DG0' && /^norm|_abs$|^mises/.test(f.name)) return '';
  const i = factors.findIndex((x) => Math.hypot(x.re - 1, x.im) >= FIT_TOL), deg = (Math.atan2(factors[i]!.im, factors[i]!.re) * 180) / Math.PI;
  return `${f.name} has no stored imaginary part, and a neighbouring cell differs by a phase of ${deg.toFixed(1)} deg`;
}

/** Copies of an array of `counts` cells per period, centred on the solved cell (one more on the positive side when even). */
export function cellCopies(counts: readonly number[], offsets: readonly number[][], factors: readonly Factor[]): CellCopy[] {
  let out: CellCopy[] = [{ ...FRESH, n: [], off: new Array<number>(offsets[0]?.length ?? 0).fill(0), re: 1, im: 0 }];
  offsets.forEach((d, i) => {
    const N = Math.max(1, Math.round(counts[i] ?? 1)), lo = -Math.floor((N - 1) / 2), f = factors[i] ?? { re: 1, im: 0 };
    const r = Math.hypot(f.re, f.im), t = Math.atan2(f.im, f.re);
    const next: CellCopy[] = [];
    for (let n = lo; n < lo + N; n++) for (const c of out) {
      const m = r ** n, re = m * Math.cos(n * t), im = m * Math.sin(n * t);
      next.push({ ...FRESH, n: [...c.n, n], off: c.off.map((x, j) => x + n * d[j]!), re: c.re * re - c.im * im, im: c.re * im + c.im * re });
    }
    out = next;
  });
  return out;
}

/** Copies of a sector around its axis, the solved one in the middle; `x0`: the point of the solved sector the copies are placed by (its middle). */
export function turnedCopies(count: number, T: SideTurn, f: Factor, x0: readonly number[]): CellCopy[] {
  const N = Math.min(T.sectors, Math.max(1, Math.round(count))), lo = -Math.floor((N - 1) / 2), t = Math.atan2(f.im, f.re), w = (2 * Math.PI) / T.sectors, out: CellCopy[] = [];
  for (let n = lo; n < lo + N; n++) {
    const rot: [number, number] = [Math.cos(n * w), Math.sin(n * w)], u = x0.map((x, i) => (i < 2 ? x - T.centre[i]! : 0)), v = turnZ(u, rot);
    out.push({ ...FRESH, n: [n], off: v.map((x, i) => x - u[i]!), rot, re: Math.cos(n * t), im: Math.sin(n * t) });
  }
  return out;
}

/** Copies whose cell box holds the point, the most central in its cell first (a point of a sheared cell lies in the box of two). */
export function copiesAt(x: readonly number[], copies: readonly CellCopy[], lo: readonly number[], hi: readonly number[]): CellCopy[] {
  const size = Math.max(...hi.map((h, i) => h - lo[i]!)), tol = 1e-9 * size;
  return copies.filter((c) => x.every((v, i) => v - c.off[i]! >= lo[i]! - tol && v - c.off[i]! <= hi[i]! + tol))
    .map((c) => ({ c, r: Math.hypot(...x.map((v, i) => (v - c.off[i]! - (lo[i]! + hi[i]!) / 2) / (hi[i]! - lo[i]! || 1))) })).sort((p, q) => p.r - q.r).map((p) => p.c);
}

/** |<p, q>|^2 / (|p|^2 |q|^2) of the cell-periodic parts p = u exp(+j k.x) of two Bloch modes on the same nodes: 1 = the same mode (to follow a branch over the wave vector). */
export function modeOverlap(nodes: ArrayLike<number>, dim: number, p: Pair, kp: ArrayLike<number>, q: Pair, kq: ArrayLike<number>): number {
  const c = p.components;
  if (q.components !== c || p.re.length !== q.re.length) return 0;
  let sr = 0, si = 0, pp = 0, qq = 0;
  for (let i = 0; i < p.re.length / c; i++) {
    let t = 0;
    for (let a = 0; a < dim; a++) t += ((kq[a] ?? 0) - (kp[a] ?? 0)) * nodes[dim * i + a]!;
    const cs = Math.cos(t), sn = Math.sin(t);
    for (let j = 0; j < c; j++) {
      const a = p.re[c * i + j]!, b = p.im ? p.im[c * i + j]! : 0, x0 = q.re[c * i + j]!, y0 = q.im ? q.im[c * i + j]! : 0, x = x0 * cs - y0 * sn, y = x0 * sn + y0 * cs;
      sr += a * x + b * y; si += a * y - b * x; pp += a * a + b * b; qq += x * x + y * y;
    }
  }
  return pp > 0 && qq > 0 ? (sr * sr + si * si) / (pp * qq) : 0;
}
