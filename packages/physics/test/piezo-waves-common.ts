// SPDX-License-Identifier: GPL-3.0-or-later
// Piezoelectric waves in half spaces and plates from partial waves (Stroh form): fields a exp(-i k (x + p y)) with
// a = (u_x, u_y, V), [Q + p (R + R^T) + p^2 T - rho c^2 diag(1, 1, 0)] a = 0, and b = (R^T + p T) a for the traction and
// the normal displacement field on a plane y = const. The tests compare the finite-element results with it.
// Material numbers are arbitrary test numbers, not data of any real material.
import { CMat, cmatEig, cluFactor } from '@amp/core/la/dense';
import { stiffnessMatrix, piezoMatrix, eulerZXZ, rotateStiffness, rotatePiezo, rotate2, isotropicStiffness, type Mat } from '../src/coupled/tensors.ts';
import type { PiezoCellMaterial } from '../src/coupled/piezo.ts';

/** Poled ceramic (class 6mm) with its axis in the x-y plane, `tilt` from y. */
export function ceramic(tilt: number, eta = 0, tanD = 0): PiezoCellMaterial & { C: Mat; e: Mat; eps: Mat } {
  const R = eulerZXZ(tilt, -Math.PI / 2, 0);
  return { rho: 7000, eta, tanD, C: rotateStiffness(stiffnessMatrix('hexagonal-6mm', { C11: 1.3e11, C12: 7e10, C13: 6e10, C33: 1.0e11, C44: 3e10 }), R), e: rotatePiezo(piezoMatrix('hexagonal-6mm', { e15: 8, e31: -3, e33: 10 }), R), eps: rotate2([[6e-9, 0, 0], [0, 6e-9, 0], [0, 0, 5e-9]], R) };
}
export const isotropic = (E: number, nu: number, rho: number): PiezoCellMaterial & { C: Mat } => ({ rho, C: isotropicStiffness(E, nu) });

const V = [[0, 5], [5, 1]], EPS = 1e10;   // V in units of 1e10 V/m, so that all entries are alike in size
/** generalised stiffness E_iJKl with J, K = 0, 1 (displacement), 2 (potential) */
const block = (m: { C: Mat; e: Mat; eps: Mat }, i: number, l: number): Mat => [0, 1, 2].map((J) => [0, 1, 2].map((K) => (J < 2 && K < 2 ? m.C[V[i]![J]!]![V[l]![K]!]! : J < 2 ? m.e[l]![V[i]![J]!]! * EPS : K < 2 ? m.e[i]![V[l]![K]!]! * EPS : -m.eps[i]![l]! * EPS * EPS)));
const inv3 = (A: Mat): Mat => { const [a, b, c] = A as [number[], number[], number[]], d = a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!); return [[0, 1, 2], [0, 1, 2], [0, 1, 2]].map((r, i) => r.map((j) => { const p = (j + 1) % 3, q = (j + 2) % 3, s = (i + 1) % 3, t = (i + 2) % 3; return (A[p]![s]! * A[q]![t]! - A[p]![t]! * A[q]![s]!) / d; })); };
const mul = (A: Mat, B: Mat): Mat => A.map((r) => B[0]!.map((_, j) => r.reduce((s, a, k) => s + a * B[k]![j]!, 0)));
const tr = (A: Mat): Mat => A[0]!.map((_, j) => A.map((r) => r[j]!));

/** the six partial waves of phase speed c: p (re, im), a and b (three complex entries each) */
export function partials(m: { rho: number; C: Mat; e: Mat; eps: Mat }, c: number): Array<{ p: [number, number]; a: Array<[number, number]>; b: Array<[number, number]> }> {
  const s = 1 / 1e11, sc = (A: Mat): Mat => A.map((r) => r.map((x) => x * s));
  const Q = sc(block(m, 0, 0)).map((r, i) => r.map((x, j) => (i === j && i < 2 ? x - m.rho * c * c * s : x))), R = sc(block(m, 0, 1)), Ti = inv3(sc(block(m, 1, 1)));
  const N1 = mul(Ti, tr(R)).map((r) => r.map((x) => -x)), N3 = mul(mul(R, Ti), tr(R)).map((r, i) => r.map((x, j) => x - Q[i]![j]!));
  const N = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i < 3 && j < 3 ? N1[i]![j]! : i < 3 ? Ti[i]![j - 3]! : j < 3 ? N3[i - 3]![j]! : N1[j - 3]![i - 3]!)));
  const e = cmatEig(CMat.from(N)), v = e.vectors as { re: Float64Array; im: Float64Array };
  return Array.from({ length: 6 }, (_, k) => ({ p: [e.values.re[k]!, e.values.im[k]!] as [number, number], a: [0, 1, 2].map((i) => [v.re[6 * i + k]!, v.im[6 * i + k]!] as [number, number]), b: [3, 4, 5].map((i) => [v.re[6 * i + k]!, v.im[6 * i + k]!] as [number, number]) }));
}
const absDet = (M: Array<Array<[number, number]>>): number => { try { const n = M.length, l = cluFactor(CMat.from(M.map((r) => r.map(([re, im]) => ({ re, im }))))); let d = 1; for (let i = 0; i < n; i++) d *= Math.hypot(l.re[i * n + i], l.im[i * n + i]); return d; } catch { return 0; } };
/** lowest zero of a non-negative function on [a, b] */
export function dips(g: (x: number) => number, a: number, b: number, n: number): number[] {
  const x = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), y = x.map(g), out: number[] = [], big = Math.max(...y);
  for (let i = 1; i < n; i++) if (y[i]! < y[i - 1]! && y[i]! <= y[i + 1]!) {
    let lo = x[i - 1]!, hi = x[i + 1]!;
    for (let k = 0; k < 100; k++) { const u = lo + (hi - lo) / 3, w = hi - (hi - lo) / 3; if (g(u) < g(w)) hi = w; else lo = u; }
    if (g((lo + hi) / 2) < 1e-6 * big) out.push((lo + hi) / 2);
  }
  return out;
}
/** Speed of the surface wave of a half space y < 0, searched between max / 2 and `max`; the surface carries no traction, and no charge or no potential. */
export const surfaceWave = (m: { rho: number; C: Mat; e: Mat; eps: Mat }, shorted: boolean, max: number): number => dips((c) => {
  const w = partials(m, c).sort((x, y) => y.p[1] - x.p[1]).slice(0, 3);
  return absDet([0, 1, 2].map((i) => w.map((x) => (i === 2 && shorted ? x.a[2]! : x.b[i]!))));
}, 0.5 * max, 0.9999 * max, 400)[0]!;
/** Phase speeds of the waves of a plate of thickness h at the wavenumber k; both faces shorted or both free of charge. The list can
 *  also hold speeds at which two partial waves become equal, where the determinant vanishes without a wave. */
export const plateWaves = (m: { rho: number; C: Mat; e: Mat; eps: Mat }, h: number, k: number, shorted: boolean, lo: number, hi: number): number[] => dips((c) => {
  const w = partials(m, c);
  return absDet([0, 1].flatMap((side) => [0, 1, 2].map((i) => w.map((x): [number, number] => {
    // exp(-i k p y), scaled to at most 1 in the plate
    const y = side * h, g = k * x.p[1] * y - Math.max(0, k * x.p[1] * h), f = -k * x.p[0] * y, [r, s] = i === 2 && shorted ? x.a[2]! : x.b[i]!, A = Math.exp(g);
    return [A * (Math.cos(f) * r - Math.sin(f) * s), A * (Math.cos(f) * s + Math.sin(f) * r)];
  }))));
}, lo, hi, 1500);
