// SPDX-License-Identifier: GPL-3.0-or-later
// Driven waves in the plane: line current (Hankel function, power), absorbing ring (measured reflection, cylinder series),
// media that follow a formula (closed forms), incoming beam and absorbing strip (diffraction integral).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun } from '../src/index.ts';
import { cylinderSpec, circle, log, probeC, rect, ref, run, sc } from './wave2d-common.ts';

const q = (v: number | number[], unit: string) => ({ value: v, unit });
const MU0 = 1.25663706127e-6, C0 = 299792458, W = 2 * Math.PI * C0;
/** J0 and Y0 from their integrals over an angle (midpoint rule) and, for Y0, a decaying tail. */
function j0y0(x: number): [number, number] {
  const n = 4000;
  let j = 0, y = 0;
  for (let i = 0; i < n; i++) { const t = (Math.PI * (i + 0.5)) / n; j += Math.cos(x * Math.sin(t)); y += Math.sin(x * Math.sin(t)); }
  const top = Math.asinh(40 / x), m = 20000;
  let tail = 0;
  for (let i = 0; i < m; i++) tail += Math.exp(-x * Math.sinh((top * (i + 0.5)) / m));
  return [j / n, y / n - (2 / Math.PI) * tail * (top / m)];
}

/** Line current of 2 A in vacuum (wavelength 1 m), circle of radius 1.5 m with a ring of 0.5 m. */
function lineSpec(o: { h: number; R0?: number; at?: [number, number]; pol?: string; ring?: boolean }) {
  return {
    schema: 'amp-spec/0', id: 'w2d-line', title: 'line current',
    geometry: { dim: 2, features: [circle('outer', 2), circle('inner', 1.5), circle('inner2', 1.5), { id: 'pml', type: 'difference', settings: { base: 'outer', tools: ['inner2'] } }] },
    materials: [{ id: 'vac', override: { n: 1 }, select: ['dom:pml', 'dom:inner'] }],
    physics: [{ id: 'w', type: 'emw-2d', select: ['dom:pml', 'dom:inner'], settings: { polarization: o.pol ?? 'TM' } as Record<string, unknown>,
      bcs: [{ id: 'absorb', type: 'pml', select: ['dom:pml'], settings: { ...(o.ring === false ? {} : { center: [q(0, 'm'), q(0, 'm')] }), ...(o.R0 ? { R0: o.R0 } : {}) } },
        { id: 'wire', type: 'line-current', select: ['dom:inner'], settings: { at: (o.at ?? [0, 0]).map((v) => q(v, 'm')), I: q(2, 'A') } }] }],
    mesh: { size: { hmax: q(o.h, 'm') } },
    studies: [{ id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: [q(1, 'm')] } }],
  };
}
/** Largest error against -(w mu0 I / 4) H0^(2)(k r) at 0.4 to 1.4 m from the current, relative to the field there. */
async function lineError(s: Record<string, unknown>, at: [number, number]) {
  const { sol, mesh } = await run(s);
  let e = 0;
  for (let i = 0; i < 24; i++) {
    const r = 0.4 + (i % 6) * 0.2, a = i * 2.4, x = at[0] + r * Math.cos(a), y = at[1] + r * Math.sin(a);
    if (Math.hypot(x, y) > 1.45) continue;
    const [j, yy] = j0y0(2 * Math.PI * r), f = -(W * MU0 * 2) / 4, v = probeC(mesh, sol, 'Ez', x, y);
    e = Math.max(e, Math.hypot(v[0] - f * j, v[1] + f * yy) / (Math.abs(f) * Math.hypot(j, yy)));
  }
  return { e, P: sc(sol, 'P_line_1') / ((W * MU0 * 4) / 8) - 1 };
}

