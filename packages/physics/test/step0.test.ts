// SPDX-License-Identifier: GPL-3.0-or-later
// Fixes that came before the new physics of chunk 4 (DevLog-083 section 3): each test fails on the engine before its
// fix. Dimensions and material numbers are test numbers; the references are closed forms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { physicsRegistry, prepareRun, runStudy, solveElastic, solveElasticAxisym, solveHeat, studyReadiness } from '../src/index.ts';
import { meshFromSpec } from '@amp/mesh/spec';
import { validateSpec } from '@amp/spec';
import { requireSupports } from '../src/common/determined.ts';
import { boxMesh } from '../src/common/mesh.ts';

type Any = any;
const notesOf = (s: unknown): string[] => (s as { notes?: string[] }).notes ?? [];
/** One rectangle [0, w] x [0, h] m. */
const rect = (w: number, h: number, hmax: number, o: Any = {}): Any => ({
  schema: 'amp-spec/0', id: 's', title: 's', params: o.params ?? {},
  geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: [`${w} m`, `${h} m`], center: [`${w / 2} m`, `${h / 2} m`] } }] },
  materials: [{ id: 'm', override: o.override, select: ['dom:p'] }],
  physics: o.physics, ...(o.couplings ? { couplings: o.couplings } : {}), mesh: { size: { hmax: `${hmax} m` } }, studies: o.studies,
});

test('heat: a load function of time without the time flag is not taken as constant', async () => {
  // insulated unit square, rho cp = 1, source Q = 2 t: mean temperature t^2 (bdf1 with step dt: t^2 + t dt)
  const m = meshFromSpec(rect(1, 1, 0.5) as Any, { order: 2 }), nc = m.cells.domain.length;
  const ones = () => new Float64Array(nc).fill(1);
  const run = (Q: Any) => solveHeat({ mesh: m, k: ones(), rhoCp: ones(), bcs: [], sources: [{ Q, mask: new Uint8Array(nc).fill(1) }], transient: { t0: 0, t1: 1, dt: 0.1, T0: 0, method: 'bdf1' } } as Any);
  const a = await run((_x: Any, t: number) => 2 * t), b = await run(Object.assign((_x: Any, t: number) => 2 * t, { time: true }));
  assert.ok(Math.abs(b.scalars.T_max!.value - 1.1) < 1e-9, `${b.scalars.T_max!.value}`);
  assert.equal(a.scalars.T_max!.value, b.scalars.T_max!.value);
  const conv = (h: Any) => solveHeat({ mesh: m, k: ones(), rhoCp: ones(), bcs: [{ type: 'convection', select: ['bnd:p.left'], h, T_ext: 1 }], transient: { t0: 0, t1: 0.2, dt: 0.1, T0: 0 } } as Any);
  await assert.rejects(conv((_x: Any, t: number) => t), /time-dependent convection coefficient/);
  await conv((x: Any) => 1 + x[1]);   // one argument: a function of space
});

test('mesh levels: slices through extruded layers follow the element size at every level', async () => {
  const sp = (o: Any = {}): Any => ({ schema: 'amp-spec/0', id: 'b', title: 'b', params: {},
    geometry: { dim: 3, features: [{ id: 'q', type: 'rect', settings: { size: ['1 m', '1 m'], center: ['0.5 m', '0.5 m'] } },
      { id: 'st', type: 'extrude', settings: { layers: [{ id: 'a', thickness: '1 m', sketch: ['q'], nz: 4 }, { id: 'c', thickness: '1 m', sketch: ['q'], dz: '0.5 m' }, { id: 'd', thickness: '0.1 m', sketch: ['q'], nz: 1 }] } }] },
    materials: [{ id: 's', override: { k: '1 W/(m*K)' }, select: ['dom:q.a', 'dom:q.c', 'dom:q.d'] }],
    physics: [{ id: 'h', type: 'heat', select: ['dom:q.a', 'dom:q.c', 'dom:q.d'], bcs: [{ id: 'f', type: 'temperature', select: ['bnd:st.bottom'], settings: { T: '300 K' } }] }],
    mesh: { size: { hmax: '0.5 m' } }, studies: [{ id: 'run', type: 'stationary', physics: ['h'] }], ...o });
  const planes = async (hFactor: number, more: Any = {}) => {
    const p: Any = await prepareRun({ spec: sp(), hFactor, library: null, ...more } as Any), z = new Set<number>();
    for (let i = 2; i < p.mesh.nodes.length; i += 3) z.add(Number(p.mesh.nodes[i].toFixed(6)));
    const n = (a: number, b: number) => ([...z].filter((v) => v > a + 1e-6 && v < b - 1e-6).length + 1) / 2;   // P2: two planes per slice
    return { n: [n(0, 1), n(1, 2), n(2, 2.1)], notes: p.notes as string[] };
  };
  assert.deepEqual((await planes(1)).n, [4, 2, 1]);
  const c = await planes(2);
  assert.deepEqual(c.n, [2, 1, 1]);
  assert.ok(c.notes.some((x) => /unchanged \(whole numbers\)/.test(x) && /d \(1\)/.test(x)), c.notes.join('\n'));
  assert.deepEqual((await planes(0.7)).n, [6, 3, 2]);
  assert.deepEqual((await planes(0.5)).n, [8, 4, 2]);   // nested level, as before
  assert.deepEqual((await planes(2, { scaleSlices: false })).n, [4, 2, 1]);
});

