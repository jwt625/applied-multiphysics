// Curvature of the middle line (y = 0) in 1/mm: least-squares fit of u_y = c + kappa x^2 / 2 to 41 points from the centre to
// three thicknesses before the end (xm). This is a circle in the small-displacement limit in which the section is solved.
// Stops when the line is not a circle, that is when a point departs from the fit by more than 0.5 % of the deflection.
import { sample } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

export const extract: Hook['extract'] = (sol, c) => {
  const xm = Number(c.params.xm), x = Array.from({ length: 41 }, (_, i) => (xm * i) / 40);
  const u = Array.from(sample(sol, 'u', x.map((v) => [v, 0]), { mesh: c.mesh, component: 1 })), z = x.map((v) => (v * v) / 2);
  const m = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length, mz = m(z), mu = m(u);
  const k = z.reduce((s, v, i) => s + (v - mz) * (u[i]! - mu), 0) / z.reduce((s, v) => s + (v - mz) ** 2, 0);
  const off = Math.max(...z.map((v, i) => Math.abs(u[i]! - mu - k * (v - mz)))) / Math.abs(k * z.at(-1)!);
  if (!(off < 0.005)) throw new Error(`the middle line is not a circle: largest departure ${(100 * off).toPrecision(3)} % of the deflection`);
  return k / 1000;
};
