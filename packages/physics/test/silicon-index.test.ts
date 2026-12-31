// SPDX-License-Identifier: GPL-3.0-or-later
// Silicon index over temperature in the optical solvers (DevLog-083): Frey 2006 up to 300 K, above it continued with the
// dispersion formula of Li 1980 up to 750 K; one function for a plain model and for the thermo-optic coupling. An index
// that the library holds but cannot give stops the run; the low-frequency permittivity never takes its place.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultLibrary } from '@amp/materials/node';
import { prepareRun, runStudy } from '../src/index.ts';

const lib = defaultLibrary();
const q = (value: number | number[], unit: string) => ({ value, unit });
const nSi = (T: number, um = 1.55) => lib.getProperty('silicon', 'n', { lambda: um * 1e-6, T }).value as number;

/** Silicon strip in a constant-index cladding. `hot`: [left, right] wall temperature with the thermo-optic coupling, Tref 293 K. */
function strip(o: { T?: number; hot?: [number, number]; um?: number; type?: string }): Record<string, unknown> {
  const all = ['dom:core', 'dom:clad'], k = q(1, 'W/(m*K)');
  const walls = ['bnd:win.left', 'bnd:win.right', 'bnd:win.top', 'bnd:win.bottom'];
  const wave = o.type === 'emw-2d'
    ? { id: 'w', type: 'emw-2d', select: all, settings: { polarization: 'TM' }, bcs: [{ id: 'walls', type: 'pec', select: walls }] }
    : { id: 'w', type: 'em-modes', select: all, settings: { order: 2 }, bcs: [{ id: 'walls', type: 'pec', select: walls }] };
  const heat = { id: 'ht', type: 'heat', select: all, bcs: (o.hot ?? []).map((T, i) => ({ id: `T${i}`, type: 'temperature', select: [i ? 'bnd:win.right' : 'bnd:win.left'], settings: { T: q(T, 'K') } })) };
  return {
    schema: 'amp-spec/0', id: 'si-index', title: 'silicon strip',
    geometry: { dim: 2, features: [
      { id: 'core', type: 'rect', settings: { size: q([0.5, 0.22], 'um'), center: q([0, 0], 'um') } },
      { id: 'win', type: 'rect', settings: { size: q([2, 1.6], 'um'), center: q([0, 0], 'um') } },
      { id: 'clad', type: 'difference', settings: { base: 'win', tools: ['core'], keepTools: true } },
    ] },
    materials: [
      { id: 'si', ref: 'materials/silicon', ...(o.T !== undefined ? { T: q(o.T, 'K') } : {}), ...(o.hot ? { override: { k } } : {}), select: ['dom:core'] },
      { id: 'ox', override: { n: q(1.444, '1'), dndT: q(0, '1/K'), k }, select: ['dom:clad'] },
    ],
    physics: o.hot ? [heat, wave] : [wave],
    ...(o.hot ? { couplings: [{ id: 'to', type: 'thermo-optic', from: 'ht', to: 'w', settings: { Tref: q(293, 'K') } }] } : {}),
    mesh: { size: { hmax: q(0.2, 'um') }, refine: [{ select: ['dom:core'], h: q(0.08, 'um') }] },
    studies: [o.type === 'emw-2d'
      ? { id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: [q(o.um ?? 1.55, 'um')] } }
      : { id: 's', type: 'mode', physics: o.hot ? ['ht', 'w'] : ['w'], settings: { wavelength: q(o.um ?? 1.55, 'um'), nModes: 1 } }],
  };
}
const prep = (o: Parameters<typeof strip>[0], T?: number) => prepareRun(strip(o), { library: lib, physicsId: 'w', ...(T !== undefined ? { T } : {}) });
const neff = async (o: Parameters<typeof strip>[0]) => (await runStudy(await prep(o)) as any).scalars.neff_0.value as number;

