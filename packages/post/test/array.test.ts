// SPDX-License-Identifier: GPL-3.0-or-later
// Array of periodic cells (src/array.ts): across every cell border the arrayed field is continuous for each solver
// with periodic conditions, the opposite sign of the phase is not, and the drawn wave runs the way the drive points.
import { buildSpace, evalMeasure, evalPoint, locateIn, planeIn } from '../src/index.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateSpec } from '@amp/spec';
import { parseStrict } from '../../spec/src/yaml-edit.mjs';
import type { Mesh, Solution } from '@amp/spec/types';
import { cellCopies, cellFactors, cellPeriods, copiesAt, misfit, modeOverlap, primaryPair, realRepeat, sideFactor, solvedWavevector, turnedCopies, turnZ, FIT_TOL, type CellPeriod, type Factor } from '../src/array.ts';
import { physicsRegistry, prepareRun, runStudy } from '../../physics/src/index.ts';
import { cell2d } from '../../physics/test/solid-bloch-common.ts';
import { cellSpec, C0 } from '../../physics/test/bloch-common.ts';

const q = (v: number | number[], unit: string) => ({ value: v, unit });
async function solve(spec: Record<string, unknown>, opts: Record<string, unknown> = {}): Promise<{ sol: Solution; mesh: Mesh; periods: CellPeriod[] }> {
  const p = await prepareRun(spec, opts);
  return { sol: await runStudy(p), mesh: p.mesh, periods: cellPeriods(spec, p.mesh) };
}
const conj = (f: Factor): Factor => ({ re: f.re, im: -f.im });

/** Largest jump of the arrayed field over all borders between neighbouring copies, relative to the field's peak. */
function jump(f: { re: ArrayLike<number>; im: ArrayLike<number> | null; components: number }, periods: CellPeriod[], factors: Factor[], counts: number[]): number {
  const copies = cellCopies(counts, periods.map((p) => p.d), factors), c = f.components;
  let peak = 0, worst = 0, borders = 0;
  for (let i = 0; i < f.re.length; i++) peak = Math.max(peak, Math.hypot(f.re[i]!, f.im?.[i] ?? 0));
  for (const A of copies) for (const [i, p] of periods.entries()) {
    const B = copies.find((x) => x.n.every((n, j) => n === A.n[j]! + (i === j ? 1 : 0)));
    if (!B) continue;
    borders++;
    // side b of copy A lies on side a of copy B
    for (let s = 0; s < p.a.length; s++) for (let j = 0; j < c; j++) {
      const v = (C: Factor, n: number) => { const r = f.re[c * n + j]!, m = f.im?.[c * n + j] ?? 0; return [C.re * r - C.im * m, C.re * m + C.im * r] as const; };
      const x = v(A, p.b[s]!), y = v(B, p.a[s]!);
      worst = Math.max(worst, Math.hypot(x[0] - y[0], x[1] - y[1]));
    }
  }
  assert.ok(borders > 0);
  return worst / peak;
}
function check(what: string, r: { sol: Solution; mesh: Mesh; periods: CellPeriod[] }, step: number, counts: number[], source: string, field?: string): Factor[] {
  const f = cellFactors(r.sol, step, r.mesh, r.periods, 'floquet');
  assert.ok(!('error' in f), `${what}: ${(f as { error: string }).error}`);
  assert.equal(f.source, source, what);
  const P = primaryPair(r.sol, step, r.mesh)!;
  if (field) assert.equal(P.name, field, what);
  const good = jump(P, r.periods, f.factors, counts), bad = jump(P, r.periods, f.factors.map(conj), counts);
  assert.ok(good < FIT_TOL, `${what}: jump ${good}`);
  assert.ok(bad > 0.1, `${what}: the opposite sign must break the field, jump ${bad}`);
  return f.factors;
}

