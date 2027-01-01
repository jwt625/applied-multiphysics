// SPDX-License-Identifier: GPL-3.0-or-later
// Static path of a rubber body between rigid walls: Newton with line search in every step, steps that fail are halved,
// contact and friction by a penalty with augmentation. Formulation, tests and limits: DevLog/lanes/2026-12-29-rubber-ring.md.
import type { Mesh } from '@amp/spec/types';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { analyze, matVec } from '@amp/core/la/sparse';
import { gmres } from '@amp/core/la/gmres-real';
import { FRESH } from '@amp/spec/fresh';
import { NPC, facetsOn, nNodes } from '../common/mesh.ts';
import { cellPattern, restrict, type Csr } from '../common/scalar.ts';
import { blockPattern } from '../elastic/index.ts';
import { recorder, track } from '../common/convergence.ts';
import { RubberCells, type RubberConstants } from './cells.ts';
import { nearest, type Near, type Wall } from './wall.ts';

export interface RubberContact { id: string; /** boundaries of the rubber */ select: string[]; wall: Wall; friction: number; /** place of the wall before the first step, from where it is drawn */ start?: [number, number] }
/** Prescribed displacement of one component (0, 1) at nodes. */
export interface RubberHold { id: string; nodes: Int32Array; component: number }
/** State of the load at one step: place of every wall relative to the drawing, value of every hold (a number, or one per node). */
export interface RubberLoad { moves: Array<[number, number]>; holds: Array<number | Float64Array> }
export interface RubberProblem {
  mesh: Mesh; cells: Int32Array; law: RubberConstants; contacts: RubberContact[]; holds: RubberHold[]; loads: RubberLoad[];
  /** names of the steps for the curves */
  names?: string[];
  signal?: AbortSignal; progress?: (frac: number, text: string) => void;
}
/** Contact at the nodes of one condition at the end of a step. Tractions per reference and pressures per deformed length. */
export interface ContactState {
  id: string; nodes: Int32Array; pressure: Float64Array; shear: Float64Array; /** 1 = touches, 2 = slides */ state: Uint8Array;
  /** force of the rubber on the wall, N/m */ force: [number, number]; width: number; peak: number; penetration: number;
}
export interface RubberStep { u: Float64Array; inner: Float64Array; contacts: ContactState[]; /** force of each hold on the body along its component, N/m */ reactions: number[]; newton: number; parts: number; residual: number; spring: number }

/** Penalty stiffness of a node over the shear modulus. */
const STIFF = 100;
/** Soft spring of the whole body to the last balanced state, over the shear modulus. It holds the free movements of a
 *  body before it is wedged; every augmentation moves its rest place to the state just found, so its force dies out. */
const SPRING = 1e-5;
/** The spring may keep this share of the forces. */
const SPRING_TOL = 1e-8;
/** Newton ends at this residual over the size of the nodal forces. */
export const NEWTON_TOL = 1e-9;
/** Augmentation ends when the contact tractions change by less than this share. */
const AUGMENT_TOL = 1e-4;
/** Without friction a round body turns freely, and the corrections can swing between two places of its nodes for ever.
 *  After this many corrections the spring grows by GROW with each further one, which damps the swing, and may keep the
 *  share CALM_TOL of the forces, still far below what the mesh changes. */
const CALM_AFTER = 5, GROW = 10, CALM_TOL = 1e-6;
const MAX_NEWTON = 30, MAX_AUGMENT = 12, SMALLEST = 1 / 64;

interface Node { contact: number; v: number; w: number; eps: number; /** state at the last accepted step */ s0: number; chain0: number; t0: number; /** augmented tractions */ ln: number; lt: number; /** at the last evaluation */ tn: number; tt: number; g: number; s: number; chain: number; state: number }
class NotConverged extends Error {}

export class RubberSolver {
  readonly p: RubberProblem; readonly cells: RubberCells; readonly pat: Csr;
  private slots: Int32Array; private nodes: Node[] = []; private near: Near = { g: 0, s: 0, chain: 0, gx: 0, gy: 0, sx: 0, sy: 0, hg: [0, 0, 0], hs: [0, 0, 0] };
  private free: Uint8Array; private sub: ReturnType<typeof restrict>; private ldl: SupernodalLDLT; private spring: Float64Array; private diag: Int32Array;
  readonly size: number; readonly G: number; private edges: Array<{ nodes: number[] }> = [];
  newton = 0; linear = 0;
  get dof(): number { return this.sub.pat.n; }
  /** couplings of friction to pressure that make the matrix unsymmetric: row vector, column vector per node */
  private skew: Array<[number, number, number, number, number]> = [];

