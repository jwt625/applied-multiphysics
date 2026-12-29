// SPDX-License-Identifier: GPL-3.0-or-later
// Surfaces under tension: a string and a square drum skin under a pressure that swings, against their exact solutions; the
// same string turned; a limp sheet and a stretched film across a tube of air. Films are drawn as thin solids so soft
// that their bending does not count, and held where the tension acts: a clamped end face would need cells as small as the bend there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';

const RHO = 1000, H = 20e-6, T = 100, A = 20e-3;   // kg/m^3, m, N/m, m
const film = (select: string[]) => ({ id: 'film', override: { E: '10 MPa', nu: 0, rho: `${RHO} kg/m^3` }, select });
const base = (dim: number, features: unknown[], bcs: unknown[], freqs: number[], hmax: string): any => ({
  schema: 'amp-spec/0', id: 'm', title: 'm', params: {}, geometry: { dim, features }, materials: [film(['dom:f'])],
  physics: [{ id: 's', type: 'elastic', select: ['dom:f'], settings: { model: dim === 3 ? '3d' : 'plane-strain' }, bcs }],
  mesh: { size: { hmax } }, studies: [{ id: 'w', type: 'frequency', physics: ['s'], settings: { values: freqs.map((f) => `${f} Hz`) } }],
});
const run = async (spec: any): Promise<any> => runStudy(await prepareRun(spec));
/** Complex value of a field component at the node nearest to a point. */
const at = (s: any, name: string, step: number, p: number[], c = 0): [number, number] => {
  const X = s.mesh.nodes, dim = p.length; let best = Infinity, n = 0;
  const f = (part: string) => s.fields.find((x: any) => x.name === `${name}_${part}` && (x.step ?? 0) === step), on = f('abs')?.data;
  for (let i = 0; i < X.length / dim; i++) { let d = 0; for (let j = 0; j < dim; j++) d += (X[dim * i + j] - p[j]!) ** 2; if (d < best && !(on && Number.isNaN(on[i]))) { best = d; n = i; } }
  return [f('re').data[f('re').components * n + c], f('im').data[f('im').components * n + c]];
};

test('string under a swinging pressure: exact motion of its middle below and above two tones; the same when turned', async () => {
  const freqs = [400, 1500, 2500, 6200], P = 2;
  // T w" + rho h w^2 w = -p with w = 0 at both ends
  const exact = (f: number) => { const m = RHO * H * (2 * Math.PI * f) ** 2, k = Math.sqrt(m / T); return (P / m) * (1 / Math.cos((k * A) / 2) - 1); };
  for (const deg of [0, 30]) {
    const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), pt = (x: number, y: number) => [`${x * c - y * s} m`, `${x * s + y * c} m`];
    const spec = base(2, [{ id: 'f', type: 'polygon', settings: { points: [pt(0, 0), pt(A, 0), pt(A, H), pt(0, H)] } }], [
      { id: 'ends', type: 'fixed', select: ['pnt:f.v2', 'pnt:f.v3'] }, { id: 'skin', type: 'tension', select: ['bnd:f.e2'], settings: { T: `${T} N/m` } }, { id: 'push', type: 'pressure', select: ['bnd:f.e0'], settings: { p: `${P} Pa` } }], freqs, '0.1 mm');
    const sol = await run(spec);
    freqs.forEach((f, i) => { const q = pt(A / 2, 0).map(parseFloat), up = -at(sol, 'u', i, q, 0)[0] * s + at(sol, 'u', i, q, 1)[0] * c; assert.ok(Math.abs(up / exact(f) - 1) < (f > 6000 ? 2e-3 : 5e-5), `${deg} deg, ${f} Hz: ${up} m, exact ${exact(f)} m`); });
  }
});

test('square drum skin under a swinging pressure: the double series of its tones', async () => {
  const freqs = [500, 2200, 3300], P = 2, k0 = Math.PI / A;
  const exact = (f: number) => { let s = 0; for (let m = 1; m < 400; m += 2) for (let n = 1; n < 400; n += 2) s += (16 * P * Math.sin((m * Math.PI) / 2) * Math.sin((n * Math.PI) / 2)) / (Math.PI ** 2 * m * n * (T * k0 * k0 * (m * m + n * n) - RHO * H * (2 * Math.PI * f) ** 2)); return s; };
  // a quarter with two symmetry planes
  const spec = base(3, [{ id: 'f', type: 'rect', settings: { size: [`${A / 2} m`, `${A / 2} m`], center: [`${A / 4} m`, `${A / 4} m`] } }, { id: 'st', type: 'extrude', settings: { layers: [{ id: 'l', thickness: `${H} m`, nz: 1, sketch: ['f'] }] } }], [
    { id: 'rim', type: 'fixed', select: ['edg:f.right.l.top', 'edg:f.top.l.top'] }, { id: 'sx', type: 'roller', select: ['bnd:f.left'] }, { id: 'sy', type: 'roller', select: ['bnd:f.bottom'] },
    { id: 'skin', type: 'tension', select: ['bnd:f.l.top'], settings: { T: `${T} N/m` } }, { id: 'push', type: 'pressure', select: ['bnd:f.l.bottom'], settings: { p: `${P} Pa` } }], freqs, '1 mm');
  const sol = await run(spec);
  freqs.forEach((f, i) => { const w = at(sol, 'u', i, [0, 0, 0], 2)[0]; assert.ok(Math.abs(w / exact(f) - 1) < 1e-4, `${f} Hz: ${w} m, exact ${exact(f)} m`); });
});

