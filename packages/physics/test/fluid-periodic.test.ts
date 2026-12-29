// SPDX-License-Identifier: GPL-3.0-or-later
// Solids beside a fluid with repeating sides (DevLog/lanes/2026-12-28-wave8-a.md): an elastic plate in water at an
// oblique wavevector, modes and driven, against its closed form; the plain condition for waves along the normal against
// what it sends back; modes of a piezoelectric plate in water. Material numbers are arbitrary test numbers.
// exp(+i omega t), exp(-i k x): a mode that radiates has Im omega > 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, makeMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import { solvePiezoWaves } from '../src/coupled/piezo-modes.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { ceramic, isotropic } from './piezo-waves-common.ts';
import type { PiezoProblem } from '../src/coupled/piezo.ts';
import type { DrivenFluid } from '../src/coupled/fluid.ts';
import type { Mesh, Solution, Spec } from '@amp/spec/types';

type C = [number, number];
const add = (...v: C[]): C => v.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]), sc = (a: C, s: number): C => [a[0] * s, a[1] * s], sub = (a: C, b: C): C => add(a, sc(b, -1)), mul = (...v: C[]): C => v.reduce((a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]);
const div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, abs = (a: C): number => Math.hypot(...a);
const sqrt = (a: C): C => { const r = Math.sqrt(abs(a)), t = Math.atan2(a[1], a[0]) / 2; return [r * Math.cos(t), r * Math.sin(t)]; }, exp = (a: C): C => [Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1])];
const sin = ([x, y]: C): C => [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)], cos = ([x, y]: C): C => [Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y)], i1: C = [0, 1];
const val = (s: { scalars: Solution['scalars'] }, n: string): number => s.scalars[n]!.value;
function root(g: (w: C) => C, start: C): C {
  let a = start, b: C = [start[0] * 1.0005, start[1]], ga = g(a);
  for (let i = 0; i < 80 && abs(sub(b, a)) > 1e-12 * abs(b); i++) { const gb = g(b), s = mul(gb, div(sub(b, a), sub(gb, ga))); a = b; ga = gb; b = sub(b, s); }
  return b;
}
const nearest = (s: Solution, f: C): C => s.steps!.values.reduce<C>((b, x, i) => { const g: C = [x, (s.steps as { imag?: Float64Array }).imag![i]!]; return abs(sub(g, f)) < abs(sub(b, f)) ? g : b; }, [Infinity, 0]);

const um = 1e-6, H = 1 * um, h = H / 2, water = { c: 1500, rho: 1000 }, solid = isotropic(1e11, 0.25, 5000), mu = solid.C[3]![3]!, cL2 = solid.C[0]![0]! / 5000, cT2 = mu / 5000;

/** Plate of thickness H between two layers of water: matrix of the two potentials for motions even (S) or odd (A) about the middle, right side for a pull p0 on both faces.
 *  `gap`: thickness of the water up to faces with dp/dn = -i kE p, kE = omega / c, or with `order` 2 less k^2 c / (2 omega); absent: no end. */
function plate(w: C, k: number, even: boolean, gap?: number, order = 1): { M: [C, C, C, C]; uy: [C, C]; Z: C } {
  const w2 = mul(w, w), q2 = (c2: number): C => [w2[0] / c2 - k * k, w2[1] / c2], p = sqrt(q2(cL2)), q = sqrt(q2(cT2)), kap = sqrt(q2(water.c ** 2)), at = (v: C): C => sc(v, h);
  // potentials phi, psi at the face and their derivatives
  const f = even ? cos(at(p)) : sin(at(p)), df = even ? sc(mul(p, sin(at(p))), -1) : mul(p, cos(at(p))), g = even ? sin(at(q)) : cos(at(q)), dg = even ? mul(q, cos(at(q))) : sc(mul(q, sin(at(q))), -1);
  // p at the face = Z u_y: outgoing wave exp(-i kap y), and what the end sends back
  const kw = sc(w, 1 / water.c), k0 = order === 2 ? sub(kw, div([k * k / 2, 0], kw)) : kw, r: C = gap === undefined ? [0, 0] : mul(div(sub(kap, k0), add(kap, k0)), exp(mul([0, -2 * gap], kap)));
  const Z = mul(i1, sc(w2, water.rho), div(add([1, 0], r), mul(kap, sub([1, 0], r)))), uy: [C, C] = [df, mul([0, k], g)], qk = sub(mul(q, q), [k * k, 0]);
  return { Z, uy, M: [add(sc(mul(qk, f), -mu), mul(Z, uy[0])), add(mul([0, 2 * mu * k], dg), mul(Z, uy[1])), mul([0, -2 * k], df), sc(mul(qk, g), -1)] };
}
const mode = (k: number, even: boolean, start: C, gap?: number, order = 1): C => sc(root((f) => { const { M: m } = plate(sc(f, 2 * Math.PI), k, even, gap, order); return sub(mul(m[0], m[3]), mul(m[1], m[2])); }, start), 1);

