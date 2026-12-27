// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { REPO_ROOT } from '../../../../../packages/eval/src/node-io.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';
import { keep, prepared, stepCurve, timeConstant } from '../shared-heat/step-response.ts';

const { parse } = createRequire(join(REPO_ROOT, 'packages/eval/package.json'))('yaml');
const MODE = 'sims/sic-ring-heater-mode.yaml', LAMBDA_PM = 1.55e6, C0 = 299792458;
/** Measured line spacing in Hz of the two rings (an input of the blind file). */
const SPACING: Record<number, number> = { 36: 475e9, 18: 963e9 };
let dt = 2e-8;
export const edit: Hook['edit'] = (m) => { keep(m); const p = (m.params as Record<string, { value: number }>).dt; if (p) dt = p.value * 1e-9; };

/** The mode with the highest effective index among those with a TE share below one half. */
async function tm(params: Record<string, unknown>, level: number): Promise<{ slope: number; ng: number; te: number; neff: number }> {
  const m = parse(readFileSync(join(REPO_ROOT, MODE), 'utf8')) as { params: Record<string, Record<string, unknown>> };
  for (const [k, v] of Object.entries(params)) if (m.params[k]) m.params[k] = { ...m.params[k], value: v };
  const { run } = await prepared(m as never, 'mode', 'ewg', level), s = (await run()).scalars as Record<string, { value: number }>;
  const g = (n: string, k: number): number => { const v = s[`${n}_${k}`] ?? s[`ewg.${n}_${k}`]; if (!v) throw new Error(`no ${n}_${k} in ${Object.keys(s).join(', ')}`); return v.value; };
  for (let k = 0; k < 4; k++) if (g('teFraction', k) < 0.5) return { slope: g('dneff', k), ng: g('ng', k), te: g('teFraction', k), neff: g('neff', k) };
  throw new Error('no TM mode among the first four');
}
export const extract: Hook['extract'] = async (sol, c) => {
  if (c.id.startsWith('tau')) return timeConstant(await stepCurve(c, { dt, until: 0.9992 }), 0.999) * 1e6;
  if (c.id.startsWith('core_rise')) return (await stepCurve(c, { dt, until: 0 })).final;
  const o = await tm(c.params, c.level!);
  if (c.id.startsWith('ng')) return o.ng;
  if (c.id.startsWith('te')) return o.te;
  if (c.id.startsWith('slope')) return o.slope;
  const R = Number(c.params.R0 ?? 36), spacing = SPACING[R];
  if (!spacing) throw new Error(`no line spacing for a ring of ${R} um`);
  return (LAMBDA_PM * o.slope * (await stepCurve(c, { dt, until: 0 })).final) / (C0 / (2 * Math.PI * R * 1e-6 * spacing));
};