/** Glass below y = 0 under air, period a, a port on each side, one pair of periodic sides. */
const portCell = (deg: number) => {
  const r = (id: string, y0: number, y1: number) => ({ id, type: 'rect', settings: { center: q([0, (y0 + y1) / 2], 'nm'), size: q([200, y1 - y0], 'nm') } });
  return {
    schema: 'amp-spec/0', id: 'port-cell', title: 'port cell', geometry: { dim: 2, features: [r('air', 0, 400), r('glass', -400, 0)] },
    materials: [{ id: 'm1', override: { n: 1 }, select: ['dom:air'] }, { id: 'm2', override: { n: 1.5 }, select: ['dom:glass'] }],
    physics: [{ id: 'w', type: 'emw-2d', select: ['dom:air', 'dom:glass'], settings: { polarization: 'TM' }, bcs: [
      { id: 'p1', type: 'port', select: ['bnd:air.top'], settings: { excite: true, angle: q(deg, 'deg') } }, { id: 'p2', type: 'port', select: ['bnd:glass.bottom'] },
      { id: 'sides', type: 'periodic', select: ['bnd:air.left', 'bnd:air.right', 'bnd:glass.left', 'bnd:glass.right'] }] }],
    mesh: { size: { hmax: q(40, 'nm') } }, studies: [{ id: 's', type: 'frequency', physics: ['w'], settings: { values: [q(600, 'THz')] } }],
  };
};

test('ports at an angle: continuous over every border; the wave runs the way the port angle points', async () => {
  for (const deg of [35, -35]) {
    const r = await solve(portCell(deg));
    check(`port ${deg} deg`, r, 0, [5], 'port', 'Ez');
    const k = solvedWavevector(r.sol, 0, r.periods)!.k, k0 = (2 * Math.PI * 600e12) / C0;
    assert.ok(Math.abs(Math.abs(k[0]!) / (k0 * Math.sin((35 * Math.PI) / 180)) - 1) < 1e-9);
    // Re(u e^(j phi)) with rising phi: the crest along the array moves with +x for a positive angle. The angle is that of
    // the incident wave from the inward normal, turned towards +x (contract of the port condition): sign checked here
    const P = primaryPair(r.sol, 0, r.mesh)!, p = r.periods[0]!, f = cellFactors(r.sol, 0, r.mesh, r.periods, 'floquet') as { factors: Factor[] };
    const copies = cellCopies([9], [p.d], f.factors), node = p.a[0]!;
    // phase of the arrayed field at the same node of each copy, unwrapped: x of the crest arg(u) + phi = 0 as phi grows
    const arg = copies.map((c) => Math.atan2(c.im * P.re[node]! + c.re * P.im![node]!, c.re * P.re[node]! - c.im * P.im![node]!)), x = copies.map((c) => c.off[0]! + r.mesh.nodes[2 * node]!);
    let slope = 0;
    for (let i = 1; i < x.length; i++) { let da = arg[i]! - arg[i - 1]!; da -= 2 * Math.PI * Math.round(da / (2 * Math.PI)); slope += da / (x[i]! - x[i - 1]!) / (x.length - 1); }
    const v = -1 / slope; // dx/dphi of a crest
    assert.ok(Math.sign(v) === Math.sign(k[0]!), 'the crest moves along the tangential wave vector');
    assert.ok(Math.sign(v) === Math.sign(deg), 'and that is the side the port angle points to');
  }
});

test('bands: two directions at a k with both components, TM and TE', async () => {
  for (const pol of ['TM', 'TE'] as const) {
    const a = 1e-6, spec = cellSpec({ ax: a, ay: a, h: a / 6, pol, epsBg: 1, rod: { r: 0.2 * a, eps: 9, h: a / 12 }, study: { type: 'bands', settings: { kPath: [{ label: 'P', k: [0.15, 0.3] }, { label: 'Q', k: [0.4, 0.1] }], interpolate: 0, nBands: 3 } } });
    const r = await solve(spec), steps = (r.sol as unknown as { wave2d: { bands: { fieldSteps: Array<{ step: number }> } } }).wave2d.bands.fieldSteps;
    assert.equal(r.periods.length, 2);
    assert.ok(steps.length >= 2);
    for (const s of [steps[0]!, steps.at(-1)!]) check(`bands ${pol} step ${s.step}`, r, s.step, [3, 4], 'bands');
  }
});

