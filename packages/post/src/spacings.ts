// SPDX-License-Identifier: GPL-3.0-or-later
// Spacings of neighbouring eigenfrequencies, for the statistics of a long list of modes. The number of modes below a
// frequency f grows on average like a polynomial in f (2D: area f^2, perimeter f, constant; one degree more in 3D), so this
// polynomial is fitted to the list by least squares and every frequency is replaced by its value N(f). The spacings of
// these numbers are 1 on average wherever they lie in the list ("unfolding").

/** Fewest modes that give a histogram worth the name. */
export const SPACINGS_MIN = 50;

export interface LevelSpacings {
  /** spacings over their mean, in the order of the list */
  s: Float64Array;
  /** smooth number of modes below f as a polynomial in x = f / (highest f): coefficients from the constant up */
  smooth: number[];
}

/** Spacings of a list of eigenfrequencies of a body with `dim` dimensions, each over the mean spacing at its place. */
export function levelSpacings(freqs: ArrayLike<number>, dim: 2 | 3): LevelSpacings {
  const f = Float64Array.from(freqs).sort(), n = f.length, m = dim + 1;
  if (n < SPACINGS_MIN) throw new Error(`statistics of spacings need at least ${SPACINGS_MIN} modes; this study has ${n}`);
  const top = f[n - 1]!;
  if (!(f[0]! >= 0 && top > f[0]!)) throw new Error('statistics of spacings need different frequencies, none below 0');
  // normal equations, small and well scaled in x = f / top; Gauss with pivots
  const A = Array.from({ length: m }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i < n; i++) {
    const p = Array.from({ length: m }, (_, k) => (f[i]! / top) ** k);
    for (let a = 0; a < m; a++) { for (let b = 0; b < m; b++) A[a]![b]! += p[a]! * p[b]!; A[a]![m]! += p[a]! * (i + 0.5); }
  }
  for (let c = 0; c < m; c++) {
    let r = c;
    for (let q = c + 1; q < m; q++) if (Math.abs(A[q]![c]!) > Math.abs(A[r]![c]!)) r = q;
    [A[c], A[r]] = [A[r]!, A[c]!];
    if (!(Math.abs(A[c]![c]!) > 1e-9)) throw new Error('statistics of spacings: the frequencies do not fix a smooth count');
    for (let q = 0; q < m; q++) if (q !== c) { const t = A[q]![c]! / A[c]![c]!; for (let b = c; b <= m; b++) A[q]![b]! -= t * A[c]![b]!; }
  }
  const smooth = A.map((row, k) => row[m]! / row[k]!), N = (x: number): number => smooth.reduceRight((t, a) => t * x + a, 0);
  const s = Float64Array.from({ length: n - 1 }, (_, i) => N(f[i + 1]! / top) - N(f[i]! / top));
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  return { s: s.map((v) => v / mean), smooth };
}

/** Share of the values per bin over the bin width (area 1), from 0 in steps of `width` up to the largest value. */
export function density(values: ArrayLike<number>, width: number): Float64Array {
  if (!(width > 0)) throw new Error('the width of a bin must be positive');
  const v = Array.from(values), out = new Float64Array(Math.floor(Math.max(0, ...v) / width + 1e-9) + 1);
  for (const x of v) out[Math.max(0, Math.floor(x / width + 1e-9))]! += 1 / (v.length * width);
  return out;
}

/** Densities to compare with: levels placed independently of each other, and levels of large random symmetric matrices (Wigner's formula). */
export const independentLevels = (s: number): number => Math.exp(-s);
export const wignerLevels = (s: number): number => (Math.PI / 2) * s * Math.exp((-Math.PI * s * s) / 4);