const A = 0.1 * um, GAP = 1.5 * um;
/** Column of the plate (|y| < H/2) with water on both sides, `gap` thick, and absorbing layers of 1 um behind it or open planes. */
function column(open: 'layer' | 'plane' | 'plane2', kr: number, dim: 2 | 3 = 2): { p: Omit<PiezoProblem, 'floating' | 'study' | 'strains'>; top: string; low: string } {
  const Y = h + GAP + (open === 'layer' ? um : 0), ny = Math.round(Y / (0.0625 * um)) * 2, name = dim === 2 ? 'rect' : 'box';
  const m0 = dim === 2 ? rectTriMesh({ x: [0, A], y: [-Y, Y], nx: 1, ny, order: 2 }) : boxMesh({ x: [0, A], y: [-Y, Y], z: [0, A], nx: 1, ny, nz: 1, cell: 'tet10' }), nc = nCells(m0), k = dim === 2 ? 6 : 10;
  const mid = (c: number): number => { let y = 0; for (let a = 0; a <= dim; a++) y += m0.nodes[dim * m0.cells.conn[k * c + a]! + 1]! / (dim + 1); return Math.abs(y); };
  const dom = Int32Array.from({ length: nc }, (_, c) => (mid(c) < h ? 0 : mid(c) < h + GAP ? 1 : 2)), m = named(makeMesh({ ...m0, cells: { ...m0.cells, domain: dom }, entities: { ...m0.entities, domains: ['dom:plate', 'dom:water', 'dom:layer'].map((id) => ({ id })) } }), dom);
  const sides = dim === 2 ? ['bnd:rect.left', 'bnd:rect.right'] : ['bnd:box.xmin', 'bnd:box.xmax'], ends = dim === 2 ? ['bnd:rect.top', 'bnd:rect.bottom'] : ['bnd:box.ymin', 'bnd:box.ymax'], is = Uint8Array.from(dom, (d) => (d === 0 ? 1 : 0));
  const periodic = [{ id: 'x', select: sides, k: kr }, ...(dim === 3 ? [{ id: 'z', select: [`bnd:${name}.zmin`, `bnd:${name}.zmax`], uniform: true }] : [])];
  const fluid: DrivenFluid = { id: 'ac', cells: Uint8Array.from(dom, (d) => (d ? 1 : 0)), c: new Float64Array(nc).fill(water.c), rho: new Float64Array(nc).fill(water.rho), sides: periodic, ...(open === 'layer' ? { layers: { ids: ['open'], of: Int32Array.from(dom, (d) => (d === 2 ? 0 : -1)), R0: 1e-6, order: 2 } } : { planes: [{ id: 'open', select: ends, order: open === 'plane2' ? 2 : 1 }] }) };
  return { top: 'bnd:top', low: 'bnd:low', p: { mesh: m, model: dim === 2 ? 'plane-strain' : '3d', solid: is, dielectric: new Uint8Array(nc), matOf: new Int32Array(nc), mats: [solid], solidBcs: [], ground: [], potentials: [], periodic, fluid } };
}
/** The mesh with the two faces of the plate named. */
function named(m: Mesh, dom: Int32Array): Mesh {
  const three = m.dim === 3, k = three ? 10 : 6, conn = [...m.facets.conn], of = [...m.facets.boundary], list = [...m.entities.boundaries], n0 = list.length;
  list.push({ ...list[0]!, id: 'bnd:top' }, { ...list[0]!, id: 'bnd:low' });
  const faces = three ? [[0, 1, 2, 4, 5, 6], [0, 1, 3, 4, 8, 7], [1, 2, 3, 5, 9, 8], [0, 2, 3, 6, 9, 7]] : [[0, 1, 3], [1, 2, 4], [2, 0, 5]];
  for (let c = 0; c < dom.length; c++) if (dom[c] === 0) for (const f of faces) {
    const v = f.map((i) => m.cells.conn[k * c + i]!), y = v.map((i) => m.nodes[m.dim * i + 1]!);
    if (y.every((t) => Math.abs(Math.abs(t) - h) < 1e-9 * um && t * y[0]! > 0)) { conn.push(...v); of.push(y[0]! > 0 ? n0 : n0 + 1); }
  }
  return makeMesh({ ...m, facets: { ...m.facets, conn: Int32Array.from(conn), boundary: Int32Array.from(of) }, entities: { ...m.entities, boundaries: list } });
}

