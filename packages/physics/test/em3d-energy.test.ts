// SPDX-License-Identifier: GPL-3.0-or-later
// Magnetic field, stored energies and permittivity of 3D waves (em3d/fields.ts) against closed forms: a mode of an empty
// box, a thin slab in a flat box, a plane wave in open space and in a periodic cell, a wave guide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh, Solution } from '@amp/spec/types';
import { boxMesh } from '../src/common/mesh.ts';
import { solveCavity } from '../src/em3d/index.ts';
import { solveEmCell } from '../src/em3d/bloch.ts';
import { EPS0, MU0 } from '../src/electrostatics/index.ts';
import { evalIntegral } from '../../post/src/index.ts';
import { C0, ETA0, circle, drive, runSpec, stackSpec } from './em3d-common.ts';

const walls = ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'].map((s) => `bnd:box.${s}`);
const field = (s: Solution, name: string, step = 0) => { const f = s.fields.find((x) => x.name === name && (x.step ?? 0) === step); if (!f) throw new Error(`no ${name}`); return f; };
const total = (s: Solution, mesh: Mesh, expr: string, ids?: string[], step = 0): number => evalIntegral(s, expr, { kind: 'domain', ...(ids ? { ids } : {}) }, { mesh, step }).value;
const near = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);

test('empty box: H of the lowest mode in closed form, electric energy = magnetic energy', async () => {
  const a = 0.05, b = 0.04, h = 0.02, mesh = boxMesh({ x: [0, a], y: [0, b], z: [0, h], nx: 6, ny: 5, nz: 2, cell: 'tet10' }), n = mesh.cells.conn.length / 10, one = new Float64Array(n).fill(1);
  const s = await solveCavity({ mesh, order: 2, epsR: one, muR: one, pec: walls, nModes: 2 }), f = s.scalars.f_0!.value;
  near(f, (C0 / 2) * Math.hypot(1 / a, 1 / b), 2e-3, 'frequency');
  // int E^2 = 1: E_z = A sin(pi x / a) sin(pi y / b), H = j curl E / (omega mu0)
  const A = Math.sqrt(4 / (a * b * h)), k = A / (2 * Math.PI * f * MU0), H = field(s, 'H_im'), E = field(s, 'E_nodal'), x = mesh.nodes;
  const mid = Array.from({ length: x.length / 3 }, (_, i) => i).sort((i, j) => Math.hypot(x[3 * i]! - a / 2, x[3 * i + 1]! - b / 2) - Math.hypot(x[3 * j]! - a / 2, x[3 * j + 1]! - b / 2))[0]!, sign = Math.sign(E.data[3 * mid + 2]!);
  let worst = 0, sum = 0; const N = x.length / 3;
  for (let i = 0; i < N; i++) {
    const u = (Math.PI * x[3 * i]!) / a, v = (Math.PI * x[3 * i + 1]!) / b, want = [k * (Math.PI / b) * Math.sin(u) * Math.cos(v), -k * (Math.PI / a) * Math.cos(u) * Math.sin(v), 0];
    want.forEach((w, d) => { const e = Math.abs(sign * H.data[3 * i + d]! - w); worst = Math.max(worst, e); sum += e * e; });
  }
  const size = k * Math.PI / b;
  assert.ok(worst < 0.09 * size && Math.sqrt(sum / N) < 0.03 * size, `H: worst ${worst / size}, rms ${Math.sqrt(sum / N) / size}`);
  assert.ok(!s.fields.some((q) => q.name === 'H_re'), 'a real mode has no real part of H');
  for (const m of [0, 1]) { near(total(s, mesh, 'We', undefined, m), EPS0 / 4, 1e-9, 'We'); near(total(s, mesh, 'Wm', undefined, m), EPS0 / 4, 1e-7, 'Wm'); }
  // the field and the density tell the same
  near(total(s, mesh, `${MU0 / 4}*(H_im.x^2+H_im.y^2+H_im.z^2)`), EPS0 / 4, 1e-3, 'from H');
});

