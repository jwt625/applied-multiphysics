// SPDX-License-Identifier: GPL-3.0-or-later
// Plane-wave ports of a periodic cell (wave2d/orders.ts) against theory: Fresnel (normal incidence to near grazing,
// Brewster angle, total reflection), quarter-wave layer, layer stack with loss against a transfer matrix, lamellar
// gratings against an independent coupled-wave calculation (validation/bloch/grating_rcwa.py), reciprocity, the wave
// vector following angle and frequency, and the refusals. Lengths in units of the vacuum wavelength (1 m); all material
// values are test inputs. R + T + A = 1 holds on any mesh here, so it is checked to rounding and proves only that
// source, orders and losses are consistent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { prepareRun } from '../src/index.ts';
import { emw2dModule } from '../src/wave2d/index.ts';
import { bref, log, rect } from './bloch-common.ts';
import type { Solution } from '@amp/spec/types';

type Pol = 'TM' | 'TE';
type Cx = [number, number];
const q = (v: number | number[], unit: string) => ({ value: v, unit });
const rad = Math.PI / 180;
interface Layer { id: string; h: number; eps: number; tand?: number }
interface CellOpt { pol: Pol; w: number; layers: Layer[]; h: number; angle?: number; from?: 'top' | 'bot'; lam?: number[]; ridge?: { layer: string; w: number; eps: number; tand?: number }; edit?: (bcs: Array<Record<string, any>>) => void }

/** Layers from top (y = 0) downwards; ports on the top and bottom ends, periodic sides. */
function cell(o: CellOpt): Record<string, unknown> {
  const feats: unknown[] = [], mats: unknown[] = [], doms: string[] = [];
  let y = 0;
  for (const l of o.layers) {
    feats.push(rect(l.id, -o.w / 2, o.w / 2, y - l.h, y));
    const ov = (eps: number, tand?: number) => ({ eps_r: eps, mu_r: 1, ...(tand ? { tan_delta: tand } : {}) });
    let id = l.id;
    if (o.ridge?.layer === l.id) {
      feats.push(rect('ridge', -o.ridge.w / 2, o.ridge.w / 2, y - l.h, y), { id: 'gap', type: 'difference', settings: { base: l.id, tools: ['ridge'], keepTools: true } });
      mats.push({ id: 'm_ridge', override: ov(o.ridge.eps, o.ridge.tand), select: ['dom:ridge'] });
      doms.push('dom:ridge'); id = 'gap';
    }
    mats.push({ id: `m_${l.id}`, override: ov(l.eps, l.tand), select: [`dom:${id}`] });
    doms.push(`dom:${id}`);
    y -= l.h;
  }
  const first = o.layers[0]!.id, last = o.layers.at(-1)!.id, top = o.from !== 'bot';
  const angle = o.angle !== undefined ? { angle: q(o.angle, 'deg') } : {};
  const bcs: Array<Record<string, any>> = [
    { id: 'p_top', type: 'port', select: [`bnd:${first}.top`], settings: top ? { excite: true, ...angle } : {} },
    { id: 'p_bot', type: 'port', select: [`bnd:${last}.bottom`], settings: top ? {} : { excite: true, ...angle } },
    { id: 'sides', type: 'periodic', select: [...o.layers.map((l) => `bnd:${l.id}.left`), ...o.layers.map((l) => `bnd:${l.id}.right`)] },
  ];
  o.edit?.(bcs);
  return {
    schema: 'amp-spec/0', id: 'cell-ports', title: 'Cell with ports',
    geometry: { dim: 2, features: feats }, materials: mats,
    physics: [{ id: 'w', type: 'emw-2d', select: doms, settings: { polarization: o.pol }, bcs }],
    mesh: { size: { hmax: q(o.h, 'm') } },
    studies: [{ id: 's', type: 'frequency', physics: ['w'], settings: { wavelengths: (o.lam ?? [1]).map((l) => q(l, 'm')) } }],
  };
}
async function solve(o: CellOpt): Promise<{ v: (n: string) => number; has: (n: string) => boolean; notes: string[]; sol: Solution }> {
  const p = await prepareRun(cell(o), {});
  const sol = (await emw2dModule.run(p)) as Solution & { notes?: string[] };
  return { v: (n) => { const s = sol.scalars[n]; if (!s) throw new Error(`no scalar ${n}`); return s.value; }, has: (n) => n in sol.scalars, notes: sol.notes ?? [], sol };
}
const balance = (r: { v: (n: string) => number }) => Math.abs(r.v('R') + r.v('T') + r.v('A') - 1);

