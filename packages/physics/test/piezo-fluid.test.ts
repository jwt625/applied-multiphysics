// SPDX-License-Identifier: GPL-3.0-or-later
// Driven solids in a fluid (DevLog/lanes/2026-12-28-plate-in-water.md): a piezoelectric plate between two half spaces of
// water against its closed form, driven by a voltage and by a sound wave; spheres in a plane wave against series; power
// balance; transmit against receive. Material numbers are arbitrary test numbers. Sizes about 1 um, 1 to 3 GHz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, makeMesh, nCells, nNodes, rectTriMesh } from '../src/common/mesh.ts';
import { facetTable } from '../src/common/scalar.ts';
import { isotropicStiffness } from '../src/coupled/tensors.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { solvePiezoDriven, type PiezoDrivenProblem } from '../src/coupled/piezo-driven.ts';
import type { DrivenFluid } from '../src/coupled/fluid.ts';
import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { ceramic } from './piezo-waves-common.ts';

type C = [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, sc = (a: C, s: number): C => [a[0] * s, a[1] * s], abs = (a: C): number => Math.hypot(...a);
const sqrt = (a: C): C => { const r = Math.sqrt(abs(a)), t = Math.atan2(a[1], a[0]) / 2; return [r * Math.cos(t), r * Math.sin(t)]; };
const sin = ([x, y]: C): C => [Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y)], cos = ([x, y]: C): C => [Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y)];
const near = (got: C | number, want: C | number, tol: number, what: string): void => { const a: C = typeof got === 'number' ? [got, 0] : got, b: C = typeof want === 'number' ? [want, 0] : want, e = Math.hypot(a[0] - b[0], a[1] - b[1]) / abs(b); assert.ok(e < tol, `${what}: ${a} against ${b} (${e.toExponential(2)})`); };

const um = 1e-6, water = { c: 1500, rho: 1000 };
const val = (s: Solution, n: string, i: number): number => s.scalars[`${n}_${i}`]!.value, cx = (s: Solution, n: string, i: number): C => [val(s, `${n}_re`, i), val(s, `${n}_im`, i)];

