// SPDX-License-Identifier: GPL-3.0-or-later
// Driven piezoelectric response and lumped elements. Reference: the one-dimensional plate with free faces (thickness
// mode, IEEE Std 176), Z = [1 - k^2 tan(X) / X] / (i w C0), X = w t / (2 v), v^2 = cD / rho, cD = cE + e^2 / eps,
// k^2 = e^2 / (eps cD), C0 = eps A / t, with complex cE (1 + i eta) and eps (1 - i tanD) for the losses. Material
// numbers are arbitrary test numbers, not data of any real material.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, rectTriMesh, nCells } from '../src/common/mesh.ts';
import { solvePiezo, type PiezoProblem } from '../src/coupled/piezo.ts';
import { solvePiezoDriven, type PiezoDrivenProblem, type DrivenTerminal } from '../src/coupled/piezo-driven.ts';
import { branchesOf, type Cx, type Rlc } from '../src/coupled/terminals.ts';
import { stiffnessMatrix, piezoMatrix, eulerZXZ, rotateStiffness, rotatePiezo, rotate2, type Mat } from '../src/coupled/tensors.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import type { Mesh, Spec } from '@amp/spec/types';

const C6 = stiffnessMatrix('hexagonal-6mm', { C11: 1.3e11, C12: 7e10, C13: 6e10, C33: 1.0e11, C44: 3e10 });
const e6 = piezoMatrix('hexagonal-6mm', { e15: 8, e31: -3, e33: 10 });
const eps6: Mat = [[6e-9, 0, 0], [0, 6e-9, 0], [0, 0, 5e-9]];
const rho = 7000, cE = 1.0e11, e33 = 10, epsS = 5e-9, t = 2e-3, wid = 1e-4;
const mat = (R: Mat, eta = 0, tanD = 0) => ({ rho, C: rotateStiffness(C6, R), e: rotatePiezo(e6, R), eps: rotate2(eps6, R), eta, tanD });

// ---- complex arithmetic of the reference
const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: Cx, b: Cx): Cx => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const add = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
const sqrt = (a: Cx): Cx => { const r = Math.hypot(...a), x = Math.sqrt((r + a[0]) / 2); return [x, a[1] / (2 * x)]; };
const tan = (z: Cx): Cx => { const d = Math.cos(2 * z[0]) + Math.cosh(2 * z[1]); return [Math.sin(2 * z[0]) / d, Math.sinh(2 * z[1]) / d]; };
const off = (a: Cx, b: Cx): number => Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(...b);
/** admittance of the plate of area A */
function Yplate(f: number, A: number, eta = 0, tanD = 0): Cx {
  const w = 2 * Math.PI * f, c: Cx = [cE, cE * eta], ep: Cx = [epsS, -epsS * tanD], stiff = div([e33 ** 2, 0], ep), cD = add(c, stiff);
  const k2 = div(stiff, cD), X = div([(w * t) / 2, 0], sqrt([cD[0] / rho, cD[1] / rho])), g = mul(k2, div(tan(X), X));
  return div(mul([0, (w * A) / t], ep), [1 - g[0], -g[1]]);
}
/** root of a real function between a and b (sign change) */
const root = (g: (f: number) => number, a: number, b: number): number => { let lo = a, hi = b; const s = Math.sign(g(lo)); assert.notEqual(s, Math.sign(g(hi)), 'bracket'); for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (Math.sign(g(m)) === s) lo = m; else hi = m; } return (lo + hi) / 2; };
const vD = Math.sqrt((cE + e33 ** 2 / epsS) / rho), fa = vD / (2 * t);   // antiresonance: X = pi / 2
/** resonance of the shorted plate, tan X = X / k^2 */
const fr = root((f) => 1 / Yplate(f, 1)[1], 0.6 * fa, 0.999999 * fa);

