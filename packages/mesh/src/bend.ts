// SPDX-License-Identifier: GPL-3.0-or-later
// Bending of a finished layer stack to an arc about a line along sketch y. With zeta = z - level and a = x / radius,
//   x' = (radius - zeta) sin a,   z' = level + radius - (radius - zeta) cos a,
// so lengths along x stay on the level, shrink towards the centre (positive radius: above) and grow away from it. Every
// node of the mesh is moved, midside nodes too: with order 2 the sides follow the arc. This is a change of the drawn
// shape, not a load: the bent body carries no stress.

import { detmath } from '@amp/geom';
import type { Stack } from '@amp/geom';

const mm = (v: number) => `${Number((v * 1e3).toPrecision(6))} mm`;

/** Moves the nodes (x, y, z of the stack as drawn) in place; an error where the body would meet itself or the centre line. */
export function bendNodes(st: Pick<Stack, 'id'> & { bend: NonNullable<Stack['bend']> }, X: number[] | Float64Array): void {
  const { radius: R, level } = st.bend;
  let lo = Infinity, hi = -Infinity, near = Infinity;
  for (let i = 0; i < X.length; i += 3) { lo = Math.min(lo, X[i]!); hi = Math.max(hi, X[i]!); near = Math.min(near, (R - (X[i + 2]! - level)) / R); }
  if (!(near > 1e-9)) throw new Error(`mesh: stack ${st.id}: bend: the body reaches the centre line of the arc, ${mm(Math.abs(R))} from the level ${mm(level)}; use a larger radius or a thinner body`);
  if (!((hi - lo) / Math.abs(R) < 2 * Math.PI * (1 - 1e-9))) throw new Error(`mesh: stack ${st.id}: bend: ${mm(hi - lo)} at a radius of ${mm(Math.abs(R))} is a full turn or more, so the ends would meet; use a larger radius, or the revolve feature for a closed ring`);
  for (let i = 0; i < X.length; i += 3) {
    const a = X[i]! / R, d = X[i + 2]! - level, h = detmath.sin(a / 2);
    X[i] = (R - d) * detmath.sin(a);
    X[i + 2] = level + d + 2 * (R - d) * h * h;   // = level + R - (R - d) cos a, without the difference of two large numbers
  }
}
