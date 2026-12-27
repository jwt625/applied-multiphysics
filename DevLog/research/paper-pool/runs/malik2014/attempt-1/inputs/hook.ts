// SPDX-License-Identifier: GPL-3.0-or-later
// Power for a phase of 2 pi from one solve: the temperature rise is proportional to the power, the index is quadratic in it.
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';
import { resolveParams } from '../../../../../packages/spec/src/index.ts';
import { sample } from '../../../../../packages/post/src/sample.ts';

const A = 8.2443e-7, B = 1.7234e-4, SHARE = 0.96, LAMBDA = 5e-6;   // dn/dT = A T + B, share of the light in the guide (paper)
type Layer = { nz?: number };
let v: (k: string) => number;
export const edit: Hook['edit'] = (m, c) => {
  const s = resolveParams(m.params ?? {}).scope;
  v = (k) => s.get(k)!.si;
  // the mesh level scales the 2D sizes only: scale the number of slices along the guide with it
  if (c.level && c.level !== 1) for (const f of (m.geometry as { features: Array<{ type: string; settings: { layers?: Layer[] } }> }).features) for (const l of f.settings.layers ?? []) if (l.nz) l.nz = Math.max(1, Math.round(l.nz / c.level));
};
export const extract: Hook['extract'] = async (sol, c) => {
  const end = v('L_h') / 2 + v('d_end'), n = 4000, T0 = v('T_sink');
  const T = sample(sol, 'T', Array.from({ length: n }, (_, i) => [v('x_g'), v('y_g'), ((i + 0.5) * end) / n]), { mesh: c.mesh });
  let one = 0, two = 0;
  for (const t of T) { one += ((t - T0) * end) / n; two += ((t - T0) ** 2 * end) / n; }
  if (c.id.startsWith('mid')) return T[0]! - T0;
  // 1 = 2 SHARE / LAMBDA [(A T0 + B) p one + A p^2 two / 2], p = power over the power of the solve
  const a = (A * two) / 2, b = (A * T0 + B) * one, k = LAMBDA / (2 * SHARE);
  return (1e3 * v('P_h') * (Math.sqrt(b * b + 4 * a * k) - b)) / (2 * a);
};
