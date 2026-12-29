// SPDX-License-Identifier: GPL-3.0-or-later
// Modes of absorbing solids at a wavevector (DevLog/lanes/2026-12-28-wave8-a.md): waves of a film that leak into its
// substrate against the complex root of their closed form, with a stretched layer and with a damped density; both kinds
// for in-plane and piezoelectric waves; what is refused. Material numbers are arbitrary test numbers.
// exp(+i omega t): a wave that loses energy has Im omega > 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import { solvePiezoWaves } from '../src/coupled/piezo-modes.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { generalSolver } from '../src/coupled/general-modes.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { ceramic, isotropic } from './piezo-waves-common.ts';
import type { PiezoProblem } from '../src/coupled/piezo.ts';
import type { Mesh, Solution, Spec } from '@amp/spec/types';

type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]], sqrt = (a: C): C => { const r = Math.sqrt(Math.hypot(...a)), t = Math.atan2(a[1], a[0]) / 2; return [r * Math.cos(t), r * Math.sin(t)]; };
const sin = ([x, y]: C): C => [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)], cos = ([x, y]: C): C => [Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y)];
const val = (s: { scalars: Solution['scalars'] }, n: string): number => s.scalars[n]!.value;
const mean = (m: Mesh, e: number, d: number): number => { const k = m.cells.type === 'tri6' ? 6 : 10; let s = 0; for (let a = 0; a <= m.dim; a++) s += m.nodes[m.dim * m.cells.conn[k * e + a]! + d]! / (m.dim + 1); return s; };
const cellsBy = (m: Mesh, f: (y: number) => number): Int32Array => Int32Array.from({ length: nCells(m) }, (_, e) => f(mean(m, e, 1)));

const um = 1e-6, h = 1 * um, film = isotropic(2e11, 0.3, 7800), base = isotropic(5e10, 0.3, 3000), a = 0.1 * um;
const cT = (m: typeof film): number => Math.sqrt(m.C[3]![3]! / m.rho);

/** omega / (2 pi) of the shear wave of a free film on a half space: mu1 q1 tan(q1 h) = i mu2 q2, q^2 = omega^2 / c^2 - k^2, Re q2 > 0. */
function shear(k: number, start: C): C {
  const g = (f: C): C => {
    const w: C = [2 * Math.PI * f[0], 2 * Math.PI * f[1]], w2 = mul(w, w), qOf = (c: number): C => sqrt([w2[0] / c ** 2 - k * k, w2[1] / c ** 2]), q1 = qOf(cT(film)), q2 = qOf(cT(base)), t: C = [q1[0] * h, q1[1] * h];
    return sub(mul([film.C[3]![3]! * q1[0], film.C[3]![3]! * q1[1]], sin(t)), mul(mul([0, base.C[3]![3]!], q2), cos(t)));
  };
  let f0 = start, f1: C = [start[0] * 1.001, start[1]], g0 = g(f0);
  for (let i = 0; i < 60; i++) { const g1 = g(f1), d = sub(g1, g0); if (Math.hypot(...sub(f1, f0)) < 1e-12 * f1[0]) break; const s = mul(g1, div(sub(f1, f0), d)); f0 = f1; g0 = g1; f1 = sub(f1, s); }
  return f1;
}

interface Absorber { kind: 'layer' | 'damped' | 'both'; L: number; strength?: number; R0?: number }
/** Film on a substrate of 1.5 um, then the absorber of thickness L; a slice of the width a along x with the phase kr along it. */
function slab(o: Absorber, kr: number, shiftHz: number, dim: 2 | 3, more: Partial<PiezoProblem> = {}): PiezoProblem {
  const d = 1.5 * um, y0 = -(d + o.L), ny = Math.round((h + d + o.L) / (0.1 * um)), name = dim === 3 ? 'box' : 'rect';
  const m = dim === 3 ? boxMesh({ x: [0, a], y: [y0, h], z: [0, a], nx: 1, ny, nz: 1, cell: 'tet10' }) : rectTriMesh({ x: [0, a], y: [y0, h], nx: 1, ny, order: 2 });
  const nc = nCells(m), sides = dim === 3 ? ['bnd:box.xmin', 'bnd:box.xmax'] : ['bnd:rect.left', 'bnd:rect.right'];
  return {
    mesh: m, model: dim === 3 ? '3d' : 'plane-strain', solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc), matOf: cellsBy(m, (y) => (y > 0 ? 0 : 1)), mats: [film, base], solidBcs: [], ground: [], potentials: [], floating: [],
    periodic: [{ id: 'x', select: sides, k: kr }, ...(dim === 3 ? [{ id: 'z', select: [`bnd:${name}.zmin`, `bnd:${name}.zmax`] }] : [])],
    ...(o.kind !== 'damped' ? { layers: { ids: ['l'], of: cellsBy(m, (y) => (y < -d ? 0 : -1)), R0: o.R0 ?? 1e-6, order: 2 } } : {}),
    ...(o.kind === 'damped' ? { damped: { ids: ['l'], of: cellsBy(m, (y) => (y < -d ? 0 : -1)), s: [(x) => (o.strength ?? 1.5) * Math.max(0, (-d - x[1]!) / o.L) ** 2] } } : {}),
    study: { kind: 'eigen', nModes: 10, shiftHz }, ...more,
  };
}
/** the mode nearest to f (Hz, complex) */
const nearest = (s: Solution, f: C): C => s.steps!.values.reduce<C>((b, x, i) => { const g: C = [x, (s.steps as { imag?: Float64Array }).imag![i]!]; return Math.hypot(...sub(g, f)) < Math.hypot(...sub(b, f)) ? g : b; }, [Infinity, 0]);

