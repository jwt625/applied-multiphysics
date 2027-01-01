// SPDX-License-Identifier: GPL-3.0-or-later
// Sparse complex LU without pivoting for the reduced Floquet systems of wave2d (DevLog-050 s.1.2). The reduced matrix
// Q^T A P is structurally symmetric but neither symmetric nor Hermitian, so the complex LDL^T of @amp/core does not
// apply. Reverse Cuthill-McKee ordering (pseudo-peripheral start, George and Liu 1979), envelope (skyline) storage
// A = L U with L unit lower (rows) and U upper (columns, diagonal separate), Crout order. Small pivots are perturbed
// statically (counted) and the solve is followed by iterative refinement on the unfactored matrix. Unit cells are
// small (10^3..10^4 unknowns), so the envelope cost n * bandwidth^2 stays modest. Deterministic.
// The factor is made in 32 bit where that pays (@amp/core la/precision); the solution is then corrected by a 64 bit
// residual to 1e-7 or better, and a 64 bit factor takes over when that does not converge.

import { getPrecision, minFlops32, noteFactor, noteSolve } from '@amp/core/la/precision';
import { correct } from '@amp/core/la/solver32';
import { envelopeMemory, type EnvelopeMemory } from '@amp/core/la/wasm/envelope32';
import { simd32 } from '@amp/core/la/wasm/front32';
import type { Csr } from './kernel.ts';

/** Reverse Cuthill-McKee permutation (perm[new] = old) of a structurally symmetric pattern. */
export function rcm(p: Csr): Int32Array {
  const n = p.n;
  const deg = new Int32Array(n);
  for (let i = 0; i < n; i++) deg[i] = p.rowptr[i + 1]! - p.rowptr[i]!;
  const seen = new Uint8Array(n);
  const order: number[] = [];
  const levels = (s: number, mark: Uint8Array): { last: number[]; depth: number; nodes: number[] } => {
    const lv = new Int32Array(n).fill(-1);
    lv[s] = 0;
    const q = [s];
    let h = 0, depth = 0;
    while (h < q.length) {
      const i = q[h++]!;
      for (let k = p.rowptr[i]!; k < p.rowptr[i + 1]!; k++) {
        const j = p.colidx[k]!;
        if (lv[j] === -1 && !mark[j]) { lv[j] = lv[i]! + 1; depth = Math.max(depth, lv[j]!); q.push(j); }
      }
    }
    return { last: q.filter((i) => lv[i] === depth), depth, nodes: q };
  };
  for (let s0 = 0; s0 < n; s0++) {
    if (seen[s0]) continue;
    // component: start at its minimum-degree node, then pseudo-peripheral search
    const comp = levels(s0, seen).nodes;
    let s = comp.reduce((a, b) => (deg[b]! < deg[a]! || (deg[b] === deg[a] && b < a) ? b : a), comp[0]!);
    let L = levels(s, seen);
    for (let it = 0; it < 8; it++) {
      const cand = L.last.reduce((a, b) => (deg[b]! < deg[a]! || (deg[b] === deg[a] && b < a) ? b : a), L.last[0]!);
      const L2 = levels(cand, seen);
      if (L2.depth <= L.depth) break;
      s = cand; L = L2;
    }
    // Cuthill-McKee BFS, neighbours by increasing degree
    const q = [s];
    seen[s] = 1;
    let h = 0;
    while (h < q.length) {
      const i = q[h++]!;
      const nb: number[] = [];
      for (let k = p.rowptr[i]!; k < p.rowptr[i + 1]!; k++) { const j = p.colidx[k]!; if (!seen[j]) { seen[j] = 1; nb.push(j); } }
      nb.sort((a, b) => deg[a]! - deg[b]! || a - b);
      q.push(...nb);
    }
    order.push(...q);
  }
  return Int32Array.from(order.reverse());
}

/**
 * Factor-storage budget of the envelope LU: 1 GiB. A design limit of this solver (half of the 2 GB per-process memory
 * rule of the project), not a property of the method; it counts the L, U and D arrays only (32 B per envelope entry,
 * 16 B per unknown), not the reduced matrix or the right-hand sides.
 */
export const ENVELOPE_LU_MAX_BYTES = 2 ** 30;

export class EnvelopeLU {
  readonly n: number;
  readonly perm: Int32Array;
  readonly iperm: Int32Array;
  readonly first: Int32Array;
  readonly ptr: Int32Array;
  Lr!: Float64Array; Li!: Float64Array; Ur!: Float64Array; Ui!: Float64Array; Dr!: Float64Array; Di!: Float64Array;
  nPerturbed = 0;
  readonly envelope: number;
  readonly pat: Csr;
  /** operations of the factor, as symbolic.flops of a real factor counts them */
  private work = 0;
  private f32: { mem: EnvelopeMemory; s: Float64Array; re: Float64Array; im: Float64Array } | null = null;
  private was32 = false;