  constructor(p: RubberProblem) {
    this.p = p;
    const m = p.mesh, nn = nNodes(m);
    this.cells = new RubberCells(m, p.cells, p.law);
    const pat = this.pat = blockPattern(cellPattern(m), 2);
    this.slots = this.cells.slots(pat);
    this.diag = Int32Array.from({ length: pat.n }, (_, i) => { for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) if (pat.colidx[z] === i) return z; return -1; });
    const box = [Infinity, Infinity, -Infinity, -Infinity], active = new Uint8Array(nn);
    let G = 0;
    for (const c of p.cells) { G = Math.max(G, 2 * (p.law.c10[c]! + p.law.c01[c]!)); for (let a = 0; a < 6; a++) { const v = m.cells.conn[6 * c + a]!; active[v] = 1; for (let d = 0; d < 2; d++) { box[d] = Math.min(box[d]!, m.nodes[2 * v + d]!); box[2 + d] = Math.max(box[2 + d]!, m.nodes[2 * v + d]!); } } }
    this.G = G; this.size = Math.hypot(box[2]! - box[0]!, box[3]! - box[1]!);
    this.free = new Uint8Array(2 * nn);
    for (let v = 0; v < nn; v++) if (active[v]) { this.free[2 * v] = 1; this.free[2 * v + 1] = 1; }
    for (const h of p.holds) for (const v of h.nodes) this.free[2 * v + h.component] = 0;
    this.sub = restrict(pat, null, this.free);
    this.ldl = new SupernodalLDLT(analyze(this.sub.pat));
    const area = this.cells.nodeArea(), total = area.reduce((a, b) => a + b, 0);
    this.spring = area.map((a) => (SPRING * G * a) / total);
    p.contacts.forEach((c, k) => {
      const on = this.edge(c.select), w = weights(m.nodes, on);
      for (const [v, wv] of w) { if (!active[v]) throw new Error(`hyperelastic: contact '${c.id}' selects a boundary that does not belong to the rubber`); const o = c.start ?? [0, 0], q = nearest(c.wall, m.nodes[2 * v]! - o[0], m.nodes[2 * v + 1]! - o[1], this.near); this.nodes.push({ ...FRESH, contact: k, v, w: wv, eps: (STIFF * G) / wv, s0: q.s, chain0: q.chain, t0: 0, ln: 0, lt: 0, tn: 0, tt: 0, g: q.g, s: q.s, chain: q.chain, state: 0 }); }
    });
  }
  private edge(select: string[]): Array<{ nodes: number[] }> {
    const m = this.p.mesh, k = NPC[m.facets.type];
    if (k !== 3) throw new Error('hyperelastic: contact needs edges of second order');
    const l = facetsOn(m, select).map((f) => ({ ...FRESH, nodes: [m.facets.conn[k * f]!, m.facets.conn[k * f + 1]!, m.facets.conn[k * f + 2]!] }));
    this.edges.push(...l);
    return l;
  }

  /**
   * Residual (inner minus outer forces on every direction) at a state, and with K the tangent. The contact tractions of
   * the nodes are updated. Returns false when a cell is turned inside out.
   */
  evaluate(u: Float64Array, inner: Float64Array, start: Float64Array, load: RubberLoad, R: Float64Array, size: Float64Array | null, K?: Float64Array): boolean {
    R.fill(0); size?.fill(0); K?.fill(0);
    if (!this.cells.assemble(u, inner, R, size, K, this.slots)) return false;
    const X = this.p.mesh.nodes, q = this.near, zero = this.first ? 1e-12 * this.size : 0;
    for (let v = 0; v < this.spring.length; v++) if (this.spring[v]) for (let d = 0; d < 2; d++) { const i = 2 * v + d; R[i]! += this.hold * this.spring[v]! * (u[i]! - start[i]!); if (K) K[this.diag[i]!]! += this.hold * this.spring[v]!; }
    if (K) this.skew.length = 0;
    for (const n of this.nodes) {
      const c = this.p.contacts[n.contact]!, mv = load.moves[n.contact]!, i = 2 * n.v;
      nearest(c.wall, X[i]! + u[i]! - mv[0], X[i + 1]! + u[i + 1]! - mv[1], q);
      n.g = q.g; n.s = q.s; n.chain = q.chain;
      const tn = n.ln - n.eps * q.g;
      if (tn < -zero * n.eps) { n.tn = 0; n.tt = 0; n.state = 0; continue; }
      n.tn = Math.max(0, tn); n.state = 1; n.tt = 0;
      const limit = c.friction * n.tn;
      let slip = 0;
      if (c.friction > 0) {
        const trial = n.lt + (q.chain === n.chain0 ? n.eps * (q.s - n.s0) : 0);
        if (Math.abs(trial) > limit) { slip = Math.sign(trial); n.tt = slip * limit; n.state = 2; } else n.tt = trial;
      }
      const w = n.w, fx = w * (-n.tn * q.gx + n.tt * q.sx), fy = w * (-n.tn * q.gy + n.tt * q.sy);
      R[i]! += fx; R[i + 1]! += fy;
      if (size) { size[i]! += Math.abs(fx); size[i + 1]! += Math.abs(fy); }
      if (!K) continue;
      const e = w * n.eps, et = c.friction > 0 && !slip ? e : 0, a = -w * n.tn, b = w * n.tt;
      K[this.diag[i]!]! += e * q.gx * q.gx + et * q.sx * q.sx + a * q.hg[0] + b * q.hs[0];
      K[this.diag[i + 1]!]! += e * q.gy * q.gy + et * q.sy * q.sy + a * q.hg[2] + b * q.hs[2];
      const xy = e * q.gx * q.gy + et * q.sx * q.sy + a * q.hg[1] + b * q.hs[1];
      // x and y of a node stand side by side in the sorted rows
      K[this.diag[i]! + 1]! += xy; K[this.diag[i + 1]! - 1]! += xy;
      if (slip) { const f = -slip * c.friction * e; this.skew.push([i, f * q.sx, f * q.sy, q.gx, q.gy]); }
    }
    return true;
  }
  /** y += (unsymmetric part) x, full numbering. */
  addSkew(x: Float64Array, y: Float64Array): void { for (const [i, a, b, c, d] of this.skew) { const s = c * x[i]! + d * x[i + 1]!; y[i]! += a * s; y[i + 1]! += b * s; } }

  /** Solve K d = -R on the free directions, with d given on the held ones. */
  private step(K: Float64Array, R: Float64Array, d: Float64Array): void {
    const { sub, pat, free } = this, n = sub.pat.n, b = new Float64Array(n), full = new Float64Array(pat.n), out = new Float64Array(pat.n);
    let held = false;
    for (let i = 0; i < pat.n; i++) { full[i] = free[i] ? 0 : d[i]!; if (full[i]) held = true; }
    if (held) { matVec(pat, K, full, out); this.addSkew(full, out); }
    for (let i = 0; i < n; i++) b[i] = -R[sub.inv[i]!]! - out[sub.inv[i]!]!;
    const val = new Float64Array(sub.pat.nnz);
    for (let z = 0; z < val.length; z++) val[z] = K[sub.src[z]!]!;
    const f = this.ldl.factor(val, { ...FRESH, inertia: false });
    if (!f.ok) throw new NotConverged('the matrix is singular');
    let x: Float64Array;
    if (!this.skew.length) x = this.ldl.solve(b, new Float64Array(n));
    else {
      const wide = new Float64Array(pat.n), add = new Float64Array(pat.n);
      const op = (v: Float64Array, y: Float64Array): void => {
        matVec(sub.pat, val, v, y);
        for (const [i] of this.skew) for (let k = i; k < i + 2; k++) { const r = sub.map[k]!; wide[k] = r < 0 ? 0 : v[r]!; add[k] = 0; }
        this.addSkew(wide, add);
        const done = new Set<number>();
        for (const [i] of this.skew) if (!done.has(i)) { done.add(i); for (let k = i; k < i + 2; k++) { const r = sub.map[k]!; if (r >= 0) y[r]! += add[k]!; } }
      };
      const g = gmres(op, (v, z) => { this.ldl.solve(v, z); }, b, { tol: 1e-8, restart: 80, maxIter: 240 });
      this.linear += g.iterations;
      if (!(g.relres < 1e-4)) throw new NotConverged('the linear solve with friction did not converge');
      x = g.x;
    }
    for (let i = 0; i < n; i++) d[sub.inv[i]!] = x[i]!;
  }

  private residual(R: Float64Array, size: Float64Array): { r: number; scale: number } {
    let r = 0, s = 0;
    for (let i = 0; i < R.length; i++) { if (this.free[i]) r += R[i]! * R[i]!; s += size[i]! * size[i]!; }
    return { ...FRESH, r: Math.sqrt(r), scale: Math.max(Math.sqrt(s), 1e-14 * this.G * this.size) };
  }

  /** Newton at fixed augmented tractions. u and inner are changed in place; throws NotConverged. */
  private equilibrium(u: Float64Array, inner: Float64Array, start: Float64Array, load: RubberLoad, at: string): number {
    const n = this.pat.n, K = new Float64Array(this.pat.nnz), R = new Float64Array(n), size = new Float64Array(n), d = new Float64Array(n), di = new Float64Array(inner.length);
    const u1 = new Float64Array(n), i1 = new Float64Array(inner.length), tr = track('nonlinear', 'Balance of forces', 'residual over size of the nodal forces')?.begin(NEWTON_TOL, at) ?? null;
    const target = this.held(load);
    let last = Infinity;
    for (let it = 0; it < MAX_NEWTON; it++) {
      if (this.p.signal?.aborted) throw new Error('run cancelled');
      this.first = it === 0;
      const whole = this.evaluate(u, inner, start, load, R, size, K);
      this.first = false;
      if (!whole) { tr?.end(false); throw new NotConverged('a cell was turned inside out'); }
      const { r, scale } = this.residual(R, size);
      let gap = 0;
      for (const [i, v] of target) { d[i] = v - u[i]!; gap = Math.max(gap, Math.abs(d[i]!)); }
      last = r / scale;
      if (!Number.isFinite(last)) { tr?.end(false); throw new NotConverged('the forces left the range of numbers'); }
      tr?.push(Math.max(last, 1e-17));
      if (last <= NEWTON_TOL && gap <= 1e-13 * this.size) { tr?.end(true); this.lastSize = size; return last; }
      this.newton++;
      try { this.step(K, R, d); } catch (e) { tr?.end(false); throw e; }
      this.cells.innerStep(d, di);
      // line search on the work of the forces along the step; the held directions must arrive with the full step
      const work = (): number => { let s = 0; for (let i = 0; i < n; i++) if (this.free[i]) s += R[i]! * d[i]!; return s; };
      const g0 = work(), tryAt = (a: number): number | null => { for (let i = 0; i < n; i++) u1[i] = u[i]! + a * d[i]!; for (let i = 0; i < di.length; i++) i1[i] = inner[i]! + a * di[i]!; return this.evaluate(u1, i1, start, load, R, null) ? work() : null; };
      let a = 1, g = tryAt(1);
      for (let k = 0; g === null && k < 8; k++) { a /= 2; g = tryAt(a); }
      if (g === null) { tr?.end(false); throw new NotConverged('a cell was turned inside out'); }
      if (gap === 0 && g0 < 0 && g > -0.8 * g0) {
        // the work changed sign and grew: look for its zero between
        let lo = 0, glo = g0, hi = a, ghi = g;
        for (let k = 0; k < 6 && Math.abs(g) > 0.5 * Math.abs(g0); k++) {
          a = Math.min(Math.max(lo + ((hi - lo) * glo) / (glo - ghi), lo + 0.1 * (hi - lo)), hi - 0.1 * (hi - lo));
          const t = tryAt(a);
          if (t === null) { hi = a; ghi = Math.abs(g0); continue; }
          g = t;
          if (g < 0) { lo = a; glo = g; } else { hi = a; ghi = g; }
        }
      }
      for (let i = 0; i < n; i++) u[i]! += a * d[i]!;
      for (let i = 0; i < di.length; i++) inner[i]! += a * di[i]!;
    }
    tr?.end(false);
    throw new NotConverged(`the forces are not balanced after ${MAX_NEWTON} iterations (residual ${last.toExponential(1)})`);
  }
  private held(load: RubberLoad): Array<[number, number]> {
    const out = new Map<number, number>();
    this.p.holds.forEach((h, k) => { const val = load.holds[k]!; h.nodes.forEach((v, j) => out.set(2 * v + h.component, typeof val === 'number' ? val : val[j]!)); });
    return [...out];
  }

  /** One part of a step: balance, then augmentation until the contact tractions stand still. */
  private advance(u: Float64Array, inner: Float64Array, start: Float64Array, load: RubberLoad, at: string): number {
    for (const n of this.nodes) n.lt = n.t0;
    const rest = start.slice();
    for (let k = 0; ; k++) {
      this.hold = k < CALM_AFTER ? 1 : GROW ** (k - CALM_AFTER + 1);
      const res = this.equilibrium(u, inner, rest, load, at);
      this.share = this.springShare(u, rest);
      rest.set(u);
      let change = 0, all = 0;
      for (const n of this.nodes) { change += n.w * (Math.abs(n.tn - n.ln) + Math.abs(n.tt - n.lt)); all += n.w * n.tn; n.ln = n.tn; n.lt = n.tt; }
      if ((change <= AUGMENT_TOL * all || !all) && this.share <= (k < CALM_AFTER ? SPRING_TOL : CALM_TOL)) return res;
      if (k >= MAX_AUGMENT) throw new NotConverged('the contact tractions do not settle');
    }
  }

  private share = 0;
  /** factor on the soft spring */
  private hold = 1;
  /** first look at a new load: a node that just touches the wall counts as held by it */
  private first = false;
  /** Force of the spring over the size of the nodal forces of the last evaluation. */
  private springShare(u: Float64Array, rest: Float64Array): number {
    let a = 0, b = 0;
    for (let i = 0; i < u.length; i++) { a += Math.abs(this.hold * this.spring[i >> 1]! * (u[i]! - rest[i]!)); b += this.lastSize[i]!; }
    return b ? a / b : 0;
  }
  private lastSize = new Float64Array(0);

  *run(): Generator<RubberStep> {
    const p = this.p, n = this.pat.n, u = new Float64Array(n), inner = new Float64Array(5 * p.cells.length), prev = new Float64Array(n), prevInner = new Float64Array(inner.length);
    const zero: RubberLoad = { moves: p.contacts.map((c) => c.start ?? [0, 0]), holds: p.holds.map((h) => new Float64Array(h.nodes.length)) };
    const num = (v: number | Float64Array, j: number): number => (typeof v === 'number' ? v : v[j]!);
    const between = (a: RubberLoad, b: RubberLoad, f: number): RubberLoad => (f === 1 ? b : { ...FRESH, moves: a.moves.map((q, k) => [q[0] + f * (b.moves[k]![0] - q[0]), q[1] + f * (b.moves[k]![1] - q[1])]), holds: a.holds.map((q, k) => Float64Array.from(p.holds[k]!.nodes, (_, j) => num(q, j) + f * (num(b.holds[k]!, j) - num(q, j)))) });
    /** size of a load change, to scale the last change of the state for the first guess */
    const far = (a: RubberLoad, b: RubberLoad): number => Math.hypot(...a.moves.flatMap((q, k) => [b.moves[k]![0] - q[0], b.moves[k]![1] - q[1]]), ...a.holds.map((q, k) => { let s = 0; for (let j = 0; j < p.holds[k]!.nodes.length; j++) s = Math.max(s, Math.abs(num(b.holds[k]!, j) - num(q, j))); return s; }));
    let from = zero, fromAt = zero, reach = 0, dt = 1;
    for (let k = 0; k < p.loads.length; k++) {
      const to = p.loads[k]!, name = p.names?.[k] ?? `step ${k + 1}`, rec = recorder(), before = this.newton;
      if (rec) rec.at = name;
      let t = 0, parts = 0, residual = 0, good = 0, why = '';
      while (t < 1) {
        const h = Math.min(dt, 1 - t), end = t + h > 1 - 1e-12 ? 1 : t + h, load = between(from, to, end), u0 = u.slice(), in0 = inner.slice(), dist = far(fromAt, load), keep = this.nodes.map((q) => q.ln);
        const attempt = (guess: number): boolean => {
          for (let i = 0; i < n; i++) u[i] = u0[i]! + (this.free[i] ? guess * prev[i]! : 0);
          for (let i = 0; i < inner.length; i++) inner[i] = in0[i]! + guess * prevInner[i]!;
          this.nodes.forEach((q, i) => { q.ln = keep[i]!; });
          try { residual = this.advance(u, inner, u0, load, end < 1 || t > 0 ? `${name}, part up to ${(100 * end).toFixed(0)} %` : name); return true; }
          catch (e) { if (!(e instanceof NotConverged)) throw e; why = e.message; u.set(u0); inner.set(in0); return false; }
        };
        const guess = reach > 0 && dist > 0 ? Math.min(dist / reach, 4) : 0;
        if (!((guess && attempt(guess)) || attempt(0))) {
          dt = h / 2; good = 0;
          if (dt < SMALLEST) throw new Error(`hyperelastic: no balance found at ${name}: ${why}. Use smaller steps, a finer mesh at the contact, or less compression`);
          continue;
        }
        for (let i = 0; i < n; i++) prev[i] = u[i]! - u0[i]!;
        for (let i = 0; i < inner.length; i++) prevInner[i] = inner[i]! - in0[i]!;
        reach = dist; fromAt = load; t = end; parts++;
        for (const q of this.nodes) { q.s0 = q.s; q.chain0 = q.chain; q.t0 = q.tt; }
        if (++good >= 2 && dt < 1) { dt = Math.min(1, 2 * dt); good = 0; }
        p.progress?.((k + t) / p.loads.length, name);
      }
      from = to;
      yield this.finish(u, inner, to, this.newton - before, parts, residual);
    }
  }
  private finish(u: Float64Array, inner: Float64Array, load: RubberLoad, newton: number, parts: number, residual: number): RubberStep {
    const n = this.pat.n, R = new Float64Array(n), X = this.p.mesh.nodes, x = new Float64Array(X.length);
    // forces of the holds: what is left of the inner forces there, contact included
    this.cells.assemble(u, inner, R, null);
    for (let i = 0; i < n; i++) x[i] = X[i]! + u[i]!;
    const now = weights(x, this.edges), contacts = this.p.contacts.map((c, k): ContactState => {
      const on = this.nodes.filter((q) => q.contact === k), out: ContactState = { ...FRESH, id: c.id, nodes: Int32Array.from(on, (q) => q.v), pressure: new Float64Array(on.length), shear: new Float64Array(on.length), state: Uint8Array.from(on, (q) => (q.tn > 0 ? q.state : 0)), force: [0, 0], width: 0, peak: 0, penetration: 0 };
      on.forEach((q, j) => {
        if (!(q.tn > 0)) return;
        const mv = load.moves[k]!, i = 2 * q.v, r = nearest(c.wall, x[i]! - mv[0], x[i + 1]! - mv[1], this.near), here = now.get(q.v)!, fx = q.w * (-q.tn * r.gx + q.tt * r.sx), fy = q.w * (-q.tn * r.gy + q.tt * r.sy);
        out.force[0] += fx; out.force[1] += fy; R[i]! += fx; R[i + 1]! += fy;
        out.pressure[j] = (q.tn * q.w) / here; out.shear[j] = (q.tt * q.w) / here; out.width += here; out.peak = Math.max(out.peak, out.pressure[j]!); out.penetration = Math.max(out.penetration, -r.g);
      });
      return out;
    });
    const reactions = this.p.holds.map((h) => h.nodes.reduce((s, v) => s + R[2 * v + h.component]!, 0));
    return { ...FRESH, u: u.slice(), inner: inner.slice(), contacts, reactions, newton, parts, residual, spring: this.share };
  }
}

/** Length that belongs to each node of quadratic edges, by the three-point rule (1/6, 2/3, 1/6). */
export function weights(X: ArrayLike<number>, edges: ReadonlyArray<{ nodes: number[] }>): Map<number, number> {
  const out = new Map<number, number>(), seen = new Set<string>();
  for (const { nodes: [a, b, m] } of edges as ReadonlyArray<{ nodes: [number, number, number] }>) {
    const id = a < b ? `${a},${b}` : `${b},${a}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const at = (t: number): number => Math.hypot(...[0, 1].map((d) => (4 * t - 3) * X[2 * a + d]! + (4 * t - 1) * X[2 * b + d]! + (4 - 8 * t) * X[2 * m + d]!));
    for (const [v, w] of [[a, at(0) / 6], [m, (2 * at(0.5)) / 3], [b, at(1) / 6]] as const) out.set(v, (out.get(v) ?? 0) + w);
  }
  return out;
}