test('a shear wave of a film that leaks at an oblique wavevector: frequency and decay of the closed form, with both absorbers', async () => {
  for (const kr of [0.025, 0.065]) {
    const k = (2 * Math.PI * kr) / a, guess = Math.hypot(cT(film) / (2 * h), (k * cT(film)) / (2 * Math.PI)), want = shear(k, [guess, 0.05 * guess]);
    assert.ok(want[1] > 0.005 * want[0], `a leaky wave decays: ${want}`);
    const runs: Array<[Absorber, number]> = [[{ kind: 'layer', L: 2 * um }, 2.5e-3], [{ kind: 'layer', L: 3 * um, R0: 1e-9 }, 2.5e-3], [{ kind: 'damped', L: 8 * um }, 5e-3], [{ kind: 'damped', L: 12 * um, strength: 1 }, 5e-3]];
    for (const [o, tol] of runs) {
      const s = await solvePiezoWaves(slab(o, kr, want[0], 3)), got = nearest(s, want), e = Math.hypot(...sub(got, want));
      assert.ok(e < tol * want[1], `${JSON.stringify(o)} k ${kr}: ${got} against ${want}, ${e / want[1]} of the decay`);
    }
  }
});

test('a piezoelectric film on a substrate at a wavevector: a stretched layer and a damped density give the same decay', async () => {
  const kr = 0.05, piezo = { ...ceramic(0.4), rho: 7000 }, more = (m: Mesh): Partial<PiezoProblem> => ({ mats: [piezo, base], dielectric: Uint8Array.from(cellsBy(m, (y) => (y > 0 ? 1 : 0))) });
  const run = async (o: Absorber, on = true): Promise<Solution> => { const p = slab(o, kr, 1.7e9, 2); return solvePiezoWaves({ ...p, ...more(p.mesh), study: { kind: 'eigen', nModes: 30, shiftHz: 1.7e9 }, ...(on ? {} : { dielectric: p.dielectric }) }); };
  const A = await run({ kind: 'layer', L: 3 * um }), B = await run({ kind: 'damped', L: 14 * um }), im = (A.steps as { imag?: Float64Array }).imag!, dry = await run({ kind: 'layer', L: 3 * um }, false);
  // modes of the film: little of them in the layer
  const own = [...A.steps!.values].flatMap((f, i) => (val(A, `layer_${i}`) < 0.6 && im[i]! > 1e-3 * f && Math.abs(f / 1.7e9 - 1) < 0.3 ? [[f, im[i]!] as C] : []));
  assert.ok(own.length >= 2, `${own.length} modes of the film`);
  for (const w of own) {
    const g = nearest(B, w), e = Math.hypot(...sub(g, w));
    assert.ok(e < 1e-2 * w[1], `${w} against ${g}`);
    // the potential takes part: without it the frequencies are others
    assert.ok(Math.hypot(...sub(nearest(dry, w), w)) > 3e-3 * w[0], `without coupling ${nearest(dry, w)}`);
  }
});

test('without damping the complex search returns the real frequencies of the lossless cell, for neighbours in opposite phase too', async () => {
  for (const kr of [0.3, 0.5]) {
    const p = slab({ kind: 'damped', L: um, strength: 0 }, kr, 1e10, 2, { study: { kind: 'eigen', nModes: 4, shiftHz: 1e10 } }), { damped: _, ...bare } = p, A = await solvePiezoWaves(p), B = await solvePiezoWaves(bare);
    assert.match(A.stats!.solver!, kr === 0.5 ? /supernodal\)/ : /twice the size/);
    for (const f of B.steps!.values) assert.ok(Math.min(...[...A.steps!.values].map((x) => Math.abs(x / f - 1))) < 1e-9, `${f}: ${A.steps!.values}`);
    for (const x of (A.steps as { imag?: Float64Array }).imag!) assert.ok(Math.abs(x) < 1e-6 * 1e10, `Im f ${x}`);
  }
});

