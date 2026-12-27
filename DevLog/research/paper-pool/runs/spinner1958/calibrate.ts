// SPDX-License-Identifier: GPL-3.0-or-later
// Shear modulus from the first torsional resonance of the square bar, by CALIBRATION-RULE.md. The shared command has no fitting step.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startSolve } from '../../../../../packages/eval/src/repro/jobs.ts';

const dir = dirname(fileURLToPath(import.meta.url)), G0 = 80, f = 9797;
const out: Record<string, unknown> = {};
for (const nu of [0.285, 0.27, 0.29]) {
  const E = 2 * G0 * (1 + nu);
  const r = await startSolve({
    dir, model: 'sims/steel-bar-rectangular.yaml', study: 'twist_odd', params: { L: 15.202, w: 3.15, d: 3.15, E, nu, rho: 7814, cells: 2 }, change: null, level: 0.25,
    items: [{ id: 't1', unit: 'Hz', extract: { kind: 'mode' }, mode: { rule: { kind: 'pattern', pattern: { x: '-y*sin(pi*z/L)', y: 'x*sin(pi*z/L)' } } } }],
  }, 2048, 10);
  const f0 = r.values.t1!, G = G0 * (f / f0) ** 2, m = r.modes.t1!;
  out[String(nu)] = { G_GPa: G, E_GPa: 2 * G * (1 + nu), f_at_G0_Hz: f0, overlap: m.score, next_overlap: m.next?.score, unknowns: r.unknowns };
  console.log(`nu ${nu}: f(G0) ${f0.toFixed(3)} Hz, overlap ${m.score.toFixed(4)} (next ${m.next?.score.toFixed(4)}), G ${G.toFixed(4)} GPa, E ${(2 * G * (1 + nu)).toFixed(4)} GPa, ${r.unknowns} unknowns, ${r.seconds.toFixed(1)} s, ${r.peak_mb} MB`);
}
writeFileSync(join(dir, 'calibration.json'), JSON.stringify({ measured_Hz: f, by_poisson_ratio: out }, null, 1) + '\n', { flag: 'wx' });
