// SPDX-License-Identifier: GPL-3.0-or-later
// Open boundaries and far field of the driven 3D waves: guide ends against the exact reflection, and a dipole antenna
// against an integral equation written here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh } from '../src/common/mesh.ts';
import { C0, ETA0, S, c, circle, drive, rect, runSpec, stackSpec, type C } from './em3d-common.ts';

test('ends of a guide: absorbing boundary and matched layer', async () => {
  const a = 2.54e-3, f = 95e9, k = (2 * Math.PI * f) / C0, b = Math.sqrt(k * k - (Math.PI / a) ** 2), pec = { id: 'w', type: 'pec', select: ['bnd:box.xmin', 'bnd:box.xmax', 'bnd:box.ymin', 'bnd:box.ymax'] }, p1 = { id: 'p1', type: 'port', select: ['bnd:box.zmin'], settings: {} };
  const s = await drive({ mesh: boxMesh({ x: [0, a], y: [0, 0.4e-3], z: [0, 2e-3], nx: 6, ny: 1, nz: 5, cell: 'tet4' }), f, bcs: [pec, p1, { id: 'o', type: 'scattering', select: ['bnd:box.zmax'] }] });
  // TE10 meets the wall of admittance j k at an angle: reflection (b - k) / (b + k)
  const r = c.mul([(b - k) / (b + k), 0], c.exp([0, -2 * b * 2e-3]));
  assert.ok(c.abs(c.sub(S(s, 'S11'), r)) < 5e-4 && Math.abs(s.v('P_open') - (1 - c.abs(r) ** 2)) < 5e-4);
  const s2 = await runSpec(stackSpec({ features: [rect('g', [0, 2.54], [0, 0.4])], layers: [['a', 1.5, ['g']], ['p', 1.5, ['g']]], hmax: 0.4, f, bcs: [{ id: 'w', type: 'pec', select: ['left', 'right', 'top', 'bottom'].flatMap((e) => [`bnd:g.${e}.a`, `bnd:g.${e}.p`]) }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: {} }, { id: 'o', type: 'pml', select: ['dom:g.p'], settings: {} }] }));
  assert.ok(s2.v('S11_abs') < 1e-3 && Math.abs(s2.v('P_open') - 1) < 1e-3);
});

/** Input impedance of a tube of radius a and length L driven by a uniform field over a gap g in its middle: electric field integral equation with the exact ring kernel, rooftop functions, Galerkin. Returns Z and the directivity broadside. */
function tubeDipole(L: number, a: number, g: number, k: number, N: number): { Z: C; D: number } {
  const h = L / (N + 1), gl = (n: number): Array<[number, number]> => n === 3 ? [[0.1127016654, 5 / 18], [0.5, 8 / 18], [0.8872983346, 5 / 18]] : [[0.0694318442, 0.1739274226], [0.3300094782, 0.3260725774], [0.6699905218, 0.3260725774], [0.9305681558, 0.1739274226]];
  const kernel = (z: number): C => { let re = 0, im = 0; const M = 64; for (let i = 0; i < M; i++) { // substitution sinh-like clustering near phi = 0
      const u = (i + 0.5) / M, ph = Math.PI * u ** 3, w = 3 * u * u / M, R = Math.hypot(z, 2 * a * Math.sin(ph / 2)); re += w * Math.cos(k * R) / R; im -= w * Math.sin(k * R) / R; } return [re / (4 * Math.PI), im / (4 * Math.PI)]; };
  // integrals over pairs of cells depend on their distance only: products of the two linear shapes and of constants
  const cell = Array.from({ length: N + 1 }, (_, d) => { const q = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] as C[]; const sub = d < 2 ? 6 : 1; for (let p = 0; p < sub; p++) for (let r = 0; r < sub; r++) for (const [x, w] of gl(3)) for (const [y, v] of gl(4)) { const X = (p + x) / sub, Y = (r + y) / sub, G = kernel(h * (d + X - Y)), W = (w * v * h * h) / (sub * sub); [X * Y, X * (1 - Y), (1 - X) * Y, (1 - X) * (1 - Y), 1].forEach((s, i) => { q[i]![0] += s * W * G[0]; q[i]![1] += s * W * G[1]; }); } return q; });
  const pair = (m: number, n: number, um: boolean, un: boolean): C => { // rising (u) or falling shape on cells m, n
    const d = m - n; let i = (um ? 0 : 2) + (un ? 0 : 1); if (d < 0) i = (un ? 0 : 2) + (um ? 0 : 1); return cell[Math.abs(d)]![i]!; };
  const A = Array.from({ length: N }, (_, m) => Array.from({ length: N + 1 }, (_, n): C => {
    if (n === N) { const zc = (m + 1) * h - L / 2; let s = 0; for (let i = 0; i < 400; i++) { const z = -g / 2 + ((i + 0.5) * g) / 400; s += Math.max(0, 1 - Math.abs(z - zc) / h) / 400; } return [s, 0]; }
    let v: C = [0, 0], q: C = [0, 0];
    for (const [cm, um] of [[m, true], [m + 1, false]] as const) for (const [cn, un] of [[n, true], [n + 1, false]] as const) { v = c.add(v, pair(cm, cn, um, un)); const sg = (um ? 1 : -1) * (un ? 1 : -1); q = c.add(q, c.mul([sg / (h * h), 0], cell[Math.abs(cm - cn)]![4]!)); }
    return c.add(c.mul([0, k * ETA0], v), c.mul([0, -ETA0 / k], q));
  }));
  const rhs = A.map((r) => r[N]![0]);
  for (let i = 0; i < N; i++) for (let r = i + 1; r < N; r++) { const f = c.div(A[r]![i]!, A[i]![i]!); for (let j = i; j <= N; j++) A[r]![j] = c.sub(A[r]![j]!, c.mul(f, A[i]![j]!)); }
  const x: C[] = []; for (let i = N - 1; i >= 0; i--) { let s = A[i]![N]!; for (let j = i + 1; j < N; j++) s = c.sub(s, c.mul(A[i]![j]!, x[j]!)); x[i] = c.div(s, A[i]![i]!); }
  const Y = x.reduce((s, v, i) => c.add(s, c.mul([rhs[i]!, 0], v)), [0, 0] as C), m = x.reduce((s, v) => c.add(s, c.mul([h, 0], v)), [0, 0] as C);
  return { Z: c.div([1, 0], Y), D: (4 * Math.PI * ETA0 * k * k * c.abs(m) ** 2) / (32 * Math.PI * Math.PI) / (Y[0] / 2) };
}