test('line current: Hankel function and radiated power, absorbing ring', async () => {
  const a = await lineError(lineSpec({ h: 0.1 }), [0, 0]), b = await lineError(lineSpec({ h: 0.05 }), [0, 0]);
  const off = await lineError(lineSpec({ h: 0.05, at: [0.31, -0.42] }), [0.31, -0.42]);
  log('line', a, b, off);
  assert.ok(a.e < 3e-3 && b.e < 4e-4 && b.e < a.e / 4, JSON.stringify([a, b]));
  assert.ok(Math.abs(b.P) < 2e-4, `power ${b.P}`);
  assert.ok(off.e < 6e-4 && Math.abs(off.P) < 4e-4, JSON.stringify(off));
  // the ring returns what R0 says: an incoming wave R0 H^(1) comes with its outgoing half, together 2 R0 J0, and the
  // points include places where |J0| = |H0|
  const weak = await lineError(lineSpec({ h: 0.05, R0: 0.1 }), [0, 0]);
  log('weak ring', weak);
  assert.ok(weak.e > 0.18 && weak.e < 0.21, JSON.stringify(weak));
});

test('absorbing ring around a dielectric cylinder whose index is a formula: near field and scattering width of the series', async () => {
  const s = cylinderSpec({ physics: 'emw-2d', pol: 'TE', kind: 'diel', h: 0.1 }) as { geometry: { features: unknown[] }; physics: Array<{ settings: Record<string, unknown>; bcs: Array<{ settings?: unknown }> }>; materials: Array<{ override: unknown }> };
  s.geometry.features.splice(0, 3, circle('outer', 2), circle('inner', 1.5), circle('inner2', 1.5));
  s.physics[0]!.bcs[0]!.settings = { center: [q(0, 'm'), q(0, 'm')] };
  s.materials[1]!.override = { n: 1.3 };   // replaced by the formula
  s.physics[0]!.settings.graded = [{ select: ['dom:cyl'], n: '2 + 0*x/(1[m])' }];
  const { sol, mesh } = await run(s as unknown as Record<string, unknown>);
  const R = ref<{ cases: Record<string, { sigma2d_total_m: number; sigma2d_back_m: number; probes: Array<{ rho: number; phi: number; re: number; im: number; abs: number }> }> }>('cylinder_reference.json').cases.diel_te!;
  const top = Math.max(...R.probes.map((p) => p.abs)), e = Math.max(...R.probes.filter((p) => p.rho < 1.5).map((p) => { const v = probeC(mesh, sol, 'Hz', p.rho * Math.cos(p.phi), p.rho * Math.sin(p.phi)); return Math.hypot(v[0] - p.re, v[1] - p.im) / top; }));
  log('ring cylinder', e, sc(sol, 'sigma2d_total') / R.sigma2d_total_m - 1, sc(sol, 'sigma2d_back') / R.sigma2d_back_m - 1);
  assert.ok(e < 1e-3 && Math.abs(sc(sol, 'sigma2d_total') / R.sigma2d_total_m - 1) < 1e-3 && Math.abs(sc(sol, 'sigma2d_back') / R.sigma2d_back_m - 1) < 2e-3);
});

/** Duct 0..3 m, p = 1 Pa at the left end, 0 at the right one; rho and c as formulas, 300 Hz. */
function ductSpec(rho: string, c: string, h: number) {
  return {
    schema: 'amp-spec/0', id: 'w2d-duct', title: 'duct', params: { a: q(0.4, '1/m') },
    geometry: { dim: 2, features: [rect('air', 0, 3, 0, 0.3)] },
    materials: [{ id: 'gas', override: { rho: q(9, 'kg/m^3'), c: q(99, 'm/s') }, select: ['dom:air'] }],
    physics: [{ id: 'ac', type: 'acoustics', select: ['dom:air'], settings: { graded: [{ select: ['dom:air'], rho, c }] },
      bcs: [{ id: 'in', type: 'pressure', select: ['bnd:air.left'], settings: { p: q(1, 'Pa') } }, { id: 'out', type: 'pressure', select: ['bnd:air.right'], settings: { p: q(0, 'Pa') } }] }],
    mesh: { size: { hmax: q(h, 'm') } },
    studies: [{ id: 's', type: 'frequency', physics: ['ac'], settings: { values: [q(300, 'Hz')] } }],
  };
}