/** column of the plate: motion along the thickness only on its sides, faces free; 2D (per metre, c axis along y) or 3D */
function column(dim: 2 | 3, eta = 0, tanD = 0, ny = 10) {
  const m = dim === 2 ? rectTriMesh({ x: [0, wid], y: [0, t], nx: 1, ny, order: 2 }) : boxMesh({ x: [0, wid], y: [0, wid], z: [0, t], nx: 1, ny: 1, nz: ny, cell: 'tet10' });
  const b = dim === 2 ? 'rect' : 'box', nc = nCells(m), sides = dim === 2 ? ['left', 'right'] : ['xmin', 'xmax', 'ymin', 'ymax'];
  return { base: {
    mesh: m, model: dim === 2 ? 'plane-strain' as const : '3d' as const, solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc).fill(1), matOf: new Int32Array(nc),
    mats: [mat(dim === 2 ? eulerZXZ(0, -Math.PI / 2, 0) : eulerZXZ(0, 0, 0), eta, tanD)],
    solidBcs: sides.flatMap((x) => (dim === 2 ? [0] : [0, 1]).map((component) => ({ type: 'displacement' as const, select: [`bnd:${b}.${x}`], component, value: 0 }))),
    ground: [`bnd:${b}.${dim === 2 ? 'bottom' : 'zmin'}`], potentials: [],
  }, top: [`bnd:${b}.${dim === 2 ? 'top' : 'zmax'}`], A: dim === 2 ? wid : wid * wid };
}
const at = (s: { scalars: Record<string, { value: number }> }, name: string, i?: number): Cx => { const k = i === undefined ? '' : `_${i}`; return [s.scalars[`${name}_re${k}`]!.value, s.scalars[`${name}_im${k}`]!.value]; };

for (const dim of [2, 3] as const) test(`plate with losses, ${dim}D: admittance against the one-dimensional solution, through resonance and antiresonance`, async () => {
  const eta = 0.01, tanD = 0.02, { base, top, A } = column(dim, eta, tanD, 20), freqs = [0.3 * fa, 0.995 * fr, fr, 1.004 * fr, 0.999 * fa, fa, 1.3 * fa];
  const drive = (d: object) => solvePiezoDriven({ ...base, terminals: [{ id: 't', select: top, ...d }], freqs });
  const s = await drive({ V: 2 }), q = await drive({ Q: 1e-12 }), c = await drive({ I: 1e-6 });
  freqs.forEach((f, i) => {
    const Y = Yplate(f, A, eta, tanD), w = 2 * Math.PI * f;
    assert.ok(off(at(s, 'Y_t', i), Y) < 1e-4, `Y at ${f}: ${at(s, 'Y_t', i)} vs ${Y}, off ${off(at(s, 'Y_t', i), Y)}`);
    assert.ok(at(s, 'Y_t', i)[0] > 0, 'a passive body takes power');
    assert.ok(off(at(s, 'I_t', i), mul(Y, [2, 0])) < 1e-4 && off(at(s, 'V_t', i), [2, 0]) < 1e-12);
    // the voltage under a given charge and a given current
    assert.ok(off(at(q, 'V_t', i), div([0, w * 1e-12], Y)) < 1e-4 && off(at(q, 'Q_t', i), [1e-12, 0]) < 1e-9);
    assert.ok(off(at(c, 'V_t', i), div([1e-6, 0], Y)) < 1e-4 && off(at(c, 'I_t', i), [1e-6, 0]) < 1e-9);
    const Qg = at(s, 'Q_ground', i), Qt = at(s, 'Q_t', i);
    assert.ok(Math.hypot(Qg[0] + Qt[0], Qg[1] + Qt[1]) < 1e-9 * Math.hypot(...Qt), 'no net charge');
  });
  // the losses matter: the peak is finite and at the level of the one-dimensional solution, not of the lossless one
  assert.ok(Math.hypot(...Yplate(fr, A)) > 100 * Math.hypot(...at(s, 'Y_t', 2)));
  assert.equal(s.steps!.kind, 'freq');
  assert.equal(s.fields.filter((x) => x.step === 3).length, 6);
});

