// SPDX-License-Identifier: GPL-3.0-or-later
// The other half of a body solved as one half with a half turn (periodic condition with m): an array of two copies draws the
// whole. Values at a point and at its image after the turn, and the potential, whose sign the crystal decides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '@amp/physics';
import { buildSpace, cellPeriods, evalPoint, locateIn } from '../src/index.ts';

type Any = any;
const cut = ['bnd:out.e0', 'bnd:out.e1'], pts = [[0.13, 0.11, 0.07], [-0.31, 0.2, 0.15], [0.42, 0.05, 0.02]].map((p) => p.map((x) => x * 1e-6)), um = (v: number) => `${v} um`;
async function solve(m: number, light: boolean, euler: string[]) {
  const half = [{ id: 'half', type: 'periodic', select: cut, settings: { m } }], rest = ['bnd:out.e2', 'bnd:out.e3', 'bnd:out.e4', 'bnd:s.bottom'];
  const spec: Any = { schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 3, features: [{ id: 'out', type: 'polygon', settings: { points: [[-0.5, 0], [0, 0], [0.5, 0], [0.4, 0.3], [-0.5, 0.35]].map((p) => p.map(um)) } }, { id: 's', type: 'extrude', settings: { z0: um(0), layers: [{ id: 'a', thickness: um(0.2), sketch: ['out'], nz: 1 }] } }] },
    materials: [{ id: 'LN', ref: 'materials/linbo3-congruent', T: '300 K', override: { mu_r: 1, ...(light ? { eps_r: 5 } : {}) }, select: ['dom:out'] }],
    physics: light ? [{ id: 'em', type: 'emw', select: ['dom:s'], bcs: [...half, { id: 'w', type: 'pec', select: rest }] }] : [{ id: 'so', type: 'elastic', select: ['dom:s'], settings: { model: '3d' }, bcs: half }, { id: 'es', type: 'electrostatics', select: ['dom:s'], bcs: [{ id: 'g', type: 'ground', select: ['bnd:s.bottom'] }] }],
    couplings: light ? [] : [{ id: 'pz', type: 'piezoelectric', from: 'so', to: 'es', settings: { euler } }], mesh: { size: { hmax: um(0.3) } }, studies: [{ id: 'st', type: 'eigen', physics: light ? ['em'] : ['so', 'es'], settings: { nModes: 6 } }] };
  const p = await prepareRun(spec), s = await runStudy(p);
  return { s, sp: buildSpace(p.mesh, [{ type: 'array', copies: [2] }], cellPeriods(spec, p.mesh)) };
}
const read = (r: Awaited<ReturnType<typeof solve>>, e: string, step: number, P: number[][]) => { const q = locateIn(r.sp, P.flat()); assert.ok(Array.from(q.cell).every((c) => c >= 0)); return Array.from(evalPoint(r.s, e, q, { step }).values); };
const turned = pts.map(([x, y, z]) => [-x!, -y!, z!]);

test('two copies are the whole body: displacement and light at the image of a point, for both classes', async () => {
  for (const m of [0, 1]) for (const light of [false, true]) {
    const r = await solve(m, light, ['-45 deg', '90 deg', '90 deg']), step = light ? 0 : 5, g = m ? -1 : 1, name = light ? 'em.E_re' : 'so.u', all = ['x', 'y', 'z'].map((c) => [read(r, `${name}.${c}`, step, pts), read(r, `${name}.${c}`, step, turned)] as const), top = Math.max(...all.flat(2).map(Math.abs));
    assert.ok(top > 0);
    all.forEach(([a, b], d) => a.forEach((v, i) => assert.ok(Math.abs(b[i]! - (d < 2 ? -g : g) * v) < 1e-9 * top, `m ${m}, ${name}, axis ${d}: ${v} ${b[i]}`)));
  }
});

test('a potential with the other sign than the motion is refused in the copy, not drawn wrong', async () => {
  for (const m of [0, 1]) { const r = await solve(m, false, ['-45 deg', '90 deg', '90 deg']); assert.throws(() => read(r, 'es.V', 5, pts), /changes its sign with the half turn/); }
});