/** Column through a plate (|y| < 0.5 um), water to 1.5 um on both sides, then 1 um of absorbing layer. */
const W0 = 0.1 * um, L0 = 1 * um, mat = ceramic(0, 0.01), freqs = [1e9, 2.0e9, 3e9];
function column(o: Partial<PiezoDrivenProblem>, wave?: DrivenFluid['wave']): PiezoDrivenProblem {
  const m0 = rectTriMesh({ x: [0, W0], y: [-2.5 * um, 2.5 * um], nx: 1, ny: 100, order: 2 }), nc = nCells(m0), dom = new Int32Array(nc);
  for (let c = 0; c < nc; c++) { let y = 0; for (let a = 0; a < 3; a++) y += m0.nodes[2 * m0.cells.conn[6 * c + a]! + 1]! / 3; dom[c] = Math.abs(y) < L0 / 2 ? 0 : Math.abs(y) < 1.5 * um ? 1 : 2; }
  const m = makeMesh({ ...m0, cells: { ...m0.cells, domain: dom }, entities: { ...m0.entities, domains: ['dom:plate', 'dom:water', 'dom:layer'].map((id) => ({ id })) } });
  const solid = Uint8Array.from(dom, (d) => (d === 0 ? 1 : 0)), k = 6;
  // the electrodes: facets on the two faces of the plate
  const f = faceEntities(m, (y) => (Math.abs(y - L0 / 2) < 1e-9 * um ? 'bnd:top' : Math.abs(y + L0 / 2) < 1e-9 * um ? 'bnd:low' : null), solid, k);
  return { mesh: f, model: 'plane-strain', solid, dielectric: solid.slice(), matOf: new Int32Array(nc), mats: [mat], solidBcs: [{ type: 'roller', select: ['bnd:rect.left'] }, { type: 'roller', select: ['bnd:rect.right'] }], ground: ['bnd:low'], potentials: [], terminals: [{ id: 'top', select: ['bnd:top'], V: 1 }], freqs,
    fluid: { id: 'ac', cells: Uint8Array.from(dom, (d) => (d ? 1 : 0)), c: new Float64Array(nc).fill(water.c), rho: new Float64Array(nc).fill(water.rho), layers: { ids: ['open'], of: Int32Array.from(dom, (d) => (d === 2 ? 0 : -1)), R0: 1e-6, order: 2 }, ...(wave ? { wave } : {}) }, ...o };
}
/** The mesh with the faces of the solid named by their height added to its facets. */
function faceEntities(m: Mesh, name: (y: number) => string | null, solid: Uint8Array, k: number): Mesh {
  const conn = [...m.facets.conn], of = [...m.facets.boundary], list = [...m.entities.boundaries], ids = new Map<string, number>();
  for (let c = 0; c < solid.length; c++) if (solid[c]) for (const [a, b, e] of [[0, 1, 3], [1, 2, 4], [2, 0, 5]] as const) {
    const v = [a, b, e].map((i) => m.cells.conn[k * c + i]!), y = v.map((i) => m.nodes[2 * i + 1]!), id = Math.abs(y[0]! - y[1]!) < 1e-15 ? name(y[0]!) : null;
    if (!id) continue;
    if (!ids.has(id)) { ids.set(id, list.length); list.push({ ...list[0]!, id }); }
    conn.push(...v); of.push(ids.get(id)!);
  }
  return makeMesh({ ...m, facets: { ...m.facets, conn: Int32Array.from(conn), boundary: Int32Array.from(of) }, entities: { ...m.entities, boundaries: list } });
}
/** Admittance per area and pressure at the faces of the plate for 1 V; stiffened plate loaded by rho c on both sides. */
function plate(f: number): { Y: C; p: C } {
  const w = 2 * Math.PI * f, c = mat.C[1]![1]!, e = mat.e[1]![1]!, eps = mat.eps[1]![1]!, h = e / eps, Z = water.rho * water.c, cD: C = [c + e * h, 0.01 * c], k = div([w, 0], sqrt([cD[0] / mat.rho, cD[1] / mat.rho])), a: C = [k[0] * L0 / 2, k[1] * L0 / 2];
  // u = A sin(k y): c^D k A cos - h D = - i w Z A sin; V = 2 h A sin - D L / eps; Q = - D
  const A = div([h, 0], add(mul(mul(cD, k), cos(a)), mul([0, w * Z], sin(a)))), us = mul(A, sin(a)), V = add([2 * h * us[0], 2 * h * us[1]], [-L0 / eps, 0]);
  return { Y: div([0, -w], V), p: div(mul([0, w * Z], us), V) };
}

test('piezoelectric plate between two half spaces of water: admittance, pressure and radiated power', async () => {
  const s = await solvePiezoDriven(column({}));
  freqs.forEach((f, i) => {
    const t = plate(f), P = (W0 * abs(t.p) ** 2) / (water.rho * water.c);
    near(cx(s, 'Y_top', i), [t.Y[0] * W0, t.Y[1] * W0], 1e-4, `Y at ${f}`);
    near(val(s, 'P_open', i), P, 1e-4, `radiated power at ${f}`);
    near(val(s, 'P_in', i), 0.5 * t.Y[0] * W0, 1e-4, `power of the source at ${f}`);
    near(val(s, 'P_in', i), val(s, 'P_open', i) + val(s, 'P_loss', i), 1e-9, 'balance');
  });
  assert.deepEqual((s as { notes?: string[] }).notes ?? [], []);
});

test('the same plate hit by a sound wave from above: current into a short circuit and voltage at an open one', async () => {
  const wave = { id: 'in', d: [0, -1], P: 1e5 }, Z = water.rho * water.c;
  const short = await solvePiezoDriven(column({ terminals: [{ id: 'top', select: ['bnd:top'], V: 0 }] }, wave)), oc = await solvePiezoDriven(column({ terminals: [{ id: 'top', select: ['bnd:top'] }] }, wave));
  freqs.forEach((f, i) => {
    // reciprocity: I = 2 W p_t P / (Z V), both pressures taken at the face
    const t = plate(f), k = (2 * Math.PI * f) / water.c, at: C = [Math.cos(k * L0 / 2), Math.sin(k * L0 / 2)], I = mul([(2 * W0 * wave.P) / Z, 0], mul(t.p, at)), got = cx(short, 'I_top', i);
    near(abs(got), abs(I), 1e-4, `short-circuit current at ${f}`);
    near(abs(cx(oc, 'V_top', i)), abs(I) / (abs(t.Y) * W0), 1e-4, `open voltage at ${f}`);
    near(got, got[0] * I[0] + got[1] * I[1] < 0 ? [-I[0], -I[1]] : I, 1e-4, `phase of the current at ${f}`);
    // what the wave loses is scattered or lost in the plate
    near(val(short, 'P_in', i), val(short, 'P_open', i) + val(short, 'P_loss', i), 1e-9, 'balance');
  });
});

