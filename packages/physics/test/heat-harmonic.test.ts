// SPDX-License-Identifier: GPL-3.0-or-later
// Heat driven by a sine (frequency study) against closed forms: slab, half space, sphere, plane wave in a box; and
// against the time solver as a second formulation. s = sqrt(j w rho cp / k) = (1 + j) / mu. All sizes and material
// numbers are test numbers. AMP_HARMONIC_PRINT=1 prints each error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nCells, nNodes, rectTriMesh, boxMesh } from '../src/common/mesh.ts';
import { solveHeat, type HeatBc, type HeatProblem } from '../src/heat/index.ts';
import { solveHarmonic } from '../src/heat/harmonic.ts';
import { physicsRegistry, prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { validateSpec } from '@amp/spec';

type Any = any; type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const cosh = (z: C): C => [Math.cosh(z[0]) * Math.cos(z[1]), Math.sinh(z[0]) * Math.sin(z[1])], sinh = (z: C): C => [Math.sinh(z[0]) * Math.cos(z[1]), Math.cosh(z[0]) * Math.sin(z[1])];
const fill = (m: Any, v: number) => new Float64Array(nCells(m)).fill(v), ones = (m: Any) => new Uint8Array(nCells(m)).fill(1);
const say = (what: string, v: unknown): void => { if (process.env.AMP_HARMONIC_PRINT) console.log(`  ${what}: ${typeof v === 'number' ? v.toExponential(2) : v}`); };
const part = (s: Any, name: string, step = 0): Float64Array => s.fields.find((q: Any) => q.name === name && (q.step === undefined || q.step === step)).data;
/** Largest |A - exact| over the nodes, over the largest |exact|. */
const worst = (s: Any, m: Any, exact: (x: number[]) => C, step = 0): number => {
  const re = part(s, 'T_re', step), im = part(s, 'T_im', step); let e = 0, top = 0;
  for (let i = 0; i < nNodes(m); i++) { const z = exact(Array.from({ length: m.dim }, (_, d) => m.nodes[m.dim * i + d]!)); e = Math.max(e, Math.hypot(re[i]! - z[0], im[i]! - z[1])); top = Math.max(top, Math.hypot(...z)); }
  return e / top;
};

// slab 0 < x < L, driven at x = 0, insulated at x = L
const k = 2, rc = 3e6, f = 0.01, w = 2 * Math.PI * f, mu = Math.sqrt(2 * k / (rc * w)), L = 3 * mu, s1: C = [1 / mu, 1 / mu], sx = (x: number): C => [x / mu, x / mu];
const slab = (nx: number, bcs: HeatBc[], o: Partial<HeatProblem> = {}): HeatProblem => { const m = rectTriMesh({ x: [0, L], y: [0, L / 4], nx, ny: Math.max(1, Math.round(nx / 4)), order: 2 }); return { mesh: m, k: fill(m, k), rhoCp: fill(m, rc), bcs, ...o }; };
const left = ['bnd:rect.left'], phase = 0.7, rot: C = [Math.cos(phase), Math.sin(phase)];

test('slab, each way to drive it: temperature, flux, convection, source, with a phase', async () => {
  const shape = (x: number): C => cosh(sx(L - x)), sL = sinh(sx(L)), cL = cosh(sx(L)), h = 40, ks: C = [k * s1[0], k * s1[1]];
  const convective = div([h * 5, 0], [h * cL[0] + mul(ks, sL)[0], h * cL[1] + mul(ks, sL)[1]]);
  const cases: Array<[string, (nx: number) => HeatProblem, (x: number) => C]> = [
    ['temperature', (n) => slab(n, [{ type: 'temperature', select: left, T: 300, sine: { amplitude: 5, phase } }]), (x) => div(mul([5, 0], shape(x)), cL)],
    ['flux', (n) => slab(n, [{ type: 'heat-flux', select: left, q: 10, sine: { amplitude: 200, phase } }]), (x) => div(mul([200, 0], shape(x)), mul(ks, sL))],
    ['convection', (n) => slab(n, [{ type: 'convection', select: left, h, T_ext: 300, sine: { amplitude: 5, phase } }]), (x) => mul(convective, shape(x))],
    ['source', (n) => { const p = slab(n, [{ type: 'temperature', select: left, T: 300 }]); p.sources = [{ mask: ones(p.mesh), Q: 0, sine: { amplitude: 1e5, phase } }]; return p; }, (x) => { const g = div(shape(x), cL); return div([1e5 * (1 - g[0]), -1e5 * g[1]], [0, w * rc]); }],
  ];
  for (const [what, make, exact] of cases) {
    const e: number[] = [];
    for (const nx of [12, 24]) { const p = make(nx), s = await solveHarmonic(p, [f]); e.push(worst(s, p.mesh, (x) => mul(exact(x[0]!), rot))); }
    say(`slab, ${what}, 4 and 8 cells per depth`, e.map((v) => v.toExponential(1)).join(', '));
    assert.ok(e[1]! < 2e-4, `${what}: ${e}`); assert.ok(e[0]! / e[1]! > 5.5, `${what}: falls only by ${e[0]! / e[1]!}`);
  }
});

test('half space: amplitude and phase against depth, several frequencies in one run', async () => {
  const p = slab(1, []), m = rectTriMesh({ x: [0, 8 * mu], y: [0, mu / 4], nx: 48, ny: 1, order: 2 }), fs = [f, 2 * f];
  const s: Any = await solveHarmonic({ ...p, mesh: m, k: fill(m, k), rhoCp: fill(m, rc), bcs: [{ type: 'temperature', select: left, T: 300, sine: { amplitude: 10, phase: 0 } }] }, fs);
  assert.deepEqual(Array.from(s.steps.values), fs); assert.equal(s.steps.kind, 'freq');
  let eA = 0, eP = 0;
  for (const [i, q] of fs.entries()) { const d = Math.sqrt(k / (rc * Math.PI * q)); for (let v = 0; v < nNodes(m); v++) { const x = m.nodes[2 * v]! / d; if (x > 3) continue; eA = Math.max(eA, Math.abs(part(s, 'T_abs', i)[v]! / (10 * Math.exp(-x)) - 1)); eP = Math.max(eP, Math.abs(Math.atan2(part(s, 'T_im', i)[v]!, part(s, 'T_re', i)[v]!) + x)); } }
  say('half space to 3 depths: amplitude, relative', eA); say('half space to 3 depths: phase, rad', eP);
  assert.ok(eA < 1e-3 && eP < 1e-3, `${eA} ${eP}`);
  assert.ok(Math.abs(s.scalars.T_mean_max.value - 300) < 1e-9 && Math.abs(s.scalars.T_abs_max_1.value - 10) < 1e-12);
});

test('sphere, axisymmetric: sinh(s r) / r', async () => {
  const R = 2.5 * mu, spec = (n: number): Any => ({ schema: 'amp-spec/0', id: 's', title: 's', params: {}, geometry: { dim: 2, axisym: true, features: [{ id: 'ball', type: 'circle', settings: { center: ['0 m', '0 m'], radius: `${R} m` } }, { id: 'quad', type: 'rect', settings: { size: [`${2 * R} m`, `${2 * R} m`], center: [`${R} m`, `${R} m`] } }, { id: 'g', type: 'intersection', settings: { inputs: ['ball', 'quad'] } }] },
    materials: [{ id: 'm', override: { k: `${k} W/(m*K)`, rho: '3000 kg/m^3', cp: '1000 J/(kg*K)' }, select: ['dom:g'] }], physics: [{ id: 'h', type: 'heat', select: ['dom:g'], bcs: [{ id: 'T', type: 'temperature', select: ['bnd:ball.edge'], settings: { T: '300 K', amplitude: '4 K', phase: '40.107045659157625 deg' } }] }],
    mesh: { size: { hmax: `${R / n} m` } }, studies: [{ id: 'hz', type: 'frequency', physics: ['h'], settings: { values: [`${f} Hz`] } }] });
  const sR = sinh(sx(R)), e: number[] = [];
  for (const n of [5, 10]) {
    const ctx = await prepareRun({ spec: spec(n), library: null } as Any), s: Any = await runStudy(ctx);
    e.push(worst(s, ctx.mesh, (x) => { const r = Math.hypot(x[0]!, x[1]!), z = r > 1e-6 * R ? sinh(sx(r)) : ([r * s1[0], r * s1[1]] as C), g = r > 0 ? r : 1; return mul(mul([4 * R / g, 0], div(r > 0 ? z : s1, sR)), rot); }));
  }
  say('sphere, 2 and 4 cells per depth', e.map((v) => v.toExponential(1)).join(', ')); assert.ok(e[1]! < 5e-4 && e[0]! / e[1]! > 5, `${e}`);
});

test('3D box and conductivity per direction: heat waves along x and along z', async () => {
  for (const [axis, side, kz] of [[0, 'xmin', k], [2, 'zmin', 5 * k]] as const) {
    const d = Math.sqrt(2 * kz / (rc * w)), size = [d / 3, d / 3, d / 3]; size[axis] = 2 * d;
    const n = [1, 1, 1]; n[axis] = 6;
    const m = boxMesh({ x: [0, size[0]!], y: [0, size[1]!], z: [0, size[2]!], nx: n[0]!, ny: n[1]!, nz: n[2]!, cell: 'tet10' }), sel = `bnd:box.${side}`;
    const law = { cell: new Int32Array(nCells(m)), laws: [{ k: [k, k, kz].map((v) => ({ value: () => v, slope: () => 0, constant: true, label: 'k' })) }] };
    const s = await solveHarmonic({ mesh: m, k: fill(m, axis ? NaN : k), ...(axis ? { conductivity: law } : {}), mask: ones(m), rhoCp: fill(m, rc), bcs: [{ type: 'temperature', select: [sel], T: 300, sine: { amplitude: 1, phase: 0 } }] }, [f]);
    const e = worst(s, m, (x) => div(cosh([(size[axis]! - x[axis]!) / d, (size[axis]! - x[axis]!) / d]), cosh([size[axis]! / d, size[axis]! / d])));
    say(`3D, along ${'xyz'[axis]}`, e); assert.ok(e < 2e-3, `${e}`);
  }
});

test('second formulation: the time solver, started on the periodic state, stays on it for one period', async () => {
  // two materials, fixed temperature and convection with different amplitudes and phases, constant source
  const m = rectTriMesh({ x: [0, 2 * mu], y: [0, mu], nx: 8, ny: 4, order: 2 }), at = (c: number) => m.nodes[2 * m.cells.conn[6 * c]!]! + m.nodes[2 * m.cells.conn[6 * c + 1]!]! + m.nodes[2 * m.cells.conn[6 * c + 2]!]! < 3 * mu;
  const kk = Float64Array.from({ length: nCells(m) }, (_, c) => (at(c) ? k : 4 * k)), r = Float64Array.from(kk, (v) => (v === k ? rc : rc / 2)), wave = (mean: number, a: number, ph: number) => (_x: Any, t: number) => mean + a * Math.cos(w * t + ph);
  const base = { mesh: m, k: kk, rhoCp: r, Q: fill(m, 1e4) };
  const s = await solveHarmonic({ ...base, bcs: [{ type: 'temperature', select: left, T: 300, sine: { amplitude: 8, phase: 0.4 } }, { type: 'convection', select: ['bnd:rect.top'], h: 60, T_ext: 320, sine: { amplitude: 15, phase: -1.9 } }] }, [f]);
  const re = part(s, 'T_re'), im = part(s, 'T_im'), T0 = part(s, 'T_mean'), P = 1 / f, start = T0.map((v, i) => v + re[i]!);
  const run = await solveHeat({ ...base, bcs: [{ type: 'temperature', select: left, T: wave(300, 8, 0.4) }, { type: 'convection', select: ['bnd:rect.top'], h: 60, T_ext: wave(320, 15, -1.9) }], transient: { t0: 0, t1: P, dt: P / 200, T0: start, save: [P / 4, P / 2, P], method: 'crank-nicolson' } });
  [P / 4, P / 2, P].forEach((t, j) => { let e = 0; for (let i = 0; i < T0.length; i++) e = Math.max(e, Math.abs(run.fields[j]!.data[i]! - (T0[i]! + re[i]! * Math.cos(w * t) - im[i]! * Math.sin(w * t)))); say(`time solver at t / P = ${t / P}, K`, e); assert.ok(e < 5e-3, `${t}: ${e} K`); });
});

const model = (o: Any = {}): Any => ({ schema: 'amp-spec/0', id: 's', title: 's', params: {}, geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['1 cm', '1 cm'], center: ['5 mm', '5 mm'] } }] },
  materials: [{ id: 'm', override: { k: '2 W/(m*K)', rho: '3000 kg/m^3', cp: '1000 J/(kg*K)' }, select: ['dom:p'] }], physics: [{ id: 'h', type: 'heat', select: ['dom:p'], settings: { T0: '300 K', ...o.settings }, bcs: o.bcs ?? [{ id: 'T', type: 'temperature', select: ['bnd:p.left'], settings: { T: '300 K', amplitude: '4 K' } }, ...(o.more ?? [])] }],
  mesh: { size: { hmax: '2.5 mm' } }, studies: [{ id: 'hz', type: 'frequency', physics: ['h'], settings: { values: [o.f ?? '0.01 Hz'] } }, { id: 'rest', type: 'stationary', physics: ['h'] }, { id: 'tr', type: 'time', physics: ['h'], settings: { start: '0 s', stop: '1 s', dt: '0.5 s', method: 'bdf1' } }] });
