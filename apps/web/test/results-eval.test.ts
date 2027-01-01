// SPDX-License-Identifier: GPL-3.0-or-later
// Results adapter (lane R3, DevLog-028) on real solves: kirsch `kt` through the evaluation group equals the R0 value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams, runId } from '@amp/spec';
import { prepareRun, registry } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalTable, evalItemValue, type AdapterRun } from '../src/lib/results/adapter.ts';

const read = (id: string) => readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8');

export async function solveSim(id: string, o: { text?: string; case?: Record<string, unknown>; hFactor?: number } = {}): Promise<{ spec: Record<string, unknown>; run: AdapterRun }> {
  const spec = parseYaml(o.text ?? read(id)).data as Record<string, unknown>;
  const st = (spec.studies as Array<{ id: string; physics: string[] }>)[0]!;
  const physicsId = st.physics[0]!;
  const ctx = await prepareRun({ spec, physicsId, ...(o.case ? { case: o.case } : {}), ...(o.hFactor !== undefined ? { hFactor: o.hFactor, level: 0 } : {}) });
  const type = (ctx.spec.physics ?? []).find((p) => p.id === ctx.physicsId)!.type;
  const sol = (await registry[type]!.run(ctx)) as Solution;
  return { spec, run: { key: await runId(sol.run), solution: sol, mesh: ctx.mesh as Mesh, params: resolveParams(spec.params).scope, studies: [st.id], label: '' } };
}

test('kirsch kt: evaluation group table = item value = 3.021233775361685 (10810 DOF)', async () => {
  const { spec, run } = await solveSim('kirsch-plate');
  assert.equal(run.solution.stats.dof, 10810);
  const t = evalTable(spec, 'ev_std1', [run]);
  assert.deepEqual(t.errors, []);
  const col = t.columns.findIndex((c) => c.key === 'kt');
  const v = t.rows[0]!.cells[col];
  console.log('kt', v, t.rows[0]!.meta[col], t.columns[col]);
  assert.equal(v, 3.021233775361685);
  const iv = evalItemValue(spec, 'kt', run);
  assert.ok('value' in iv && iv.value === 3.021233775361685);
});

// ---- gate: adapter values = R1 Node values on the same meshes (test/fixtures/r1-post-gates-20261107T070753Z.json, a copy of the 2026-11-07 R1 run log) ----------
import { solveLevels, hFactorsOf } from '../../../packages/post/gates/r1-gates.ts';
import { setPrecision } from '@amp/core/la/precision';
import { cutLine, evalPoint } from '@amp/post';
import { evalDataset } from '../src/lib/results/adapter.ts';

const R1_LOG = JSON.parse(readFileSync(new URL('./fixtures/r1-post-gates-20261107T070753Z.json', import.meta.url), 'utf8')) as {
  runs: Array<{ sim: string; levels: Array<{ hFactor: number; meshHash: string }> }>;
  rows: Array<{ gate: string; levels: Array<{ hFactor: number; value?: number; error: number }> }>;
};

test('R1 gate 3: kirsch cut-line integral through a spec integral item = R1 values, every level, same meshes', async () => {
  const hk = hFactorsOf('eval/cases/a/SM-01.yaml');
  // the values of the log are from 64 bit factors; the finest mesh would take one in 32 bit, which agrees to 1e-10
  const before = setPrecision('double');
  const K = await solveLevels('sims/kirsch-exact.yaml', [...hk, hk[hk.length - 1]! / 2], 'eval/cases/a/SM-01.yaml').finally(() => setPrecision(before));
  const spec = parseYaml(read('kirsch-exact')).data as Record<string, any>;
  spec.results = {
    datasets: [{ id: 'sol_std1', type: 'solution', data: 'std1' }, { id: 'cl_x0', type: 'cutline', data: 'sol_std1', from: ['0 m', 'a'], to: ['0 m', 'L'] }],
    evaluations: [{ id: 'ev_line', data: 'cl_x0', items: [{ id: 'I_sxx', type: 'integral', expr: 'solid.sxx', unit: 'N/m' }] }],
  };
  const r1 = R1_LOG.rows.find((r) => r.gate === '3')!.levels;
  const hashes = R1_LOG.runs.find((r) => r.sim === 'sims/kirsch-exact.yaml')!.levels;
  for (const [k, l] of K.levels.entries()) {
    assert.equal(l.mesh.hash, hashes[k]!.meshHash, `level ${l.hFactor}: mesh differs from R1`);
    const run: AdapterRun = { key: `k${k}`, solution: l.sol, mesh: l.mesh, params: K.params as never, studies: ['std1'], label: '' };
    const t = evalTable(spec, 'ev_line', [run]);
    const ci = t.columns.findIndex((c) => c.key === 'I_sxx');
    const si = t.rows[0]!.meta[ci]!.si;
    console.log(`gate3 h ${l.hFactor} dof ${l.dof}: adapter ${si} N/m, R1 ${r1[k]!.value} N/m, method ${t.rows[0]!.meta[ci]!.method}`);
    // equal up to rounding: the order of elimination of the larger matrices is another one than on the day of the log
    assert.ok(Math.abs(si - r1[k]!.value!) <= 1e-12 * Math.abs(r1[k]!.value!), `level ${l.hFactor}: ${si} ${r1[k]!.value}`);
    assert.equal(t.rows[0]!.cells[ci], si, 'N/m display = SI');
  }
});

