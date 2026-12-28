// SPDX-License-Identifier: GPL-3.0-or-later
// Plane wave on a sphere against the Mie series (C. F. Bohren and D. R. Huffman, Absorption and Scattering of Light by
// Small Particles, Wiley 1983, ch. 4; written here): metal, lossless and lossy sphere, round matched layer, a quarter solved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
type Any = any;
import { studyReadiness } from '../src/index.ts';
import { C0, c, circle, rect, runSpec, type C } from './em3d-common.ts';

/** Efficiencies (scattering, extinction, backscatter) of a sphere of size x and index m (time factor exp(-i w t)); m null: metal. */
function mie(x: number, m: C | null): { sca: number; ext: number; back: number } {
  const N = Math.ceil(x + 4 * Math.cbrt(x) + 8), M = N + 30, psi = [Math.sin(x), Math.sin(x) / x - Math.cos(x)], chi = [Math.cos(x), Math.cos(x) / x + Math.sin(x)];
  // psi by downward recurrence, chi upward; D = psi' / psi of m x downward
  const down = new Float64Array(M + 2); down[M] = 1e-300; for (let n = M; n > 0; n--) down[n - 1] = ((2 * n + 1) / x) * down[n]! - down[n + 1]!;
  const scale = psi[0]! / down[0]!, D: C[] = []; D[M] = [0, 0]; const mx = m && c.mul(m, [x, 0]);
  if (mx) for (let n = M; n > 0; n--) { const q = c.div([n, 0], mx); D[n - 1] = c.sub(q, c.div([1, 0], c.add(D[n]!, q))); }
  let sca = 0, ext = 0, back: C = [0, 0];
  for (let n = 1; n <= N; n++) {
    const p = down[n]! * scale, p1 = down[n - 1]! * scale; if (n > 1) chi[n] = ((2 * n - 1) / x) * chi[n - 1]! - chi[n - 2]!;
    const xi: C = [p, -chi[n]!], xi1: C = [p1, -chi[n - 1]!], dp = p1 - (n * p) / x, dxi = c.sub(xi1, c.mul([n / x, 0], xi));
    let a: C, b: C;
    if (!m) { a = c.div([dp, 0], dxi); b = c.div([p, 0], xi); }
    else { const f = (u: C): C => { const g = c.add(u, [n / x, 0]); return c.div(c.sub(c.mul(g, [p, 0]), [p1, 0]), c.sub(c.mul(g, xi), xi1)); }; a = f(c.div(D[n]!, m)); b = f(c.mul(m, D[n]!)); }
    sca += (2 * n + 1) * (c.abs(a) ** 2 + c.abs(b) ** 2); ext += (2 * n + 1) * (a[0] + b[0]); back = c.add(back, c.mul([(2 * n + 1) * (n % 2 ? -1 : 1), 0], c.sub(a, b)));
  }
  return { sca: (2 / x ** 2) * sca, ext: (2 / x ** 2) * ext, back: c.abs(back) ** 2 / x ** 2 };
}