test('modes of a plate in water at an oblique wavevector: complex frequencies of the closed form, open by a layer and by planes of both orders', async () => {
  const kr = 0.04, k = (2 * Math.PI * kr) / A;   // 0.4 waves per um; water carries it off above 0.6 GHz
  let seen = 0;
  for (const open of ['layer', 'plane', 'plane2'] as const) for (const [even, start] of [[true, [1.9e9, 0.1e9]], [false, [0.8e9, 0.15e9]], [false, [2.3e9, 0.02e9]]] as Array<[boolean, C]>) {
    const free = mode(k, even, start), want = open === 'layer' ? free : mode(k, even, free, GAP, open === 'plane2' ? 2 : 1);
    const s = await solvePiezoWaves({ ...column(open, kr).p, floating: [], study: { kind: 'eigen', nModes: 8, shiftHz: want[0] } }), got = nearest(s, want), e = abs(sub(got, want));
    assert.ok(want[1] > 1e-3 * want[0] && e < 4e-3 * want[1], `${open} ${even ? 'even' : 'odd'}: ${got} against ${want} (${e / want[1]} of the decay)`);
    if (open === 'plane' && abs(sub(want, free)) > 0.02 * free[1]) seen++;
    if (open === 'plane2') assert.ok(abs(sub(want, free)) < abs(sub(mode(k, even, free, GAP), free)), 'order 2 lies closer to the open water');
  }
  assert.ok(seen >= 2, `the planes send slanted waves back, and the closed form with them is met (${seen})`);
});

test('the same plate driven at a wavevector: pressure in the water of the closed form; radiated power is the power of the load; a 3D slice agrees', async () => {
  const kr = 0.04, k = (2 * Math.PI * kr) / A, p0 = 1e6, freqs = [0.75e9, 1.2e9, 1.7e9];
  for (const [open, dim] of [['layer', 2], ['plane', 2], ['plane2', 2], ['plane2', 3], ['layer', 3]] as const) {
    const { p, top, low } = column(open, kr, dim), z = dim === 3 ? [0] : [], s = await solvePiezoDriven({ ...p, solidBcs: [{ type: 'traction', select: [top], t: [0, p0, ...z] }, { type: 'traction', select: [low], t: [0, -p0, ...z] }], terminals: [], freqs }) as unknown as Solution;
    const pr = s.fields.filter((f) => f.name === 'p_re'), pi = s.fields.filter((f) => f.name === 'p_im'), m = p.mesh, y1 = h + 1 * um;
    // the load is even over each cell: its share that goes on as exp(-i k x) is p0 sin(ka/2) / (ka/2); the others stay at the plate
    const v = Array.from({ length: m.nodes.length / dim }, (_, i) => i).filter((i) => Math.abs(m.nodes[dim * i]!) < 1e-12 && Math.abs(m.nodes[dim * i + 1]! - y1) < 1e-9 * um)[0]!, ka = k * A, part = mul(exp([0, ka / 2]), [p0 * Math.sin(ka / 2) / (ka / 2), 0]);
    freqs.forEach((f, i) => {
      const w: C = [2 * Math.PI * f, 0], t = plate(w, k, true, open === 'layer' ? undefined : GAP, open === 'plane2' ? 2 : 1), det = sub(mul(t.M[0], t.M[3]), mul(t.M[1], t.M[2]));
      const a = div(mul(part, t.M[3]), det), b = div(sc(mul(part, t.M[2]), -1), det), P = mul(t.Z, add(mul(t.uy[0], a), mul(t.uy[1], b))), kap = Math.sqrt((w[0] / water.c) ** 2 - k * k), k0 = w[0] / water.c - (open === 'plane2' ? (k * k * water.c) / (2 * w[0]) : 0);
      const r: C = open === 'layer' ? [0, 0] : mul([(kap - k0) / (kap + k0), 0], exp([0, -2 * kap * GAP])), d = y1 - h, want = div(mul(P, add(exp([0, -kap * d]), mul(r, exp([0, kap * d])))), add([1, 0], r)), got: C = [pr[i]!.data[v]!, pi[i]!.data[v]!];
      assert.ok(abs(sub(got, want)) < 2e-3 * abs(want), `${open} ${dim}D at ${f}: ${got} against ${want}`);
      const out = s.scalars[`P_open_${i}`]!.value, into = s.scalars[`P_in_${i}`]!.value;
      assert.ok(Math.abs(out / into - 1) < 1e-7 && out > 0, `power ${out} ${into}`);
      if (open === 'layer') { const want2 = (abs(P) ** 2 * kap * A * (dim === 3 ? A : 1)) / (water.rho * w[0]); assert.ok(Math.abs(out / want2 - 1) < 3e-3, `radiated ${out} against ${want2}`); }
    });
  }
});

