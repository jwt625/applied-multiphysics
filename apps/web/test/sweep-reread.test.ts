// SPDX-License-Identifier: GPL-3.0-or-later
// An evaluation is changed while a sweep is shown without a point (model as written): its values are read again at every
// point, and no value of the old expression stays. A second session that solves the changed model gives the right ones.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { coarse, open, settled, type Session } from './session-host.ts';

// four points, so that one has no fields from the start; one item that reads a field
const TEXT = readFileSync(new URL('../../../sims/bragg-mirror-ports.yaml', import.meta.url), 'utf8')
	.replace(/values: \["1.2 um".*?\]/, 'values: ["1.2 um", "1.5 um", "1.7 um", "2 um"]')
	.replace(/(id: R_normal_l, .*?\n)/, '$1        - {id: E_l, type: max, expr: "w.Ez_abs", method: nodal, over: ["dom:lo"]}\n');
const solve = async (s: Session) => { s.study = 'sweep'; assert.equal((await s.computeNow()).kind, 'result', s.error); await settled(s); };
const path = (s: Session, id: string, key: string) => {
	for (const [g, e] of (s.model.data as { results: { evaluations: Array<{ items: Array<{ id: string }> }> } }).results.evaluations.entries()) { const i = e.items.findIndex((x) => x.id === id); if (i >= 0) return `/results/evaluations/${g}/items/${i}/${key}`; }
	throw new Error(id);
};
const values = (s: Session) => s.sweep!.points.map((p) => Object.fromEntries(Object.values(p.evals ?? {}).map((e) => [e.name, e.value])));

for (const place of ['without a point', 'at a point'] as const) test(`a sweep shown ${place}: no value of an old evaluation stays after a change`, async () => {
	const s = await open(TEXT, coarse(4));
	await solve(s);
	if (place === 'without a point') { s.selectPoint(-1); assert.equal(s.solution, null); }
	const first = values(s), old = s.model.text;
	for (const edit of [[['R_normal_l', 'expr', 'w.S21_abs^2'], ['E_l', 'expr', 'w.Ez_re']], [['E_l', 'over', ['dom:hi']]]] as Array<Array<[string, string, unknown]>>) {
		assert.ok(await s.model.apply(edit.map(([id, key, value]) => ({ op: 'replace', path: path(s, id, key), value })) as never));
		await s.followSweep(); await settled(s);
		const fresh = await open(s.model.text, coarse(4)); await solve(fresh);
		const now = values(s), want = values(fresh);
		now.forEach((row, i) => { for (const [k, v] of Object.entries(row)) if (v !== null) assert.equal(v, want[i]![k], `${k} at point ${i + 1}`); });
		// a single value of the solver needs no field, so it is there at every point
		assert.ok(now.every((row) => typeof row.R_normal_l === 'number'));
	}
	assert.notEqual(s.model.text, old); assert.notDeepEqual(values(s), first);
});
