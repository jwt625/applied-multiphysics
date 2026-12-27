// SPDX-License-Identifier: GPL-3.0-or-later
// Fit of E and nu to the six calibration modes by the rule in CALIBRATION-RULE.md. The shared command has no fitting step.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startSolve } from '../../../../../packages/eval/src/repro/jobs.ts';

const dir = dirname(fileURLToPath(import.meta.url)), E0 = 70;
const measured = [731, 1632, 1740, 2634, 3445, 3580];
interface Fit { nu: number; E_GPa: number; misfit: number; rms_pct: number; f: number[]; error_pct: number[] }
const done = new Map<string, Fit>();
async function fit(nu: number): Promise<Fit> {
  const key = nu.toFixed(3), old = done.get(key);
  if (old) return old;
  const r = await startSolve({
    dir, model: 'sims/free-plate-in-plane-modes.yaml', study: 'modes', params: { E: E0, nu: Number(key) }, set: { 'studies.modes.settings.nModes': 9 }, change: null, level: 0.25,
    items: [{ id: 'zero', unit: 'Hz', extract: { kind: 'scalar', name: 'f_2' } }, ...measured.map((_, i) => ({ id: `m${i + 1}`, unit: 'Hz', extract: { kind: 'scalar' as const, name: `f_${i + 3}` } }))],
  }, 2048, 10);
  if (r.values.zero !== 0) throw new Error(`the third free motion is at ${r.values.zero} Hz`);
  const g = measured.map((_, i) => r.values[`m${i + 1}`]!), a = g.map((x, i) => x / measured[i]!);
  const s = a.reduce((p, x) => p + x, 0) / a.reduce((p, x) => p + x * x, 0);
  const misfit = a.reduce((p, x) => p + (s * x - 1) ** 2, 0);
  const o = { nu: Number(key), E_GPa: E0 * s * s, misfit, rms_pct: 100 * Math.sqrt(misfit / 6), f: g.map((x) => s * x), error_pct: a.map((x) => 100 * (s * x - 1)) };
  done.set(key, o);
  console.log(`nu ${key} E ${o.E_GPa.toFixed(3)} GPa rms ${o.rms_pct.toFixed(4)} %  errors ${o.error_pct.map((x) => x.toFixed(3)).join(' ')}  (${r.unknowns} unknowns, ${r.seconds.toFixed(1)} s, ${r.peak_mb} MB)`);
  return o;
}
const best = (): Fit => [...done.values()].reduce((a, b) => (b.misfit < a.misfit ? b : a));
for (let k = 0; k <= 12; k++) await fit(0.25 + 0.02 * k);
for (const [step, n] of [[0.005, 4], [0.001, 5]] as const) { const c = best().nu; for (let k = -n; k <= n; k++) { const nu = c + k * step; if (nu > 0.2499 && nu < 0.4901) await fit(nu); } }
const b = best();
writeFileSync(join(dir, 'calibration.json'), JSON.stringify({ measured_Hz: measured, nu: b.nu, E_GPa: Number(b.E_GPa.toFixed(2)), at_end_of_range: b.nu <= 0.25 || b.nu >= 0.49, best: b, all: [...done.values()].sort((x, y) => x.nu - y.nu) }, null, 1) + '\n', { flag: 'wx' });
console.log(`best: nu ${b.nu} E ${b.E_GPa.toFixed(2)} GPa rms ${b.rms_pct.toFixed(4)} %`);