// ------------------------------------------------------------------------------------------------ spheres and a cube in 3D

/** j_n and y_n, n = 0..N, and their derivatives */
function sph(N: number, x: number) {
  const M = N + 30, j = new Float64Array(M + 2), y = new Float64Array(N + 2); j[M] = 1e-100;
  for (let n = M; n > 0; n--) { j[n - 1] = ((2 * n + 1) / x) * j[n]! - j[n + 1]!; if (Math.abs(j[n - 1]!) > 1e150) for (let i = n - 1; i <= M; i++) j[i]! *= 1e-150; }
  const s = Math.abs(Math.sin(x)) > 0.5 ? Math.sin(x) / x / j[0]! : (Math.sin(x) / x ** 2 - Math.cos(x) / x) / j[1]!;
  for (let n = 0; n <= M; n++) j[n]! *= s;
  y[0] = -Math.cos(x) / x; y[1] = -Math.cos(x) / x ** 2 - Math.sin(x) / x;
  for (let n = 1; n <= N; n++) y[n + 1] = ((2 * n + 1) / x) * y[n]! - y[n - 1]!;
  const d = (f: ArrayLike<number>, n: number) => (n / x) * f[n]! - f[n + 1]!;
  return { j, y, dj: (n: number) => d(j, n), dy: (n: number) => d(y, n) };
}
const N = 12;
/** c_n of the scattered pressure sum c_n h_n^(2)(k r) P_n(cos t), incident wave exp(-i k z), rigid or elastic sphere (displacement potentials) */
function series(k: number, R: number, w: number, rho: number, s: { cL: number; cT: number; rho: number } | null): C[] {
  const out: C[] = [];
  for (let n = 0; n <= N; n++) {
    const b = sph(N, k * R), h: C = [b.j[n]!, -b.y[n]!], dh: C = [b.dj(n), -b.dy(n)], inc: C = sc(([[1, 0], [0, -1], [-1, 0], [0, 1]] as C[])[n % 4]!, 2 * n + 1);
    let q = 0;
    if (s) {
      const xl = (w / s.cL) * R, xt = (w / s.cT) * R, L = sph(N, xl), T = sph(N, xt), G = n * (n + 1), mu = s.rho * s.cT ** 2;
      const s1 = (G - xt * xt / 2) * L.j[n]! - 2 * xl * L.dj(n), s2 = G * (xt * T.dj(n) - T.j[n]!), t1 = xl * L.dj(n) - L.j[n]!, t2 = (G - 1 - xt * xt / 2) * T.j[n]! - xt * T.dj(n);
      const B = n ? -t1 / t2 : 0;
      q = ((xl * L.dj(n) + B * G * T.j[n]!) / R) / (-(2 * mu / R ** 2) * (s1 + B * s2));
    }
    const g = rho * w * w * q / k;
    out.push(div(sc(inc, g * b.j[n]! - b.dj(n)), add(dh, sc(h, -g))));
  }
  return out;
}

const val0 = (s: Solution, n: string): number => s.scalars[n]!.value, cx0 = (s: Solution, n: string): C => [val0(s, `${n}_re`), val0(s, `${n}_im`)];
/**
 * Ball of water of radius A about a body of half size R: a grid of cubes, bent to the ball, straight edges but for those on
 * the spheres. `round`: the body is a sphere, a quarter of the space (x, y > 0); else a cube, the whole space.
 */