test('modes of a piezoelectric plate in water with shorted faces: complex root of the closed form, planes and layer, and the share of the solid', async () => {
  const mat = ceramic(0), c = mat.C[1]![1]!, e = mat.e[1]![1]!, eps = mat.eps[1]![1]!, g = e / eps, cD = c + e * g, Zw = water.rho * water.c;
  // u = B sin(k y): 2 g sin(a) - (H / (eps g)) (cD k cos(a) + i omega Z sin(a)) = 0, a = k H / 2
  const want = root((f) => { const w = sc(f, 2 * Math.PI), k = sc(w, Math.sqrt(mat.rho / cD)), a = sc(k, h); return sub(sc(sin(a), 2 * g), sc(add(sc(mul(k, cos(a)), cD), mul(sc(mul(i1, w), Zw), sin(a))), H / (eps * g))); }, [Math.sqrt(cD / mat.rho) / (2 * H), 1e8]);
  for (const open of ['layer', 'plane'] as const) {
    const { p, top, low } = column(open, 0), s = await solvePiezoWaves({ ...p, dielectric: p.solid, mats: [mat], ground: [top, low], floating: [], study: { kind: 'eigen', nModes: 8, shiftHz: want[0] } }), got = nearest(s, want), i = s.steps!.values.indexOf(got[0]);
    assert.ok(abs(sub(got, want)) < 1e-3 * want[1], `${open}: ${got} against ${want}`);
    assert.ok(val(s, `solid_${i}`) > 0.2 && val(s, `solid_${i}`) <= 1, `share of the solid ${val(s, `solid_${i}`)}`);
    assert.ok(['p_re', 'V_re', 'u_re'].every((n) => s.fields.some((f) => f.name === n)));
  }
});