test('plain model: 27 degC and 320 K take the continued index with a warning, 293 K without one', async () => {
  for (const T of [300.15, 320]) {
    const p = await prep({ T });
    assert.equal(p.materials.si!.n, nSi(T));
    assert.ok(p.notes.some((n) => n.startsWith('warning:') && n.includes('combined from two sources')), p.notes.join('\n'));
  }
  const cold = await prep({ T: 293 });
  assert.ok(!cold.notes.some((n) => n.startsWith('warning:') || n.includes('carriers')), cold.notes.join('\n'));
  const a = await neff({ T: 300 }), b = await neff({ T: 300.15 });
  assert.ok(b > a && b - a < 5e-5, `${a} ${b}`);
});

test('an index that cannot be read stops the run: no temperature, above 750 K, outside the wavelength range', async () => {
  for (const type of ['em-modes', 'emw-2d']) {
    await assert.rejects(prep({ type }), /w: no refractive index of material 'si'.*1\.55 um.*Give the material a temperature/s);
    await assert.rejects(prep({ type, T: 760 }), /material 'si'.*760 K.*\[100, 750\] K/s);
    await assert.rejects(prep({ type, T: 350, um: 1.15 }), /material 'si'.*1\.15 um.*\[1\.2, 5\.6\] um/s);
  }
  // a run temperature serves as well, and an eps_r or n stated in the model is used as given
  assert.equal((await prepareRun(strip({}), { library: lib, physicsId: 'w', T: 320 })).materials.si!.n, nSi(320));
  const s = strip({}) as any;
  s.materials[0].override = { eps_r: q(12, '1') };
  assert.equal((await prepareRun(s, { library: lib, physicsId: 'w' })).materials.si!.eps_r, 12);
});

test('thermo-optic coupling: same index as a plain model at the same temperature, no jump at 300 K', async () => {
  for (const T of [297, 350, 500]) {
    const c = await neff({ hot: [T, T] }), p = await neff({ T });
    assert.ok(Math.abs(c - p) < 1e-9, `${T} K: coupled ${c}, plain ${p}`);
  }
  // a field that crosses 300 K inside the core: between the uniform ends, smooth over the crossing
  const at = async (T: number) => neff({ hot: [T - 5, T + 5] });
  const v = [await at(299), await at(300), await at(301)];
  const d1 = v[1]! - v[0]!, d2 = v[2]! - v[1]!;
  assert.ok(d1 > 0 && Math.abs(d2 / d1 - 1) < 0.05, `steps ${d1} ${d2}`);
  await assert.rejects(neff({ hot: [760, 760] }), /thermo-optic: index of material 'si'.*750/s);
});

test('thermo-optic coupling: a slope stated in the model stays linear', async () => {
  const s = strip({ hot: [343, 343] }) as any;
  s.materials[0].override.dndT = q(1.8e-4, '1/K');
  s.materials[0].T = q(293, 'K');
  const p = await prepareRun(s, { library: lib, physicsId: 'w' });
  assert.equal((p as any).indexAtT, undefined);
  const c = (await runStudy(p) as any).scalars.neff_0.value as number;
  const ref = strip({}) as any;
  ref.materials[0].override = { n: q(nSi(293) + 1.8e-4 * 50, '1') };
  const r = (await runStudy(await prepareRun(ref, { library: lib, physicsId: 'w' })) as any).scalars.neff_0.value as number;
  assert.ok(Math.abs(c - r) < 1e-9, `${c} ${r}`);
});

// ---- eigen, several wavelengths, 3D cavity, dispersion, index not available (audit of 2026-12-26)

