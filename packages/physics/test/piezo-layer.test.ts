// SPDX-License-Identifier: GPL-3.0-or-later
// Absorbing layers, phases of the sources and stresses of driven solids (lane transducer-cells, 2026-12-27).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { boxMesh, rectTriMesh, nCells } from '../src/common/mesh.ts';
import { solvePiezo } from '../src/coupled/piezo.ts';
import { solvePiezoDriven, type PiezoDrivenProblem } from '../src/coupled/piezo-driven.ts';
import { solveElastic } from '../src/elastic/index.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { ceramic, isotropic } from './piezo-waves-common.ts';
import { PIEZO_COMPONENTS, STIFFNESS_COMPONENTS, piezoMatrix, stiffnessMatrix } from '../src/coupled/tensors.ts';
import { reflection } from './layer-reflection.ts';
import type { Mesh, Spec } from '@amp/spec/types';

const val = (s: { scalars: Record<string, { value: number }> }, n: string): number => s.scalars[n]!.value;
const layerOf = (m: Mesh, test: (x: number[]) => number): Int32Array => { const k = m.cells.type === 'tri6' ? 6 : 10, d = m.dim; return Int32Array.from({ length: nCells(m) }, (_, e) => test(Array.from({ length: d }, (_, c) => { let s = 0; for (let a = 0; a <= d; a++) s += m.nodes[d * m.cells.conn[k * e + a]! + c]! / (d + 1); return s; }))); };
const all = (m: Mesh) => ({ solid: new Uint8Array(nCells(m)).fill(1), matOf: new Int32Array(nCells(m)) });

test('layer of one shear wavelength: both kinds of waves, with conversion, come back below 3e-4 up to 60 degrees; all power goes in', async () => {
  for (const [deg, kinds] of [[0, 'PP SS'], [15, 'PP PS SP SS'], [45, 'SS'], [60, 'SS']] as const) {
    const r = await reflection({ angle: (deg * Math.PI) / 180, L: 1, per: 8 });
    for (const k of kinds.split(' ')) assert.ok(r[k as 'PP'] < 3e-4, `${k} at ${deg}: ${r[k as 'PP']}`);
    assert.ok(r.balance < 1e-6, `balance ${r.balance}`);
  }
  // a weak layer reflects what its strength says: R0 at normal incidence
  const weak = await reflection({ angle: 0, L: 1, per: 8, R0: 1e-2 });
  assert.ok(Math.abs(weak.PP / 1e-2 - 1) < 0.05, `${weak.PP}`);
});

test('3D layer: a column under a load answers as a half space, u = p / (i w Z)', async () => {
  const lam = 1e-3, m = boxMesh({ x: [0, 1e-4], y: [0, 1e-4], z: [-2 * lam, 0], nx: 1, ny: 1, nz: 16, cell: 'tet10' }), mt = isotropic(2e11, 0.3, 7800), cL = Math.sqrt(mt.C[0]![0]! / 7800), cT = Math.sqrt(mt.C[3]![3]! / 7800);
  for (const [t, c] of [[[0, 0, 1e6], cL], [[1e6, 0, 0], cT]] as const) {
    const f = c / lam, s = await solvePiezoDriven({ mesh: m, model: '3d', ...all(m), dielectric: new Uint8Array(nCells(m)), mats: [mt], solidBcs: [{ type: 'fixed', select: ['bnd:box.zmin'] }, { type: 'traction', select: ['bnd:box.zmax'], t: [...t] }], ground: [], potentials: [], terminals: [], freqs: [f],
      periodic: [{ id: 'x', select: ['bnd:box.xmin', 'bnd:box.xmax'] }, { id: 'y', select: ['bnd:box.ymin', 'bnd:box.ymax'] }], layers: { ids: ['down'], of: layerOf(m, (x) => (x[2]! < -lam ? 0 : -1)), R0: 1e-5, order: 2 } });
    // load of peak p into the impedance rho c: power p^2 / (2 rho c) per area
    const P = (1e12 / (2 * 7800 * c)) * 1e-8;
    assert.ok(Math.abs(val(s, 'P_in') / P - 1) < 1e-3 && Math.abs(val(s, 'P_down') / P - 1) < 1e-3, `${val(s, 'P_in')} ${val(s, 'P_down')} ${P}`);
  }
});

