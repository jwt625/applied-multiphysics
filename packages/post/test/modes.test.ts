// SPDX-License-Identifier: GPL-3.0-or-later
// Mode picking (modes.ts): closed-form modes of a free square and a free sphere through the elastic solver, and
// invariance of the score of a degenerate pair under rotation of the pair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectTriMesh, nNodes } from '@amp/physics/common/mesh';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { attachMesh, rankModes, signChanges, sweptVolume } from '../src/index.ts';

const E = 200e9, nu = 0.3, rho = 8000, G = E / (2 * (1 + nu));
const steel = (select: string[]) => [{ id: 'steel', override: { E: { value: E, unit: 'Pa' }, nu, rho: { value: rho, unit: 'kg/m^3' } }, select }];

function solOf(m: Mesh, f: number[], us: Array<(x: number, y: number) => [number, number]>, scalars: Solution['scalars'] = {}): Solution {
  const nn = nNodes(m), fields = us.map((u, step): FieldData => {
    const data = new Float64Array(2 * nn);
    for (let i = 0; i < nn; i++) data.set(u(m.nodes[2 * i]!, m.nodes[2 * i + 1]!), 2 * i);
    return { name: 'u', unit: 'm', space: 'H1P2', components: 2, data, step };
  });
  return attachMesh({ meshHash: m.hash, fields, scalars, steps: { kind: 'eigen', values: Float64Array.from(f), unit: 'Hz' }, stats: { dof: nn, solver: 'none' }, timing: {},
    run: { engine: 'test', specHash: '0'.repeat(64), meshHash: m.hash, startedAt: '2026-12-26T00:00:00.000-08:00', platform: { runtime: 'node' }, fidelity: 'rigorous' } } as unknown as Solution, m);
}

test('pattern: the shear mode of a free square (exact frequency c_s / (sqrt 2 a)) is found among rigid and other modes', async () => {
  const a = 0.01, spec = {
    schema: 'amp-spec/0', id: 'square', title: 'free square', geometry: { dim: 2, features: [{ id: 'sq', type: 'rect', settings: { size: ['10 mm', '10 mm'], center: ['5 mm', '5 mm'] } }] },
    materials: steel(['dom:sq']), physics: [{ id: 'solid', type: 'elastic', select: ['dom:sq'], settings: { model: 'plane-strain' }, bcs: [] }],
    mesh: { size: { hmax: '1 mm' } }, studies: [{ id: 'eig', type: 'eigen', physics: ['solid'], settings: { nModes: 12 } }],
  };
  const sol = await runStudy(await prepareRun({ spec }));
  const r = rankModes(sol, { kind: 'pattern', pattern: { x: 'cos(pi*x/a)*sin(pi*y/a)', y: '-sin(pi*x/a)*cos(pi*y/a)' } }, { params: { a: { si: a, unit: 'm' } } });
  const exact = Math.sqrt(G / rho) / (Math.SQRT2 * a);
  assert.ok(Math.abs(r.best.value / exact - 1) < 2e-5, `${r.best.value} vs ${exact}`);
  assert.ok(r.best.score > 0.9999 && r.clear, JSON.stringify(r.best));
  assert.equal(r.left_out.length, 3, 'three rigid motions left out');
});

test('swept-volume: the breathing mode of a free sphere (exact root) is found; the swept volume has the right size', async () => {
  const R = 0.05, spec = {
    schema: 'amp-spec/0', id: 'sphere', title: 'free sphere, upper half section',
    geometry: { dim: 2, axisym: true, features: [
      { id: 'disc', type: 'circle', settings: { center: ['0 mm', '0 mm'], radius: '50 mm' } },
      { id: 'quad', type: 'rect', settings: { size: ['100 mm', '100 mm'], center: ['50 mm', '50 mm'] } },
      { id: 'ball', type: 'intersection', settings: { inputs: ['disc', 'quad'] } }] },
    materials: steel(['dom:ball']), physics: [{ id: 'solid', type: 'elastic', select: ['dom:ball'], settings: { model: 'axisym' }, bcs: [{ id: 'eq', type: 'roller', select: ['bnd:quad.bottom'] }] }],
    mesh: { size: { hmax: '5 mm' } }, studies: [{ id: 'eig', type: 'eigen', physics: ['solid'], settings: { nModes: 10 } }],
  };
  const sol = await runStudy(await prepareRun({ spec }));
  // Lamb: x cot x = 1 - x^2 / (4 (c_s / c_l)^2), x = omega R / c_l
  const cl2 = (E * (1 - nu)) / ((1 + nu) * (1 - 2 * nu)) / rho, s = G / rho / cl2;
  const g = (x: number) => x / Math.tan(x) - 1 + (x * x) / (4 * s);
  let lo = 2, hi = 3.1; for (let i = 0; i < 80; i++) { const c = (lo + hi) / 2; if (g(lo) * g(c) <= 0) hi = c; else lo = c; }
  const exact = (lo * Math.sqrt(cl2)) / (2 * Math.PI * R);
  const r = rankModes(sol, { kind: 'swept-volume', boundaries: ['bnd:disc.edge'] });
  assert.ok(Math.abs(r.best.value / exact - 1) < 1e-4, `${r.best.value} vs ${exact}: ${JSON.stringify(r.groups)}`);
  assert.ok(r.clear, JSON.stringify(r.groups));
});

