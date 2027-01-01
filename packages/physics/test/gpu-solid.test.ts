// SPDX-License-Identifier: GPL-3.0-or-later
// Solids on the graphics processor: 64 bit cells against the assembled matrix of the engine (no device needed), then
// kernels, cycle and whole solves with the GPU of Node where there is one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCellLoads, addProduct, cornerMatrix, diagonal, type SolidCells } from '../src/gpu/solid-cells.ts';
import { cycleError, testBody } from '../src/gpu/solid-solve.ts';
import { Kit, setGpuSource, type GDevice } from '../src/gpu/device.ts';
import { meshBoxes } from '@amp/mesh';
import type { Mesh } from '@amp/spec/types';
import { hexToTet10 } from '../src/elastic/hex2tet.ts';
import { solveElastic, type ElasticProblem } from '../src/elastic/index.ts';
import { setGpuSolids } from '../src/elastic/on-gpu.ts';

const rel = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let d = 0, s = 0; for (let i = 0; i < a.length; i++) { d += (a[i]! - b[i]!) ** 2; s += b[i]! ** 2; } return Math.sqrt(d / s); };
const wave = (n: number): Float64Array => Float64Array.from({ length: n }, (_, i) => Math.sin(1 + 0.37 * i));

/** the device of Node, null when there is none */
async function device(): Promise<Kit | null> {
  const { nodeGpu } = await import('../../rt/src/node-gpu.ts'); const g = await nodeGpu(); return g ? new Kit(g.device as unknown as GDevice, 'node') : null;
}

test('the product is symmetric, free of rigid motion, and its diagonal and corner matrix belong to it', () => {
  for (const tensor of [false, true]) {
    const { cells: M } = testBody(tensor), N = 3 * M.nn, a = wave(N), b = Float64Array.from({ length: N }, (_, i) => Math.cos(2 + 0.9 * i)), Ka = new Float64Array(N), Kb = new Float64Array(N);
    assert.ok(M.ns > 64 && M.nc > M.ns);
    addProduct(M, a, Ka); addProduct(M, b, Kb); let x = 0, y = 0; for (let i = 0; i < N; i++) { x += a[i]! * Kb[i]!; y += b[i]! * Ka[i]!; } assert.ok(Math.abs(x - y) < 1e-12 * Math.abs(x) + 1e-10, `${x} ${y}`);
    const rigid = new Float64Array(N), K0 = new Float64Array(N); for (let v = 0; v < M.nn; v++) { const [p, q, r] = [M.X[3 * v]!, M.X[3 * v + 1]!, M.X[3 * v + 2]!]; rigid.set([1 - 2 * q + r, 2 + 2 * p - 3 * r, -1 - p + 3 * q], 3 * v); }
    addProduct(M, rigid, K0); assert.ok(Math.max(...K0.map(Math.abs)) < 1e-11);
    // straight cells only: diagonal and corner matrix are exact
    const S: SolidCells = { ...M, nc: M.ns }, d = diagonal(S); for (let i = 5; i < N; i += 97) { const e = new Float64Array(N), K = new Float64Array(N); e[i] = 1; addProduct(S, e, K); assert.ok(Math.abs(K[i]! - d[i]!) < 1e-12 * Math.max(1, d[i]!), `${K[i]} ${d[i]}`); }
    const c = cornerMatrix(S, new Uint8Array(N)), w = wave(c.A.n), P = new Float64Array(N), KP = new Float64Array(N), y1 = new Float64Array(c.A.n), y2 = new Float64Array(c.A.n);
    for (let v = 0; v < S.nn; v++) for (let k = 0; k < 3; k++) if (c.ends[2 * v]! >= 0) P[3 * v + k] = 0.5 * (w[3 * c.ends[2 * v]! + k]! + w[3 * c.ends[2 * v + 1]! + k]!);
    addProduct(S, P, KP); for (let v = 0; v < S.nn; v++) for (let k = 0; k < 3; k++) if (c.ends[2 * v]! >= 0) for (const q of [0, 1]) y1[3 * c.ends[2 * v + q]! + k]! += 0.5 * KP[3 * v + k]!;
    for (let i = 0; i < c.A.n; i++) for (let q = c.A.rowptr[i]!; q < c.A.rowptr[i + 1]!; q++) y2[i]! += c.A.val[q]! * w[c.A.colidx[q]!]!;
    assert.ok(rel(y2, y1) < 1e-12, `corner matrix ${rel(y2, y1)}`);
  }
});

