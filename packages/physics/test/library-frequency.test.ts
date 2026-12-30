// SPDX-License-Identifier: GPL-3.0-or-later
// Library values that depend on the frequency are read at the frequency of the study, at each step of a wave study.
// Known answers: a guide filled with a laminate whose permittivity and loss tangent the library gives as a table over
// 1 to 10 GHz, S21 = exp(-gamma L), gamma^2 = (pi / a)^2 - k0^2 eps (1 - j tan d); the resonance of a filled box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultLibrary } from '@amp/materials/node';
import { C0, S, c, rect, runSpec, stackSpec, type C } from './em3d-common.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';

type Any = any;
const A = 25.4e-3, B = 12.7e-3, L = 10e-3, REF = 'materials/bt-hl832nx';
// the table of the library file, linear between its points
const lin = (y: number[]) => (f: number): number => { const g = f / 1e9; return g <= 5 ? y[0]! + (y[1]! - y[0]!) * (g - 1) / 4 : y[1]! + (y[2]! - y[1]!) * (g - 5) / 5; };
const er = lin([4.9, 4.8, 4.7]), td = lin([0.011, 0.011, 0.012]);
const s21 = (f: number, e = er(f), t = td(f)): C => {
  const k0 = 2 * Math.PI * f / C0, re = (Math.PI / A) ** 2 - k0 * k0 * e, im = k0 * k0 * e * t, m = Math.hypot(re, im), a = Math.sqrt((m + re) / 2), b = im / (2 * a);
  return [Math.exp(-a * L) * Math.cos(b * L), -Math.exp(-a * L) * Math.sin(b * L)];
};
const guide = (f: number | number[], mat: Any = {}, hmax = 2.5): Any => stackSpec({ features: [rect('g', [0, 25.4], [0, 12.7])], layers: [['a', 10, ['g']]], hmax, f, materials: [{ id: 'm', select: ['dom:g'], ref: REF, ...mat }],
  bcs: [{ id: 'w', type: 'pec', select: ['left', 'right', 'top', 'bottom'].map((x) => `bnd:g.${x}`) }, { id: 'p1', type: 'port', select: ['bnd:st.bottom'] }, { id: 'p2', type: 'port', select: ['bnd:st.top'] }] });
const off = (a: C, b: C): number => c.abs(c.sub(a, b));

test('filled guide: each frequency has the permittivity and loss of its own', async () => {
  const fs = [4e9, 7e9, 10e9], all = await runSpec(guide(fs));
  for (const [i, f] of fs.entries()) {
    const got: C = [all.v(`S21_re_${i}`), all.v(`S21_im_${i}`)], one = await runSpec(guide(f));
    assert.ok(off(got, s21(f)) < 2e-3, `${f}: ${got} ${s21(f)}`);
    assert.ok(off(got, S(one, 'S21')) < 1e-12, 'the same frequency alone');
    if (i) assert.ok(off(got, s21(f, er(fs[0]!))) > 5e-3, 'the value of the first frequency would be seen');
    assert.ok((one.notes ?? []).length === 0 || !(one.notes ?? []).some((n) => /could not be read/.test(n)));
  }
  const lib = defaultLibrary(); assert.deepEqual(studyReadiness(guide(fs) as never, undefined, { library: lib }).reasons, []);
  // outside the table nothing is extended
  await assert.rejects(runSpec(guide([4e9, 12e9])), /no permittivity at 12 GHz: .*f = 12 GHz outside the table range|eps_r.*12 GHz outside the table range/);
});

test('a value of the model wins; notes; studies that read their materials once', async () => {
  const own = await runSpec(guide([4e9, 10e9], { override: { eps_r: { value: 3, unit: '1' }, tan_delta: { value: 0.02, unit: '1' } } }));
  assert.ok(off([own.v('S21_re_1'), own.v('S21_im_1')], s21(10e9, 3, 0.02)) < 2e-3);
  const p = await prepareRun(guide(3e9) as Any); assert.ok(Math.abs(p.materials.m!.eps_r! - er(3e9)) < 1e-12);
  assert.ok(p.notes.some((n) => /^material 'm' .*: eps_r depends on the frequency; 4\.85 is the value at 3 GHz$/.test(n)), p.notes.join('\n'));
  // a solid with an electrode: one frequency has a value, several stop with the reason
  const solid = (f: number[]): Any => ({ ...guide(1e9), physics: [{ id: 'q', type: 'elastic', select: ['dom:g'], settings: { model: '3d' }, bcs: [{ id: 'x', type: 'fixed', select: ['bnd:st.bottom'] }] }, { id: 'p', type: 'electrostatics', select: ['dom:g'], bcs: [{ id: 'g0', type: 'ground', select: ['bnd:st.bottom'] }, { id: 't', type: 'terminal', select: ['bnd:st.top'], settings: { V: '1 V' } }] }],
    couplings: [{ id: 'z', type: 'piezoelectric', from: 'q', to: 'p' }], studies: [{ id: 's', type: 'frequency', physics: ['q', 'p'], settings: { values: f.map((x) => `${x} Hz`) } }] });
  const one = await prepareRun(solid([2e9]) as Any); assert.ok(Math.abs(one.materials.m!.eps_r! - er(2e9)) < 1e-12);
  const two = await prepareRun(solid([2e9, 3e9]) as Any); assert.match(two.missing!.m!.eps_r!, /depends on the frequency, and this solver reads its materials once for all 2 frequencies/);
});

