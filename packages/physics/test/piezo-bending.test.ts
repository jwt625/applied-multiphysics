// SPDX-License-Identifier: GPL-3.0-or-later
// Bending of long thin piezoelectric beams in a cut of a trigonal crystal (DevLog/lanes/2026-12-28-solids-b.md).
// Under a couple M a uniform beam has the one stress M y / I along its length, whatever its anisotropy. By reciprocity a free
// strain d.E of a small coupling then bends it with the curvature (1/I) integral of y (d.E)_xx over the section, exactly and
// for every ratio of width to height. The crystal is turned here by its own loops, not by the functions of the solver.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';
import { eulerZXZ, piezoMatrix, stiffnessMatrix, type Mat } from '../src/coupled/tensors.ts';
import type { Mesh, Spec } from '@amp/spec/types';

// lithium niobate: C and e of Ogi 2002 Table III, clamped permittivity and density of Weis and Gaylord 1985 (materials/linbo3-congruent.yaml)
const EPS0 = 8.8541878128e-12, rho = 4628;
const C0 = stiffnessMatrix('trigonal-3m', { C11: 199.5e9, C12: 55.27e9, C13: 67.67e9, C14: 8.7e9, C33: 235.2e9, C44: 59.48e9 });
const e0 = piezoMatrix('trigonal-3m', { e15: 3.65, e22: 2.39, e31: 0.31, e33: 1.72 });
const eps0: Mat = [[44.3 * EPS0, 0, 0], [0, 44.3 * EPS0, 0], [0, 0, 27.9 * EPS0]];

/** Solution of A X = B by elimination with pivoting. */
function solve(A: Mat, B: Mat): Mat {
  const n = A.length, M = A.map((r, i) => [...r, ...B[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i]![c]!) > Math.abs(M[p]![c]!)) p = i;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let i = 0; i < n; i++) if (i !== c) { const f = M[i]![c]! / M[c]![c]!; for (let j = c; j < M[i]!.length; j++) M[i]![j]! -= f * M[c]![j]!; }
  }
  return M.map((r, i) => r.slice(n).map((v) => v / r[i]!));
}
const T3 = (M: Mat) => M[0]!.map((_, j) => M.map((r) => r[j]!));
const V6 = [[0, 0], [1, 1], [2, 2], [1, 2], [0, 2], [0, 1]] as const, IX = [[0, 5, 4], [5, 1, 3], [4, 3, 2]];
/** Matrices that turn Voigt stress (T) and engineering strain (N) from the crystal to the model. */
function bond(R: Mat): { T: Mat; N: Mat } {
  const T = V6.map(() => new Array<number>(6).fill(0));
  V6.forEach(([i, j], I) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) T[I]![IX[a]![b]!]! += R[i]![a]! * R[j]![b]!; });
  return { T, N: T.map((r, I) => r.map((v, J) => v * (I > 2 ? 2 : 1) / (J > 2 ? 2 : 1))) };
}
const mul = (A: Mat, B: Mat): Mat => A.map((r) => B[0]!.map((_, j) => r.reduce((s, a, k) => s + a * B[k]![j]!, 0)));
/** Material turned by R with the coupling times g; d (3 x 6) and the compliance along x in the model frame. */
function cut(R: Mat, g = 1) {
  const { T } = bond(R), C = mul(mul(T, C0), T3(T)), e = mul(mul(R, e0), T3(T)).map((r) => r.map((v) => v * g)), eps = mul(mul(R, eps0), T3(R));
  const S = solve(C, V6.map((_, i) => V6.map((_, j) => (i === j ? 1 : 0))));
  return { mat: { rho, C, e, eps }, d: mul(e, S), s11: S[0]![0]! };
}
const deg = Math.PI / 180;

