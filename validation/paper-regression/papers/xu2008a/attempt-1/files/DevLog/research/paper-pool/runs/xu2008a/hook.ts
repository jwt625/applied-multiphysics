// SPDX-License-Identifier: GPL-3.0-or-later
// Resonances of a ring: m x wavelength = 2 pi R n(wavelength), n = index of the bent mode referred to the guide centre.
// The mode is the one with the largest share of |E|^2 in the core among those with a TE share of at least 0.5.

import type { Mesh, Solution } from '@amp/spec/types';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { rankModes } from '../../../../../packages/post/src/modes.ts';
import { root } from '../shared-optics/wavelength-root.ts';
import { rectIndex, nSiO2 } from '../shared-optics/slab.ts';

type Json = Record<string, any>;
let model: Json, memo = new Map<number, Promise<number>>();
export function edit(m: Json): void { model = m; memo = new Map(); }

async function index(lambda: number, mesh: Mesh): Promise<number> {
  const spec = structuredClone(model);
  spec.params.lambda0 = { value: lambda * 1e6, unit: 'um' };
  const ctx = await prepareRun({ spec, studyId: 'modes', hFactor: 4 });   // its coarse mesh is replaced by the given one
  const sol = await runStudy({ ...ctx, mesh });
  return rankModes(sol, { kind: 'energy-share', domains: ['dom:core'] }, { mesh, where: [{ scalar: 'teFraction', min: 0.5 }] }).best.value;
}

export async function extract(_: Solution, c: { id: string; mesh: Mesh }): Promise<number> {
  const R = model.params.R.value ? Number(model.params.R.value) * 1e-6 : Number(model.params.R) * 1e-6;
  const n = (l: number): Promise<number> => { const k = Number(l.toPrecision(13)); if (!memo.has(k)) memo.set(k, index(k, c.mesh)); return memo.get(k)!; };
  const order = async (l: number): Promise<number> => 2 * Math.PI * R * (await n(l)) / l;
  const line = (m: number): Promise<number> => root(async (l) => (await order(l)) - m, 1.54e-6, 1.55e-6, 1e-13);
  const m0 = Math.floor(await order(1.54e-6)), a = await line(m0), b = await line(m0 + 1);
  const [m, near] = Math.abs(a - 1.54e-6) <= Math.abs(b - 1.54e-6) ? [m0, a] : [m0 + 1, b];
  if (c.id === 'order') return m;
  if (c.id.startsWith('line')) return 1e9 * near;
  return 1e9 * (c.id.startsWith('spacing_short') ? near - await line(m + 1) : await line(m - 1) - near);
}

const nSi = (l: number): number => {   // library table (Li 1980, 293 K), linear between rows
  const x = [1.4, 1.45, 1.55, 1.6, 1.65, 1.7], y = [3.4896, 3.4845, 3.4757, 3.4719, 3.4684, 3.4653], i = Math.max(0, Math.min(4, x.findIndex((v) => v > l * 1e6) - 1));
  return y[i]! + (y[i + 1]! - y[i]!) * (l * 1e6 - x[i]!) / (x[i + 1]! - x[i]!);
};
/** Straight-guide estimate: spacing = lambda^2 / (2 pi R ng) at 1540 nm, ng from the effective-index method. */
export function simple(id: string, p: Record<string, number>): number | null {
  if (id !== 'spacing') return null;
  const n = (l: number): number => rectIndex(nSi(l), nSiO2(l), p.w_core!, p.t_core!, l), l = 1.54e-6, h = 5e-9;
  return 1e9 * l * l / (2 * Math.PI * p.R! * (n(l) - l * (n(l + h) - n(l - h)) / (2 * h)));
}
