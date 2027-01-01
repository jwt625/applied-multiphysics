// SPDX-License-Identifier: GPL-3.0-or-later
// Engine gaps found while reproducing published papers (DevLog/research/paper-pool/ENGINE-FEEDBACK.md): warnings where
// a run could be silently wrong, and small missing outputs. Dimensions and material numbers are test numbers; the
// references are closed forms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emwAxisymModule, prepareRun, runStudy, solveElectrostatics } from '../src/index.ts';
import { refuseUnusedStiffness } from '../src/elastic/index.ts';
import { unnamedWallsNote } from '../src/em-axisym/index.ts';
import { eigenCheckNote, rigidModeResiduals } from '../src/common/eigen.ts';
import { meshFromSpec } from '@amp/mesh/spec';

type Any = any;
const C0 = 299792458;
const clone = <T>(x: T): T => structuredClone(x);
const notesOf = (s: unknown): string[] => (s as { notes?: string[] }).notes ?? [];

/** Closed cylinder, radius a, height d, conducting walls; optional lower half as a second domain. */
const cavity = (a: number, d: number, o: Any = {}): Any => ({
  schema: 'amp-spec/0', id: 'cav', title: 'cavity', params: {},
  geometry: { dim: 2, axisym: true, features: o.two
    ? [{ id: 'lo', type: 'rect', settings: { size: [`${a} m`, `${d / 2} m`], center: [`${a / 2} m`, `${d / 4} m`] } }, { id: 'hi', type: 'rect', settings: { size: [`${a} m`, `${d / 2} m`], center: [`${a / 2} m`, `${(3 * d) / 4} m`] } }]
    : [{ id: 'cav', type: 'rect', settings: { size: [`${a} m`, `${d} m`], center: [`${a / 2} m`, `${d / 2} m`] } }] },
  materials: o.materials, physics: [{ id: 'rf', type: 'emw-axisym', select: o.two ? ['dom:lo', 'dom:hi'] : ['dom:cav'], settings: { azimuthal: o.m ?? [0], ...(o.settings ?? {}) },
    bcs: [{ id: 'w', type: 'pec', select: o.two ? ['bnd:lo.right', 'bnd:hi.right', 'bnd:hi.top', 'bnd:lo.bottom'] : ['bnd:cav.right', 'bnd:cav.top', 'bnd:cav.bottom'] }] }],
  mesh: { size: { hmax: `${o.h} m` } },
  studies: [{ id: 'e', type: 'eigen', physics: ['rf'], settings: { nModes: o.nModes ?? 2, shift: `${o.shift} Hz` } }],
});

/** J_m(x) from its integral over half a period (trapezoid rule, spectrally accurate). */
const besselJ = (m: number, x: number): number => { const n = 2000; let s = 0; for (let i = 0; i <= n; i++) { const t = (Math.PI * i) / n; s += (i === 0 || i === n ? 0.5 : 1) * Math.cos(m * t - x * Math.sin(t)); } return s / n; };
/** First zero of J_m, bracketed around the large-order form m + 1.8557571 m^(1/3). */
const besselZero = (m: number): number => {
  const g = m + 1.8557571 * m ** (1 / 3); let lo = g - 1, hi = g + 1.5;
  assert.ok(besselJ(m, lo) * besselJ(m, hi) < 0, 'zero not bracketed');
  for (let i = 0; i < 80; i++) { const c = (lo + hi) / 2; if (besselJ(m, lo) * besselJ(m, c) <= 0) hi = c; else lo = c; }
  return (lo + hi) / 2;
};

test('emw-axisym accepts high azimuthal orders from a spec: m = 200 against the Bessel zero', async () => {
  const m = 200, f = (C0 * besselZero(m)) / (2 * Math.PI);
  const ctx = await prepareRun({ spec: cavity(1, 0.01, { m: [m], h: 0.01, shift: f * 0.999, nModes: 1, materials: [{ id: 'v', override: { eps_r: 1, mu_r: 1 }, select: ['dom:cav'] }] }), library: null } as Any);
  const s = await emwAxisymModule.run(ctx);
  assert.ok(Math.abs(s.steps!.values[0]! / f - 1) < 1e-4, `${s.steps!.values[0]} vs ${f}`);
});

