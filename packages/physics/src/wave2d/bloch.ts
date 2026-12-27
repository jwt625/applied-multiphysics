// SPDX-License-Identifier: GPL-3.0-or-later
// Bloch / Floquet periodicity of wave2d (DevLog-050 s.1.2): the classes of common/bloch.ts with two-component vectors.

import { PeriodicNodes, type V2 } from '../common/bloch.ts';

export { BlochReduction, bandPath, type PeriodicCondition, type V2 } from '../common/bloch.ts';

/** Node classes of a 2D cell. */
export class PeriodicMap extends PeriodicNodes {
  declare readonly lattice: V2[];
  override reciprocal(): V2[] { return super.reciprocal() as V2[]; }
  override kFromReduced(kr: readonly number[]): V2 { return super.kFromReduced(kr) as V2; }
}
