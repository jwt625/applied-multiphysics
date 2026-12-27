// SPDX-License-Identifier: GPL-3.0-or-later
// Rise time of an interferometer output, 10 to 90 percent, for a phase that ends half a wave away: output = sin^2(pi/2 * r) with
// r = rise of the wire temperature over its final value (last output time). Targets with 'spiral' in the name average the plane of
// the wires over radii 8, 10, ... 64 um weighted by the radius (length of each turn); all others use the point below the heater centre.
import { sample } from '../../../../../packages/post/src/sample.ts';

const spiral = Array.from({ length: 29 }, (_, i) => 8 + 2 * i);

/** First time at which r reaches `level`: cubic through the four neighbouring points, solved by bisection. */
export function crossing(t: number[], r: number[], level: number): number {
  const i = r.findIndex((v) => v >= level);
  if (i < 1) throw new Error('the output times do not enclose the level');
  const s = Math.max(0, Math.min(i - 2, t.length - 4)), x = t.slice(s, s + 4), y = r.slice(s, s + 4);
  const p = (u: number): number => y.reduce((a, v, j) => a + v * x.reduce((b, w, k) => (k === j ? b : (b * (u - w)) / (x[j]! - w)), 1), 0);
  let a = t[i - 1]!, b = t[i]!;
  for (let n = 0; n < 60; n++) { const m = (a + b) / 2; if (p(m) < level) a = m; else b = m; }
  return (a + b) / 2;
}

export function extract(sol: Parameters<typeof sample>[0], c: { id: string; mesh: NonNullable<Parameters<typeof sample>[3]>['mesh'] }): number {
  const t = Array.from(sol.steps!.values), radii = c.id.includes('spiral') ? spiral : [0], sum = radii.reduce((a, b) => a + b, 0);
  const points = radii.map((r) => [r * 1e-6, 0]);
  const T = t.map((_, step) => { const v = sample(sol, 'T', points, { mesh: c.mesh, step }); return radii.length === 1 ? v[0]! : radii.reduce((a, r, k) => a + (r / sum) * v[k]!, 0); });
  const end = T.at(-1)! - T[0]!, r = T.map((v) => (v - T[0]!) / end), level = (s: number): number => (2 / Math.PI) * Math.asin(Math.sqrt(s));
  return 1e6 * (crossing(t, r, level(0.9)) - crossing(t, r, level(0.1)));   // us
}