test('emw-axisym Q: uniform fill gives 1 / tan_delta; partial fill matches the frequency shift with permittivity', async () => {
  const f0 = 3e9;
  const uni = await prepareRun({ spec: cavity(0.02, 0.04, { m: [0, 1], h: 0.006, shift: f0, materials: [{ id: 'v', override: { eps_r: 3, mu_r: 1, tan_delta: 2e-3 }, select: ['dom:cav'] }] }), library: null } as Any);
  const s = await emwAxisymModule.run(uni);
  const n = s.steps!.values.length;
  for (let k = 0; k < n; k++) assert.ok(Math.abs(s.scalars[`Q_${k}`]!.value * 2e-3 - 1) < 1e-9);

  const two = (e1: number, extra: Any = {}) => cavity(0.02, 0.04, { two: true, h: 0.004, shift: f0, nModes: 1, materials: [
    { id: 'a', override: { eps_r: e1, mu_r: 1, ...extra.a }, select: ['dom:lo'] }, { id: 'b', override: { eps_r: 1, mu_r: 1, ...extra.b }, select: ['dom:hi'] }] });
  const run = async (sp: Any) => emwAxisymModule.run(await prepareRun({ spec: sp, library: null } as Any));
  const q = await run(two(3, { a: { tan_delta: 1e-3 }, b: { tan_delta: 0 } }));
  const de = 1e-3, up = (await run(two(3 * (1 + de)))).steps!.values[0]!, dn = (await run(two(3 * (1 - de)))).steps!.values[0]!;
  const share = -2 * (Math.log(up) - Math.log(dn)) / (Math.log(1 + de) - Math.log(1 - de));
  assert.ok(share > 0.05 && share < 0.999);
  assert.ok(Math.abs(q.scalars.Q_0!.value * 1e-3 * share - 1) < 1e-4, `Q ${q.scalars.Q_0!.value}, share ${share}`);
  assert.equal((await run(two(3))).scalars.Q_0, undefined);
  await assert.rejects(run(two(3, { a: { tan_delta: 1e-3 } })), /tan_delta is given on some domains but not on all/);
});

/** Library stand-in: glass with a low-frequency permittivity of 4 and an index of 1.5 (needs T when `hot`). */
const glass = (o: { hot?: boolean } = {}) => ({ getProperty: (_id: string, p: string, a: Any = {}) => {
  if (p === 'eps_r') return { value: 4 };
  if (p === 'mu_r') return { value: 1 };
  if (p === 'n') { if (o.hot && a.T === undefined) throw new Error('glass.n depends on T: pass {T} in SI (K)'); if (a.lambda > 1e-4) throw new Error('outside the table range'); return { value: 1.5 }; }
  throw new Error(`no property ${p}`);
} });