test('swept volume of a uniform expansion, sign changes, and errors', () => {
  const m = rectTriMesh({ x: [0, 2], y: [0, 1], nx: 6, ny: 4, order: 2 });
  const sol = solOf(m, [0, 5], [(x, y) => [x, y], (x, y) => [(x - 0.5) * (x - 1.5), y]], { teFraction_0: { value: 0.9, unit: '1' }, teFraction_1: { value: 0.1, unit: '1' } });
  const all = m.entities.boundaries.map((b) => b.id);
  assert.ok(Math.abs(sweptVolume(sol, all, { step: 0 }) - 4) < 1e-12, 'div u = 2 over an area of 2');
  const line = Array.from({ length: 41 }, (_, i) => [0.05 * i, 0.5]);
  assert.equal(signChanges(sol, 'u.x', line, { step: 1 }), 2);
  assert.deepEqual(rankModes(sol, { kind: 'value', order: 'highest' }, { where: [{ scalar: 'teFraction', min: 0.5 }] }).best.steps, [0]);
  assert.throws(() => rankModes(sol, { kind: 'value', order: 'highest' }, { where: [{ scalar: 'teFraction', min: 0.95 }] }), /none of the 2 modes/);
  assert.throws(() => rankModes(sol, { kind: 'pattern', pattern: { z: '1' } }), /components are x, y/);
  assert.throws(() => rankModes(sol, { kind: 'swept-volume', boundaries: all }, { density: { 'dom:nope': 1 } }), /not in the mesh/);
});

test('degenerate pair: the score does not depend on how the solver mixes the two modes', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 6, ny: 6, order: 2 });
  const A = (x: number, _y: number): [number, number] => [x - 0.5, 0], B = (_x: number, y: number): [number, number] => [0, y - 0.5];
  const other = (x: number, y: number): [number, number] => [(y - 0.5) * 0.7, (x - 0.5) * 0.7];
  for (const th of [0, 0.4, Math.PI / 4, 1.3]) {
    const c = Math.cos(th), s = Math.sin(th);
    const mix = (p: number, q: number) => (x: number, y: number): [number, number] => { const a = A(x, y), b = B(x, y); return [p * a[0] + q * b[0], p * a[1] + q * b[1]]; };
    const sol = solOf(m, [100, 100 * (1 + 1e-9), 130], [mix(c, s), mix(-s, c), other]);
    const r = rankModes(sol, { kind: 'pattern', pattern: { x: 'x - 0.5[m]' } });
    assert.deepEqual([...r.best.steps].sort(), [0, 1]);
    assert.ok(Math.abs(r.best.score - 1) < 1e-12, `mixing angle ${th}: ${r.best.score}`);
    assert.ok(r.clear);
    // taken alone, the modes of the pair would miss it at 45 degrees
    if (th === Math.PI / 4) assert.ok(Math.max(...r.best.each) < 0.51);
  }
});

test('degenerate pair split by the mesh: both halves are reported and the choice is not called clear', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 6, ny: 6, order: 2 }), th = 0.3, c = Math.cos(th), s = Math.sin(th);
  const mix = (p: number, q: number) => (x: number, y: number): [number, number] => [p * (x - 0.5), q * (y - 0.5)];
  const shear = (x: number, y: number): [number, number] => [(y - 0.5) * 0.7, (x - 0.5) * 0.7];
  const rule = { kind: 'pattern' as const, pattern: { x: 'x - 0.5[m]' } };
  const pair = (gap: number) => solOf(m, [100, 100 * (1 + gap), 130], [mix(c, s), mix(-s, c), shear]);
  const r = rankModes(pair(1e-4), rule);
  assert.deepEqual(r.best.steps, [0]);
  assert.ok(Math.abs(r.best.score - c * c) < 1e-12);
  assert.equal(r.clear, false);
  assert.deepEqual(r.split.map((g) => g.steps), [[1]]);
  assert.ok(Math.abs(r.best.score + r.split[0]!.score - 1) < 1e-12, 'the two halves add up to the wanted shape');
  // the same pair scored together
  const j = rankModes(pair(1e-4), rule, { degenerate: 1e-3 });
  assert.ok(j.clear && j.split.length === 0 && Math.abs(j.best.score - 1) < 1e-12);
  // swept volume (its score is a square root): right side, moved by the x part only
  const right = m.entities.boundaries.map((b) => b.id).filter((id) => id.endsWith('.right'));
  const w = rankModes(pair(1e-4), { kind: 'swept-volume', boundaries: right });
  assert.equal(w.clear, false); assert.deepEqual(w.split.map((g) => g.steps), [[1]]);
  // farther apart than `near`: two separate modes, decided by their scores
  assert.ok(rankModes(pair(2e-3), rule).clear);
  // a close neighbour without the wanted shape does not make the choice unclear
  assert.ok(rankModes(solOf(m, [100, 100.01], [mix(1, 0), shear]), rule).clear);
});