test('R1 coax V(r): spec cutline values = R1 kernel values (radial line phi = 0.3, 1001 points, snap 1e-6), same meshes', async () => {
  const C = await solveLevels('sims/coax-line.yaml', hFactorsOf('eval/cases/a/EM-01.yaml'), 'eval/cases/a/EM-01.yaml');
  const P = C.params as ReadonlyMap<string, { si: number }>;
  const ra = P.get('a')!.si, rb = P.get('b')!.si, phi = 0.3, lnba = Math.log(rb / ra);
  const p0 = [ra * Math.cos(phi), ra * Math.sin(phi)], p1 = [rb * Math.cos(phi), rb * Math.sin(phi)];
  const spec = parseYaml(read('coax-line')).data as Record<string, any>;
  spec.results.datasets.push({ id: 'cl_r', type: 'cutline', data: 'sol_std1', from: { value: p0, unit: 'm' }, to: { value: p1, unit: 'm' }, n: 1001 });
  const hashes = R1_LOG.runs.find((r) => r.sim === 'sims/coax-line.yaml')!.levels;
  const r5a = R1_LOG.rows.find((r) => r.gate === '5a')!.levels as Array<{ error: number }>;
  for (const [k, l] of C.levels.entries()) {
    assert.equal(l.mesh.hash, hashes[k]!.meshHash, `level ${l.hFactor}: mesh differs from R1`);
    const run: AdapterRun = { key: `c${k}`, solution: l.sol, mesh: l.mesh, params: C.params as never, studies: ['std1'], label: '' };
    const d = evalDataset(spec, 'cl_r', 'es.V', run, { unit: 'V' });
    const U = cutLine(l.mesh, p0, p1, { n: 1001, snap: 1e-6 });
    const ref = evalPoint(l.sol, 'es.V', U.points, { params: C.params, physicsId: 'es' }).values;
    assert.equal(d.values!.length, ref.length);
    let same = 0, maxErr = 0;
    for (let i = 0; i < ref.length; i++) {
      if (Object.is(d.values![i], ref[i])) same++;
      if (!Number.isFinite(d.values![i])) continue;
      const x = d.points[2 * i]!, y = d.points[2 * i + 1]!;
      maxErr = Math.max(maxErr, Math.abs(d.values![i]! - Math.log(rb / Math.sqrt(x * x + y * y)) / lnba));
    }
    console.log(`coax h ${l.hFactor} dof ${l.dof}: ${same}/${ref.length} values bitwise equal to the R1 kernel call (${d.outside.length} outside the mesh, NaN in both); max |V - ln(b/r)/ln(b/a)| over the inside points ${maxErr.toExponential(4)} V`);
    assert.equal(same, ref.length);
    // R1 gate 5a (logged): max error over crossing + uniform + quadrature point sets of this line; the uniform set is
    // part of it, so the adapter's error on it cannot exceed the logged level error
    assert.ok(maxErr <= r5a[k]!.error, `level ${l.hFactor}: ${maxErr} > R1 gate-5a ${r5a[k]!.error}`);
  }
});

// ---- audit fixes (DevLog-028 s.7) ------------------------------------------------------------------------------
test('a dataset on a join is not evaluated (never the root value); one on a mirrored body is', async () => {
  const { spec, run } = await solveSim('kirsch-plate');
  const r = spec.results as Record<string, any>;
  r.datasets.push(
    { id: 'j', type: 'join', a: 'sol_std1', b: 'sol_std1', op: 'difference' },
    { id: 'j_pt', type: 'cutpoint', data: 'j', points: [['20 mm', '20 mm']] },
    { id: 'm', type: 'mirror', data: 'sol_std1', planes: [{ normal: [1, 0] }] },
    { id: 'm_cl', type: 'cutline', data: 'm', from: ['-50 mm', '20 mm'], to: ['50 mm', '20 mm'] },
    { id: 'h_cl', type: 'cutline', data: 'sol_std1', from: ['0 mm', '20 mm'], to: ['50 mm', '20 mm'] },
  );
  r.evaluations.push({ id: 'ev_x', items: [{ id: 'jv', type: 'point', data: 'j_pt', expr: 'solid.sxx' }, ...['m', 'h'].flatMap((k) => ['sxx', 'sxy'].map((e) => ({ id: `${k}_${e}`, type: 'integral', data: `${k}_cl`, expr: `solid.${e}` })))] });
  const t = evalTable(spec, 'ev_x', [run]), of = (k: string) => t.rows[0]!.cells[t.columns.findIndex((c) => c.key === k)] as number;
  const ci = t.columns.findIndex((c) => c.key === 'jv');
  assert.equal(t.rows[0]!.cells[ci], null);
  assert.match(t.rows[0]!.errors[ci]!, /not evaluated yet/);
  // both halves carry the normal stress; the shear stress is odd across the plane
  assert.ok(Math.abs(of('m_sxx') / (2 * of('h_sxx')) - 1) < 1e-9, `${of('m_sxx')} ${2 * of('h_sxx')}`);
  assert.ok(Math.abs(of('m_sxy')) < 1e-9 * Math.abs(of('h_sxy')), `${of('m_sxy')} ${of('h_sxy')}`);
});

