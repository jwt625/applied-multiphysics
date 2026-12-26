// SPDX-License-Identifier: GPL-3.0-or-later
// Measured examples (DevLog-082): record reader, counts, condition edits, the evidence filter of the catalog, and the
// shipped records themselves (shape, model and catalog entry present, every single condition settable, plain text).
// The fixture holds invented values and lives here only. catalog.ts uses extensionless imports (Vite); a resolve hook
// adds `.ts` so Node runs the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { applyPatch, parseYaml } from '@amp/spec';
import { checkRecord, conditionEdit, countLabel, doiUrl, modelAssumptions, outcome, parseRecord, rowsOf, summarize, type MeasuredRecord } from '../src/lib/measured/record.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const cat = await import('../src/lib/library/catalog.ts');

const text = readFileSync(new URL('./fixtures/measured/record.json', import.meta.url), 'utf8');
const rec = (): MeasuredRecord => { const p = parseRecord(text); assert.deepEqual(p.problems, []); return p.record!; };
const model = { params: { w: { value: 500, unit: 'nm', description: 'width' }, g: '1 um', n: 3 }, studies: [{ id: 's1' }] };

test('a good record is read; missing, malformed and inconsistent ones are refused with the reason', () => {
	assert.equal(rec().targets.length, 5);
	assert.match(parseRecord('{').problems[0]!, /not valid JSON/);
	assert.match(checkRecord([]).problems[0]!, /not an object/);
	const bad = (f: (r: any) => void) => { const x = JSON.parse(text); f(x); return checkRecord(x).problems.join('; '); }; // eslint-disable-line @typescript-eslint/no-explicit-any
	assert.match(bad((r) => (r.schema = 'amp-measured/1')), /schema/);
	assert.match(bad((r) => delete r.citation), /citation/);
	assert.match(bad((r) => (r.targets = [])), /targets is empty/);
	assert.match(bad((r) => (r.targets[0].measured = '10')), /target 1: measured is not a number/);
	assert.match(bad((r) => (r.targets[0].status = 'ok')), /status/);
	assert.match(bad((r) => (r.targets[0].sim = 'other')), /not in sims/);
	assert.match(bad((r) => (r.targets[0].simulated = null)), /pass without a simulated value/);
	// a verdict that contradicts its own numbers
	assert.match(bad((r) => (r.targets[1].status = 'pass')), /target 2: pass, but the error/);
	assert.match(bad((r) => (r.targets[0].status = 'fail')), /target 1: fail, but the error/);
});

test('counts are of graded measured values; the authors\' own simulation is counted apart', () => {
	const s = summarize([rec()]);
	// model-a: t1 pass, t2 miss, t5 (two models) not computed; t3 is not a measurement
	assert.deepEqual([s['model-a']!.pass, s['model-a']!.graded, s['model-a']!.fail, s['model-a']!.pending], [1, 3, 1, 1]);
	assert.deepEqual([s['model-a']!.otherPass, s['model-a']!.other], [1, 1]);
	assert.equal(countLabel(s['model-a']!), '1/2, 1 pending');
	assert.equal(outcome(s['model-a']!), 'fail');
	assert.equal(countLabel(s['model-b']!), '1/1, 1 pending');
	assert.equal(outcome(s['model-b']!), 'pending');
	assert.equal(s['model-b']!.date, '2026-12-26');
});

test('a condition sets its params in their own form, whatever was clicked before', () => {
	const t = rec().targets;
	const e2 = conditionEdit(t[1]!, t, model, model);
	const at2 = applyPatch(model, e2.patch).doc as typeof model;
	assert.deepEqual(at2.params, { w: { value: 400, unit: 'nm', description: 'width' }, g: '2 um', n: 3 });
	assert.deepEqual(conditionEdit(t[1]!, t, at2, model).patch, []);
	// first condition after the second: g is not in it and returns to the model's own value
	const at1 = applyPatch(at2, conditionEdit(t[0]!, t, at2, model).patch).doc as typeof model;
	assert.deepEqual(at1.params, { w: { value: 300, unit: 'nm', description: 'width' }, g: '1 um', n: 3 });
	assert.match(conditionEdit(t[2]!, t, model, model).reason, /several solves/);
	assert.match(conditionEdit(t[4]!, t, model, model).reason, /no model/);
	assert.match(conditionEdit({ ...t[4]!, simulated: 3 }, t, model, model).reason, /several models/);
	assert.match(conditionEdit({ ...t[0]!, params: { zz: 1 } }, t, model, model).reason, /no parameter zz/);
});