test('optical eigenmodes: n^2 is the default from 3 THz on; permittivity: low-frequency goes back, with a warning', async () => {
  const f = 2e14, a = 1e-6;
  const sp = (settings: Any = {}, override: Any = {}, shift = f) => cavity(a, 2 * a, { h: 0.4e-6, shift, settings, materials: [{ id: 'g', ref: 'materials/glass', override, select: ['dom:cav'] }] });
  const prep = (s: Any, lib: Any = glass()) => prepareRun({ spec: s, library: lib } as Any);
  const auto = await prep(sp());
  assert.equal(auto.materials.g!.eps_r, 2.25);
  assert.ok(auto.notes.some((x) => /permittivity 2\.25 = n\^2 .*default from 3 THz on; permittivity: low-frequency/.test(x)), auto.notes.join('\n'));
  // without a search frequency the axisymmetric solver has one way out, and the text names no other
  const no = sp(); delete no.studies[0].settings.shift;
  await assert.rejects(prep(no), (e: Error) => /no search frequency.*settings\.shift.*always needs one/s.test(e.message) && !/override eps_r|low-frequency in/.test(e.message));
  const base = await prep(sp({ permittivity: 'low-frequency' }));
  assert.equal(base.materials.g!.eps_r, 4);
  assert.ok(base.notes.some((x) => /low-frequency value; its refractive index at 1\.4989\d* um gives 2\.25/.test(x)), base.notes.join('\n'));
  assert.ok(!(await prep(sp({}, { eps_r: 4 }))).notes.some((x) => /low-frequency/.test(x)));
  const slow = await prep(sp({}, {}, 2.9e12), { getProperty: (id: string, p: string) => glass().getProperty(id, p) });
  assert.equal(slow.materials.g!.eps_r, 4); assert.ok(!slow.notes.some((x) => /low-frequency/.test(x)));
  assert.ok((await prep(sp({ permittivity: 'low-frequency' }), glass({ hot: true }))).notes.some((x) => /needs a material temperature T/.test(x)));
  await assert.rejects(prep(sp(), glass({ hot: true })), /uses the refractive index, and it needs .*depends on T.*or set permittivity: low-frequency/);
  assert.ok((await prep(sp({}, { n: 1.5 }, 1e10))).notes.some((x) => /ignores n/.test(x)));
  assert.equal((await prep(sp({}, { n: 1.6 }))).materials.g!.eps_r, 1.6 ** 2);
  const noIndex = { getProperty: (id: string, p: string) => { if (p === 'n') throw new Error('g has no property n'); return glass().getProperty(id, p); } };
  await assert.rejects(prep(sp(), noIndex), /needs a scalar refractive index of material 'g'.*no property n.*eps_r for it/);
  assert.equal((await prep(sp({ permittivity: 'low-frequency' }), noIndex)).materials.g!.eps_r, 4);
  assert.equal((await prep(sp({}, { eps_r: 3 }), noIndex)).materials.g!.eps_r, 3);
  const opt = await prep(sp({ permittivity: 'optical' }));
  assert.equal(opt.materials.g!.eps_r, 2.25);
  // frequencies of a filled cavity scale as 1 / n: 4 -> 2.25 raises them by 4/3
  const s1 = await emwAxisymModule.run(await prep(sp({}, { eps_r: 4 }, 1.5e14))), s2 = await emwAxisymModule.run(await prep(sp({ permittivity: 'optical' }, {}, 2e14)));
  assert.ok(Math.abs(s2.steps!.values[0]! / s1.steps!.values[0]! - 4 / 3) < 1e-8);
  await assert.rejects(prep(sp({ permittivity: 'optical' }), glass({ hot: true })), /needs a scalar refractive index of material 'g'.*depends on T/);
});

test('eigen notes: a skipped missed-mode check is stated; a residual that belongs to 0 Hz modes is explained', () => {
  const c = (reason: string): Any => ({ status: 'skipped', reason, intervals: [], attempts: 1, checkMs: 0 });
  assert.match(eigenCheckNote(c('factor 9000000 stored entries > 8000000 (auto)'))!, /^eigen: a mode may be missing from the list: .*was not made, because the model is too large for it/);
  assert.match(eigenCheckNote(c('iterative linear solver (no factor for the inertia)'))!, /direct solver/);
  assert.equal(eigenCheckNote(c('check off')), null);
  assert.equal(eigenCheckNote({ status: 'pass', intervals: [], attempts: 1, checkMs: 0 }), null);
  const r = rigidModeResiduals([0, 0, 5], [0.9, 0.4, 1e-12]);
  assert.equal(r.rigid, 2); assert.equal(r.elastic, 1e-12); assert.match(r.note!, /2 rigid-body mode\(s\) at 0 Hz are left out .*9\.0e-1/);
  assert.equal(rigidModeResiduals([3, 5], [1e-9, 1e-12]).note, null);
});

