// SPDX-License-Identifier: GPL-3.0-or-later
// Conjugate gradients with multigrid for a solid of tet10 cells, wholly on the graphics processor in 32 bit, inside
// corrections from a 64 bit residual on the processor. No matrix of the fine level is stored on either side.
// Cycle: Chebyshev smoothing (degree 2) on the fine level, linear cells on the corners, then smoothed aggregation with
// the rigid-body modes (la/amg-sa.mjs), inverse of the last level.

import { buildAMGSA, rigidBodyModes, type AMGLevel } from '@amp/core/la/amg-sa';
import { addProduct, cornerMatrix, diagonal, GEO, PGEO, POINTS, type Corners, type SolidCells } from './solid-cells.ts';
import { groupsOf, GpuFault, reported, Store, type GBuffer, type Kit, type Op } from './device.ts';
import * as W from './solid-kernels.ts';

const DEGREE = 2, RATIO = 8;
/** unknowns of the last level, which is solved with its inverse: with 800 the inverse took longer than the whole solve at 50,000 unknowns */
const LAST = 300;
/** ms of work handed over at once, so that pictures of the page are drawn in between and no browser takes the device for hung */
export const BATCH_MS = 15;

export interface Level { A: { n: number; rowptr: Int32Array; colidx: Int32Array; val: Float64Array }; dinv: Float64Array; P?: Required<AMGLevel>['P']; PT?: Required<AMGLevel>['PT']; inverse?: Float32Array }
export interface Hierarchy { corners: Corners; levels: Level[]; dinv: Float64Array }

/** Levels on the processor. held: 1 for each component (3 node + d) that a support holds. */
export function hierarchy(M: SolidCells, held: Uint8Array, last = LAST): Hierarchy {
  const corners = cornerMatrix(M, held), ns = rigidBodyModes(corners.inv, M.X, 3);
  const raw = buildAMGSA(corners.A, { ...ns, coarseMax: last, raw: true });
  const levels = raw.map((l): Level => {
    const dinv = l.d.map((v) => 1 / v);
    if (!l.P) {
      const n = l.A.n; if (!l.solve || n > 1500) throw new Error(`the coarsest level has ${n} unknowns`);
      const I = new Float32Array(n * n), u = new Float64Array(n), w = new Float64Array(n);
      for (let j = 0; j < n; j++) { u.fill(0); u[j] = 1; l.solve(u, w); for (let i = 0; i < n; i++) I[i * n + j] = w[i]!; }
      return { A: l.A, dinv, inverse: I };
    }
    return { A: l.A, dinv, P: l.P, PT: l.PT! };
  });
  const d = diagonal(M); for (let i = 0; i < d.length; i++) d[i] = held[i] ? 0 : 1 / d[i]!;
  return { corners, levels, dinv: d };
}

/** factors of the smoother for eigenvalues up to `hi` */
function chebyshev(hi: number): { first: number; next: Array<[number, number]> } {
  const lo = hi / RATIO, th = (hi + lo) / 2, de = (hi - lo) / 2, sg = th / de, next: Array<[number, number]> = []; let rho = 1 / sg;
  for (let k = 1; k < DEGREE; k++) { const r = 1 / (2 * sg - rho); next.push([r * rho, (2 * r) / de]); rho = r; }
  return { first: 1 / th, next };
}
const start = (i: number): number => Math.sin(1 + 1.7 * i);
const POWER = 14;

export interface Inner { x: Float32Array; iterations: number; history: number[]; scale: number }
type Product = (x: GBuffer, y: GBuffer, sub: boolean) => Op[];

export class SolidOnGpu {
  readonly kit: Kit; readonly store: Store; readonly M: SolidCells; readonly H: Hierarchy; private held: Uint8Array;
  private ops!: { start: Op[]; step: Op[]; cycle: Op[] };
  private v!: Record<'x' | 'r' | 'p' | 'q' | 'z' | 'w' | 'd', GBuffer>; private S!: GBuffer; private readS!: GBuffer; private readX!: GBuffer;
  /** stops every wait */
  private signal: AbortSignal | null | undefined;
  /** largest eigenvalue (with a margin) of each level, fine level first */
  tops: number[] = [];
  /** measured time of one iteration, ms */
  ms = Infinity; longest = 0;

