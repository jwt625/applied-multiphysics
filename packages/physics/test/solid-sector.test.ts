// SPDX-License-Identifier: GPL-3.0-or-later
// One sector of a ring against closed forms and against the whole ring (lane wave-machine, 2026-12-27). Material values are test inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh } from '@amp/spec/types';
import { prepareRun, studyReadiness } from '../src/index.ts';
import { solveElasticBloch } from '../src/elastic/bloch.ts';
import { solveElasticModes } from '../src/elastic/modal.ts';
import { boxMesh, nCells } from '../src/common/mesh.ts';
import { run, speeds, type Iso, type Run } from './solid-bloch-common.ts';

const A: Iso = { E: 1e11, nu: 0.25, rho: 5000 }, q = (v: number | number[], unit: string) => ({ value: v, unit });
const circle = (id: string, r: number, c = [0, 0]) => ({ id, type: 'circle', settings: { center: q(c, 'm'), radius: q(r, 'm') } });

/** Sector 1 of `N` of a ring (r0 = 0: a disc), from angle `at` on; 2D, or 3D with a block that stands on one part of it. */
function sector(o: { N: number; m?: number; r0: number; r1: number; h: number; at?: number; hole?: [number, number, number]; tall?: number; n?: number; model?: string; bcs?: unknown[]; study?: string; k?: number; settings?: object }): Record<string, unknown> {
  const w = (2 * Math.PI) / o.N, a = o.at ?? 0.2, far = 3 * o.r1, p = (t: number) => q([far * Math.cos(t), far * Math.sin(t)], 'm');
  const tools = [...(o.r0 ? [circle('in', o.r0)] : []), ...(o.hole ? [circle('hole', o.hole[2], [o.hole[0] * Math.cos(a + o.hole[1]), o.hole[0] * Math.sin(a + o.hole[1])])] : [])];
  const features = [circle('out', o.r1), ...tools, ...(tools.length ? [{ id: 'ring', type: 'difference', settings: { base: 'out', tools: tools.map((t) => t.id) } }] : []),
    { id: 'wedge', type: 'polygon', settings: { points: [q([0, 0], 'm'), p(a), p(a + w)] } }, { id: 'part', type: 'intersection', settings: { inputs: [tools.length ? 'ring' : 'out', 'wedge'] } },
    ...(o.tall ? [circle('block', 0.12, [0.8 * Math.cos(a + 0.25), 0.8 * Math.sin(a + 0.25)]), { id: 'stack', type: 'extrude', settings: { layers: [{ id: 'low', thickness: q(o.tall, 'm'), nz: 1, sketch: ['part'] }, { id: 'high', thickness: q(o.tall, 'm'), nz: 1, sketch: ['block'] }] } }] : [])];
  return { schema: 'amp-spec/0', id: 'c', title: 'c', geometry: { dim: o.tall ? 3 : 2, features },
    materials: [{ id: 'm', override: { E: q(A.E, 'Pa'), nu: A.nu, rho: q(A.rho, 'kg/m^3') }, select: [o.tall ? 'dom:stack' : 'dom:part'] }],
    physics: [{ id: 's', type: 'elastic', select: [o.tall ? 'dom:stack' : 'dom:part'], settings: { model: o.tall ? '3d' : o.model ?? 'plane-stress' },
      bcs: [{ id: 'turn', type: 'periodic', select: ['bnd:wedge.e0', 'bnd:wedge.e2'], settings: o.settings ?? { m: o.m ?? 0 } }, ...(o.bcs ?? [])] }],
    mesh: { size: { hmax: q(o.h, 'm') } }, studies: [{ id: 'st', physics: ['s'], type: o.study ?? 'eigen', settings: o.study === 'bands' ? { kPath: [{ label: 'a', k: [0.1] }] } : o.study ? {} : { nModes: o.n ?? 4 } }] };
}
const freq = (r: Run) => r.bands.f[0]!;

/** The sector mesh copied N times about the axis, with the walls between the copies merged. */
function whole(m: Mesh, N: number): Mesh {
  const D = m.dim, nn = m.nodes.length / D, npc = m.cells.conn.length / m.cells.domain.length, X: number[] = [], at = new Map<string, number[]>(), id = new Int32Array(N * nn), w = (2 * Math.PI) / N, g = 1e-6;
  for (let s = 0; s < N; s++) for (let v = 0; v < nn; v++) {
    const x = m.nodes[D * v]!, y = m.nodes[D * v + 1]!, c = Math.cos(s * w), t = Math.sin(s * w), p = [c * x - t * y, t * x + c * y, ...(D === 3 ? [m.nodes[3 * v + 2]!] : [])];
    const b = p.map((u) => Math.round(u / g)); let hit = -1;
    for (let i = -1; i <= 1 && hit < 0; i++) for (let j = -1; j <= 1 && hit < 0; j++) for (const u of at.get(`${b[0]! + i},${b[1]! + j},${b[2] ?? 0}`) ?? []) if (Math.hypot(...p.map((z, d) => z - X[D * u + d]!)) < 1e-9) hit = u;
    if (hit < 0) { hit = X.length / D; X.push(...p); const k = `${b[0]},${b[1]},${b[2] ?? 0}`, l = at.get(k); if (l) l.push(hit); else at.set(k, [hit]); }
    id[s * nn + v] = hit;
  }
  const conn = new Int32Array(N * m.cells.conn.length), domain = new Int32Array(N * m.cells.domain.length);
  for (let s = 0; s < N; s++) { m.cells.conn.forEach((v, i) => { conn[s * m.cells.conn.length + i] = id[s * nn + v]!; }); domain.set(m.cells.domain, s * m.cells.domain.length); }
  assert.equal(conn.length, npc * domain.length);
  return { ...m, nodes: Float64Array.from(X), cells: { ...m.cells, conn, domain }, facets: { ...m.facets, conn: new Int32Array(0), boundary: new Int32Array(0) } };
}

