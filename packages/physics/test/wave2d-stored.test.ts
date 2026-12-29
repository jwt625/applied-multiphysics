// SPDX-License-Identifier: GPL-3.0-or-later
// Stored results of the 2D wave study: three library models that solve in about a second each. The daily regression set has
// no 2D wave paper (the shortest takes 7 minutes). The numbers are those of 2026-12-28. When one moves by more than 1e-6,
// find the cause first, then store the new number with the reason.
// Run: node --max-old-space-size=1536 --test packages/physics/test/wave2d-stored.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { prepareRun, runStudy } from '../src/index.ts';

const STORED: Array<[id: string, what: string, numbers: Record<string, number>]> = [
  ['bragg-mirror-ports', 'two ports with two modes each', { neff_1_0: 1.4444000000000874, neff_1_1: 1.2188791181977037, S11_re: -0.7067713076141001, S11_im: 0.6491727602844828, S12_re: 0.1901911561630705, S12_im: 0.20706610093255154, S11_11_re: -0.3926167214821853, S11_11_im: -0.8637751025876819 }],
  ['anti-reflection-quarter-wave-layer', 'plane wave on a repeating cell', { r_re: 0.030366936510626715, r_im: 0.0016297286447614794, t_re: -0.14593295199191375, t_im: -0.7926397757092318, T: 0.9990751931515048 }],
  ['pec-post-scattering', 'scattering in the open', { sigma2d_fwd: 0.3158276669876061, sigma2d_back: 0.04918965214009676, sigma2d_total: 0.07370407382293405 }],
];
for (const [id, what, numbers] of STORED) test(`${id}: ${what}, as stored`, async () => {
  const spec = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as { studies: Array<{ id: string; physics: string[] }> }, st = spec.studies.find((s) => s.id === 's')!;
  const sol = await runStudy(await prepareRun({ spec, physicsId: st.physics[0]!, studyId: 's' }));
  // both parts of a complex number are compared on the scale of the largest one
  for (const [k, want] of Object.entries(numbers)) {
    const got = sol.scalars[k]!.value, scale = /_(re|im)$/.test(k) ? Math.max(...Object.entries(numbers).filter(([q]) => /_(re|im)$/.test(q)).map(([, v]) => Math.abs(v))) : Math.abs(want);
    assert.ok(Math.abs(got - want) <= 1e-6 * scale, `${k}: ${got}, stored ${want}`);
  }
});