/** Quarter of a sphere of radius a (mm) in shells of air and matched layer; the wave runs along z, field along x. */
const model = (o: { a: number; gap: number; pml: number; h: number; hIn: number; f: number; eps?: number; tan?: number; sectors?: number; /** centre on the z axis, mm */ z0?: number; /** ring-shaped hole in the air: with a condition or bare */ hole?: 'pmc' | 'bare' }) => {
  const R = o.a + o.gap, T = R + o.pml, z0 = o.z0 ?? 0, disk = (id: string, r: number) => [circle(`${id}c`, r, [0, z0]), { id: `${id}h`, type: 'rect', settings: { size: { value: [r * 1.2, r * 2.4], unit: 'mm' }, center: { value: [r * 0.6, z0], unit: 'mm' } } }, { id, type: 'intersection', settings: { inputs: [`${id}h`, `${id}c`] } }];
  const solid = o.eps !== undefined, doms = [...(solid ? ['ball'] : []), 'air', 'layer'];
  return { schema: 'amp-spec/0', id: 'mie', title: 'mie', geometry: { dim: 3, features: [...disk('t', T), ...disk('r', R), ...disk('r2', R), ...disk('ball', o.a), { id: 'layer', type: 'difference', settings: { base: 't', tools: ['r2'] } }, ...(o.hole ? [rect('hole', [22, 30], [24, 32])] : []), { id: 'air', type: 'difference', settings: { base: 'r', tools: ['ball', ...(o.hole ? ['hole'] : [])], keepTools: solid } },
    { id: 's', type: 'revolve', settings: { sketch: ['layer', 'air'], angle: '90 deg', ...(o.sectors ? { sectors: o.sectors } : {}) } }] },
    materials: [{ id: 'vac', select: ['dom:air.s', 'dom:layer.s'], override: { eps_r: { value: 1, unit: '1' } } }, ...(solid ? [{ id: 'glass', select: ['dom:ball.s'], override: { eps_r: { value: o.eps, unit: '1' }, tan_delta: { value: o.tan ?? 0, unit: '1' } } }] : [])],
    physics: [{ id: 'em', type: 'emw', select: doms.map((d) => `dom:${d}.s`), bcs: [{ id: 'sy', type: 'pmc', select: doms.map((d) => `bnd:${d}.s.start`), settings: { symmetry: true } }, { id: 'sx', type: 'pec', select: doms.map((d) => `bnd:${d}.s.end`), settings: { symmetry: true } },
      ...(solid ? [] : [{ id: 'metal', type: 'pec', select: ['bnd:ballc.edge.s'] }]), { id: 'o', type: 'pml', select: ['dom:layer.s'], settings: { shape: 'sphere', center: { value: [0, 0, z0], unit: 'mm' } } }, ...(o.hole === 'pmc' ? [{ id: 'hw', type: 'pmc', select: ['left', 'right', 'top', 'bottom'].map((e) => `bnd:hole.${e}.s`) }] : []), { id: 'w', type: 'plane-wave', select: ['dom:air.s', 'dom:layer.s'], settings: { direction: { value: [0, 0, 1], unit: '1' }, polarization: { value: [1, 0, 0], unit: '1' }, amplitude: '1 V/m' } }] }],
    studies: [{ id: 'fd', type: 'frequency', physics: ['em'], settings: { values: [`${o.f} Hz`] } }], mesh: { size: { hmax: `${o.h} mm` }, ...(solid ? { refine: [{ select: ['dom:ball'], h: `${o.hIn} mm` }] } : {}) } };
};

test('Mie series: Rayleigh limit and the printed example of Bohren and Huffman', () => {
  assert.ok(Math.abs(mie(0.02, null).sca / ((10 / 3) * 0.02 ** 4) - 1) < 1e-3);
  // appendix A: radius 0.525 um, 0.6328 um, m = 1.55: 3.10543, 3.10543, 2.92534
  const M = mie((2 * Math.PI * 0.525) / 0.6328, [1.55, 0]);
  assert.ok(Math.abs(M.sca - 3.10543) < 1e-5 && Math.abs(M.ext - 3.10543) < 1e-5 && Math.abs(M.back - 2.92534) < 1e-5);
});

test('scattering, extinction, absorption and backscatter of a sphere against the Mie series', async () => {
  // measured with cells of 16 mm (11 mm): total cross-sections 2e-4 to 8e-4 (2e-4 to 4e-4), backscatter 5e-4 metal, 7e-3 to 9e-3 (5e-3) dielectric
  const f = C0 / 0.1, a = 20, x = (2 * Math.PI * a) / 100, A = Math.PI * (a / 1e3) ** 2;
  for (const g of [{}, { eps: 4, tan: 0.1 }] as Array<{ eps?: number; tan?: number }>) {
    const r = Math.sqrt(4 * Math.hypot(1, 0.1)), t = Math.atan(0.1) / 2, M = mie(x, g.eps ? [r * Math.cos(t), r * Math.sin(t)] : null);
    const s = await runSpec(model({ a, gap: 20, pml: 30, h: 16, hIn: 8, f, ...g })), off = (n: string, v: number) => Math.abs(s.v(n) / A / v - 1);
    assert.ok(off('sigma_sca', M.sca) < 2e-3 && off('sigma_ext', M.ext) < 2e-3 && off('rcs_back', M.back) < 0.015);
    if (g.eps) assert.ok(off('sigma_abs', M.ext - M.sca) < 2e-3); else assert.equal(s.v('sigma_abs'), 0);
    // the table over directions holds the backscatter at theta = 180 degrees
    const F = s.wave3d.perFrequency[0].farField; assert.ok(Math.abs(F.rcs[(F.theta.length - 1) * F.phi.length] / s.v('rcs_back') - 1) < 1e-3);
  }
});