test('half-wave dipole against an integral equation: impedance, directivity, gain table, ground plane', async () => {
  const f = C0 / 0.1, a = 1, L = 46, gap = 2, k = (2 * Math.PI) / 0.1;
  // the error of the integral equation falls as 1 / N
  const m1 = tubeDipole(L / 1e3, a / 1e3, gap / 1e3, k, 60), m2 = tubeDipole(L / 1e3, a / 1e3, gap / 1e3, k, 120), Z = c.sub(c.mul([2, 0], m2.Z), m1.Z), D = 2 * m2.D - m1.D;
  // measured: impedance 77.4 + j 4.5 ohm with 98 918 unknowns against 76.8 + j 4.0, directivity 1.6385 against 1.6413; the box at a quarter wavelength or at half of that changes the impedance by 0.3 ohm
  for (const [d, t, h, hw, fine] of [[13, 20, 14, 1.2, 0.5]] as const) {
    const X = d, sk = [rect('all', [0, X + t], [0, X + t]), rect('in2', [0, X], [0, X]), { id: 'far', type: 'difference', settings: { base: 'all', tools: ['in2'] } },
      rect('in', [0, X], [0, X]), rect('e', [0, 1.5 * a], [0, 1.5 * a]), circle('c', a), { id: 'w', type: 'intersection', settings: { inputs: ['e', 'c'] } }, { id: 'near', type: 'difference', settings: { base: 'in', tools: ['w'], keepTools: true } }];
    const all = ['far', 'near'], n = (z: number) => Math.round(z / fine), layers = [['gap', gap / 2, all, n(1)], ['arm', 1, all, n(1)], ['arm1', 2, all, 2], ['arm2', L / 2 - 8, all, 3], ['arm3', 3, all, 2], ['arm4', 1, all, n(1)], ['air', 1, all, n(1)], ['air1', 2, all, 2], ['air2', d - 3, all, Math.round(d / 7)], ['lid', t, all, 3]], ls = layers.map((l) => l[0] as string);
    const on = (...e: string[]) => e.flatMap((x) => ls.map((l) => `bnd:${x}.${l}`));
    const model = (open: boolean, symmetry: boolean) => stackSpec({ features: sk, layers, hmax: h, f, refine: [[['bnd:c.edge'], hw]], bcs: [
      { id: 'mid', type: 'pec', select: ['bnd:far.gap.bottom', 'bnd:near.gap.bottom', 'bnd:w.gap.bottom'], settings: { symmetry } },
      { id: 'sx', type: 'pmc', select: on('all.left', 'in.left', 'e.left'), settings: { symmetry: true } }, { id: 'sy', type: 'pmc', select: on('all.bottom', 'in.bottom', 'e.bottom'), settings: { symmetry: true } },
      { id: 'tube', type: 'pec', select: ['', 1, 2, 3, 4].map((x) => `bnd:c.edge.arm${x}`) }, { id: 'feed', type: 'port', select: ['bnd:c.edge.gap'], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } },
      open ? { id: 'o', type: 'scattering', select: [...on('all.right', 'all.top'), 'bnd:far.lid.top', 'bnd:near.lid.top', 'bnd:w.lid.top'] } : { id: 'o', type: 'pml', select: [...ls.map((l) => `dom:far.${l}`), 'dom:near.lid', 'dom:w.lid'], settings: {} }] });
    const s = await runSpec(model(false, true));
    assert.ok(c.abs(c.sub([s.v('Zin_1_re') / 2, s.v('Zin_1_im') / 2], Z)) < 0.02 * c.abs(Z));
    assert.ok(Math.abs(s.v('D_max') / D - 1) < 3e-3 && Math.abs(s.v('theta_max') - Math.PI / 2) < 0.1);
    // two ways to the radiated power: far field, and what the layer absorbs
    assert.ok(Math.abs(s.v('P_rad') / s.v('P_open') - 1) < 5e-3);
    const F = s.wave3d.perFrequency[0].farField, at = (i: number, j: number) => i * F.phi.length + j, mid = (F.theta.length - 1) / 2;
    assert.ok(F.directivity[0] < 1e-3 && Math.abs(F.directivity[at(mid, 0)] / F.directivity[at(mid, F.phi.length / 2)] - 1) < 1e-6);
    assert.ok(Math.abs(F.realizedGain[at(mid, 0)] / F.gain[at(mid, 0)] - (1 - s.v('S11_abs') ** 2)) < 1e-9);
    // the same solved part over a real ground plane, absorbing boundary on the outside: twice the directivity, nothing below
    const g = await runSpec(model(true, false)), H = g.wave3d.perFrequency[0].farField;
    assert.ok(Math.abs(g.v('D_max') / (2 * D) - 1) < 0.01 && H.directivity[at(F.theta.length - 1, 0)] === 0 && H.directivity[at(mid + 1, 0)] === 0);
  }
});

