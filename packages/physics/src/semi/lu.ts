// SPDX-License-Identifier: GPL-3.0-or-later
// Sparse LU without pivoting on a symmetric pattern, for the carrier blocks when their symmetric form cannot be stored:
// it needs factors exp(phi), which leave the range of double numbers once the quasi-Fermi levels span too many V_t.
// The blocks are diagonally dominant by columns, so elimination without pivoting is stable for them.
import { noteFactor } from '@amp/core/la/precision';
import type { CsrPattern } from '@amp/core/la/sparse';

export class FixedLU {
  private n: number; private perm: Int32Array; private pinv: Int32Array; private pat: CsrPattern;
  /** rows of L and U in elimination order; U by row holds the diagonal apart */
  private Lp: Int32Array; private Li: Int32Array; private Lx: Float64Array;
  private Up: Int32Array; private Ui: Int32Array; private Ux: Float64Array; private D: Float64Array;
  private w: Float64Array;

  constructor(pat: CsrPattern, perm: Int32Array) {
    const n = this.n = pat.n; this.pat = pat; this.perm = perm;
    const pinv = this.pinv = new Int32Array(n);
    for (let k = 0; k < n; k++) pinv[perm[k]!] = k;
    // row i of L: nodes on the paths of the elimination tree from the entries of row i up to i
    const parent = new Int32Array(n).fill(-1), mark = new Int32Array(n).fill(-1), Lp = new Int32Array(n + 1), li: number[] = [], count = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) {
      mark[i] = i;
      const row: number[] = [], v = perm[i]!;
      for (let z = pat.rowptr[v]!; z < pat.rowptr[v + 1]!; z++) for (let k = pinv[pat.colidx[z]!]!; k < i && mark[k] !== i; k = parent[k]!) { if (parent[k] === -1) parent[k] = i; mark[k] = i; row.push(k); }
      row.sort((a, b) => a - b);
      for (const k of row) { li.push(k); count[k + 1]!++; }
      Lp[i + 1] = li.length;
    }
    this.Lp = Lp; this.Li = Int32Array.from(li); this.Lx = new Float64Array(li.length);
    for (let k = 0; k < n; k++) count[k + 1]! += count[k]!;
    this.Up = count; this.Ui = new Int32Array(li.length); this.Ux = new Float64Array(li.length); this.D = new Float64Array(n); this.w = new Float64Array(n);
    const next = count.slice();
    for (let i = 0; i < n; i++) for (let z = Lp[i]!; z < Lp[i + 1]!; z++) this.Ui[next[this.Li[z]!]!++] = i;
  }
  /** Values on the pattern of the constructor; false when a pivot is not positive. */
  factor(val: Float64Array): boolean {
    noteFactor(64);
    const { n, perm, pinv, pat, Lp, Li, Lx, Up, Ui, Ux, D, w } = this;
    for (let i = 0; i < n; i++) {
      const v = perm[i]!;
      for (let z = pat.rowptr[v]!; z < pat.rowptr[v + 1]!; z++) w[pinv[pat.colidx[z]!]!] = val[z]!;
      for (let z = Lp[i]!; z < Lp[i + 1]!; z++) {
        const k = Li[z]!, l = Lx[z] = w[k]! / D[k]!;
        w[k] = 0;
        if (l !== 0) for (let q = Up[k]!; q < Up[k + 1]!; q++) w[Ui[q]!]! -= l * Ux[q]!;
      }
      D[i] = w[i]!; w[i] = 0;
      for (let q = Up[i]!; q < Up[i + 1]!; q++) { Ux[q] = w[Ui[q]!]!; w[Ui[q]!] = 0; }
      if (!(D[i]! > 0 && D[i]! < Infinity)) { w.fill(0); return false; }
    }
    return true;
  }
  solve(b: Float64Array, out: Float64Array): void {
    const { n, perm, Lp, Li, Lx, Up, Ui, Ux, D, w } = this;
    for (let i = 0; i < n; i++) { let s = b[perm[i]!]!; for (let z = Lp[i]!; z < Lp[i + 1]!; z++) s -= Lx[z]! * w[Li[z]!]!; w[i] = s; }
    for (let i = n - 1; i >= 0; i--) { let s = w[i]!; for (let q = Up[i]!; q < Up[i + 1]!; q++) s -= Ux[q]! * w[Ui[q]!]!; w[i] = s / D[i]!; }
    for (let i = 0; i < n; i++) out[perm[i]!] = w[i]!;
    w.fill(0);
  }
}
