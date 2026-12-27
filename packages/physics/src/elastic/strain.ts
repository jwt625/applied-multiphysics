// SPDX-License-Identifier: GPL-3.0-or-later
// Stress-free strains (DevLog-083, step 0 C): equal in all directions, eps = sum_i coef_i(cell) (X_i - ref_i), where X_i
// is a nodal field. Thermal expansion is one term (alpha, T, Tref); swelling is another (beta S, w = C / S, w_ref). Every
// solid solver (plane, axisymmetric, 3D, piezoelectric) takes the same list, so a new coupling only has to hand over a
// RunContext input of kind 'stress-free-strain' with this record as data.

import type { RunContext } from '@amp/spec/types';

export interface StressFreeStrain {
  /** strain per unit of X in each mesh cell (0 where the term does not act) */
  coef: Float64Array;
  /** nodal field on the study mesh */
  X: Float64Array;
  /** value of X without strain */
  ref: number;
  notes?: string[];
}

/** Strain of the list at a point of cell e with shape values N[off .. off + k). */
export function freeStrainAt(list: readonly StressFreeStrain[], conn: ArrayLike<number>, k: number, e: number, N: ArrayLike<number>, off = 0): number {
  let s = 0;
  for (const t of list) {
    const c = t.coef[e]!;
    if (c === 0) continue;
    let X = 0;
    for (let a = 0; a < k; a++) X += N[off + a]! * t.X[conn[k * e + a]!]!;
    s += c * (X - t.ref);
  }
  return s;
}

/** Coupled inputs that carry a strain: the thermal term apart (the solvers keep its arithmetic), the others as a list. */
export function strainInputs(ctx: RunContext, nCell: number, nNode: number): { thermal?: { alpha: Float64Array; T: Float64Array; Tref: number }; strains: StressFreeStrain[] } {
  const fits = (c: unknown, x: unknown): boolean => c instanceof Float64Array && c.length === nCell && x instanceof Float64Array && x.length === nNode;
  const th = (ctx.inputs ?? []).filter((i) => i.kind === 'thermal-expansion'), strains: StressFreeStrain[] = [];
  if (th.length > 1) throw new Error(`elastic: ${th.length} thermal-expansion couplings into '${ctx.physicsId}' (one is supported)`);
  for (const i of ctx.inputs ?? []) if (i.kind === 'stress-free-strain') {
    const d = i.data as unknown as StressFreeStrain;
    if (!fits(d.coef, d.X) || !Number.isFinite(d.ref)) throw new Error(`elastic: coupled input '${i.coupling}' does not match the study mesh`);
    strains.push(d);
  }
  if (!th.length) return { strains };
  const d = th[0]!.data as { alpha: Float64Array; T: Float64Array; Tref: number };
  if (!fits(d.alpha, d.T)) throw new Error(`elastic: coupled input '${th[0]!.coupling}' does not match the study mesh`);
  return { thermal: { alpha: d.alpha, T: d.T, Tref: d.Tref }, strains };
}
