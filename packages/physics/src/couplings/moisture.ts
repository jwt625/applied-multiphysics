// SPDX-License-Identifier: GPL-3.0-or-later
// Coupling moisture-swelling (moisture -> elastic, DevLog-073): free strain beta S (w - w_ref), equal in all directions, as
// one more term of the stress-free strains of the solid (elastic/strain.ts). It adds to a thermal strain, which keeps its
// own reference state. `concentration: mean` takes the volume mean of w in each domain instead of the local value.

import * as z from 'zod';
import { quantity, type Registration } from '@amp/spec';
import type { RunContext, Solution } from '@amp/spec/types';
import type { StressFreeStrain } from '../elastic/strain.ts';
import { assembleCells } from '../common/scalar.ts';
import { cellMask, nCells, nNodes } from '../common/mesh.ts';
import { optionalCellProp, physicsNode, q as qty } from '../common/ctx.ts';
import { moistureCells } from '../moisture/index.ts';
import { nodalAt, type CouplingImpl } from './core.ts';

/** Volume mean of the nodal field w over each mesh domain (weight r on axisymmetric meshes); NaN without cells in `mask`. */
function domainMeans(down: RunContext, mask: Uint8Array, w: Float64Array): Float64Array {
  const m = down.mesh, one = new Float64Array(mask.length).fill(1);
  return Float64Array.from(m.entities.domains, (_, d) => {
    const F = assembleCells(m, { mask: Uint8Array.from(mask, (v, e) => (v && m.cells.domain[e] === d ? 1 : 0)), weight: m.axisym ? 'r' : 'none', f: one }).F!;
    let s = 0, vol = 0; for (let v = 0; v < F.length; v++) { s += F[v]! * w[v]!; vol += F[v]!; }
    return s / vol;
  });
}

const moistureSwelling: CouplingImpl = {
  type: 'moisture-swelling', from: 'moisture', to: 'elastic', kind: 'sequential',
  map({ up, upId, down, node }: { up: Solution; upId: string; down: RunContext; node: { id: string; settings?: unknown } }) {
    const who = `moisture-swelling '${node.id}'`, m = down.mesh, nc = nCells(m);
    const s = (node.settings ?? {}) as { w_ref?: unknown; time?: unknown; concentration?: 'local' | 'mean' };
    if (s.w_ref === undefined) throw new Error(`${who}: settings.w_ref is required (w at which the solid is free of swelling strain; 0 = dry)`);
    const f = nodalAt(up, 'w', s.time === undefined ? undefined : qty(down.spec, s.time, `couplings.${node.id}.settings.time`), who, 'moisture', 'moisture field');
    if (f.data.length !== nNodes(m)) throw new Error(`${who}: the moisture field is not nodal on the study mesh`);
    const { mask, S } = moistureCells({ ...down, physicsId: upId }), solid = cellMask(m, physicsNode(down.spec, down.physicsId).select);
    const both = Uint8Array.from(mask, (v, e) => (v && solid[e] ? 1 : 0)), beta = optionalCellProp(down, 'beta_moisture', both);
    if (!both.some((v) => v)) throw new Error(`${who}: '${upId}' and '${down.physicsId}' share no domain, so nothing would swell`);
    for (let e = 0; e < nc; e++) if (both[e] && !Number.isFinite(beta[e]!)) throw new Error(`${who}: no value for 'beta_moisture' in ${m.entities.domains[m.cells.domain[e]!]!.id}. Give it, or 0 for a material that does not swell`);
    const w_ref = qty(down.spec, s.w_ref, `couplings.${node.id}.settings.w_ref`), notes = [...f.notes];
    const coef = Float64Array.from(both, (v, e) => (v ? beta[e]! * S[e]! : 0));
    let data: StressFreeStrain = { coef, X: f.data, ref: w_ref, notes };
    if (s.concentration === 'mean') {
      const mean = domainMeans(down, both, f.data);
      data = { coef: Float64Array.from(coef, (c, e) => (c ? c * (mean[m.cells.domain[e]!]! - w_ref) : 0)), X: new Float64Array(nNodes(m)).fill(1), ref: 0, notes };
    }
    return { coupling: node.id, from: upId, kind: 'stress-free-strain', data: data as unknown as Record<string, unknown> };
  },
};

export const MOISTURE_COUPLINGS: CouplingImpl[] = [moistureSwelling];
export const MOISTURE_COUPLING_REGISTRATIONS: Registration[] = [
  { kind: 'coupling', type: 'moisture-swelling', owner: '@amp/physics', for: ['moisture', 'elastic'], description: 'Swelling strain beta_moisture C_sat (w - w_ref) in the elastic physics, added to a thermal strain',
    settings: z.strictObject({
      w_ref: quantity('1', { ge: 0 }).meta({ description: 'w at which the solid is free of swelling strain; 0 = dry' }),
      time: quantity('s').optional().meta({ description: 'only for a time study: the time whose moisture is used, between the first and the last stored time (straight line between two stored steps). Absent: the last stored time, with a note' }),
      concentration: z.enum(['local', 'mean']).optional().meta({ description: "'local' (default): strain from the concentration at each point; 'mean': from the volume mean in each domain" }),
    }) },
];
export const MOISTURE_NEEDS: Record<string, { to?: string[]; from?: string[] }> = { 'moisture-swelling': { from: ['beta_moisture'] } };