test('assumptions come from the spec and from the comment block at the top of the file', () => {
	const y = '# Title. Assumed: height 1.5 um (p.5),\n# no loss. Other text.\nschema: x\n# Assumed: not this.\n';
	assert.deepEqual(modelAssumptions(y, { assumptions: [{ text: 'listed' }] }), ['listed', 'Height 1.5 um (p.5), no loss']);
	assert.deepEqual(modelAssumptions('schema: x\n', {}), []);
});

test('DOI links only from DOIs', () => {
	assert.equal(doiUrl('10.1038/nphoton.2015.11'), 'https://doi.org/10.1038/nphoton.2015.11');
	assert.equal(doiUrl('https://doi.org/10.1038/nphoton.2015.11'), 'https://doi.org/10.1038/nphoton.2015.11');
	assert.equal(doiUrl('javascript:alert(1)'), null);
	assert.equal(doiUrl(null), null);
});

test('evidence filter: across categories, by outcome, no duplicated entry, no result shown as such', () => {
	const e = (id: string, category: 'rf' | 'heat', measured?: null) => ({ id, title: id, category, physics: ['heat'], dimension: '2D' as const, evalCases: [], evalClass: [], ref: { status: 'not-run' as const }, tags: [], ...(measured === null ? { measured } : {}) });
	const list = cat.withMeasured([e('model-a', 'rf', null), e('model-b', 'heat', null), e('model-c', 'heat', null), e('plain', 'heat')], summarize([rec()]));
	const ids = (evidence: 'measured' | 'measured-pass' | 'measured-miss') => list.filter((x) => cat.matches(x, '', { evidence })).map((x) => x.id);
	assert.deepEqual(ids('measured'), ['model-a', 'model-b', 'model-c']);
	assert.deepEqual(ids('measured-miss'), ['model-a']);
	assert.deepEqual(ids('measured-pass'), []);
	assert.equal(list[0]!.ref.status, 'fail');
	assert.deepEqual(cat.measuredTag(list[2]!), { text: 'no result', kind: 'pending' });
	assert.equal(cat.measuredTag(list[3]!), null);
	assert.ok(cat.matches(list[0]!, 'measured test citation'));
	assert.equal(new Set(cat.CATALOG.map((x) => x.id)).size, cat.CATALOG.length);
});

test('shipped records: valid, model and catalog entry present, conditions settable, plain text', () => {
	const repo = new URL('../../../', import.meta.url), dir = new URL('eval/measured/', repo);
	const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
	const problems: string[] = [];
	for (const f of files) {
		const raw = readFileSync(new URL(f, dir), 'utf8'), p = parseRecord(raw);
		if (!p.record) { problems.push(`${f}: ${p.problems.join('; ')}`); continue; }
		if (/\/Users\/|\/home\/|\/Volumes\/|eval-private/.test(raw)) problems.push(`${f}: holds a local path`);
		const r = p.record;
		const shown = [r.title, r.citation, r.simple_formula, r.known_issue, ...r.targets.flatMap((t) => [t.label, t.note, t.limit])].filter(Boolean).join('\n');
		const code = /\b(DevLog|MEAS-\d+|D\d{3,}|TODO|harness)\b/.exec(shown);
		if (code) problems.push(`${f}: internal code '${code[0]}' in visible text`);
		for (const sim of r.sims) {
			const path = new URL(`sims/${sim}.yaml`, repo);
			if (!existsSync(path)) { problems.push(`${f}: no model ${sim}`); continue; }
			const entry = cat.CATALOG.find((x) => x.id === sim);
			if (!entry) problems.push(`${f}: ${sim} is not in the catalog`);
			else if (!entry.evalCases.includes(r.case)) problems.push(`${sim}: the catalog entry does not name ${r.case}`);
			const y = readFileSync(path, 'utf8');
			if (!y.includes(r.case)) problems.push(`${sim}: no eval line for ${r.case}`);
			const assumed = modelAssumptions(y, parseYaml(y).data);
			if (!assumed.length) problems.push(`${sim}: states no assumptions`);
			const code2 = /\b(DevLog|MEAS-\d+|D\d{3,}|TODO|harness)\b/.exec(assumed.join(' '));
			if (code2) problems.push(`${sim}: internal code '${code2[0]}' in the assumptions`);
			const data = parseYaml(y).data, rows = rowsOf(r, sim);
			for (const t of rows) { const e = conditionEdit(t, rows, data, data); if (e.reason && t.sim !== null && Object.keys(t.params).length) problems.push(`${f} ${t.id}: ${e.reason}`); }
		}
	}
	assert.deepEqual(problems, []);
});
