// SPDX-License-Identifier: GPL-3.0-or-later
// Stored heat for a heat capacity against temperature (DevLog/lanes/2026-12-30-heat-cp-of-t.md):
//   S_a(T) = int N_a rho H(T) dV,   H(T) = int cp dT,   tangent int N_a rho cp(T) N_b dV
// The time formulas of index.ts act on S, not on T. The shape functions add up to 1, so the sum of the step equations is
// the balance of the stored heat, whatever cp does within a step. H is known up to a constant, which no difference sees.

import type { Mesh } from '@amp/spec/types';
import { elementSlots } from '@amp/core/la/sparse';
import { NPC, nCells } from '../common/mesh.ts';
import { cellOrder, type Csr } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import type { KOfT } from './general.ts';

/** cp(T) in J/(kg K) and the density of the material, kg/m^3, which stays constant. */
export interface CapacityLaw { cp: KOfT; rho: number }
/** Law of each cell, -1 = the constant in rhoCp. */
export interface Capacity { cell: Int32Array; laws: CapacityLaw[] }

/** Widest piece of T, as the ratio of its ends, that is tried as one series. */
const RATIO = 1.1;
/** Degree of the series on a piece, and the largest error of int cp dT on it, relative to cp T. */
const N = 12, TOL = 1e-14;

/** H(T) and cp(T) of one curve: Chebyshev series of cp on pieces of T, halved until they follow the curve, integrated term by term. */
export class HeatContent {
  private f: KOfT; private lo: number; private hi: number;
  /** ends of the pieces (one more than pieces), H at these ends, series of cp and of its integral */
  private x: number[] = []; private h: number[] = []; private c: Float64Array[] = []; private s: Float64Array[] = [];
  private last = 0; private out = { H: 0, cp: 0 };
  constructor(cp: KOfT) { this.f = cp; this.lo = cp.range?.[0] ?? 0; this.hi = cp.range?.[1] ?? Infinity; }

  /** The same object on every call. NaN for temperatures at or below 0 K without a value there. */
  at(T: number): { H: number; cp: number } {
    const o = this.out, t = Math.min(this.hi, Math.max(this.lo, T));
    if (!(t > 0) || !Number.isFinite(t)) { o.H = o.cp = NaN; return o; }
    if (!this.x.length) { this.x.push(t); this.h.push(0); }
    while (t > this.x.at(-1)!) this.grow(true);
    while (t < this.x[0]!) this.grow(false);
    if (!this.c.length) this.grow(t < this.hi);
    const x = this.x;
    let i = this.last;
    if (!(i < this.c.length && t >= x[i]! && t <= x[i + 1]!)) { let a = 0, b = this.c.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (x[m]! <= t) a = m; else b = m - 1; } this.last = i = a; }
    const u = (2 * t - x[i]! - x[i + 1]!) / (x[i + 1]! - x[i]!);
    o.cp = clenshaw(this.c[i]!, u); o.H = this.h[i]! + clenshaw(this.s[i]!, u);
    if (T !== t) o.H += o.cp * (T - t);   // outside the stated range: the end value, only while iterating
    return o;
  }

  /** One more stretch above or below the known ones, up to the next kink of the curve. */
  private grow(up: boolean): void {
    const from = up ? this.x.at(-1)! : this.x[0]!, cuts = this.f.breaks ?? [];
    let to = up ? Math.min(from * RATIO, this.hi) : Math.max(from / RATIO, this.lo);
    for (const k of cuts) if (up ? k > from && k < to : k < from && k > to) to = k;
    const add = (a: number, b: number, depth: number): void => {   // from the known end outwards
      const c = this.fit(a, b);
      if (!c && depth < 60) { const m = (a + b) / 2; if (m > a && m < b) { if (up) { add(a, m, depth + 1); add(m, b, depth + 1); } else { add(m, b, depth + 1); add(a, m, depth + 1); } return; } }
      const q = c ?? Float64Array.from({ length: N + 1 }, (_, i) => (i ? 0 : this.f.value((a + b) / 2))), s = integral(q, (b - a) / 2), all = clenshaw(s, 1);
      if (up) { this.x.push(b); this.h.push(this.h.at(-1)! + all); this.c.push(q); this.s.push(s); }
      else { this.x.unshift(a); this.h.unshift(this.h[0]! - all); this.c.unshift(q); this.s.unshift(s); }
    };
    add(Math.min(from, to), Math.max(from, to), 0);
  }

  /** Series of cp on [a, b], null when it misses the curve between its own points. */
  private fit(a: number, b: number): Float64Array | null {
    const mid = (a + b) / 2, r = (b - a) / 2, n = N + 1, y = new Float64Array(n), c = new Float64Array(n);
    for (let j = 0; j < n; j++) y[j] = this.f.value(mid + r * Math.cos(Math.PI * (j + 0.5) / n));
    for (let k = 0; k < n; k++) { let s = 0; for (let j = 0; j < n; j++) s += y[j]! * Math.cos(Math.PI * k * (j + 0.5) / n); c[k] = s * (k ? 2 : 1) / n; }
    let top = 0; for (const v of y) top = Math.max(top, Math.abs(v));
    for (let j = 0; j <= n; j++) {
      const u = j === 0 ? 1 - 1e-9 : j === n ? 1e-9 - 1 : Math.cos(Math.PI * j / n), v = this.f.value(mid + r * u);
      if (!(Math.abs(v - clenshaw(c, u)) * (b - a) <= TOL * Math.max(top, Math.abs(v)) * b)) return null;
    }
    return c;
  }
}