test('a uniform stress-free strain is carried by the displacement without stress', () => {
  const { cells: M } = testBody(true), N = 3 * M.nn, F = new Float64Array(N), K = new Float64Array(N), u = M.X.map((x) => 1e-3 * x), free = (_: number, o: Float64Array): boolean => { o.fill(1e-3); return true; };
  // tensors of the test body with beta = D [1 1 1 0 0 0]
  for (let i = 0; i < 6; i++) M.beta[i] = M.D[6 * i]! + M.D[6 * i + 1]! + M.D[6 * i + 2]!;
  addCellLoads(M, F, free); const top = addProduct(M, u, K, 1, free); assert.ok(rel(K, F) < 1e-12, `${rel(K, F)}`); assert.ok(top < 1e-14, `${top}`);
});

test('one cycle on the device agrees with 64 bit', { timeout: 60_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  for (const tensor of [false, true]) for (const [x, y, z] of [[4, 3, 3], [3, 3, 3], [5, 2, 3]] as const) { const b = testBody(tensor, x, y, z), e = await cycleError(kit, b.cells, b.held, 24); console.log({ tensor, nodes: b.cells.nn, error: e }); assert.ok(e < 2e-5, `${e}`); }
});

// ------------------------------------------------------------------------------------------------ whole solves

/** plate of two materials with a step; `bend`: middle nodes off their edges, so that cells are curved */
function body(h: number, bend = false): { p: ElasticProblem; nc: number } {
  const m = hexToTet10(meshBoxes([{ id: 'a', x: [0, 2], y: [0, 1], z: [0, 0.5] }, { id: 'b', x: [0, 1], y: [0, 1], z: [0.5, 1] }], { h }) as unknown as Mesh), nc = m.cells.domain.length;
  if (bend) for (let e = 0; e < nc; e++) for (let a = 4; a < 10; a++) { const v = m.cells.conn[10 * e + a]!; if (m.nodes[3 * v]! > 1.99) m.nodes[3 * v] = 2 + 0.1 * h * Math.sin(7 * m.nodes[3 * v + 1]! + 3 * m.nodes[3 * v + 2]!) ** 2; }
  const E = Float64Array.from({ length: nc }, (_, e) => (m.cells.domain[e] ? 7e10 : 2e11)), nu = Float64Array.from({ length: nc }, (_, e) => (m.cells.domain[e] ? 0.33 : 0.28));
  return { nc, p: { mesh: m, model: '3d', E, nu, bcs: [{ type: 'fixed', select: ['bnd:a.xmin'] }, { type: 'traction', select: ['bnd:a.xmax'], t: [1e5, -2e5, 3e4] }] } };
}
const top = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let d = 0, s = 0; for (let i = 0; i < a.length; i++) if (!Number.isNaN(b[i]!)) { d = Math.max(d, Math.abs(a[i]! - b[i]!)); s = Math.max(s, Math.abs(b[i]!)); } return d / s; };
const said = (s: object): string => ((s as { notes?: string[] }).notes ?? []).filter((n) => /graphics processor/.test(n)).join('; ');
const both = async (p: ElasticProblem) => { setGpuSolids({ off: true }); const c = await solveElastic(p); setGpuSolids({ from: 0 }); const g = await solveElastic(p); return { c, g }; };

test('every kernel of a solve is compiled beforehand', { timeout: 60_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  let late = 0; const d = new Proxy(kit.device, { get: (o, k) => { if (k === 'createComputePipeline') late++; const v = Reflect.get(o, k, o) as unknown; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(o) : v; } });
  setGpuSource(async () => ({ device: d })); setGpuSolids({ from: 0 });
  try { const g = await solveElastic(body(0.25, true).p); assert.match(said(g), /solved on the graphics processor/); assert.equal(late, 0); } finally { setGpuSource(null); setGpuSolids({}); }
});

