// SPDX-License-Identifier: GPL-3.0-or-later
// Declarations of la/wasm/csr-complex.mjs.
/** Kernels for a complex symmetric matrix by rows. All arguments are byte offsets into the memory, and counts. */
export interface ComplexCsrKernels {
  /** x = (D + L)^-1 b */
  fwd(rowptr: number, colidx: number, diag: number, re: number, im: number, inverseDiagonal: number, b: number, x: number, n: number): void;
  /** x = (D + U)^-1 b */
  bwd(rowptr: number, colidx: number, diag: number, re: number, im: number, inverseDiagonal: number, b: number, x: number, n: number): void;
  /** y = A x */
  mul(rowptr: number, colidx: number, diag: number, re: number, im: number, x: number, y: number, n: number): void;
  /** y = -U x */
  upper(rowptr: number, colidx: number, diag: number, re: number, im: number, x: number, y: number, n: number): void;
  /** y = y + L x */
  lower(rowptr: number, colidx: number, diag: number, re: number, im: number, x: number, y: number, n: number): void;
  /** y = y - A x; only the m rows listed at `rows` are read from x */
  less(rowptr: number, colidx: number, re: number, im: number, x: number, y: number, rows: number, m: number): void;
}
export interface ComplexArena {
  readonly kind: 'wasm' | 'js';
  f64(n: number): Float64Array;
  i32(n: number): Int32Array;
  readonly ex: ComplexCsrKernels;
}
/** Whether this runtime compiles the kernels (fixed-width SIMD). */
export function wasmComplexCsrSupported(): boolean;
/** One memory of fixed size for matrices and vectors, with the kernels on it; 'js': the same loops in JavaScript. */
export function complexArena(bytes: number, kind?: 'wasm' | 'js'): ComplexArena;
/** Bytes that n numbers of `size` bytes take in it. */
export function arenaBytes(n: number, size: number): number;
