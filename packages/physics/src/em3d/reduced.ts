// SPDX-License-Identifier: GPL-3.0-or-later
// Frequency sweep of the driven 3D waves from a few full solutions (reduced basis with a snapshot search). With lumped
// ports, walls and simple open faces the matrix is a sum of fixed matrices times known functions of frequency,
//   A(f) = S - k0^2 sum_g eps_g(f) M_g + sum_s gamma_s(f) T_s   (g: media, s: faces with one gamma),
// and the port vectors do not depend on f. The field at every frequency is sought in the span Q of the fields solved in
// full, from Q^T A(f) Q y = Q^T b (Galerkin with the unconjugated product: S stays symmetric, and its error is the product
// of two field errors; compare J. S. Hesthaven, G. Rozza, B. Stamm, Certified Reduced Basis Methods, Springer 2016, ch. 3).
// The products Q^T S Q, Q^T M_g Q, Q^T T_s Q are exact sums over the cells. Where to solve next: where the last solution
// changed S most. Each full solution is first compared with what the basis said there, a measured error; the search ends
// when two checks in a row are below the tolerance, the second one in the middle of the widest gap. After that every combined field
// is checked in the equations of its own frequency and solved in full where it does not meet them (COMBINED_RESIDUAL; em3d/driven.ts).

import { CMat, cluFactor, cluSolve } from '@amp/core/la/dense';
import { cabs, cadd, cmul, type Cx } from './elements.ts';
import { cvec, dotT, type CVec, type CellMedia, type DrivenSolver, type Sheet } from './solver.ts';

/**
 * Largest relative residual of a combined field in the equations of its frequency; above it the frequency is solved in full.
 * S cannot tell: its error is second order in the error e of the field, those of the powers and of the gain are first order.
 * With D = Im(e^H A e) / (2 omega mu0), the power that e alone would take up, a part P of the budget is off by at most
 * 2 sqrt(P D) + D, and e = -A^-1 r goes to zero with the residual r. The factor between the two depends on the model and is
 * measured, not bounded: the largest error over residual in four models was 4.1 for a power (W of 1 W sent in)
 * and 1.9 for the gain (relative), both in a dense sweep of a tapered slot antenna (2027-01-01). 1e-5 therefore stands for a
 * few 1e-5 in powers and gain; the iteration of a full solution ends at 1e-6. The sum of the budget is no check: errors of its parts can
 * cancel in it.
 */
export const COMBINED_RESIDUAL = 1e-5;

/** What the equations consist of at one frequency. */
export interface SweepFrame { k0: number; md: CellMedia; sheets: Sheet[]; V: CVec[]; read: Cx[]; src: Cx[] }
/** Different values of (permittivity, permeability) or of gamma taken apart; more would mean a medium that varies from cell to cell. */
const MAX_GROUPS = 64;
/** A new field that lies in the basis to this share is not added. */
const DEPENDENT = 1e-9;

interface Group { items: number[]; at: number }
/** Items with equal values at both ends of the sweep. */
function groups(items: Iterable<number>, key: (i: number) => string, what: string): Group[] {
  const by = new Map<string, Group>();
  for (const i of items) { const k = key(i), g = by.get(k); if (g) g.items.push(i); else by.set(k, { items: [i], at: i }); }
  if (by.size > MAX_GROUPS) throw new Error(`emw: sweep: reduced needs ${what} that are uniform in parts of the model; here there are ${by.size} different values. Use sweep: each`);
  return [...by.values()];
}

export class ReducedSweep {
  private s: DrivenSolver; private media: Group[]; private sheets: Array<{ sheet: number; g: Group }> = [];
  private Q: CVec[] = []; private S: Cx[][] = []; private M: Cx[][][]; private T: Cx[][][]; private v: Cx[][]; private unit: CellMedia;
  /** frequencies solved in full, in that order, and the largest difference of S found at each before it was added */
  readonly solved: number[] = []; readonly errors: number[] = [];

  constructor(s: DrivenSolver, first: SweepFrame, last: SweepFrame) {
    this.s = s; this.unit = { epsRe: new Float64Array(s.hm.nTets).fill(1), epsIm: new Float64Array(s.hm.nTets), mu: first.md.mu };
    const key = (t: number): string => [first, last].map((x) => `${x.md.epsRe[t]} ${x.md.epsIm[t]} ${x.md.mu[t]}`).join(' ');
    this.media = groups(Array.from({ length: s.hm.nTets }, (_, t) => t).filter((t) => s.mask[t]), key, 'materials');
    for (const g of this.media) if (first.md.mu[g.at] !== last.md.mu[g.at]) throw new Error('emw: sweep: reduced needs a permeability that does not depend on frequency. Use sweep: each');
    first.sheets.forEach((a, i) => { const b = last.sheets[i]!; for (const g of groups(a.facets, (f) => `${a.gamma(f)} ${b.gamma(f)}`, 'faces')) this.sheets.push({ sheet: i, g }); });
    this.M = this.media.map(() => []); this.T = this.sheets.map(() => []); this.v = first.V.map(() => []);
  }

