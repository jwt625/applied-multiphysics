// SPDX-License-Identifier: GPL-3.0-or-later
// wave2d: several ports driven together (power, phase), guided modes on a port line that ends in absorbing layers,
// several directions of the incident plane wave in one study, and the absorbing circle. References: slab-guide
// dispersion (roots found here), standing wave of two counter-running modes, cylinder series (validation/wave2d).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { circle, cylinderSpec, field, log, probeC, rect, ref, run, sc } from './wave2d-common.ts';
import { wave2dReadiness } from '../src/wave2d/index.ts';
import type { Spec } from '@amp/spec/types';

const K0 = 2 * Math.PI;   // lambda0 = 1 m
const W = 0.4 / 1.55, N = 3.5, L = 0.25;

/** neff of the modes of a slab (index N in vacuum, width w), H_z out of plane: u tan u = N^2 v (even), -u cot u = N^2 v (odd) */
function slabNeff(odd: boolean): number {
  const g = (ne: number) => { const u = (K0 * W * Math.sqrt(N * N - ne * ne)) / 2, v = (K0 * W * Math.sqrt(ne * ne - 1)) / 2; return odd ? u * Math.cos(u) + N * N * v * Math.sin(u) : u * Math.sin(u) - N * N * v * Math.cos(u); };
  let a = odd ? 1 + 1e-9 : 2, b = odd ? 2 : N - 1e-9;
  assert.ok(g(a) * g(b) < 0);
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (g(a) * g(m) <= 0) b = m; else a = m; }
  return (a + b) / 2;
}

/** straight silicon guide along x between absorbing layers, a port line across everything at each end */
function guide(o: { h: number; H: number; d: number; p1?: Record<string, unknown>; p2?: Record<string, unknown> }) {
  const t = W / 2, T = o.H + o.d;
  const names = ['bot', 'lo', 'core', 'up', 'top'], y = [-T, -o.H, -t, t, o.H, T];
  return {
    schema: 'amp-spec/0', id: 'guide', title: 'guide',
    geometry: { dim: 2, features: names.map((n, i) => rect(n, 0, L, y[i]!, y[i + 1]!)) },
    materials: [{ id: 'air', override: { n: 1 }, select: ['bot', 'lo', 'up', 'top'].map((n) => `dom:${n}`) }, { id: 'si', override: { n: N }, select: ['dom:core'] }],
    physics: [{ id: 'w', type: 'emw-2d', select: names.map((n) => `dom:${n}`), settings: { polarization: 'TE' }, bcs: [
      { id: 'absorb', type: 'pml', select: ['dom:bot', 'dom:top'] },
      { id: 'p1', type: 'port', select: names.map((n) => `bnd:${n}.left`), settings: { nModes: 2, ...o.p1 } },
      { id: 'p2', type: 'port', select: names.map((n) => `bnd:${n}.right`), settings: { nModes: 2, ...o.p2 } }] }],
    mesh: { size: { hmax: { value: 2.2 * o.h, unit: 'm' } }, refine: [{ select: ['dom:core'], h: { value: o.h, unit: 'm' } }] },
    studies: [{ id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: [{ value: 1, unit: 'm' }] } }],
  };
}

test('port line that ends in absorbing layers: both guided modes, the weak one included', async () => {
  const e = [slabNeff(false), slabNeff(true)];
  // the tail of the weak mode reaches the layers: beta^2 gets a small imaginary part of either sign, never an incoming wave
  for (const [H, d] of [[1.9, 0.52]] as const) {
    const { sol } = await run(guide({ h: 0.06, H, d }));
    log('guide', H, d, [1, 2].flatMap((i) => [0, 1].map((k) => sc(sol, `neff_${i}_${k}`) - e[k]!)), sc(sol, 'S21_abs'), sc(sol, 'S21_11_abs'));
    for (const i of [1, 2]) for (const k of [0, 1]) assert.ok(Math.abs(sc(sol, `neff_${i}_${k}`) - e[k]!) < 2e-3, `H ${H} d ${d} port ${i} mode ${k}: ${sc(sol, `neff_${i}_${k}`)} vs ${e[k]}`);
    assert.ok(Math.abs(sc(sol, 'S21_abs') - 1) < 1e-4 && Math.abs(sc(sol, 'S21_11_abs') - 1) < 1e-4, `H ${H} d ${d}: ${sc(sol, 'S21_abs')} ${sc(sol, 'S21_11_abs')}`);
  }
});