test('modes with a layer: a slab on a softer half space, omega = (v / h) (n pi + i atanh(Z2 / Z1))', async () => {
  const h = 1e-3, m = rectTriMesh({ x: [0, 1e-4], y: [-3 * h, 0], nx: 1, ny: 48, order: 2 }), A = isotropic(2e11, 0.3, 7800), B = isotropic(5e10, 0.3, 3000);
  const at = layerOf(m, (x) => (x[1]! < -1.5 * h ? 0 : -1)), v = (x: typeof A) => Math.sqrt(x.C[0]![0]! / x.rho), r = (B.rho * v(B)) / (A.rho * v(A));
  const s = await solvePiezo({ mesh: m, model: 'plane-strain', solid: all(m).solid, dielectric: new Uint8Array(nCells(m)), matOf: layerOf(m, (x) => (x[1]! < -h ? 1 : 0)), mats: [A, B], ground: [], potentials: [], floating: [],
    // no sideways motion: the longitudinal modes alone
    solidBcs: [{ type: 'displacement', select: ['bnd:rect.left', 'bnd:rect.right', 'bnd:rect.top', 'bnd:rect.bottom'], component: 0, value: 0 }], layers: { ids: ['l'], of: at, R0: 1e-6, order: 2 }, study: { kind: 'eigen', nModes: 4, shiftHz: v(A) / (2 * h) } });
  const f = [...s.steps!.values], i = f.reduce((a, x, k) => (Math.abs(x - v(A) / (2 * h)) < Math.abs(f[a]! - v(A) / (2 * h)) ? k : a), 0), Q = Math.PI / (2 * Math.atanh(r));
  assert.ok(Math.abs(f[i]! / (v(A) / (2 * h)) - 1) < 1e-4 && Math.abs(val(s, `Q_${i}`) / Q - 1) < 1e-3, `${f} Q ${val(s, `Q_${i}`)} ${Q}`);
  assert.ok(val(s, `layer_${i}`) < 0.5);
});

/** Strips of a quarter wavelength pitch on a half space, open on both sides and below. */
function transducer(order: number[], o: { eta?: number } = {}) {
  const p = 2.5e-4, n = order.length, W = n * p, L = 1e-3, H = 1.5e-3, X = W / 2 + 2 * L, nx = Math.round((2 * X) / (p / 2)) + 1;   // one column more on the left: the strips sit in the middle
  const r = rectTriMesh({ x: [-X - p / 2, X], y: [-H - L, 0], nx, ny: 15, order: 2 }), top = r.entities.boundaries.findIndex((b) => b.id === 'bnd:rect.top'), nb = r.entities.boundaries.length, boundary = Int32Array.from(r.facets.boundary);
  for (let f = 0; f < boundary.length; f++) if (boundary[f] === top) { const x = r.nodes[2 * r.facets.conn[3 * f + 2]!]! + W / 2, i = Math.floor(x / p); if (i >= 0 && i < n && x - i * p < p / 2) boundary[f] = nb + i; }
  const mesh = { ...r, facets: { ...r.facets, boundary }, entities: { ...r.entities, boundaries: [...r.entities.boundaries, ...order.map((_, i) => ({ ...r.entities.boundaries[top]!, id: `bnd:s${i}` }))] } } as Mesh;
  const e = X - L, of = layerOf(mesh, (x) => (x[0]! < -e - p / 2 ? 0 : x[0]! > e ? 1 : x[1]! < -H ? 2 : -1));
  const phases = [...new Set(order)];
  return { mesh, model: 'plane-strain' as const, ...all(mesh), dielectric: new Uint8Array(nCells(mesh)).fill(1), mats: [ceramic(0, o.eta, 0)], solidBcs: [], ground: [], potentials: [], layers: { ids: ['left', 'right', 'below'], of, R0: 1e-6, order: 2 },
    terminals: phases.map((ph) => ({ id: `t${ph}`, select: order.flatMap((x, i) => (x === ph ? [`bnd:s${i}`] : [])), V: 1, phase: (ph * Math.PI) / 180 })) } satisfies Partial<PiezoDrivenProblem>;
}