function ball(o: { R: number; A: number; n1: number; n2: number; round: boolean }): { mesh: Mesh; body: Uint8Array } {
  const n = o.n1 + o.n2, lo = o.round ? 0 : -n, line = (i: number): number => { const a = Math.abs(i); return Math.sign(i) * (a <= o.n1 ? (o.R * a) / o.n1 : o.R + ((o.A - o.R) * (a - o.n1)) / o.n2); };
  const m = boxMesh({ x: [lo, n], y: [lo, n], z: [-n, n], nx: n - lo, ny: n - lo, nz: 2 * n, cell: 'tet10' }), nn = nNodes(m), nodes = new Float64Array(3 * nn), cc = m.cells.conn, nc = nCells(m);
  for (let v = 0; v < nn; v++) {
    const x = [0, 1, 2].map((d) => { const u = m.nodes[3 * v + d]!, l = Math.floor(u + 1e-9); return u - l < 1e-6 ? line(l) : (line(l) + line(l + 1)) / 2; });
    const a = Math.max(...x.map(Math.abs)), r = Math.hypot(...x), t = o.round ? 1 : Math.max(0, (a - o.R) / (o.A - o.R)), s = r > 0 ? 1 - t + (t * a) / r : 1;
    for (let d = 0; d < 3; d++) nodes[3 * v + d] = x[d]! * s;
  }
  const rad = (v: number): number => Math.hypot(nodes[3 * v]!, nodes[3 * v + 1]!, nodes[3 * v + 2]!), on = (u: number, v: number, r: number): boolean => Math.abs(rad(u) / r - 1) < 1e-6 && Math.abs(rad(v) / r - 1) < 1e-6;
  const body = new Uint8Array(nc);
  for (let c = 0; c < nc; c++) {
    [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]].forEach(([i, j], e) => { const u = cc[10 * c + i!]!, v = cc[10 * c + j!]!, q = cc[10 * c + 4 + e]!; if ((o.round && on(u, v, o.R)) || on(u, v, o.A)) return; for (let d = 0; d < 3; d++) nodes[3 * q + d] = (nodes[3 * u + d]! + nodes[3 * v + d]!) / 2; });
    let a = 0; for (let d = 0; d < 3; d++) { let g = 0; for (let i = 0; i < 4; i++) g += m.nodes[3 * cc[10 * c + i]! + d]! / 4; a = Math.max(a, Math.abs(g)); }
    body[c] = a < o.n1 ? 1 : 0;
  }
  return { mesh: makeMesh({ ...m, nodes, cells: { ...m.cells, domain: Int32Array.from(body, (b) => 1 - b) }, entities: { ...m.entities, domains: [{ id: 'dom:body' }, { id: 'dom:water' }] } }), body };
}
const around = (body: Uint8Array, sides: string[], wave?: DrivenFluid['wave']): DrivenFluid => ({ id: 'ac', cells: body.map((b) => 1 - b), c: new Float64Array(body.length).fill(water.c), rho: new Float64Array(body.length).fill(water.rho), spheres: [{ id: 'open', select: sides.map((s) => `bnd:box.${s}`), center: [0, 0, 0] }], ...(wave ? { wave } : {}) });

test('sphere in a plane wave: scattered field and power against the series, rigid and elastic', async () => {
  const R = 0.4 * um, f = 1.5e9, w = 2 * Math.PI * f, k = w / water.c, P = 1e5, E = 5e10, nu = 0.3, rho = 2500, { mesh: m, body } = ball({ R, A: 1 * um, n1: 3, n2: 4, round: true });
  for (const elastic of [false, true]) {
    const s = await solvePiezoDriven({ mesh: m, model: '3d', solid: elastic ? body : new Uint8Array(body.length), dielectric: new Uint8Array(body.length), matOf: new Int32Array(body.length), mats: [{ rho, C: isotropicStiffness(E, nu) }],
      solidBcs: elastic ? [{ type: 'roller', select: ['bnd:box.xmin'] }, { type: 'roller', select: ['bnd:box.ymin'] }] : [], ground: [], potentials: [], terminals: [], freqs: [f], fluid: around(body, ['xmax', 'ymax', 'zmin', 'zmax'], { id: 'in', d: [0, 0, 1], P }) });
    const c = series(k, R, w, water.rho, elastic ? { cL: Math.sqrt((E * (1 - nu)) / ((1 + nu) * (1 - 2 * nu) * rho)), cT: Math.sqrt(E / (2 * (1 + nu) * rho)), rho } : null);
    // a quarter of the scattered power
    const W = ((P ** 2 / (2 * water.rho * water.c)) * Math.PI * c.reduce((a, q, n) => a + abs(q) ** 2 / (2 * n + 1), 0)) / k ** 2;
    near(val0(s, 'P_open'), W, elastic ? 6e-3 : 2e-3, `scattered power, ${elastic ? 'elastic' : 'rigid'}`);
    near(val0(s, 'P_in'), val0(s, 'P_open'), 1e-9, 'power taken out of the wave');
    const re = s.fields.find((x) => x.name === 'p_sc_re')!.data, im = s.fields.find((x) => x.name === 'p_sc_im')!.data;
    let e = 0, g = 0;
    for (let v = 0; v < re.length; v++) if (Number.isFinite(re[v]!)) {
      const x = m.nodes.subarray(3 * v, 3 * v + 3), r = Math.hypot(...x), b = sph(N, k * r), t = x[2]! / r, L = [1, t];
      let p: C = [0, 0];
      for (let n = 0; n <= N; n++) { if (n > 1) L.push(((2 * n - 1) * t * L[n - 1]! - (n - 1) * L[n - 2]!) / n); p = add(p, mul(c[n]!, [b.j[n]! * L[n]!, -b.y[n]! * L[n]!])); }
      e += (re[v]! - P * p[0]) ** 2 + (im[v]! - P * p[1]) ** 2; g += (P * abs(p)) ** 2;
    }
    assert.ok(Math.sqrt(e / g) < 0.012, `scattered field: ${Math.sqrt(e / g)}`);
  }
});