test('two ports driven together: standing wave of the two waves with their power and phase, and the power budget', async () => {
  const one = await run(guide({ h: 0.04, H: 1, d: 0.5, p1: { excite: true } }));
  const u0 = probeC(one.mesh, one.sol, 'Hz', L / 2, 0), A = Math.hypot(...u0), beta = K0 * slabNeff(false);
  assert.ok(sc(one.sol, 'P_out_1') < 1e-7 && Math.abs(sc(one.sol, 'P_out_2') - 1) < 1e-4 && Math.abs(sc(one.sol, 'P_rest')) < 1e-4);
  for (const [P2, deg] of [[1, 180], [0.25, 70]] as const) {
    const { sol, mesh } = await run(guide({ h: 0.04, H: 1, d: 0.5, p1: { excite: true }, p2: { excite: true, power: { value: P2, unit: 'W/m' }, phase: { value: deg, unit: 'deg' } } }));
    let e = 0;
    for (const x of [0.03, 0.09, L / 2, 0.2]) {
      const s = Math.sqrt(P2), p1 = -beta * x, p2 = -beta * (L - x) + (deg * Math.PI) / 180;
      const u = probeC(mesh, sol, 'Hz', x, 0);
      e = Math.max(e, Math.hypot(u[0] / A - Math.cos(p1) - s * Math.cos(p2), u[1] / A - Math.sin(p1) - s * Math.sin(p2)));
    }
    log('pair', P2, deg, e, sc(sol, 'P_out_1') - P2, sc(sol, 'P_out_2') - 1, sc(sol, 'P_rest'));
    assert.ok(e < 5e-3, `P2 ${P2}, ${deg} deg: field ${e}`);
    assert.ok(Math.abs(sc(sol, 'P_in') - 1 - P2) < 1e-12 && Math.abs(sc(sol, 'P_out_1') - P2) < 1e-3 && Math.abs(sc(sol, 'P_out_2') - 1) < 1e-3 && Math.abs(sc(sol, 'P_rest')) < 1e-3);
  }
});

type Bc = { id: string; type: string; select: string[]; settings?: Record<string, unknown> };
const bcs = (s: Record<string, unknown>) => (s.physics as Array<{ bcs: Bc[] }>)[0]!.bcs;

/** the dielectric cylinder of the series reference in a round air region of radius 1.5 m with the absorbing condition on it */
function roundSpec(settings?: Record<string, unknown>) {
  const s = cylinderSpec({ physics: 'emw-2d', pol: 'TM', kind: 'diel', h: 0.1 });
  const { features: _f, ...g } = s.geometry as Record<string, unknown>;
  s.geometry = { ...g, features: [circle('cyl', 0.5), circle('disc', 1.5), { id: 'air', type: 'difference', settings: { base: 'disc', tools: ['cyl'], keepTools: true } }] };
  (s.materials as Array<{ select: string[] }>)[0]!.select = ['dom:air'];
  (s.physics as Array<{ select: string[] }>)[0]!.select = ['dom:air', 'dom:cyl'];
  const b = bcs(s);
  b.splice(0, 1, { id: 'absorb', type: 'scattering', select: ['bnd:disc.edge'], ...(settings ? { settings } : {}) });
  return s;
}

/** H0^(2)(x) for x > 4 (Hankel's expansion, error below 1e-4) */
function hankel0(x: number): [number, number] {
  const P = 1 - 9 / (128 * x * x) + 3675 / (32768 * x ** 4), Q = -1 / (8 * x) + 75 / (1024 * x ** 3), c = x - Math.PI / 4, m = Math.sqrt(2 / (Math.PI * x));
  return [m * (P * Math.cos(c) - Q * Math.sin(c)), -m * (P * Math.sin(c) + Q * Math.cos(c))];
}