const THz = (v: number) => q(v, 'THz');
/** Closed box filled with one material, 2D (emw-2d) or 3D (emw), eigen study. */
function box(dim: 2 | 3, mat: Record<string, unknown>, shift?: Record<string, unknown>): any {
  const size = dim === 2 ? q([1, 0.8], 'um') : q([1, 0.8, 0.6], 'um');
  return {
    schema: 'amp-spec/0', id: 'box', title: 'filled box',
    geometry: { dim, features: [{ id: 'b', type: dim === 2 ? 'rect' : 'box', settings: { size, center: q(dim === 2 ? [0, 0] : [0, 0, 0], 'um') } }] },
    materials: [{ id: 'm', ...mat, select: ['dom:b'] }],
    physics: [{ id: 'w', type: dim === 2 ? 'emw-2d' : 'emw', select: ['dom:b'], ...(dim === 2 ? { settings: { polarization: 'TM' } } : {}),
      bcs: dim === 2 ? [{ id: 'walls', type: 'pec', select: ['bnd:b.left', 'bnd:b.right', 'bnd:b.top', 'bnd:b.bottom'] }] : [{ id: 'walls', type: 'pec', select: ['bnd:b.xmin', 'bnd:b.xmax', 'bnd:b.ymin', 'bnd:b.ymax', 'bnd:b.zmin', 'bnd:b.zmax'] }] }],
    mesh: { size: { hmax: q(0.2, 'um') } },
    studies: [{ id: 's', type: 'eigen', physics: ['w'], settings: { nModes: 1, ...(shift ? { shift } : {}) } }],
  };
}
const si = (T?: number) => ({ ref: 'materials/silicon', ...(T !== undefined ? { T: q(T, 'K') } : {}) });
const f0 = async (s: any) => (await runStudy(await prepareRun(s, { library: lib })) as any).scalars.f_0.value as number;
const silica = (Tc = 20) => ({ ref: 'materials/fused-silica', T: q(Tc + 273.15, 'K') });

test('emw-2d eigen study: the index at the search frequency, as in the 3D solver; without one the run stops', async () => {
  const at = 299792458 / 193.4e12;
  for (const [mat, n] of [[si(320), nSi(320, at * 1e6)], [silica(), lib.getProperty('fused-silica', 'n', { lambda: at, T: 293.15 }).value as number]] as const) {
    const a = await f0(box(2, mat, THz(193.4))), b = await f0(box(2, { override: { n: q(n, '1') } }, THz(193.4)));
    assert.ok(Math.abs(a / b - 1) < 1e-9, `${JSON.stringify(mat)} ${a} ${b}`);
    await assert.rejects(prepareRun(box(2, mat), { library: lib }), /w: no wavelength for the library material 'm'.*settings\.shift.*n or eps_r/s);
  }
  await assert.rejects(prepareRun(box(2, si(), THz(193.4)), { library: lib }), /Give the material a temperature \(T\)/);
  // at a microwave search frequency the permittivity stays, and a stated value needs no search frequency
  const mw = await prepareRun(box(2, si(300), q(10, 'GHz')), { library: lib });
  assert.equal(mw.materials.m!.eps_r, lib.getProperty('silicon', 'eps_r', { T: 300 }).value);
  assert.equal(mw.materials.m!.n, undefined);
  for (const o of [{ n: q(2, '1') }, { eps_r: q(4, '1') }]) assert.ok(await f0(box(2, { ref: 'materials/silicon', override: o })) > 0);
});

test('missing temperature: several wavelengths in 2D and the 3D eigen solver say what to give', async () => {
  const s = strip({ type: 'emw-2d' }) as any;
  s.studies[0].settings.wavelengths = [q(1.5, 'um'), q(1.55, 'um')];
  await assert.rejects(prepareRun(s, { library: lib }).then((p) => runStudy(p)), /material 'si'.*1\.5 um.*Give the material a temperature \(T\)/s);
  await assert.rejects(prepareRun(box(3, si(), THz(193.4)), { library: lib }), /material 'm'.*Give the material a temperature \(T\)/s);
});

test('3D eigen solver: warning above 300 K that the index joins two sources', async () => {
  const w = async (T: number) => (await prepareRun(box(3, si(T), THz(193.4)), { library: lib })).notes.filter((n) => n.startsWith('warning:') && n.includes('combined from two sources'));
  assert.equal((await w(320)).length, 1);
  assert.equal((await w(295)).length, 0);
});

