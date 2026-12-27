// SPDX-License-Identifier: GPL-3.0-or-later
// Records of the measured-paper cases (eval/measured/, amp-measured/0): the builder, and the stored records against their case files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { buildRecord, limitText, readPaperRun, type CliRun, type MeasuredCase, type MeasuredRecord } from '../scripts/measured-record.ts';

const ROOT = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const ref = (id: string, more: object = {}) => ({ id, metric_id: id, quantity: `label ${id}`, value: 10, unit: 'GHz', tolerance: { rel: 0.03 }, form: 'paper_measured', ...more });
const CASE = {
  id: 'MEAS-900', title: 'T', source: { citation: 'C', doi: '10.1/x' }, spec: { sim: 'sims/m.yaml', study: 's' },
  references: [
    ref('a', { spec: { sim: 'sims/m.yaml', params: { w: 2 }, study: 's' }, note: 'N' }), ref('b'), ref('c', { gate: false, form: 'paper_sim' }),
    ref('step', { value: null, gate: false }), ref('ratio', { extract: { kind: 'combine', targets: { x: 'a', y: 'b' } } }),
    ref('q', { spec: { status: 'pending', reason: 'no mesh' } }),
  ],
  'x-measured': { simple_formula: 'F', known_issue: null, unc: { a: 0.5 } },
} as unknown as MeasuredCase;
const run = (over: Record<string, string> = {}): CliRun => ({
  meta: { started_at: '2026-12-26T00:00:00Z', harness: 'h' },
  results: [{ case: 'MEAS-900', status: 'fail', targets: [['a', 'pass', 10.1], ['b', 'fail', 9], ['c', 'info', 11], ['step', 'info', 3], ['ratio', 'pass', 10], ['q', 'pending', null]]
    .map(([target, status, value]) => ({ target: target as string, status: over[target as string] ?? status as string, value })) }],
});

test('limitText', () => {
  assert.equal(limitText({ rel: 0.0015 }, 'Hz'), '0.15 %');
  assert.equal(limitText({ abs: 0.15 }, 'MHz'), '0.15 MHz');
  assert.throws(() => limitText({}, 'Hz'), /limit not expressible/);
});

test('buildRecord: misses kept, pending without a value, intermediate targets left out', () => {
  const r = buildRecord(CASE, run()), by = Object.fromEntries(r.targets.map((t) => [t.id, t]));
  assert.deepEqual(Object.keys(by), ['a', 'b', 'c', 'ratio', 'q']);
  assert.deepEqual(r.sims, ['m']);
  assert.deepEqual([by.a!.params, by.a!.measured_unc, by.a!.note, by.a!.limit], [{ w: 2 }, 0.5, 'N', '3 %']);
  assert.ok(Math.abs(by.b!.error_rel! + 0.1) < 1e-12);
  assert.equal(by.b!.status, 'fail');
  assert.deepEqual([by.c!.reference, by.c!.gated], ['simulated_by_authors', false]);
  assert.equal(by.ratio!.sim, 'm');
  assert.deepEqual([by.q!.sim, by.q!.simulated, by.q!.error_rel, by.q!.measured], [null, null, null, 10]);
});

test('buildRecord refuses a run with an error', () => {
  assert.throws(() => buildRecord(CASE, run({ a: 'error' })), /run ended with a=error/);
});

test('later findings: copied with their date, absent when there are none, values and verdicts unchanged', () => {
  const plain = buildRecord(CASE, run()), later = (l: unknown): MeasuredCase => ({ ...CASE, 'x-measured': { ...CASE['x-measured'], later_findings: l } }) as MeasuredCase;
  assert.ok(!('later_findings' in plain));
  const l = [{ date: '2026-12-26', text: 'found later' }];
  assert.deepEqual(buildRecord(later(l), run()), { ...plain, later_findings: l });
  assert.throws(() => buildRecord(later([{ date: '26 Dec', text: 'x' }]), run()), /ISO date/);
  assert.throws(() => buildRecord(later([{ date: '2026-12-26', text: ' ' }]), run()), /ISO date/);
});

test('values of a paper run fill what the harness cannot compute, with their verdict, and must match the case', () => {
  const c = { ...CASE, 'x-measured': { ...CASE['x-measured'], paper_run: { folder: 'runs/p/attempt-1', sim: 'm' } } } as MeasuredCase;
  const row = { id: 'q', reference: 10, simulated: 12, gated: true, status: 'fail' };
  const r = buildRecord(c, run(), [row]), q = r.targets.find((t) => t.id === 'q')!;
  assert.deepEqual([q.sim, q.params, q.simulated, q.status], ['m', {}, 12, 'fail']);
  assert.ok(Math.abs(q.error_rel! - 0.2) < 1e-12);
  assert.match(r.run.command, /--case MEAS-900; graded values: node .* runs\/p\/setup\.yaml run$/);
  assert.throws(() => buildRecord(c, run(), [{ ...row, reference: 11 }]), /no matching value/);
  assert.throws(() => buildRecord(c, run(), []), /no values in/);
});

test('every measured case has a record that matches its case file', () => {
  const dir = join(ROOT, 'eval/cases/b');
  const ids = readdirSync(dir).filter((f) => /^MEAS-.*\.yaml$/.test(f)).map((f) => basename(f, '.yaml'));
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const c = parse(readFileSync(join(dir, `${id}.yaml`), 'utf8')) as MeasuredCase;
    const r = JSON.parse(readFileSync(join(ROOT, `eval/measured/${id}.json`), 'utf8')) as MeasuredRecord;
    // same targets, reference values, limits and models as the case; the stored values and verdicts are fed back in
    const again = buildRecord(c, {
      meta: { started_at: r.run.date, harness: r.run.harness },
      results: [{ case: id, status: 'fail', ...(r.run.peak_mb === undefined ? {} : { peak_mb: r.run.peak_mb }), targets: c.references.map((x) => { const t = x.id ?? x.metric_id!, s = r.targets.find((y) => y.id === t); if (c['x-measured']?.paper_run && (x.spec as { status?: string } | undefined)?.status === 'pending') return { target: t, status: 'pending', value: null };
        return { target: t, status: s?.status ?? 'info', value: s ? s.simulated : 0 }; }) }],
    }, readPaperRun(c));
    assert.deepEqual(again, r, id);
    for (const s of r.sims) {
      const p = join(ROOT, `sims/${s}.yaml`);
      assert.ok(existsSync(p), `${id}: ${s}`);
      assert.match(readFileSync(p, 'utf8'), new RegExp(`# eval: \\[[^\\]]*${id}`), `${s} does not name ${id}`);
    }
  }
});