  /** Take fields into the basis. */
  add(xs: readonly CVec[], V: readonly CVec[]): void {
    const n0 = this.Q.length;
    for (const x of xs) {
      const q: CVec = { re: Float64Array.from(x.re), im: Float64Array.from(x.im) }, size = norm(q);
      if (!(size > 0)) continue;
      for (let pass = 0; pass < 2; pass++) for (const p of this.Q) {
        let r = 0, i = 0; for (let k = 0; k < q.re.length; k++) { r += p.re[k]! * q.re[k]! + p.im[k]! * q.im[k]!; i += p.re[k]! * q.im[k]! - p.im[k]! * q.re[k]!; }
        for (let k = 0; k < q.re.length; k++) { const a = p.re[k]!, b = p.im[k]!; q.re[k]! -= r * a - i * b; q.im[k]! -= r * b + i * a; }
      }
      const left = norm(q); if (left < DEPENDENT * size) continue;
      for (let k = 0; k < q.re.length; k++) { q.re[k]! /= left; q.im[k]! /= left; }
      this.Q.push(q);
    }
    const n = this.Q.length; if (n === n0) return;
    this.v.forEach((row, i) => { for (let j = n0; j < n; j++) row.push(dotT(V[i]!, this.Q[j]!)); });
    for (const A of [this.S, ...this.M, ...this.T]) { for (const row of A) while (row.length < n) row.push([0, 0]); while (A.length < n) A.push(Array.from({ length: n }, (): Cx => [0, 0])); }
    const { s } = this, { ndt, tetDofs } = s.space;
    const B = [0, 1, 2, 3].map(() => new Float64Array(ndt * ndt)), work = {};
    this.media.forEach((g, m) => { for (const t of g.items) { s.element(t, this.unit, null, B, work); const d = tetDofs.subarray(ndt * t, ndt * (t + 1)); this.take(this.S, B[0]!, d, n0); this.take(this.M[m]!, B[2]!, d, n0); } });
    this.sheets.forEach(({ g }, k) => { for (const f of g.items) { const { T, dofs } = s.faceMass(f); this.take(this.T[k]!, T, dofs, n0); } });
    // symmetric: the rows of the new fields against the old ones
    for (const A of [this.S, ...this.M, ...this.T]) for (let i = n0; i < n; i++) for (let j = 0; j < n0; j++) A[i]![j] = A[j]![i]!;
  }
  /** A += q_i^T E q_j of one real element matrix, for the new fields j */
  private take(A: Cx[][], E: Float64Array, dofs: ArrayLike<number>, n0: number): void {
    const nb = dofs.length, n = this.Q.length, L: Array<[Float64Array, Float64Array]> = this.Q.map((q) => { const r = new Float64Array(nb), i = new Float64Array(nb); for (let a = 0; a < nb; a++) { const d = this.s.map[dofs[a]!]!; if (d >= 0) { r[a] = q.re[d]!; i[a] = q.im[d]!; } } return [r, i]; });
    for (let j = n0; j < n; j++) {
      const [xr, xi] = L[j]!, yr = new Float64Array(nb), yi = new Float64Array(nb);
      for (let a = 0; a < nb; a++) { let r = 0, i = 0; for (let b = 0; b < nb; b++) { const e = E[nb * a + b]!; r += e * xr[b]!; i += e * xi[b]!; } yr[a] = r; yi[a] = i; }
      for (let k = 0; k < n; k++) { const [zr, zi] = L[k]!, c = A[k]![j]!; for (let a = 0; a < nb; a++) { c[0] += zr[a]! * yr[a]! - zi[a]! * yi[a]!; c[1] += zr[a]! * yi[a]! + zi[a]! * yr[a]!; } }
    }
  }