const SI = { E: 165e9, nu: 0.22, rho: 2330 };
test('elastic 2D: bands, eigen at a fixed k, and displacement of both components', async () => {
  const base = { layers: [{ d: 1e-6, m: SI }], b: 1e-6, h: 0.35e-6, n: 4 };
  const r = await solve(cell2d({ ...base, study: { type: 'bands', settings: { kPath: [{ label: 'P', k: [0.2, 0.35] }, { label: 'Q', k: [0.1, 0.1] }], interpolate: 0 } } }));
  check('elastic bands', r, 0, [3, 3], 'bands', 'u');
  const e = await solve(cell2d({ ...base, kx: 0.2, ky: 0.35, study: { type: 'eigen', settings: {} } }));
  const f = check('elastic eigen', e, 1, [3, 3], 'bands', 'u');
  assert.ok(Math.abs(Math.atan2(-f[0]!.im, f[0]!.re) / (2 * Math.PI) - 0.2) < 1e-9 && Math.abs(Math.atan2(-f[1]!.im, f[1]!.re) / (2 * Math.PI) - 0.35) < 1e-9, 'k.a / 2 pi of the setting');
  // |u| is the same in every cell; one component alone cannot be repeated without its imaginary part
  const norm = e.sol.fields.find((x) => x.name === 'normU' && x.step === 1)!, re = e.sol.fields.find((x) => x.name === 'u_re' && x.step === 1)!;
  assert.equal(realRepeat(norm, e.periods, f), '');
  assert.match(realRepeat(re, e.periods, f), /no stored imaginary part/);
  // a step of another k is refused, not drawn
  const wrong = { ...r.sol, fields: r.sol.fields.map((x) => (x.name === 'u_im' ? { ...x, data: x.data.map((v) => -v) } : x)) } as Solution;
  assert.match((cellFactors(wrong, 0, r.mesh, r.periods, 'floquet') as { error: string }).error, /does not repeat/);
});

test('elastic 3D at a non-zero wave vector', async () => {
  const spec = {
    schema: 'amp-spec/0', id: 'c3', title: 'c3', geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { center: q([0, 0, 0], 'um'), size: q([1, 0.6, 0.5], 'um') } }] },
    materials: [{ id: 'm', override: { E: q(SI.E, 'Pa'), nu: SI.nu, rho: q(SI.rho, 'kg/m^3') }, select: ['dom:b'] }],
    physics: [{ id: 's', type: 'elastic', select: ['dom:b'], settings: { model: '3d' }, bcs: [{ id: 'px', type: 'periodic', select: ['bnd:b.xmin', 'bnd:b.xmax'], settings: { k: 0.3 } }] }],
    mesh: { size: { hmax: q(0.35, 'um') } }, studies: [{ id: 'e', type: 'eigen', physics: ['s'], settings: { nModes: 3 } }],
  };
  const r = await solve(spec);
  assert.equal(r.periods.length, 1);
  assert.ok(Math.abs(r.periods[0]!.d[0]! / 1e-6 - 1) < 1e-9 && r.periods[0]!.d[1] === 0);
  for (const s of [0, 2]) check(`3D step ${s}`, r, s, [8], 'bands', 'u');
});

test('factor from the two sides, plain repeat, stated wave vector', async () => {
  const r = await solve(portCell(20)), P = primaryPair(r.sol, 0, r.mesh)!, k = solvedWavevector(r.sol, 0, r.periods)!.k;
  const f = sideFactor(r.periods[0]!, P)!;
  assert.ok(f.misfit < FIT_TOL);
  const g = (cellFactors(r.sol, 0, r.mesh, r.periods, k) as { factors: Factor[]; source: string });
  assert.equal(g.source, 'stated');
  assert.ok(Math.hypot(g.factors[0]!.re - f.re, g.factors[0]!.im - f.im) < FIT_TOL);
  assert.deepEqual((cellFactors(r.sol, 0, r.mesh, r.periods, 'off') as { factors: Factor[] }).factors, [{ re: 1, im: 0 }]);
  // without the stated wave number the factor is read from the field itself
  const bare = { ...r.sol, wave2d: undefined } as unknown as Solution;
  assert.equal((cellFactors(bare, 0, r.mesh, r.periods, 'floquet') as { source: string }).source, 'sides');
  assert.ok(misfit(r.periods[0]!, P, { re: 1, im: 0 })! > 0.1, 'a plain repeat of this field jumps');
  // a point is found in the copy whose box holds it
  const copies = cellCopies([4], [r.periods[0]!.d], [f]);
  assert.deepEqual(copies.map((c) => c.n[0]), [-1, 0, 1, 2]);
  assert.deepEqual(copiesAt([2.2e-7, 0], copies, [-1e-7, -4e-7], [1e-7, 4e-7]).map((c) => c.n[0]), [1]);
});

