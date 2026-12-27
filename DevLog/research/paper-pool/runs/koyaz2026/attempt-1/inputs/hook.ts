// SPDX-License-Identifier: GPL-3.0-or-later
// Phase-matched wavelengths of the harmonic and the difference-frequency process, from the index of the fundamental TE mode.

import type { Mesh, Solution } from '@amp/spec/types';
import { Guide, root } from '../shared-optics/wavelength-root.ts';
import { nLNe, nSiO2, rectIndex } from '../shared-optics/slab.ts';

type Json = Record<string, any>;
const PERIOD = 475e-9, PUMP = 775e-9, TOL = 1e-13;   // m; the root is good to better than 0.01 nm
let model: Json, guide: Guide | null = null;
export function edit(m: Json): void { model = m; guide = null; }

type N = (l: number) => Promise<number>;
/** L / (2 n(L/2)) = period; returns L */
const harmonic = async (n: N): Promise<number> => 2 * await root(async (l) => l / (await n(l)) - PERIOD, 0.98e-6, 1.01e-6, TOL);
/** n_p/775 nm + n_s/L_s - n_i/L_i = 1/period; the signal is searched on both sides of 1550 nm. */
async function signal(n: N): Promise<number> {
  const f: N = async (ls) => (await n(PUMP)) / PUMP + (await n(ls)) / ls - (await n(1 / (1 / PUMP - 1 / ls))) * (1 / PUMP - 1 / ls) - 1 / PERIOD;
  const grid = [1.1e-6, 1.3e-6, 1.55e-6, 1.8e-6, 2.1e-6, 2.4e-6, 2.7e-6], v: number[] = [];
  for (const x of grid) v.push(await f(x));
  const at = grid.slice(1).map((_, i) => i).filter((i) => v[i]! * v[i + 1]! < 0);
  if (at.length !== 1) throw new Error(`signal: ${at.length} solutions between 1100 and 2700 nm (${v.map((x) => (x * 1e-6).toFixed(3)).join(', ')} per um)`);
  return root(f, grid[at[0]!]!, grid[at[0]! + 1]!, TOL);
}

export async function extract(_: Solution, c: { id: string; mesh: Mesh }): Promise<number> {
  guide ??= new Guide(model, 'modes', c.mesh, { te: 0.5 });
  const n: N = async (l) => (await guide!.at(l)).neff;
  if (c.id.startsWith('signal')) return 1e9 * await signal(n);
  const L = await harmonic(n);
  if (c.id.startsWith('te_')) return (await guide.at(L / 2)).te;
  return 1e9 * L;
}
/** Effective-index estimate with the width at mid-height and the library fits typed in slab.ts. */
export function simple(id: string, p: Record<string, number>): number | null {
  if (!id.startsWith('pump_')) return null;
  const w = p.w_top! + p.t_film! * p.cot_wall!, f = (l: number): number => l / rectIndex(nLNe(l), nSiO2(l), w, p.t_film!, l) - PERIOD;
  let a = 0.8e-6, b = 1.2e-6;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (f(m) > 0) b = m; else a = m; }
  return 1e9 * (a + b);
}