test('solve with a complex matrix that is neither symmetric nor Hermitian', () => {
  const n = 60, rows = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j).filter((j) => i === j || (i + j) % 7 === 0 || Math.abs(i - j) === 1)), rowptr = new Int32Array(n + 1);
  rows.forEach((r, i) => { rowptr[i + 1] = rowptr[i]! + r.length; });
  const colidx = Int32Array.from(rows.flat()), nnz = colidx.length, of = (s: number) => Float64Array.from({ length: nnz }, (_, q) => Math.sin(s * (q + 1) ** 2)), A = { re: of(1.3), im: of(2.1) }, b = { re: Float64Array.from({ length: n }, (_, i) => Math.cos(i)), im: Float64Array.from({ length: n }, (_, i) => Math.sin(3 * i)) };
  for (let i = 0; i < n; i++) for (let q = rowptr[i]!; q < rowptr[i + 1]!; q++) if (colidx[q] === i) A.re[q]! += 12;
  const x = generalSolver({ n, rowptr, colidx, nnz } as Parameters<typeof generalSolver>[0], A).solve(b);
  for (let i = 0; i < n; i++) { let u = 0, v = 0; for (let q = rowptr[i]!; q < rowptr[i + 1]!; q++) { const j = colidx[q]!; u += A.re[q]! * x.re[j]! - A.im[q]! * x.im[j]!; v += A.re[q]! * x.im[j]! + A.im[q]! * x.re[j]!; } assert.ok(Math.hypot(u - b.re[i]!, v - b.im[i]!) < 1e-12, `row ${i}`); }
});

test('driven column with a damped end answers as a half space, u = p / (i omega Z); the power goes into the damping', async () => {
  const c = Math.sqrt(base.C[0]![0]! / base.rho), f = 2e9, lam = c / f, H = 1 * lam, L = 5 * lam, m = rectTriMesh({ x: [0, 0.1 * lam], y: [-H - L, 0], nx: 1, ny: 96, order: 2 }), nc = nCells(m), p = 1e6;
  const s = await solvePiezoDriven({ mesh: m, model: 'plane-strain', solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc), matOf: new Int32Array(nc), mats: [base], solidBcs: [{ type: 'roller', select: ['bnd:rect.left'] }, { type: 'roller', select: ['bnd:rect.right'] }, { type: 'traction', select: ['bnd:rect.top'], t: [0, p] }], ground: [], potentials: [], terminals: [], freqs: [f],
    damped: { ids: ['end'], of: cellsBy(m, (y) => (y < -H ? 0 : -1)), s: [(x) => 1.5 * Math.max(0, (-H - x[1]!) / L) ** 2] } });
  const P = (p * p * 0.1 * lam) / (2 * base.rho * c), u = p / (2 * Math.PI * f * base.rho * c);
  assert.ok(Math.abs(val(s, 'P_in') / P - 1) < 5e-3 && Math.abs(val(s, 'P_loss') / val(s, 'P_in') - 1) < 1e-8, `${val(s, 'P_in')} ${val(s, 'P_loss')} ${P}`);
  assert.ok(Math.abs(val(s, 'u_max') / u - 1) < 5e-3, `${val(s, 'u_max')} ${u}`);
});

const spec = (o: { bcs?: unknown[]; study?: object; coupled?: boolean; strength?: string } = {}): Spec => ({
  schema: 'amp-spec/0', id: 'sponge', title: 'Film on a damped base', geometry: { dim: 2, features: [{ id: 'film', type: 'rect', settings: { size: ['0.2[um]', '1[um]'], center: ['0[um]', '0.5[um]'] } }, { id: 'base', type: 'rect', settings: { size: ['0.2[um]', '6[um]'], center: ['0[um]', '-3[um]'] } }] },
  materials: [{ id: 'a', select: ['dom:film'], override: { E: '200[GPa]', nu: 0.3, rho: '7800[kg/m^3]', eps_r: 10 } }, { id: 'b', select: ['dom:base'], override: { E: '50[GPa]', nu: 0.3, rho: '3000[kg/m^3]', eps_r: 4 } }],
  physics: [{ id: 'solid', type: 'elastic', select: ['dom:film', 'dom:base'], settings: { model: 'plane-strain' }, bcs: o.bcs ?? [{ id: 'cell', type: 'periodic', select: ['bnd:film.left', 'bnd:film.right', 'bnd:base.left', 'bnd:base.right'], settings: { k: 0.1 } }, { id: 'sponge', type: 'damped-density', select: ['dom:base'], settings: { strength: o.strength ?? '1.5*max(0, (-1[um] - y) / 5[um])^2' } }] },
    ...(o.coupled ? [{ id: 'es', type: 'electrostatics', select: ['dom:film', 'dom:base'], bcs: [] }] : [])],
  ...(o.coupled ? { couplings: [{ id: 'pz', type: 'piezoelectric', from: 'solid', to: 'es' }] } : {}),
  mesh: { size: { hmax: '0.2[um]' } }, studies: [{ id: 'std', type: 'eigen', physics: o.coupled ? ['solid', 'es'] : ['solid'], settings: { nModes: 6, shift: '1.7[GHz]' }, ...o.study }],
}) as unknown as Spec;

