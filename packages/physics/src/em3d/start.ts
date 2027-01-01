// SPDX-License-Identifier: GPL-3.0-or-later
// Start of an iterative solve of the driven 3D waves from fields that were solved before, at other frequencies or for
// other sources: of all their sums the one with the smallest residual in the matrix at hand (compare P. F. Fischer, Comput.
// Methods Appl. Mech. Engrg. 163, 193 (1998)). The iteration goes on from there to the same tolerance as without, so that
// the start changes the number of steps and not the answer.
import { letGo, orthogonalise, type SplitMap } from '@amp/core/la/gmres-complex';
import type { CVec } from './solver.ts';

/** Memory for the fields that are kept and their products with the matrix, bytes, and the largest number of fields: more hardly improve the start. */
export const KEPT_FIELDS = { bytes: 250e6, most: 40 };
/** Bytes per unknown: a field in single precision, its product in double. */
const PER_UNKNOWN = 8 + 16;
/** A field whose product lies in those before to this share adds nothing but rounding. */
const DEPENDENT = 1e-7;
const norm2 = (v: CVec): number => { let s = 0; for (let k = 0; k < v.re.length; k++) s += v.re[k]! ** 2 + v.im[k]! ** 2; return Math.sqrt(s); };

interface Images { Ur: Float64Array[]; Ui: Float64Array[]; /** columns of the triangle, re and im in turn */ R: Float64Array[]; used: Array<{ re: Float32Array; im: Float32Array }> }

export class KeptFields {
  /** single precision: the start needs no more, and it is half the memory */
  private fields: Array<{ re: Float32Array; im: Float32Array }> = [];
  private images: Images | null = null;
  /** arrays of the products with matrices before, for those with the next one */
  private idle: CVec[] = [];
  /** largest number of fields held at once, and how many were let go for the limit of memory */
  held = 0; dropped = 0;
  /** largest number of fields here */
  most = KEPT_FIELDS.most;
  /** memory of the fields and their products, bytes */
  get bytes(): number { return this.fields.reduce((n, f) => n + PER_UNKNOWN * f.re.length, 0); }
  add(x: CVec): void {
    const room = Math.min(this.most, Math.floor(KEPT_FIELDS.bytes / (PER_UNKNOWN * x.re.length)));
    if (room < 2) { this.dropped++; return; }
    // the third goes: the first two of a sweep are its ends
    while (this.fields.length >= room) { this.fields.splice(Math.min(2, this.fields.length - 1), 1); if (room < this.most) this.dropped++; }
    this.fields.push({ re: Float32Array.from(x.re), im: Float32Array.from(x.im) });
    this.held = Math.max(this.held, this.fields.length);
  }
  /** Another matrix: the products with the old one are let go. */
  forget(): void { const I = this.images; if (I) this.idle.push(...I.Ur.map((re, k) => ({ re, im: I.Ui[k]! }))); this.images = null; }
  /** Products of all fields with the matrix, made orthonormal: once for all sources. */
  private project(product: SplitMap, n: number): Images {
    const I: Images = { Ur: [], Ui: [], R: [], used: [] }, xr = new Float64Array(n), xi = new Float64Array(n);
    for (const f of this.fields) {
      const u = this.idle.pop() ?? { re: new Float64Array(n), im: new Float64Array(n) };
      xr.set(f.re); xi.set(f.im); product(xr, xi, u.re, u.im);
      const m = I.Ur.length, h = new Float64Array(2 * this.fields.length), size = norm2(u);
      orthogonalise(I.Ur, I.Ui, m, u.re, u.im, h);
      let left = norm2(u); if (!(left > DEPENDENT * size)) { this.idle.push(u); continue; }
      if (left < 0.01 * size) { orthogonalise(I.Ur, I.Ui, m, u.re, u.im, h); left = norm2(u); }
      for (let k = 0; k < n; k++) { u.re[k]! /= left; u.im[k]! /= left; }
      h[2 * m] = left; I.Ur.push(u.re); I.Ui.push(u.im); I.R.push(h); I.used.push(f);
    }
    letGo(xr, xi); return I;
  }
  /** The sum of the kept fields with the smallest residual in `product` x = b, and that residual over b; null without fields. */
  start(product: SplitMap, b: CVec): { x: CVec; rest: number } | null {
    const n = b.re.length;
    if (!this.fields.length) return null;
    const { Ur, Ui, R, used } = this.images ??= this.project(product, n), m = Ur.length, g = new Float64Array(2 * m), r = { re: Float64Array.from(b.re), im: Float64Array.from(b.im) };
    if (!m) return null;
    orthogonalise(Ur, Ui, m, r.re, r.im, g);
    for (let i = m - 1; i >= 0; i--) {
      let p = g[2 * i]!, q = g[2 * i + 1]!;
      for (let k = i + 1; k < m; k++) { const a = R[k]![2 * i]!, c = R[k]![2 * i + 1]!; p -= a * g[2 * k]! - c * g[2 * k + 1]!; q -= a * g[2 * k + 1]! + c * g[2 * k]!; }
      g[2 * i] = p / R[i]![2 * i]!; g[2 * i + 1] = q / R[i]![2 * i]!;
    }
    const x = { re: new Float64Array(n), im: new Float64Array(n) };
    used.forEach((f, k) => { const p = g[2 * k]!, q = g[2 * k + 1]!; for (let j = 0; j < n; j++) { const a = f.re[j]!, c = f.im[j]!; x.re[j]! += p * a - q * c; x.im[j]! += p * c + q * a; } });
    const rest = norm2(r) / norm2(b); letGo(r.re, r.im);
    return { x, rest };
  }
}
