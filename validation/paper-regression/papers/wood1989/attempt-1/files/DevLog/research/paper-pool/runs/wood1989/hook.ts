// SPDX-License-Identifier: GPL-3.0-or-later
// Stress-induced strain (total strain less free contraction of the same metal) at the measuring line, x = x_r.
// Name of a value: <what>_<metal>_<|y|/h>[_mid], what = ex | hx | ey | gxy; _mid reads at half thickness instead of the front face.
//   ex   from the displacement: [ux(x_r + d) - ux(x_r - d)]/(2 d) - alpha dT, d = 0.05 in. At the joint y = 0 exactly: ux is the same
//        in both metals and stays regular there, so no stress at the singular line is used.
//   hx   the same strain from the stresses of that metal (Hooke), 0.001 in inside it at the joint. Check only.
//   ey, gxy from the stresses of that metal. They grow without limit at the joint, so the value there is a straight line through
//        y = 0.08 in and 0.04 in (half and a quarter of the thickness) carried on to y = 0. gxy = dux/dy + duy/dx.
// edit: levels above 1 are meshed anew, so the number of slices is divided too; levels below 1 are nested and refine the slices.
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';
import { resolveParams } from '../../../../../packages/spec/src/index.ts';
import { sample } from '../../../../../packages/post/src/sample.ts';

const IN = 0.0254;
let v: (k: string) => number;
export const edit: Hook['edit'] = (m, c) => {
  const s = resolveParams(m.params ?? {}).scope;
  v = (k) => s.get(k)!.si;
  if (c.level && c.level > 1) for (const f of (m.geometry as { features: Array<{ settings: { layers?: Array<{ nz?: number }> } }> }).features) for (const l of f.settings.layers ?? []) if (l.nz) l.nz = Math.max(1, Math.round(l.nz / c.level));
};
export const extract: Hook['extract'] = (sol, c) => {
  const g = /^(ex|hx|ey|gxy)_(steel|brass)_(\d+(?:p\d+)?)(_mid)?/.exec(c.id);
  if (!g) throw new Error(`no rule for '${c.id}'`);
  const [, what, metal, pos, mid] = g, side = metal === 'steel' ? 1 : -1, k = metal === 'steel' ? '_s' : '_b';
  const E = v(`E${k}`), nu = v(`nu${k}`), free = v(`a${k}`) * (v('T_cold') - v('T_hot')), x = v('x_r'), y = side * Number(pos!.replace('p', '.')) * v('h'), z = mid ? 0 : v('th') / 2;
  const at = (f: string, px: number, py: number, component = 0): number => {
    const r = sample(sol, f, [c.mesh.dim === 3 ? [px, py, z] : [px, py]], { mesh: c.mesh, component })[0]!;
    if (!Number.isFinite(r)) throw new Error(`'${c.id}': point outside the model`);
    return r;
  };
  if (what === 'ex') { const d = 0.05 * IN; return (at('u', x + d, y) - at('u', x - d, y)) / (2 * d) - free; }
  const strain = (py: number): number => {
    const s = (f: string): number => at(f, x, py);
    if (what === 'gxy') return (2 * (1 + nu) * s('sxy')) / E;
    return what === 'hx' ? (s('sxx') - nu * (s('syy') + s('szz'))) / E : (s('syy') - nu * (s('sxx') + s('szz'))) / E;
  };
  if (y !== 0) return strain(y);
  return what === 'hx' ? strain(side * 0.001 * IN) : 2 * strain(side * 0.04 * IN) - strain(side * 0.08 * IN);
};
