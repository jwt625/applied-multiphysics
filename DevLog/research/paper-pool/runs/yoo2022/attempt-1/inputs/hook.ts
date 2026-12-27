// Edge of the depleted zone on the n side at half height of the rib, in nm: integral of 1 - n / N_D from the junction to 20 nm
// before the rib edge, in steps of 0.25 nm. Checks the edge that the resistance model takes from a formula.
import { sample } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

export const extract: Hook['extract'] = (sol, c) => {
  const q = (n: string): number => Number(c.params[n]), a = q('xj'), b = q('wr') / 2 - 20e-9, N = Math.round((b - a) / 0.25e-9), d = (b - a) / N;
  const n = sample(sol, 'n', Array.from({ length: N }, (_, i) => [a + (i + 0.5) * d, q('h') / 2]), { mesh: c.mesh });
  return Array.from(n).reduce((s, v) => s + 1 - v / q('Nd'), 0) * d * 1e9;
};
