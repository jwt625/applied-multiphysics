// SPDX-License-Identifier: GPL-3.0-or-later
// Complete table of DevLog-070 section 6: every reference row at two nested mesh levels, deviations in 1e-4. Not part of
// the test command. Usage: node test/eddy-all.ts [cells per skin depth asked of the mesh, default 2]
import { foilCoil, londonCoax, REF, roundWire, S, solve, sphere, twoWires } from './eddy-common.ts';

type Any = any;
const per = Number(process.argv[2] ?? 2), e = (x: number, ref: number) => ((x / ref - 1) * 1e4).toFixed(2).padStart(8);
const table = async (name: string, rows: Any[], build: (r: Any) => Any, cols: (s: Any, r: Any) => string[]): Promise<void> => {
  console.log(name);
  for (const r of rows) for (const h of [1, 0.5]) {
    const s = await solve(build(r), h);
    console.log(' ', String(Object.values(r)[0]).padEnd(6), `level ${h === 1 ? 0 : 1}`, ...cols(s, r), `cells ${S(s, 'cellsPerDepth').toFixed(2)}`, `unknowns ${s.stats.dof}`);
  }
};
await table('round wire: depth / radius', REF.round_wire.rows, (r) => roundWire(r, per), (s, r) => ['R', e(S(s, 'R_per_m'), r.R), 'L', e(S(s, 'L_per_m'), r.L)]);
await table('two wires: depth / radius', REF.two_wires.rows, (r) => twoWires(r, per), (s, r) => ['R', e(S(s, 'R_per_m'), r.R), 'L', e(S(s, 'L_per_m'), r.L)]);
await table('superconducting coax: penetration depth, m', REF.london_coax.rows, (r) => londonCoax(r), (s, r) => ['L', e(S(s, 'L_per_m'), r.L)]);
await table('sphere: depth / radius', REF.sphere.rows, (r) => sphere(r, per), (s, r) => ['P', e(S(s, 'P_loss'), r.P)]);
await table('foil coil: depth / thickness', REF.foil_coil.rows, (r) => foilCoil(r, per), (s, r) => ['R', e(S(s, 'R_w'), r.R), 'L', e(S(s, 'L_w'), r.L)]);
