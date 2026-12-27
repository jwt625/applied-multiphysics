// SPDX-License-Identifier: GPL-3.0-or-later
// Measured examples (DevLog-082): record reader, counts, condition edits, and the
// shipped records themselves (shape, model and catalog entry present, every single condition settable, plain text).
// The fixture holds invented values and lives here only. catalog.ts uses extensionless imports (Vite); a resolve hook
// adds `.ts` so Node runs the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { applyPatch, parseYaml } from '@amp/spec';
import { checkRecord, conditionEdit, counterpart, countLabel, doiUrl, modelAssumptions, notBlind, outcome, parseRecord, pointsOf, rowsOf, shown, stepOfTarget, summarize, type MeasuredRecord, type MeasuredTarget } from '../src/lib/measured/record.ts';
import { isCurrent } from '../scripts/measured-models.ts';
import { firstPlotForStudy, openingStudy } from '../src/lib/state/study-results.ts';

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

test('measured entries: outcome from the records, no duplicated entry, no result shown as such', () => {
	const e = (id: string, category: 'rf' | 'heat', measured?: null) => ({ id, title: id, category, physics: ['heat'], dimension: '2D' as const, evalCases: [], evalClass: [], ref: { status: 'not-run' as const }, tags: [], ...(measured === null ? { measured } : {}) });
	const list = cat.withMeasured([e('model-a', 'rf', null), e('model-b', 'heat', null), e('model-c', 'heat', null), e('plain', 'heat')], summarize([rec()]));
	assert.equal(list[0]!.ref.status, 'fail');
	assert.match(cat.resultTag(list[0]!).text, /^\d+\/\d+ within limits$/);
	assert.equal(cat.resultTag(list[2]!).text, 'not compared');
	assert.equal(cat.resultTag({ ...list[3]!, ref: { status: 'pass' } }).text, 'within limits');
	assert.ok(cat.matches(list[0]!, 'measured test citation'));
	assert.equal(new Set(cat.CATALOG.map((x) => x.id)).size, cat.CATALOG.length);
});

test('the opening plot of a model reads through tables, and names the study to solve first', () => {
	const m = { studies: [{ id: 'std', type: 'stationary' }, { id: 'sw', type: 'parametric', settings: { study: 'std' } }], results: {
		datasets: [{ id: 'a', type: 'solution', data: 'std' }, { id: 'b', type: 'solution', data: 'sw' }],
		evaluations: [{ id: 'ev', data: 'b' }], tables: [{ id: 't', from: 'ev' }],
		plots: [{ id: 'curve', type: 'plot1d', items: [{ type: 'tablegraph', table: 't' }] }, { id: 'map', type: 'plot2d', data: 'a' }] } };
	assert.equal(openingStudy(m), 'sw');
	assert.equal(firstPlotForStudy(m, 'sw')?.id, 'curve');
	assert.equal(firstPlotForStudy(m, 'std')?.id, 'map');
	assert.equal(openingStudy({ ...m, results: { ...m.results, plots: [m.results.plots[1]] } }), 'std');
	assert.equal(openingStudy({ ...m, studies: [m.studies[0]], results: { ...m.results, plots: [m.results.plots[1]] } }), null);
	const t = { unit: '1', limit: '0.7', label: 'Stress (number in ksi)' } as MeasuredTarget;
	assert.deepEqual([shown(t), shown({ ...t, label: 'Departure at 4 mm, percent', limit: '0.2' }), shown({ ...t, label: 'Index', limit: '0.35' })].map((x) => [x.label, x.unit, x.limit]), [['Stress', 'ksi', '0.7 ksi'], ['Departure at 4 mm', '%', '0.2 points'], ['Index', '1', '0.35 abs.']]);
});

test('the generated model facts match the sims files', () => assert.ok(isCurrent(), 'run: node scripts/measured-models.ts'));