test('absorbing circle around a thin conducting wire: the scattered wave is H0(k r); the condition with a centre returns ten times less than the plane one', async () => {
  const err: number[] = [];
  for (const settings of [undefined, { center: [{ value: 0, unit: 'm' }, { value: 0, unit: 'm' }] }]) {
    const s = roundSpec(settings);
    const g = s.geometry as { features: Array<Record<string, unknown>> };
    g.features[0] = circle('cyl', 0.03); (g.features[2]!.settings as Record<string, unknown>).keepTools = false;
    s.materials = [(s.materials as unknown[])[0]];
    (s.physics as Array<{ select: string[] }>)[0]!.select = ['dom:air'];
    bcs(s).push({ id: 'wire', type: 'pec', select: ['bnd:cyl.edge'] });
    s.mesh = { size: { hmax: { value: 0.08, unit: 'm' } }, refine: [{ select: ['bnd:cyl.edge'], h: { value: 0.01, unit: 'm' } }] };
    const { sol, mesh } = await run(s);
    // mean over four directions: the orders 1, 2 and 3 drop out
    const mean = (r: number) => { let a = 0, b = 0; for (let i = 0; i < 4; i++) { const v = probeC(mesh, sol, 'Ez_sc', r * Math.cos(0.3 + (i * Math.PI) / 2), r * Math.sin(0.3 + (i * Math.PI) / 2)); a += v[0] / 4; b += v[1] / 4; } return [a, b]; };
    const h1 = hankel0(K0 * 0.8), h2 = hankel0(K0 * 1.4), u1 = mean(0.8), u2 = mean(1.4);
    // u2 / u1 = h2 / h1
    const z = [u2[0]! * h1[0] - u2[1]! * h1[1] - u1[0]! * h2[0] + u1[1]! * h2[1], u2[0]! * h1[1] + u2[1]! * h1[0] - u1[0]! * h2[1] - u1[1]! * h2[0]];
    err.push(Math.hypot(z[0]!, z[1]!) / Math.hypot(...u1) / Math.hypot(...h2));
    // series 4 / k sum |J_n(k a) / H_n(k a)|^2 = 0.2803866 m
    if (settings) assert.ok(Math.abs(sc(sol, 'sigma2d_total') / 0.2803866 - 1) < 3e-3);
    log('round wire', settings ? 'cylindrical' : 'plane', err.at(-1), sc(sol, 'sigma2d_total'), sol.notes);
  }
  assert.ok(err[0]! > 0.02 && err[1]! < 0.003 && err[1]! < err[0]! / 10, String(err));
});

test('absorbing circle around the dielectric cylinder: total scattering width against the series', async () => {
  const want = ref<{ cases: Record<string, { sigma2d_total_m: number }> }>('cylinder_reference.json').cases.diel_tm!.sigma2d_total_m;
  const { sol } = await run(roundSpec({ center: [{ value: 0, unit: 'm' }, { value: 0, unit: 'm' }] }));
  log('round diel', sc(sol, 'sigma2d_total') / want - 1);
  // first-order condition 1.5 wavelengths from the axis: a few percent
  assert.ok(Math.abs(sc(sol, 'sigma2d_total') / want - 1) < 0.03);
});

test('several directions in one study: the same numbers as one run per direction, scalars and far field per step', async () => {
  const mk = (settings: Record<string, unknown>) => {
    const s = roundSpec({ center: [{ value: 0, unit: 'm' }, { value: 0, unit: 'm' }] });
    const pw = bcs(s).find((b) => b.type === 'plane-wave')!;
    pw.settings = { amplitude: pw.settings!.amplitude, ...settings };
    return s;
  };
  const deg = (v: number) => ({ value: v, unit: 'deg' });
  const all = (await run(mk({ directions: [deg(-30), deg(45)] }))).sol, one = (await run(mk({ direction: deg(45) }))).sol;
  assert.equal(all.steps!.kind, 'param'); assert.equal(all.steps!.unit, 'deg');
  assert.ok(Math.abs(all.steps!.values[1]! - 45) < 1e-12 && Math.abs(sc(all, 'direction_0') + 30) < 1e-12);
  assert.deepEqual(field(all, 'Ez_sc_re', 1), field(one, 'Ez_sc_re'));
  assert.equal(sc(all, 'sigma2d_fwd_1'), sc(one, 'sigma2d_fwd'));
  assert.equal(all.wave2d.perFrequency.length, 2);
  // a round scatterer: the direction does not matter
  assert.ok(Math.abs(sc(all, 'sigma2d_fwd_0') / sc(all, 'sigma2d_fwd_1') - 1) < 1e-3);
});

