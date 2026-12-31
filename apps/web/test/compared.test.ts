// SPDX-License-Identifier: GPL-3.0-or-later
// Comparisons with published values and calculations (src/lib/library/compared.json): they agree with the evaluation
// cases, every one has a plain name, the catalog says the same; and what the browser smoke makes of a miss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { COMPARED_IDS, comparedOf, judgeMiss, KIND, kindOf, meshTip, missesNotSeen, nameOf, REPEAT, shownRow, statusOf, type ComparedModel, type ComparedRow } from '../src/lib/library/compared.ts';
import { check, FILE } from '../scripts/compared-models.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { CATALOG, gradeNotes } = await import('../src/lib/library/catalog.ts');

test('reference, unit and limit are those of the case files', () => {
	const all = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, ComparedModel>;
	assert.deepEqual(check(all), []);
	const [id, m] = Object.entries(all)[0]!;
	assert.equal(check({ [id]: { ...m, rows: [{ ...m.rows[0]!, limit: { rel: 0.5 } }] } }).length, 1);
	assert.equal(check({ [id]: { ...m, rows: [{ ...m.rows[0]!, reference: 1.5 }] } }).length, 1);
});

test('every row has a name, a kind and no internal code in its texts', () => {
	for (const id of COMPARED_IDS) for (const r of comparedOf(id)!.rows) {
		assert.ok(nameOf(r), `${id}: name for ${r.case} ${r.metric} missing in compared.ts`);
		assert.ok(KIND[r.form], `${id}: ${r.form}`);
		const v = shownRow(r);
		if (r.gated) assert.notEqual(v.limit, '', `${id}: ${r.metric} without a limit`);
		assert.doesNotMatch([...Object.values(v), r.source].join(' '), /\b[A-Z]{2,4}-\d{2,3}\b|DevLog|atlas|_|\/(validation|eval)/);
		if (Math.abs(r.computed - r.reference) > 1e-9 * Math.abs(r.reference)) assert.ok(v.reference !== v.computed || v.error === '0', `${id}: ${v.label} shows no difference`);
	}
});

test('a value outside its limit and the result in the catalog agree', () => {
	for (const e of CATALOG) {
		if (e.measured !== undefined) continue;
		const out = (comparedOf(e.id)?.rows ?? []).filter((r) => statusOf(r) === 'fail');
		if (out.length) assert.equal(e.ref.status, 'fail', `${e.id}: ${out.map((r) => nameOf(r)).join(', ')} outside the limit, the catalog says ${e.ref.status}`);
	}
});

test('the card of a model says when its result needs refined meshes', () => {
	const tips = new Map(CATALOG.filter((e) => e.measured === undefined).map((e) => [e.id, gradeNotes(e).join('\n')]));
	const outsideHere = CATALOG.filter((e) => e.measured === undefined && e.ref.status === 'pass' && (comparedOf(e.id)?.rows ?? []).some((r) => statusOf(r) === 'mesh')).map((e) => e.id).sort();
	assert.deepEqual(outsideHere, ['box-acoustics', 'cpw-si-interposer', 'cylinder-cavity-axisym', 'devsim-diode-1d', 'kirsch-exact', 'microstrip-rdl', 'nafems-le10', 'pn-junction', 'si-slab-tm0', 'si-strip-te0', 'wr90-te-cutoffs']);
	for (const id of outsideHere) assert.match(tips.get(id)!, /with refined meshes/, id);
	assert.match(tips.get('cylinder-cavity-axisym')!, /opens with: 2 of 6, up to [\d.]+ % off$/);
	// the largest difference of all graded values, also of one within its (wider) limit
	assert.match(tips.get('microstrip-rdl')!, /up to 0\.28 % off$/);
	assert.match(tips.get('nafems-le10')!, /opens with: 0 of 1, up to 4\.7 % off$/);
	assert.equal(tips.get('coax-line'), '');
	// outside on the finest mesh of the evaluation run too, although the extrapolated value is not
	for (const id of ['cpw-halfspace', 'hadley-square-core', 'hadley-square-hole']) assert.match(tips.get(id)!, /outside its limit on the finest mesh/, id);
	assert.equal(meshTip('no-such-model', 'pass'), null);
});