test('four phases launch waves to one side, the reversed order to the other; power in = losses + layers', async () => {
  const f = 2.05e6, run = (order: number[], eta = 0) => solvePiezoDriven({ ...transducer(order, { eta }), freqs: [f] });
  const a = await run([0, 90, 180, 270, 0, 90, 180, 270]), b = await run([270, 180, 90, 0, 270, 180, 90, 0]), two = await run([0, 0, 180, 180, 0, 0, 180, 180], 0.01);
  // exp(i (w t + phase)): a phase that rises along x runs to -x
  const side = (s: typeof a): number => val(s, 'P_left') / val(s, 'P_right');
  assert.ok(side(a) > 10 && side(b) < 0.1, `left / right ${side(a)}, reversed ${side(b)}`);
  assert.ok(Math.abs(side(a) * side(b) - 1) < 0.05, 'mirror images');
  for (const s of [a, b, two]) {
    const el = ['t0', 't90', 't180', 't270'].filter((t) => s.scalars[`V_${t}_re`]).reduce((x, t) => x + 0.5 * (val(s, `V_${t}_re`) * val(s, `I_${t}_re`) + val(s, `V_${t}_im`) * val(s, `I_${t}_im`)), 0);
    const out = val(s, 'P_left') + val(s, 'P_right') + val(s, 'P_below') + val(s, 'P_loss');
    assert.ok(Math.abs(el / val(s, 'P_in') - 1) < 1e-8 && Math.abs(out / el - 1) < 1e-8, `${el} ${val(s, 'P_in')} ${out}`);
  }
  assert.ok(val(a, 'P_loss') === 0 && val(two, 'P_loss') > 0);
  // several frequencies in one study: each as if solved alone, with losses and layers
  const many = await solvePiezoDriven({ ...transducer([0, 0, 180, 180, 0, 0, 180, 180], { eta: 0.01 }), freqs: [1.5e6, 1.8e6, f] });
  for (const n of ['P_in', 'P_left', 'P_right', 'P_below', 'P_loss']) assert.ok(Math.abs(val(many, `${n}_2`) / val(two, n) - 1) < 1e-8, `${n} ${val(many, `${n}_2`)} ${val(two, n)}`);
});

test('stress of the driven piezoelectric solid: the change over the depth carries the inertia, with losses', async () => {
  const t = 1e-3, m = rectTriMesh({ x: [0, 1e-4], y: [0, t], nx: 1, ny: 16, order: 2 }), mt = ceramic(0.4, 0.05), f = 1.1e6, w2 = (2 * Math.PI * f) ** 2;
  const s = await solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(nCells(m)).fill(1), mats: [mt], solidBcs: [], ground: ['bnd:rect.bottom'], potentials: [], terminals: [{ id: 't', select: ['bnd:rect.top'], V: 1 }], periodic: [{ id: 'x', select: ['bnd:rect.left', 'bnd:rect.right'] }], freqs: [f], stress: true });
  const fld = (n: string) => s.fields.find((x) => x.name === n)!.data, col = Array.from({ length: 33 }, (_, j) => 3 * j);   // nodes along x = 0
  for (const [c, d] of [['syy', 1], ['sxy', 0]] as const) for (const part of ['re', 'im'] as const) {
    const S = fld(`${c}_${part}`), u = fld(`u_${part}`), big = Math.max(...['re', 'im'].map((q) => Math.max(...fld(`${c}_${q}`).map(Math.abs))));
    let sum = 0;   // Simpson over each cell
    for (let j = 0; j + 2 < 33; j += 2) { sum -= (mt.rho * w2 * (t / 16) * (u[2 * col[j]! + d]! + 4 * u[2 * col[j + 1]! + d]! + u[2 * col[j + 2]! + d]!)) / 6; assert.ok(Math.abs(S[col[j + 2]!]! - S[col[0]!]! - sum) < 5e-3 * big, `${c}_${part} at ${j}: ${S[col[j + 2]!]} ${sum}`); }
    assert.ok(Math.abs(S[col[0]!]!) < 5e-3 * big, 'free face');
  }
  assert.ok(Math.max(...fld('szz_re').map(Math.abs)) > 0);
});

test('stress of a slowly driven solid: that of the static solid', async () => {
  const m = rectTriMesh({ x: [0, 1e-3], y: [0, 1e-3], nx: 3, ny: 3, order: 2 }), n = nCells(m), bcs = [{ type: 'fixed' as const, select: ['bnd:rect.left'] }, { type: 'traction' as const, select: ['bnd:rect.right'], t: [1e6, 5e5] }];
  const st = await solveElastic({ mesh: m, model: 'plane-strain', E: new Float64Array(n).fill(2e11), nu: new Float64Array(n).fill(0.3), bcs });
  const dr = await solvePiezoDriven({ mesh: m, model: 'plane-strain', ...all(m), dielectric: new Uint8Array(n), mats: [isotropic(2e11, 0.3, 7800)], solidBcs: bcs, ground: [], potentials: [], terminals: [], freqs: [10], stress: true });
  for (const c of ['sxx', 'syy', 'sxy', 'szz']) { const a = st.fields.find((f) => f.name === c)!, b = dr.fields.find((f) => f.name === `${c}_re`)!, big = Math.max(...a.data.map(Math.abs)); a.data.forEach((v, i) => assert.ok(Math.abs(v - b.data[i]!) < 1e-7 * big, c)); a.elementNodal!.forEach((v, i) => assert.ok(Math.abs(v - b.elementNodal![i]!) < 1e-7 * big)); }
});