for (const d3 of [false, true]) test(`${d3 ? '3D' : '2D'}: the modes of a sector for all m are those of the whole ring on the same mesh; the field turns with the sector`, async () => {
  const N = d3 ? 4 : 5, n = d3 ? 4 : 6, base = { N, r0: 0.6, r1: 1, h: d3 ? 0.6 : 0.25, n, ...(d3 ? { tall: 0.2 } : { hole: [0.8, 0.35, 0.1] as [number, number, number] }) }, all: number[] = [];
  let mesh: Mesh | null = null, top = Infinity;
  for (const m of [0, 1, 2]) {
    const spec = sector({ ...base, m }), r = await run(spec), f = freq(r);
    mesh ??= (await prepareRun(spec)).mesh;
    top = Math.min(top, f.at(-1)!);
    // motions without strain: 2D one turn, two shifts; 3D also a shift along the axis and two tilts
    assert.equal(f.filter((v) => v === 0).length, (d3 ? [2, 2, 0] : [1, 1, 0])[m]);
    for (const v of f) all.push(...(m && 2 * m < N ? [v, v] : [v]));   // m and -m
    // u(R x) = R u(x) exp(-j m w) at every pair of nodes on the two sides
    const D = d3 ? 3 : 2, w = (2 * Math.PI) / N, X = r.nodes, on = (t: number) => Array.from({ length: X.length / D }, (_, v) => v).filter((v) => Math.abs(X[D * v]! * Math.sin(t) - X[D * v + 1]! * Math.cos(t)) < 1e-9 && X[D * v]! * Math.cos(t) > 0);
    const re = r.fields.find((x) => x.name === 'u_re' && x.step === n - 1)!.data, im = r.fields.find((x) => x.name === 'u_im' && x.step === n - 1)!.data, B = on(0.2 + w);
    let pairs = 0;
    for (const v of on(0.2)) {
      const x = X[D * v]!, y = X[D * v + 1]!, c = Math.cos(w), t = Math.sin(w), b = B.find((u) => Math.hypot(X[D * u]! - (c * x - t * y), X[D * u + 1]! - (t * x + c * y), d3 ? X[3 * u + 2]! - X[3 * v + 2]! : 0) < 1e-9)!;
      const pr = Math.cos(m * w), pi = -Math.sin(m * w), U = [re[D * v]!, re[D * v + 1]!, im[D * v]!, im[D * v + 1]!] as const, R = [c * U[0] - t * U[1], t * U[0] + c * U[1], c * U[2] - t * U[3], t * U[2] + c * U[3]] as const;
      for (let d = 0; d < 2; d++) assert.ok(Math.hypot(re[D * b + d]! - (pr * R[d]! - pi * R[d + 2]!), im[D * b + d]! - (pr * R[d + 2]! + pi * R[d]!)) < 1e-9);
      pairs++;
    }
    assert.ok(pairs > 2);
  }
  const M = whole(mesh!, N), fill = (v: number) => new Float64Array(nCells(M)).fill(v), ref = all.filter((v) => v <= top * (1 + 1e-9)).sort((a, b) => a - b).slice(0, d3 ? 9 : 20);
  const r = await solveElasticModes({ mesh: M, model: d3 ? '3d' : 'plane-stress', E: fill(A.E), nu: fill(A.nu), rho: fill(A.rho), bcs: [], nModes: ref.length } as Parameters<typeof solveElasticModes>[0]);
  ref.forEach((v, i) => { const f = r.scalars[`f_${i}`]!.value; assert.ok(v === 0 ? f === 0 : Math.abs(f / v - 1) < 1e-7, `mode ${i}: ${f} ${v}`); });
  assert.ok(ref.length > 7 && ref.at(-1)! > 0);
});

test('thin ring: bending in its plane against the closed form; the wave number m and -m have one frequency', async () => {
  const t = 0.02, R = 1, N = 8;
  for (const m of [2, 3]) {
    const f = freq(await run(sector({ N, m, r0: R - t / 2, r1: R + t / 2, h: 0.03, n: 1 })))[0]!;
    // E I / (rho A R^4) m^2 (m^2 - 1)^2 / (m^2 + 1), I / A = t^2 / 12; corrections go with (t / R)^2
    const ref = Math.sqrt(((A.E * t * t) / 12 / A.rho / R ** 4) * ((m * m * (m * m - 1) ** 2) / (m * m + 1))) / (2 * Math.PI);
    assert.ok(Math.abs(f / ref - 1) < 2e-3, `m ${m}: ${f} ${ref}`);
    assert.ok(Math.abs(freq(await run(sector({ N, m: -m, r0: R - t / 2, r1: R + t / 2, h: 0.03, n: 1 })))[0]! / f - 1) < 1e-7);
  }
});