test('thermo-optic coupling with material dispersion: index and slope at Tref, with and without a material temperature', async () => {
  const run = async (T?: number) => {
    const s = strip({ hot: [293, 293], ...(T !== undefined ? { T } : {}) }) as any;
    s.physics[1].settings.dispersion = { dndlambda: { ox: q(0, '1/m') } };
    const p = await prepareRun(s, { library: lib, physicsId: 'w' });
    return { p, ng: (await runStudy(p) as any).scalars.ng_0.value as number };
  };
  const plain = strip({ T: 293 }) as any;
  plain.physics[0].settings.dispersion = { dndlambda: { ox: q(0, '1/m') } };
  const ref = (await runStudy(await prepareRun(plain, { library: lib, physicsId: 'w' })) as any).scalars.ng_0.value as number;
  for (const T of [undefined, 293, 320]) {
    const { p, ng } = await run(T);
    assert.ok(Math.abs(ng - ref) < 1e-9, `T ${T}: ${ng} ${ref}`);
    assert.ok(p.notes.some((n) => n.includes('dn_dlambda') && n.includes('T = 293 K')), p.notes.join('\n'));
  }
});

test('index not available in the library: stops at an optical wavelength, keeps the permittivity at a microwave one', async () => {
  const s = (lam: Record<string, unknown>) => { const x = strip({ T: 293 }) as any; x.materials[0].ref = 'materials/bcb-cyclotene3000'; x.studies[0].settings.wavelength = lam; return x; };
  await assert.rejects(prepareRun(s(q(1.55, 'um')), { library: lib }), /no refractive index of material 'si'.*N\/A.*Override n/s);
  const p = await prepareRun(s(q(3, 'cm')), { library: lib });
  assert.equal(p.materials.si!.eps_r, lib.getProperty('bcb-cyclotene3000', 'eps_r', { T: 293 }).value);
  await assert.rejects(prepareRun(box(2, { ref: 'materials/bcb-cyclotene3000' }, THz(193.4)), { library: lib }), /N\/A.*Override n/s);
  await assert.rejects(prepareRun(box(3, { ref: 'materials/bcb-cyclotene3000' }, THz(193.4)), { library: lib }), /N\/A/s);
});

test('material without an index entry (ptfe): stops at an optical wavelength unless n or eps_r is stated; microwave use stays', async () => {
  const ref = 'materials/ptfe', eps = lib.getProperty('ptfe', 'eps_r', {}).value;
  const modes = (lam: Record<string, unknown>, override: Record<string, unknown> = {}) => { const x = strip({ T: 293 }) as any; Object.assign(x.materials[0], { ref, override }); x.studies[0].settings.wavelength = lam; return x; };
  await assert.rejects(prepareRun(modes(q(1.55, 'um')), { library: lib }), /no refractive index of material 'si'.*no property 'n'.*Override n/s);
  assert.equal((await prepareRun(modes(q(3, 'cm')), { library: lib })).materials.si!.eps_r, eps);
  for (const dim of [2, 3] as const) {
    await assert.rejects(prepareRun(box(dim, { ref }, THz(193.4)), { library: lib }), /refractive index of material 'm'.*no property 'n'/s);
    assert.equal((await prepareRun(box(dim, { ref }, q(10, 'GHz')), { library: lib })).materials.m!.eps_r, eps);
    for (const o of [{ n: q(1.4, '1') }, { eps_r: q(1.96, '1') }]) await prepareRun(box(dim, { ref, override: o }, THz(193.4)), { library: lib });
  }
  await prepareRun(modes(q(1.55, 'um'), { n: q(1.4, '1') }), { library: lib });
});

// ---- library values stated at one frequency, used only where they hold (second audit of 2026-12-26)

const LOSS = 0.00039;   // fused silica, stated at 36 GHz
const left = (p: { notes: string[] }, why: string) => p.notes.filter((n) => n.includes(`the library loss tangent ${LOSS} is not used ${why}`)).length;