  constructor(kit: Kit, M: SolidCells, held: Uint8Array, H: Hierarchy, signal?: AbortSignal | null) { this.signal = signal; this.kit = kit; this.M = M; this.H = H; this.held = held; this.store = new Store(kit); }
  free(): void { this.store.free(); }

  async setup(): Promise<void> {
    const { kit, store, M, H, held } = this, N = 3 * M.nn, G = (n: number): GBuffer => store.make(4 * n), D = kit.device;
    D.pushErrorScope('out-of-memory'); D.pushErrorScope('validation');
    let fine: Product, pre: Op[];
    try {
      const biggest = 120 * M.nc, most = Math.min(D.limits.maxBufferSize ?? 2 ** 28, D.limits.maxStorageBufferBindingSize ?? 2 ** 27);
      if (Math.max(biggest, ...H.levels.map((l) => 4 * l.A.val.length)) > most) throw new GpuFault('the model is too large for this graphics processor', '');
      const E = store.make(biggest), C = store.make(M.conn), curved = M.nc - M.ns, tens = M.law ? store.make(Float32Array.from(M.D)) : null;
      const cells: Array<(x: GBuffer) => Op> = [];
      if (M.ns) {
        const g = new Float32Array(12 * M.ns); for (let e = 0; e < M.ns; e++) for (let a = 0; a < GEO; a++) g[12 * e + a] = M.geo[GEO * e + a]!;
        const gb = store.make(g), u = store.params(M.ns), code = W.straightWgsl(!!tens); cells.push((x) => kit.op(code, [C, gb, x, E, u, ...(tens ? [tens] : [])], groupsOf(M.ns)));
      }
      if (curved) {
        const g = new Float32Array(12 * POINTS * curved);
        for (let e = 0; e < curved; e++) for (let q = 0; q < POINTS; q++) { const o = 12 * (POINTS * e + q), c = M.ns + e, l = M.law ? M.law[c]! : -1; for (let a = 0; a < PGEO; a++) g[o + a] = M.pgeo[PGEO * (POINTS * e + q) + a]!; g[o + 10] = M.lame[2 * c]!; g[o + 11] = l >= 0 ? -(1 + l) : M.lame[2 * c + 1]!; }
        const gb = store.make(g), u = store.params(curved, M.ns), code = W.curvedWgsl(!!tens); cells.push((x) => kit.op(code, [C, gb, x, E, u, ...(tens ? [tens] : [])], groupsOf(curved)));
      }
      const ptr = new Uint32Array(M.nn + 1), list = new Uint32Array(10 * M.nc); for (const v of M.conn) ptr[v + 1]!++; for (let i = 0; i < M.nn; i++) ptr[i + 1]! += ptr[i]!;
      if (list.length >= 2 ** 29) throw new GpuFault('the model is too large for it', '');
      { const at = ptr.slice(); for (let q = 0; q < list.length; q++) list[at[M.conn[q]!]!++] = 3 * q; }
      for (let i = 0; i < M.nn; i++) ptr[i] = (ptr[i]! | (held[3 * i]! << 29) | (held[3 * i + 1]! << 30) | (held[3 * i + 2]! << 31)) >>> 0;
      const P = store.make(ptr), Q = store.make(list), un = store.params(M.nn);
      fine = (x, y, sub) => [...cells.map((c) => c(x)), kit.op(W.gatherWgsl(sub), [P, Q, E, y, un], groupsOf(M.nn))];

      const v = (this.v = { x: G(N), r: G(N), p: G(N), q: G(N), z: G(N), w: G(N), d: G(N) }), S = (this.S = store.make(4 * (W.HIST + 32))), m = store.make(Float32Array.from(H.dinv)), uN = store.params(N);
      this.readS = store.reader(4 * (W.HIST + 32)); this.readX = store.reader(4 * N);
      const T = store.make(4 * Math.ceil(N / 4096)), uT = store.params(Math.ceil(N / 4096));
      const dot = (a: GBuffer, b: GBuffer, k: number): Op[] => [kit.op(W.dotWgsl, [a, b, T, uN], [Math.ceil(N / 4096)]), kit.op(W.sumWgsl(k), [T, S, uT], [1])];

      // middle nodes of each corner
      const c = H.corners, mp = new Uint32Array(c.nv + 1); for (let i = 0; i < M.nn; i++) if (c.ends[2 * i] !== c.ends[2 * i + 1]) { mp[c.ends[2 * i]! + 1]!++; mp[c.ends[2 * i + 1]! + 1]!++; } for (let i = 0; i < c.nv; i++) mp[i + 1]! += mp[i]!;
      const ml = new Uint32Array(Math.max(1, mp[c.nv]!)); { const at = mp.slice(); for (let i = 0; i < M.nn; i++) if (c.ends[2 * i] !== c.ends[2 * i + 1]) { ml[at[c.ends[2 * i]!]!++] = i; ml[at[c.ends[2 * i + 1]!]!++] = i; } }
      const I = store.make(c.id), ends = store.make(c.ends), cn = store.make(c.node), mP = store.make(mp), mQ = store.make(ml), uv = store.params(c.nv);

      const lev = H.levels.map((l) => ({ n: l.A.n, b: G(l.A.n), x: G(l.A.n), u: store.params(l.A.n) }));
      const rows = (A: { n: number; rowptr: Int32Array; colidx: Int32Array; val: Float64Array }): ((x: GBuffer, y: GBuffer, mode: '=' | '-') => Op) => { const p = store.make(A.rowptr), j = store.make(A.colidx), a = store.make(Float32Array.from(A.val)), u = store.params(A.n); return (x, y, mode) => kit.op(W.rowsWgsl(mode), [p, j, a, x, y, u], groupsOf(A.n)); };
      type Smooth = { n: number; m: GBuffer; d: GBuffer; mul: Product; f: GBuffer; next: GBuffer[] };
      const smoother = async (n: number, dinv: GBuffer, d: GBuffer, mul: Product): Promise<Smooth> => {
        const hi = await this.top(n, dinv, mul), k = chebyshev(hi); this.tops.push(hi); return { n, m: dinv, d, mul, f: store.params(n, 0, k.first), next: k.next.map(([a, b]) => store.params(n, a, b)) };
      };
      /** x from r; r is kept up to date when `keep` */
      const smooth = (s: Smooth, x: GBuffer, r: GBuffer, zero: boolean, keep: boolean): Op[] => [kit.op(W.firstWgsl(zero), [s.d, r, s.m, x, s.f], groupsOf(s.n)), ...s.next.flatMap((u) => [...s.mul(s.d, r, true), kit.op(W.nextWgsl, [s.d, r, s.m, x, u], groupsOf(s.n))]), ...(keep ? s.mul(s.d, r, true) : [])];

      await this.warm(fine(v.p, v.q, false));
      const f = await smoother(N, m, v.d, fine), sm: Array<Smooth | null> = [], ops: Array<{ P: ReturnType<typeof rows>; PT: ReturnType<typeof rows> } | null> = [];
      for (const [i, l] of H.levels.entries()) {
        if (l.inverse) { sm.push(null); ops.push(null); continue; }
        const A = rows(l.A); sm.push(await smoother(l.A.n, store.make(Float32Array.from(l.dinv)), G(l.A.n), (x, y, sub) => [A(x, y, sub ? '-' : '=')])); ops.push({ P: rows(l.P!), PT: rows(l.PT!) }); void i;
      }
      const down = (i: number): Op[] => {
        const l = lev[i]!, s = sm[i]; if (!s) return [kit.op(W.fullWgsl, [store.make(H.levels[i]!.inverse!), l.b, l.x, l.u], groupsOf(l.n))];
        const nx = lev[i + 1]!, o = ops[i]!;
        return [...smooth(s, l.x, l.b, true, true), o.PT(l.b, nx.b, '='), ...down(i + 1), o.P(nx.x, s.d, '='), kit.op(W.addWgsl, [l.x, s.d, l.u], groupsOf(l.n)), ...s.mul(s.d, l.b, true), ...smooth(s, l.x, l.b, false, false)];
      };
      pre = [kit.op(W.copyWgsl, [v.w, v.r, uN], groupsOf(N)), ...smooth(f, v.z, v.w, true, true), kit.op(W.restrictWgsl, [cn, mP, mQ, I, v.w, lev[0]!.b, uv], groupsOf(c.nv)), ...down(0),
        kit.op(W.prolongWgsl, [ends, I, lev[0]!.x, v.d, P, un], groupsOf(M.nn)), kit.op(W.addWgsl, [v.z, v.d, uN], groupsOf(N)), ...fine(v.d, v.w, true), ...smooth(f, v.z, v.w, false, false)];
      this.ops = {
        cycle: pre,
        start: [kit.op(W.zeroWgsl, [v.x, uN], groupsOf(N)), ...pre, ...dot(v.r, v.z, 0), kit.op(W.copyWgsl, [v.p, v.z, uN], groupsOf(N))],
        step: [...fine(v.p, v.q, false), ...dot(v.p, v.q, 1), kit.op(W.alphaWgsl, [S], [1]), kit.op(W.stepWgsl, [v.x, v.p, v.r, v.q, S, uN], groupsOf(N)), ...dot(v.r, v.r, 3), ...pre, ...dot(v.r, v.z, 2), kit.op(W.betaWgsl, [S], [1]), kit.op(W.turnWgsl, [v.p, v.z, S, uN], groupsOf(N))],
      };
    } finally {
      const bad = (await kit.wait(Promise.all([D.popErrorScope(), D.popErrorScope()]), this.signal)).find(Boolean);
      if (bad) throw reported(bad.message);
    }
    kit.check();
  }