/** Block with two separate electrodes on its upper side and the ground below, free to move, tilted crystal. */
function twoPort() {
  const m0 = rectTriMesh({ x: [0, 5e-3], y: [0, t], nx: 10, ny: 4, order: 2 }), kf = m0.facets.conn.length / m0.facets.boundary.length, nc = nCells(m0);
  const boundary = Int32Array.from(m0.facets.boundary), top = m0.entities.boundaries.findIndex((b) => b.id === 'bnd:rect.top'), nb = m0.entities.boundaries.length;
  for (let f = 0; f < boundary.length; f++) if (boundary[f] === top) { const x = (m0.nodes[2 * m0.facets.conn[kf * f]!]! + m0.nodes[2 * m0.facets.conn[kf * f + 1]!]!) / 2; if (x < 1.5e-3) boundary[f] = nb; else if (x > 2.5e-3) boundary[f] = nb + 1; }
  const m = { ...m0, facets: { ...m0.facets, boundary }, entities: { ...m0.entities, boundaries: [...m0.entities.boundaries, { ...m0.entities.boundaries[top]!, id: 'bnd:a' }, { ...m0.entities.boundaries[top]!, id: 'bnd:b' }] } } as Mesh;
  return { mesh: m, model: 'plane-strain' as const, solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc).fill(1), matOf: new Int32Array(nc), mats: [mat(eulerZXZ(0, -1.2, 0))], solidBcs: [], ground: ['bnd:rect.bottom'], potentials: [] };
}

test('two terminals without losses: Y is imaginary and symmetric, poles at the shorted and zeros at the open eigenfrequencies, static limit', async () => {
  const base = twoPort(), study = { kind: 'eigen' as const, nModes: 6, shiftHz: 3e5 };
  const shorted = await solvePiezo({ ...base, ground: ['bnd:rect.bottom', 'bnd:a', 'bnd:b'], floating: [], study });
  // a open, b shorted: zeros of Y_a
  const open = await solvePiezo({ ...base, ground: ['bnd:rect.bottom', 'bnd:b'], floating: [{ id: 'a', select: ['bnd:a'] }], study });
  const fs = [...shorted.steps!.values].filter((f) => f > 0), fo = [...open.steps!.values].filter((f) => f > 0), d = 1e-6;
  assert.ok(fs.length >= 3 && fo.length >= 3);
  const freqs = [1e5, ...fs.slice(0, 3).flatMap((f) => [f * (1 - d), f * (1 + d)]), ...fo.slice(0, 3).flatMap((f) => [f * (1 - d), f * (1 + d)])];
  const ts: DrivenTerminal[] = [{ id: 'a', select: ['bnd:a'], V: 1 }, { id: 'b', select: ['bnd:b'], V: 0 }];
  const s = await solvePiezoDriven({ ...base, terminals: ts, freqs });
  freqs.forEach((_, i) => {
    for (const k of ['Y_a', 'Y_b', 'Y_a_b', 'Y_b_a']) assert.equal(Math.abs(at(s, k, i)[0]), 0, 'no real part');
    assert.ok(Math.abs(at(s, 'Y_a_b', i)[1] - at(s, 'Y_b_a', i)[1]) < 1e-7 * Math.abs(at(s, 'Y_a_b', i)[1]), 'symmetric');
  });
  const B = (i: number) => at(s, 'Y_a', i)[1];
  for (let k = 0; k < 3; k++) {
    assert.ok(B(1 + 2 * k) > 0 && B(2 + 2 * k) < 0, `pole at the shorted eigenfrequency ${fs[k]}`);
    assert.ok(B(7 + 2 * k) < 0 && B(8 + 2 * k) > 0, `zero at the open eigenfrequency ${fo[k]}`);
    assert.ok(Math.abs(B(1 + 2 * k)) > 1e4 * Math.abs(B(7 + 2 * k)));
  }
  // static limit: held on the left side, charges and voltages of the stationary study
  const heldBcs = { solidBcs: [{ type: 'fixed' as const, select: ['bnd:rect.left'] }] };
  const st = await solvePiezo({ ...base, ...heldBcs, potentials: [{ id: 'a', select: ['bnd:a'], V: 1 }], floating: [{ id: 'b', select: ['bnd:b'], Q: 2e-9 }], study: { kind: 'stationary' } });
  const lo = await solvePiezoDriven({ ...base, ...heldBcs, terminals: [ts[0]!, { id: 'b', select: ['bnd:b'], Q: 2e-9 }], freqs: [10] });
  assert.ok(Math.abs(at(lo, 'Q_a')[0] / st.scalars.Q_a!.value - 1) < 1e-6, `${at(lo, 'Q_a')[0]} vs ${st.scalars.Q_a!.value}`);
  assert.ok(Math.abs(at(lo, 'V_b')[0] / st.scalars.V_b!.value - 1) < 1e-6);
});

