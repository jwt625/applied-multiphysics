// SPDX-License-Identifier: GPL-3.0-or-later
// Sparse LU for the unsymmetric matrices of heat carried by a flow: left-looking, column by column, with a depth-first
// search for the pattern of each column (Gilbert and Peierls, SIAM J. Sci. Stat. Comput. 9, 862 (1988)). Columns in the
// minimum-degree order of the symmetric pattern; the diagonal entry is the pivot unless it is smaller than PIVOT times
// the largest candidate of its column.

import { noteFactor } from '@amp/core/la/precision';
import { analyze } from '@amp/core/la/sparse';
import type { Csr } from '../common/scalar.ts';

const PIVOT = 0.1;
/** Factors above this size stop the run before memory is taken (12 bytes per entry of L and U). */
export const LU_MAX_BYTES = 2 ** 30;

export class SparseLU {
  readonly pat: Csr;
  private q: Int32Array;
  /** columns of the matrix: row index and CSR slot */
  private cp: Int32Array; private ci: Int32Array; private cs: Int32Array;
  private Lp!: Int32Array; private Li!: Int32Array; private Lx!: Float64Array;
  private Up!: Int32Array; private Ui!: Int32Array; private Ux!: Float64Array;
  private pinv!: Int32Array;
  constructor(pat: Csr) {
    this.pat = pat;
    const n = pat.n, sym = analyze(pat), bytes = 24 * Number(sym.nnzL);
    if (bytes > LU_MAX_BYTES) throw new Error(`heat: the flow makes the matrix unsymmetric, and its direct solver would need about ${(bytes / 1e9).toFixed(1)} GB for ${n} unknowns. Use a coarser mesh, or a 2D or axisymmetric section`);
    this.q = sym.perm;
    this.cp = new Int32Array(n + 1); this.ci = new Int32Array(pat.nnz); this.cs = new Int32Array(pat.nnz);
    for (let z = 0; z < pat.nnz; z++) this.cp[pat.colidx[z]! + 1]!++;
    for (let j = 0; j < n; j++) this.cp[j + 1]! += this.cp[j]!;
    const at = this.cp.slice(0, n);
    for (let i = 0; i < n; i++) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const p = at[pat.colidx[z]!]!++; this.ci[p] = i; this.cs[p] = z; }
  }
  factor(val: Float64Array): void {
    noteFactor(64);
    const n = this.pat.n;
    let capL = 4 * this.pat.nnz + n, capU = capL;
    let Li = new Int32Array(capL), Lx = new Float64Array(capL), Ui = new Int32Array(capU), Ux = new Float64Array(capU);
    const Lp = new Int32Array(n + 1), Up = new Int32Array(n + 1), pinv = new Int32Array(n).fill(-1);
    const x = new Float64Array(n), mark = new Int32Array(n).fill(-1), order = new Int32Array(n), stack = new Int32Array(n), pos = new Int32Array(n);
    let nl = 0, nu = 0;
    for (let k = 0; k < n; k++) {
      Lp[k] = nl; Up[k] = nu;
      if (nl + n > capL) { capL = 2 * capL + n; const a = new Int32Array(capL), b = new Float64Array(capL); a.set(Li); b.set(Lx); Li = a; Lx = b; }
      if (nu + n > capU) { capU = 2 * capU + n; const a = new Int32Array(capU), b = new Float64Array(capU); a.set(Ui); b.set(Ux); Ui = a; Ux = b; }
      const col = this.q[k]!;
      // rows reached from the entries of the column through the finished columns of L, in topological order
      let top = n;
      for (let p = this.cp[col]!; p < this.cp[col + 1]!; p++) {
        if (mark[this.ci[p]!] === k) continue;
        let head = 0; stack[0] = this.ci[p]!; mark[stack[0]!] = k; pos[0] = pinv[stack[0]!]! < 0 ? -1 : Lp[pinv[stack[0]!]!]! + 1;
        while (head >= 0) {
          const i = stack[head]!, J = pinv[i]!;
          let down = false;
          if (J >= 0) for (let z = pos[head]!; z < (J + 1 <= k ? Lp[J + 1]! : nl); z++) {
            const r = Li[z]!;
            if (mark[r] === k) continue;
            mark[r] = k; pos[head] = z + 1; head++; stack[head] = r; pos[head] = pinv[r]! < 0 ? -1 : Lp[pinv[r]!]! + 1; down = true; break;
          }
          if (!down) { head--; order[--top] = i; }
        }
      }
      for (let p = top; p < n; p++) x[order[p]!] = 0;
      for (let p = this.cp[col]!; p < this.cp[col + 1]!; p++) x[this.ci[p]!] = val[this.cs[p]!]!;
      let best = -1, big = 0;
      for (let p = top; p < n; p++) {
        const i = order[p]!, J = pinv[i]!;
        if (J < 0) { const a = Math.abs(x[i]!); if (a > big) { big = a; best = i; } continue; }
        const xi = x[i]!; Ui[nu] = J; Ux[nu++] = xi;
        if (xi !== 0) for (let z = Lp[J]! + 1; z < Lp[J + 1]!; z++) x[Li[z]!]! -= Lx[z]! * xi;
      }
      if (best < 0 || !(big > 0) || !Number.isFinite(big)) throw new Error('heat: the system with flow is singular. Check that a temperature or an inlet condition holds the solution, and that all values are finite');
      if (mark[col] === k && pinv[col]! < 0 && Math.abs(x[col]!) >= PIVOT * big) best = col;
      const d = x[best]!;
      pinv[best] = k; Ui[nu] = k; Ux[nu++] = d;
      Li[nl] = best; Lx[nl++] = 1;
      for (let p = top; p < n; p++) { const i = order[p]!; if (pinv[i]! < 0) { if (x[i] !== 0) { Li[nl] = i; Lx[nl++] = x[i]! / d; } } x[i] = 0; }
      Lp[k + 1] = nl; Up[k + 1] = nu;
    }
    this.Lp = Lp; this.Li = Li; this.Lx = Lx; this.Up = Up; this.Ui = Ui; this.Ux = Ux; this.pinv = pinv;
  }
  solve(b: Float64Array): Float64Array {
    const n = this.pat.n, w = Float64Array.from(b), y = new Float64Array(n), out = new Float64Array(n), row = new Int32Array(n);
    for (let i = 0; i < n; i++) row[this.pinv[i]!] = i;
    for (let k = 0; k < n; k++) { const v = w[row[k]!]!; y[k] = v; if (v !== 0) for (let z = this.Lp[k]! + 1; z < this.Lp[k + 1]!; z++) w[this.Li[z]!]! -= this.Lx[z]! * v; }
    for (let k = n - 1; k >= 0; k--) {
      const e = this.Up[k + 1]! - 1, v = (y[k]! /= this.Ux[e]!);
      if (v !== 0) for (let z = this.Up[k]!; z < e; z++) y[this.Ui[z]!]! -= this.Ux[z]! * v;
      out[this.q[k]!] = v;
    }
    return out;
  }
}