  /** compiles the first kernels and waits, so that the first measured time is one of work */
  private async warm(ops: Op[]): Promise<void> { this.kit.submit(ops, (e) => e.copyBufferToBuffer(this.S, 0, this.readS, 0, this.readS.size)); await this.kit.map(this.readS, this.signal); this.readS.unmap(); }

  /** largest eigenvalue of D^-1 A by power steps, with a margin of 10 % */
  private async top(n: number, dinv: GBuffer, mul: Product): Promise<number> {
    const { kit, H } = this, tmp = new Store(kit), fine = n === 3 * this.M.nn && this.tops.length === 0, dv = fine ? H.dinv : null;
    try {
      const a = tmp.make(Float32Array.from({ length: n }, (_, i) => (dv && dv[i] === 0 ? 0 : start(i)))), b = tmp.make(4 * n), T = tmp.make(4 * Math.ceil(n / 4096)), S = tmp.make(16), u = tmp.params(n), uT = tmp.params(Math.ceil(n / 4096)), rd = tmp.reader(16);
      const one = [...mul(a, b, false), kit.op(W.scaleWgsl, [a, b, dinv, u], groupsOf(n))], norm = (k: number): Op[] => [kit.op(W.dotWgsl, [a, a, T, u], [Math.ceil(n / 4096)]), kit.op(W.sumWgsl(k), [T, S, uT], [1])];
      // one step at a time on a large model
      for (let k = 0; k < POWER - 2; k++) kit.submit(one);
      kit.submit([...one, ...norm(0), ...one, ...norm(1)], (e) => e.copyBufferToBuffer(S, 0, rd, 0, 16)); await kit.map(rd, this.signal); const v = new Float32Array(rd.getMappedRange().slice(0)); rd.unmap();
      const t = 1.1 * Math.sqrt(v[1]! / v[0]!); if (!(t > 0) || !Number.isFinite(t)) throw new GpuFault('it gave back numbers that are not finite'); return t;
    } finally { kit.bytes += 0; tmp.free(); }
  }

