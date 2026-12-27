// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { REPO_ROOT } from '../../../../../packages/eval/src/node-io.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';
import { crossing, keep, modeOf, stepCurve, type Curve } from '../shared-heat/step-response.ts';
import { onePole, squareWave } from './square-wave.ts';

const { parse } = createRequire(join(REPO_ROOT, 'packages/eval/package.json'))('yaml');
const MODE = 'sims/graphene-heater-ring-mode.yaml', LAMBDA_NM = 1350;
const DRIVE = 60e3, CUTOFF = 10e3;   // Hz, p.7875
let dt = 1e-8, curve: Promise<Curve> | null = null;
export const edit: Hook['edit'] = (m) => { keep(m); curve = null; const p = (m.params as Record<string, { value: number }>).dt; if (p) dt = p.value * 1e-9; };
export const extract: Hook['extract'] = async (sol, c) => {
  if (c.id === 'shift') {
    // 1 mW of electrical power; rise of the ring from the axisymmetric solve, optical slope from the planar mode solve
    const rise = (await stepCurve(c, { dt, until: 0 })).final;
    const o = await modeOf(parse(readFileSync(join(REPO_ROOT, MODE), 'utf8')), c.params, c.level!);
    if (o.te < 0.5) throw new Error('mode 0 is not the TE mode');
    return (LAMBDA_NM * o.slope * rise) / o.ng;
  }
  if (c.id.startsWith('core_rise')) return (await stepCurve(c, { dt, until: 0 })).final;
  if (c.id.startsWith('one time constant')) return squareWave(onePole(2.5e-6), DRIVE, CUTOFF, c.id.endsWith('filter') ? 1 : 0).time * 1e6;
  const y = await (curve ??= stepCurve(c, { dt, until: 0.9999 }));
  if (c.id.endsWith('_step') || c.id.startsWith('rise of')) return (crossing(y, 0.9) - crossing(y, 0.1)) * 1e6;
  const s = squareWave(y, DRIVE, CUTOFF, c.id.endsWith('_bare') ? 0 : c.id.endsWith('_second') ? 2 : 1);
  return c.id.startsWith('sag') ? s.sag : s.time * 1e6;
};