  /** Coordinates in the basis of the field of every source vector, and V^T x. */
  private small(fr: SweepFrame): { y: CMat; p: Cx[][] } {
    const n = this.Q.length, m = this.v.length, A = new CMat(n, n, new Float64Array(n * n), new Float64Array(n * n)), B = new CMat(n, m, new Float64Array(n * m), new Float64Array(n * m));
    const put = (X: Cx[][], c: Cx): void => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const z = cmul(c, X[i]![j]!); A.re[n * i + j]! += z[0]; A.im[n * i + j]! += z[1]; } };
    put(this.S, [1, 0]);
    this.media.forEach((g, i) => put(this.M[i]!, [-(fr.k0 ** 2) * fr.md.epsRe[g.at]!, -(fr.k0 ** 2) * fr.md.epsIm[g.at]!]));
    this.sheets.forEach(({ sheet, g }, i) => put(this.T[i]!, fr.sheets[sheet]!.gamma(g.at)));
    this.v.forEach((row, j) => row.forEach((z, i) => { B.re[m * i + j] = z[0]; B.im[m * i + j] = z[1]; }));
    const y = cluSolve(cluFactor(A), B) as CMat;
    return { y, p: this.v.map((row) => this.v.map((_, j) => row.reduce((a: Cx, z, i) => cadd(a, cmul(z, [y.re[m * i + j]!, y.im[m * i + j]!])), [0, 0]))) };
  }
  /** S from the basis. */
  sParameters(fr: SweepFrame): Cx[][] { return toS(this.at(fr).p, fr); }
  /** Coordinates that were checked (`hold`), by frequency: a later field in the basis does not change them. */
  private held = new Map<SweepFrame, { y: CMat; p: Cx[][] }>();
  /**
   * From now on `column` and `sParameters` give this frequency as they do now; with `xs`, the fields solved in full there (one per
   * source, taken into the basis before), they give these fields, not the combination that the small system makes of the basis:
   * that one is nowhere checked, and its residual can be many times that of the solved field.
   */
  hold(fr: SweepFrame, xs?: readonly CVec[]): void {
    if (!xs) { this.held.set(fr, this.small(fr)); return; }
    const n = this.Q.length, m = xs.length, y = new CMat(n, m, new Float64Array(n * m), new Float64Array(n * m));
    this.Q.forEach((q, i) => xs.forEach((x, j) => {
      let r = 0, c = 0; for (let k = 0; k < q.re.length; k++) { r += q.re[k]! * x.re[k]! + q.im[k]! * x.im[k]!; c += q.re[k]! * x.im[k]! - q.im[k]! * x.re[k]!; }
      y.re[m * i + j] = r; y.im[m * i + j] = c;
    }));
    this.held.set(fr, { y, p: fr.V.map((v) => xs.map((x) => dotT(v, x))) });
  }
  private at(fr: SweepFrame): { y: CMat; p: Cx[][] } { return this.held.get(fr) ?? this.small(fr); }
  /** Field of source j from the basis, and V^T of it. */
  column(fr: SweepFrame, j: number): { x: CVec; p: Cx[] } {
    const { y, p } = this.at(fr), m = this.v.length, x = cvec(this.s.pat.n);
    this.Q.slice(0, y.re.length / m).forEach((q, i) => { const a = y.re[m * i + j]!, b = y.im[m * i + j]!; for (let k = 0; k < x.re.length; k++) { x.re[k]! += a * q.re[k]! - b * q.im[k]!; x.im[k]! += a * q.im[k]! + b * q.re[k]!; } });
    return { x, p: p.map((row) => row[j]!) };
  }

  /** Choose and solve frequencies until the basis gives S everywhere within tol. `solve` returns the fields of all sources at frequency i. */
  static build(s: DrivenSolver, frames: SweepFrame[], tol: number, solve: (i: number) => Array<{ x: CVec; p: Cx[] }>): ReducedSweep {
    const N = frames.length, r = new ReducedSweep(s, frames[0]!, frames[N - 1]!), have = new Uint8Array(N);
    const diff = (a: Cx[][], b: Cx[][]): number => Math.max(...a.flatMap((row, i) => row.map((z, j) => cabs([z[0] - b[i]![j]![0], z[1] - b[i]![j]![1]]))));
    const take = (i: number, check: boolean): number => {
      const c = solve(i), e = check ? diff(toS(c.map((_, a) => c.map((z) => z.p[a]!)), frames[i]!), r.sParameters(frames[i]!)) : NaN;
      have[i] = 1; r.solved.push(i); r.errors.push(e); const xs = c.map((z) => z.x); r.add(xs, frames[i]!.V); r.hold(frames[i]!, xs); return e;
    };
    take(0, false); let S = frames.map((f) => r.sParameters(f)); take(N - 1, true);
    for (let good = 0; good < 2 && r.solved.length < N;) {
      const now = frames.map((f) => r.sParameters(f)), change = now.map((z, i) => (have[i] ? -1 : diff(z, S[i]!))); S = now;
      let next = change.indexOf(Math.max(...change));
      if (good || r.solved.length === 2) { let from = 0, width = 0; for (let i = 0, last = 0; i < N; i++) if (have[i]) { if (i - last > width) { width = i - last; from = last; } last = i; } next = from + (width >> 1); }
      good = take(next, true) < tol ? good + 1 : 0;
    }
    return r;
  }
}

const norm = (q: CVec): number => { let a = 0; for (let k = 0; k < q.re.length; k++) a += q.re[k]! ** 2 + q.im[k]! ** 2; return Math.sqrt(a); };
/** p[i][j] = V_i^T x_j -> scattering parameters. */
const toS = (p: Cx[][], fr: SweepFrame): Cx[][] => p.map((row, i) => row.map((z, j) => { const b = cmul(cmul(fr.read[i]!, z), fr.src[j]!); return i === j ? [b[0] - 1, b[1]] : b; }));