  private async scalars(): Promise<Float32Array> { await this.kit.map(this.readS, this.signal); const v = new Float32Array(this.readS.getMappedRange().slice(0)); this.readS.unmap(); return v; }
  /** hands `ops` over in pieces when one iteration is long */
  private hand(ops: Op[], ms: number, copy?: Parameters<Kit['submit']>[1]): void {
    const parts = Number.isFinite(ms) ? Math.min(ops.length, Math.max(1, Math.round(ms / BATCH_MS))) : 1, per = Math.ceil(ops.length / parts);
    for (let i = 0; i < ops.length; i += per) this.kit.submit(ops.slice(i, i + per), i + per >= ops.length ? copy : undefined);
  }

  /** the residual (3 per node, 0 where held) goes up, scaled to 1 */
  private load(r: Float64Array): number {
    let s = 0; for (const v of r) { const t = Math.abs(v); if (t > s) s = t; }
    const f = new Float32Array(r.length); for (let i = 0; i < f.length; i++) f[i] = r[i]! / s;
    this.store.write(this.v.r, f); return s;
  }
  private async read(b: GBuffer, scale: number): Promise<Float32Array> {
    this.kit.submit([], (e) => e.copyBufferToBuffer(b, 0, this.readX, 0, this.readX.size)); await this.kit.map(this.readX, this.signal); const o = new Float32Array(this.readX.getMappedRange().slice(0)); this.readX.unmap(); void scale; return o;
  }
  /** z = M^-1 r, one cycle */
  async cycle(r: Float64Array): Promise<Float64Array> { const s = this.load(r); this.kit.submit(this.ops.cycle); const z = await this.read(this.v.z, s); return Float64Array.from(z, (v) => v * s); }