test('whole solves: loads, heat, a given displacement, reactions, a crystal, curved cells', { timeout: 90_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  setGpuSource(async () => ({ device: kit.device }));
  try {
    // a cubic tensor; test numbers
    const silicon = [[16, 6, 6, 0, 0, 0], [6, 16, 6, 0, 0, 0], [6, 6, 16, 0, 0, 0], [0, 0, 0, 8, 0, 0], [0, 0, 0, 0, 8, 0], [0, 0, 0, 0, 0, 8]].map((r) => r.map((v) => v * 1e10));
    for (const [name, make] of Object.entries<() => ElasticProblem>({
      loads: () => ({ ...body(0.25).p, reactions: true }),
      heat: () => { const { p, nc } = body(0.25), T = Float64Array.from({ length: p.mesh.nodes.length / 3 }, (_, v) => 300 + 40 * p.mesh.nodes[3 * v]!); return { ...p, thermal: { alpha: Float64Array.from({ length: nc }, (_, e) => (p.mesh.cells.domain[e] ? 2.3e-5 : 3e-6)), T, Tref: 293 } }; },
      moved: () => ({ ...body(0.25).p, reactions: true, bcs: [{ type: 'fixed', select: ['bnd:a.xmin'] }, { type: 'displacement', select: ['bnd:a.xmax'], component: 2, value: 1e-4 }] }),
      crystal: () => { const { p, nc } = body(0.25); return { ...p, crystal: { of: Int32Array.from({ length: nc }, (_, e) => (p.mesh.cells.domain[e] ? 0 : -1)), C: [silicon] } }; },
      curved: () => ({ ...body(0.25, true).p, reactions: true }),
    })) {
      const { c, g } = await both(make()); assert.match(said(g), /solved on the graphics processor: \d+ steps/, `${name}: ${said(g)}`); assert.equal(said(c), '');
      const e = Object.fromEntries(c.fields.map((f) => [f.name, top(g.fields.find((x) => x.name === f.name)!.data as Float64Array, f.data as Float64Array)]));
      assert.ok(Math.max(...Object.values(e)) < 1e-5, `${name} ${JSON.stringify(e)}`); assert.equal(g.stats.dof, c.stats.dof);
      const big = Math.max(...Object.entries(c.scalars).filter(([k]) => k.startsWith('R')).map(([, v]) => Math.abs(v.value)), 0);
      for (const [k, v] of Object.entries(c.scalars)) assert.ok(Math.abs(g.scalars[k]!.value - v.value) <= 1e-6 * (k.startsWith('R') ? big : Math.abs(v.value)) + 1e-300 || (k.startsWith('load') && g.scalars[k]!.value === v.value), `${name} ${k}: ${g.scalars[k]!.value} ${v.value}`);
      assert.deepEqual(Object.keys(g.scalars), Object.keys(c.scalars));
    }
  } finally { setGpuSource(null); setGpuSolids({}); }
});