test('box filled with the laminate: read at the search frequency, and said', async () => {
  const box = (shift: string): Any => { const s = guide(1e9); s.physics[0].bcs = [{ id: 'w', type: 'pec', select: ['bnd:g.left', 'bnd:g.right', 'bnd:g.top', 'bnd:g.bottom', 'bnd:st.bottom', 'bnd:st.top'] }]; s.materials[0].override = { mu_r: { value: 1, unit: '1' } }; s.studies = [{ id: 'e', type: 'eigen', physics: [s.physics[0].id], settings: { nModes: 1, shift } }]; return s; };
  // box of 25.4 x 12.7 x 10 mm: the mode next to each search frequency, with one half wave along the 25.4 mm and one along the other side
  for (const [f, side] of [[5e9, B], [7.5e9, L]] as const) {
    const k = Math.PI * Math.hypot(1 / A, 1 / side);
    const ctx = await prepareRun(box(`${f} Hz`) as Any), sol = await runStudy(ctx as Any, { studyId: 'e' });
    const want = C0 * k / (2 * Math.PI * Math.sqrt(er(f)));
    assert.ok(Math.abs(sol.scalars.f_0!.value / want - 1) < 3e-3, `${sol.scalars.f_0!.value} ${want}`);
    assert.ok(ctx.notes.some((n) => /eps_r depends on the frequency; .* is the value at the search frequency .* GHz, also for modes at other frequencies/.test(n)), ctx.notes.join('\n'));
  }
  // no search frequency: the reason, not a guess
  const none = box('5 GHz'); delete none.studies[0].settings.shift; none.physics[0].settings = { ...none.physics[0].settings, permittivity: 'low-frequency' };
  assert.match(String((await prepareRun(none as Any).catch((e) => ({ missing: { m: { eps_r: e.message } } }))).missing!.m!.eps_r), /depends on the frequency, and this study gives none|no search frequency/);
});

test('the same in the plane: a strip between metal plates, each frequency with its own value', async () => {
  // TEM wave between plates (H out of the plane) through 10 mm of the laminate: exp(-j k0 sqrt(eps (1 - j tan d)) L)
  const fs = [2e9, 5e9, 10e9], spec: Any = { schema: 'amp-spec/0', id: 'p', title: 'p', geometry: { dim: 2, features: [rect('g', [0, 10], [0, 2])] }, materials: [{ id: 'm', select: ['dom:g'], ref: REF }],
    physics: [{ id: 'w', type: 'emw-2d', select: ['dom:g'], settings: { polarization: 'TE' }, bcs: [{ id: 'm1', type: 'pec', select: ['bnd:g.top', 'bnd:g.bottom'] }, { id: 'p1', type: 'port', select: ['bnd:g.left'] }, { id: 'p2', type: 'port', select: ['bnd:g.right'] }] }],
    studies: [{ id: 'fd', type: 'frequency', physics: ['w'], settings: { values: fs.map((f) => `${f} Hz`) } }], mesh: { size: { hmax: '0.5 mm', grading: { value: 0.6, unit: '1' } } } };
  const s = await runSpec(spec);
  for (const [i, f] of fs.entries()) {
    const k0 = 2 * Math.PI * f / C0, q = Math.hypot(1, td(f)), n = Math.sqrt(er(f) * (q + 1) / 2), kap = Math.sqrt(er(f) * (q - 1) / 2);
    const want = c.exp([-k0 * kap * L, -k0 * n * L]), got: C = [s.v(`S21_re_${i}`), s.v(`S21_im_${i}`)];
    assert.ok(off(got, want) < 1e-3, `${f}: ${got} ${want}`);
  }
});
