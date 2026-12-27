// SPDX-License-Identifier: GPL-3.0-or-later
// Distance from the anchor to the highest temperature along the centre of the leg, in um: 601 points and a parabola
// through the highest one and its neighbours.

import { sample } from '../../../../../packages/post/src/sample.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

const N = 600;
export const extract: Hook['extract'] = (sol, c) => {
  const X = c.mesh.nodes, L = 300e-6, y = 5.25e-6;
  let end = 0;
  for (let i = 2; i < X.length; i += 3) end = Math.max(end, X[i]!);
  const T = sample(sol, 'T', Array.from({ length: N + 1 }, (_, i) => [0, y, end - (L * i) / N]), { mesh: c.mesh });
  let m = 0;
  for (let i = 1; i <= N; i++) if (T[i]! > T[m]!) m = i;
  if (m === 0 || m === N) return (m * L * 1e6) / N;
  const a = T[m - 1]!, b = T[m]!, d = T[m + 1]!;
  return ((m + (0.5 * (a - d)) / (a - 2 * b + d)) * L * 1e6) / N;
};