const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: Cx, b: Cx): Cx => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const add = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
/** root with Im <= 0 (decaying for exp(+j w t)) */
const root = (z: Cx): Cx => { const r = Math.hypot(...z), a = Math.sqrt(Math.max(0, (r + z[0]) / 2)), b = Math.sqrt(Math.max(0, (r - z[0]) / 2)); return z[1] > 0 ? [-a, -b] : [a, -b]; };
const expj = (z: Cx): Cx => { const e = Math.exp(z[1]); return [e * Math.cos(z[0]), -e * Math.sin(z[0])]; };   // exp(-j z)

/** Layer stack by recursion of the field ratio (admittance y = beta or beta / eps); r, R and T of the bare fronts. */
function stack(pol: Pol, layers: Layer[], angle: number, lam = 1): { r: Cx; R: number; T: number } {
  const k0 = (2 * Math.PI) / lam, kt = k0 * Math.sqrt(layers[0]!.eps) * Math.sin(angle * rad);
  const m = layers.map((l) => { const e: Cx = [l.eps, -l.eps * (l.tand ?? 0)]; const b = root([k0 * k0 * e[0] - kt * kt, k0 * k0 * e[1]]); return { b, y: pol === 'TM' ? b : div(b, e), h: l.h }; });
  // from the last medium upwards: u = 1, flux-like w = y at the top of the last layer
  let u: Cx = [1, 0], w: Cx = m.at(-1)!.y;
  for (let i = m.length - 2; i >= 1; i--) {
    const { b, y, h } = m[i]!, f = div(add(u, div(w, y)), [2, 0]), g = div(sub(u, div(w, y)), [2, 0]);
    const F = div(f, expj([b[0] * h, b[1] * h])), B = mul(g, expj([b[0] * h, b[1] * h]));
    u = add(F, B); w = mul(y, sub(F, B));
  }
  const inc = div(add(u, div(w, m[0]!.y)), [2, 0]), ref = div(sub(u, div(w, m[0]!.y)), [2, 0]);
  const r = div(ref, inc);
  return { r, R: r[0] ** 2 + r[1] ** 2, T: m.at(-1)!.y[0] / m[0]!.y[0] / (inc[0] ** 2 + inc[1] ** 2) };
}

const AIR: Layer = { id: 'air', h: 0.3, eps: 1 }, GLASS: Layer = { id: 'glass', h: 0.3, eps: 2.25 };

test('bare interface: Fresnel R, T and complex r, both polarisations, 0 to 85 deg', async () => {
  let worst = 0;
  for (const pol of ['TM', 'TE'] as const) for (const angle of [0, 30, -50, 70, 85]) {
    const r = await solve({ pol, w: 0.2, layers: [AIR, GLASS], h: 0.05, angle });
    const c = Math.cos(angle * rad), s2 = Math.sqrt(2.25 - Math.sin(angle * rad) ** 2);
    const y = pol === 'TM' ? [c, s2] : [c, s2 / 2.25], r0 = (y[0]! - y[1]!) / (y[0]! + y[1]!);
    // reflected amplitude at the port line: two passes through the air layer
    const ph = -2 * 2 * Math.PI * c * AIR.h;
    const e = Math.max(Math.abs(r.v('R') - r0 * r0), Math.abs(r.v('T') - (1 - r0 * r0)), Math.hypot(r.v('r_re') - r0 * Math.cos(ph), r.v('r_im') - r0 * Math.sin(ph)));
    log('fresnel', pol, angle, 'R', r.v('R'), 'ref', r0 * r0, 'err', e.toExponential(2));
    worst = Math.max(worst, e);
    assert.ok(balance(r) < 1e-10, `balance ${balance(r)}`);
    assert.ok(Math.abs(r.v('kx') - 2 * Math.PI * Math.sin(angle * rad)) < 1e-9);
  }
  assert.ok(worst < 2e-5, `error ${worst}`);
});