test('shipped records: valid, model and catalog entry present, conditions settable, plain text', () => {
	const repo = new URL('../../../', import.meta.url), dir = new URL('eval/measured/', repo);
	const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
	const problems: string[] = [];
	for (const f of files) {
		const raw = readFileSync(new URL(f, dir), 'utf8'), p = parseRecord(raw);
		if (!p.record) { problems.push(`${f}: ${p.problems.join('; ')}`); continue; }
		if (/\/Users\/|\/home\/|\/Volumes\/|eval-private/.test(raw)) problems.push(`${f}: holds a local path`);
		const r = p.record;
		const shown = [r.title, r.citation, r.simple_formula, r.known_issue, ...(r.later_findings ?? []).map((l) => l.text), ...r.targets.flatMap((t) => [t.label, t.note, t.limit])].filter(Boolean).join('\n');
		const code = /\b(DevLog|MEAS-\d+|D\d{3,}|TODO|harness)\b/.exec(shown);
		if (code) problems.push(`${f}: internal code '${code[0]}' in visible text`);
		for (const sim of r.sims) {
			const path = new URL(`sims/${sim}.yaml`, repo);
			if (!existsSync(path)) { problems.push(`${f}: no model ${sim}`); continue; }
			const entry = cat.CATALOG.find((x) => x.id === sim);
			if (!entry) problems.push(`${f}: ${sim} is not in the catalog`);
			else if (!entry.evalCases.includes(r.case)) problems.push(`${sim}: the catalog entry does not name ${r.case} (pnpm measured)`);
			else if (!entry.tags.length) problems.push(`${sim}: no tags`);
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

test('blind and corrected results: each model names the other; both in one model need no pointer', () => {
	const r = parseRecord(readFileSync(new URL('../../../eval/measured/MEAS-033.json', import.meta.url), 'utf8')).record!;
	assert.deepEqual(counterpart(r, 'silicone-layer-well-shrinkage'), { sim: 'silicone-well-shrinkage', kind: 'blind', pass: 2, graded: 23 });
	assert.equal(counterpart(r, 'silicone-well-shrinkage')?.kind, 'corrected');
	const w = parseRecord(readFileSync(new URL('../../../eval/measured/MEAS-034.json', import.meta.url), 'utf8')).record!;
	for (const s of w.sims) assert.equal(counterpart(w, s), null);
});

test('a row names the mode nearest to its simulated value, within 0.5 %, in any unit of the same kind', () => {
	const steps = { values: [49000, 49550, 50100], unit: 'Hz' };
	assert.equal(stepOfTarget({ simulated: 49.557, unit: 'kHz' }, steps), 1);
	assert.equal(stepOfTarget({ simulated: 128.06, unit: 'kHz' }, steps), null);
	assert.equal(stepOfTarget({ simulated: 49.557, unit: 'ohm' }, steps), null);
	assert.equal(stepOfTarget({ simulated: null, unit: 'kHz' }, steps), null);
	assert.equal(stepOfTarget({ simulated: 2.4, unit: '1' }, { values: [2.4], unit: '1' }), null);
});

const shipped = (n: string) => parseRecord(readFileSync(new URL(`../../../eval/measured/MEAS-${n}.json`, import.meta.url), 'utf8')).record!;

test('a point solved with clamped and unclamped constants counts once, and only when both results pass', () => {
	const r = shipped('049'), main = 'visible-ln-mzm-oxide-gap', sum = summarize([r]);
	const pairs = pointsOf(rowsOf(r, main));
	assert.equal(rowsOf(r, main).length, r.targets.length);
	for (const p of pairs) { assert.equal(p.length, 2); assert.equal(p[0]!.measured, p[1]!.measured); assert.notEqual(p[0]!.sim, p[1]!.sim); }
	const graded = pairs.filter((p) => p[0]!.gated), both = graded.filter((p) => p.every((t) => t.status === 'pass'));
	for (const s of r.sims) assert.deepEqual([sum[s]!.pass, sum[s]!.graded, sum[s]!.fail, sum[s]!.pairs], [both.length, graded.length, graded.length - both.length, true]);
	assert.equal(countLabel(sum[main]!), '3/7');
	// one of the two missing its limit is enough to lose the point
	const one = structuredClone(r); one.targets.find((t) => t.id === 'Vpi_4um_738nm_unclamped')!.status = 'fail';
	assert.equal(countLabel(summarize([one])[main]!), '2/7');
	// the card, the filters and the picker take the same count
	const e = cat.withMeasured(cat.LISTED_ENTRIES, sum).find((x) => x.id === main)!;
	assert.deepEqual([cat.resultTag(e).text, e.ref.status], ['3/7 within limits', 'fail']);
	assert.match(cat.resultTag(e).tip, /^3 of 7 measured points .*both within the limit/);
	// no other record has such pairs
	for (const n of ['004', '036', '047', '050']) for (const s of Object.values(summarize([shipped(n)]))) assert.equal(s.pairs, undefined);
});

test('helper models: not listed, in the catalog, their values shown and counted on the main model and set on their own', async () => {
	const { HELPER_OF } = await import('../src/lib/library/helpers.ts');
	for (const [h, m] of Object.entries(HELPER_OF)) {
		assert.ok(cat.CATALOG.some((e) => e.id === h) && !cat.LISTED_ENTRIES.some((e) => e.id === h), h);
		assert.ok(cat.LISTED_ENTRIES.some((e) => e.id === m), m);
	}
	const r = shipped('039'), main = 'folded-spiral-heater-switch', rows = rowsOf(r, main), rise = rows.find((t) => t.sim === 'straight-heater-step')!;
	assert.equal(countLabel(summarize([r])[main]!), '16/16');
	assert.match(conditionEdit(rise, rows, {}, {}, main).reason, /another model/);
	assert.equal(conditionEdit(rise, rows, {}, {}, 'straight-heater-step').reason, '');
});

test('assumptions with a remark in brackets are read; dB values carry their unit', () => {
	assert.deepEqual(modelAssumptions('# A disk. Assumed (not in the paper): flat, no via, 8.0 um. The rest.\n', {}), ['Flat, no via, 8.0 um']);
	const v = shown({ unit: '1', limit: '0.6', label: 'Excess loss in dB, 3 dB coupler, 1.5 um' } as MeasuredTarget);
	assert.deepEqual([v.label, v.unit, v.limit], ['Excess loss, 3 dB coupler, 1.5 um', 'dB', '0.6 dB']);
});

test('a graded blind value never stands under "Not blind", and a model with open values says so', () => {
	const ring = shipped('025');
	assert.ok(ring.targets.filter((t) => t.gated).every((t) => !notBlind(t)));
	const line = cat.withMeasured(cat.LISTED_ENTRIES, summarize([shipped('016')])).find((x) => x.id === 'sc-cpw-resonator-line')!;
	assert.equal(line.ref.status, 'pending');
	assert.equal(cat.resultTag(line).text, '4/4, 4 pending');
});
