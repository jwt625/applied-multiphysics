// SPDX-License-Identifier: GPL-3.0-or-later
// Complex stress of a driven solid (lane transducer-cells, 2026-12-27): T = C (1 + i eta) : S - e^T . E with E = -grad V and
// the tensors in the axes of the model. Names of the static solid with _re and _im. Nodal values are averages of the
// cells around a node; the values of each cell come along for a view material by material, as in elastic/index.ts.
// Absorbing layers have none (NaN): the stretched field there is not that of a body.

import { FRESH } from '@amp/spec/fresh';
import { NPC, nCells, nNodes } from '../common/mesh.ts';
import { gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import { refNodes } from '../elastic/index.ts';
import type { PiezoProblem } from './piezo.ts';

export interface StressField { name: string; data: Float64Array; element: Float64Array; group: Int32Array }

const VOIGT = ['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'];
export const stressNames = (dim: number): string[] => (dim === 2 ? ['sxx', 'syy', 'sxy', 'szz'] : VOIGT);

/** `only`: components to return (default all) */
export function drivenStress(p: Pick<PiezoProblem, 'mesh' | 'solid' | 'dielectric' | 'matOf' | 'mats' | 'layers'>, ur: Float64Array, ui: Float64Array, Vr: Float64Array, Vi: Float64Array, only?: readonly string[]): StressField[] {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m);
  const all = stressNames(dim), names = only ? all.filter((s) => only.includes(s)) : all, I = names.map((s) => VOIGT.indexOf(s)), ns = names.length;
  const strange = only?.find((s) => !all.includes(s));
  if (strange !== undefined) throw new Error(`stress: '${strange}' is not a component of this ${dim}D model (${all.join(', ')})`);
  const group = Int32Array.from({ length: nc }, (_, e) => (p.solid[e] && !(p.layers && p.layers.of[e]! >= 0) ? p.matOf[e]! : -1));
  const out = names.flatMap((s) => ['re', 'im'].map((c): StressField => ({ ...FRESH, name: `${s}_${c}`, data: new Float64Array(nn), element: new Float64Array(nc * k).fill(NaN), group })));
  const pts = refNodes(m.cells.type), t = shapeTable(m.cells.type, { n: k, dim, pts: Float64Array.from(pts.flatMap((x) => Array.from(x))), wts: new Float64Array(k).fill(1) } as unknown as Parameters<typeof shapeTable>[1]);
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), cnt = new Float64Array(nn), V = [[0, 5, 4], [5, 1, 3], [4, 3, 2]];
  const Sr = new Float64Array(6), Si = new Float64Array(6), gr = new Float64Array(3), gi = new Float64Array(3);
  for (let e = 0; e < nc; e++) {
    if (group[e]! < 0) continue;
    const mt = p.mats[p.matOf[e]!]!, pz = p.dielectric[e] && mt.e ? mt.e : null, eta = mt.eta ?? 0;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    for (let a = 0; a < k; a++) {
      physGrad(t, a, X, dim, G);
      Sr.fill(0); Si.fill(0); gr.fill(0); gi.fill(0);
      for (let b = 0; b < k; b++) {
        const v = m.cells.conn[k * e + b]!;
        for (let i = 0; i < dim; i++) {
          const g = G[dim * b + i]!;
          for (let d = 0; d < dim; d++) { const r = V[d]![i]!; Sr[r]! += g * ur[dim * v + d]!; Si[r]! += g * ui[dim * v + d]!; }
          if (pz) { gr[i]! += g * Vr[v]!; gi[i]! += g * Vi[v]!; }
        }
      }
      const v = m.cells.conn[k * e + a]!;
      for (let j = 0; j < ns; j++) {
        const c = mt.C![I[j]!]!;
        let x = 0, y = 0;
        for (let l = 0; l < 6; l++) { x += c[l]! * (Sr[l]! - eta * Si[l]!); y += c[l]! * (Si[l]! + eta * Sr[l]!); }
        if (pz) for (let i = 0; i < dim; i++) { x += pz[i]![I[j]!]! * gr[i]!; y += pz[i]![I[j]!]! * gi[i]!; }
        out[2 * j]!.element[k * e + a] = x; out[2 * j + 1]!.element[k * e + a] = y;
        out[2 * j]!.data[v]! += x; out[2 * j + 1]!.data[v]! += y;
      }
      cnt[v]!++;
    }
  }
  for (const f of out) for (let v = 0; v < nn; v++) f.data[v] = cnt[v] ? f.data[v]! / cnt[v]! : NaN;
  return out;
}