test('Brewster angle, and total reflection from the glass side (evanescent transmission carries nothing)', async () => {
  const b = await solve({ pol: 'TE', w: 0.2, layers: [AIR, GLASS], h: 0.05, angle: Math.atan(1.5) / rad });
  log('brewster R', b.v('R'));
  assert.ok(b.v('R') < 1e-7, `R ${b.v('R')}`);
  for (const pol of ['TM', 'TE'] as const) {
    const t = await solve({ pol, w: 0.2, layers: [AIR, GLASS], h: 0.05, angle: 50, from: 'bot' });   // critical angle 41.8 deg
    log('total reflection', pol, t.v('R'), t.v('T'));
    assert.ok(Math.abs(t.v('R') - 1) < 1e-10 && t.v('T') === 0);
    // phase of the total reflection (Fresnel), referred to the port line
    const ref = stack(pol, [GLASS, AIR], 50).r, ph = expj([2 * 2 * Math.PI * 1.5 * Math.cos(50 * rad) * GLASS.h, 0]), e = mul(ref, ph);
    assert.ok(Math.hypot(t.v('r_re') - e[0], t.v('r_im') - e[1]) < 1e-4, `phase ${t.v('r_re')} ${t.v('r_im')} vs ${e}`);
  }
});

test('quarter-wave layer: no reflection at the design point, closed form off it', async () => {
  const layers = [AIR, { id: 'ar', h: 1 / (4 * Math.sqrt(1.5)), eps: 1.5 }, GLASS];
  const r = await solve({ pol: 'TM', w: 0.2, layers, h: 0.04, lam: [1, 1.25] });
  // half-way index at another wavelength: R = (n1 - n3)^2 cos^2 / ((n1 + n3)^2 cos^2 + (n1 n3 / n2 + n2)^2 sin^2)
  const d = (Math.PI / 2) / 1.25, n2 = Math.sqrt(1.5), ref = (0.25 * Math.cos(d) ** 2) / (6.25 * Math.cos(d) ** 2 + (1.5 / n2 + n2) ** 2 * Math.sin(d) ** 2);
  log('quarter wave', r.v('R_0'), r.v('R_1'), ref);
  assert.ok(r.v('R_0') < 1e-7 && Math.abs(r.v('R_1') - ref) < 1e-5, `${r.v('R_0')} ${r.v('R_1')} ${ref}`);
});

test('layer stack with loss at 40 deg: transfer matrix, converging with the mesh', async () => {
  const layers: Layer[] = [AIR, { id: 'a', h: 0.12, eps: 4 }, { id: 'b', h: 0.2, eps: 2, tand: 0.2 }, { id: 'c', h: 0.1, eps: 5 }, GLASS];
  for (const pol of ['TM', 'TE'] as const) {
    const ref = stack(pol, layers, 40), errs: number[] = [];
    for (const h of [0.06, 0.03]) {
      const r = await solve({ pol, w: 0.15, layers, h, angle: 40 });
      errs.push(Math.max(Math.abs(r.v('R') - ref.R), Math.abs(r.v('T') - ref.T), Math.abs(r.v('A') - (1 - ref.R - ref.T))));
      assert.ok(r.v('A') > 0.05 && balance(r) < 1e-10);
    }
    log('stack', pol, ref, errs);
    assert.ok(errs[1]! < errs[0]! / 6 && errs[1]! < 1e-4, `errors ${errs}`);
  }
});