test('a design target is not called a simulation', () => {
	const heads = new Map(comparedOf('tfln-mzm-eo')!.rows.map((r) => [r.metric, kindOf(r)]));
	assert.equal(heads.get('Z0_real'), 'Not measured: design target of the authors');
	assert.equal(heads.get('VpiL_push_pull'), KIND.paper_sim);
	assert.equal(heads.get('VpiL_measured'), KIND.paper_measured);
});

test('shownRow: one unit for both values, digits that show the difference', () => {
	const row: ComparedRow = { case: 'x', metric: 'y', form: 'paper_sim', reference: 4, unit: 'V cm', limit: { rel: 0.1 }, gated: true, computed: 5 };
	assert.deepEqual(shownRow(row), { label: '', reference: '4', computed: '5', unit: 'V cm', error: '+25', limit: '10 %' });
	assert.deepEqual(shownRow({ ...row, reference: 2e-10, computed: 1.99e-10, unit: 'F/m', limit: { abs: 1e-12 } }), { label: '', reference: '200', computed: '199', unit: 'pF/m', error: '-0.5', limit: '1 pF/m' });
	assert.equal(shownRow({ ...row, reference: -2, computed: -1, unit: '1' }).error, '+50');
});

test('sensor chip at 20 mK: values and misses of the frozen run, both cases', () => {
	const rows = comparedOf('tes-chip-steady')!.rows, of = (tag: string) => rows.filter((r) => r.metric.includes(tag)).map(statusOf);
	assert.ok(rows.every((r) => r.frozen && r.gated));
	assert.deepEqual([of('_printed'), of('_ideal')].map((s) => [s.filter((x) => x === 'pass').length, s.length]), [[1, 14], [12, 14]]);
	assert.equal(statusOf(rows.find((r) => r.metric === 'dT_pad_ideal')!), 'fail');
	// the browser cannot repeat them, so it does not ask for them
	assert.deepEqual(missesNotSeen('tes-chip-steady', []), []);
	const all = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, ComparedModel>, m = all['tes-chip-steady']!;
	assert.match(check({ 'tes-chip-steady': { ...m, rows: [{ ...m.rows[0]!, computed: 1700 }] } })[0]!, /frozen run$/);
});

test('browser smoke: only a recorded miss with the same value is known', () => {
	const row: ComparedRow = { case: 'x', metric: 'y', form: 'paper_sim', reference: 4, unit: 'V cm', limit: { rel: 0.1 }, gated: true, computed: 5 };
	const m: ComparedModel = { date: '2026-12-26', rows: [row] }, x = { case: 'x', metric: 'y', reference: 4, unit: 'V cm' };
	const judge = (value: number, within: boolean, model: ComparedModel | null) => judgeMiss('s', { ...x, within, value }, model);
	assert.equal(judge(5, false, m)?.known, true);
	assert.equal(judge(5 * (1 + REPEAT / 2), false, m)?.known, true);
	for (const [v, within, model, text] of [[5, false, null, /^new miss/], [5 * (1 + 3 * REPEAT), false, m, /^recorded miss has moved/], [6, false, m, /^recorded miss has moved/], [4.1, true, m, /^recorded miss now passes/]] as const) {
		const j = judge(v, within, model);
		assert.equal(j?.known, false); assert.match(j!.text, text);
	}
	assert.equal(judge(4.1, true, null), null);
	// no number is never a known miss, on either side
	for (const v of [NaN, Infinity, -Infinity]) for (const model of [m, null]) assert.equal(judge(v, false, model)?.known, false);
	assert.equal(judge(5, false, { ...m, rows: [{ ...row, computed: NaN }] })?.known, false);
	// a miss of another limit or a value that is not graded is not a recorded one
	for (const o of [{ gated: false }, { limit: { rel: 0.1, after: 'richardson' } }, { reference: 3 }]) assert.match(judge(5, false, { ...m, rows: [{ ...row, ...o }] })!.text, /^new miss/);
	assert.deepEqual(missesNotSeen('s', [x], m), []);
	assert.equal(missesNotSeen('s', [], m).length, 1);
	assert.match(missesNotSeen('s', [{ ...x, casePending: true }], m)[0]!, /case is pending$/);
	assert.deepEqual(missesNotSeen('s', [{ ...x, casePending: true }, x], m), []);
});