test('media from a formula: density and speed of sound that change along a duct, against closed forms', async () => {
  const w = 2 * Math.PI * 300, a = 0.4, L = 3, xs = Array.from({ length: 11 }, (_, i) => 0.13 + 0.25 * i);
  // rho = rho0 exp(a x), c constant: p = exp(a x / 2) sin(k'(L - x)) / sin(k' L), k'^2 = k^2 - a^2 / 4
  const kk = Math.sqrt((w / 340) ** 2 - (a * a) / 4), dens = (x: number) => (Math.exp((a * x) / 2) * Math.sin(kk * (L - x))) / Math.sin(kk * L);
  // c = c0 exp(-a x), rho constant: p = A J0(z) + B Y0(z), z = (w / (c0 a)) exp(a x)
  const z = (x: number) => (w / (340 * a)) * Math.exp(a * x), f0 = j0y0(z(0)), fL = j0y0(z(L)), D = f0[0] * fL[1] - f0[1] * fL[0];
  const speed = (x: number) => { const f = j0y0(z(x)); return (f[0] * fL[1] - f[1] * fL[0]) / D; };
  for (const [name, rho, c, exact] of [['rho', '1.2[kg/m^3]*exp(a*x)', '340[m/s]', dens], ['c', '1.2[kg/m^3]', '340[m/s]*exp(-a*x)', speed]] as const) {
    const top = Math.max(...xs.map((x) => Math.abs(exact(x)))), errs: number[] = [];
    for (const h of [0.06, 0.03]) {
      const { sol, mesh } = await run(ductSpec(rho, c, h));
      errs.push(Math.max(...xs.map((x) => Math.abs(probeC(mesh, sol, 'p', x, 0.11)[0] - exact(x)))) / top);
    }
    log('duct', name, errs);
    // halving the cells: a factor of 8; one value per cell would give 4
    assert.ok(errs[1]! < 2e-3 && errs[1]! < errs[0]! / 6, `${name}: ${errs}`);
  }
});

/** Half plane y > 0 (mirror line y = 0), beam along +x through the left side, optional strip of half height b. */
function beamSpec(o: { h: number; strip: boolean; metal?: boolean }) {
  const X = 22, Y = 14, d = 1;
  return {
    schema: 'amp-spec/0', id: 'w2d-beam', title: 'beam',
    geometry: { dim: 2, features: [rect('box', 0, X, 0, Y), rect('pml', 0, X, Y, Y + d), ...(o.strip ? [rect('strip', 1, 1.3, -1, 1.5), { id: 'air', type: 'difference', settings: { base: 'box', tools: ['strip'] } }] : [])] },
    materials: [{ id: 'vac', override: { n: 1 }, select: ['dom:pml', o.strip ? 'dom:air' : 'dom:box'] }],
    physics: [{ id: 'w', type: 'emw-2d', select: ['dom:pml', o.strip ? 'dom:air' : 'dom:box'], settings: { polarization: 'TM' },
      bcs: [{ id: 'absorb', type: 'pml', select: ['dom:pml'] },
        { id: 'in', type: 'scattering', select: ['bnd:box.left'], settings: { incoming: { amplitude: q(1, 'V/m'), waist: q(5, 'm'), focus: [q(1, 'm'), q(0, 'm')] } } },
        { id: 'out', type: 'scattering', select: ['bnd:box.right'] }, ...(o.strip ? [{ id: 'black', type: o.metal ? 'pec' : 'scattering', select: ['bnd:strip.left', 'bnd:strip.right', 'bnd:strip.top'] }] : [])] }],
    mesh: { size: { hmax: q(o.h, 'm') } },
    studies: [{ id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: [q(1, 'm')] } }],
  };
}
/** Diffraction integral of the plane: the beam in the plane x = 1 with |y| < b cut out, seen at a distance s. */
function behindStrip(b: number, s: number, y: number): number {
  const k = 2 * Math.PI, dy = 0.01;
  let re = 0, im = 0;
  for (let t = b + dy / 2; t < 20; t += dy) for (const yy of [t, -t]) {
    const r = Math.hypot(s, y - yy), [j, n] = asym(k * r), g = (Math.exp(-(t * t) / 25) * dy * k * (1 + s / r)) / 4;
    // u = int u0 (dG + j k G), G = -(j/4) H0^(2): (k / 4) [ (s / r) j H1 + H0 ], with j H1 = H0 at large k r
    re += g * j; im -= g * n;
  }
  return Math.hypot(re, im);
}
/** J0, Y0 for large arguments. */
const asym = (x: number): [number, number] => { const a = Math.sqrt(2 / (Math.PI * x)), p = x - Math.PI / 4 - 1 / (8 * x); return [a * Math.cos(p), a * Math.sin(p)]; };