test('model files: modes with a damped density at a wavevector, alone and with a potential; what is refused', async () => {
  const run = async (s: Spec): Promise<Solution> => runStudy(await prepareRun(s, { physicsId: 'solid', studyId: 'std' }));
  const A = await run(spec()), B = await run(spec({ coupled: true }));
  assert.ok(A.fields.every((f) => !f.name.startsWith('V')) && B.fields.some((f) => f.name === 'V_abs'));
  A.steps!.values.forEach((f, i) => { assert.ok(val(A, `fIm_${i}`) > 0 && val(A, `Q_${i}`) > 0 && val(A, `layer_${i}`) >= 0 && val(A, `layer_${i}`) <= 1, `mode ${i}`); assert.ok(Math.abs(B.steps!.values[i]! / f - 1) < 1e-8, 'no coupling: the same modes'); });
  const why = (s: Spec): string => studyReadiness(s, 'std').reasons.join(' | ');
  assert.equal(why(spec()), '');
  assert.match(why(spec({ study: { type: 'stationary', settings: {} } })), /damped density of a solid belongs to eigen and frequency studies/);
  const pml = spec().physics![0]!.bcs!.map((b) => (b.type === 'damped-density' ? { id: 'l', type: 'pml', select: ['dom:base'] } : b));
  assert.match(why(spec({ bcs: pml, study: { settings: { nModes: 3 } } })), /needs the frequency to search near/);
  await assert.rejects(run(spec({ strength: '(y + 1[um]) / 5[um]' })), /below 0 would feed the waves/);
});

test('a cell stacked along x or y repeats as the same cell stacked along z: same modes at a wavevector, over the caps and over the walls', async () => {
  const cell = (axis: 'x' | 'y' | 'z'): Spec => ({
    schema: 'amp-spec/0', id: 'turned', title: 'Cell', geometry: { dim: 3, features: [{ id: 'q', type: 'rect', settings: { size: ['0.4[um]', '0.3[um]'], center: ['0[um]', '0[um]'] } }, { id: 'c', type: 'rect', settings: { size: ['0.2[um]', '0.1[um]'], center: ['0.02[um]', '0.01[um]'] } }, { id: 'rest', type: 'difference', settings: { base: 'q', tools: ['c'], keepTools: true } },
      { id: 's', type: 'extrude', settings: { ...(axis === 'z' ? {} : { axis }), layers: [{ id: 'l1', thickness: '0.1[um]', sketch: ['rest', 'c'], nz: 1 }, { id: 'l2', thickness: '0.1[um]', sketch: ['rest'], nz: 1 }] } }] },
    materials: [{ id: 'a', select: ['dom:s'], override: { E: '100[GPa]', nu: 0.25, rho: '5000[kg/m^3]' } }],
    physics: [{ id: 'solid', type: 'elastic', select: ['dom:s'], settings: { model: '3d' }, bcs: [{ id: 'caps', type: 'periodic', select: ['bnd:s.bottom', 'bnd:s.top'], settings: { k: 0.2 } }, { id: 'walls', type: 'periodic', select: ['bnd:q.left', 'bnd:q.right'], settings: { k: 0.3 } }] }],
    mesh: { size: { hmax: '0.12[um]' } }, studies: [{ id: 'std', type: 'eigen', physics: ['solid'], settings: { nModes: 4 } }],
  }) as unknown as Spec;
  const f = async (axis: 'x' | 'y' | 'z'): Promise<number[]> => Array.from((await runStudy(await prepareRun(cell(axis), { physicsId: 'solid', studyId: 'std' }))).steps!.values);
  const z = await f('z');
  assert.ok(z[0]! > 1e8 && z[3]! > z[0]!);
  for (const axis of ['x', 'y'] as const) (await f(axis)).forEach((v, i) => assert.ok(Math.abs(v / z[i]! - 1) < 1e-8, `${axis} ${i}: ${v} ${z[i]}`));
});