test('library loss tangent: from 3 THz on only a value stated in the model counts, in 2D and 3D, also next to a stated n or eps_r', async () => {
  assert.equal(lib.getProperty('fused-silica', 'tan_delta', {}).value, LOSS);
  const sil = (override: Record<string, unknown> = {}) => ({ ...silica(), override: { mu_r: q(1, '1'), ...override } });
  for (const dim of [2, 3] as const) for (const o of [{}, { eps_r: q(2.09, '1') }, ...(dim === 2 ? [{ n: q(1.45, '1') }] : [])]) {
    const p = await prepareRun(box(dim, sil(o), THz(193.4)), { library: lib });
    assert.equal(p.materials.m!.tan_delta, undefined);
    assert.equal(left(p, 'at an optical frequency'), 'n' in o ? 0 : 1, p.notes.join('\n'));
    const r = (await runStudy(p) as any).scalars;
    assert.ok(r.f_0.value > 0 && !Object.keys(r).some((k) => k.startsWith('Q')), Object.keys(r).join(' '));
  }
  // a loss written in the model: Q in 3D, refused by the lossless 2D eigen solver
  const own = { eps_r: q(2.09, '1'), tan_delta: q(1e-3, '1') };
  const r3 = (await runStudy(await prepareRun(box(3, sil(own), THz(193.4)), { library: lib })) as any).scalars;
  assert.ok(Object.entries(r3).some(([k, v]) => k.startsWith('Q') && Math.abs((v as any).value / 1000 - 1) < 1e-9), JSON.stringify(r3));
  await assert.rejects(f0(box(2, sil(own), THz(193.4))), /lossy/);
  // microwave: the library value stays, with a warning outside its stated frequency
  const at = async (dim: 2 | 3, GHz: number) => prepareRun(box(dim, sil(), q(GHz, 'GHz')), { library: lib });
  for (const dim of [2, 3] as const) {
    const p = await at(dim, 36), far = await at(dim, 2.5);
    assert.equal(p.materials.m!.tan_delta, LOSS);
    assert.equal(far.materials.m!.tan_delta, LOSS);
    assert.ok(!p.notes.some((n) => n.includes('run frequency is outside')), p.notes.join('\n'));
    assert.ok(far.notes.some((n) => n.startsWith('warning:') && n.includes('loss tangent is stated for 36 GHz')), far.notes.join('\n'));
    assert.ok(far.notes.some((n) => n.startsWith('warning:') && n.includes('permittivity is stated for 36 to 144 GHz')), far.notes.join('\n'));
  }
});

test('library loss tangent in driven 2D runs: left out at each optical wavelength, kept when stated', async () => {
  const s = (waves: number[], override: Record<string, unknown>) => {
    const x = box(2, { ...silica(), override }) as any;
    x.studies = [{ id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: waves.map((w) => q(w, 'um')) } }];
    return prepareRun(x, { library: lib });
  };
  const eps = { eps_r: q(2.09, '1') };
  for (const w of [[1.55], [1.5, 1.55]]) {
    const p = await s(w, eps);
    for (const t of [p.materials, ...w.map((v) => p.materialsAt(v * 1e-6))]) assert.equal(t.m!.tan_delta, undefined);
    assert.equal(left(p, 'at an optical frequency'), 1);
    assert.equal((await s(w, { ...eps, tan_delta: q(1e-3, '1') })).materialsAt(1.55e-6).m!.tan_delta, 1e-3);
  }
  // one sweep over both ranges: each frequency by itself
  const both = await s([1.55, 8000], eps);
  assert.equal(both.materialsAt(1.55e-6).m!.tan_delta, undefined);
  assert.equal(both.materialsAt(8e-3).m!.tan_delta, LOSS);
});

test('3D eigen study without a search frequency: a library material stops the run, a stated choice does not', async () => {
  await assert.rejects(prepareRun(box(3, si(300)), { library: lib }), /w: no search frequency for the library material 'm'.*settings\.shift.*override eps_r.*low-frequency/s);
  await assert.rejects(prepareRun(box(3, { ...si(300), override: { n: q(3.48, '1') } }), { library: lib }), /no search frequency/);
  await prepareRun(box(3, { ...si(300), override: { eps_r: q(12.1, '1') } }), { library: lib });
  const low = box(3, si(300)); low.physics[0].settings = { permittivity: 'low-frequency' };
  assert.equal((await prepareRun(low, { library: lib })).materials.m!.eps_r, lib.getProperty('silicon', 'eps_r', { T: 300 }).value);
  const p = await prepareRun(box(3, { ...silica(), override: { eps_r: q(2.09, '1') } }), { library: lib });
  assert.equal(p.materials.m!.tan_delta, undefined);
  assert.equal(left(p, 'because the study states no frequency'), 1);
});

