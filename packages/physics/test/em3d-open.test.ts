// SPDX-License-Identifier: GPL-3.0-or-later
// Open boundaries and far field of the driven 3D waves: guide ends against the exact reflection, and a dipole antenna
// against an integral equation written here.
import { test } from 'node:test';
type Any = any;
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { boxMesh } from '../src/common/mesh.ts';
import { C0, ETA0, S, c, circle, drive, rect, runSpec, stackSpec, type C } from './em3d-common.ts';

test('ends of a guide: absorbing boundary and matched layer', async () => {
  const a = 2.54e-3, f = 95e9, k = (2 * Math.PI * f) / C0, b = Math.sqrt(k * k - (Math.PI / a) ** 2), pec = { id: 'w', type: 'pec', select: ['bnd:box.xmin', 'bnd:box.xmax', 'bnd:box.ymin', 'bnd:box.ymax'] }, p1 = { id: 'p1', type: 'port', select: ['bnd:box.zmin'], settings: {} };
  const s = await drive({ mesh: boxMesh({ x: [0, a], y: [0, 0.4e-3], z: [0, 2e-3], nx: 6, ny: 1, nz: 5, cell: 'tet4' }), f, bcs: [pec, p1, { id: 'o', type: 'scattering', select: ['bnd:box.zmax'] }] });
  // TE10 meets the wall of admittance j k at an angle: reflection (b - k) / (b + k)
  const r = c.mul([(b - k) / (b + k), 0], c.exp([0, -2 * b * 2e-3]));
  assert.ok(c.abs(c.sub(S(s, 'S11'), r)) < 5e-4 && Math.abs(s.v('P_open') - (1 - c.abs(r) ** 2)) < 5e-4);
  const guide = stackSpec({ features: [rect('g', [0, 2.54], [0, 0.4])], layers: [['a', 1.5, ['g']], ['p', 1.5, ['g']]], hmax: 0.4, f, bcs: [{ id: 'w', type: 'pec', select: ['left', 'right', 'top', 'bottom'].flatMap((e) => [`bnd:g.${e}.a`, `bnd:g.${e}.p`]) }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: {} }, { id: 'o', type: 'pml', select: ['dom:g.p'], settings: {} }] });
  const s2 = await runSpec(guide), said = (s: { notes?: string[] }) => (s.notes ?? []).some((n) => n.includes('only one cell thick'));
  assert.ok(s2.v('S11_abs') < 1e-3 && Math.abs(s2.v('P_open') - 1) < 1e-3 && !said(s2 as never), `${s2.v('S11_abs')}`);
  const thin = structuredClone(guide) as typeof guide; (thin.geometry as never as { features: Array<{ settings: { layers: Array<{ nz?: number }> } }> }).features.at(-1)!.settings.layers[1]!.nz = 1;
  assert.ok(said((await runSpec(thin)) as never));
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

test('iterative solver: a few silicon cells that are too large for the wave do not hold it up', async () => {
  // glass guide with a silicon bar along it: 1.1 cells per wavelength in the silicon, 2.4 or more in the glass. 47 steps, 133 when the bar is treated as the glass
  const n = (v: number) => ({ eps_r: { value: v, unit: '1' } }), model = (solver: string) => stackSpec({ features: [rect('g', [0, 5], [0, 3]), rect('bar', [2.2, 2.8], [1.3, 1.7]), { id: 'glass', type: 'difference', settings: { base: 'g', tools: ['bar'], keepTools: true } }], hmax: 0.6, f: 80e9, settings: { solver },
    layers: [['a', 1, ['glass', 'bar'], 2], ['m', 4.8, ['glass', 'bar'], 6], ['b', 1, ['glass', 'bar'], 2]],
    materials: [{ id: 'gl', select: ['dom:glass', 'dom:bar.a', 'dom:bar.b'], override: n(2.4) }, { id: 'si', select: ['dom:bar.m'], override: n(12) }],
    bcs: [{ id: 'w', type: 'pec', select: ['a', 'm', 'b'].flatMap((l) => ['left', 'right', 'top', 'bottom'].map((e) => `bnd:g.${e}.${l}`)) }, { id: 'p1', type: 'port', select: ['bnd:st.bottom'], settings: {} }, { id: 'p2', type: 'port', select: ['bnd:st.top'], settings: { excite: false } }] });
  const a = await runSpec(model('direct')), b = await runSpec(model('iterative'));
  assert.ok(c.abs(c.sub(S(a, 'S21'), S(b, 'S21'))) < 1e-5 && c.abs(c.sub(S(a, 'S11'), S(b, 'S11'))) < 1e-5);
  assert.ok(b.run.solver!.iterations! < 70, `${b.run.solver!.iterations} steps`);
});

/** Air box |x|, |y| < X with two layers of metal strips at its middle height, absorbing layer around it; lengths in mm. */
const strips = (o: { X: number; T: number; h: number; f: number; sketch: Any[]; low: string[]; high: string[]; bcs: Any[]; fine: [string[], number] }) => {
  const sk = [rect('all', [-o.X - o.T, o.X + o.T], [-o.X - o.T, o.X + o.T]), rect('in', [-o.X, o.X], [-o.X, o.X]), rect('hollow', [-o.X, o.X], [-o.X, o.X]), { id: 'far', type: 'difference', settings: { base: 'all', tools: ['hollow'] } }, ...o.sketch];
  return stackSpec({ features: sk, hmax: o.h, f: o.f, refine: [o.fine], layers: [['floor', o.T, ['all'], 2], ['b2', o.X - 4, ['far', 'in'], 2], ['b1', 4, ['far', ...o.low], 1], ['mid', 0.4, ['far', 'in'], 1], ['a1', 4, ['far', ...o.high], 1], ['a2', o.X - 4, ['far', 'in'], 2], ['lid', o.T, ['all'], 2]],
    bcs: [...o.bcs, { id: 'o', type: 'pml', select: ['dom:all.floor', 'dom:all.lid', 'dom:far'], settings: {} }] });
};

test('two crossed short dipoles in quadrature and a small loop have the patterns of the textbook', async () => {
  const f = C0 / 0.1;
  // dipoles of an eighth of a wavelength along x and y, fed with 90 degrees between them: 1.5 along the axis, half of it in the plane, all around
  const arm = (id: string, x: [number, number], y: [number, number]) => rect(id, x, y), diff = (id: string, tools: string[]) => ({ id, type: 'difference', settings: { base: 'in', tools, keepTools: true } });
  const two = await runSpec(strips({ X: 22, T: 20, h: 16, f, fine: [['dom:x1', 'dom:x2', 'dom:xg', 'dom:y1', 'dom:y2', 'dom:yg'], 3], low: ['lo'], high: ['hi'],
    sketch: [arm('x1', [-6, -0.75], [-0.75, 0.75]), arm('xg', [-0.75, 0.75], [-0.75, 0.75]), arm('x2', [0.75, 6], [-0.75, 0.75]), arm('y1', [-0.75, 0.75], [-6, -0.75]), arm('yg', [-0.75, 0.75], [-0.75, 0.75]), arm('y2', [-0.75, 0.75], [0.75, 6]), diff('lo', ['x1', 'xg', 'x2']), diff('hi', ['y1', 'yg', 'y2'])],
    bcs: [{ id: 'mx', type: 'pec', select: ['bnd:x1.b1.top', 'bnd:x2.b1.top'] }, { id: 'my', type: 'pec', select: ['bnd:y1.a1.bottom', 'bnd:y2.a1.bottom'] },
      { id: 'px', type: 'port', select: ['bnd:xg.b1.top'], settings: { mode: 'lumped', direction: 'x', Z0: '50 ohm', excite: true } }, { id: 'py', type: 'port', select: ['bnd:yg.a1.bottom'], settings: { mode: 'lumped', direction: 'y', Z0: '50 ohm', excite: true, phase: '1.5707963267948966' } }] }));
  assert.ok(two.wave3d.perFrequency[0].farField, two.notes!.join('\n'));
  const F = two.wave3d.perFrequency[0].farField, np = F.phi.length, mid = (F.theta.length - 1) / 2, ring = (i: number) => Array.from({ length: np }, (_, j) => F.directivity[i * np + j] as number);
  assert.ok(Math.abs(two.v('S21_abs')) < 3e-3 && Math.abs(two.v('P_rad') / two.v('P_open') - 1) < 0.015);
  assert.ok(Math.abs(F.directivity[0] / 1.5 - 1) < 0.015 && ring(mid).every((v) => Math.abs(v / 0.75 - 1) < 0.03), `${F.directivity[0]} ${Math.min(...ring(mid))} ${Math.max(...ring(mid))}`);
  // square loop, 6 mm sides, fed at two opposite places so that the charges cancel: nothing along the axis, near 1.5 in its plane
  const one = await runSpec(strips({ X: 22, T: 20, h: 16, f, fine: [['dom:turn', 'dom:cut', 'dom:cut2'], 2], low: ['lo'], high: ['in'],
    sketch: [rect('out', [-3, 3], [-3, 3]), rect('hole', [-2, 2], [-2, 2]), rect('cut', [2, 3], [-0.5, 0.5]), rect('cut2', [-3, -2], [-0.5, 0.5]), { id: 'turn', type: 'difference', settings: { base: 'out', tools: ['hole', 'cut', 'cut2'] } }, diff('lo', ['turn', 'cut', 'cut2'])],
    bcs: [{ id: 'm', type: 'pec', select: ['bnd:turn.b1.top'] }, ...['cut', 'cut2'].map((id, i) => ({ id: `p_${id}`, type: 'port', select: [`bnd:${id}.b1.top`], settings: { mode: 'lumped', direction: 'y', Z0: '50 ohm', excite: true, phase: String(i * Math.PI) } }))] }));
  const L = one.wave3d.perFrequency[0].farField, plane = Array.from({ length: L.phi.length }, (_, j) => L.directivity[mid * L.phi.length + j] as number);
  assert.ok(Math.abs(one.v('P_rad') / one.v('P_open') - 1) < 0.015 && Math.abs(plane.reduce((a, b) => a + b) / plane.length / 1.5 - 1) < 0.03, `${plane.reduce((a, b) => a + b) / plane.length} ${L.directivity[0]} ${one.v('P_rad') / one.v('P_open')}`);
});

test('a wall that touches the open boundary counts as an endless plane only if it closes that side; a close absorbing boundary is named', async () => {
  const X = 35, f = C0 / 0.1, ls = ['below', 'gap', 'arm', 'over'], side = ['right', 'left', 'top', 'bottom'];
  // post of 20 mm over a sheet that reaches x1 on one side
  const model = (x1: number) => stackSpec({ features: [rect('all', [-X, X], [-X, X]), rect('pl', [-20, x1], [-20, 20]), rect('pl2', [-20, x1], [-20, 20]), rect('post', [-2, 2], [-2, 2]), { id: 'plate', type: 'difference', settings: { base: 'pl', tools: ['post'], keepTools: true } }, { id: 'rest', type: 'difference', settings: { base: 'all', tools: ['pl2'] } }],
    layers: [['below', 35, ['rest', 'plate'], 3], ['gap', 2, ['rest', 'plate'], 1], ['arm', 20, ['rest', 'plate'], 3], ['over', 18, ['rest', 'plate'], 2]], hmax: 18, f, refine: [[side.map((e) => `bnd:post.${e}`), 3]],
    materials: [{ id: 'air', select: ['dom:rest', 'dom:plate', 'dom:post.below', 'dom:post.over'], override: { eps_r: { value: 1, unit: '1' } } }], select: ['dom:rest', 'dom:plate', 'dom:post.below', 'dom:post.over'],
    bcs: [{ id: 'metal', type: 'pec', select: [...side.map((e) => `bnd:post.${e}.arm`), 'bnd:post.over.bottom'] }, { id: 'sheet', type: 'pec', select: ['bnd:plate.below.top', 'bnd:post.below.top'] },
      { id: 'feed', type: 'port', select: side.map((e) => `bnd:post.${e}.gap`), settings: { mode: 'lumped', direction: 'z', Z0: '50 ohm' } },
      { id: 'o', type: 'scattering', select: [...side.flatMap((e) => ls.map((l) => `bnd:all.${e}.${l}`)), ...(x1 === X ? ls.map((l) => `bnd:pl.right.${l}`) : []), 'bnd:rest.below.bottom', 'bnd:plate.below.bottom', 'bnd:post.below.bottom', 'bnd:rest.over.top', 'bnd:plate.over.top', 'bnd:post.over.top'] }] });
  const touching = await runSpec(model(X)), free = await runSpec(model(20));
  assert.equal(touching.scalars.D_max, undefined);
  assert.match(touching.notes!.join(' '), /far field: not computed: the metal or magnetic wall 'sheet' touches the open boundary but does not end the model/);
  assert.ok(free.v('D_max') > 1 && /radiated power from the far field is .* % above/.test(free.notes!.join(' ')));
});

test('a dielectric that runs into the matched layer: no reflection, far field refused in a sentence', async () => {
  // guide with a filling to 0.5 mm height, port at one end, layer at the other: the mode of the filled section leaves.
  // With a stretching per medium the surface between the two reflects 0.043
  const s = await runSpec(stackSpec({ features: [rect('d', [0, 2.54], [0, 0.5]), rect('v', [0, 2.54], [0.5, 1.27])], layers: [['a', 1, ['d', 'v']], ['p', 1, ['d', 'v']]], hmax: 0.35, f: 80e9,
    materials: [{ id: 'di', select: ['dom:d'], override: { eps_r: { value: 6, unit: '1' } } }, { id: 'air', select: ['dom:v'], override: { eps_r: { value: 1, unit: '1' } } }],
    bcs: [{ id: 'w', type: 'pec', select: ['d.left', 'd.right', 'd.bottom', 'v.left', 'v.right', 'v.top'].map((x) => `bnd:${x}`) }, { id: 'p1', type: 'port', select: ['bnd:d.a.bottom', 'bnd:v.a.bottom'], settings: { mode: 'numeric' } }, { id: 'o', type: 'pml', select: ['dom:d.p', 'dom:v.p'], settings: {} }] }));
  assert.ok(s.v('S11_abs') < 5e-3 && Math.abs(s.v('P_open') - 1) < 1e-3, `${s.v('S11_abs')} ${s.v('P_open')}`);
  assert.equal(s.scalars.D_max, undefined); assert.match(s.notes!.join(' '), /far field: not computed: the open boundary touches more than one material/);
});

test('a dielectric that ends inside the matched layer is named; one that runs through it is not', async () => {
  // strip of permittivity 6 on the floor of a guide; the layer is 1 mm thick, the strip goes 0.5 or 1 mm into it
  const run = (end: number) => runSpec(stackSpec({ features: [rect('d', [0, 2.54], [0, 0.5]), rect('v', [0, 2.54], [0.5, 1.27])], layers: [['a', 1, ['d', 'v']], ['p', 0.5, ['d', 'v'], 1], ['q', 0.5, ['d', 'v'], 1]], hmax: 0.5, f: 80e9,
    materials: [{ id: 'di', select: ['dom:d.a', 'dom:d.p', ...(end > 0.5 ? ['dom:d.q'] : [])], override: { eps_r: { value: 6, unit: '1' } } }, { id: 'air', select: ['dom:v', ...(end > 0.5 ? [] : ['dom:d.q'])], override: { eps_r: { value: 1, unit: '1' } } }],
    bcs: [{ id: 'w', type: 'pec', select: ['d.left', 'd.right', 'd.bottom', 'v.left', 'v.right', 'v.top'].map((x) => `bnd:${x}`) }, { id: 'p1', type: 'port', select: ['bnd:d.a.bottom', 'bnd:v.a.bottom'], settings: { mode: 'numeric' } }, { id: 'o', type: 'pml', select: ['dom:d.p', 'dom:v.p', 'dom:d.q', 'dom:v.q'], settings: {} }] }));
  const cut = await run(0.5), through = await run(1), said = (s: { notes?: string[] }) => (s.notes ?? []).filter((n) => /inside it; a wave guided there/.test(n));
  assert.equal(said(cut).length, 1); assert.match(said(cut)[0]!, /^warning: 'dom:d\.p' goes on from the model into the matched layer 'o' but ends inside it/);
  assert.deepEqual(said(through), []); assert.ok(cut.v('S11_abs') > 3 * through.v('S11_abs'), `${cut.v('S11_abs')} ${through.v('S11_abs')}`);
});

test('no such warning for the dipole of the library: a quarter of a spherical layer around the stated centre', async () => {
  const d = parseYaml(readFileSync(new URL('../../../sims/half-wave-dipole.yaml', import.meta.url), 'utf8')).data as any;
  d.studies = [d.studies.find((x: any) => x.type === 'frequency')]; delete d.results; delete d.views; d.mesh.size.hmax = '25 mm';
  const s = await runSpec(d);
  assert.ok(s.v('P_open') > 0); assert.ok(!s.notes!.some((n) => /ends? inside it/.test(n)), s.notes!.join(' '));
});

test('short dipole: a box with a matched layer and a cylinder with one give the same antenna', async () => {
  const f = C0 / 0.1, sketch = [rect('x1', [-6, -0.75], [-0.75, 0.75]), rect('xg', [-0.75, 0.75], [-0.75, 0.75]), rect('x2', [0.75, 6], [-0.75, 0.75])], cut = (id: string, base: string) => ({ id, type: 'difference', settings: { base, tools: ['x1', 'xg', 'x2'], keepTools: true } });
  const bcs = [{ id: 'm', type: 'pec', select: ['bnd:x1.lo.top', 'bnd:x2.lo.top'] }, { id: 'p', type: 'port', select: ['bnd:xg.lo.top'], settings: { mode: 'lumped', direction: 'x', Z0: '50 ohm' } }], own = ['rest', 'x1', 'xg', 'x2'];
  const box = await runSpec(stackSpec({ features: [rect('all', [-42, 42], [-42, 42]), rect('in', [-22, 22], [-22, 22]), rect('hollow', [-22, 22], [-22, 22]), { id: 'far', type: 'difference', settings: { base: 'all', tools: ['hollow'] } }, ...sketch, cut('rest', 'in')], hmax: 16, f, refine: [[['dom:x1', 'dom:x2', 'dom:xg'], 3]],
    layers: [['floor', 20, ['all'], 2], ['b2', 18, ['far', ...own], 2], ['lo', 4, ['far', ...own], 1], ['hi', 4, ['far', ...own], 1], ['a2', 18, ['far', ...own], 2], ['lid', 20, ['all'], 2]], bcs: [...bcs, { id: 'o', type: 'pml', select: ['dom:all.floor', 'dom:all.lid', 'dom:far'], settings: {} }] }));
  const ls = ['b2', 'lo', 'hi', 'a2'], round = await runSpec(stackSpec({ features: [circle('out', 42), circle('cyl', 22), circle('hole', 22), { id: 'ring', type: 'difference', settings: { base: 'out', tools: ['hole'] } }, ...sketch, cut('rest', 'cyl')], hmax: 16, f, refine: [[['dom:x1', 'dom:x2', 'dom:xg'], 3]],
    layers: [['floor', 20, ['ring', ...own], 2], ['b2', 18, ['ring', ...own], 2], ['lo', 4, ['ring', ...own], 1], ['hi', 4, ['ring', ...own], 1], ['a2', 18, ['ring', ...own], 2], ['lid', 20, ['ring', ...own], 2]],
    bcs: [...bcs, { id: 'o', type: 'pml', select: ['dom:ring', ...own.flatMap((d) => [`dom:${d}.floor`, `dom:${d}.lid`])], settings: { shape: 'cylinder' } }] }));
  const Z = (s: typeof box): C => [s.v('Zin_1_re'), s.v('Zin_1_im')], za = Z(box), zb = Z(round);
  for (const s of [box, round]) assert.ok(Math.abs(s.v('D_max') / 1.51 - 1) < 0.01, `${s.v('D_max')}`);
  // the reactance is that of the charges at the feed and moves with the mesh there (box: -423, with finer layers -430 ohm)
  assert.ok(Math.abs(zb[1] / za[1] - 1) < 0.04 && Math.abs(zb[0] / za[0] - 1) < 0.02, `${za} ${zb}`);
});