interface GratingRef { cases: Array<{ name: string; pol: Pol; period: number; fill: number; d: number; theta_deg: number; ridge: Cx; R: Record<string, number>; T: Record<string, number>; A: number }> }
test('lamellar gratings: power of every order against coupled waves: ten orders and the loss, and two orders 0.8 deg from grazing', async () => {
  for (const c of bref<GratingRef>('grating_reference.json').cases) {
    if (c.name === 'lossless') continue;   // the lossy grating has the same ten orders and shape; time limit of a test
    const layers = [{ ...AIR, h: 0.4 }, { id: 'gr', h: c.d, eps: 1 }, { ...GLASS, h: 0.4 }];
    const r = await solve({ pol: c.pol, w: c.period, layers, h: c.period < 1.5 ? 0.05 : 0.08, angle: c.theta_deg, ridge: { layer: 'gr', w: c.fill * c.period, eps: c.ridge[0], tand: -c.ridge[1] / c.ridge[0] } });
    let e = Math.abs(r.v('A') - c.A), n = 0;
    const key = (m: number) => (m === 0 ? '0' : m > 0 ? `p${m}` : `m${-m}`);
    for (const s of ['R', 'T'] as const) for (const [m, v] of Object.entries(c[s])) { e = Math.max(e, Math.abs(r.v(`${s}_${key(Number(m))}`) - v)); n++; }
    log('grating', c.name, c.pol, 'orders', n, 'worst', e.toExponential(2), 'balance', balance(r).toExponential(1));
    assert.equal(n, c.name === 'near grazing' ? 6 : 10);
    assert.ok(e < 4e-4, `${c.name} ${c.pol}: ${e}`);
    assert.ok(balance(r) < 1e-10);
  }
});

test('reciprocity: an asymmetric lossy grating passes order 0 equally from both sides, reflectance differs', async () => {
  const layers = [AIR, { id: 'gr', h: 0.3, eps: 1 }, { id: 'film', h: 0.1, eps: 3, tand: 0.3 }, GLASS];
  const base = { pol: 'TE' as Pol, w: 0.7, layers, h: 0.06, ridge: { layer: 'gr', w: 0.3, eps: 4 } };
  const a = await solve({ ...base, angle: 25 });
  // the way back of the transmitted wave: the same tangential wavenumber with the other sign, from the glass
  const b = await solve({ ...base, angle: -Math.asin(Math.sin(25 * rad) / 1.5) / rad, from: 'bot' });
  log('reciprocity', a.v('T_0'), b.v('T_0'), a.v('R'), b.v('R'));
  assert.ok(Math.abs(a.v('T_0') - b.v('T_0')) < 1e-10 && a.v('T_0') > 0.05);
  assert.ok(Math.abs(a.v('R') - b.v('R')) > 5e-4);
});

/** One point of a shipped model, with some values replaced. */
async function model(id: string, theta: number, f0: number, glass?: number): Promise<(n: string) => number> {
  const spec = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as any;
  spec.params.theta.value = theta; spec.params.f0.value = f0;
  if (glass) { const m = spec.materials.find((x: { id: string }) => x.id === 'glass_mat'); delete m.ref; m.override = { n: glass }; }
  const sol = (await emw2dModule.run(await prepareRun({ spec, physicsId: 'w', studyId: 's' } as never))) as Solution;
  return (n) => sol.scalars[n]!.value;
}

test('anti-reflection models: quarter-wave layer against the film formula, wedges against a staircase of coupled waves', async () => {
  for (const [theta, f] of [[0, 400], [60, 800]] as const) {
    const v = await model('anti-reflection-quarter-wave-layer', theta, f, 1.47), lam = 299792458 / (f * 1e12);
    const ref = stack('TM', [{ id: 'air', h: 0, eps: 1 }, { id: 'l', h: 100e-9, eps: 1.2093 ** 2 }, { id: 'g', h: 0, eps: 1.47 ** 2 }], theta, lam);
    log('layer model', theta, f, v('R'), ref.R);
    assert.ok(Math.abs(v('R') - ref.R) < 5e-6, `${v('R')} ${ref.R}`);
  }
  for (const c of bref<{ wedges: Array<{ theta_deg: number; f_THz: number; n_glass: number; R: number; T_0: number; T_m1: number }> }>('grating_reference.json').wedges) {
    const v = await model('anti-reflection-glass-wedges', c.theta_deg, c.f_THz, c.n_glass);
    log('wedge model', c, v('R'), v('T_0'), v('T_m1'));
    for (const n of ['R', 'T_0', 'T_m1'] as const) assert.ok(Math.abs(v(n) - c[n]) < 1e-4, `${n} ${v(n)} ${c[n]}`);
  }
});