type Box = { id: string; x: [number, number]; y: [number, number]; z: [number, number] };
type Beam = { boxes: Box[]; euler: number[]; hx: number; hz: number; refine?: object[]; g?: number; ground: string[]; live?: string[]; bcs?: object[]; volt?: string; study?: object };
const UM = (v: number) => ({ value: v, unit: 'um' });
/** Lithium niobate boxes (um), clamped at x = 0; the electrodes are faces. g: factor of the piezoelectric constants. */
async function run(o: Beam) {
  const doms = o.boxes.map((b) => `dom:${b.id}`), g = o.g ?? 1;
  const spec = {
    schema: 'amp-spec/0', id: 'beam', title: 'beam',
    geometry: { dim: 3, features: o.boxes.map((b) => ({ id: b.id, type: 'box', settings: { size: [b.x, b.y, b.z].map((r) => UM(r[1] - r[0])), center: [b.x, b.y, b.z].map((r) => UM((r[0] + r[1]) / 2)) } })) },
    materials: [{ id: 'ln', select: doms, override: { rho: { value: rho, unit: 'kg/m^3' },
      C: { symmetry: 'trigonal-3m', unit: 'GPa', components: { C11: 199.5, C12: 55.27, C13: 67.67, C14: 8.7, C33: 235.2, C44: 59.48 } },
      e_piezo: { symmetry: 'trigonal-3m', unit: 'C/m^2', components: { e15: 3.65 * g, e22: 2.39 * g, e31: 0.31 * g, e33: 1.72 * g } },
      eps_r: { symmetry: 'uniaxial', components: { perp: 44.3, par: 27.9 } } } }],
    physics: [
      { id: 'solid', type: 'elastic', select: doms, settings: { model: '3d' }, bcs: [{ id: 'clamp', type: 'fixed', select: o.boxes.filter((b) => b.x[0] === 0).map((b) => `bnd:${b.id}.xmin`) }, ...(o.bcs ?? [])] },
      { id: 'es', type: 'electrostatics', select: doms, bcs: [{ id: 'gnd', type: 'ground', select: o.ground }, ...(o.live ? [{ id: 'live', type: 'potential', select: o.live, settings: { V: o.volt ?? '1 V' } }] : [])] }],
    couplings: [{ id: 'pz', type: 'piezoelectric', from: 'solid', to: 'es', settings: { euler: { value: o.euler, unit: 'deg' } } }],
    mesh: { size: { hmax: UM(o.hx), hmaxZ: UM(o.hz) }, ...(o.refine ? { refine: o.refine } : {}) },
    studies: [{ id: 'st', type: 'stationary', physics: ['solid', 'es'], ...o.study }],
  } as unknown as Spec;
  const p = await prepareRun({ spec, studyId: 'st' }), s = await runStudy(p), m = p.mesh as Mesh;
  const all = s.fields.filter((f) => f.name === 'u').map((f) => f.data as Float64Array);
  /** displacement (m) at a node, place in um */
  const at = (x: number, y: number, z: number, c: number) => { for (let v = 0; v < m.nodes.length / 3; v++) if (Math.hypot(m.nodes[3 * v]! * 1e6 - x, m.nodes[3 * v + 1]! * 1e6 - y, m.nodes[3 * v + 2]! * 1e6 - z) < 1e-6) return all[0]![3 * v + c]!; throw new Error(`no node at ${x}, ${y}, ${z}`); };
  return { s, m, all, at, dof: s.stats.dof!, bend: (L: number, c: number) => (at(0.75 * L, 0, 0, c) - 2 * at(0.5 * L, 0, 0, c) + at(0.25 * L, 0, 0, c)) / (L * 0.25e-6) ** 2 };
}
const turn = (e: number[]) => eulerZXZ(e[0]! * deg, e[1]! * deg, e[2]! * deg);

const pair = (L: number, b: number, h: number): Box[] => [{ id: 'low', x: [0, L], y: [-b / 2, b / 2], z: [-h / 2, 0] }, { id: 'high', x: [0, L], y: [-b / 2, b / 2], z: [0, h / 2] }];
const FACES = { ground: ['bnd:low.zmin', 'bnd:high.zmax'], live: ['bnd:low.zmax'] };

test('beam with an electrode in the middle and grounded faces: curvature 3 d E / h in two crystal cuts, with cells up to four times longer than high', async () => {
  const L = 8, h = 0.4, b = 0.4, E = 1e6 / (h / 2);
  // cuts in which the permittivity does not couple the height with the width, so that the field is uniform up to the sides
  for (const euler of [[90, 50, 20], [0, 90, 0]]) for (const hx of [0.4, 0.8]) {
    const c = cut(turn(euler), 0.01), r = await run({ boxes: pair(L, b, h), euler, hx, hz: h / 2, g: 0.01, ...FACES }), k = (-3 * c.d[2]![0]! * E) / (h * 1e-6);
    assert.ok(Math.abs(r.bend(L, 2) / k - 1) < 1e-4, `cut ${euler}, cells ${hx} um: ${r.bend(L, 2)} vs ${k}`);
    assert.ok(Math.abs(r.at(L, 0, 0, 2) / (k * (L * 1e-6) ** 2 / 2) - 1) < 0.03, 'end of the beam: k L^2 / 2, but for the clamp');
  }
});