const solve = async (spec: Any, studyId = 'hz'): Promise<Any> => runStudy(await prepareRun({ spec, library: null, studyId } as Any));

test('what a frequency study cannot answer stops with a sentence; the other studies say what they do with an amplitude', async () => {
  const cases: Array<[Any, RegExp, boolean]> = [
    [{ more: [{ id: 'r', type: 'surface-radiation', select: ['bnd:p.right'], settings: { emissivity: 0.5, T_amb: '300 K' } }] }, /'r' \(surface-radiation\) is not supported in a frequency study: radiation is not linear/, true],
    [{ more: [{ id: 'u', type: 'flow', select: ['dom:p'], settings: { u: ['1 mm/s', '0 m/s'] } }] }, /'u' \(flow\) is not supported/, true],
    [{ settings: { conductivityOfT: true } }, /a conductivity that depends on temperature is not supported/, true],
    [{ settings: { conductivity: [{ select: ['dom:p'], k: '2[W/(m*K)]*(300[K]/T)' }] } }, /a conductivity that depends on temperature is not supported/, false],
    [{ bcs: [{ id: 'T', type: 'temperature', select: ['bnd:p.left'], settings: { T: '300 K' } }] }, /no condition of 'h' has an amplitude/, true],
    [{ more: [{ id: 'q', type: 'heat-flux', select: ['bnd:p.right'], settings: { q: '10[W/m^2]*sin(t/1[s])' } }] }, /the flux on bnd:p\.right is an expression in the time t/, false],
  ];
  for (const [o, why, early] of cases) { const spec = model(o); if (early) assert.match(studyReadiness(spec, 'hz').reasons.join('; '), why); await assert.rejects(solve(spec), why); }
  assert.match(studyReadiness(model(), 'tr').reasons.join('; '), /'T' has an amplitude, which only a frequency study reads/); await assert.rejects(solve(model(), 'tr'), /only a frequency study reads/);
  const noRho: Any = model(); delete Object.values(noRho.materials as Record<string, Any>)[0].override.rho;
  for (const id of ['hz', 'tr']) assert.match(studyReadiness(noRho, id).reasons.join('; '), /materials.m has no rho/); assert.ok(studyReadiness(noRho, 'rest').ready);
  const rest = await solve(model(), 'rest'); assert.ok(rest.notes.some((n: string) => /^mean state: the amplitude of 'T' is read by a frequency study only/.test(n)));
  assert.ok(studyReadiness(model(), 'hz').ready); const at = (s: Any): string => validateSpec(model({ bcs: [{ id: 'T', type: 'temperature', select: ['bnd:p.left'], settings: s }] }), physicsRegistry()).issues.map((i) => i.message).join('; ');
  assert.match(at({ T: '300 K', amplitude: '4 degC' }), /temperature difference: give it in K/); assert.match(at({ T: '300 K', phase: '1 rad' }), /phase belongs to amplitude/); assert.equal(at({ T: '20 degC', amplitude: '4 K' }), '');
});

test('notes: a mesh that is too coarse for the frequency, and a body whose mean is not held', async () => {
  const c = await solve(model({ f: '10 Hz' })), g = await solve(model());
  assert.ok(c.notes.some((n: string) => /^warning: the mesh does not resolve the decay of the amplitude/.test(n)) && c.scalars.cellsPerDepth.value < 1); assert.ok(!(g.notes ?? []).some((n: string) => /^warning/.test(n)), `${g.notes}`);
  const q = await solve(model({ bcs: [{ id: 'q', type: 'heat-flux', select: ['bnd:p.left'], settings: { q: '0 W/m^2', amplitude: '100 W/m^2' } }] }));
  assert.ok(q.notes.some((n: string) => /^no mean temperature/.test(n)) && !q.fields.some((x: Any) => x.name === 'T_mean') && q.scalars.T_abs_max.value > 0);
});
