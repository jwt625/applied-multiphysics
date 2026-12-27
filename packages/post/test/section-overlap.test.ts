// SPDX-License-Identifier: GPL-3.0-or-later
// Field of a 3D solution on a cross-section, and overlap of two modes, against closed forms (DevLog-075).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells, nNodes, rectTriMesh } from '@amp/physics/common/mesh';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { attachMesh, evalIntegral, fieldOnSection, modeOverlap } from '../src/index.ts';

const sol = (m: Mesh, fields: FieldData[], modes = 0): Solution => attachMesh({ meshHash: m.hash, fields, scalars: {}, ...(modes ? { steps: { kind: 'eigen', values: new Float64Array(modes).fill(1.5), unit: '1' } } : {}), stats: { dof: 1, solver: 'none' }, timing: {},
  run: { engine: 'test', specHash: '0'.repeat(64), meshHash: m.hash, startedAt: '2026-12-26T00:00:00.000-08:00', platform: { runtime: 'node' }, fidelity: 'rigorous' } } as unknown as Solution, m);
const nodal = (m: Mesh, name: string, f: (x: number, y: number, z: number) => number, p2: boolean): FieldData => ({ name, unit: 'K', space: p2 ? 'H1P2' : 'H1P1', components: 1, data: Float64Array.from({ length: nNodes(m) }, (_, i) => f(m.nodes[m.dim * i]!, m.nodes[m.dim * i + 1]!, m.nodes[m.dim * i + 2]!)) });

const um = 1e-6, box = { x: [0, 20 * um] as [number, number], y: [0, 10 * um] as [number, number], z: [0, 8 * um] as [number, number], nx: 5, ny: 4, nz: 3 };
const s2 = Math.SQRT1_2, planes = {
  'square to y': { origin: [3 * um, 4.3 * um, 1 * um], u: [1, 0, 0], v: [0, 0, 1] },
  tilted: { origin: [4 * um, 2 * um, 1 * um], u: [s2, s2, 0], v: [0, 0, 1] },
};
const section = (order: 1 | 2): Mesh => rectTriMesh({ x: [0, 6 * um], y: [0, 5 * um], nx: 7, ny: 5, order });

for (const [name, plane] of Object.entries(planes)) test(`temperature of a 3D model on a section ${name}: linear and quadratic fields to round-off`, () => {
  const at = (x: number, y: number): [number, number, number] => [0, 1, 2].map((d) => plane.origin[d]! + x * plane.u[d]! + y * plane.v[d]!) as [number, number, number];
  const linear = (x: number, y: number, z: number): number => 300 + 1e6 * x - 2e6 * y + 0.5e6 * z, square = (x: number, y: number, z: number): number => 300 + 1e11 * x * y - 3e11 * z * z + 1e6 * x;
  for (const [cell, f] of [['tet4', linear], ['hex8', linear], ['tet10', linear], ['tet10', square]] as const) for (const order of [1, 2] as const) {
    const m3 = boxMesh({ ...box, cell }), m2 = section(order), T = fieldOnSection(sol(m3, [nodal(m3, 'T', f, cell === 'tet10')]), 'T', plane, m2);
    assert.equal(T.data.length, nNodes(m2)); assert.equal(T.space, order === 2 ? 'H1P2' : 'H1P1');
    for (let i = 0; i < nNodes(m2); i++) { const e = f(...at(m2.nodes[2 * i]!, m2.nodes[2 * i + 1]!)); assert.ok(Math.abs(T.data[i]! / e - 1) < 1e-12, `${cell}: ${T.data[i]} against ${e}`); }
  }
});

test('vector field of a 3D model on a tilted section: every component of a linear field to round-off, kept in 3D axes', () => {
  const G = [[1e6, -2e6, 0.5e6], [3e6, 1e6, -4e6], [-1e6, 2e6, 2e6]], c0 = [100, -200, 300], F = (p: ArrayLike<number>, j: number): number => c0[j]! + G[j]![0]! * p[0]! + G[j]![1]! * p[1]! + G[j]![2]! * p[2]!;
  // tilted about two axes: u = (2, 1, 2)/3, v = (-2, 2, 1)/3
  const plane = { origin: [7 * um, 2 * um, 1 * um], u: [2 / 3, 1 / 3, 2 / 3], v: [-2 / 3, 2 / 3, 1 / 3] }, m2 = rectTriMesh({ x: [0, 5 * um], y: [0, 5 * um], nx: 6, ny: 5, order: 2 });
  for (const cell of ['tet4', 'tet10', 'hex8'] as const) {
    const m3 = boxMesh({ ...box, cell }), data = new Float64Array(3 * nNodes(m3)); for (let i = 0; i < nNodes(m3); i++) for (let j = 0; j < 3; j++) data[3 * i + j] = F(m3.nodes.subarray(3 * i, 3 * i + 3), j);
    const V = fieldOnSection(sol(m3, [{ name: 'q', unit: 'W/m^2', space: cell === 'tet10' ? 'H1P2' : 'H1P1', components: 3, data }]), 'q', plane, m2);
    assert.equal(V.components, 3); assert.equal(V.data.length, 3 * nNodes(m2));
    for (let i = 0; i < nNodes(m2); i++) { const x = m2.nodes[2 * i]!, y = m2.nodes[2 * i + 1]!, p = [0, 1, 2].map((d) => plane.origin[d]! + x * plane.u[d]! + y * plane.v[d]!); for (let j = 0; j < 3; j++) assert.ok(Math.abs(V.data[3 * i + j]! - F(p, j)) < 1e-12 * 400, `${cell} node ${i} component ${j}: ${V.data[3 * i + j]} against ${F(p, j)}`); }
  }
});

