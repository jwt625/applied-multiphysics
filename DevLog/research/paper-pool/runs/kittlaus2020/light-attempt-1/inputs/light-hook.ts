// SPDX-License-Identifier: GPL-3.0-or-later
// kittlaus2020, light: wavelength at which the index difference of the two lowest TE modes of the ridge equals
// L sin(angle)/(2 x 747.5 nm), found by repeated mode solves on one mesh. The target name holds the angle in 1/100 degree.

import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

let model: Record<string, unknown> | null = null;
export const edit: Hook['edit'] = (m) => { model = structuredClone(m); };
const done = new Map<number, number>();
let mesh: unknown = null;

export const extract: Hook['extract'] = async (_sol, c) => {
  if (mesh !== c.mesh) { done.clear(); mesh = c.mesh; }
  const dn = async (um: number): Promise<number> => {
    if (done.has(um)) return done.get(um)!;
    const x = structuredClone(model!) as { params: Record<string, { value: number }> };
    x.params.lambda0!.value = um;
    const prep = await prepareRun(x as unknown as Record<string, unknown>, { physicsId: 'ewg', studyId: 'modes', hFactor: 1 });
    const s = await runStudy({ ...prep, mesh: c.mesh });
    const te = Array.from(s.steps!.values).map((n, k) => ({ n, te: s.scalars[`teFraction_${k}`]!.value })).filter((m) => m.te > 0.5).sort((a, b) => b.n - a.n);
    if (te.length < 2) throw new Error('fewer than two TE modes');
    done.set(um, te[0]!.n - te[1]!.n);
    return done.get(um)!;
  };
  const g = Math.sin((Number(c.id.split('_')[1]) / 100) * (Math.PI / 180)) / (2 * 0.7475), miss = async (um: number): Promise<number> => (await dn(um)) - um * g;
  let a = 1.5, b = 1.6, fa = await miss(a), fb = await miss(b);
  for (let i = 0; i < 12 && Math.abs(b - a) > 1e-6; i++) { const t = Math.round((b - (fb * (b - a)) / (fb - fa)) * 1e7) / 1e7; a = b; fa = fb; b = t; fb = await miss(b); if (fb === fa) break; }
  if (!(b > 1.2 && b < 2)) throw new Error(`the wavelength ran out of range (${b} um)`);
  return b * 1000;
};