  /** x with |r - A x| <= tol |r|, from 0. `tell(iteration, |r|/|r0|)` */
  async inner(r: Float64Array, tol: number, most: number, tell?: (k: number, rel: number) => void): Promise<Inner> {
    const scale = this.load(r); let bn = 0; for (const v of r) bn += (v / scale) ** 2; bn = Math.sqrt(bn);
    const S0 = new Float32Array(W.HIST + 32); S0[8] = (tol * bn) ** 2; this.store.write(this.S, S0); this.hand(this.ops.start, this.ms);
    let it = 0, rel = 1; const history: number[] = [];
    while (it < most) {
      this.signal?.throwIfAborted();
      // as many as fit into the time of a batch, and not many more than the fall of the residual asks for
      const fall = history.length > 1 ? Math.log(history.at(-1)!) / history.length : 0, left = fall < 0 ? Math.ceil((Math.log(tol) - Math.log(rel)) / fall) : 4;
      const k = Math.max(1, Math.min(32, most - it, Math.floor(BATCH_MS / this.ms) || 1, Math.max(1, left)));
      const t0 = performance.now(); for (let j = 0; j < k; j++) this.hand(this.ops.step, this.ms, j === k - 1 ? (e) => e.copyBufferToBuffer(this.S, 0, this.readS, 0, this.readS.size) : undefined);
      const S = await this.scalars(), dt = performance.now() - t0; this.longest = Math.max(this.longest, dt);
      if (S[6]! > 0) throw new GpuFault('the system is not positive definite in 32 bit');
      // the steps after the one that was good enough changed nothing (alphaWgsl)
      let done = false; for (let j = 0; j < k && !done; j++) {
        const rr = S[W.HIST + (it % 32)]!; rel = Math.sqrt(rr) / bn; history.push(rel); tell?.(++it, rel); done = rr <= Math.fround(S0[8]!);
        // very flat cells: the cycle no longer helps. Judged by the last 100 steps: in bending the residual first rises a
        // thousandfold and then falls (folding-table-load), so the start says nothing. At fixed steps, not at the ends of batches
        if (!done && it >= 200 && it % 10 === 0) { const f = Math.log(rel / history[it - 101]!) / 100; if (!(f < 0 && it + Math.log(tol / rel) / f <= 1.5 * most)) throw new GpuFault(`too many steps, the residual fell to ${rel.toPrecision(2)} in ${it}`); }
      }
      this.ms = this.ms === Infinity ? dt / k : 0.5 * (this.ms + dt / k);
      if (!Number.isFinite(rel) || rel > 1e6) throw new GpuFault('the iteration grew without limit');
      if (done) break;
    }
    this.kit.check();
    return { x: await this.read(this.v.x, scale), iterations: it, history, scale };
  }
}