test('section: element types that cannot be read are named, not reported as points outside', () => {
  const m = boxMesh({ ...box, cell: 'hex8' });
  for (const type of ['hex20', 'prism6']) { const other = { ...m, cells: { ...m.cells, type } } as unknown as Mesh; assert.throws(() => fieldOnSection(sol(other, [nodal(other, 'T', () => 300, false)]), 'T', planes.tilted, section(1)), new RegExp(`type '${type}' cannot be read yet`)); }
});

test('a sampled temperature works in the integrals of the 2D solution', () => {
  const m3 = boxMesh({ ...box, cell: 'tet4' }), m2 = section(2), T = fieldOnSection(sol(m3, [nodal(m3, 'T', (x) => 300 + 1e6 * x, false)]), 'T', planes['square to y'], m2);
  // mean of 300 + 1e6 (3 um + x) over 0 < x < 6 um = 306
  assert.ok(Math.abs(evalIntegral(sol(m2, [T]), 'T', { kind: 'domain' }).value / 30e-12 / 306 - 1) < 1e-12);
});

test('section: points outside the model, wrong axes and wrong meshes are refused with a reason', () => {
  const m3 = boxMesh({ ...box, cell: 'tet4' }), s = sol(m3, [nodal(m3, 'T', () => 300, false)]), far = { origin: [17 * um, 4 * um, 0], u: [1, 0, 0], v: [0, 0, 1] };
  assert.throws(() => fieldOnSection(s, 'T', far, section(1)), /nodes lie outside the 3D model, the first at .*um/);
  assert.ok(fieldOnSection(s, 'T', far, section(1), { outside: 293 }).data.some((x) => x === 293));
  assert.throws(() => fieldOnSection(s, 'T', { ...far, u: [2, 0, 0] }, section(1)), /unit vectors at right angles/);
  assert.throws(() => fieldOnSection(s, 'T', { ...far, v: [1, 0, 0] }, section(1)), /right angles/);
  assert.throws(() => fieldOnSection(sol(section(1), []), 'T', far, section(1)), /not 3D/);
});

// ---------------------------------------------------------------------------------------------------------- overlap
/** Modes with Gaussian fields exp(-r^2/w^2) as the mode solver stores them: one value per cell, at its centre. */
function gauss(m: Mesh, list: Array<{ w: number; at?: [number, number]; phase?: number; dir?: [number, number] }>): Solution {
  const n = nCells(m), k = m.cells.conn.length / n, fields: FieldData[] = [];
  list.forEach(({ w, at = [0, 0], phase = 0, dir = [1, 0] }, step) => {
    const e = Float64Array.from({ length: n }, (_, c) => { let x = 0, y = 0; for (let a = 0; a < 3; a++) { const v = m.cells.conn[k * c + a]!; x += m.nodes[2 * v]! / 3; y += m.nodes[2 * v + 1]! / 3; } return Math.exp(-((x - at[0]) ** 2 + (y - at[1]) ** 2) / (w * w)); });
    const add = (name: string, f: number): void => { fields.push({ name, unit: 'V/m', space: 'DG0', components: 1, data: e.map((x) => x * f), step }); };
    add('Ex', dir[0] * Math.cos(phase)); add('Ey', dir[1] * Math.cos(phase));
    if (phase) { add('ExIm', dir[0] * Math.sin(phase)); add('EyIm', dir[1] * Math.sin(phase)); }
  });
  return sol(m, fields, list.length);
}
const grid = (n: number, half = 8 * um): Mesh => rectTriMesh({ x: [-half, half], y: [-half, half], nx: n, ny: n });
/** closed form for fields exp(-r^2/w1^2) and exp(-r^2/w2^2) a distance d apart */
const exact = (w1: number, w2: number, d: number): number => ((2 * w1 * w2) / (w1 ** 2 + w2 ** 2)) ** 2 * Math.exp((-2 * d * d) / (w1 ** 2 + w2 ** 2));