const plate = (o: Any = {}): Any => ({
  schema: 'amp-spec/0', id: 'plate', title: 'plate', params: {},
  geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['1 m', '0.5 m'], center: ['0.5 m', '0.25 m'] } }] },
  materials: [{ id: 's', override: { E: '1 GPa', nu: 0.3, rho: '1000 kg/m^3', ...o.override }, select: ['dom:p'] }],
  physics: [{ id: 'el', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' }, bcs: o.bcs ?? [] }],
  mesh: { size: { hmax: '0.25 m' } },
  studies: [{ id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 5 } }],
});

test('free plate: three 0 Hz modes, the note and detail give the residual of the other modes; loads are called out', async () => {
  const s: Any = await runStudy(await prepareRun({ spec: plate({ bcs: [{ id: 'l', type: 'pressure', select: ['bnd:p.right'], settings: { p: '1 MPa' } }] }), library: null } as Any));
  assert.equal(s.detail.rigidModes, 3);
  assert.ok(s.detail.residualElastic < 1e-8);
  assert.equal(s.stats.residual, s.detail.residualElastic);   // rigid modes apart
  assert.ok(notesOf(s).some((x) => /1 load condition\(s\) have no effect on the eigenfrequencies/.test(x)));
});

test('an override stiffness tensor is solved, and stops where the study would ignore it', async () => {
  const C = { symmetry: 'cubic', unit: 'GPa', components: { C11: 166, C12: 64, C44: 80 } };
  const ctx = await prepareRun({ spec: plate({ override: { C } }), library: null } as Any);
  const s: Any = await runStudy(ctx);   // DevLog-072: elasticity takes the tensor, and says that E and nu are not used
  assert.ok(notesOf(s).some((x) => /E and nu of the model are not used/.test(x)));
  assert.throws(() => refuseUnusedStiffness(ctx), /overrides the stiffness tensor C.*would ignore it/);   // acoustic-structure
});

test('messages: tensor where a scalar is needed; two opposite sides in one roller condition', async () => {
  const ctx: Any = await prepareRun({ spec: plate(), library: null } as Any);
  delete ctx.materials.s.E; ctx.materials.s['E.xx'] = 1e9;
  await assert.rejects(runStudy(ctx), /gives 'E' as a direction-dependent tensor/);
  const r = await prepareRun({ spec: plate({ bcs: [{ id: 'r', type: 'roller', select: ['bnd:p.left', 'bnd:p.right'] }] }), library: null } as Any);
  await assert.rejects(runStudy(r), /each need their own roller condition/);
});

test('3D box: mesh settings that have no effect are named', async () => {
  const sp = (mesh: Any): Any => ({ schema: 'amp-spec/0', id: 'b', title: 'b', params: {},
    geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { size: ['1 m', '1 m', '1 m'], center: ['0.5 m', '0.5 m', '0.5 m'] } }] },
    materials: [{ id: 's', override: { k: '1 W/(m*K)', rho: '1 kg/m^3', cp: '1 J/(kg*K)' }, select: ['dom:b'] }],
    physics: [{ id: 'h', type: 'heat', select: ['dom:b'], bcs: [] }], mesh, studies: [{ id: 'st', type: 'stationary', physics: ['h'] }] });
  const p = await prepareRun({ spec: sp({ size: { hmax: '0.5 m', hmin: '0.1 m', grading: 0.2 } }), library: null } as Any);
  assert.ok(p.notes.some((x) => /no effect on this 3D geometry: the smallest element size, the growth of the elements/.test(x)), p.notes.join('\n'));
  assert.ok(!(await prepareRun({ spec: sp({ size: { hmax: '0.5 m' } }), library: null } as Any)).notes.some((x) => /no effect/.test(x)));
});