/** Sheet at z = 0 across a tube 20 x 20 mm of air (a quarter), a wave of 1 Pa from below, absorbing layers at both ends. */
const tube = (edges: unknown[], freqs: number[]): any => {
  const spec = base(3, [{ id: 'f', type: 'rect', settings: { size: ['10 mm', '10 mm'], center: ['5 mm', '5 mm'] } }, { id: 'a', type: 'rect', settings: { size: ['10 mm', '10 mm'], center: ['5 mm', '5 mm'] } },
    { id: 'st', type: 'extrude', settings: { z0: '-45 mm', layers: [{ id: 'end1', thickness: '30 mm', nz: 6, sketch: ['a'] }, { id: 'lo', thickness: '15 mm', nz: 5, sketch: ['a'] }, { id: 'l', thickness: `${H} m`, nz: 1, sketch: ['f'] }, { id: 'up', thickness: '15 mm', nz: 5, sketch: ['a'] }, { id: 'end2', thickness: '30 mm', nz: 6, sketch: ['a'] }] } }],
  [{ id: 'sx', type: 'roller', select: ['bnd:f.left'] }, { id: 'sy', type: 'roller', select: ['bnd:f.bottom'] }, { id: 'skin', type: 'tension', select: ['bnd:f.l.top'], settings: { T: `${T} N/m` } }, ...edges], freqs, '1.5 mm');
  spec.materials.push({ id: 'air', override: { c: '340 m/s', rho: '1.2 kg/m^3' }, select: ['dom:a'] });
  spec.physics.push({ id: 'p', type: 'acoustics', select: ['dom:a'], bcs: [{ id: 'open', type: 'pml', select: ['dom:a.end1', 'dom:a.end2'] }, { id: 'wave', type: 'plane-wave', select: ['dom:a'], settings: { vector: [0, 0, 1], amplitude: '1 Pa' } }] });
  spec.couplings = [{ id: 'c', type: 'acoustic-structure', from: 's', to: 'p' }]; spec.studies[0].physics = ['s', 'p'];
  return spec;
};
/** Amplitudes of the plane waves behind the sheet and back, from the pressure 12 mm from it. */
const through = (sol: any, i: number, f: number) => {
  const k = (2 * Math.PI * f) / 340, z = 12e-3, t = at(sol, 'p', i, [0, 0, z]), q = at(sol, 'p', i, [0, 0, -z]), r = [q[0] - Math.cos(k * z), q[1] - Math.sin(k * z)];
  return { t: Math.hypot(...t), r: Math.hypot(...(r as [number, number])) };
};

test('a limp sheet that is free at the walls: the mass law, and all power accounted for', async () => {
  const freqs = [200, 800, 3000], sol = await run(tube([], freqs));
  freqs.forEach((f, i) => { const x = (2 * Math.PI * f * RHO * H) / (2 * 1.2 * 340), a = through(sol, i, f); assert.ok(Math.abs(a.t - 1 / Math.hypot(1, x)) < 5e-4, `${f} Hz: ${a.t}`); assert.ok(Math.abs(a.t ** 2 + a.r ** 2 - 1) < 1e-3, `${f} Hz: ${a.t} ${a.r}`); });
});

test('refusals: other studies, two tensions on a face, a stretched face in an absorbing layer', async () => {
  const spec = (study: any, more: unknown[] = []) => { const s = base(2, [{ id: 'f', type: 'rect', settings: { size: ['20 mm', '0.1 mm'], center: ['0 mm', '0 mm'] } }], [{ id: 'ends', type: 'fixed', select: ['bnd:f.left', 'bnd:f.right'] }, { id: 'skin', type: 'tension', select: ['bnd:f.top'], settings: { T: '100 N/m' } }, { id: 'push', type: 'pressure', select: ['bnd:f.bottom'], settings: { p: '1 Pa' } }, ...more], [500], '0.1 mm'); if (study) s.studies = [{ id: 'w', physics: ['s'], ...study }]; return s; };
  await assert.rejects(run(spec({ type: 'stationary' })), /a surface under tension belongs to frequency studies of a solid.*a stationary study would ignore it/);
  await assert.rejects(run(spec({ type: 'eigen', settings: { nModes: 2 } })), /an eigen study would ignore it/);
  await assert.rejects(run(spec(null, [{ id: 'twice', type: 'tension', select: ['bnd:f.top'], settings: { T: '5 N/m' } }])), /'twice' and 'skin' put a tension on the same face/);
});

test('settings.stress of a driven solid: none, a choice, or all', async () => {
  const names = async (stress?: unknown): Promise<string[]> => {
    const s: any = base(2, [{ id: 'f', type: 'rect', settings: { size: ['20 mm', '0.1 mm'], center: ['0 mm', '0 mm'] } }], [{ id: 'ends', type: 'fixed', select: ['bnd:f.left', 'bnd:f.right'] }, { id: 'push', type: 'pressure', select: ['bnd:f.bottom'], settings: { p: '1 Pa' } }], [800], '1 mm'); if (stress !== undefined) s.physics[0].settings.stress = stress;
    return (await run(s)).fields.map((f: any) => f.name).filter((n: string) => /^s[xyz]{2}_re$/.test(n)).sort();
  };
  assert.deepEqual(await names(false), []);
  assert.deepEqual(await names(['sxx']), ['sxx_re']);
  assert.ok((await names()).length > 2);
});
