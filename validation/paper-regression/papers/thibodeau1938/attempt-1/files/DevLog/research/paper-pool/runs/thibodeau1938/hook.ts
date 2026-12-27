// SPDX-License-Identifier: GPL-3.0-or-later
// Largest value of (syy - sxx)/T on an axis through the centre of the disk, from the rim to 5 radii, and its place r/a.
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';
import { resolveParams } from '../../../../../packages/spec/src/index.ts';
import { sample } from '../../../../../packages/post/src/sample.ts';

let v: (k: string) => number;
export const edit: Hook['edit'] = (m) => { const s = resolveParams(m.params ?? {}).scope; v = (k) => s.get(k)!.si; };
export const extract: Hook['extract'] = (sol, c) => {
  const a = v('a'), n = 4000, read = (f: string, p: number[][]): Float64Array => sample(sol, f, p, { mesh: c.mesh });
  const cut = read('syy', Array.from({ length: 200 }, (_, i) => [((i + 0.5) * v('W')) / 400, 0.16]));
  const T = cut.reduce((s, x) => s + x, 0) / cut.length;
  const r = Array.from({ length: n + 1 }, (_, i) => 1.0005 + (3.9995 * i) / n);
  const p = r.map((q) => (c.id.endsWith('x') ? [q * a, 0] : [0, q * a])), P = read('syy', p), Q = read('sxx', p);
  let m = 0;
  for (let i = 1; i <= n; i++) if (P[i]! - Q[i]! > P[m]! - Q[m]!) m = i;
  return c.id.startsWith('peak') ? (P[m]! - Q[m]!) / T : r[m]!;
};