/** Flat box with a slab of thickness h / 8 that lies on its floor; E of the lowest mode stands on it. */
function flat(eps: number) {
  const mesh = boxMesh({ x: [0, 0.05], y: [0, 0.04], z: [0, 0.008], nx: 6, ny: 5, nz: 8, cell: 'tet10' }), n = mesh.cells.conn.length / 10, e = new Float64Array(n).fill(1);
  for (let t = 0; t < n; t++) { let z = 0; for (let i = 0; i < 4; i++) z += mesh.nodes[3 * mesh.cells.conn[10 * t + i]! + 2]! / 4; if (z < 0.001) { e[t] = eps; mesh.cells.domain[t] = 1; } }
  mesh.entities.domains.push({ ...mesh.entities.domains[0]!, id: 'dom:slab' });
  return { mesh, e, n };
}
test('thin slab: its share of the energy from the change of the frequency with its permittivity', async () => {
  const run = async (eps: number) => { const { mesh, e, n } = flat(eps); return { mesh, s: await solveCavity({ mesh, order: 2, epsR: e, muR: new Float64Array(n).fill(1), pec: walls, nModes: 1 }) }; };
  const { mesh, s } = await run(10), d = 0.01, [lo, hi] = [(await run(10 * (1 - d))).s, (await run(10 * (1 + d))).s].map((q) => q.scalars.f_0!.value) as [number, number];
  const share = (-2 * Math.log(hi / lo)) / Math.log((1 + d) / (1 - d)), all = total(s, mesh, 'We');
  near(total(s, mesh, 'We', ['dom:slab']) / all, share, 2e-4, 'share from We');
  near(total(s, mesh, 'Wm') / all, 1, 1e-7, 'Wm / We');
  // the same from the field and the permittivity as expressions
  const e2 = 'eps_r*(E_nodal.x^2+E_nodal.y^2+E_nodal.z^2)';
  near(total(s, mesh, e2, ['dom:slab']) / total(s, mesh, e2), share, 1.5e-2, 'share from E and eps_r, one value per material at a node');
  const each = (ids?: string[]): number => evalIntegral(s, e2, { kind: 'domain', ...(ids ? { ids } : {}) }, { mesh, step: 0, derived: 'element' }).value;
  near(each(['dom:slab']) / each(), share, 2e-4, 'share from E and eps_r, each cell its own');
  // means across the interface, as before this field came per cell, are far off
  const mean = evalIntegral(s, e2, { kind: 'domain', ids: ['dom:slab'] }, { mesh, step: 0, derived: 'averaged' }).value / all * (EPS0 / 4);
  assert.ok(mean / share > 3, `nodal means give ${mean} for ${share}`);
});