type Layer = { id: string; y: [number, number]; mat: Record<string, unknown>; pml?: boolean; h?: number };
/** straight layers along x, 0.3 m long, a port across all of them at each end */
function layers(ly: Layer[], pol: 'TM' | 'TE', nModes: number) {
  const dom = (l: Layer) => `dom:${l.id}`, port = (id: string, side: string) => ({ id, type: 'port', select: ly.map((l) => `bnd:${l.id}.${side}`), settings: { nModes } });
  return {
    schema: 'amp-spec/0', id: 'layers', title: 'layers', geometry: { dim: 2, features: ly.map((l) => rect(l.id, 0, 0.3, ...l.y)) },
    materials: ly.map((l) => ({ id: `m_${l.id}`, override: l.mat, select: [dom(l)] })),
    physics: [{ id: 'w', type: 'emw-2d', select: ly.map(dom), settings: { polarization: pol }, bcs: [
      ...(ly.some((l) => l.pml) ? [{ id: 'absorb', type: 'pml', select: ly.filter((l) => l.pml).map(dom) }] : []), port('p1', 'left'), port('p2', 'right')] }],
    mesh: { size: { hmax: { value: 0.1, unit: 'm' } }, refine: ly.filter((l) => l.h).map((l) => ({ select: [dom(l)], h: { value: l.h, unit: 'm' } })) },
    studies: [{ id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: [{ value: 1, unit: 'm' }] } }],
  };
}
const air = { n: 1 };
const notesOf = (sol: { notes?: string[] }) => (sol.notes ?? []).join(' | ');

test('no guided wave: a film below cutoff between absorbing layers is refused', async () => {
  const film: Layer[] = [{ id: 'p', y: [-1.4, -1], mat: { n: 1.45 }, pml: true }, { id: 'sub', y: [-1, 0], mat: { n: 1.45 } }, { id: 'f', y: [0, 0.3], mat: { n: 1.5 } }, { id: 'a', y: [0.3, 1], mat: air }, { id: 'q', y: [1, 1.4], mat: air, pml: true }];
  await assert.rejects(run(layers(film, 'TE', 1)), /port 'p1': the structure along the port line guides no wave at 299\.792 MHz, so there is nothing to drive/);
  // a sweep across the cutoff keeps the step that guides a wave
  const spec = layers(film.map((l) => (l.id === 'f' ? { ...l, mat: { n: 1.6 } } : l)), 'TE', 1);
  spec.studies[0]!.settings.wavelengths = [{ value: 0.8, unit: 'm' }, { value: 1.6, unit: 'm' }];
  const { sol } = await run(spec), top = (step: number) => Math.max(...sol.fields.find((f) => /_abs$/.test(f.name) && f.step === step)!.data);
  assert.ok(sc(sol, 'S21_abs_0') > 0.99 && top(0) > 0);
  assert.equal(top(1), 0);
  assert.match(notesOf(sol), /excited port 'p1': no guided wave at 187\.37 MHz; fields are zero/);
});