test('incoming beam: passes an empty box; behind an absorbing strip the field follows the diffraction integral', async () => {
  const free = await run(beamSpec({ h: 0.25, strip: false }));
  let e = 0;
  const s0 = Math.PI * 25;
  for (let i = 0; i < 40; i++) {
    const x = 0.5 + i * 0.53, y = (i * 1.7) % 9, z = (x - 1) / s0, w2 = 25 * (1 + z * z), v = probeC(free.mesh, free.sol, 'Ez', x, y);
    e = Math.max(e, Math.abs(Math.hypot(...v) - Math.exp(-(y * y) / w2) / (1 + z * z) ** 0.25));
  }
  const errOf = async (metal: boolean) => {
    const g = await run(beamSpec({ h: 0.25, strip: true, metal }));
    let m = 0;
    for (let i = 0; i < 25; i++) { const y = i * 0.25; m = Math.max(m, Math.abs(Math.hypot(...probeC(g.mesh, g.sol, 'Ez', 21, y)) - behindStrip(1.5, 19.85, y))); }
    return { m, axis: Math.hypot(...probeC(g.mesh, g.sol, 'Ez', 21, 0)), integral: behindStrip(1.5, 19.85, 0) };
  };
  const black = await errOf(false), metal = await errOf(true);
  log('beam', e, black, metal, behindStrip(0, 19.85, 0));
  assert.ok(e < 0.01, `free beam ${e}`);
  assert.ok(black.m < 0.04, JSON.stringify(black));
  assert.ok(2 * black.m < metal.m, 'a metal strip must be further from the integral than an absorbing one');
});

test('refusals in plain words', async () => {
  const why = async (s: unknown, re: RegExp) => { await assert.rejects(async () => run(s as Record<string, unknown>), re); };
  await why(lineSpec({ h: 0.3, pol: 'TE' }), /set polarization: TM/);
  await why(lineSpec({ h: 0.3, at: [1.8, 0] }), /does not lie in the selected domains/);
  const sq = ductSpec('1.2[kg/m^3]*(1 - x/(2[m]))', '340[m/s]', 0.1);
  await why(sq, /density rho from its formula is -?[\d.e-]+ at .* it must be a positive number/);
  const eig = { ...ductSpec('1.2[kg/m^3]*exp(a*x)', '340[m/s]', 0.1), studies: [{ id: 's', type: 'eigen', physics: ['ac'], settings: { nModes: 2 } }] };
  await assert.rejects(async () => { const p = await prepareRun(eig, {}); const { acousticsModule } = await import('../src/acoustics/index.ts'); await acousticsModule.run(p); }, /follows a formula \(graded\) is solved for waves driven/);
});