test('missing-property notes: only where a solved physics uses the property', async () => {
  const lib = { getProperty: (_i: string, p: string) => { if (p === 'E') return { value: 1e9 }; if (p === 'nu') return { value: 0.3 }; throw new Error(`no ${p}`); } };
  const s = plate(); s.materials[0] = { id: 's', ref: 'materials/x', select: ['dom:p'] };
  const p = await prepareRun({ spec: s, library: lib } as Any);
  assert.ok(!p.notes.some((x) => /alpha/.test(x)), 'alpha without thermal expansion');
  assert.ok(p.notes.some((x) => /\.rho: no rho/.test(x)), 'rho is needed and missing');
});

test('electrostatics with the iterative solver reports its iterations and residual; parallel plates C = eps0 eps_r', async () => {
  const m = meshFromSpec({ params: {}, geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['1 m', '1 m'], center: ['0.5 m', '0.5 m'] } }] }, mesh: { size: { hmax: '0.1 m' } } } as Any, { order: 2 });
  const p = { mesh: m, epsR: new Float64Array(m.cells.domain.length).fill(2), terminals: [{ id: 'a', select: ['bnd:p.top'] }], ground: ['bnd:p.bottom'] } as Any;
  const it = await solveElectrostatics({ ...p, solver: 'amg-pcg' }), d = await solveElectrostatics(p);
  assert.ok(it.stats.iterations! > 0 && it.stats.residual! > 0 && it.stats.residual! <= 1e-10);
  assert.equal(d.stats.residual, undefined);
  assert.ok(Math.abs(it.C[0]! / (2 * 8.8541878128e-12) - 1) < 1e-8);
});

test('waveguide modes: a missing index stops the run; with n or eps_r stated it runs, and the dispersion error names the material', async () => {
  const lib = { getProperty: (_i: string, p: string, a: Any = {}) => { if (p === 'eps_r') return { value: 4 }; if (p === 'n' && a.T === undefined) throw new Error('core.n depends on T: pass {T} in SI (K)'); if (p === 'n') return { value: 2 }; throw new Error(`no ${p}`); }, get: () => ({ properties: {} }) };
  const sp = (settings: Any, override: Any = { eps_r: 4 }): Any => ({ schema: 'amp-spec/0', id: 'w', title: 'w', params: {},
    geometry: { dim: 2, features: [{ id: 'c', type: 'rect', settings: { size: ['2 um', '1 um'], center: ['0 um', '0 um'] } }] },
    materials: [{ id: 'core', ref: 'materials/x', override, select: ['dom:c'] }],
    physics: [{ id: 'm', type: 'em-modes', select: ['dom:c'], settings, bcs: [{ id: 'w', type: 'pec', select: ['bnd:c.left', 'bnd:c.right', 'bnd:c.top', 'bnd:c.bottom'] }] }],
    mesh: { size: { hmax: '0.3 um' } }, studies: [{ id: 'st', type: 'mode', physics: ['m'], settings: { nModes: 1, wavelength: '1.5 um', neffShift: 1.95 } }] });
  const s = await runStudy(await prepareRun({ spec: sp({}), library: lib } as Any));
  await assert.rejects(prepareRun({ spec: sp({}, {}), library: lib } as Any), /no refractive index of material 'core'.*depends on T/);
  // hollow-guide index of the lowest mode: n_eff^2 = 4 - (lambda / 2a)^2, a = 2 um
  assert.ok(Math.abs(s.steps!.values[0]! - Math.sqrt(4 - (1.5 / 4) ** 2)) < 1e-4);
  await assert.rejects(prepareRun({ spec: sp({ dispersion: true }), library: lib } as Any).then((c) => runStudy(c)), /no dn\/dlambda for material\(s\) core.*depends on T/);
  // a search index below the modes: the solver's own warning now reaches the notes
  const low = sp({}); low.studies[0].settings.neffShift = 1.5;
  assert.ok(notesOf(await runStudy(await prepareRun({ spec: low, library: lib } as Any))).some((x) => /may be missing/.test(x)));
});

