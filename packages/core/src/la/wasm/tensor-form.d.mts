// SPDX-License-Identifier: GPL-3.0-or-later
// Declarations of la/wasm/tensor-form.mjs.
export function wasmTensorFormSupported(): boolean;
/** A_ij = sum over nq points of B_i . T B_j for nb real vector functions and a symmetric complex tensor. */
export function tensorForm(nq: number, nb: number, kind?: 'wasm' | 'js'): {
  kind: 'wasm' | 'js';
  /** functions: 3 numbers per function and point, point by point */
  B: Float64Array;
  /** tensor times weight: 9 pairs (re, im) per point */
  T: Float64Array;
  A: Float64Array;
  /** upper triangle of the matrix, nb x nb pairs (re, im) */
  run(): Float64Array;
};