const model = (o: { sides?: string[]; fluidBcs?: unknown[]; study?: object; coupled?: boolean; k?: number; load?: boolean; open?: object } = {}): Spec => ({
  schema: 'amp-spec/0', id: 'wet-cell', title: 'Cell of a plate in water', geometry: { dim: 2, features: [['plate', 1, 0], ['above', 1.5, 1.25], ['below', 1.5, -1.25]].map(([id, t, y]) => ({ id, type: 'rect', settings: { size: ['0.1[um]', `${t}[um]`], center: ['0[um]', `${y}[um]`] } })) },
  materials: [{ id: 's', select: ['dom:plate'], override: { E: '100[GPa]', nu: 0.25, rho: '5000[kg/m^3]', eps_r: 10 } }, { id: 'w', select: ['dom:above', 'dom:below'], override: { c: '1500[m/s]', rho: '1000[kg/m^3]' } }],
  physics: [
    { id: 'solid', type: 'elastic', select: ['dom:plate'], settings: { model: 'plane-strain' }, bcs: [{ id: 'cell', type: 'periodic', select: ['bnd:plate.left', 'bnd:plate.right'], settings: { k: o.k ?? 0.04 } }, ...(o.load ? [{ id: 'f', type: 'pressure', select: ['bnd:plate.top'], settings: { p: '1[MPa]' } }] : [])] },
    { id: 'water', type: 'acoustics', select: ['dom:above', 'dom:below'], bcs: [{ id: 'wcell', type: 'periodic', select: o.sides ?? ['bnd:above.left', 'bnd:above.right', 'bnd:below.left', 'bnd:below.right'] }, { id: 'open', type: 'scattering', select: ['bnd:above.top', 'bnd:below.bottom'], ...(o.open ? { settings: o.open } : {}) }, ...(o.fluidBcs ?? [])] },
    ...(o.coupled ? [{ id: 'es', type: 'electrostatics', select: ['dom:plate'], bcs: [{ id: 'gnd', type: 'ground', select: ['bnd:plate.top'] }] }] : [])],
  couplings: [{ id: 'wet', type: 'acoustic-structure', from: 'solid', to: 'water' }, ...(o.coupled ? [{ id: 'pz', type: 'piezoelectric', from: 'solid', to: 'es' }] : [])],
  mesh: { size: { hmax: '0.1[um]' } }, studies: [{ id: 'std', type: 'eigen', physics: o.coupled ? ['solid', 'water', 'es'] : ['solid', 'water'], settings: { nModes: 6, shift: '1.9[GHz]' }, ...o.study }],
}) as unknown as Spec;

test('model files: a repeating plate in repeating water, modes and driven, alone and with a potential; what is refused', async () => {
  const run = async (s: Spec): Promise<Solution> => runStudy(await prepareRun(s, { physicsId: 'solid', studyId: 'std' })), k = (2 * Math.PI * 0.04) / A;
  const why = (s: Spec): string => studyReadiness(s, 'std').reasons.join(' | ');
  assert.equal(why(model()), '');
  const a = await run(model()), b = await run(model({ coupled: true })), want = mode(k, true, mode(k, true, [1.9e9, 0.1e9]), 1.5 * um);
  for (const s of [a, b]) { const got = nearest(s, want); assert.ok(abs(sub(got, want)) < 1e-2 * want[1], `${got} against ${want}`); }
  assert.ok(b.fields.some((f) => f.name === 'V_abs') && !a.fields.some((f) => f.name.startsWith('V')) && a.fields.some((f) => f.name === 'p_abs'));
  const c = await run(model({ open: { order: 2 } })), want2 = mode(k, true, want, 1.5 * um, 2), got2 = nearest(c, want2);
  assert.ok(abs(sub(got2, want2)) < 1e-2 * want2[1], `order 2: ${got2} against ${want2}`);
  assert.match(why(model({ open: { order: 1, center: ['0[um]', '0[um]', '0[um]'] } })), /always of the second order/);
  const freq = { type: 'frequency', settings: { values: ['1.2[GHz]'] } }, d = await run(model({ load: true, study: freq }));
  assert.ok(val(d, 'P_open') > 0 && Math.abs(val(d, 'P_open') / val(d, 'P_in') - 1) < 1e-6, `${val(d, 'P_open')} ${val(d, 'P_in')}`);
  assert.match(why(model({ study: { settings: { nModes: 3 } } })), /need the frequency to search near/);
  assert.match(why(model({ fluidBcs: [{ id: 'in', type: 'plane-wave', settings: { direction: '90[deg]', amplitude: '1[Pa]' } }] })), /modes have no source/);
  assert.match(why(model({ study: freq, fluidBcs: [{ id: 'in', type: 'plane-wave', settings: { direction: '90[deg]', amplitude: '1[Pa]' } }] })), /plane wave together with periodic sides is not solved/);
  const dry = model(); (dry.physics![0] as { bcs: unknown[] }).bcs = [];
  assert.match(why(dry), /need a periodic condition of the solid 'solid' on the same two planes/);
});
