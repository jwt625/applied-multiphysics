// SPDX-License-Identifier: GPL-3.0-or-later
// A slice in which nothing varies between its sides refuses electrodes, loads and supports that change through it,
// before the run and in the solver. Two stacked boxes, together 0.1 mm thick.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Spec } from '@amp/spec/types';
import { boxMesh, nCells } from '../src/common/mesh.ts';
import { solvePiezoDriven, type PiezoDrivenProblem } from '../src/coupled/piezo-driven.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { ceramic } from './piezo-waves-common.ts';

const q = (value: unknown, unit: string) => ({ value, unit });
interface O { solid?: object[]; electric?: object[]; held?: string[]; override?: object; free?: boolean }
const both = (side: string): string[] => ['a', 'b'].map((x) => `bnd:${x}.${side}`), DOM = ['dom:a', 'dom:b'];
function slice(o: O): Spec {
  const box = (id: string, z: number) => ({ id, type: 'box', settings: { size: q([1, 1, 0.05], 'mm'), center: q([0, 0, z], 'mm') } });
  return {
    schema: 'amp-spec/0', id: 't', title: 't', params: { p0: { value: 1, unit: 'MPa' }, u0: { value: 1, unit: 'nm' }, w: { value: 0.1, unit: 'mm' } }, geometry: { dim: 3, features: [box('a', 0.025), box('b', 0.075)] },
    materials: [{ id: 'm', ref: 'materials/linbo3-congruent', override: { loss_factor: 0.02, ...o.override }, select: DOM }],
    physics: [
      { id: 's', type: 'elastic', select: DOM, settings: { model: '3d' }, bcs: [...(o.free ? [] : [{ id: 'along', type: 'periodic', select: ['bnd:a.zmin', 'bnd:b.zmax'], settings: { uniform: true } }]), { id: 'wall', type: 'fixed', select: o.held ?? both('xmin') }, ...(o.solid ?? [])] },
      { id: 'e', type: 'electrostatics', select: DOM, bcs: [{ id: 'g', type: 'ground', select: both('ymin') }, ...(o.electric ?? [{ id: 't', type: 'terminal', select: both('ymax'), settings: { V: q(1, 'V') } }])] }],
    couplings: [{ id: 'c', type: 'piezoelectric', from: 's', to: 'e', settings: { euler: [20, 40, 0].map((x) => q(x, 'deg')) } }],
    mesh: { size: { hmax: q(0.5, 'mm') } }, studies: [{ id: 'st', physics: ['s', 'e'], type: 'frequency', settings: { values: [q(1, 'MHz')] } }],
  } as unknown as Spec;
}
const run = async (o: O) => runStudy(await prepareRun(slice(o) as unknown as Record<string, unknown>));
const load = (id: string, select: string[], p: unknown) => ({ id, type: 'pressure', select, settings: { p } });
const pull = (id: string, select: string[], MPa: number) => ({ id, type: 'boundary-load', select, settings: { traction: [q(MPa, 'MPa'), q(0, 'Pa'), q(0, 'Pa')] } });
const plate = (id: string, box: string, V: number) => ({ id, type: 'potential', select: [`bnd:${box}.ymax`], settings: { V: q(V, 'V') } });

const refused: Array<[string, O, RegExp]> = [
  ['electrode on one box', { electric: [{ id: 'top', type: 'terminal', select: ['bnd:a.ymax'], settings: { V: q(1, 'V') } }] }, /'top' does not reach all the way through the slice/],
  ['two potentials through the slice', { electric: [plate('t1', 'a', 1), plate('t2', 'b', 2)] }, /electrodes 't1' and 't2' follow one another .* different potentials/],
  ['load on one box', { solid: [pull('push', ['bnd:a.xmax'], 1)] }, /'push' does not reach all the way/],
  ['a second load on one box', { solid: [pull('whole', both('xmax'), 1), pull('more', ['bnd:b.xmax'], 1)] }, /: 'more' does not reach all the way/],
  ['two loads through the slice', { solid: [pull('p1', ['bnd:a.xmax'], 1), pull('p2', ['bnd:b.xmax'], 2)] }, /'p1' and 'p2' follow one another .* different values/],
  ['one wave of pressure through the slice', { solid: [load('wave', both('xmax'), 'p0*sin(2*pi*z/w)')] }, /value of 'wave' varies through the slice/],
  ['load on an end', { solid: [load('end', ['bnd:a.zmin'], q(1, 'MPa'))] }, /'end' lies on a face across the slice/],
  ['support on one box', { held: ['bnd:a.xmin'] }, /'wall' does not reach all the way/],
  ['displacement that varies', { solid: [{ id: 'move', type: 'displacement', select: both('xmax'), settings: { ux: 'u0*z/w' } }] }, /value of 'move' varies through the slice/],
];
test('a slice with uniform: true refuses what changes through it, before the run and by the name of the condition', async () => {
  for (const [name, o, why] of refused) {
    const r = studyReadiness(slice(o), 'st');
    assert.equal(r.ready, false, name); assert.match(r.reasons.join(), why, name);
    await assert.rejects(run(o), why, name);
    assert.equal(studyReadiness(slice({ ...o, free: true }), 'st').ready, true, `${name}: fine without uniform`);
  }
  // a second box of 1 % of the thickness, without the electrode
  const thin = slice({ electric: [plate('top', 'a', 1)] }) as unknown as { geometry: { features: Array<{ settings: object }> } };
  thin.geometry.features[0]!.settings = { size: q([1, 1, 0.099], 'mm'), center: q([0, 0, 0.0495], 'mm') }; thin.geometry.features[1]!.settings = { size: q([1, 1, 0.001], 'mm'), center: q([0, 0, 0.0995], 'mm') };
  assert.match(studyReadiness(thin as unknown as Spec, 'st').reasons.join(), /'top' does not reach all the way/);
  // without a coupling
  const alone = slice({ solid: [pull('push', ['bnd:a.xmax'], 1)] }) as unknown as { physics: unknown[]; couplings?: unknown; studies: Array<{ physics: string[] }> };
  alone.physics.pop(); delete alone.couplings; alone.studies[0]!.physics = ['s'];
  assert.match(studyReadiness(alone as unknown as Spec, 'st').reasons.join(), /'push' does not reach all the way/);
  // without uniform, on two sides that repeat: the sentence speaks of the potentials
  const cell = slice({ free: true, held: both('ymin'), solid: [{ id: 'sides', type: 'periodic', select: [...both('xmin'), ...both('xmax')] }], electric: [{ ...plate('left', 'a', 1), select: both('xmin') }, { ...plate('right', 'a', 2), select: both('xmax') }] });
  assert.match(studyReadiness(cell, 'st').reasons.join(), /have different potentials but meet/); assert.doesNotMatch(studyReadiness(cell, 'st').reasons.join(), /wavevector/);
  // values of a material take no position at all
  await assert.rejects(run({ override: { rho: '4628*(1 + z/w)' } }), /unknown variable 'z'/);
});

