// Transmitted power behind a stack: square of the mean complex field over one period (the plane-wave part), incident amplitude 1.
// Fall per row from four stacks: mean power in the averaging band per stack, then a straight line through its logarithm.
// Stop band (report only): the frequencies around the averaging band where the power falls from 6 to 9 to 12 to 15 rows.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sample } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

let kept: { sol: unknown; f: number[]; T: number[] } | null = null;
export const extract: Hook['extract'] = (sol, c) => {
  const q = (n: string): number => Number(c.params[n]);
  if (kept?.sol !== sol) {
    const F = sol.fields.some((x) => x.name === 'Ez_re') ? 'Ez' : 'Hz', per = q('per'), y = -(q('n') - 1) * q('dy') - 0.8 * q('d_air');
    const pts = Array.from({ length: 64 }, (_, i) => [((i + 0.5) / 64) * per, y]), f = Array.from(sol.steps!.values);
    const mean = (name: string, step: number): number => sample(sol, name, pts, { mesh: c.mesh, step, component: 0 }).reduce((a, b) => a + b, 0) / pts.length;
    kept = { sol, f, T: f.map((_, k) => mean(`${F}_re`, k) ** 2 + mean(`${F}_im`, k) ** 2) };
  }
  const { f, T } = kept!, [what, pol] = c.id.split('_') as [string, string];
  if (what === 'lnT') return Math.log(T.reduce((a, b) => a + b, 0) / T.length);
  // full sweep: kept in a file per stack; the last stack reads the others
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'details'), name = (n: number): string => join(dir, `power-${pol}-${n}rows-level${c.level}.json`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(name(q('n')), JSON.stringify({ field: pol, rows: q('n'), f_GHz: f.map((x) => +(x / 1e9).toFixed(3)), T: T.map((x) => +x.toPrecision(6)) }) + '\n');
  if (what === 'sweep') return Math.min(...T);
  const all = [6, 9, 12, 15].map((n) => { if (!existsSync(name(n))) throw new Error(`the sweep of ${n} rows is missing`); return (JSON.parse(readFileSync(name(n), 'utf8')) as { T: number[] }).T; });
  const falls = f.map((_, k) => all.every((t, i) => i === 0 || t[k]! < all[i - 1]![k]!)), mid = pol === 'along' ? 10.5e9 : 11e9;
  let lo = f.reduce((b, x, k) => (Math.abs(x - mid) < Math.abs(f[b]! - mid) ? k : b), 0), hi = lo;
  if (!falls[lo]) throw new Error('the power does not fall with the rows in the middle of the averaging band');
  while (lo > 0 && falls[lo - 1]) lo--;
  while (hi < f.length - 1 && falls[hi + 1]) hi++;
  return what === 'width' ? (f[hi]! - f[lo]!) / 1e9 : (f[hi]! + f[lo]!) / 2e9;
};