test('wave along a metal surface and the plane wave along a uniform line, both beside absorbing layers, are driven', async () => {
  // surface wave of a metal: neff = sqrt(eps / (1 + eps)) = 1.025978 for eps = -20
  const { sol } = await run(layers([{ id: 'm', y: [-0.12, 0], mat: { eps_r: -20 }, h: 0.02 }, { id: 'a', y: [0, 2], mat: air, h: 0.08 }, { id: 'q', y: [2, 2.6], mat: air, pml: true }], 'TE', 1));
  log('surface wave', sc(sol, 'neff_1_0'), sc(sol, 'P_out_2'));
  assert.ok(Math.abs(sc(sol, 'neff_1_0') - Math.sqrt(20 / 19)) < 2e-4 && Math.abs(sc(sol, 'P_out_2') - 1) < 1e-4, `${sc(sol, 'neff_1_0')} ${sc(sol, 'P_out_2')}`);
  // the plane wave along a uniform line solves the equations, layers included
  const u = (await run(layers([{ id: 'p', y: [-1, -0.6], mat: air, pml: true }, { id: 'a', y: [-0.6, 0.6], mat: air }, { id: 'q', y: [0.6, 1], mat: air, pml: true }], 'TM', 1))).sol;
  log('uniform', sc(u, 'neff_1_0') - 1, sc(u, 'S21_abs') - 1, u.notes);
  assert.ok(Math.abs(sc(u, 'neff_1_0') - 1) < 1e-6 && Math.abs(sc(u, 'S21_abs') - 1) < 1e-5);
});

test('port line without absorbing layers: a strongly damped first mode is not swapped for a weaker one', async () => {
  const { sol } = await run(layers([{ id: 'a', y: [0, 0.4], mat: { n: 2, kappa: 0.3 } }, { id: 'b', y: [0.4, 1.2], mat: air }], 'TM', 1));
  assert.ok(Math.abs(sc(sol, 'neff_1_0') - 1.935) < 2e-3, String(sc(sol, 'neff_1_0')));
  assert.match(notesOf(sol), /excited port 'p1': fundamental mode not propagating; fields are zero/);
  assert.ok(!('S21_abs' in sol.scalars) && field(sol, 'Ez_abs').every((v) => v === 0));
});

test('waves that are not guided do not count as power of the port: P_rest is the same for any number of modes', async () => {
  const rest: number[] = [];
  for (const nModes of [1, 4]) {
    const s = guide({ h: 0.05, H: 1, d: 0.5, p1: { nModes }, p2: { nModes } }) as Record<string, any>;
    // a thin core that guides one mode, and a rod beside it that throws power out of the guide
    const t = 0.05, y: Record<string, [number, number]> = { lo: [-1, -t], core: [-t, t], up: [t, 1] };
    s.geometry.features = s.geometry.features.map((f: { id: string }) => (y[f.id] ? rect(f.id, 0, L, ...y[f.id]!) : f));
    s.geometry.features.push({ id: 'rod', type: 'circle', settings: { center: { value: [L / 2, 0.2], unit: 'm' }, radius: { value: 0.1, unit: 'm' } } }, { id: 'up2', type: 'difference', settings: { base: 'up', tools: ['rod'], keepTools: true } });
    const swap = (l: string[]) => l.map((d) => (d === 'dom:up' ? 'dom:up2' : d));
    s.materials[0].select = swap(s.materials[0].select); s.materials.push({ id: 'glass', override: { n: 2.5 }, select: ['dom:rod'] });
    s.physics[0].select = [...swap(s.physics[0].select), 'dom:rod'];
    const { sol } = await run(s);
    rest.push(sc(sol, 'P_rest'));
    if (nModes > 1) assert.match(notesOf(sol), /port 'p2': \d of the \d reported waves are not guided but spread into the absorbing layers; the power in them counts in P_rest/);
    else assert.doesNotMatch(notesOf(sol), /not guided/);
  }
  log('rest', rest);
  assert.ok(rest[0]! > 0.02 && Math.abs(rest[1]! - rest[0]!) < 1e-9, String(rest));
});

test('two equal guides on one port line: a note says that the split between them is arbitrary', async () => {
  const g = { n: 3.5 };
  const two = await run(layers([{ id: 'p', y: [-1.6, -1.2], mat: air, pml: true }, { id: 'a', y: [-1.2, -0.8], mat: air }, { id: 'g1', y: [-0.8, -0.55], mat: g, h: 0.05 }, { id: 'c', y: [-0.55, 0.55], mat: air }, { id: 'g2', y: [0.55, 0.8], mat: g, h: 0.05 }, { id: 'd', y: [0.8, 1.2], mat: air }, { id: 'q', y: [1.2, 1.6], mat: air, pml: true }], 'TE', 1));
  assert.match(notesOf(two.sol), /port 'p1': mode 0 shares its wavenumber with another mode/);
});