test('a library crystal solved with E and nu is noted as isotropic', async () => {
  const s = plate(); s.materials[0] = { id: 's', ref: 'materials/silicon', select: ['dom:p'] };
  const p = await prepareRun({ spec: s, T: 300 } as Any);
  assert.ok(p.notes.some((x) => /solves it as isotropic/.test(x)), p.notes.join('\n'));
});

test('permittivity: optical refuses library gold, accepts library silica, and states a small absorption', async () => {
  const prep = (ref: string, lam: number, o: Any = {}, library?: Any) => prepareRun({ spec: cavity(1e-6, 2e-6, { h: 0.4e-6, shift: C0 / lam, settings: { permittivity: 'optical' }, materials: [{ id: 'g', ref, override: o, select: ['dom:cav'] }] }), T: 293.15, ...(library ? { library } : {}) } as Any);
  await assert.rejects(prep('materials/gold', 1e-6), /'g' absorbs at 1 um .*real, lossless permittivity.*would be wrong \(n\^2 - k\^2 = -4\d.*conducting wall, or override eps_r/);
  assert.equal((await prep('materials/gold', 1e-6, { eps_r: -40 })).materials.g!.eps_r, -40);   // stated in the model: kept
  const glassy = await prep('materials/sio2-thermal-oxide', 1.55e-6);
  assert.ok(Math.abs(glassy.materials.g!.eps_r! - 2.085) < 0.03, `${glassy.materials.g!.eps_r}`);
  assert.ok(!glassy.notes.some((x) => /absor/.test(x)), glassy.notes.join('\n'));
  // threshold k = 0.01 n: 1.5 and 0.015
  const lib = (k: number | string) => ({ getProperty: (_i: string, p: string) => { if (p === 'kappa') { if (typeof k === 'string') throw new Error(k); return { value: k }; } return { value: p === 'n' ? 1.5 : 1 }; } });
  const low = await prep('materials/x', 1e-6, {}, lib(0.0149));
  assert.equal(low.materials.g!.eps_r, 2.25);
  assert.ok(low.notes.some((x) => /small absorption \(k = 0\.0149\) is left out, it limits Q to about 50\.3/.test(x)), low.notes.join('\n'));
  await assert.rejects(prep('materials/x', 1e-6, {}, lib(0.0151)), /absorbs at 1 um/);
  assert.ok((await prep('materials/x', 1e-6, {}, lib('outside the table range'))).notes.some((x) => /absorption of material 'g' .* could not be checked/.test(x)));
});

test('emw-axisym names outer edges that silently act as magnetic walls', async () => {
  const sp = (pec: string[]): Any => { const s = cavity(0.02, 0.04, { two: true, h: 0.008, shift: 3e9, m: [0, 1], nModes: 1, materials: [{ id: 'v', override: { eps_r: 1, mu_r: 1 }, select: ['dom:lo', 'dom:hi'] }] }); s.physics[0].bcs[0].select = pec; return s; };
  const run = async (s: Any) => notesOf(await emwAxisymModule.run(await prepareRun({ spec: s, library: null } as Any))).filter((x) => /magnetic walls/.test(x));
  const all = ['bnd:lo.right', 'bnd:hi.right', 'bnd:hi.top', 'bnd:lo.bottom'];
  assert.deepEqual(await run(sp(all)), []);   // axis and inner edge are not outer walls
  const w = await run(sp(all.slice(0, 3)));
  assert.equal(w.length, 1);
  assert.match(w[0]!, /outer edge\(s\) bnd:lo\.bottom have no boundary condition/);
  // the edge between a solved and an unsolved domain is an outer wall of the solve
  const m = (await prepareRun({ spec: sp(all), library: null } as Any)).mesh, lo = m.entities.domains.findIndex((d) => d.id === 'dom:lo');
  const t = unnamedWallsNote(m, Uint8Array.from(m.cells.domain, (d) => (d === lo ? 1 : 0)), ['bnd:lo.right', 'bnd:lo.bottom'])!;
  assert.match(t, /outer edge\(s\) bnd:(lo\.top|hi\.bottom)\S* have no boundary condition/);
});