test('3D eigen study without a search frequency: permittivity: low-frequency keeps the library loss', async () => {
  const s = box(3, { ...silica(), override: { mu_r: q(1, '1') } }) as any; s.physics[0].settings = { permittivity: 'low-frequency' };
  const p = await prepareRun(s, { library: lib });
  assert.equal(p.materials.m!.tan_delta, LOSS);
  assert.equal(p.materials.m!.eps_r, lib.getProperty('fused-silica', 'eps_r', {}).value);
  assert.equal(left(p, ''), 0);
  const r = (await runStudy(p) as any).scalars;
  assert.ok(Object.entries(r).some(([k, v]) => k.startsWith('Q') && Math.abs((v as any).value * LOSS - 1) < 1e-9), JSON.stringify(r));
  // the note of a loss left out names the ways back
  const none = await prepareRun(box(3, { ...silica(), override: { eps_r: q(2.09, '1') } }), { library: lib });
  assert.ok(none.notes.some((n) => n.includes('is not used because the study states no frequency') && n.includes('settings.shift') && n.includes('permittivity: low-frequency')), none.notes.join('\n'));
});

test('a loss tangent set that the model names counts as stated by the model', async () => {
  const set = 'naftaly_144ghz', value = lib.getProperty('fused-silica', 'tan_delta', { alternative: set }).value;
  assert.notEqual(value, LOSS);
  for (const alternative of [set, { tan_delta: set }]) for (const f of [THz(193.4), undefined]) {
    const p = await prepareRun(box(3, { ...silica(), alternative, override: { mu_r: q(1, '1'), eps_r: q(2.09, '1') } }, f), { library: lib });
    assert.equal(p.materials.m!.tan_delta, value);
    assert.equal(p.notes.filter((n) => n.startsWith('warning:') && n.includes('loss tangent is stated for 144 GHz')).length, f ? 1 : 0, p.notes.join('\n'));
    assert.ok(!p.notes.some((n) => n.includes('is not used')));
  }
});

test('direction-dependent library loss: a warning in 3D as in 2D', async () => {
  const s = (dim: 2 | 3, o: Record<string, unknown> = {}) => prepareRun(box(dim, { id: 'm', ref: 'materials/sapphire', override: { eps_r: q(10, '1'), mu_r: q(1, '1'), ...o } }, q(150, 'GHz')), { library: lib });
  const warned = (p: { notes: string[] }) => p.notes.some((n) => n.startsWith("warning: material 'm'") && n.includes('could not be read as one number'));
  for (const dim of [2, 3] as const) { assert.ok(warned(await s(dim)), String(dim)); assert.ok(!warned(await s(dim, { tan_delta: q(1e-4, '1') }))); }
});

test('extinction coefficient outside the library range next to a stated n: a warning, not a silent zero', async () => {
  const s = strip({ type: 'emw-2d', um: 5 }) as any;
  s.materials[0] = { id: 'si', ref: 'materials/gold', override: { n: q(3, '1') }, select: ['dom:core'] };
  const warned = (p: { notes: string[] }) => p.notes.some((n) => n.startsWith("warning: the absorption of material 'si'") && n.includes('taken as zero'));
  assert.ok(warned(await prepareRun(s, { library: lib })));
  s.studies[0].settings.wavelengths = [q(1.55, 'um')];
  assert.ok(!warned(await prepareRun(s, { library: lib })));
});

test('mode study with a metal: a warning when its absorption is left out', async () => {
  const s = (loss: boolean, ref = 'materials/gold') => { const x = strip({ T: 293 }) as any; x.materials[0].ref = ref; if (loss) x.physics[0].settings.loss = true; return prepareRun(x, { library: lib }); };
  const warned = (p: { notes: string[] }) => p.notes.some((n) => n.startsWith('warning:') && n.includes('absorbs strongly') && n.includes('instead of -115'));
  assert.ok(warned(await s(false)));
  assert.ok(!warned(await s(true)));
  assert.ok(!(await s(false, 'materials/silicon')).notes.some((n) => n.includes('absorbs strongly')));
});