/** The same cycle in 64 bit on the processor, for the check of a device and the tests. `tops`: eigenvalues of SolidOnGpu. */
export function cycle64(M: SolidCells, H: Hierarchy, tops: readonly number[], r0: Float64Array): Float64Array {
  const N = 3 * M.nn, c = H.corners;
  type Mul = (x: Float64Array, y: Float64Array, s: number) => void;
  const rows = (A: { n: number; rowptr: Int32Array; colidx: Int32Array; val: Float64Array }, x: Float64Array, y: Float64Array, s: number): void => { for (let i = 0; i < A.n; i++) { let t = 0; for (let q = A.rowptr[i]!; q < A.rowptr[i + 1]!; q++) t += A.val[q]! * x[A.colidx[q]!]!; y[i]! += s * t; } };
  const smooth = (n: number, mul: Mul, m: Float64Array, hi: number, x: Float64Array, r: Float64Array, keep: boolean): void => {
    const k = chebyshev(hi), d = new Float64Array(n); for (let i = 0; i < n; i++) { d[i] = k.first * m[i]! * r[i]!; x[i]! += d[i]!; }
    for (const [a, b] of k.next) { mul(d, r, -1); for (let i = 0; i < n; i++) { d[i] = a * d[i]! + b * m[i]! * r[i]!; x[i]! += d[i]!; } }
    if (keep) mul(d, r, -1);
  };
  const down = (l: number, b: Float64Array): Float64Array => {
    const L = H.levels[l]!, n = L.A.n, x = new Float64Array(n);
    if (L.inverse) { for (let i = 0; i < n; i++) { let t = 0; for (let j = 0; j < n; j++) t += L.inverse[i * n + j]! * b[j]!; x[i] = t; } return x; }
    const mul: Mul = (a, y, s) => rows(L.A, a, y, s); smooth(n, mul, L.dinv, tops[l + 1]!, x, b, true);
    const bc = new Float64Array(H.levels[l + 1]!.A.n); rows(L.PT!, b, bc, 1); const xc = down(l + 1, bc), d = new Float64Array(n); rows(L.P!, xc, d, 1);
    for (let i = 0; i < n; i++) x[i]! += d[i]!; mul(d, b, -1); smooth(n, mul, L.dinv, tops[l + 1]!, x, b, false); return x;
  };
  const mul: Mul = (x, y, s) => { addProduct(M, x, y, s); for (let i = 0; i < N; i++) if (H.dinv[i] === 0) y[i] = 0; };
  const z = new Float64Array(N), r = r0.slice(), bc = new Float64Array(c.A.n); smooth(N, mul, H.dinv, tops[0]!, z, r, true);
  for (let i = 0; i < M.nn; i++) for (let d = 0; d < 3; d++) { const a = c.id[3 * c.ends[2 * i]! + d]!, b = c.id[3 * c.ends[2 * i + 1]! + d]!; if (a >= 0) bc[a]! += 0.5 * r[3 * i + d]!; if (b >= 0) bc[b]! += 0.5 * r[3 * i + d]!; }
  const xc = down(0, bc), e = new Float64Array(N);
  for (let i = 0; i < M.nn; i++) for (let d = 0; d < 3; d++) { const a = c.id[3 * c.ends[2 * i]! + d]!, b = c.id[3 * c.ends[2 * i + 1]! + d]!; if (H.dinv[3 * i + d]) e[3 * i + d] = 0.5 * ((a >= 0 ? xc[a]! : 0) + (b >= 0 ? xc[b]! : 0)); }
  for (let i = 0; i < N; i++) z[i]! += e[i]!; mul(e, r, -1); smooth(N, mul, H.dinv, tops[0]!, z, r, false);
  return z;
}
