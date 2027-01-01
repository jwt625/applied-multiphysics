// SPDX-License-Identifier: GPL-3.0-or-later
// Declarations of la/gmres-complex.mjs.
import type { ComplexVector } from './types.d.mts';
/** Reads (xr, xi), writes (yr, yi). */
export type SplitMap = (xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array) => void;
export interface PreconditionedSystem {
  /** w = A M^-1 v, in step j of a round */
  step: (vr: Float64Array, vi: Float64Array, wr: Float64Array, wi: Float64Array, j: number) => void;
  /** z = M^-1 u */
  precondition: SplitMap;
  /** for an M that differs by rounding from step to step: z = sum of y_j M^-1 v_j (y: re, im in turn) over the m steps of the round, with u = sum of y_j v_j */
  combine?: (y: Float64Array, m: number, ur: Float64Array, ui: Float64Array, zr: Float64Array, zi: Float64Array) => void;
  /** y = A x */
  product: SplitMap;
}
/** Right-preconditioned GMRES; ends when the true residual over ||b|| is at rtol. */
export function gmresComplex(sys: PreconditionedSystem, br: Float64Array, bi: Float64Array, options?: {
  rtol?: number; maxIter?: number; restart?: number; x0?: ComplexVector | null;
  /** arrays for the basis; more are made when they run out */
  work?: { Vr: Float64Array[]; Vi: Float64Array[] } | null;
  onIter?: ((iteration: number, relres: number) => void) | null;
}): ComplexVector & { iterations: number; relres: number; converged: boolean };
/** Takes the parts along the first m orthonormal vectors out of w and adds their sizes to `out` (re, im in turn). */
export function orthogonalise(Vr: readonly Float64Array[], Vi: readonly Float64Array[], m: number, wr: Float64Array, wi: Float64Array, out: Float64Array): void;
/** w += sum c_v V_v over the first m vectors; c: re, im in turn. */
export function combination(Vr: readonly Float64Array[], Vi: readonly Float64Array[], m: number, c: Float64Array, wr: Float64Array, wi: Float64Array): void;
