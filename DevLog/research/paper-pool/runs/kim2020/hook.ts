// SPDX-License-Identifier: GPL-3.0-or-later
// Sets the diffusivity of the polymer by the lag of 90 degrees at 500 Hz, then predicts the other frequencies. With one
// polymer on a perfect sink the answer depends on frequency / diffusivity only, so one step response serves all.
import { cellMask } from '../../../../../packages/physics/src/common/mesh.ts';
import { assembleCells } from '../../../../../packages/physics/src/common/scalar.ts';
import { heatProblemFromContext, solveHeat } from '../../../../../packages/physics/src/heat/index.ts';
import type { Hook, HookContext } from '../../../../../packages/eval/src/repro/model.ts';
import { keep, prepared, stepCurve, transfer, type Curve } from '../shared-heat/step-response.ts';

const CAL_HZ = 500, CAL_LAG = 90, DN_DT = 2.5e-4, LAMBDA = 1.55e-6;   // wavelength assumed, for the report-only power
type P = Record<string, { value: number | string }>;
let own: Record<string, unknown> = {};
export const edit: Hook['edit'] = (m) => { keep(m); own = structuredClone(m); };
const num = (k: string): number => Number((own.params as P)[k]!.value);
let curve: Promise<Curve> | null = null;
const at = async (c: HookContext): Promise<Curve> => (curve ??= stepCurve(c, { dt: num('dt') * 1e-6, until: 0.99999, steps: 250 }));
const db = (z: [number, number]): number => 20 * Math.log10(Math.hypot(...z));
/** Lag in degrees at `f`, followed from low frequency so that it can pass 180. */
function lag(c: Curve, f: number): number {
  const n = 80; let last = 0, sum = 0;
  for (let i = 1; i <= n; i++) { const [re, im] = transfer(c, 2 * Math.PI * f * (i / n) ** 2), a = Math.atan2(-im, re); let d = a - last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); sum += d; last = a; }
  return (sum * 180) / Math.PI;
}
/** Frequency of the starting diffusivity that has the calibration lag. */
function calibrated(c: Curve): number {
  let a = 10, b = 1e4;
  for (let i = 0; i < 50; i++) { const m = Math.sqrt(a * b); if (lag(c, m) < CAL_LAG) a = m; else b = m; }
  return Math.sqrt(a * b);
}
/** Direct check: sinusoidal heat flow at `f` with the calibrated diffusivity until periodic; lag of the last period. */
async function sine(c: HookContext, scale: number, f: number): Promise<number> {
  const m = structuredClone(own); (m.params as P).c_p!.value = num('c_p') * scale;
  const { ctx } = await prepared(m, 'step', 'ht', c.level!), p = heatProblemFromContext(ctx), per = 1 / f, n = 400, periods = 10;
  const mask = cellMask(ctx.mesh, ['dom:core']), w = assembleCells(ctx.mesh, { mask, weight: 'none', f: Float64Array.from(mask) }).F!, T0 = p.transient!.T0 as number;
  const bcs = p.bcs.map((b) => { if (b.type !== 'heat-flux') return b; const q = b.q as number; return { ...b, q: Object.assign((_x: ArrayLike<number>, t: number) => q * Math.sin(2 * Math.PI * f * t), { time: true }) }; });   // `time` marks it as changing with time
  const s = await solveHeat({ ...p, bcs, transient: { t0: 0, t1: periods * per, dt: per / n, T0, method: 'bdf2', save: Array.from({ length: n }, (_, i) => (periods - 1) * per + ((i + 1) * per) / n) } });
  let re = 0, im = 0;
  s.fields.forEach((x, i) => { let v = 0; for (let k = 0; k < w.length; k++) v += w[k]! * ((x.data as Float64Array)[k]! - T0); const a = (2 * Math.PI * (i + 1)) / n; re += v * Math.sin(a); im += v * Math.cos(a); });
  return (Math.atan2(-im, re) * 180) / Math.PI;
}
export const extract: Hook['extract'] = async (_sol, c) => {
  const s = await at(c), name = c.id.split(' ')[0]!;
  if (name === 'layer_dB') return db(transfer(s, 2 * Math.PI * num('f')));
  if (name === 'layer_lag') return lag(s, num('f'));
  if (name === 'Ppi') return LAMBDA / (2 * num('L_h') * 1e-3 * DN_DT) / s.final;   // the model runs at 1 mW
  const r = calibrated(s) / CAL_HZ;   // frequency in the starting model = r x real frequency
  if (name === 'D') return (num('k_p') / num('c_p') / r) * 1e6;
  if (name === 'lag_500_sine') return sine(c, r, CAL_HZ);
  const [kind, f] = name.split('_') as [string, string];
  return kind === 'lag' ? lag(s, Number(f) * r) : db(transfer(s, 2 * Math.PI * Number(f) * r)) - db(transfer(s, 2 * Math.PI * 10 * r));
};