test('far field does not depend on where the model stands; a bare hole belongs to the scatterer', async () => {
  const f = C0 / 0.1, a = 150 / (2 * Math.PI), A = Math.PI * (a / 1e3) ** 2, M = mie(1.5, null);
  // 20 wavelengths from the origin of coordinates
  const s = await runSpec(model({ a, gap: 22, pml: 28, h: 16, hIn: 10, f, z0: 2000 })), F = s.wave3d.perFrequency[0].farField;
  assert.ok(Math.abs(s.v('sigma_sca') / A / M.sca - 1) < 3e-3 && Math.abs(s.v('sigma_ext') / A / M.ext - 1) < 3e-3 && Math.abs(s.v('rcs_back') / A / M.back - 1) < 0.01);
  assert.ok(Math.abs(F.rcs[0] / s.v('rcs_fwd') - 1) < 1e-9 && Math.abs(F.rcs[(F.theta.length - 1) * F.phi.length] / s.v('rcs_back') - 1) < 1e-9);
  const [h, b] = [await runSpec(model({ a: 15, gap: 35, pml: 28, h: 14, hIn: 8, f, hole: 'pmc' })), await runSpec(model({ a: 15, gap: 35, pml: 28, h: 14, hIn: 8, f, hole: 'bare' }))];
  for (const n of ['sigma_sca', 'sigma_ext', 'rcs_back', 'rcs_fwd']) assert.ok(Math.abs(b.v(n) / h.v(n) - 1) < 1e-9, n);
  assert.ok(Math.abs(h.v('sigma_sca') / h.v('sigma_ext') - 1) < 5e-3);
  // what the run refuses, readiness says before it
  const bad = model({ a: 15, gap: 35, pml: 28, h: 14, hIn: 8, f }) as Any; bad.physics[0].bcs.at(-1).settings.polarization.value = [1, 0, 0.2];
  assert.match(studyReadiness(bad, 'fd').reasons.join(' '), /polarization must be normal to the direction/);
});

test('scatterer on a real ground: half of the cross-sections of the mirrored whole, nothing below', async () => {
  const half = (symmetry: boolean) => {
    const m = model({ a: 20, gap: 22, pml: 28, h: 16, hIn: 9, f: C0 / 0.1, eps: 4, tan: 0.3 }) as Any, d = ['ball', 'air', 'layer'];
    for (const q of m.geometry.features) if (/h$/.test(q.id)) { const v = q.settings.size.value; v[1] /= 2; q.settings.center.value[1] = v[1] / 2; }
    m.geometry.features.at(-1).settings.angle = '180 deg';
    const b = m.physics[0].bcs, w = b.at(-1).settings; w.direction.value = [1, 0, 0]; w.polarization.value = [0, 0, 1];
    b.splice(0, 2, { id: 'cut', type: 'pmc', select: d.flatMap((x) => [`bnd:${x}.s.start`, `bnd:${x}.s.end`]), settings: { symmetry: true } }, { id: 'ground', type: 'pec', select: ['th', 'rh', 'ballh'].map((x) => `bnd:${x}.bottom.s`), settings: { symmetry } });
    return m;
  };
  const whole = await runSpec(half(true)), g = await runSpec(half(false)), F = g.wave3d.perFrequency[0].farField, np = F.phi.length, mid = (F.theta.length - 1) / 2;
  const t = Math.atan(0.3) / 2, r = Math.sqrt(4 * Math.hypot(1, 0.3)), M = mie((2 * Math.PI * 20) / 100, [r * Math.cos(t), r * Math.sin(t)]), A = Math.PI * 0.02 ** 2;
  assert.ok(Math.abs(whole.v('sigma_ext') / A / M.ext - 1) < 5e-3);
  for (const n of ['sigma_sca', 'sigma_ext', 'sigma_abs']) assert.ok(Math.abs((2 * g.v(n)) / whole.v(n) - 1) < 1e-9, n);
  assert.ok(Math.abs(g.v('sigma_ext') / (g.v('sigma_sca') + g.v('sigma_abs')) - 1) < 5e-3);
  assert.ok(F.rcs[(mid - 1) * np] > 0); for (let o = (mid + 1) * np; o < F.rcs.length; o++) assert.equal(F.rcs[o], 0);
});