test('piezoelectric cube in water: what it sends in a direction and what it receives from there are the same number', async () => {
  const R = 0.3 * um, f = 1.5e9, w = 2 * Math.PI * f, k = w / water.c, { mesh: m0, body } = ball({ R, A: 0.9 * um, n1: 2, n2: 3, round: false });
  // the faces of the cube as facets: electrodes below and above
  const conn = [...m0.facets.conn], of = [...m0.facets.boundary], cc = m0.cells.conn, wet: number[][] = [];
  for (let c = 0; c < body.length; c++) if (body[c]) for (const l of [[1, 2, 3, 5, 9, 8], [0, 3, 2, 7, 9, 6], [0, 1, 3, 4, 8, 7], [0, 2, 1, 6, 5, 4]]) {
    const v = l.map((a) => cc[10 * c + a]!), d = [0, 1, 2].find((i) => v.every((q) => Math.abs(Math.abs(m0.nodes[3 * q + i]!) / R - 1) < 1e-9) && Math.abs(m0.nodes[3 * v[0]! + i]! - m0.nodes[3 * v[1]! + i]!) < 1e-6 * R);
    if (d === undefined) continue;
    wet.push(v); if (d === 2) { conn.push(...v); of.push(m0.nodes[3 * v[0]! + 2]! > 0 ? 7 : 6); }
  }
  const m = makeMesh({ ...m0, facets: { ...m0.facets, conn: Int32Array.from(conn), boundary: Int32Array.from(of) }, entities: { ...m0.entities, boundaries: [...m0.entities.boundaries, { ...m0.entities.boundaries[0]!, id: 'bnd:low' }, { ...m0.entities.boundaries[0]!, id: 'bnd:top' }] } });
  const material = ceramic(0.4), sides = ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'], run = (V: number, wave?: DrivenFluid['wave']) => solvePiezoDriven({ mesh: m, model: '3d', solid: body, dielectric: body, matOf: new Int32Array(body.length), mats: [material], solidBcs: [], ground: ['bnd:low'], potentials: [], terminals: [{ id: 'top', select: ['bnd:top'], V }], freqs: [f], fluid: around(body, sides, wave) });
  const send = await run(1), F = (n: string): Float64Array => send.fields.find((x) => x.name === n)!.data, ur = F('u_re'), ui = F('u_im'), pr = F('p_re'), pi = F('p_im'), tf = facetTable(m, 6);
  near(val0(send, 'P_in'), val0(send, 'P_open'), 1e-9, 'power of the source');
  // Helmholtz integral over the faces of the cube: int [G dp/dn - p dG/dn], n into the cube, dp/dn = rho w^2 u . n
  const integral = (green: (x: number[], n: number[]) => [C, C]): C => {
    let sum: C = [0, 0];
    for (const v of wet) {
      const X = v.slice(0, 3).map((q) => [...m.nodes.subarray(3 * q, 3 * q + 3)]), a = [0, 1, 2].map((d) => X[1]![d]! - X[0]![d]!), b = [0, 1, 2].map((d) => X[2]![d]! - X[0]![d]!), nv = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!], area = Math.hypot(...nv), out = nv.reduce((t, x, d) => t + x * X[0]![d]!, 0) > 0 ? -1 : 1, nrm = nv.map((x) => (out * x) / area);
      for (let q = 0; q < tf.rule.n; q++) {
        const x = [0, 0, 0]; let p: C = [0, 0], u: C = [0, 0];
        v.forEach((g, i) => { const S = tf.N[6 * q + i]!; for (let d = 0; d < 3; d++) { x[d]! += S * m.nodes[3 * g + d]!; u = add(u, [S * nrm[d]! * ur[3 * g + d]!, S * nrm[d]! * ui[3 * g + d]!]); } p = add(p, [S * pr[g]!, S * pi[g]!]); });
        const [G, dG] = green(x, nrm), A = mul(G, [water.rho * w * w * u[0], water.rho * w * w * u[1]]), B = mul(p, dG), s = area * tf.rule.wts[q]!;
        sum = add(sum, [s * (A[0] - B[0]), s * (A[1] - B[1])]);
      }
    }
    return sum;
  };
  // the field of the solve is the one that its values on the cube send out
  let e = 0, g = 0;
  for (let v = 0; v < pr.length; v += 37) { const y = [...m.nodes.subarray(3 * v, 3 * v + 3)], r = Math.hypot(...y); if (r < 0.65 * um || !Number.isFinite(pr[v]!)) continue;
    const p = integral((x, n) => { const d = x.map((t, i) => t - y[i]!), s = Math.hypot(...d), G: C = [Math.cos(k * s) / (4 * Math.PI * s), -Math.sin(k * s) / (4 * Math.PI * s)], h = d.reduce((t, z, i) => t + z * n[i]!, 0) / s; return [G, mul(G, [-h / s, -h * k])]; });
    e += (pr[v]! - p[0]) ** 2 + (pi[v]! - p[1]) ** 2; g += abs(p) ** 2; }
  assert.ok(Math.sqrt(e / g) < 0.03, `field against the integral: ${Math.sqrt(e / g)}`);
  // sent towards -d at a large distance r: p = S exp(-i k r) / (4 pi r) for 1 V; received from there: Q = S P / (rho w^2) into a short circuit
  for (const d of [[0.6, 0, 0.8], [1 / 3, -2 / 3, 2 / 3]]) {
    const S = integral((x, n) => { const a = -k * x.reduce((t, z, i) => t + z * d[i]!, 0), G: C = [Math.cos(a), Math.sin(a)]; return [G, mul(G, [0, -k * d.reduce((t, z, i) => t + z * n[i]!, 0)])]; });
    const Q = cx0(await run(0, { id: 'in', d, P: 1e5 }), 'Q_top');
    near(Q, [(S[0] * 1e5) / (water.rho * w * w), (S[1] * 1e5) / (water.rho * w * w)], 1e-6, `direction ${d}`);
  }
});