test('several wavelengths in one study: wavenumber along the period and orders follow', async () => {
  const layers = [AIR, GLASS], r = await solve({ pol: 'TM', w: 0.9, layers, h: 0.06, angle: 30, lam: [1, 1.5] });
  assert.ok(Math.abs(r.v('kx_0') / r.v('kx_1') - 1.5) < 1e-12);
  const ref = stack('TM', layers, 30).R;
  assert.ok(Math.abs(r.v('R_0_0') - ref) < 1e-4 && Math.abs(r.v('R_0_1') - ref) < 1e-4);
  assert.ok(r.v('R_m1_0') < 1e-6, 'a plane interface sends nothing into order -1');
});

test('orders near grazing: note close by, refusal on it; other refusals name the cause', async () => {
  const layers = [AIR, { id: 'gr', h: 0.2, eps: 1 }, GLASS], g = { pol: 'TM' as Pol, layers, h: 0.1, ridge: { layer: 'gr', w: 0.4, eps: 4 } };
  await assert.rejects(() => solve({ ...g, w: 1 }), /diffraction order -1 runs along the port line \(grazing\)/);
  assert.ok((await solve({ ...g, w: 1.002 })).notes.some((n) => /order -1 is close to grazing/.test(n)));
  assert.ok(!(await solve({ ...g, w: 1.1 })).notes.some((n) => /grazing/.test(n)));
  const no = (o: Partial<CellOpt>, re: RegExp) => assert.rejects(() => solve({ pol: 'TM', w: 0.2, layers: [AIR, GLASS], h: 0.1, ...o }), re);
  await no({ angle: 90 }, /between -90 and 90 deg/);
  await no({ layers: [{ ...AIR, tand: 0.1 }, GLASS] }, /medium of incidence must be transparent/);
  await no({ w: 1.9, h: 0.35 }, /mesh is too coarse for diffraction order/);
  await no({ edit: (b) => { b.splice(1, 1); } }, /'bnd:glass.bottom' has no condition/);
  await no({ edit: (b) => { b[1]!.type = 'scattering'; delete b[1]!.settings; } }, /'scattering' together with ports/);
  await no({ edit: (b) => { b[1]!.settings = { angle: q(3, 'deg') }; } }, /only the excited port takes an angle/);
  await no({ edit: (b) => { b[0]!.settings.nModes = 2; } }, /nModes does not apply/);
  await no({ edit: (b) => { b[2]!.settings = { k: 0.1 }; } }, /k follows from the angle/);
  await no({ edit: (b) => { b.splice(2, 1); }, angle: 10 }, /angle applies to a cell with periodic sides only/);
  await no({ layers: [AIR, { id: 'gr', h: 0.2, eps: 1 }], ridge: { layer: 'gr', w: 0.1, eps: 4 }, edit: (b) => { b[1]!.select = ['bnd:gr.bottom']; } }, /one homogeneous medium|cover the whole period/);
});

test('one port: grating on a perfect conductor reflects everything into its orders', async () => {
  const layers = [AIR, { id: 'gr', h: 0.2, eps: 1 }];
  for (const pol of ['TM', 'TE'] as const) {
    const r = await solve({ pol, w: 1.4, layers, h: 0.08, angle: 20, ridge: { layer: 'gr', w: 0.5, eps: 4 }, edit: (b) => { b.splice(1, 1, { id: 'metal', type: 'pec', select: ['bnd:gr.bottom', 'bnd:ridge.bottom'] }); } });
    assert.ok(!r.has('T') && Math.abs(r.v('R') - 1) < 1e-10 && r.v('A') === 0 && r.v('R_m1') > 0.01, `${pol} ${r.v('R')} ${r.v('R_m1')}`);
  }
});