test('steps: item > group > dataset; rows are the union of the items selections', async () => {
  const { spec, run } = await solveSim('wr90-te-cutoffs');
  const n = run.solution.steps!.values.length;
  assert.ok(n >= 2, `${n} modes`);
  const r = spec.results as Record<string, any>;
  r.datasets[0].steps = 'last';
  r.evaluations.push({ id: 'ev_s', data: 'sol_eig', items: [{ id: 'p0', type: 'max', expr: 'hz.p', over: ['dom:guide'], method: 'nodal', steps: 0 }, { id: 'pl', type: 'max', expr: 'hz.p', over: ['dom:guide'], method: 'nodal' }] });
  const dom = (run.mesh.entities.domains[0] as { id: string }).id;
  for (const it of r.evaluations.at(-1).items) it.over = [dom];
  const t = evalTable(spec, 'ev_s', [run]);
  assert.deepEqual(t.rows.map((x) => x.step), [0, n - 1]);
  const c0 = t.columns.findIndex((c) => c.key === 'p0'), cl = t.columns.findIndex((c) => c.key === 'pl');
  assert.equal(typeof t.rows[0]!.cells[c0], 'number', 'item steps 0 evaluated at step 0');
  assert.equal(t.rows[0]!.cells[cl], null, 'dataset steps last: not at step 0');
  assert.equal(t.rows[1]!.cells[c0], null);
  assert.equal(typeof t.rows[1]!.cells[cl], 'number');
  const v0 = evalItemValue(spec, 'p0', run);
  assert.ok('value' in v0 && v0.si === t.rows[0]!.meta[c0]!.si, 'evalItemValue = table cell (item steps)');
  assert.match(t.columns[c0]!.tip, /solver normalization/, 'eigen columns state the arbitrary scale');
});

test('fields with one value for all steps: one row and no step column; stepped fields and an explicit selection keep theirs', () => {
  const mesh = { dim: 2, hash: 'h' } as unknown as Mesh, steps = { kind: 'time', values: [0, 1, 2], unit: 's' };
  const fields = [...[0, 1, 2].map((step) => ({ name: 'w', physics: 'mo', step })), { name: 'u', physics: 'solid' }];
  const run = { key: 'k', solution: { steps, fields, scalars: {} }, mesh, params: new Map(), studies: ['s'], label: '' } as unknown as AdapterRun;
  const table = (expr: string, more: object = {}) => evalTable({ studies: [{ id: 's', physics: ['mo', 'solid'] }], results: { datasets: [{ id: 'd', type: 'solution', data: 's' }], evaluations: [{ id: 'g', data: 'd', items: [{ id: 'x', type: 'max', expr, over: ['dom:a'], ...more }] }] } }, 'g', [run]);
  const seen = (expr: string, more?: object): [number, boolean] => { const t = table(expr, more); return [t.rows.length, t.columns.some((c) => c.kind === 'step')]; };
  assert.deepEqual(seen('solid.u.y'), [1, false]);
  assert.deepEqual(seen('abs(solid.u.y)*2'), [1, false]);
  assert.deepEqual(seen('mo.w'), [3, true]);
  assert.deepEqual(seen('solid.u.y*mo.w'), [3, true]);
  assert.deepEqual(seen('solid.u.y*t'), [3, true]);
  assert.deepEqual(seen('solid.u.y', { steps: [0, 1] }), [2, true]);
});

test('a field without steps beside a value per frequency: every row of the value stays', () => {
  const mesh = { dim: 2, hash: 'h' } as unknown as Mesh, steps = { kind: 'freq', values: [1, 2, 3], unit: 'Hz' };
  const scalars = Object.fromEntries([10, 20, 30].map((value, i) => [`P_${i}`, { value, unit: '1' }]));
  const run = { key: 'k', solution: { steps, fields: [{ name: 'u', physics: 'solid' }], scalars }, mesh, params: new Map(), studies: ['s'], label: '' } as unknown as AdapterRun;
  const field = { id: 'x', type: 'max', expr: 'solid.u.y', over: ['dom:a'] }, value = { id: 'p', type: 'global', expr: 'solid.P' };
  for (const items of [[field, value], [value, field]]) {
    const t = evalTable({ studies: [{ id: 's', physics: ['solid'] }], results: { datasets: [{ id: 'd', type: 'solution', data: 's' }], evaluations: [{ id: 'g', data: 'd', items }] } }, 'g', [run]);
    const at = (k: string) => t.columns.findIndex((c) => c.kind === k || c.key === k);
    assert.deepEqual(t.rows.map((r) => [r.cells[at('step')], r.cells[at('p')]]), [[1, 10], [2, 20], [3, 30]]);
  }
});