test('iterative solver: same S and power as the direct one, with a matched layer', async () => {
  const f = 95e9, model = (solver: string) => stackSpec({ features: [rect('g', [0, 2.54], [0, 0.6]), rect('post', [1, 1.5], [0, 0.3]), { id: 'air', type: 'difference', settings: { base: 'g', tools: ['post'], keepTools: true } }], layers: [['a', 1, ['air']], ['m', 0.4, ['air']], ['b', 0.6, ['air']], ['p', 1, ['air']]], hmax: 0.45, f, settings: { solver },
    materials: [{ id: 'vac', select: ['dom:air.a', 'dom:air.m', 'dom:air.b', 'dom:air.p', 'dom:post.a', 'dom:post.b', 'dom:post.p'], override: { eps_r: { value: 1, unit: '1' } } }, { id: 'glass', select: ['dom:post.m'], override: { eps_r: { value: 5, unit: '1' }, tan_delta: { value: 0.02, unit: '1' } } }],
    bcs: [{ id: 'w', type: 'pec', select: ['a', 'm', 'b', 'p'].flatMap((l) => ['g.left', 'g.right', 'g.top', 'g.bottom', 'post.bottom'].map((e) => `bnd:${e}.${l}`)) }, { id: 'p1', type: 'port', select: ['bnd:air.a.bottom', 'bnd:post.a.bottom'], settings: {} }, { id: 'o', type: 'pml', select: ['dom:air.p', 'dom:post.p'], settings: {} }] });
  const a = await runSpec(model('direct')), b = await runSpec(model('iterative'));
  assert.equal(b.run.solver!.kind, 'gmres'); assert.ok(a.v('S11_abs') > 0.05);
  assert.ok(c.abs(c.sub(S(a, 'S11'), S(b, 'S11'))) < 1e-5 && Math.abs(a.v('P_loss') / b.v('P_loss') - 1) < 1e-5 && Math.abs(a.v('P_balance')) < 1e-11);
});
