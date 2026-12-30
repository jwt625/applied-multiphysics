// SPDX-License-Identifier: GPL-3.0-or-later
// Mooney-Rivlin rubber at finite strain, for a deformation gradient F (3 x 3, row by row):
//   W = C10 (J^(-2/3) I1 - 3) + C01 (J^(-4/3) I2 - 3) + p (J - 1) - p^2 / (2 K),   J = det F,
// I1 = tr C, I2 = (I1^2 - tr C^2) / 2, C = F^T F. p = K (J - 1) is the mean Cauchy stress; the solver keeps it as an
// unknown of its own. Small strain: shear modulus 2 (C10 + C01), bulk modulus K.

/** Entries of F that a plane-strain cell changes (F33 = 1), and all of them. */
export const PLANE = [0, 1, 3, 4] as const, FULL = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export function cofactor(F: Float64Array, H: Float64Array): number {
  H[0] = F[4]! * F[8]! - F[5]! * F[7]!; H[1] = F[5]! * F[6]! - F[3]! * F[8]!; H[2] = F[3]! * F[7]! - F[4]! * F[6]!;
  H[3] = F[2]! * F[7]! - F[1]! * F[8]!; H[4] = F[0]! * F[8]! - F[2]! * F[6]!; H[5] = F[1]! * F[6]! - F[0]! * F[7]!;
  H[6] = F[1]! * F[5]! - F[2]! * F[4]!; H[7] = F[2]! * F[3]! - F[0]! * F[5]!; H[8] = F[0]! * F[4]! - F[1]! * F[3]!;
  return F[0]! * H[0]! + F[1]! * H[1]! + F[2]! * H[2]!;
}

const C = new Float64Array(9), B = new Float64Array(9), D1 = new Float64Array(9), D2 = new Float64Array(9);

/** Isochoric energy per reference volume. */
export function isoEnergy(F: Float64Array, c10: number, c01: number): number {
  const H = new Float64Array(9), J = cofactor(F, H);
  let i1 = 0, cc = 0;
  for (let k = 0; k < 9; k++) i1 += F[k]! * F[k]!;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { let s = 0; for (let i = 0; i < 3; i++) s += F[3 * i + a]! * F[3 * i + b]!; cc += s * s; }
  return c10 * (J ** (-2 / 3) * i1 - 3) + c01 * (J ** (-4 / 3) * 0.5 * (i1 * i1 - cc) - 3);
}

/**
 * First Piola-Kirchhoff stress P (all nine entries), cofactor H = dJ/dF and, for the entries named in `on`, the tangent
 * A[9 a + b] = dP_a / dF_b at fixed p. Returns J; nothing but H is set when J <= 0.
 */
export function rubberStress(F: Float64Array, c10: number, c01: number, p: number, P: Float64Array, H: Float64Array, A?: Float64Array, on: readonly number[] = FULL): number {
  const J = cofactor(F, H);
  if (!(J > 0)) return J;
  let i1 = 0, cc = 0;
  for (let k = 0; k < 9; k++) i1 += F[k]! * F[k]!;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    let s = 0, t = 0;
    for (let i = 0; i < 3; i++) { s += F[3 * i + a]! * F[3 * i + b]!; t += F[3 * a + i]! * F[3 * b + i]!; }
    C[3 * a + b] = s; B[3 * a + b] = t; cc += s * s;
  }
  const i2 = 0.5 * (i1 * i1 - cc);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) {
    let s = 0;
    for (let m = 0; m < 3; m++) s += F[3 * i + m]! * C[3 * m + k]!;
    D1[3 * i + k] = 2 * F[3 * i + k]!; D2[3 * i + k] = 2 * (i1 * F[3 * i + k]! - s);
  }
  const a1 = J ** (-2 / 3), b1 = (-2 / 3) * a1 / J, e1 = (10 / 9) * a1 / (J * J), a2 = a1 * a1, b2 = (-4 / 3) * a2 / J, e2 = (28 / 9) * a2 / (J * J);
  const h = c10 * i1 * b1 + c01 * i2 * b2 + p;
  for (let k = 0; k < 9; k++) P[k] = c10 * a1 * D1[k]! + c01 * a2 * D2[k]! + h * H[k]!;
  if (A) for (const m of on) for (const n of on) {
    if (n < m) { A[9 * m + n] = A[9 * n + m]!; continue; }
    const i = (m / 3) | 0, I = m - 3 * i, k = (n / 3) | 0, L = n - 3 * k;
    const jj = (H[m]! * H[n]! - H[3 * i + L]! * H[3 * k + I]!) / J;
    const d2 = 2 * (2 * F[m]! * F[n]! - F[3 * i + L]! * F[3 * k + I]! + (i === k ? (I === L ? i1 : 0) - C[3 * L + I]! : 0) - (I === L ? B[3 * i + k]! : 0));
    A[9 * m + n] = c10 * ((m === n ? 2 * a1 : 0) + b1 * (D1[m]! * H[n]! + H[m]! * D1[n]!) + i1 * e1 * H[m]! * H[n]!)
      + c01 * (a2 * d2 + b2 * (D2[m]! * H[n]! + H[m]! * D2[n]!) + i2 * e2 * H[m]! * H[n]!) + h * jj;
  }
  return J;
}

/** Cauchy stress P F^T / J: xx, yy, zz, xy. */
export function cauchy(F: Float64Array, P: Float64Array, J: number, out: Float64Array): void {
  const s = (i: number, j: number): number => (P[3 * i]! * F[3 * j]! + P[3 * i + 1]! * F[3 * j + 1]! + P[3 * i + 2]! * F[3 * j + 2]!) / J;
  out[0] = s(0, 0); out[1] = s(1, 1); out[2] = s(2, 2); out[3] = s(0, 1);
}