test('through the study driver: a solid with a layer driven by a load; phases and layers are refused where they mean nothing', async () => {
  const q = (value: unknown, unit: string) => ({ value, unit });
  const spec = (study: object, more: object[] = []): Spec => ({
    schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 2, features: [{ id: 'up', type: 'rect', settings: { center: q([0.05, -0.5], 'mm'), size: q([0.1, 1], 'mm') } }, { id: 'low', type: 'rect', settings: { center: q([0.05, -1.5], 'mm'), size: q([0.1, 1], 'mm') } }] },
    materials: [{ id: 'm', override: { E: q(2e11, 'Pa'), nu: 0.3, rho: q(7800, 'kg/m^3') }, select: ['dom:up', 'dom:low'] }],
    physics: [{ id: 's', type: 'elastic', select: ['dom:up', 'dom:low'], settings: { model: 'plane-strain' }, bcs: [{ id: 'px', type: 'periodic', select: ['bnd:up.left', 'bnd:up.right', 'bnd:low.left', 'bnd:low.right'] }, { id: 'abs', type: 'pml', select: ['dom:low'] }, { id: 'load', type: 'pressure', select: ['bnd:up.top'], settings: { p: q(1e6, 'Pa') } }, ...more] }],
    mesh: { size: { hmax: q(0.1, 'mm') } }, studies: [{ id: 'st', physics: ['s'], ...study }],
  }) as unknown as Spec;
  const f = { type: 'frequency', settings: { values: [q(5, 'MHz')] } }, r = await runStudy(await prepareRun(spec(f) as unknown as Record<string, unknown>));
  const cL = Math.sqrt((2e11 * 0.7) / (1.3 * 0.4) / 7800), P = (1e12 / (2 * 7800 * cL)) * 1e-4;
  assert.ok(Math.abs(val(r, 'P_abs') / P - 1) < 1e-3 && r.scalars.P_in!.unit === 'W/m', `${val(r, 'P_abs')} ${P}`);
  assert.ok(r.fields.some((x) => x.name === 'syy_im'));
  for (const type of ['stationary', 'eigen']) assert.match(studyReadiness(spec({ type, settings: type === 'eigen' ? { nModes: 2 } : {} }), 'st').reasons.join(), /absorbing layer/);
  assert.match(studyReadiness(spec({ type: 'frequency', settings: { values: [q(0, 'Hz')] } }), 'st').reasons.join(), /above zero/);
});

