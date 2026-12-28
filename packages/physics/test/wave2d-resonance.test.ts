// SPDX-License-Identifier: GPL-3.0-or-later
// Resonances of open structures (DevLog-071): ring of the Meep tutorial against eval/expected/WO-05.json, open disc
// against the exact roots of validation/optics/disc_roots.py, filter for modes of the absorbing layer, layer warning,
// absorption, symmetry plane, material index at the frequency of the mode. Lengths in m, kR as the frequency.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareRun, registry } from '../src/index.ts';
import { wave2dReadiness, C0 } from '../src/wave2d/index.ts';
import { elementsPerSurfaceWave, elementsPerWavelength } from '../src/wave2d/resonance.ts';
import { media } from '../src/wave2d/media.ts';
import { complexShiftInvert } from '../src/wave2d/arnoldi-complex.ts';
import { analyze } from '@amp/core/la/sparse';

type Any = any;
const read = (f: string): Any => JSON.parse(readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8'));
const D = read('validation/optics/disc_roots.json');
const q = (value: number | number[], unit = 'm') => ({ value, unit });
interface Case { ri?: number; ro: number; n: number; kappa?: number; ref?: string; pol: 'TM' | 'TE'; k: number; nModes: number; h: number; hc: number; gap: number; d: number }
/** Disc or ring in a square window with an absorbing frame; k = search wavenumber (1/m). */
function spec(o: Case): Any {
  const L = o.ro + o.gap, sq = (id: string, a: number) => ({ id, type: 'rect', settings: { center: q([0, 0]), size: q([2 * a, 2 * a]) } }), ci = (id: string, r: number) => ({ id, type: 'circle', settings: { center: q([0, 0]), radius: q(r) } });
  const core = o.ri ? 'ring' : 'co', out = ['dom:pml', 'dom:air', ...(o.ri ? ['dom:ci'] : [])];
  return {
    schema: 'amp-spec/0', id: 'open', title: 'open resonator',
    geometry: { dim: 2, features: [sq('outer', L + o.d), sq('inner', L), sq('inner2', L), ci('co', o.ro),
      ...(o.ri ? [ci('ci', o.ri), { id: 'ring', type: 'difference', settings: { base: 'co', tools: ['ci'], keepTools: true } }] : []),
      { id: 'pml', type: 'difference', settings: { base: 'outer', tools: ['inner2'] } }, { id: 'air', type: 'difference', settings: { base: 'inner', tools: [core, ...(o.ri ? ['ci'] : [])], keepTools: true } }] },
    materials: [{ id: 'bg', override: { n: 1 }, select: out }, o.ref ? { id: 'core', ref: o.ref, select: [`dom:${core}`] } : { id: 'core', override: { n: o.n, ...(o.kappa ? { kappa: o.kappa } : {}) }, select: [`dom:${core}`] }],
    physics: [{ id: 'w', type: 'emw-2d', select: [...out, `dom:${core}`], settings: { polarization: o.pol }, bcs: [{ id: 'absorb', type: 'pml', select: ['dom:pml'] }] }],
    mesh: { size: { hmax: q(o.h) }, refine: [{ select: [`dom:${core}`], h: q(o.hc) }] },
    studies: [{ id: 's', type: 'eigen', physics: ['w'], settings: { nModes: o.nModes, shift: q((o.k * C0) / (2 * Math.PI), 'Hz') } }],
  };
}
const solve = async (s: Any, T?: number): Promise<Any> => registry['emw-2d']!.run(await prepareRun(s, T ? { T } as Any : {}));
const x = (f: number) => (2 * Math.PI * f) / C0;
const disc = (pol: 'TM' | 'TE', k: number, nModes: number, per = 8, o: Partial<Case> = {}) => { const lam = (2 * Math.PI) / k; return spec({ ro: 1, n: D.n, pol, k, nModes, h: lam / per, hc: lam / D.n / per, gap: lam / 2, d: lam / 2, ...o }); };

test('ring n 3.4, radii 1 and 2: frequency within 1e-4 and Q within 1 % of the exact roots, orders 3 to 5', async () => {
  const E = Object.fromEntries(read('eval/expected/WO-05.json').targets.map((t: Any) => [t.metric_id, t.value]));
  const s = await solve(spec({ ri: 1, ro: 2, n: 3.4, pol: 'TM', k: 2 * Math.PI * 0.147, nModes: 9, h: 0.3, hc: 0.1, gap: 2, d: 1.5 }));
  const M = s.wave2d.resonances.modes;
  for (const i of [1, 2, 3]) {
    const hit = M.filter((m: Any) => Math.abs(m.f / C0 / E[`f${i}`] - 1) < 1e-4);
    assert.ok(hit.length >= 1, `f${i}`);
    for (const m of hit) assert.ok(Math.abs(m.Q / E[`Q${i}`] - 1) < 1e-2, `Q${i} ${m.Q} vs ${E[`Q${i}`]}`);
  }
  assert.ok(s.stats.residual < 1e-9);
  assert.equal(s.steps.values.length, 9); assert.equal(s.steps.imag.length, 9);
  assert.ok(s.scalars.Q_0.value > 0 && s.scalars.QSpread_0.value < 1e-2);
});

for (const [pol, k] of [['TM', 2.5], ['TE', 4.5]] as const)
  test(`open disc ${pol}: the modes near kR ${k} are the exact ones, each order twice, no mode of the layer`, async () => {
    const N = pol === 'TM' ? 14 : 16, s = await solve(disc(pol, k, N, pol === 'TM' ? 8 : 6)), M = s.wave2d.resonances.modes.map((m: Any) => ({ ...m, x: x(m.f), xi: x(m.fIm) }));
    const dist = (re: number, im: number) => Math.hypot(re * re - im * im - k * k, 2 * re * im);
    const reach = Math.max(...M.map((m: Any) => dist(m.x, m.xi))), found = new Map<Any, number>();
    for (const m of M) {
      const r = D.roots.filter((r: Any) => r.pol === pol).sort((a: Any, b: Any) => Math.hypot(a.x_re - m.x, a.x_im - m.xi) - Math.hypot(b.x_re - m.x, b.x_im - m.xi))[0];
      assert.ok(Math.abs(m.x / r.x_re - 1) < 5e-4, `order ${r.m}: kR ${m.x} vs ${r.x_re}`);
      assert.ok(Math.abs(m.Q / r.Q - 1) < 1e-2, `order ${r.m}: Q ${m.Q} vs ${r.Q}`);
      found.set(r, (found.get(r) ?? 0) + 1);
    }
    for (const r of D.roots) if (r.pol === pol && dist(r.x_re, r.x_im) < 0.99 * reach) assert.equal(found.get(r) ?? 0, r.m ? 2 : 1, `order ${r.m} at kR ${r.x_re}, Q ${r.Q}`);
    assert.ok(found.size >= 7);
    if (pol === 'TE') assert.ok(s.wave2d.resonances.layerModes.length > 0, 'modes of the layer were met and left out');
  });

for (const [pol, m] of [['TM', 3], ['TM', 7], ['TM', 13], ['TE', 10]] as const)
  test(`open disc ${pol} order ${m}: frequency within 1e-4, Q within 1 %`, async () => {
    const r = D.roots.find((r: Any) => r.pol === pol && r.m === m), s = await solve(disc(pol, r.x_re, 2));
    for (const b of [0, 1]) {
      assert.ok(Math.abs(x(s.scalars[`f_${b}`].value) / r.x_re - 1) < 1e-4, `kR ${x(s.scalars[`f_${b}`].value)} vs ${r.x_re}`);
      assert.ok(Math.abs(s.scalars[`Q_${b}`].value / r.Q - 1) < 1e-2, `Q ${s.scalars[`Q_${b}`].value} vs ${r.Q}`);
    }
  });

test('a layer too close to a resonator of high Q gives a warning with the spread of Q', async () => {
  const r = D.roots.find((r: Any) => r.pol === 'TM' && r.m === 12), lam = (2 * Math.PI) / r.x_re, s = await solve(disc('TM', r.x_re, 2, 6, { gap: 0.1 * lam, d: 0.25 * lam }));
  const M = s.wave2d.resonances.modes;
  assert.ok(M.some((m: Any) => m.Q === null || Math.abs(m.Q / r.Q - 1) > 0.05), 'the case is a bad one');
  assert.ok(M.some((m: Any) => m.qSpread > 0.05));
  assert.ok(s.notes.some((n: string) => n.includes('Q still depends on the absorbing layer')));
});

test('absorption in the disc lowers Q as in the exact root with a complex index', async () => {
  for (const l of D.lossy) {
    const s = await solve(disc(l.pol, l.x_re, 2, 8, { kappa: l.kappa }));
    assert.ok(Math.abs(s.scalars.Q_0.value / l.Q - 1) < 1e-2, `${l.pol} ${l.m}: ${s.scalars.Q_0.value} vs ${l.Q}`);
    assert.ok(s.notes.some((n: string) => n.includes('loss of the materials')));
  }
});

test('half a disc with a conducting symmetry plane holds each order once', async () => {
  const r = D.roots.find((r: Any) => r.pol === 'TM' && r.m === 6), s = disc('TM', r.x_re, 1), f = s.geometry.features;
  const cut = (id: string, base: string) => [{ id: `${id}_h`, type: 'rect', settings: { center: q([0, 5]), size: q([20, 10]) } }, { id, type: 'intersection', settings: { inputs: [base, `${id}_h`] } }];
  s.geometry.features = [f[0], ...cut('outerH', 'outer'), f[1], ...cut('innerH', 'inner'), f[2], ...cut('inner2H', 'inner2'), f[3], ...cut('disc', 'co'),
    { id: 'pml', type: 'difference', settings: { base: 'outerH', tools: ['inner2H'] } }, { id: 'air', type: 'difference', settings: { base: 'innerH', tools: ['disc'], keepTools: true } }];
  s.materials[1].select = ['dom:disc']; s.mesh.refine[0].select = ['dom:disc']; s.physics[0].select = ['dom:pml', 'dom:air', 'dom:disc'];
  const p = await prepareRun(s, {}), y0 = p.mesh.entities.boundaries.map((b: Any, i: number) => [b.id, i] as const).filter(([, i]) => {
    const kf = 3, F = p.mesh.facets; let any = false;
    for (let e = 0; e < F.boundary.length; e++) if (F.boundary[e] === i) { any = true; for (let a = 0; a < kf; a++) if (Math.abs(p.mesh.nodes[2 * F.conn[kf * e + a]! + 1]!) > 1e-9) return false; }
    return any;
  }).map(([id]) => id);
  assert.ok(y0.length >= 3, 'boundaries on the plane');
  s.physics[0].bcs.push({ id: 'plane', type: 'pec', select: y0 });
  const out = await solve(s);
  assert.ok(Math.abs(x(out.scalars.f_0.value) / r.x_re - 1) < 1e-4);
  assert.ok(Math.abs(out.scalars.Q_0.value / r.Q - 1) < 1e-2);
  s.studies[0].settings.nModes = 2;
  const two = await solve(s);
  assert.ok(Math.abs(two.scalars.f_1.value / two.scalars.f_0.value - 1) > 1e-3, 'one mode per order');
});

test('library index at the frequency of the mode: first order agrees with a new search there', async () => {
  const um = 1e-6, mk = (k: number) => { const s = spec({ ro: 0.8 * um, n: 0, ref: 'materials/silicon', pol: 'TM', k, nModes: 2, h: 0.2 * um, hc: 0.06 * um, gap: 0.8 * um, d: 0.8 * um }); return s; };
  const a = await solve(mk((2 * Math.PI) / (1.5 * um)), 293.15);
  assert.ok(a.scalars.fDispersive_0, 'the index of silicon changes with wavelength');
  const f = a.scalars.fDispersive_0.value, b = await solve(mk((2 * Math.PI * f) / C0), 293.15);
  const near = [0, 1].map((i) => b.scalars[`f_${i}`].value).sort((u, v) => Math.abs(u - f) - Math.abs(v - f))[0]!;
  assert.ok(Math.abs(a.scalars.f_0.value / near - 1) > 1e-4, 'the correction is not small');
  assert.ok(Math.abs(near / f - 1) < 0.05 * Math.abs(a.scalars.f_0.value / near - 1), `${near} vs ${f}, uncorrected ${a.scalars.f_0.value}`);
  assert.ok(a.notes.some((n: string) => n.includes('material values are those at the search frequency')));
});

test('library index: QDispersive is the exact Q of a dispersive disc, and a note says to use it', async () => {
  const um = 1e-6, X = read('validation/optics/disc_dispersive_roots.json'), R = X.R_um * um;
  for (const [pol, m] of [['TM', 5], ['TE', 6]] as const) {
    const r = X.roots.find((v: Any) => v.pol === pol && v.m === m), k = r.x_re / R, lam = (2 * Math.PI) / k;
    const p = await prepareRun(spec({ ro: R, n: 0, ref: 'materials/silicon', pol, k, nModes: 2, h: lam / 10, hc: lam / 36, gap: lam / 2, d: lam / 2 }), { T: 293.15 } as Any) as Any;
    const t = X.n_table[40];
    assert.ok(Math.abs(p.materialsAt(t[0] * um, []).core.n - t[1]) < 1e-9, 'silicon index of the library changed: renew n_table and run validation/optics/disc_dispersive.py');
    const s = await registry['emw-2d']!.run(p) as Any;
    assert.ok(Math.abs(s.scalars.QDispersive_0.value / r.Q - 1) < 2e-3, `${pol} ${m}: ${s.scalars.QDispersive_0.value} vs ${r.Q}`);
    assert.ok(Math.abs(s.scalars.Q_0.value / r.Q_held - 1) < 2e-3 && Math.abs(r.Q / r.Q_held - 1) > 0.04);
    assert.ok(s.notes.some((n: string) => n.startsWith('resonances: use QDispersive')));
  }
});

test('open edges without a layer, a coarse mesh and a missing mesh block are not silent', async () => {
  const r = D.roots.find((v: Any) => v.pol === 'TM' && v.m === 9), whole = disc('TM', r.x_re, 2), says = (s: Any, t: string) => s.notes.some((n: string) => n.includes(t));
  const a = await solve(whole);
  assert.ok(!says(a, 'act as mirrors') && !says(a, 'mesh is coarse'));
  // top layer cut away
  const lam = (2 * Math.PI) / r.x_re, g = 1 + lam / 2, b = disc('TM', r.x_re, 2);
  b.geometry.features[0].settings = { center: q([0, -lam / 4]), size: q([2 * g + lam, 2 * g + lam / 2]) };
  const o = await solve(b), n = o.notes.find((t: string) => t.includes('act as mirrors'));
  assert.ok(n && /top/.test(n) && !/bottom|left|right/.test(n), n);
  assert.ok(Math.abs(o.scalars.Q_0.value / r.Q - 1) > 0.05, 'the case matters');
  const c = await solve(disc('TM', r.x_re, 2, 4));
  assert.ok(says(c, 'mesh is coarse'));
  const none = disc('TM', r.x_re, 2); delete none.mesh;
  await assert.rejects(solve(none), /mesh is too coarse for a quality factor/);
});

test('a metal is judged by the mesh at its surface: a coarse inside does not stop the run and does not change Q', async () => {
  // metal core, radius 0.5, in a shell of index 3, radius 1
  const mk = (hm: number) => {
    const s = spec({ ri: 0.5, ro: 1, n: 3, pol: 'TE', k: 2.2, nModes: 1, h: 0.36, hc: 0.1, gap: 1.4, d: 1.4 });
    s.materials[0].select = s.materials[0].select.filter((d: string) => d !== 'dom:ci');
    s.materials.push({ id: 'metal', override: { n: 0.5, kappa: 10 }, select: ['dom:ci'] }); s.mesh.refine.push({ select: ['dom:ci'], h: q(hm) });
    return s;
  };
  const p = await prepareRun(mk(0.4), {}) as Any, m = elementsPerWavelength(p.mesh, media(p, 'emw', { wavelength: true }), 2.2).find((v) => v.id === 'dom:ci')!;
  assert.ok(m.metal && m.n > 1);
  const a = await solve(mk(0.03)), b = await registry['emw-2d']!.run(p) as Any;
  assert.ok(Math.abs(b.scalars.Q_0.value / a.scalars.Q_0.value - 1) < 1e-2, `${b.scalars.Q_0.value} vs ${a.scalars.Q_0.value}`);
  assert.ok(b.notes.some((n: string) => n.includes('mesh is coarse') && n.includes('dom:ci')));
});

test('TE surface wave on a metal: mesh too coarse for it stops or warns, a fine one is silent and right', async () => {
  // rods of radius 1 in vacuum, exact roots of J_m and H_m, H_z and (1/eps) dH_z/dr continuous: [n, kappa, kR, Q]
  const near: number[] = [0.002, 1.05, 1.7864779604258596, 27.43166555346175], mid = [0.02, 1.15, 2.322396521488417, 8.730792665976523], far = [0.02, 1.3, 2.908521691754308, 9.807993880059902];
  const rod = ([n, kappa, k]: number[], per: number, pol: 'TM' | 'TE' = 'TE', out = per) => { const lam = (2 * Math.PI) / k!; return spec({ ro: 1, n: n!, kappa: kappa!, pol, k: k! * 1.003, nModes: 3, h: lam / out, hc: lam / kappa! / per, gap: 0.4 * lam, d: 0.5 * lam }); };
  const warns = (s: Any) => s.notes.some((t: string) => t.includes('mesh is coarse') && t.includes('surface wave of dom:co against dom:air'));
  // Re eps -1.10: the surface wave is 3.2 times shorter than the wave in vacuum
  await assert.rejects(solve(rod(near, 6.7)), /surface wave of dom:co against dom:air 2/);
  assert.ok(warns(await solve(rod(near, 10))));
  // Re eps -1.32 and -1.7
  assert.ok(warns(await solve(rod(mid, 7)))); assert.ok(warns(await solve(rod(far, 6))));
  for (const [c, per] of [[near, 28], [mid, 14], [far, 10]] as Array<[number[], number]>) {
    const s = await solve(rod(c, per, 'TE', 7)), e = Math.min(...s.wave2d.resonances.modes.map((m: Any) => Math.hypot(x(m.f) / c[2]! - 1, m.Q / c[3]! - 1)));
    assert.ok(!s.notes.some((t: string) => t.includes('mesh is coarse')), s.notes.join('\n')); assert.ok(e < 2e-2, `${c}: ${e}`);
  }
  // not counted in TM (the rod has no resonance there) and between dielectrics; no length where the permittivities cancel
  await assert.rejects(solve(rod(near, 6.7, 'TM')), /no resonance found/);
  const p = await prepareRun(rod([0, 1, 2], 8), {}) as Any, md = media(p, 'emw', { wavelength: true }); assert.equal(elementsPerSurfaceWave(p.mesh, md, 2)[0]!.n, 0);
  assert.ok(!(await solve(disc('TE', 2.5, 2))).notes.some((t: string) => t.includes('surface wave')));
});

test('thin gap between metals: a note where the mesh check is silent, none in TM and between dielectrics', async () => {
  const has = (s: Any) => s.notes.some((t: string) => t.includes('thin gap between metals')), silent = (s: Any) => !s.notes.some((t: string) => t.includes('mesh is coarse'));
  // metal of index 0.02 - 2j: core of radius 0.5, vacuum gap of 0.05, shell to radius 1; m = 6, exact kR 2.19872, Q 5.5046
  const lam = (2 * Math.PI) / 2.19872, s = spec({ ri: 0.55, ro: 1, n: 0.02, kappa: 2, pol: 'TE', k: 2.19872 * 1.003, nModes: 8, h: lam / 8, hc: lam / 16, gap: 0.4 * lam, d: 0.5 * lam });
  s.geometry.features.push({ id: 'cc', type: 'circle', settings: { center: q([0, 0]), radius: q(0.5) } }, { id: 'slit', type: 'difference', settings: { base: 'ci', tools: ['cc'], keepTools: true } });
  for (const l of [s.materials[0].select, s.physics[0].select]) l.splice(l.indexOf('dom:ci'), 1, 'dom:slit');
  s.materials.push({ id: 'metal', override: { n: 0.02, kappa: 2 }, select: ['dom:cc'] }); s.physics[0].select.push('dom:cc'); s.mesh.refine.push({ select: ['dom:cc'], h: q(lam / 16) });
  const r = await solve(s);
  assert.ok(silent(r) && has(r), r.notes.join('\n'));
  assert.ok(r.wave2d.resonances.modes.some((m: Any) => Math.abs(x(m.f) / 2.19872 - 1) < 0.08 && Math.abs(m.Q / 5.5046 - 1) < 0.15));
  // metal core in a shell of index 3: the same model in both polarisations
  for (const pol of ['TE', 'TM'] as const) {
    const c = spec({ ri: 0.5, ro: 1, n: 3, pol, k: 2.2, nModes: 1, h: 0.36, hc: 0.1, gap: 1.4, d: 1.4 });
    c.materials[0].select = c.materials[0].select.filter((d: string) => d !== 'dom:ci'); c.materials.push({ id: 'metal', override: { n: 0.5, kappa: 10 }, select: ['dom:ci'] }); c.mesh.refine.push({ select: ['dom:ci'], h: q(0.04) });
    const o = await solve(c); assert.ok(silent(o), o.notes.join('\n')); assert.equal(has(o), pol === 'TE', pol);
  }
  const d = await solve(disc('TE', 2.5, 2)); assert.ok(silent(d) && !has(d));
});

test('gold-like shell on an adequate mesh stays without a mesh warning', async () => {
  // core of index 1.5, radius 0.8, in a shell of index 0.52 - 10.7j, radius 1; m = 2, exact kR 2.33250, Q 108.299
  const s = spec({ ri: 0.8, ro: 1, n: 0.52, kappa: 10.7, pol: 'TE', k: 2.335, nModes: 2, h: 0.3, hc: 0.036, gap: 1.1, d: 1.35 });
  s.materials[0].select = s.materials[0].select.filter((d: string) => d !== 'dom:ci'); s.materials.push({ id: 'glass', override: { n: 1.5 }, select: ['dom:ci'] });
  s.mesh.refine.push({ select: ['dom:ci'], h: q(0.2) });
  const r = await solve(s), m = r.wave2d.resonances.modes[0];
  assert.ok(!r.notes.some((t: string) => t.includes('mesh is coarse')), r.notes.join('\n'));
  assert.ok(Math.abs(x(m.f) / 2.33250417676991 - 1) < 2e-3 && Math.abs(m.Q / 108.29872882591494 - 1) < 1e-2, `${x(m.f)} ${m.Q}`);
});

test('input that cannot be solved stops with a message', async () => {
  const s = disc('TM', 2.5, 2);
  delete s.studies[0].settings.shift;
  assert.ok(wave2dReadiness(s, 'w', 'emw').some((r) => r.includes('settings.shift')));
  const p = await prepareRun(s, {});
  await assert.rejects(async () => registry['emw-2d']!.run(p), /frequency near the expected resonance/);
  const t = disc('TM', 2.5, 2); t.physics[0].bcs.push({ id: 'open', type: 'scattering', select: ['bnd:outer.left'] });
  assert.ok(wave2dReadiness(t, 'w', 'emw').some((r) => r.includes("'scattering'")));
});

test('complex search: one that is not done at the usual size says so, and goes on where it may; a settled one keeps every bit', () => {
  // -u'' on 400 points with a loss in the last tenth
  const n = 400, rp = new Int32Array(n + 1), ci: number[] = [], re: number[] = [], im: number[] = [], mass: number[] = [];
  for (let i = 0; i < n; i++) { for (const j of [i - 1, i, i + 1]) if (j >= 0 && j < n) { ci.push(j); re.push(i === j ? 2 : -1); im.push(i === j && i >= 360 ? 1e-4 : 0); mass.push(i === j ? 1 : 0); } rp[i + 1] = ci.length; }
  const pat = { n, nnz: ci.length, rowptr: rp, colidx: Int32Array.from(ci) } as Parameters<typeof complexShiftInvert>[0]['pat'];
  const p = { pat, sym: analyze(pat), K: { re: Float64Array.from(re), im: Float64Array.from(im) }, M: { re: Float64Array.from(mass), im: new Float64Array(ci.length) } };
  const run = (maxBasis: number, limit?: number) => complexShiftInvert(p, { sigma: 0.1, nWant: 6, tol: 1e-9, maxBasis, ...(limit ? { limit } : {}) });
  const short = run(12), more = run(12, 120), full = run(120);
  assert.ok(!short.converged && short.worst > 1e-9 && short.basis === 12);
  assert.ok(more.converged && more.worst <= 1e-9 && more.basis > 12);
  const kept = run(120, 180);
  assert.deepEqual([kept.basis, kept.pairs.map((x) => x.lambda)], [full.basis, full.pairs.map((x) => x.lambda)]);
  more.pairs.forEach((x, k) => assert.ok(Math.hypot(x.lambda[0] - full.pairs[k]!.lambda[0], x.lambda[1] - full.pairs[k]!.lambda[1]) < 1e-12));
});