test('mode overlap follows a branch over the wave vector', () => {
  const n = 40, nodes = Float64Array.from({ length: n }, (_, i) => i / n), wave = (k: number, m: number) => ({ re: Float64Array.from(nodes, (x) => Math.cos((k + 2 * Math.PI * m) * x)), im: Float64Array.from(nodes, (x) => -Math.sin((k + 2 * Math.PI * m) * x)), components: 1 });
  assert.ok(Math.abs(modeOverlap(nodes, 1, wave(1, 1), [1], wave(1.4, 1), [1.4]) - 1) < 1e-12);
  assert.ok(modeOverlap(nodes, 1, wave(1, 1), [1], wave(1.4, 0), [1.4]) < 1e-12);
});

test('array dataset on a model with a periodic condition: one count per condition, without offsets', () => {
  const reg = physicsRegistry(), text = readFileSync(new URL('../../../sims/surface-wave-cell.yaml', import.meta.url), 'utf8');
  const at = (node: Record<string, unknown>) => { const d = parseStrict(text).toJS() as { results: { datasets: unknown[] } }; d.results.datasets.push({ id: 'n_arr', type: 'array', data: 'sol', ...node }); return validateSpec(d, reg).issues.filter((i) => i.severity !== 'notice').map((i) => i.code); };
  assert.deepEqual(at({ copies: [5] }), []);
  assert.deepEqual(at({ copies: [5], phase: 'floquet' }), []);
  assert.deepEqual(at({ copies: [2, 2] }), ['vector_length']);
});