const at = (x: number, y = 0) => ({ center: [{ value: x, unit: 'm' }, { value: y, unit: 'm' }] });
const why = (s: Record<string, unknown>) => wave2dReadiness(s as unknown as Spec, 'w', 'emw').join('; ');
/** the run stops with exactly the sentence that readiness gives */
async function refused(s: Record<string, unknown>, re: RegExp) {
  const said = why(s);
  assert.match(said, re);
  await assert.rejects(run(s), (e: Error) => { assert.equal(e.message, said); return true; });
}

test('centre of the absorbing circle: on or outside it is refused, off the middle gives a note', async () => {
  for (const x of [1.5, 4, 1e9]) await refused(roundSpec(at(x)), /scattering 'absorb': center \(.*\) m lies on or outside the absorbing boundary/);
  assert.equal(why(roundSpec(at(0.3))), '');
  assert.match(notesOf((await run(roundSpec(at(0.3)))).sol), /the boundary is not a circle around center .*distance 1\.20 to 1\.80 m/);
  assert.doesNotMatch(notesOf((await run(roundSpec(at(0)))).sol), /not a circle/);
});

test('two media behind the plane wave, or another medium at the absorbing circle: readiness says what the run says', async () => {
  const two = roundSpec(at(0));
  bcs(two).find((b) => b.type === 'plane-wave')!.select = ['dom:air', 'dom:cyl'];
  await refused(two, /the background domains must hold one homogeneous medium/);
  // a bar that crosses the circle
  const bar = () => {
    const s = roundSpec(at(0)), g = s.geometry as { features: unknown[] };
    g.features = [circle('disc', 1.5), rect('box', 1.2, 2, -0.2, 0.2), { id: 'cyl', type: 'intersection', settings: { inputs: ['disc', 'box'] } }, circle('all', 1.5), { id: 'air', type: 'difference', settings: { base: 'all', tools: ['cyl'], keepTools: true } }];
    bcs(s)[0]!.select = ['bnd:all.edge', 'bnd:disc.edge'];
    return s;
  };
  await refused(bar(), /plane wave: the scattering condition on .*\(next to 'dom:cyl'\) touches a medium other than the background/);
  const open = bar(); bcs(open).splice(0, 1);
  await refused(open, /plane wave: boundary .*\(next to 'dom:cyl'\) has no condition/);
  // the same medium in both parts, and library materials
  const same = bar(); (same.materials as Array<{ override: unknown }>)[1]!.override = { eps_r: 1, mu_r: 1 };
  assert.equal(why(same), '');
  const lib = bar(); (lib.materials as Array<Record<string, unknown>>)[1] = { id: 'core', ref: 'materials/sio2-thermal-oxide', select: ['dom:cyl'] };
  assert.match(why(lib), /touches a medium other than the background/);
});

test('refusals: phase or power without excitation, two step lists, two drives in a periodic cell', () => {
  const g = (p1: Record<string, unknown>, p2: Record<string, unknown>) => guide({ h: 0.05, H: 1.9, d: 0.6, p1, p2 });
  assert.equal(why(g({ excite: true }, { excite: true, phase: 1 })), '');
  assert.match(why(g({ excite: true }, { phase: 1 })), /port 'p2': phase applies to an excited port/);
  assert.match(why(g({ excite: true }, { power: { value: 2, unit: 'W/m' } })), /port 'p2': power applies to an excited port/);
  const c = roundSpec(); const pw = bcs(c).find((b) => b.type === 'plane-wave')!;
  pw.settings = { amplitude: pw.settings!.amplitude, directions: [0, 1] };
  (c.studies as Array<{ settings: Record<string, unknown> }>)[0]!.settings = { wavelengths: [{ value: 1, unit: 'm' }, { value: 1.1, unit: 'm' }] };
  assert.match(why(c), /several directions of the plane wave and several frequencies/);
  const per = g({ excite: true }, { excite: true });
  bcs(per).push({ id: 'cell', type: 'periodic', select: ['bnd:bot.bottom', 'bnd:top.top'] });
  assert.match(why(per), /periodic cell: at most one port with excite: true/);
});