test('overlap of two Gaussian modes: equal, shifted and of different width, against the closed form', () => {
  const err = [38, 75, 150].map((n) => {
    const s = gauss(grid(n, 6 * um), [{ w: 2 * um }, { w: 1.5 * um }]), other = gauss(grid(Math.round(0.9 * n), 6 * um), [{ w: 1.5 * um }]);
    const e = (b: Solution, mode: number, w: number, shift?: [number, number]): number => Math.abs(modeOverlap({ solution: s, mode: 0 }, { solution: b, mode }, shift ? { shift } : {}).overlap - exact(2 * um, w, Math.hypot(...(shift ?? [0, 0]))));
    assert.ok(e(s, 0, 2 * um) < 1e-13, 'a mode with itself');
    return Math.max(e(s, 0, 2 * um, [1 * um, 0]), e(s, 0, 2 * um, [1.2 * um, -1.6 * um]), e(s, 1, 1.5 * um), e(s, 1, 1.5 * um, [0, 1 * um]), e(other, 0, 1.5 * um, [0.7 * um, 0]));
  });
  assert.ok(err[2]! < 1e-4, err.join(', '));
  assert.ok(err[0]! / err[1]! > 3 && err[1]! / err[2]! > 3, `second order: ${err.join(', ')}`);
});

test('overlap: phase, order of the modes, direction, mirror, and a warning number for fields cut off by the window', () => {
  const m = grid(60), s = gauss(m, [{ w: 2 * um }, { w: 2 * um, phase: 0.7 }, { w: 2 * um, dir: [0, 1] }, { w: 2 * um, at: [1 * um, 0] }]), o = (a: number, b: number, x = {}) => modeOverlap({ solution: s, mode: a }, { solution: s, mode: b }, x);
  const shift: [number, number] = [1 * um, 0], back: [number, number] = [-1 * um, 0];
  assert.ok(Math.abs(o(0, 1, { shift }).overlap / o(0, 0, { shift }).overlap - 1) < 1e-12, 'a constant phase changes nothing');
  assert.ok(Math.abs(Math.atan2(o(0, 1).im, o(0, 1).re) + 0.7) < 1e-12, 'the phase is that of a . conj(b)');
  assert.ok(Math.abs(o(0, 1, { shift }).overlap - o(1, 0, { shift: back }).overlap) < 1e-4, 'moving one mode or the other');
  assert.equal(o(0, 2).overlap, 0, 'crossed polarisation');
  // the mode at +1 um, mirrored at x = 0, sits at -1 um: 2 um from the original
  assert.ok(Math.abs(o(3, 3, { mirrorX: 0 }).overlap - exact(2 * um, 2 * um, 2 * um)) < 1e-3);
  assert.ok(o(3, 3, { mirrorX: 0 }).re < 0, 'Ex changes sign in the mirror');
  assert.ok(o(0, 0, { shift }).outside < 1e-3 && o(0, 0, { shift: [7 * um, 0] }).outside > 0.1);
  assert.throws(() => o(0, 9), /has no mode 9/);
});

test('overlap of a solved mode with itself, moved: closed form of a guide with metal walls', async () => {
  const spec = {
    schema: 'amp-spec/0', id: 'metal-guide', title: 'guide with metal walls', geometry: { dim: 2, features: [{ id: 'g', type: 'rect', settings: { size: ['4 um', '1.5 um'], center: ['0 um', '0 um'] } }] },
    materials: [{ id: 'glass', override: { n: 1.5, eps_r: 2.25 }, select: ['dom:g'] }],
    physics: [{ id: 'm', type: 'em-modes', select: ['dom:g'], settings: { order: 2 }, bcs: [{ id: 'w', type: 'pec', select: ['bnd:g.left', 'bnd:g.right', 'bnd:g.top', 'bnd:g.bottom'] }] }],
    mesh: { size: { hmax: '0.12 um' } }, studies: [{ id: 's', type: 'mode', physics: ['m'], settings: { wavelength: '1.55 um', nModes: 1, neffShift: 1.5 } }],
  };
  const s = await runStudy(await prepareRun({ spec })), a = 4 * um, d = 1 * um, r = modeOverlap({ solution: s, mode: 0 }, { solution: s, mode: 0 }, { shift: [d, 0] });
  // Ey = cos(pi x / a) for |x| < a/2: (1 - d/a) cos(pi d/a) + sin(pi d/a)/pi
  const t = (1 - d / a) * Math.cos((Math.PI * d) / a) + Math.sin((Math.PI * d) / a) / Math.PI;
  assert.ok(Math.abs(r.overlap / (t * t) - 1) < 2e-3, `${r.overlap} against ${t * t}`);
});