// ------------------------------------------------------------------------------------------------ model files

const q = (value: number, unit: string) => ({ value, unit });
/** Small plate in a box of water with absorbing layers, 2D or 3D; `also` changes the text of the model. */
function model(dim: 2 | 3, also: (s: Record<string, any>) => void = () => {}): Spec {
  const U = (v: number) => q(v, 'um'), rect = (id: string, w: number, h: number) => ({ id, type: 'rect', settings: { size: [U(w), U(h)], center: [U(0), U(0)] } }), M = ceramic(0);
  const geometry = dim === 2 ? { dim, features: [rect('plate', 0.6, 0.3), rect('near', 1.6, 1.3), rect('far', 2.6, 2.3), { id: 'layer', type: 'difference', settings: { base: 'far', tools: ['near'], keepTools: true } }, { id: 'water', type: 'difference', settings: { base: 'near', tools: ['plate'], keepTools: true } }] } : { dim, features: [{ id: 'x', type: 'box', settings: { size: [U(1), U(1), U(1)], center: [U(0), U(0), U(0)] } }] };
  const mat = { rho: q(M.rho, 'kg/m^3'), loss_factor: 0.01, eps_r: { symmetry: 'uniaxial', unit: '1', components: { perp: 600, par: 500 } }, C: { symmetry: 'hexagonal-6mm', unit: 'Pa', components: { C11: 1.3e11, C12: 7e10, C13: 6e10, C33: 1.0e11, C44: 3e10 } }, e_piezo: { symmetry: 'hexagonal-6mm', unit: 'C/m^2', components: { e15: 8, e31: -3, e33: 10 } } };
  const s: Record<string, any> = {
    schema: 'amp-spec/0', id: 'wet', title: 'wet', geometry,
    materials: [{ id: 'piezo', select: ['dom:plate'], override: mat }, { id: 'h2o', select: ['dom:water', 'dom:layer'], override: { rho: q(1000, 'kg/m^3'), c: q(1500, 'm/s') } }],
    physics: [{ id: 'solid', type: 'elastic', select: ['dom:plate'], settings: { model: 'plane-strain' }, bcs: [] },
      { id: 'es', type: 'electrostatics', select: ['dom:plate'], bcs: [{ id: 'gnd', type: 'ground', select: ['bnd:plate.bottom'] }, { id: 'top', type: 'terminal', select: ['bnd:plate.top'], settings: {} }] },
      { id: 'ac', type: 'acoustics', select: ['dom:water', 'dom:layer'], bcs: [{ id: 'open', type: 'pml', select: ['dom:layer'] }, { id: 'in', type: 'plane-wave', select: ['dom:water', 'dom:layer'], settings: { direction: q(60, 'deg'), amplitude: q(1, 'Pa') } }] }],
    couplings: [{ id: 'fsi', type: 'acoustic-structure', from: 'solid', to: 'ac' }, { id: 'pz', type: 'piezoelectric', from: 'solid', to: 'es', settings: { euler: [q(0, 'deg'), q(-90, 'deg'), q(0, 'deg')] } }],
    mesh: { size: { hmax: U(0.15) } }, studies: [{ id: 'st', type: 'frequency', physics: ['solid', 'es', 'ac'], settings: { values: [q(1.5, 'GHz')] } }],
  };
  also(s);
  return s as unknown as Spec;
}