test('the same beam with the full coupling: the field follows the stress, curvature smaller by 1 / (1 + k^2 / (4 (1 - k^2)))', async () => {
  // layers with one stress T(z) along x and constant D: S = s T + d E, D = d T + eps^T E, moment zero
  const L = 8, h = 0.4, b = 0.2, euler = [0, 90, 0], c = cut(turn(euler)), d = c.d[2]![0]!;
  const epsT = c.mat.eps[2]![2]! + c.d[2]!.reduce((q, v, J) => q + v * c.mat.e[2]![J]!, 0), k2 = d * d / (c.s11 * epsT);
  const k = (-3 * d * 1e6 / (h / 2)) / (h * 1e-6) / (1 + k2 / (4 * (1 - k2)));
  assert.ok(k2 > 0.09 && k2 < 0.11, `k^2 = ${k2}`);
  const r = await run({ boxes: pair(L, b, h), euler, hx: 0.4, hz: h / 2, ...FACES });
  assert.ok(Math.abs(r.bend(L, 2) / k - 1) < 2e-3, `${r.bend(L, 2)} vs ${k}`);
});

/** Moments of the free strain (d.E)_xx of a section b x h (um) at 1 V between two lines of width w on top, field from finite differences. */
function sectionBending(c: ReturnType<typeof cut>, b: number, h: number, w: number, n: number): { uy: number; uz: number } {
  const ny = 6 * n, nz = 4 * n, hy = b / ny, hz = h / nz, ey = c.mat.eps[1]![1]! / hy ** 2, ez = c.mat.eps[2]![2]! / hz ** 2, id = (j: number, k: number) => k * (ny + 1) + j;
  const V = new Float64Array((ny + 1) * (nz + 1)).fill(0.5), held = new Uint8Array(V.length), nw = Math.round(w / hy);
  for (let j = 0; j <= ny; j++) if (j <= nw || j >= ny - nw) { held[id(j, nz)] = 1; V[id(j, nz)] = j <= nw ? 0 : 1; }
  for (let it = 0, om = 2 / (1 + Math.PI / ny); it < 40 * n + 200; it++) for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) {
    const i = id(j, k); if (held[i]) continue;
    const l = V[id(j ? j - 1 : 1, k)]!, r = V[id(j < ny ? j + 1 : ny - 1, k)]!, d = V[id(j, k ? k - 1 : 1)]!, u = V[id(j, k < nz ? k + 1 : nz - 1)]!;
    V[i]! += om * ((ey * (l + r) + ez * (d + u)) / (2 * (ey + ez)) - V[i]!);
  }
  // integrals of y E and z E over the section from V alone (parts), trapezoidal rule
  const wt = (i: number, m: number) => (i === 0 || i === m ? 0.5 : 1), Y = (j: number) => (-b / 2 + j * hy), Z = (k: number) => (-h / 2 + k * hz);
  let area = 0, yEy = 0, yEz = 0, zEy = 0, zEz = 0;
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) area += V[id(j, k)]! * wt(j, ny) * wt(k, nz) * hy * hz;
  for (let k = 0; k <= nz; k++) { const a = V[id(0, k)]!, z = V[id(ny, k)]!, q = wt(k, nz) * hz; yEy -= (Y(ny) * z - Y(0) * a) * q; zEy -= Z(k) * (z - a) * q; }
  for (let j = 0; j <= ny; j++) { const a = V[id(j, 0)]!, z = V[id(j, nz)]!, q = wt(j, ny) * hy; zEz -= (Z(nz) * z - Z(0) * a) * q; yEz -= Y(j) * (z - a) * q; }
  yEy += area; zEz += area;
  const dy = c.d[1]![0]!, dz = c.d[2]![0]!, um = 1e6;
  return { uy: (-12 / (h * b ** 3)) * (dy * yEy + dz * yEz) * um * um, uz: (-12 / (b * h ** 3)) * (dy * zEy + dz * zEz) * um * um };
}

const ARM = { b: 0.45, h: 0.3, w: 0.15 };
/** Arm with two electrode lines on top, side by side; cells of w across it. */
const arm = (L: number): Box[] => [-1, 0, 1].map((i) => ({ id: ['left', 'mid', 'right'][i + 1]!, x: [0, L], y: [(i - 0.5) * ARM.w, (i + 0.5) * ARM.w], z: [0, ARM.h] }));
const LINES = { ground: ['bnd:left.zmax'], live: ['bnd:right.zmax'] };