test('copies of a sector turn the field with them: continuous at every border and closed around the ring', async () => {
  const N = 6, w = (2 * Math.PI) / N, p = (t: number) => q([3 * Math.cos(t), 3 * Math.sin(t)], 'm'), circle = (id: string, r: number) => ({ id, type: 'circle', settings: { center: q([0, 0], 'm'), radius: q(r, 'm') } });
  const spec = (m: number) => ({ schema: 'amp-spec/0', id: 'c', title: 'c', geometry: { dim: 3, features: [circle('out', 1), circle('in', 0.6), { id: 'ring', type: 'difference', settings: { base: 'out', tools: ['in'] } },
    { id: 'wedge', type: 'polygon', settings: { points: [q([0, 0], 'm'), p(0.2), p(0.2 + w)] } }, { id: 'part', type: 'intersection', settings: { inputs: ['ring', 'wedge'] } },
    { id: 'body', type: 'extrude', settings: { layers: [{ id: 'l', thickness: q(0.2, 'm'), nz: 1, sketch: ['part'] }] } }] },
  materials: [{ id: 'm', override: { E: q(1e11, 'Pa'), nu: 0.25, rho: q(5000, 'kg/m^3') }, select: ['dom:body'] }],
  physics: [{ id: 's', type: 'elastic', select: ['dom:body'], settings: { model: '3d' }, bcs: [{ id: 'turn', type: 'periodic', select: ['bnd:wedge.e0', 'bnd:wedge.e2'], settings: { m } }] }],
  mesh: { size: { hmax: q(0.6, 'm') } }, studies: [{ id: 'st', physics: ['s'], type: 'eigen', settings: { nModes: 3 } }] });
  const r = await solve(spec(2)), T = r.periods[0]!, X = r.mesh.nodes;
  assert.equal(r.periods.length, 1); assert.equal(T.turn!.sectors, N);
  const f = cellFactors(r.sol, 2, r.mesh, r.periods, 'floquet') as { factors: Factor[]; source: string }, P = primaryPair(r.sol, 2, r.mesh)!;
  assert.equal(f.source, 'bands'); assert.ok(Math.abs(f.factors[0]!.re - Math.cos(2 * w)) < 1e-12 && Math.abs(f.factors[0]!.im + Math.sin(2 * w)) < 1e-12);
  const side = sideFactor(T, P)!; assert.ok(side.misfit < FIT_TOL && Math.abs(side.im - f.factors[0]!.im) < 1e-6);
  const x0 = [0.7, 0.4, 0.1], C = turnedCopies(N, T.turn!, f.factors[0]!, x0), peak = Math.max(...Array.from(P.re, Math.abs));
  assert.equal(C.length, N);
  const at = (c: (typeof C)[0], n: number) => turnZ([0, 1, 2].map((k) => X[3 * n + k]! - x0[k]!), c.rot).map((x, k) => x + x0[k]! + c.off[k]!);
  const part = (c: (typeof C)[0], n: number, im: boolean) => turnZ([0, 1, 2].map((k) => { const a = P.re[3 * n + k]!, b = P.im![3 * n + k]!; return im ? c.re * b + c.im * a : c.re * a - c.im * b; }), c.rot);
  for (let i = 0; i < N; i++) { const A = C[i]!, B = C[(i + 1) % N]!;
    for (let s = 0; s < T.a.length; s++) {
      at(A, T.b[s]!).forEach((x, k) => assert.ok(Math.abs(x - at(B, T.a[s]!)[k]!) < 1e-9));
      for (const im of [false, true]) part(A, T.b[s]!, im).forEach((x, k) => assert.ok(Math.abs(x - part(B, T.a[s]!, im)[k]!) < 1e-6 * peak));
    } }
  // cuts, points and integrals on the whole ring read the same copies
  const ring = buildSpace(r.mesh, [{ type: 'array', copies: [N] }], r.periods), reg = { kind: 'space' as const, space: ring }, value = (x: number[], e: string) => evalPoint(r.sol, e, locateIn(ring, x), { step: 2 }).values[0]!;
  const p0 = [0.8 * Math.cos(0.5), 0.8 * Math.sin(0.5), 0.07], [u0, v0] = ['re', 'im'].map((i) => ['x', 'y', 'z'].map((c) => value(p0, `s.u_${i}.${c}`)));
  for (let k = 1; k < N; k++) {
    const t: [number, number] = [Math.cos(k * w), Math.sin(k * w)], a = -2 * k * w, ref = turnZ([0, 1, 2].map((c) => Math.cos(a) * u0![c]! - Math.sin(a) * v0![c]!), t);
    ['x', 'y', 'z'].forEach((c, i) => assert.ok(Math.abs(value(turnZ(p0, t), `s.u_re.${c}`) - ref[i]!) < 1e-6 * peak, `copy ${k}, ${c}`));
  }
  const one = evalMeasure(r.mesh, { kind: 'domain' }).value;
  assert.ok(Math.abs(evalMeasure(r.mesh, reg).value / (N * one) - 1) < 1e-9);
  const area = (body: typeof ring) => evalMeasure(r.mesh, planeIn(body, [0, 0, 0.1], [0, 0, 1])).value;
  assert.ok(Math.abs(area(ring) / (N * area(buildSpace(r.mesh, []))) - 1) < 1e-9);
  assert.throws(() => buildSpace(r.mesh, [{ type: 'array', copies: [N + 1] }], r.periods), /more than the 6 sectors/);
  assert.match((cellFactors(r.sol, 2, r.mesh, r.periods, [1, 0, 0]) as { error: string }).error, /does not apply/);
  (r.sol as unknown as { wave2d: { bands: { turn: { m: number } } } }).wave2d.bands.turn.m = 1;
  assert.match((cellFactors(r.sol, 2, r.mesh, r.periods, 'floquet') as { error: string }).error, /does not repeat with the azimuthal number 1/);
});