test('model file: the wave of a plate in water gives a voltage; steady names, balance, and clear refusals', async () => {
  const s = await runStudy(await prepareRun({ spec: model(2), studyId: 'st' })), v = (n: string): number => s.scalars[`solid.${n}`]!.value;
  assert.ok(v('V_top_abs') > 0 && Math.abs(v('I_top_abs')) < 1e-9 * 2 * Math.PI * 1.5e9 * v('V_top_abs') * 1e-8, 'open terminal');
  near(v('P_in'), v('P_open') + v('P_loss'), 1e-9, 'balance');
  for (const n of ['p_abs', 'p_sc_re']) assert.equal(s.fields.find((x) => x.name === n)?.physics, 'ac');
  // without the electric field: the solid alone in the water
  const dry = model(2, (x) => { x.physics.splice(1, 1); x.couplings.pop(); x.studies[0].physics = ['solid', 'ac']; x.materials[0].override = { rho: q(7000, 'kg/m^3'), E: q(1e11, 'Pa'), nu: 0.3 }; });
  const d = await runStudy(await prepareRun({ spec: dry, studyId: 'st' }));
  near(d.scalars['solid.P_in']!.value, d.scalars['solid.P_open']!.value, 1e-9, 'balance of a solid without losses');
  const why = (f: (x: Record<string, any>) => void): string => studyReadiness(model(2, f), 'st').reasons.join(' | ');
  assert.equal(why(() => {}), '');
  assert.match(why((x) => { x.physics[2].bcs.shift(); }), /needs an open side/);
  assert.match(why((x) => { x.physics[2].bcs[1].settings = { vector: [1, 0, 0], amplitude: q(1, 'Pa') }; }), /give its angle as direction/);
  assert.match(why((x) => { x.physics[2].bcs.push({ id: 'z', type: 'impedance', select: ['bnd:far.top'], settings: { Z: q(1e6, 'Pa*s/m') } }); }), /'impedance' is not solved together with a solid/);
  assert.match(why((x) => { x.studies[0] = { id: 'st', type: 'eigen', physics: ['solid', 'es', 'ac'], settings: { nModes: 2, shift: q(1, 'GHz') } }; }), /modes have no source; remove the plane wave/);
});