test('lossy modes: the stored fields hold both parts, and their power is powerW', async () => {
  // metal guide, right half absorbing: the phase of the field varies over the cross-section
  const sp = (kappa: number): Any => ({ schema: 'amp-spec/0', id: 'g', title: 'g', params: {},
    geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['0.5 um', '0.5 um'] } }, { id: 'b', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['1.5 um', '0.5 um'] } }] },
    materials: [{ id: 'm', override: { n: 2 }, select: ['dom:a'] }, { id: 'l', override: { n: 2, kappa }, select: ['dom:b'] }],
    physics: [{ id: 'w', type: 'em-modes', select: ['dom:a', 'dom:b'], settings: { loss: true }, bcs: [{ id: 'c', type: 'pec', select: ['bnd:a.left', 'bnd:b.right', 'bnd:a.top', 'bnd:b.top', 'bnd:a.bottom', 'bnd:b.bottom'] }] }],
    mesh: { size: { hmax: '0.1 um' } }, studies: [{ id: 'st', type: 'mode', physics: ['w'], settings: { nModes: 1, wavelength: '1.5 um', neffShift: 1.95 } }] });
  const power = async (kappa: number) => {
    const c: Any = await prepareRun({ spec: sp(kappa), library: null } as Any), s: Any = await runStudy(c), m = c.mesh, npe = m.cells.type === 'tri6' ? 6 : 3;
    const F = (n: string) => s.fields.find((f: Any) => f.name === n && f.step === 0)?.data as Float64Array | undefined;
    const [ex, ey, hx, hy] = ['Ex', 'Ey', 'Hx', 'Hy'].map((n) => F(n)!), [exi, eyi, hxi, hyi] = ['ExIm', 'EyIm', 'HxIm', 'HyIm'].map(F);
    let re = 0, im = 0;
    for (let t = 0; t < m.cells.domain.length; t++) {
      const v = [0, 1, 2].map((a) => m.cells.conn[npe * t + a]), X = v.map((i) => m.nodes[2 * i]), Y = v.map((i) => m.nodes[2 * i + 1]);
      const A = Math.abs((X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])) / 2;
      re += 0.5 * A * (ex![t]! * hy![t]! - ey![t]! * hx![t]!);
      if (exi) im += 0.5 * A * (exi[t]! * hyi![t]! - eyi![t]! * hxi![t]!);
    }
    return { re, im, W: s.scalars.powerW_0.value as number, both: !!exi };
  };
  const lossless = await power(0);
  assert.equal(lossless.both, false);
  assert.ok(Math.abs(lossless.re / lossless.W - 1) < 0.01, `${lossless.re / lossless.W}`);
  const q = await power(0.6);
  assert.ok(q.both);
  assert.ok(Math.abs(q.re / q.W - 1) > 0.03, `real parts alone ${q.re / q.W}`);
  assert.ok(Math.abs((q.re + q.im) / q.W - 1) < 0.01, `both parts ${(q.re + q.im) / q.W}, real parts only ${q.re / q.W}`);
});