// ---------------------------------------------------------------------------------------------- lumped elements
const C0 = (epsS * wid) / t;   // per metre of the 2D column
/** thickness modes of the 2D column with elements on its terminal (source at 0 V when there are elements in series) */
async function modes(series: Rlc | undefined, parallel: Rlc | undefined, nModes = 4) {
  const { base, top } = column(2);
  const s = await solvePiezo({ ...base, floating: [{ id: 't', select: top, branches: branchesOf('t', series, parallel) }], study: { kind: 'eigen', nModes, shiftHz: 0.9 * fa } } as PiezoProblem);
  return { f: [...s.steps!.values], share: [...s.steps!.values].map((_, i) => s.scalars[`share_L_t_${i}`]?.value ?? 0), s };
}
const nearest = (f: number[], x: number) => f.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));

test('capacitor in parallel or in series: eigenfrequency between resonance and antiresonance as the one-dimensional circuit says, and the same in the driven response', async () => {
  const { base, top } = column(2), CL = 0.7 * C0, B = (f: number) => Yplate(f, wid)[1];
  // both are the capacitor across the plate when the source is a short
  const fx = root((f) => 1 / (B(f) + 2 * Math.PI * f * CL), 1.0001 * fr, 0.99999 * fa) ;
  const f0 = root((f) => B(f) + 2 * Math.PI * f * CL, 1.0001 * fr, 0.99999 * fa);
  assert.ok(Math.abs(fx - f0) < 1e-3 * f0 && f0 > 1.01 * fr && f0 < 0.99 * fa);
  const par = await modes(undefined, { C: CL }), ser = await modes({ C: CL }, undefined);
  assert.ok(Math.abs(nearest(par.f, f0) / f0 - 1) < 2e-5, `${nearest(par.f, f0)} vs ${f0}`);
  assert.ok(Math.abs(nearest(ser.f, f0) / f0 - 1) < 2e-5);
  const f1 = nearest(par.f, f0), run = (d: object) => solvePiezoDriven({ ...base, terminals: [{ id: 't', select: top, ...d }], freqs: [f1 * (1 - 1e-7), f1 * (1 + 1e-7), 1.1 * fa] });
  // series: resonance (pole) of the current from the source; parallel under a current source: pole of the voltage
  const a = await run({ V: 1, series: { C: CL } }), b = await run({ I: 1, parallel: { C: CL } });
  assert.ok(at(a, 'Yin_t', 0)[1] > 0 && at(a, 'Yin_t', 1)[1] < 0 && Math.abs(at(a, 'Yin_t', 0)[1]) > 1e4 * Math.abs(at(a, 'Yin_t', 2)[1]), 'pole of the input admittance');
  assert.ok(at(b, 'V_t', 0)[1] * at(b, 'V_t', 1)[1] < 0 && Math.abs(at(b, 'V_t', 0)[1]) > 1e4 * Math.abs(at(b, 'V_t', 2)[1]), 'pole of the voltage');
});

test('inductor across the plate: avoided crossing of the electrical and the mechanical resonance', async () => {
  // where the inductor alone would resonate with the clamped capacitance at the antiresonance of the plate
  const L0 = 1 / ((2 * Math.PI * fa) ** 2 * C0), B = (f: number) => Yplate(f, wid)[1];
  let gap = Infinity;
  for (const x of [0.25, 0.5, 1, 2, 4]) {
    const L = L0 * x, g = (f: number) => B(f) - 1 / (2 * Math.PI * f * L), r = await modes(undefined, { L }, 5);
    // lower branch: below the resonance of the plate; upper branch: above it, below the next pole of Y
    const lo = root(g, 0.02 * fr, fr * (1 - 1e-9)), hi = root(g, fr * (1 + 1e-9), 2.5 * fa);
    for (const f of [lo, hi]) assert.ok(Math.abs(nearest(r.f, f) / f - 1) < 1e-4, `L = ${x} L0: ${nearest(r.f, f)} vs ${f}`);
    const share = r.share[r.f.indexOf(nearest(r.f, lo))]!;
    assert.ok(share > 0 && share < 1);
    if (x === 4) assert.ok(share > 0.5, `the lower mode is electrical for a large inductor (${share})`);
    if (x === 0.25) assert.ok(share < 0.5, `and mechanical for a small one (${share})`);
    gap = Math.min(gap, hi - lo);
  }
  assert.ok(gap > 0.1 * fr, 'the two branches never meet');
});

