// SPDX-License-Identifier: GPL-3.0-or-later
// Complete comparison of the semiconductor solver with its references (test/semi.test.ts samples it). DevLog-069.
//   nice -n 10 node --max-old-space-size=1536 packages/physics/gates/semi.ts     exit code 1 when a limit is missed
import { rel, richardson, solve, type Any } from '../test/semi-common.ts';
import { REF, acDiode, junction, longDiode, mos, pin, rib } from '../test/semi-devices.ts';

let missed = 0;
async function row(name: string, spec: Any, value: (r: Any) => number, ref: number, limit: number, factors: number[]): Promise<void> {
  const v: number[] = [], t = performance.now();
  for (const f of factors) v.push(value(await solve(spec, { hFactor: f })));
  const x = factors.length > 2 ? richardson(v) : v.at(-1)!, d = rel(x, ref);
  if (!(d < limit)) missed++;
  console.log(`${d < limit ? 'pass' : 'MISS'}  ${name.padEnd(30)} ${x.toPrecision(7)}  ref ${ref.toPrecision(7)}  off ${d.toExponential(1)}  finest ${rel(v.at(-1)!, ref).toExponential(1)}  limit ${limit}  ${Math.round(performance.now() - t)} ms`);
}
const D = REF.devsim, C = (k: string, f: number) => (r: Any): number => r.scalars[k].value * f, three = [1, 0.5, 0.25];
for (const [V, c] of D.junction.rows) await row(`junction C ${V} V, F/cm^2`, junction(V), C('C_a', 1e-4 / 0.02e-6), c, 1.9e-4, three);
for (const [V, j] of D.pin.rows) await row(`p-i-n J ${V} V, A/cm^2`, pin(V), C('I_a', 1e-4 / 0.01e-6), j, 2e-3, three);
for (const r of REF.ac.rows) {
  await row(`diode C ${r.V} V (AC), F/cm^2`, acDiode(r.V), C('C_a', 1e-4 / 0.01e-6), r.C_F_cm2, 1e-3, three);
  if (r.V) await row(`diode J ${r.V} V, A/cm^2`, acDiode(r.V), C('I_a', 1e-4 / 0.01e-6), r.J_A_cm2, 1e-3, three);
}
for (const r of REF.reverse.rows) {
  await row(`long diode C ${r.V} V, F/cm^2`, longDiode(r.V), C('C_a', 1e-4 / 0.04e-6), r.C_F_cm2, 1e-3, three);
  if (r.V) await row(`long diode J ${r.V} V, A/cm^2`, longDiode(r.V), C('I_a', 1e-4 / 0.04e-6), r.J_A_cm2, 1e-3, three);
}
for (const r of REF.mos.rows) await row(`gate C ${r.V.toFixed(2)} V, F/m^2`, mos(r.V), C('C_g', 1 / 0.01e-6), r.C_F_m2, 2e-3, three);
for (const [V, si, ox] of D.rib.rows) {
  await row(`rib C ${V} V, silicon, F/cm`, rib(V, false), C('C_a', 1e-2), si, 3.9e-3, [1, 0.5]);
  await row(`rib C ${V} V, oxide, F/cm`, rib(V, true), C('C_a', 1e-2), ox, 3.1e-3, [1, 0.5]);
}
console.log(missed ? `${missed} missed` : 'all within limits');
process.exitCode = missed ? 1 : 0;