test('conditions in two parts with one value, and values that vary across the section only, are solved', async () => {
  const u = async (o: O): Promise<number> => { assert.deepEqual(studyReadiness(slice(o), 'st').reasons, []); return (await run(o)).scalars.u_max!.value; };
  const one = await u({ solid: [pull('p', both('xmax'), 1)] }), two = await u({ solid: [pull('p1', ['bnd:a.xmax'], 1), pull('p2', ['bnd:b.xmax'], 1)], electric: [plate('t1', 'a', 1), plate('t2', 'b', 1)] });
  assert.ok(Math.abs(two / one - 1) < 1e-9, `${two} ${one}`);
  assert.ok(await u({ solid: [load('p', both('xmax'), 'p0*cos(y/w)')] }) > 0);
});

test('the solver itself: point supports, and different potentials that meet without a wavevector', async () => {
  const mesh = boxMesh({ x: [0, 1e-3], y: [0, 1e-3], z: [0, 1e-4], nx: 2, ny: 2, nz: 1, cell: 'tet10' }), n = nCells(mesh);
  const p = { mesh, model: '3d', solid: new Uint8Array(n).fill(1), dielectric: new Uint8Array(n).fill(1), matOf: new Int32Array(n), mats: [ceramic(0.4, 0.02)], solidBcs: [], ground: ['bnd:box.ymin'], potentials: [], terminals: [{ id: 't', select: ['bnd:box.ymax'], V: 1 }], freqs: [1e6] } as unknown as PiezoDrivenProblem;
  const along = [{ id: 'z', select: ['bnd:box.zmin', 'bnd:box.zmax'], uniform: true }];
  await assert.rejects(solvePiezoDriven({ ...p, periodic: along, solidBcs: [{ type: 'fixed', id: 'half', select: ['bnd:box.zmin'] }] }), /'half' lies on a face across the slice/);
  // a point holds one depth only; the points of a whole line through the slice hold the line
  const line = Array.from({ length: mesh.nodes.length / 3 }, (_, v) => v).filter((v) => mesh.nodes[3 * v] === 0 && mesh.nodes[3 * v + 1] === 0), dots = { ...mesh, pointNode: Int32Array.from(line), entities: { ...mesh.entities, points: line.map((_, i) => ({ id: `pnt:n${i}` })) } } as unknown as typeof mesh;
  const pin = (ids: string[]) => solvePiezoDriven({ ...p, mesh: dots, periodic: along, solidBcs: [{ type: 'fixed', id: 'pin', select: ids }] });
  assert.equal(line.length, 3);
  await assert.rejects(pin(['pnt:n0']), /'pin' does not reach all the way/);
  assert.ok((await pin(['pnt:n0', 'pnt:n1', 'pnt:n2'])).scalars.u_max!.value > 0);
  // left and right side repeat, with 1 V and 2 V on them
  await assert.rejects(solvePiezoDriven({ ...p, ground: [], terminals: [], periodic: [{ id: 'x', select: ['bnd:box.xmin', 'bnd:box.xmax'] }], potentials: [{ id: 'left', select: ['bnd:box.xmin'], V: 1 }, { id: 'right', select: ['bnd:box.xmax'], V: 2 }] }), /electrodes 'left' and 'right' have different potentials but meet/);
});