test('elements in a row and side by side, with a resistor: driven response against the circuit of the one-dimensional plate', async () => {
  const eta = 0.01, tanD = 0.02, { base, top } = column(2, eta, tanD, 20), w = 2 * Math.PI * fr;
  const series = { R: 0.3 / (w * C0), L: 0.2 / (w * w * C0), C: 2 * C0 }, parallel = { R: 4 / (w * C0), L: 1.5 / (w * w * C0), C: 0.4 * C0 };
  const freqs = [0.8 * fr, fr, 1.05 * fr], s = await solvePiezoDriven({ ...base, terminals: [{ id: 't', select: top, V: 1, series, parallel }], freqs });
  freqs.forEach((f, i) => {
    const W = 2 * Math.PI * f, Yp: Cx = add(Yplate(f, wid, eta, tanD), [1 / parallel.R, W * parallel.C - 1 / (W * parallel.L)]);
    const Zin = add([series.R, W * series.L - 1 / (W * series.C)], div([1, 0], Yp)), I = div([1, 0], Zin);
    assert.ok(off(at(s, 'Yin_t', i), I) < 1e-4); assert.ok(off(at(s, 'V_t', i), div(I, Yp)) < 1e-4);
  });
  // an inductor and a capacitor in a row in the eigen study
  const Ls = 1 / ((2 * Math.PI * fa) ** 2 * C0), Cs = 0.5 * C0, X = (f: number) => 2 * Math.PI * f * Ls - 1 / (2 * Math.PI * f * Cs), g = (f: number) => X(f) - 1 / Yplate(f, wid)[1];
  const f1 = root(g, 1.0001 * fr, 0.99999 * fa), r = await modes({ L: Ls, C: Cs }, undefined, 5);
  assert.ok(Math.abs(nearest(r.f, f1) / f1 - 1) < 1e-4, `${nearest(r.f, f1)} vs ${f1}`);
});

test('force on the plate gives a charge on the shorted terminal: reciprocity with the voltage drive', async () => {
  const { base, top } = column(2, 0.01, 0.01), f = 0.9 * fr, w = 2 * Math.PI * f;
  const force = await solvePiezoDriven({ ...base, solidBcs: [...base.solidBcs, { type: 'traction', select: top, t: [0, 1e3] }], terminals: [{ id: 't', select: top, V: 0 }], freqs: [f] });
  const volt = await solvePiezoDriven({ ...base, terminals: [{ id: 't', select: top, V: 1 }], freqs: [f] });
  // both problems have one symmetric matrix: charge under the force = int T . u ds under one volt (Simpson along the edge)
  const { mesh: m } = base, edge = Array.from({ length: m.nodes.length / 2 }, (_, v) => v).filter((v) => m.nodes[2 * v + 1]! > t * (1 - 1e-9)).sort((a, b) => m.nodes[2 * a]! - m.nodes[2 * b]!);
  assert.equal(edge.length, 3);
  const mean = (name: string): number => { const d = volt.fields.find((x) => x.name === name)!.data; return (d[2 * edge[0]! + 1]! + 4 * d[2 * edge[1]! + 1]! + d[2 * edge[2]! + 1]!) / 6; };
  const Q = at(force, 'Q_t'), want: Cx = [1e3 * wid * mean('u_re'), 1e3 * wid * mean('u_im')];
  assert.ok(off(Q, want) < 1e-8, `${Q} vs ${want}`);
  assert.ok(off(at(force, 'I_t'), [-w * Q[1], w * Q[0]]) < 1e-12);
});

test('refusals', async () => {
  const { base, top } = column(2), run = (d: object, more: object = {}) => solvePiezoDriven({ ...base, terminals: [{ id: 't', select: top, ...d }], freqs: [fr], ...more } as PiezoDrivenProblem);
  assert.throws(() => branchesOf('t', undefined, { R: 50 }), /quadratic/);
  await assert.rejects(run({ V: 1, Q: 1 }), /one of V, Q and I/);
  await assert.rejects(run({ Q: 1, series: { C: 1 } }), /give V/);
  await assert.rejects(run({ V: 1 }, { freqs: [0] }), /above zero/);
  await assert.rejects(solvePiezo({ ...base, floating: [{ id: 't', select: top, branches: [{ C: 1 }] }], study: { kind: 'stationary' } }), /eigen and frequency/);
});