test('plane wave: in a periodic cell and in open space E / H is the impedance, both energies equal', async () => {
  const a = 1e-3, eps = 4, mesh = boxMesh({ x: [0, a], y: [0, a], z: [0, a], nx: 4, ny: 4, nz: 4, cell: 'tet10' }), n = mesh.cells.conn.length / 10, side = (c: string) => [`bnd:box.${c}min`, `bnd:box.${c}max`];
  const s = await solveEmCell({ mesh, order: 2, epsR: new Float64Array(n).fill(eps), muR: new Float64Array(n).fill(1), pec: [], nModes: 2, periodic: [{ id: 'x', select: side('x'), k: 0 }, { id: 'y', select: side('y'), k: 0 }, { id: 'z', select: side('z'), k: 0.25 }] });
  near(s.scalars.f_0!.value, (0.25 * C0) / a / 2, 1e-3, 'frequency');
  near(total(s, mesh, 'We'), total(s, mesh, 'Wm'), 1e-7, 'We, Wm');
  // the wave travels up: E x H points along +z (E_re, E_im, H_re, H_im in one phase convention)
  const S = total(s, mesh, '0.5*(E_re.x*H_re.y+E_im.x*H_im.y-E_re.y*H_re.x-E_im.y*H_im.x)'), W = total(s, mesh, 'We+Wm');
  near(S / W, C0 / Math.sqrt(eps), 5e-3, 'speed of the energy');

  const f = 30e9, lam = 1e3 * C0 / f, o = await runSpec({ ...stackSpec({ features: [circle('c', 0.6 * lam), circle('i', 0.2 * lam), { id: 'out', type: 'difference', settings: { base: 'c', tools: ['i'], keepTools: true } }], hmax: lam / 6, f,
    layers: [['lo', 0.4 * lam, ['out', 'i']], ['mid', 0.2 * lam, ['out', 'i']], ['hi', 0.4 * lam, ['out', 'i']]],
    materials: [{ id: 'air', select: ['dom:out', 'dom:i.lo', 'dom:i.hi'], override: { eps_r: 1, mu_r: 1 } }, { id: 'body', select: ['dom:i.mid'], override: { eps_r: 1.0001, mu_r: 1 } }],
    bcs: [{ id: 'w', type: 'plane-wave', select: ['dom:out', 'dom:i.lo', 'dom:i.hi'], settings: { direction: [0, 0, 1], polarization: [1, 0, 0], amplitude: '2 V/m' } }, { id: 'open', type: 'scattering', select: ['bnd:c.edge', 'bnd:st.top', 'bnd:st.bottom'] }] }) }), m = (o as unknown as { mesh: Mesh }).mesh;
  // cells of a sixth of a wavelength; H is off by 0.33, 0.15, 0.09 with a 4th, 6th, 8th of it. A body that is hardly there: the total field is the wave, the scattered one nearly nothing, in every cell between
  const H = field(o, 'H_re').data, Hi = field(o, 'H_im').data, x = m.nodes, k = (2 * Math.PI * f) / C0; let e = 0;
  for (let i = 0; i < x.length / 3; i++) e = Math.max(e, Math.hypot(H[3 * i + 1]! - (2 / ETA0) * Math.cos(k * x[3 * i + 2]!), Hi[3 * i + 1]! + (2 / ETA0) * Math.sin(k * x[3 * i + 2]!), H[3 * i]!, Hi[3 * i]!));
  assert.ok(e < 0.18 * (2 / ETA0), `H differs by ${e * ETA0 / 2} of its size`);
  assert.ok(Math.max(...field(o, 'normH_sc').data) < 0.18 * (2 / ETA0), 'scattered H');
  const V = total(o, m, '1'); near(total(o, m, 'We') / V, EPS0, 2e-3, 'We'); near(total(o, m, 'Wm') / V, EPS0, 5e-3, 'Wm');
});

test('wave guide: both energies equal, power = energy x speed; loss as eps_r_im', async () => {
  const a = 2.54e-3, b = 1.27e-3, L = 4e-3, f = 95e9, mesh = boxMesh({ x: [0, a], y: [0, b], z: [0, L], nx: 6, ny: 3, nz: 9, cell: 'tet10' }), k0 = (2 * Math.PI * f) / C0, beta = Math.sqrt(k0 ** 2 - (Math.PI / a) ** 2);
  const bcs = [{ id: 'w', type: 'pec', select: ['xmin', 'xmax', 'ymin', 'ymax'].map((s) => `bnd:box.${s}`) }, { id: 'p1', type: 'port', select: ['bnd:box.zmin'], settings: {} }, { id: 'p2', type: 'port', select: ['bnd:box.zmax'], settings: {} }];
  const s = await drive({ mesh, f, bcs }), We = total(s, mesh, 'We'), Wm = total(s, mesh, 'Wm');
  near(We, Wm, 5e-3, 'We, Wm'); near(((We + Wm) / L) * ((C0 * beta) / k0), 1, 5e-3, 'power from the energy, W');
  assert.ok(!s.fields.some((q) => q.name === 'eps_r_im'));
  const l = await drive({ mesh, f, bcs, materials: { air: { eps_r: 2, mu_r: 1, tan_delta: 0.01 } } });
  assert.ok(field(l, 'eps_r').data.every((v) => v === 2) && field(l, 'eps_r_im').data.every((v) => Math.abs(v + 0.02) < 1e-12));
  // loss from the energy: P = 2 omega tan_delta We
  near(l.v('P_loss'), 2 * 2 * Math.PI * f * 0.01 * total(l, mesh, 'We'), 1e-6, 'loss');
});