test('2D bands: permittivity: low-frequency takes the library value and gives the numbers of the same value by hand', async () => {
  const eps = lib.getProperty('silicon', 'eps_r', { T: 300 }).value as number;
  const cell = (rod: object, settings: object = {}, study: object = { type: 'bands', settings: { kPath: [{ label: 'G', k: [0, 0] }, { label: 'X', k: [0.5, 0] }], interpolate: 2, nBands: 3 } }, pol = 'TM') => ({
    schema: 'amp-spec/0', id: 'si-rods', title: 'silicon rods',
    geometry: { dim: 2, features: [
      { id: 'cell', type: 'rect', settings: { size: q([10, 10], 'mm'), center: q([0, 0], 'mm') } },
      { id: 'rod', type: 'circle', settings: { radius: q(2, 'mm'), center: q([0, 0], 'mm') } },
      { id: 'air', type: 'difference', settings: { base: 'cell', tools: ['rod'], keepTools: true } },
    ] },
    materials: [{ id: 'si', select: ['dom:rod'], ...rod }, { id: 'a', override: { eps_r: q(1, '1') }, select: ['dom:air'] }],
    physics: [{ id: 'w', type: 'emw-2d', select: ['dom:rod', 'dom:air'], settings: { polarization: pol, ...settings }, bcs: [
      { id: 'x', type: 'periodic', select: ['bnd:cell.left', 'bnd:cell.right'] }, { id: 'y', type: 'periodic', select: ['bnd:cell.bottom', 'bnd:cell.top'] }] }],
    mesh: { size: { hmax: q(1.5, 'mm') } }, studies: [{ id: 's', physics: ['w'], ...study }],
  });
  const low = { permittivity: 'low-frequency' }, run = async (s: object) => (await runStudy(await prepareRun(s as any, { library: lib })) as any);
  for (const pol of ['TM', 'TE']) {
    const a = await run(cell(si(300), low, undefined, pol)), b = await run(cell({ override: { eps_r: q(eps, '1') } }, {}, undefined, pol));
    assert.deepEqual(a.scalars, b.scalars);
    assert.ok(Object.keys(a.scalars).some((k) => /^f_1_\d/.test(k)));
  }
  // an eigen study without a search frequency, and with one: still the permittivity
  for (const settings of [{ nModes: 2 }, { nModes: 2, shift: q(10, 'GHz') }, { nModes: 2, shift: q(200, 'THz') }]) {
    const p = await prepareRun(cell(si(300), low, { type: 'eigen', settings }) as any, { library: lib });
    assert.equal(p.materials.si!.eps_r, eps); assert.equal(p.materials.si!.n, undefined);
    assert.equal(p.notes.some((n) => /^warning: material 'si' uses the library permittivity .*its refractive index at 1\.4989\d* um gives/.test(n)), settings.shift?.unit === 'THz', p.notes.join('\n'));
  }
  // a driven study: the permittivity at its wavelength too
  const driven = strip({ T: 300, type: 'emw-2d' }) as any; driven.physics[0].settings.permittivity = 'low-frequency';
  const d = await prepareRun(driven, { library: lib, physicsId: 'w' });
  for (const t of [d.materials, d.materialsAt!(1.55e-6)]) { assert.equal(t.si!.eps_r, eps); assert.equal(t.si!.n, undefined); }
  // without the setting the study says how to choose; an own value wins over it; a loss stops the bands as in 3D
  await assert.rejects(prepareRun(cell(si(300)) as any, { library: lib }), /w: no wavelength for the library material 'si'.*override n or eps_r.*permittivity: low-frequency in the settings of physics 'w'/is);
  assert.equal((await prepareRun(cell({ ...si(300), override: { eps_r: q(11, '1') } }, low) as any, { library: lib })).materials.si!.eps_r, 11);
  await assert.rejects(run(cell(silica(), low)), /lossy/);
});