test('through the study driver: a 2D model with a length, losses and elements stated on the material and the terminal', async () => {
  const len = 3e-3, raw = (terminal: object, coupling: object, study: object) => ({
    schema: 'amp-spec/0', id: 'col', title: 'column',
    geometry: { dim: 2, features: [{ id: 'col', type: 'rect', settings: { size: { value: [wid, t], unit: 'm' }, center: { value: [wid / 2, t / 2], unit: 'm' } } }] },
    materials: [{ id: 'pz', select: ['dom:col'], override: {
      rho: { value: rho, unit: 'kg/m^3' }, loss_factor: 0.01, tan_delta: 0.02,
      C: { symmetry: 'hexagonal-6mm', unit: 'GPa', components: { C11: 130, C12: 70, C13: 60, C33: 100, C44: 30 } },
      e_piezo: { symmetry: 'hexagonal-6mm', unit: 'C/m^2', components: { e15: 8, e31: -3, e33 } },
      eps_r: { symmetry: 'uniaxial', components: { perp: 6e-9 / 8.8541878128e-12, par: epsS / 8.8541878128e-12 } } } }],
    physics: [
      { id: 'solid', type: 'elastic', select: ['dom:col'], settings: { model: 'plane-strain' }, bcs: ['left', 'right'].map((x) => ({ id: x, type: 'roller', select: [`bnd:col.${x}`] })) },
      { id: 'es', type: 'electrostatics', select: ['dom:col'], bcs: [{ id: 'gnd', type: 'ground', select: ['bnd:col.bottom'] }, { id: 'top', type: 'terminal', select: ['bnd:col.top'], settings: terminal }] }],
    couplings: [{ id: 'pz1', type: 'piezoelectric', from: 'solid', to: 'es', settings: { euler: { value: [0, -90, 0], unit: 'deg' }, ...coupling } }],
    mesh: { size: { hmax: { value: t / 20, unit: 'm' } } }, studies: [{ id: 'st', physics: ['solid', 'es'], ...study }],
  });
  const freq = { type: 'frequency', settings: { values: [{ value: 0.98 * fr, unit: 'Hz' }, { value: 1.1 * fr, unit: 'Hz' }] } }, run = async (r: object) => runStudy(await prepareRun({ spec: r as Spec, studyId: 'st' }));
  const CL = 1e-12, s = await run(raw({ V: '1 V', series: { C: '1 pF' } }, { length: { value: len, unit: 'm' } }, freq));
  [0.98 * fr, 1.1 * fr].forEach((f, i) => {
    const Y = Yplate(f, wid * len, 0.01, 0.02), Zin = add(div([1, 0], Y), [0, -1 / (2 * Math.PI * f * CL)]);
    assert.equal(s.scalars[`solid.Y_top_re_${i}`]!.unit, 'S');
    assert.ok(off(at(s, 'solid.Y_top', i), Y) < 2e-4, `${at(s, 'solid.Y_top', i)} vs ${Y}`);
    assert.ok(off(at(s, 'solid.Yin_top', i), div([1, 0], Zin)) < 2e-4);
  });
  const e = await run(raw({ parallel: { L: '1 H', C: '1 pF' } }, { length: { value: len, unit: 'm' } }, { type: 'eigen', settings: { nModes: 6, shift: { value: fr, unit: 'Hz' } } }));
  const f1 = root((f) => Yplate(f, wid * len)[1] + 2 * Math.PI * f * CL - 1 / (2 * Math.PI * f), 1.0001 * fr, 0.9999 * fa);
  assert.ok(Math.abs(nearest([...e.steps!.values], f1) / f1 - 1) < 2e-5);
  await assert.rejects(run(raw({ V: '1 V', series: { C: '1 pF' } }, {}, freq)), /give the out-of-plane length/);
  await assert.rejects(run(raw({ parallel: { R: '50 ohm' } }, { length: { value: len, unit: 'm' } }, { type: 'eigen', settings: { nModes: 2 } })), /quadratic/);
  await assert.rejects(run(raw({ V: '1 V', parallel: { C: '1 pF' } }, { length: { value: len, unit: 'm' } }, { type: 'stationary' })), /not to the stationary study/);
});