test('arm with two electrode lines: sideways bending (c axis across the arm) and upward bending (c axis upright) from the field of the section alone', async () => {
  const L = 6;
  for (const [euler, comp] of [[[0, 90, 0], 1], [[0, 0, 0], 2]] as const) {
    const c = cut(turn([...euler]), 0.01), k = comp === 1 ? 'uy' as const : 'uz' as const;
    // both methods converge with the cell size (field singular at the edges of the lines): the limit of two sizes each
    const [a, f] = [8, 16].map((n) => sectionBending(c, ARM.b, ARM.h, ARM.w, n)[k]) as [number, number], got: number[] = [];
    for (const hz of [0.15, 0.075]) {
      const r = await run({ boxes: arm(L), euler: [...euler], hx: 0.5, hz, g: 0.01, refine: [{ select: ['bnd:mid.ymin', 'bnd:mid.ymax'], h: UM(hz) }], ...LINES }), u = (x: number) => r.at(x * L, 0.075, 0, comp);
      got.push((u(0.75) - 2 * u(0.5) + u(0.25)) / (L * 0.25e-6) ** 2);
    }
    const ref = 2 * f - a, lim = 2 * got[1]! - got[0]!;
    assert.ok(Math.abs(lim / ref - 1) < 6e-3, `${euler}: ${got} -> ${lim}, section ${ref}`);
    assert.ok(Math.abs(got[0]! / ref - 1) < 0.025, 'one cell across each line: within 2.5 percent');
  }
});

/** Mean of a component over faces of tri6 facets: the mid-edge nodes carry a third each. */
function facetMean(m: Mesh, select: string[], u: Float64Array, c: number): number {
  const F = m.facets, X = m.nodes, ids = new Set(m.entities.boundaries.flatMap((b, i) => (select.some((x) => x === b.id || b.parent?.includes(x)) ? [i] : [])));
  let s = 0, A = 0;
  for (let f = 0; f < F.boundary.length; f++) if (ids.has(F.boundary[f]!)) {
    const n = Array.from(F.conn.subarray(6 * f, 6 * f + 6)), p = (a: number, d: number) => X[3 * n[a]! + d]!, e = (a: number) => [0, 1, 2].map((d) => p(a, d) - p(0, d)), [g, h] = [e(1), e(2)] as [number[], number[]];
    const area = 0.5 * Math.hypot(g[1]! * h[2]! - g[2]! * h[1]!, g[2]! * h[0]! - g[0]! * h[2]!, g[0]! * h[1]! - g[1]! * h[0]!);
    for (const a of [3, 4, 5]) s += (area / 3) * u[3 * n[a]! + c]!; A += area;
  }
  return s / A;
}

test('arm with two electrode lines: displacement per volt equals charge per force', async () => {
  const o = { boxes: arm(6), euler: [0, 90, 0], hx: 0.5, hz: 0.15 }, end = o.boxes.map((b) => `bnd:${b.id}.xmax`), N = 1e-6, area = ARM.b * ARM.h * 1e-12;
  const v = await run({ ...o, ...LINES }), f = await run({ ...o, bcs: [{ id: 'push', type: 'boundary-load', select: end, settings: { traction: { value: [0, N / area, 0], unit: 'Pa' } } }], ...LINES, volt: '0 V' });
  // mean of u_y over the end face by the same quadrature as the load
  const fv = facetMean(v.m, end, v.all[0]!, 1), q = f.s.scalars.Q_live!.value;
  assert.ok(Math.abs(fv) > 1e-10, 'the end moves by more than 0.1 nm per volt');
  assert.ok(Math.abs(Math.abs(q / N / fv) - 1) < 1e-8, `${fv} m/V, ${q / N} C/N`);
});

test('cantilever: first two resonances sideways and upwards, crystal cut in the stiffness', async () => {
  const L = 12, b = 0.45, h = 0.3, euler = [90, 50, 20], c = cut(turn(euler), 0.01);
  const r = await run({ boxes: [{ id: 'arm', x: [0, L], y: [-b / 2, b / 2], z: [0, h] }], euler, g: 0.01, hx: 0.6, hz: h / 2, refine: [{ select: ['bnd:arm.ymin'], h: UM(0.25) }], ground: ['bnd:arm.zmin'], study: { type: 'eigen', settings: { nModes: 4 } } });
  const fr = (t: number, n: number) => ([1.8751040687, 4.6940911330][n]! ** 2 / (2 * Math.PI)) * Math.sqrt((t * 1e-6) ** 2 / (12 * c.s11 * rho)) / (L * 1e-6) ** 2;
  // bending frequency of a thin beam with E = 1 / s11 along it; the clamp stops the change of width there and adds 0.3 percent
  [fr(h, 0), fr(b, 0), fr(h, 1), fr(b, 1)].forEach((f, i) => assert.ok(Math.abs(r.s.steps!.values[i]! / f - 1) < 5e-3, `mode ${i}: ${r.s.steps!.values[i]} vs ${f} Hz`));
});