  constructor(pat: Csr, o: { maxBytes?: number } = {}) {
    this.pat = pat;
    const n = pat.n;
    this.n = n;
    this.perm = rcm(pat);
    this.iperm = new Int32Array(n);
    for (let i = 0; i < n; i++) this.iperm[this.perm[i]!] = i;
    this.first = new Int32Array(n);
    for (let ni = 0; ni < n; ni++) {
      const i = this.perm[ni]!;
      let f = ni;
      for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) f = Math.min(f, this.iperm[pat.colidx[k]!]!);
      this.first[ni] = f;
    }
    // size estimate before any factor allocation (summed in a double: an Int32 pointer would overflow first)
    let env = 0;
    for (let i = 0; i < n; i++) { const w = i - this.first[i]!; env += w; this.work += 2 * w * w; }
    const bytes = 32 * env + 16 * n, limit = o.maxBytes ?? ENVELOPE_LU_MAX_BYTES;
    if (bytes > limit) {
      const mib = (b: number) => (b / 2 ** 20).toFixed(1);
      throw new Error(`periodic cell: the envelope LU of the reduced system (${n} unknowns, ${env} envelope entries) needs an estimated factor storage ${mib(bytes)} MiB, over the limit ${mib(limit)} MiB (a design limit of this solver that keeps one run inside 2 GB of memory). Use a coarser mesh or a smaller unit cell`);
    }
    this.ptr = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) this.ptr[i + 1] = this.ptr[i]! + (i - this.first[i]!);
    this.envelope = this.ptr[n]!;
  }

  /** Factor A (values on `pat`); 32 bit from a tenth of the operations of other factors on, because the 64 bit loops here are JavaScript. */
  factor(Are: Float64Array, Aim: Float64Array): void {
    if (!this.was32 && getPrecision() === 'auto' && simd32() && 40 * this.work >= minFlops32()) { if (this.factor32(Are, Aim)) { noteFactor(32); return; } this.was32 = true; }
    this.f32 = null;
    noteFactor(64, this.was32);
    this.factor64(Are, Aim);
  }
  private factor32(Are: Float64Array, Aim: Float64Array): boolean {
    const { n, pat, first, ptr, perm, iperm } = this, s = new Float64Array(n), { mem } = (this.f32 ??= { mem: envelopeMemory(n, this.envelope, first, ptr), s, re: Are, im: Aim }), { H, L, e, D } = mem;
    Object.assign(this.f32, { s, re: Are, im: Aim });
    // rows and columns scaled alike by powers of two, which changes no digit (as ScaledMatrix of @amp/core)
    const e2 = new Float64Array(n), size = (k: number): number => Math.max(Math.abs(Are[k]!), Math.abs(Aim[k]!));
    for (let i = 0; i < n; i++) { let d = 0, m = 0; for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) { const a = size(k); if (!Number.isFinite(a)) return false; m = Math.max(m, a); if (pat.colidx[k] === i) d = a; } if (!m) return false; e2[i] = -Math.log2(d || m) / 2; }
    for (let sweep = 0; sweep < 12; sweep++) {
      let worst = 0;
      const g = new Float64Array(n);
      for (let i = 0; i < n; i++) { let m = -Infinity; for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) { const a = size(k); if (a) m = Math.max(m, Math.log2(a) + e2[i]! + e2[pat.colidx[k]!]!); } g[i] = m; worst = Math.max(worst, Math.abs(m)); }
      for (let i = 0; i < n; i++) e2[i]! -= g[i]! / 2;
      if (worst < 2) break;
    }
    for (let i = 0; i < n; i++) s[i] = 2 ** Math.round(e2[i]!);
    H.fill(0, L, D + 2 * n);
    for (let ni = 0; ni < n; ni++) {
      const i = perm[ni]!;
      for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) {
        const c = pat.colidx[k]!, nj = iperm[c]!, f = s[i]! * s[c]!, at = nj === ni ? D + ni : nj < ni ? L + ptr[ni]! + nj - first[ni]! : L + 2 * e + ptr[nj]! + ni - first[nj]!;
        H[at] = Are[k]! * f; H[at + (nj === ni ? n : e)] = Aim[k]! * f;
      }
    }
    H[mem.lim] = 1e-7;
    mem.ex.factor(n, 4 * L, 4 * e, 4 * D, 4 * mem.first, 4 * mem.ptr, 4 * mem.lim);
    for (let i = 0; i < 2 * n; i++) if (!Number.isFinite(H[D + i]!)) return false;
    this.nPerturbed = 0;   // a lifted pivot changes the factor only: every solution is corrected with the matrix itself
    return true;
  }
  /** Corrected solution from the 32 bit factor, or null. */
  private solve32(br: Float64Array, bi: Float64Array): { re: Float64Array; im: Float64Array; steps: number } | null {
    const { n, pat, perm } = this, { mem, s, re, im } = this.f32!, { H, y } = mem, b = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) { b[i] = s[i]! * br[i]!; b[n + i] = s[i]! * bi[i]!; }
    const A = { multiply: (x: Float64Array, o: Float64Array): void => {
      for (let i = 0; i < n; i++) { let p = 0, q = 0; for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) { const c = pat.colidx[k]!, f = s[c]!, u = re[k]! * f, v = im[k]! * f; p += u * x[c]! - v * x[n + c]!; q += u * x[n + c]! + v * x[c]!; } o[i] = s[i]! * p; o[n + i] = s[i]! * q; }
    } };
    const M = { apply: (r: readonly Float64Array[], z: readonly Float64Array[]): void => r.forEach((v, k) => {
      let a = 0; for (let i = 0; i < 2 * n; i++) a = Math.max(a, Math.abs(v[i]!));
      const g = a > 0 ? 1 / a : 0, o = z[k]!;
      for (let i = 0; i < n; i++) { const c = perm[i]!; H[y + i] = v[c]! * g; H[y + n + i] = v[n + c]! * g; }
      mem.ex.solve(n, 4 * mem.L, 4 * mem.e, 4 * mem.D, 4 * mem.first, 4 * mem.ptr, 4 * y);
      for (let i = 0; i < n; i++) { const c = perm[i]!; o[c] = H[y + i]! * a; o[n + c] = H[y + n + i]! * a; }
    }) };
    const got = correct(A, M, 2 * n, [b]);
    if (!got) return null;
    noteSolve(got.rounds, got.correction);
    const x = got.x[0]!;
    return { re: Float64Array.from(s, (f, i) => f * x[i]!), im: Float64Array.from(s, (f, i) => f * x[n + i]!), steps: got.rounds };
  }
  private factor64(Are: Float64Array, Aim: Float64Array): void {
    const { n, pat, first, ptr, perm, iperm } = this;
    const E = this.envelope;
    const Lr = new Float64Array(E), Li = new Float64Array(E), Ur = new Float64Array(E), Ui = new Float64Array(E);
    const Dr = new Float64Array(n), Di = new Float64Array(n);
    let amax = 0;
    for (let ni = 0; ni < n; ni++) {
      const i = perm[ni]!;
      for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) {
        const nj = iperm[pat.colidx[k]!]!;
        const ar = Are[k]!, ai = Aim[k]!;
        amax = Math.max(amax, Math.abs(ar), Math.abs(ai));
        if (nj === ni) { Dr[ni] = ar; Di[ni] = ai; }
        else if (nj < ni) { const s = ptr[ni]! + (nj - first[ni]!); Lr[s] = ar; Li[s] = ai; }   // A(ni, nj), row ni of L
        else { const s = ptr[nj]! + (ni - first[nj]!); Ur[s] = ar; Ui[s] = ai; }   // A(ni, nj), nj > ni: column nj of U
      }
    }
    const tiny = 1e-14 * amax;
    let nPert = 0;
    for (let i = 0; i < n; i++) {
      const fi = first[i]!, pi = ptr[i]!;
      for (let j = fi; j < i; j++) {
        const fj = first[j]!, pj = ptr[j]!;
        const k0 = Math.max(fi, fj);
        // L(i, j) = (A(i, j) - sum_k L(i, k) U(k, j)) / U(j, j);  U(j, i) = A(j, i) - sum_k L(j, k) U(k, i)
        let sr = 0, si = 0, tr = 0, ti = 0;
        for (let k = k0; k < j; k++) {
          const lir = Lr[pi + k - fi]!, lii = Li[pi + k - fi]!, ukjr = Ur[pj + k - fj]!, ukji = Ui[pj + k - fj]!;
          sr += lir * ukjr - lii * ukji; si += lir * ukji + lii * ukjr;
          const ljr = Lr[pj + k - fj]!, lji = Li[pj + k - fj]!, ukir = Ur[pi + k - fi]!, ukii = Ui[pi + k - fi]!;
          tr += ljr * ukir - lji * ukii; ti += ljr * ukii + lji * ukir;
        }
        const ui = pi + j - fi;
        Ur[ui] = Ur[ui]! - tr; Ui[ui] = Ui[ui]! - ti;
        const ar = Lr[ui]! - sr, ai = Li[ui]! - si, dr = Dr[j]!, di = Di[j]!, dd = dr * dr + di * di;
        Lr[ui] = (ar * dr + ai * di) / dd; Li[ui] = (ai * dr - ar * di) / dd;
      }
      let sr = 0, si = 0;
      for (let k = fi; k < i; k++) {
        const lr = Lr[pi + k - fi]!, li = Li[pi + k - fi]!, ur = Ur[pi + k - fi]!, uim = Ui[pi + k - fi]!;
        sr += lr * ur - li * uim; si += lr * uim + li * ur;
      }
      Dr[i] = Dr[i]! - sr; Di[i] = Di[i]! - si;
      if (Math.hypot(Dr[i]!, Di[i]!) < tiny) { Dr[i] = tiny; Di[i] = 0; nPert++; }
    }
    Object.assign(this, { Lr, Li, Ur, Ui, Dr, Di });
    this.nPerturbed = nPert;
  }

  /** From the 32 bit factor; null after a 64 bit one took its place. */
  private corrected(br: Float64Array, bi: Float64Array): { re: Float64Array; im: Float64Array; steps: number } | null {
    const x = this.solve32(br, bi);
    if (x) return x;
    const { re, im } = this.f32!;
    this.f32 = null; this.was32 = true;
    noteFactor(64, true);
    this.factor64(re, im);
    return null;
  }

  /** x = (LU)^-1 b in the original numbering. */
  solve(br: Float64Array, bi: Float64Array): { re: Float64Array; im: Float64Array } {
    if (this.f32) { const x = this.corrected(br, bi); if (x) return { re: x.re, im: x.im }; }
    const { n, first, ptr, perm, Lr, Li, Ur, Ui, Dr, Di } = this;
    const yr = new Float64Array(n), yi = new Float64Array(n);
    for (let i = 0; i < n; i++) { yr[i] = br[perm[i]!]!; yi[i] = bi[perm[i]!]!; }
    for (let i = 0; i < n; i++) {
      const fi = first[i]!, pi = ptr[i]!;
      let sr = 0, si = 0;
      for (let k = fi; k < i; k++) { const lr = Lr[pi + k - fi]!, li = Li[pi + k - fi]!; sr += lr * yr[k]! - li * yi[k]!; si += lr * yi[k]! + li * yr[k]!; }
      yr[i] = yr[i]! - sr; yi[i] = yi[i]! - si;
    }
    for (let i = n - 1; i >= 0; i--) {
      const dr = Dr[i]!, di = Di[i]!, dd = dr * dr + di * di;
      const xr = (yr[i]! * dr + yi[i]! * di) / dd, xi = (yi[i]! * dr - yr[i]! * di) / dd;
      yr[i] = xr; yi[i] = xi;
      const fi = first[i]!, pi = ptr[i]!;
      for (let k = fi; k < i; k++) { const ur = Ur[pi + k - fi]!, uim = Ui[pi + k - fi]!; yr[k] = yr[k]! - (ur * xr - uim * xi); yi[k] = yi[k]! - (ur * xi + uim * xr); }
    }
    const xr = new Float64Array(n), xi = new Float64Array(n);
    for (let i = 0; i < n; i++) { xr[perm[i]!] = yr[i]!; xi[perm[i]!] = yi[i]!; }
    return { re: xr, im: xi };
  }

  /** Solve with iterative refinement against the unfactored matrix; relative residual ||b - A x|| / ||b||. */
  solveRefined(Are: Float64Array, Aim: Float64Array, br: Float64Array, bi: Float64Array, maxSteps = 3, tol = 1e-13): { re: Float64Array; im: Float64Array; relResidual: number; steps: number } {
    const { n, pat } = this, got = this.f32 && this.corrected(br, bi);
    const x = got ? { re: got.re, im: got.im } : this.solve(br, bi);
    let bn = 0;
    for (let i = 0; i < n; i++) bn += br[i]! ** 2 + bi[i]! ** 2;
    bn = Math.sqrt(bn) || 1;
    const rr = new Float64Array(n), ri = new Float64Array(n);
    let rel = Infinity, steps = 0;
    const begun = got ? got.steps : 0;
    if (got) { maxSteps = 2; tol = Math.max(tol, 1e-11); }
    for (;;) {
      let s = 0;
      for (let i = 0; i < n; i++) {
        let ar = br[i]!, ai = bi[i]!;
        for (let k = pat.rowptr[i]!; k < pat.rowptr[i + 1]!; k++) {
          const j = pat.colidx[k]!, vr = Are[k]!, vi = Aim[k]!;
          ar -= vr * x.re[j]! - vi * x.im[j]!; ai -= vr * x.im[j]! + vi * x.re[j]!;
        }
        rr[i] = ar; ri[i] = ai; s += ar * ar + ai * ai;
      }
      rel = Math.sqrt(s) / bn;
      if (rel <= tol || steps >= maxSteps) break;
      const d = this.solve(rr, ri);
      for (let i = 0; i < n; i++) { x.re[i]! += d.re[i]!; x.im[i]! += d.im[i]!; }
      steps++;
    }
    return { ...x, relResidual: rel, steps: steps + begun };
  }
}