// ---- a model with several studies: readiness and run judge the study that is asked for
const F = (x: number) => ({ value: x * fr, unit: 'Hz' });
const FREQ = { id: 'freq', type: 'frequency', physics: ['solid', 'es'], settings: { values: [F(0.98)] } }, EIG = { id: 'eig', type: 'eigen', physics: ['solid', 'es'], settings: { nModes: 2, shift: F(1) } }, STAT = { id: 'stat', type: 'stationary', physics: ['solid', 'es'] };
function several(terminal: object, o: { studies?: object[]; override?: object; bottom?: object; more?: object } = {}): Spec {
  return {
    schema: 'amp-spec/0', id: 'col', title: 'column',
    geometry: { dim: 2, features: [{ id: 'col', type: 'rect', settings: { size: { value: [wid, t], unit: 'm' }, center: { value: [wid / 2, t / 2], unit: 'm' } } }] },
    materials: [{ id: 'pz', select: ['dom:col'], override: {
      rho: { value: rho, unit: 'kg/m^3' }, C: { symmetry: 'hexagonal-6mm', unit: 'GPa', components: { C11: 130, C12: 70, C13: 60, C33: 100, C44: 30 } },
      e_piezo: { symmetry: 'hexagonal-6mm', unit: 'C/m^2', components: { e15: 8, e31: -3, e33 } }, eps_r: { symmetry: 'uniaxial', components: { perp: 6e-9 / 8.8541878128e-12, par: epsS / 8.8541878128e-12 } }, ...o.override } }],
    physics: [
      { id: 'solid', type: 'elastic', select: ['dom:col'], settings: { model: 'plane-strain' }, bcs: [...['left', 'right'].map((x) => ({ id: x, type: 'roller', select: [`bnd:col.${x}`] })), { id: 'hold', type: 'displacement', select: ['pnt:col.p0'], settings: { uy: '0 m' } }] },
      { id: 'es', type: 'electrostatics', select: ['dom:col'], bcs: [o.bottom ?? { id: 'gnd', type: 'ground', select: ['bnd:col.bottom'] }, { id: 'top', type: 'terminal', select: ['bnd:col.top'], settings: terminal }] }],
    couplings: [{ id: 'pz1', type: 'piezoelectric', from: 'solid', to: 'es', settings: { euler: { value: [0, -90, 0], unit: 'deg' }, length: { value: 1, unit: 'm' } } }],
    mesh: { size: { hmax: { value: t / 4, unit: 'm' } } }, studies: o.studies ?? [FREQ, EIG, STAT], ...o.more,
  } as unknown as Spec;
}
const solve = async (spec: Spec, studyId: string) => runStudy(await prepareRun({ spec, studyId })) as Promise<Awaited<ReturnType<typeof runStudy>> & { notes?: string[] }>;
const ready = (spec: Spec, id: string): string => studyReadiness(spec, id).reasons.join('; ');

test('a study is not refused for what another study of the same physics cannot do', async () => {
  const R = several({ V: '1 V', series: { R: '50 ohm' } }), C = several({ parallel: { C: '1 pF' } });
  assert.equal(ready(R, 'freq'), ''); assert.match(ready(R, 'eig'), /quadratic/);
  assert.ok((await solve(R, 'freq')).scalars['solid.Yin_top_abs']!.value > 0); await assert.rejects(solve(R, 'eig'), /quadratic/);
  assert.equal(ready(C, 'eig'), ''); assert.match(ready(C, 'stat'), /not to the stationary study 'stat'/);
  assert.equal((await solve(C, 'eig')).steps!.values.length, 2); await assert.rejects(solve(C, 'stat'), /not to the stationary study 'stat'/);
});