function clenshaw(c: Float64Array, u: number): number {
  let p = 0, q = 0;
  for (let k = c.length - 1; k > 0; k--) { const t = 2 * u * p - q + c[k]!; q = p; p = t; }
  return u * p - q + c[0]!;
}
/** Series of the integral from the lower end, for a piece of half width r. */
function integral(c: Float64Array, r: number): Float64Array {
  const n = c.length, s = new Float64Array(n + 1), at = (k: number): number => (k < n ? c[k]! : 0);
  for (let k = 1; k <= n; k++) s[k] = r * ((k === 1 ? 2 : 1) * at(k - 1) - at(k + 1)) / (2 * k);
  let low = 0; for (let k = 1; k <= n; k++) low += k % 2 ? -s[k]! : s[k]!;
  s[0] = -low;
  return s;
}

const say = (v: number): string => `${Number(v.toPrecision(6))}`;

/** Assembles S(T) and its tangent on the cells of a capacity. */
export class Storage {
  /** first value of cp that is not positive, and first temperature outside the range of its curve, of the last assembly */
  bad?: string | undefined; badT?: number | undefined; outside?: string | undefined;
  private m: Mesh; private cells: Int32Array; private cap: Capacity; private slots: Int32Array; private w: Float64Array; private n: Float64Array; private nq: number; private content: HeatContent[];
  constructor(m: Mesh, mask: Uint8Array, pat: Csr, cap: Capacity) {
    const type = m.cells.type, nn = NPC[type], dim = m.dim, tab = shapeTable(type, defaultRule(type, type === 'hex8' ? 3 : 2 * cellOrder(m) + 2)), nq = tab.rule.n;
    this.m = m; this.cap = cap; this.slots = elementSlots(pat, m.cells.conn, nn) as Int32Array; this.n = tab.N; this.nq = nq;
    for (const l of cap.laws) if (!(l.rho > 0) || !Number.isFinite(l.rho)) throw new Error(`heat: the density must be positive where the heat capacity depends on temperature, got ${l.rho} kg/m^3`);
    const known = new Map<KOfT, HeatContent>(); this.content = cap.laws.map((l) => { let h = known.get(l.cp); if (!h) known.set(l.cp, h = new HeatContent(l.cp)); return h; });
    this.cells = Int32Array.from({ length: nCells(m) }, (_, c) => c).filter((c) => mask[c] && cap.cell[c]! >= 0);
    this.w = new Float64Array(this.cells.length * nq);
    const X = new Float64Array(nn * dim), G = new Float64Array(nn * dim);
    this.cells.forEach((c, i) => {
      gatherX(m.nodes, dim, m.cells.conn, c, nn, X);
      for (let q = 0; q < nq; q++) { let w = physGrad(tab, q, X, dim, G) * tab.rule.wts[q]!; if (m.axisym) { let r = 0; for (let a = 0; a < nn; a++) r += tab.N[q * nn + a]! * X[dim * a]!; w *= r; } this.w[i * nq + q] = w; }
    });
  }
  /** Adds `a` S(T) to R and `a` times the tangent to every matrix of `J`; a value of cp that is not positive gives NaN. */
  add(T: Float64Array, a: number, R: Float64Array, J: Array<Float64Array | null> = []): void {
    const { m, n, nq, w, slots } = this, conn = m.cells.conn, nn = NPC[m.cells.type], V = J.filter((v) => v !== null), Je = new Float64Array(nn * nn);
    this.bad = this.badT = this.outside = undefined;
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i]!, l = this.cap.cell[c]!, { cp, rho } = this.cap.laws[l]!, H = this.content[l]!, base = nn * c;
      Je.fill(0);
      for (let q = 0; q < nq; q++) {
        let t = 0; for (let b = 0; b < nn; b++) t += n[q * nn + b]! * T[conn[base + b]!]!;
        const v = H.at(t), g = cp.range, good = v.cp > 0 && Number.isFinite(v.H);
        if (!good) { this.badT ??= t; this.bad ??= `${cp.label} = ${say(cp.value(t))} J/(kg K) at ${say(t)} K in ${this.where(c)}`; }
        else if (g && !this.outside && (t < g[0] * (1 - 1e-9) || t > g[1] * (1 + 1e-9))) this.outside = `${say(t)} K in ${this.where(c)}; ${cp.label} is given from ${say(g[0])} to ${say(g[1])} K`;
        const f = good ? a * rho * w[i * nq + q]! : NaN, h = f * v.H, d = f * v.cp;
        for (let b = 0; b < nn; b++) {
          const Nb = n[q * nn + b]!; R[conn[base + b]!]! += h * Nb;
          if (V.length) for (let e = 0; e < nn; e++) Je[nn * b + e]! += d * Nb * n[q * nn + e]!;
        }
      }
      if (V.length) for (let z = 0, s = nn * nn * c; z < nn * nn; z++, s++) for (const M of V) M[slots[s]!]! += Je[z]!;
    }
  }
  private where(c: number): string { return this.m.entities.domains[this.m.cells.domain[c]!]?.id ?? 'a domain'; }
  /** Largest factor by which cp of a node changes from T to U. */
  change(T: Float64Array, U: Float64Array): number {
    const conn = this.m.cells.conn, nn = NPC[this.m.cells.type]; let r = 1;
    for (const c of this.cells) { const H = this.content[this.cap.cell[c]!]!; for (let b = 0; b < nn; b++) { const v = conn[nn * c + b]!; if (T[v] === U[v]) continue; const p = H.at(T[v]!).cp, q = H.at(U[v]!).cp; r = Math.max(r, p / q, q / p); } }
    return r;
  }
}