test('disc sector that reaches the axis: shear about the axis, J2(k a) = 0; m = 1 is refused', async () => {
  const f = freq(await run(sector({ N: 6, m: 0, r0: 0, r1: 1, h: 0.15, n: 4, model: 'plane-strain' }))), ref = (speeds(A).cT * 5.135622301840683) / (2 * Math.PI);
  assert.equal(f[0], 0);
  assert.ok(Math.min(...f.map((v) => Math.abs(v / ref - 1))) < 1e-4, `${f} ${ref}`);
  assert.ok(freq(await run(sector({ N: 6, m: 2, r0: 0, r1: 1, h: 0.3, n: 2 })))[0]! > 0);
  await assert.rejects(run(sector({ N: 6, m: 1, r0: 0, r1: 1, h: 0.3 })), /reaches the axis is not supported for m = 1/);
});

test('what a sector does not take is refused', async () => {
  const o = { N: 5, r0: 0.6, r1: 1, h: 0.4 };
  await assert.rejects(run(sector({ ...o, m: 3 })), /m is a whole number from 0 to 2/);
  await assert.rejects(run(sector({ ...o, m: 0.5 })), /m is a whole number/);
  const told = (x: object) => studyReadiness(sector({ ...o, ...x }) as never, 'st').reasons.join(' ');
  assert.equal(told({ m: 2 }), '');
  assert.match(told({ m: 0.5 }), /m is a whole number/);
  assert.match(told({ m: -3 }), /with 5 sectors .* from 0 to 2/);
  assert.match(told({ settings: { m: 1, k: 0.2 } }), /not both/);
  await assert.rejects(run(sector({ ...o, N: 5.5 })), /360 degrees divided by a whole number/);
  await assert.rejects(run(sector({ ...o, settings: {} })), /not parallel/);
  await assert.rejects(run(sector({ ...o, bcs: [{ id: 'f', type: 'roller', select: ['bnd:wedge.e0'] }] })), /supports on the two sides of the sector differ/);
  for (const [study, why] of [['stationary', /would ignore them/], ['bands', /use an eigen study and sweep m/]] as const) {
    const s = sector({ ...o, study }), r = studyReadiness(s as never, 'st');
    assert.ok(!r.ready && why.test(r.reasons.join(' ')), `${study}: ${r.reasons}`);
    await assert.rejects(run(s), why);
  }
  // a stiffness tensor given with the material itself, without a list of crystals in the physics
  const t = sector(o) as { materials: Array<{ override: Record<string, unknown> }> }, C = { C11: 2e11, C12: 6e10, C44: 8e10 };
  t.materials[0]!.override = { C: { symmetry: 'cubic', unit: 'Pa', components: C }, rho: q(A.rho, 'kg/m^3') };
  const r = studyReadiness(t as never, 'st');
  assert.ok(!r.ready && /tensor/.test(r.reasons.join(' ')), `${r.reasons}`);
  await assert.rejects(run(t), /stiffness tensor/);
  // of a body that the solid does not contain: no reason to refuse
  const other = sector(o) as { materials: unknown[] };
  other.materials.push({ ...t.materials[0]!, id: 'other', select: ['dom:elsewhere'] });
  assert.deepEqual(studyReadiness(other as never, 'st').reasons.filter((x) => /tensor/.test(x)), []);
});

test('large cells: the inside factored once gives the modes of the whole factor', async () => {
  const m = boxMesh({ x: [0, 1], y: [0, 0.4], z: [0, 0.3], nx: 4, ny: 2, nz: 1, cell: 'tet10' }), fill = (v: number) => new Float64Array(nCells(m)).fill(v);
  const base = { mesh: m, model: '3d' as const, E: fill(A.E), nu: fill(A.nu), rho: fill(A.rho), bcs: [], nModes: 6, periodic: [{ id: 'x', select: ['bnd:box.xmin', 'bnd:box.xmax'] }], path: { kPath: [{ label: 'a', k: [0] }, { label: 'b', k: [0.17] }, { label: 'c', k: [0.5] }], interpolate: 0 } };
  const a = await solveElasticBloch({ ...base, split: false }), b = await solveElasticBloch({ ...base, split: true });
  const fa = (a as unknown as { wave2d: { bands: { f: number[][] } } }).wave2d.bands.f, fb = (b as unknown as { wave2d: { bands: { f: number[][] } } }).wave2d.bands.f;
  fa.forEach((l, k) => l.forEach((v, i) => assert.ok(v === 0 ? fb[k]![i] === 0 : Math.abs(fb[k]![i]! / v - 1) < 1e-8, `k ${k} mode ${i}: ${v} ${fb[k]![i]}`)));
  assert.match(b.stats.solver!, /dense on its periodic sides/);
});