test('refused with a sentence: phase at rest, a layer on a periodic side, inside, or with a wavevector for modes', async () => {
  const q = (value: number, unit: string) => ({ value, unit });
  const spec = (study: object, solid: object[], elec: object[]): Spec => ({
    schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 2, features: [{ id: 'up', type: 'rect', settings: { center: q2(0, -0.5), size: q2(1, 1) } }, { id: 'low', type: 'rect', settings: { center: q2(0, -1.5), size: q2(1, 1) } }] },
    materials: [{ id: 'm', ref: 'materials/linbo3-congruent', select: ['dom:up', 'dom:low'] }],
    physics: [{ id: 's', type: 'elastic', select: ['dom:up', 'dom:low'], settings: { model: 'plane-strain' }, bcs: solid }, { id: 'e', type: 'electrostatics', select: ['dom:up', 'dom:low'], bcs: elec }],
    couplings: [{ id: 'c', type: 'piezoelectric', from: 's', to: 'e' }], mesh: { size: { hmax: q(0.5, 'mm') } }, studies: [{ id: 'st', physics: ['s', 'e'], ...study }],
  }) as unknown as Spec, q2 = (x: number, y: number) => ({ value: [x, y], unit: 'mm' });
  const T = (settings: object) => ({ id: 't', type: 'terminal', select: ['bnd:up.top'], settings }), pml = { id: 'abs', type: 'pml', select: ['dom:low'] }, gnd = { id: 'g', type: 'ground', select: ['bnd:low.bottom'] };
  const px = { id: 'px', type: 'periodic', select: ['bnd:up.left', 'bnd:up.right', 'bnd:low.left', 'bnd:low.right'], settings: { k: 0.2 } };
  const why = (...a: Parameters<typeof spec>): string => studyReadiness(spec(...a), 'st').reasons.join(' | ');
  assert.match(why({ type: 'stationary', settings: {} }, [], [gnd, T({ V: q(1, 'V'), phase: q(90, 'deg') })]), /a phase belongs to frequency studies/);
  assert.match(why({ type: 'stationary', settings: {} }, [px], [gnd]), /periodic conditions belong to eigen and frequency studies/);
  assert.match(why({ type: 'eigen', settings: { nModes: 2, shift: q(1, 'MHz') } }, [px, pml], []), /absorbing layer together with a wavevector/);
  assert.match(why({ type: 'eigen', settings: { nModes: 2 } }, [pml], [gnd]), /frequency to search near/);
  assert.doesNotMatch(why({ type: 'eigen', settings: { nModes: 2, shift: q(1, 'MHz') } }, [pml], [{ ...gnd, select: ['bnd:up.top'] }]), /absorbing|wavevector|search near/);
  // geometry: seen when the matrices are built
  const m = rectTriMesh({ x: [0, 3e-3], y: [-3e-3, 0], nx: 6, ny: 6, order: 2 }), base = { mesh: m, model: 'plane-strain' as const, ...all(m), dielectric: new Uint8Array(nCells(m)), mats: [isotropic(2e11, 0.3, 7800)], solidBcs: [], ground: [], potentials: [], terminals: [], freqs: [1e6] };
  const L = (f: (x: number[]) => number) => ({ ids: ['l'], of: layerOf(m, f), R0: 1e-6, order: 2 });
  await assert.rejects(solvePiezoDriven({ ...base, layers: L((x) => (x[0]! > 1e-3 && x[0]! < 2e-3 ? 0 : -1)) }), /beside or between the other domains/);
  await assert.rejects(solvePiezoDriven({ ...base, layers: L(() => 0) }), /covers the whole solid/);
  await assert.rejects(solvePiezoDriven({ ...base, layers: L((x) => (x[0]! > 2e-3 ? 0 : -1)), periodic: [{ id: 'x', select: ['bnd:rect.left', 'bnd:rect.right'] }] }), /lies on a periodic side/);
});

test('a tensor given by all its components equals the same tensor given by its symmetry', () => {
  const c = { C11: 200, C12: 55, C13: 70, C14: 9, C33: 240, C44: 60 }, e = { e15: 3.7, e22: 2.5, e31: 0.2, e33: 1.3 }, C = stiffnessMatrix('trigonal-3m', c), P = piezoMatrix('trigonal-3m', e);
  assert.deepEqual(stiffnessMatrix('triclinic', Object.fromEntries(STIFFNESS_COMPONENTS.triclinic!.map((k) => [k, C[+k[1]! - 1]![+k[2]! - 1]!]))), C);
  assert.deepEqual(piezoMatrix('triclinic', Object.fromEntries(PIEZO_COMPONENTS.triclinic!.map((k) => [k, P[+k[1]! - 1]![+k[2]! - 1]!]))), P);
  assert.equal(STIFFNESS_COMPONENTS.triclinic!.length, 21); assert.throws(() => stiffnessMatrix('triclinic', c), /C15 missing/);
});

test('shipped transducer, coarse mesh: more than 90 % of the power leaves to one side, to the other with the phases reversed', async () => {
  const spec = parseYaml(readFileSync(new URL('../../../sims/one-way-surface-wave-transducer.yaml', import.meta.url), 'utf8')).data as { params: Record<string, { value: number }>; studies: Array<{ settings: { values: string[] } }> };
  spec.studies[0]!.settings.values = ['2.2 GHz']; spec.params.h_s!.value = 0.8; spec.params.h_m!.value = 0.12; spec.params.h_e!.value = 0.06; spec.params.gap!.value = 2; spec.params.depth!.value = 3; spec.params.t_abs!.value = 2;
  for (const [deg, to, other] of [[90, 'P_left', 'P_right'], [-90, 'P_right', 'P_left']] as const) {
    spec.params.dphi!.value = deg;
    const s = await runStudy(await prepareRun({ spec, studyId: 'driven' } as unknown as Parameters<typeof prepareRun>[0])), P = val(s, 'P_in');
    assert.ok(val(s, to) > 0.9 * P && val(s, other) < 0.01 * P, `${val(s, to) / P} ${val(s, other) / P}`);
    assert.ok(Math.abs((val(s, 'P_left') + val(s, 'P_right') + val(s, 'P_below') + val(s, 'P_loss')) / P - 1) < 1e-8);
  }
});