test('without a usable device the processor solves, and says why', { timeout: 90_000 }, async (t) => {
  const log: string[] = []; t.mock.method(console, 'warn', (x: string) => { log.push(x); });
  const { p } = body(0.5), C = (await both(p)).c, same = async (q: ElasticProblem, why: RegExp | '', ref = C): Promise<void> => { setGpuSolids({ from: 0 }); const s = await solveElastic(q); if (why) assert.match(said(s), why); else assert.equal(said(s), ''); assert.deepEqual(s.u, ref.u); };
  try {
    setGpuSource(null); await same(p, '');   // Node without a source: the way of the evaluation set, no note
    setGpuSource(async () => ({ why: 'the browser found no graphics processor' })); await same(p, /on the processor, not on the graphics processor: the browser found no graphics processor/);
    setGpuSource(async () => { throw new Error('x'); }); await same(p, /did not start/);
    const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
    /** the device with some of its parts replaced */
    const like = (o: Partial<Record<keyof GDevice, unknown>>): GDevice => new Proxy(kit.device, { get: (d, k) => { if (k in o) return o[k as keyof GDevice]; const v = Reflect.get(d, k, d) as unknown; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(d) : v; } });
    const use = (d: GDevice): void => setGpuSource(async () => ({ device: d }));
    // an adapter that computes wrongly is found by the check, and is not asked again
    let made = 0; use(like({ createShaderModule: (c: { code: string }) => { made++; return kit.device.createShaderModule({ code: c.code.replace('0.5 *', '0.51 *').replace('0.5*', '0.51*') }); } }));
    await same(p, /computed a test wrongly/); const k = made; assert.ok(k > 0); await same(p, /computed a test wrongly/); assert.equal(made, k);
    // lost in the middle of the solve
    let gone!: (i: { message: string }) => void, n = 0; const lost = new Promise<{ message: string }>((r) => { gone = r; });
    use(like({ lost, queue: { writeBuffer: (...a: Parameters<GDevice['queue']['writeBuffer']>) => kit.device.queue.writeBuffer(...a), submit: (c: object[]) => { kit.device.queue.submit(c); if (++n === 30) gone({ message: 'reset' }); } } }));
    await same(p, /on the processor, not on the graphics processor: it stopped working during the solve$/); assert.match(log.join(), /lost: reset/);
    // texts of the browser go to the log, plain words to the user
    const RAW = '[Invalid ShaderModule (unlabeled)] is invalid', plain = /on the processor, not on the graphics processor: it reported an error$/, scope = (message: string) => like({ popErrorScope: async () => { await kit.device.popErrorScope(); return { message }; } });
    for (const [d, why] of [[scope(RAW), plain], [scope('Out of memory'), /: it ran out of memory$/], [like({ createComputePipelineAsync: async () => { throw new Error(RAW); } }), plain],
      [like({ createBindGroup: () => { throw new TypeError(RAW); } }), /: the solve there stopped with an error$/], [like({ createBuffer: () => { throw new RangeError('createBuffer failed, size (8) is too large for the implementation: allocation'); } }), /: there was not enough memory for it$/]] as const) {
      log.length = 0; use(d); await same(p, why); assert.match(log.join(), /Invalid ShaderModule|Out of memory|createBuffer failed/);
    }
    use(kit.device); await same(p, /solved on the graphics processor/, await solveElastic(p));   // and a good one solves
    // cases that stay on the processor
    const soft = { ...p, nu: p.nu.map(() => 0.48) }; setGpuSolids({ off: true }); const S = await solveElastic(soft); await same(soft, /nearly incompressible/, S);
    setGpuSolids({ off: true }); const d = { ...p, solver: 'cholesky' as const }; await same(d, '', await solveElastic(d));
  } finally { setGpuSource(null); setGpuSolids({}); }
});

test('the largest stress is judged by the final answer: a support that moves far under a small load', { timeout: 60_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  setGpuSource(async () => ({ device: kit.device }));
  try {
    const { p } = body(0.25), n = p.E.length, steel = { ...p, E: new Float64Array(n).fill(2e11), nu: new Float64Array(n).fill(0.3) };
    const moved = (far: number): ElasticProblem => ({ ...steel, bcs: [...[0, 1, 2].map((component) => ({ type: 'displacement' as const, select: ['bnd:a.xmin'], component: component as 0 | 1 | 2, value: component ? 0 : far })), { type: 'traction', select: ['bnd:a.xmax'], t: [0, 0, -1e3] }] });
    const s = (x: { fields: Array<{ name: string; data: unknown }> }): Float64Array => x.fields.find((f) => /mises/i.test(f.name))!.data as Float64Array;
    // moving the support moves the whole body: the stress is that of the support at rest
    const still = s((await both(moved(0))).c);
    for (const far of [1e-3, 1]) {
      const { c, g } = await both(moved(far)), e = top(s(g), s(c)), own = top(s(g), still), cpu = top(s(c), still), told = Number(/([\d.]+e[+-]\d+) of the largest stress/.exec(said(g))![1]);
      console.log({ far, e, own, cpu, note: said(g) }); assert.ok(e < 1e-6, `${far} m: ${e}`); assert.ok(own <= told && told <= 1e-6, `${own}: ${said(g)}`);
    }
  } finally { setGpuSource(null); setGpuSolids({}); }
});