test('thermal expansion from a transient: the time is a choice, and the default says which one it took', async () => {
  // insulated bar with a uniform source, T = 300 K + (Q / rho cp) t, held at both ends in x: sigma_xx = -E alpha (T - 300 K)
  const sp = (settings: Any): Any => rect(1, 0.1, 0.1, {
    override: { k: '1 W/(m*K)', rho: '1 kg/m^3', cp: '1 J/(kg*K)', E: '1 GPa', nu: 0, alpha: '1e-5 1/K' },
    physics: [{ id: 'h', type: 'heat', select: ['dom:p'], settings: { T0: '300 K' }, bcs: [{ id: 'q', type: 'heat-source', select: ['dom:p'], settings: { Q: '10 W/m^3' } }] },
      { id: 's', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' }, bcs: [{ id: 'l', type: 'displacement', select: ['bnd:p.left', 'bnd:p.right'], settings: { ux: '0 m' } }, { id: 'b', type: 'displacement', select: ['bnd:p.bottom'], settings: { uy: '0 m' } }] }],
    couplings: [{ id: 'te', type: 'thermal-expansion', from: 'h', to: 's', settings: { Tref: '300 K', ...settings } }],
    studies: [{ id: 'st', type: 'time', physics: ['h', 's'], settings: { start: '0 s', stop: '2 s', dt: '0.5 s', method: 'bdf2' } }],
  });
  const run = async (settings: Any) => { const c: Any = await prepareRun({ spec: sp(settings), library: null } as Any), s: Any = await runStudy(c); const f = s.fields.find((x: Any) => x.name === 'sxx'); return { s: f.data[0] as number, notes: notesOf(s).join('\n') }; };
  const last = await run({}), half = await run({ time: '1 s' }), between = await run({ time: '0.75 s' });
  for (const [r, dT] of [[last, 20], [half, 10], [between, 7.5]] as const) assert.ok(Math.abs(r.s / (-1e9 * 1e-5 * dT) - 1) < 1e-9, `${r.s} for ${dT} K`);
  assert.match(last.notes, /only the last temperature .*t = 2 s.*settings\.time/);
  assert.match(half.notes, /temperature at t = 1 s/);
  await assert.rejects(run({ time: '3 s' }), /outside the stored times 0 to 2 s/);
});

/** Core [0, 0.5] um, cladding to 1 um, outer part to 1.4 um, height 0.4 um, metal walls. */
const guide = (settings: Any, o: Any = {}): Any => ({ schema: 'amp-spec/0', id: 'g', title: 'g', params: {},
  geometry: { dim: 2, features: ([['a', 0.5, 0.25], ['b', 0.5, 0.75], ['c', 0.4, 1.2]] as const).map(([id, w, x]) => ({ id, type: 'rect', settings: { size: [`${w} um`, '0.4 um'], center: [`${x} um`, '0.2 um'] } })) },
  materials: [{ id: 'core', override: { n: 3 }, select: ['dom:a'] }, { id: 'clad', override: { n: 1.45, ...o.clad }, select: ['dom:b', 'dom:c'] }],
  physics: [{ id: 'w', type: 'em-modes', select: ['dom:a', 'dom:b', 'dom:c'], settings, bcs: [{ id: 'm', type: 'pec', select: ['bnd:a.top', 'bnd:b.top', 'bnd:c.top', 'bnd:a.bottom', 'bnd:b.bottom', 'bnd:c.bottom'] }] }],
  mesh: { size: { hmax: '0.08 um' } }, studies: [{ id: 'st', type: 'mode', physics: ['w'], settings: { nModes: 1, wavelength: '1.55 um' } }] });
const solveSpec = async (spec: Any, more: Any = {}): Promise<Any> => { const c = await prepareRun({ spec, library: null, ...more } as Any); return runStudy(c); };

test('absorbing layer: loss of a guided mode without absorbing materials is named as an error of the layer', async () => {
  const pml = [{ select: ['dom:c'] }];
  const s = await solveSpec(guide({ pml })), n = notesOf(s).join('\n');
  assert.ok(s.scalars.neff_0.value > 1.45);
  assert.match(n, /loss from the absorbing layer itself.*index 1\.45.*mode 0: [\d.e-]+ dB\/cm/);
  const lossy = notesOf(await solveSpec(guide({ pml, loss: true }, { clad: { kappa: 1e-4 } }))).join('\n');
  assert.match(lossy, /adds loss of its own, which this run does not measure/);
  assert.doesNotMatch(notesOf(await solveSpec(guide({}))).join('\n'), /absorbing layer/);
});

test('group index without material dispersion says so', async () => {
  const off = await solveSpec(guide({})), on = await solveSpec(guide({ dispersion: { dndlambda: { core: '-0.2 1/um', clad: '-0.01 1/um' } } }));
  assert.match(notesOf(off).join('\n'), /group index leaves out material dispersion: the index of core, clad/);
  assert.doesNotMatch(notesOf(on).join('\n'), /leaves out material dispersion/);
  assert.equal(on.scalars.neff_0.value, off.scalars.neff_0.value);
  // a model that states what it reports gets the note only with a group index among it
  const report = (expr: string) => ({ ...guide({}), results: { datasets: [{ id: 'd', type: 'solution', data: 'st' }], evaluations: [{ id: 'e', data: 'd', items: [{ id: 'x', type: 'global', expr, unit: '1' }] }] } });
  assert.doesNotMatch(notesOf(await solveSpec(report('w.neff_0'))).join('\n'), /leaves out material dispersion/);
  assert.match(notesOf(await solveSpec(report('w.ng_0'))).join('\n'), /leaves out material dispersion/);
  assert.ok(on.scalars.ng_0.value > off.scalars.ng_0.value + 0.1);
});

test('heater power: a typed power that is not the solved heat stops the run', async () => {
  // uniform heater of 0.5 um x 0.4 um with 1e15 W/m^3 = 200 W/m
  const sp = (settings: Any): Any => {
    const g = guide({}); g.materials.forEach((m: Any) => Object.assign(m.override, { k: '10 W/(m*K)', dndT: '1e-4 1/K' }));
    g.physics.unshift({ id: 'h', type: 'heat', select: ['dom:a', 'dom:b', 'dom:c'], bcs: [{ id: 'q', type: 'heat-source', select: ['dom:a'], settings: { Q: '1e15 W/m^3' } }, { id: 't', type: 'temperature', select: ['bnd:c.right'], settings: { T: '300 K' } }] });
    g.couplings = [{ id: 'to', type: 'thermo-optic', from: 'h', to: 'w', settings: { Tref: '300 K', ...settings } }]; g.studies[0].physics = ['h', 'w'];
    return g;
  };
  const ok = await solveSpec(sp({ power: '200 W/m' }));
  assert.match(notesOf(ok).join('\n'), /200 W\/m agrees with the solved heat/);
  await assert.rejects(solveSpec(sp({ power: '400 W/m' })), /settings\.power 400 W\/m, but the heat solution takes in 200 W\/m \(100\.0 %\)/);
  const g = sp({ power: '80 W/m' }); g.physics[0].bcs[0] = { id: 'q', type: 'heat-flux', select: ['bnd:a.left'], settings: { q: '2e8 W/m^2' } };   // 0.4 um wide
  assert.match(notesOf(await solveSpec(g)).join('\n'), /80 W\/m agrees/);
  const off = await solveSpec(sp({ power: '400 W/m', checkPower: false }));
  assert.match(notesOf(off).join('\n'), /takes in 200 W\/m .*goes on because checkPower is false/);
  assert.ok(Math.abs(off.scalars['w.Ppi'].value / ok.scalars['w.Ppi'].value - 2) < 1e-9);
});

test('axisymmetric vibration says that only order 0 is computed; other models do not', async () => {
  const sp = (axi: boolean): Any => { const s = rect(1, 0.2, 0.2, { override: { E: '1 GPa', nu: 0.3, rho: '1000 kg/m^3' }, physics: [{ id: 's', type: 'elastic', select: ['dom:p'], settings: { model: axi ? 'axisym' : 'plane-stress' } }], studies: [{ id: 'e', type: 'eigen', physics: ['s'], settings: { nModes: 4 } }] });
    if (axi) { s.geometry.axisym = true; } return s; };
  assert.match(notesOf(await solveSpec(sp(true))).join('\n'), /only modes without variation around the axis \(order 0\)/);
  assert.doesNotMatch(notesOf(await solveSpec(sp(false))).join('\n'), /order 0/);
});

test('line inductance: the output says that the field inside the conductors is left out', async () => {
  // coaxial line, radii 1 and 2 mm: L = mu0 / (2 pi) ln 2; a solid core adds mu0 / (8 pi) at low frequency
  const circle = (id: string, r: string) => ({ id, type: 'circle', settings: { radius: r, center: ['0 mm', '0 mm'] } });
  const s = await solveSpec({ schema: 'amp-spec/0', id: 'c', title: 'c', params: {},
    geometry: { dim: 2, features: [circle('o', '2 mm'), circle('i', '1 mm'), { id: 'd', type: 'difference', settings: { base: 'o', tools: ['i'] } }] },
    materials: [{ id: 'air', override: { eps_r: 1 }, select: ['dom:d'] }],
    physics: [{ id: 'e', type: 'electrostatics', select: ['dom:d'], bcs: [{ id: 'sig', type: 'terminal', select: ['bnd:i.edge'] }, { id: 'gnd', type: 'ground', select: ['bnd:o.edge'] }] }],
    mesh: { size: { hmax: '0.3 mm' } }, studies: [{ id: 'st', type: 'stationary', physics: ['e'] }] });
  assert.ok(Math.abs(s.scalars.L_per_m.value / (2e-7 * Math.log(2)) - 1) < 1e-3);
  assert.match(notesOf(s).join('\n'), /magnetic field inside the conductors is left out/);
});

test('a material law that no solver reads is named, and only for the physics it concerns', async () => {
  const library = { getProperty: (_: string, p: string) => { const v = ({ sigma: 10, k: 148 } as Any)[p]; if (v === undefined) throw new Error('none'); return { value: v }; }, get: () => ({ models: { mobility_low_field: {}, creep: {} } }) };
  const sp = (physics: Any): Any => { const s = rect(1, 0.5, 0.5, { physics: [physics], studies: [{ id: 'st', type: 'stationary', physics: ['x'] }] }); s.materials = [{ id: 'Si', ref: 'materials/silicon', select: ['dom:p'] }]; return s; };
  const c: Any = await prepareRun({ spec: sp({ id: 'x', type: 'currents', select: ['dom:p'], bcs: [{ id: 'g', type: 'ground', select: ['bnd:p.left'] }] }), library } as Any);
  assert.ok(c.notes.some((x: string) => /materials\.Si .*a law for the carrier mobility, which no solver uses/.test(x) && !/creep/.test(x)), c.notes.join('\n'));
  const h: Any = await prepareRun({ spec: sp({ id: 'x', type: 'heat', select: ['dom:p'], bcs: [{ id: 'g', type: 'temperature', select: ['bnd:p.left'], settings: { T: '300 K' } }] }), library } as Any);
  assert.ok(!h.notes.some((x: string) => /no solver uses/.test(x)));
});

test('stress-free strains: a list gives the stresses of the thermal strain, and terms add up, in every solid model', async () => {
  const block = (axisym: boolean, dim3: boolean): Any => {
    const g = rect(1, 0.4, 0.2, {}); g.geometry.features[0].settings.center = ['1 m', '0.2 m']; if (axisym) g.geometry.axisym = true;
    if (dim3) { g.geometry.dim = 3; g.geometry.features.push({ id: 's', type: 'extrude', settings: { layers: [{ id: 'l', thickness: '0.3 m', sketch: ['p'], nz: 1 }] } }); }
    return meshFromSpec(g, { order: 2 });
  };
  for (const model of ['plane-stress', 'plane-strain', 'axisym', '3d'] as const) {
    const m = block(model === 'axisym', model === '3d'), nn = m.nodes.length / m.dim, nc = m.cells.domain.length, bnd = m.entities.boundaries.map((b: Any) => b.id).find((x: string) => x.includes('.left'))!;
    const X = Float64Array.from({ length: nn }, (_, i) => 1 + m.nodes[m.dim * i]! * m.nodes[m.dim * i + 1]!), f = (v: number) => new Float64Array(nc).fill(v);
    const base = { mesh: m, model, E: f(2e9), nu: f(0.3), bcs: [{ type: 'fixed', select: [bnd] }] };
    const run = async (o: Any): Promise<Any> => (model === 'axisym' ? solveElasticAxisym : solveElastic)({ ...base, ...o } as Any);
    const a = await run({ thermal: { alpha: f(3e-5), T: X, Tref: 0.5 } }), b = await run({ strains: [{ coef: f(3e-5), X, ref: 0.5 }] });
    const c = await run({ thermal: { alpha: f(1e-5), T: X, Tref: 0.5 }, strains: [{ coef: f(1.2e-5), X, ref: 0.5 }, { coef: f(0.8e-5), X, ref: 0.5 }] });
    for (const s of [b, c]) for (const n of ['u', model === 'axisym' ? 'srr' : 'sxx', 'szz', 'mises']) {
      const p = a.fields.find((q: Any) => q.name === n).data, q = s.fields.find((q: Any) => q.name === n).data, max = Math.max(...p.map(Math.abs));
      assert.ok(p.every((v: number, i: number) => Math.abs(v - q[i]) <= 1e-9 * max), `${model} ${n}`);
    }
  }
});

test('thermal strain reaches a piezoelectric group instead of being left out', async () => {
  // free block, uniform rise of 10 K: u = alpha dT x, no voltage; with the thickness held (plane strain) u grows by 1 + nu
  const sp = (dim3: boolean, e: Any): Any => {
    const s = rect(1, 0.5, 0.25, { override: { k: '1 W/(m*K)', E: '1 GPa', nu: 0.3, rho: '1000 kg/m^3', alpha: '1e-5 1/K', eps_r: 5, ...e } });
    const sel = dim3 ? 'dom:p.l' : 'dom:p', side = (n: string) => `bnd:p.${n}${dim3 ? '.l' : ''}`;
    if (dim3) { s.geometry.dim = 3; s.geometry.features.push({ id: 'x', type: 'extrude', settings: { layers: [{ id: 'l', thickness: '0.5 m', sketch: ['p'], nz: 2 }] } }); s.materials[0].select = [sel]; }
    s.physics = [{ id: 'h', type: 'heat', select: [sel], bcs: [{ id: 't', type: 'temperature', select: [side('left'), side('right')], settings: { T: '310 K' } }] },
      { id: 'el', type: 'elastic', select: [sel], settings: { model: dim3 ? '3d' : 'plane-strain' }, bcs: [{ id: 'rx', type: 'roller', select: [side('left')] }, { id: 'ry', type: 'roller', select: [side('bottom')] }, ...(dim3 ? [{ id: 'rz', type: 'roller', select: ['bnd:p.l.bottom'] }] : [])] },
      { id: 'es', type: 'electrostatics', select: [sel], bcs: [{ id: 'g', type: 'ground', select: [side('left')] }] }];
    s.couplings = [{ id: 'pz', type: 'piezoelectric', from: 'el', to: 'es' }, { id: 'te', type: 'thermal-expansion', from: 'h', to: 'el', settings: { Tref: '300 K' } }];
    s.studies = [{ id: 'st', type: 'stationary', physics: ['h', 'el', 'es'] }];
    return s;
  };
  for (const [dim3, k] of [[false, 1.3], [true, 1]] as const) {
    const c: Any = await prepareRun({ spec: sp(dim3, {}), library: null } as Any), s: Any = await runStudy(c), u = s.fields.find((f: Any) => f.name === 'u').data, d = c.mesh.dim;
    for (let i = 0; i < c.mesh.nodes.length / d; i++) assert.ok(Math.abs(u[d * i] - k * 1e-4 * c.mesh.nodes[d * i]) < 1e-13, `${d}D ${u[d * i]}`);
  }
});

test('planned types and settings are valid in a model and stop its runs with a sentence', async () => {
  const st = (o: Any = {}): Any => [{ id: 'st', type: 'stationary', physics: ['x'], ...o }];
  const cases: Array<[Any, RegExp]> = [
    [{ physics: [{ id: 'x', type: 'moisture', select: ['dom:p'], settings: { w0: 0 }, bcs: [{ id: 'b', type: 'saturation', select: ['bnd:p.left'], settings: { w: 1 } }] }], override: { D_moisture: '1e-12 m^2/s', C_sat: '5 kg/m^3', beta_moisture: '1e-4 m^3/kg' }, studies: st() }, /physics type 'moisture' \('x'\) is planned; no solver reads it yet/],
    [{ physics: [{ id: 'x', type: 'semiconductor', select: ['dom:p'], settings: { doping: [{ select: ['dom:p'], type: 'donor', N: '1e23 1/m^3' }], mobility: { kind: 'low-field' } }, bcs: [{ id: 'b', type: 'contact', select: ['bnd:p.left'], settings: { V: '0 V' } }] }], override: { eps_r: 11.7 }, studies: st() }, /physics type 'semiconductor'/],
    [{ physics: [{ id: 'x', type: 'magnetostatics', select: ['dom:p'], settings: { model: 'planar' } }], override: { mu_r: 1 }, studies: st() }, /planar form of magnetostatics/],
    [{ physics: [{ id: 'x', type: 'heat', select: ['dom:p'], settings: { conductivityOfT: true }, bcs: [{ id: 'b', type: 'temperature', select: ['bnd:p.left'], settings: { T: '300 K' } }] }], override: { k: '1 W/(m*K)' }, studies: st() }, /conductivityOfT/],
    [{ physics: [{ id: 'x', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' } }], override: { E: '1 GPa', nu: 0.3, rho: '1 kg/m^3' }, studies: st({ type: 'eigen', settings: { nModes: 1, complex: true } }) }, /complex eigenvalue search/],
  ];
  for (const [o, re] of cases) { const spec = rect(1, 1, 1, o), rd = studyReadiness(spec, 'st'); assert.ok(rd.reasons.some((x) => re.test(x)), rd.reasons.join('; ')); assert.equal(validateSpec(spec, physicsRegistry()).ok, true, String(re)); }
  assert.throws(() => meshFromSpec({ ...rect(1, 1, 1), mesh: { size: { hmax: '1 m', hmaxZ: '1 m' } } } as Any, { order: 1 }), /hmaxZ is planned/);
});

test('a material can name alternative values of its library file; an unknown name stops the run', async () => {
  const sp = (alternative?: Any): Any => { const s = rect(1, 1, 1); s.materials = [{ id: 'm', ref: 'materials/copper', ...(alternative ? { alternative } : {}), select: ['dom:p'] }];
    s.physics = [{ id: 'x', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' } }]; s.studies = [{ id: 'st', type: 'eigen', physics: ['x'], settings: { nModes: 1 } }]; return s; };
  const rho = async (a?: Any) => { const c: Any = await prepareRun({ spec: sp(a) } as Any); return { rho: c.materials.m.rho, E: c.materials.m.E, notes: c.notes.filter((n: string) => /alternative/.test(n)) }; };
  const d = await rho(), a = await rho('lange1956'), b = await rho({ rho: 'lange1956' });
  assert.ok(Math.abs(a.rho - 8920) < 1e-9 && a.rho !== d.rho && a.E === d.E, `${d.rho} ${a.rho}`);
  assert.equal(b.rho, a.rho);
  assert.equal(d.notes.length, 0); assert.ok(a.notes.length === 1 && /source/.test(a.notes[0]), a.notes.join());
  await assert.rejects(rho('lange1965'), /no alternative 'lange1965' \(have .*lange1956/);
  await assert.rejects(rho({ E: 'lange1956' }), /no alternative 'lange1956' for E/);
  const bad = rect(1, 1, 1); bad.materials[0] = { id: 'm', alternative: 'x', override: { E: '1 Pa' }, select: ['dom:p'] };
  assert.ok(validateSpec(bad, physicsRegistry()).issues.some((q: Any) => /needs ref/.test(q.message)));
});

test('memory of a direct solve is estimated before the factor, within a factor of 2, with the iterative solver as a hint', async () => {
  // heated block, 3D; run alone in a child process so that the peak is its own
  const code = `
    const { prepareRun, runStudy } = await import(${JSON.stringify(new URL('../src/index.ts', import.meta.url).href)});
    const { withMemoryEstimate } = await import(${JSON.stringify(new URL('../src/common/memory.ts', import.meta.url).href)});
    const spec = { schema: 'amp-spec/0', id: 'b', title: 'b', params: {}, geometry: { dim: 3, features: [{ id: 'q', type: 'rect', settings: { size: ['1 m', '1 m'], center: ['0.5 m', '0.5 m'] } }, { id: 'e', type: 'extrude', settings: { layers: [{ id: 'a', thickness: '1 m', sketch: ['q'], nz: 16 }] } }] },
      materials: [{ id: 'm', override: { k: '1 W/(m*K)' }, select: ['dom:q.a'] }], physics: [{ id: 'h', type: 'heat', select: ['dom:q.a'], bcs: [{ id: 't', type: 'temperature', select: ['bnd:e.bottom'], settings: { T: '300 K' } }] }],
      mesh: { size: { hmax: '0.08 m' } }, studies: [{ id: 's', type: 'stationary', physics: ['h'] }] };
    const ctx = await prepareRun({ spec, library: null }); let told = 0;
    const sol = await withMemoryEstimate({ hint: 'amg-pcg', from: 1, tell: () => told++ }, () => runStudy(ctx));
    const peak = process.resourceUsage().maxRSS / 1e6 * 1.024;
    spec.mesh.size.hmax = '0.5 m'; spec.geometry.features[1].settings.layers[0].nz = 2;
    console.log(JSON.stringify({ note: sol.notes.find((x) => x.startsWith('memory:')), told, plain: (await runStudy(await prepareRun({ spec, library: null }))).notes?.some((x) => x.startsWith('memory:')) ?? false, peak }));`;
  const o = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', code], { encoding: 'utf8' })) as { note: string; told: number; plain: boolean; peak: number };
  const gb = Number(/about ([\d.]+) GB/.exec(o.note)![1]);
  assert.ok(o.told >= 1 && !o.plain && /solver: amg-pcg/.test(o.note), o.note);
  assert.ok(gb > o.peak / 2 && gb < 2 * o.peak, `estimate ${gb} GB, peak ${o.peak} GB`);
});

test('undetermined stationary problems are refused, body by body; determined and transient ones are not', async () => {
  const D = ['dom:p', 'dom:q'], sides = ['left', 'right', 'top', 'bottom'].map((s) => `bnd:p.${s}`), b = (id: string, type: string, select: string[], settings?: Any): Any => ({ id, type, select, ...(settings ? { settings } : {}) });
  const sp = (type: string, bcs: Any[], o: Any = {}): Any => {
    const s = rect(1, 1, 0.25, { physics: [{ id: 'a', type, select: o.two ? D : ['dom:p'], ...(o.settings ? { settings: o.settings } : {}), bcs }], studies: o.studies ?? [{ id: 'run', type: 'stationary', physics: ['a'] }],
      override: { k: '1 W/(m*K)', rho: '1 kg/m^3', cp: '1 J/(kg*K)', E: '1 GPa', nu: 0.3, eps_r: 1, mu_r: 1, sigma: '1 S/m' } });
    if (o.two) { s.geometry.features.push({ id: 'q', type: 'rect', settings: { size: ['1 m', '1 m'], center: ['3 m', '0.5 m'] } }); s.materials[0].select = D; }
    if (o.at) { s.geometry.axisym = true; s.geometry.features[0].settings.center = [`${o.at} m`, '0.5 m']; }
    return s;
  };
  const run = async (s: Any) => runStudy(await prepareRun({ spec: s, library: null } as Any)) as Promise<Any>;
  const Q = b('s', 'heat-source', ['dom:p'], { Q: '1 W/m^3' }), load = b('l', 'pressure', ['bnd:p.right'], { p: '1 Pa' }), plane = { settings: { model: 'plane-strain' } };
  // heat
  for (const more of [[], [b('i', 'insulation', sides)], [b('f', 'heat-flux', ['bnd:p.left'], { q: '1 W/m^2' })], [b('c', 'convection', ['bnd:p.left'], { h: '0 W/(m^2*K)', T_ext: '300 K' })]])
    await assert.rejects(run(sp('heat', [Q, ...more])), /heat: nothing fixes the temperature: no temperature, convection or surface-radiation/);
  await assert.rejects(run(sp('heat', [Q, b('t', 'temperature', ['bnd:q.left'], { T: '300 K' })], { two: true })), /nothing fixes the temperature in the body of dom:p:/);
  // uniform source, held on the left: T = 300 + x - x^2/2, at the far side 300.5
  assert.ok(Math.abs((await run(sp('heat', [Q, b('t', 'temperature', ['bnd:p.left'], { T: '300 K' })]))).scalars.T_max.value - 300.5) < 1e-9);
  await run(sp('heat', [Q, b('c', 'convection', ['bnd:p.left'], { h: '1 W/(m^2*K)', T_ext: '300 K' })]));
  await run(sp('heat', [Q, b('r', 'surface-radiation', ['bnd:p.left'], { emissivity: 0.5, T_amb: '300 K' })]));
  // insulated and heated for 1 s with rho cp = 1: 301 K
  const warm = await run(sp('heat', [Q], { settings: { T0: '300 K' }, studies: [{ id: 'run', type: 'time', physics: ['a'], settings: { start: '0 s', stop: '1 s', dt: '0.5 s', method: 'bdf1' } }] }));
  assert.ok(Math.abs(warm.scalars.T_max.value - 301) < 1e-9, String(warm.scalars.T_max.value));
  // solids: nothing held, one roller (slides), a free second body; two rollers and eigenmodes of a free body are fine
  await assert.rejects(run(sp('elastic', [load], plane)), /elastic: the solid can still move as a rigid body \(nothing holds it\)/);
  await assert.rejects(run(sp('elastic', [load, b('r', 'roller', ['bnd:p.left'])], plane)), /1 of 3 rigid motions/);
  await assert.rejects(run(sp('elastic', [load, b('f', 'fixed', ['bnd:q.left'])], { ...plane, two: true })), /in the body of dom:p can still move/);
  await assert.rejects(run(sp('elastic', [load], { settings: { model: 'axisym' }, at: 0.5 })), /nothing holds it along the axis/);
  await run(sp('elastic', [load, b('r', 'roller', ['bnd:p.left']), b('u', 'roller', ['bnd:p.bottom'])], plane));
  await run(sp('elastic', [], { ...plane, studies: [{ id: 'run', type: 'eigen', physics: ['a'], settings: { nModes: 4 } }] }));
  // potentials
  const v = b('v', 'terminal', ['bnd:p.left']), g = b('g', 'ground', ['bnd:p.right']);
  await assert.rejects(run(sp('electrostatics', [v])), /terminal 'v' is the only electrode/);
  await assert.rejects(run(sp('electrostatics', [v, g], { two: true })), /electrostatics: nothing fixes the potential in the body of dom:q/);
  await run(sp('electrostatics', [v, g]));
  await assert.rejects(run(sp('currents', [b('v', 'potential', ['bnd:p.left'], { V: '1 V' }), g], { two: true })), /currents: nothing fixes the potential in the body of dom:q/);
  // a terminal with a given current floats: it does not hold its body
  const cur = b('i', 'terminal', ['bnd:p.right'], { I: '1 A' }), sheet = { settings: { thickness: '1 m' } }, volt = b('v', 'terminal', ['bnd:p.left'], { V: '1 V' });
  await run(sp('currents', [volt, cur], sheet));
  await assert.rejects(run(sp('currents', [volt, b('i', 'terminal', ['bnd:q.right'], { I: '1 A' })], { ...sheet, two: true })), /currents: nothing fixes the potential in the body of dom:q/);
  // the same terminal on both bodies ties the second to the first
  await run(sp('currents', [volt, b('i', 'terminal', ['bnd:p.right', 'bnd:q.right'], { I: '1 A' })], { ...sheet, two: true }));
  const coil = b('c', 'coil-current', ['dom:p'], { turns: 1, current: '1 A' });
  await assert.rejects(run(sp('magnetostatics', [coil], { at: 1.5 })), /neither reaches the axis nor has a magnetic-insulation/);
  await run(sp('magnetostatics', [coil, b('ins', 'magnetic-insulation', sides)], { at: 1.5 }));
});

test('rigid motions: supports are counted in 3D and per body', () => {
  // unit cube of 8 nodes as one hexahedron; components given at chosen corners
  const corner = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const m: Any = { dim: 3, nodes: Float64Array.from(corner.flat()), cells: { type: 'hex8', conn: Int32Array.from([0, 1, 2, 3, 4, 5, 6, 7]), domain: Int32Array.of(0) }, entities: { domains: [{ id: 'dom:c' }] } };
  const check = (given: Array<[number, number]>) => { const f = new Uint8Array(24); for (const [v, d] of given) f[3 * v + d] = 1; requireSupports(m, [1], f, 't'); };
  check([[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [3, 2]]);                                                         // 3-2-1 support
  assert.throws(() => check([[0, 0], [0, 1], [0, 2], [1, 1], [1, 2]]), /1 of 6 rigid motions/);                    // hinge about the x edge
  assert.throws(() => check([0, 1, 2, 3].map((v) => [v, 2] as [number, number])), /3 of 6 rigid motions/);         // roller below
  assert.throws(() => check([[0, 0], [0, 1], [0, 2]]), /3 of 6/);                                                  // one point
});

test('solid parts that touch only at a point or an edge are refused, parts joined over a side are not', () => {
  // cube of tetrahedra, z = 0 fixed, parts of it left out
  const m = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 4, ny: 4, nz: 4, cell: 'tet10' }), nn = m.nodes.length / 3, f = new Uint8Array(3 * nn);
  for (let v = 0; v < nn; v++) if (m.nodes[3 * v + 2] === 0) f.fill(1, 3 * v, 3 * v + 3);
  const keep = (use: (x: number, y: number, z: number) => boolean) => Uint8Array.from({ length: m.cells.conn.length / 10 }, (_, c) => {
    const g = [0, 1, 2].map((d) => [0, 1, 2, 3].reduce((s, a) => s + m.nodes[3 * m.cells.conn[10 * c + a]! + d]! / 4, 0)); return use(g[0]!, g[1]!, g[2]!) ? 1 : 0; });
  const check = (use: (x: number, y: number, z: number) => boolean) => requireSupports(m, keep(use), f, 't');
  assert.throws(() => check((x, y, z) => (x < 0.5 && y < 0.5 && z < 0.5) || (x > 0.5 && y > 0.5 && z > 0.5)), /2 parts of the solid touch only at a point or along an edge/);
  assert.throws(() => check((x, _y, z) => (x < 0.5) === (z < 0.5)), /2 parts of the solid touch only/);
  check((x, _y, z) => x < 0.5 || z > 0.5);
  // the upper part held on its own: fine
  for (let v = 0; v < nn; v++) if (m.nodes[3 * v + 2] === 1) f.fill(1, 3 * v, 3 * v + 3);
  check((x, _y, z) => (x < 0.5) === (z < 0.5));
});

test('library Pockels coefficients are not used outside the wavelength they are stated for', async () => {
  const sp = (lambda: string, ln: Any = {}): Any => { const s = rect(2e-6, 1e-6, 0.5e-6, { studies: [{ id: 'st', type: 'mode', physics: ['e', 'w'], settings: { nModes: 1, wavelength: lambda } }],
    physics: [{ id: 'e', type: 'electrostatics', select: ['dom:p'], bcs: [{ id: 't', type: 'terminal', select: ['bnd:p.left'] }, { id: 'g', type: 'ground', select: ['bnd:p.right'] }] },
      { id: 'w', type: 'em-modes', select: ['dom:p'], bcs: [{ id: 'c', type: 'pec', select: ['bnd:p.left', 'bnd:p.right', 'bnd:p.top', 'bnd:p.bottom'] }] }],
    couplings: [{ id: 'eo', type: 'electro-optic', from: 'e', to: 'w', settings: { armB: 'none', crystals: [{ material: 'm', cut: 'x', propagation: 'y' }] } }] });
    s.materials = [{ id: 'm', ref: 'materials/linbo3-congruent', ...ln, select: ['dom:p'] }]; return s; };
  const r33 = async (lambda: string, ln?: Any, o: Any = {}) => { const c: Any = await prepareRun({ spec: sp(lambda, ln), ...o } as Any); return { v: Number((c.materials.m['r_eo.r33'] * 1e12).toFixed(6)), notes: c.notes.filter((n: string) => /r_eo.*(stated|hold) for/.test(n)) as string[] }; };
  assert.deepEqual(await r33('1550 nm'), { v: 28, notes: [] });
  assert.deepEqual(await r33('632.8 nm', { alternative: { r_eo: 'clamped_633nm' } }), { v: 30.8, notes: [] });
  // between and beyond the two sets: stop, with the sets the file has
  for (const l of ['633 nm', '1310 nm', '1957 nm']) await assert.rejects(r33(l), /hold for 1480 to 1580 nm, and the light has .*No value is interpolated.*clamped_633nm \(633 nm\)/);
  // a set that the model names is used there, and the run says so
  const c = await r33('738 nm', { alternative: { r_eo: 'clamped_633nm' } });
  assert.equal(c.v, 30.8); assert.match(c.notes[0]!, /'clamped_633nm' are stated for 633 nm and are used as they are at 738 nm/);
  // values typed into the model are the author's own; old frozen setups get a note instead of a stop
  assert.deepEqual(await r33('1957 nm', { override: { r_eo: { symmetry: 'trigonal-3m', unit: 'pm/V', components: { r13: 1, r22: 1, r33: 27.5, r51: 1 } } } }), { v: 27.5, notes: [] });
  const old = await r33('1957 nm', {}, { pockelsOutsideRange: 'note' });
  assert.equal(old.v, 28); assert.equal(old.notes.length, 1);
});