test('readiness names what the run refuses: loss tangent by direction, constant strains, frequency 0', async () => {
  const td = several({ V: '1 V' }, { override: { tan_delta: { symmetry: 'uniaxial', components: { perp: 0.01, par: 0.02 } } } });
  assert.match(ready(td, 'freq'), /loss tangent depends on the direction/); assert.equal(ready(td, 'eig'), '');
  await assert.rejects(solve(td, 'freq'), /loss tangent depends on the direction/);
  const base = several({ V: '1 V' }), warm = { ...base, physics: [...base.physics!, { id: 'ht', type: 'heat', select: ['dom:col'], bcs: [] }], studies: [{ ...FREQ, physics: ['ht', 'solid', 'es'] }, { ...FREQ, id: 'cold' }], couplings: [...(base as unknown as { couplings: object[] }).couplings, { id: 'te', type: 'thermal-expansion', from: 'ht', to: 'solid' }] } as unknown as Spec;
  assert.match(ready(warm, 'freq'), /coupling 'te' \(thermal-expansion\): thermal and moisture strains are constant in time/);
  assert.doesNotMatch(ready(warm, 'cold'), /constant in time/);
  assert.match(ready(several({ V: '1 V' }, { studies: [{ ...FREQ, settings: { values: ['0 Hz'] } }] }), 'freq'), /above zero/);
});

test('loss_factor: one note where no study uses it (piezoelectric eigen and stationary, elastic alone), none in the frequency study', async () => {
  const s = several({ V: '1 V' }, { override: { loss_factor: 0.01, E: '100 GPa', nu: 0.3 } }), alone = { ...s, couplings: [], studies: [{ id: 'eig', type: 'eigen', physics: ['solid'], settings: { nModes: 1 } }], materials: [{ id: 'pz', select: ['dom:col'], override: { rho: '7000 kg/m^3', E: '100 GPa', nu: 0.3, loss_factor: 0.01 } }] } as unknown as Spec;
  const count = (x: { notes?: string[] }) => (x.notes ?? []).filter((n) => /loss_factor of 'pz' is not used/.test(n)).length;
  assert.deepEqual([count(await solve(s, 'eig')), count(await solve(s, 'stat')), count(await solve(alone, 'eig')), count(await solve(s, 'freq'))], [1, 1, 1, 0]);
  assert.equal(count(await solve(several({ V: '1 V' }), 'eig')), 0);
});

test('two terminals without a ground: a voltage or an element to ground fixes the potential, and the pair answers as the grounded plate', async () => {
  const bottom = (settings?: object) => ({ id: 'low', type: 'terminal', select: ['bnd:col.bottom'], ...(settings ? { settings } : {}) });
  const two = several({ V: '1 V' }, { bottom: bottom({ V: '0.25 V' }) }), one = several({ V: '1 V' });
  for (const st of ['freq', 'eig', 'stat']) assert.equal(ready(two, st), '', st);
  const a = await solve(two, 'freq'), b = await solve(one, 'freq'), Y = at(b, 'solid.Y_top');
  assert.ok(off(at(a, 'solid.Y_top'), Y) < 1e-9);
  assert.ok(off(at(a, 'solid.Y_top_low'), [-Y[0], -Y[1]]) < 1e-9, 'the body is neutral');
  assert.ok(off(at(a, 'solid.I_top'), [0.75 * Y[0], 0.75 * Y[1]]) < 1e-9, 'only the difference of the voltages counts');
  const ea = (await solve(two, 'eig')).steps!.values, eb = (await solve(one, 'eig')).steps!.values;
  assert.ok(ea.every((f, i) => Math.abs(f / eb[i]! - 1) < 1e-9), 'both held: the shorted plate');
  // charge source on one side, capacitor from the other side to ground: V_top = Q / C_T + Q / C
  const cap = several({ Q: '1 pC' }, { bottom: bottom({ parallel: { C: '1 pF' } }) }), c = await solve(cap, 'freq'), w = 2 * Math.PI * 0.98 * fr;
  assert.ok(Math.abs(at(c, 'solid.V_top')[0] / (1e-12 * (w / Y[1] + 1e12)) - 1) < 1e-9);
  assert.equal((await solve(cap, 'eig')).steps!.values.length, 2);
  const none = several({ Q: '1 pC' }, { bottom: bottom() });
  for (const st of ['freq', 'eig', 'stat']) { assert.match(ready(none, st), /nothing fixes the potential.*give a ground, a potential, or a terminal with a voltage/); await assert.rejects(solve(none, st), /nothing fixes the potential/); }
});