test('a solid without a load says so', { timeout: 60_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  setGpuSource(async () => ({ device: kit.device }));
  try {
    const { c, g } = await both({ ...body(0.25).p, bcs: [{ type: 'fixed', select: ['bnd:a.xmin'] }] });
    assert.deepEqual(g.u, c.u); const notes = ((g as { notes?: string[] }).notes ?? []).join(); assert.match(notes, /nothing to solve/); assert.doesNotMatch(notes, /correction/);
    // the whole body moved along without a stress: an answer all the same, from wherever
    const m = await both({ ...body(0.25).p, bcs: [0, 1, 2].map((component) => ({ type: 'displacement' as const, select: ['bnd:a.xmin'], component: component as 0 | 1 | 2, value: 1e-3 })) });
    console.log('moved without a load:', said(m.g)); assert.ok(top(m.g.u, m.c.u) < 1e-9);
  } finally { setGpuSource(null); setGpuSolids({}); }
});

test('the device keeps its answer when the residual is at round-off', { timeout: 60_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  setGpuSource(async () => ({ device: kit.device })); setGpuSolids({ from: 0 });
  try {
    // a beam 1:400: the residual ends at round-off, near 3e-6 of the load, and does not fall further
    const m = hexToTet10(meshBoxes([{ id: 'a', x: [0, 400], y: [0, 1], z: [0, 1] }], { h: 1 }) as unknown as Mesh), n = m.cells.domain.length, E = 2e11, steel = { model: '3d' as const, E: new Float64Array(n).fill(E), nu: new Float64Array(n).fill(0.3) };
    const beam = (): ReturnType<typeof solveElastic> => solveElastic({ ...steel, mesh: m, bcs: [{ type: 'fixed', select: ['bnd:a.xmin'] }, { type: 'traction', select: ['bnd:a.xmax'], t: [0, 0, 1e3] }] });
    const b = await beam(); assert.match(said(b), /: solved on the graphics processor/);
    // how many steps are handed over at once follows from the time they took; the answer has the same bits for any clock
    const now = performance.now.bind(performance); for (const speed of [0.01, 0.3, 3, 30]) { const k = t.mock.method(performance, 'now', () => speed * now()), c = await beam(); k.mock.restore(); assert.match(said(c), /: solved on the graphics processor/); assert.deepEqual(c.u, b.u, `clock ${speed}`); }
    // thin beam: P L^3 / (3 E I); shear and the held end are of the order (1/400)^2
    let far = 0; for (const v of b.u) far = Math.max(far, Math.abs(v)); const theory = 1e3 * 400 ** 3 / (3 * E / 12); console.log('beam 1:400, end against thin beam:', far / theory - 1, said(b)); assert.ok(Math.abs(far / theory - 1) < 2e-3, `${far} ${theory}`);
  } finally { setGpuSource(null); setGpuSolids({}); }
});

test('the device keeps its answer when the supports carry nothing', { timeout: 60_000 }, async (t) => {
  const kit = await device(); if (!kit) { t.skip('no graphics processor'); return; }
  setGpuSource(async () => ({ device: kit.device })); setGpuSolids({ from: 0 });
  const held = (side: string, component: 0 | 1 | 2) => ({ type: 'displacement' as const, select: [`bnd:a.${side}`], component, value: 0 });
  try {
    // free expansion with the support forces wanted: u = alpha dT x, no force
    const { p, nc } = body(0.25), h = await solveElastic({ ...p, E: new Float64Array(nc).fill(2e11), nu: new Float64Array(nc).fill(0.3), reactions: true, bcs: [held('xmin', 0), held('ymin', 1), held('zmin', 2)], thermal: { alpha: new Float64Array(nc).fill(1e-5), T: new Float64Array(p.mesh.nodes.length / 3).fill(393), Tref: 293 } });
    assert.match(said(h), /: solved on the graphics processor/); assert.ok(top(h.u, p.mesh.nodes.map((x) => 1e-3 * x)) < 1e-9);
  } finally { setGpuSource(null); setGpuSolids({}); }
});
