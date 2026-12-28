// SPDX-License-Identifier: GPL-3.0-or-later
// Library filters (filters.ts) and the example type of every listed model (example-types.ts): present, and in agreement
// with the references of the eval cases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const cat = await import('../src/lib/library/catalog.ts');
const F = await import('../src/lib/library/filters.ts');
const T = await import('../src/lib/library/example-types.ts');
const { solverLevelsOf, SOLVER_LEVEL_IDS } = await import('../src/lib/library/solver-levels.ts');
const { comparedOf } = await import('../src/lib/library/compared.ts');

const repo = new URL('../../../', import.meta.url);
interface Ref { form?: string; gate?: boolean; provenance?: { citation?: string } }
function refsOf(id: string): Ref[] {
	const k = ['a', 'b', 'c'].find((c) => existsSync(new URL(`eval/cases/${c}/${id}.yaml`, repo)));
	return k ? ((parseYaml(readFileSync(new URL(`eval/cases/${k}/${id}.yaml`, repo), 'utf8')).data as { references?: Ref[] }).references ?? []) : [];
}

test('every listed model states its example type, in agreement with its eval cases', () => {
	const bad: string[] = [], known = new Set(T.EXAMPLE_TYPE_INFO.map((t) => t.id));
	for (const e of cat.LISTED_ENTRIES) {
		const types = e.types ?? [];
		if (!types.length) { bad.push(`${e.id}: no example type (library/example-types.ts)`); continue; }
		for (const t of types) if (!known.has(t)) bad.push(`${e.id}: unknown type ${t}`);
		if (types.includes('none') && types.length > 1) bad.push(`${e.id}: 'none' next to another type`);
		if (e.measured !== undefined) { if (!types.includes('measured') && !types.includes('none')) bad.push(`${e.id}: checked against measured data, type missing`); continue; }
		// what the accuracy of the model is counted from
		const rows = comparedOf(e.id)?.rows ?? [];
		for (const t of new Set(rows.map((r) => T.TYPE_OF_FORM[r.form]!))) if (!types.includes(t)) bad.push(`${e.id}: its comparisons also state '${t}'`);
		if (solverLevelsOf(e.id) && !types.includes('solver')) bad.push(`${e.id}: compared with another solver (solver-levels.json), type missing`);
		if (types.includes('none') || !e.evalCases.length) continue;
		// a value scanned on the same model is a consistency check, not another solver;
		// the formulas of the splitter case are balances of its own result (reciprocity, energy, symmetry)
		const form = (r: Ref) => (e.id === 'mmi-1x2-splitter' && r.form === 'closed_form' ? '' : r.form ?? '');
		const want = new Set(e.evalCases.flatMap(refsOf).filter((r) => !/of the same model/.test(r.provenance?.citation ?? '') && !(r.form === 'paper_measured' && r.gate === false)).map((r) => T.TYPE_OF_FORM[form(r)]).filter(Boolean));
		for (const t of want) if (!types.includes(t!)) bad.push(`${e.id}: its cases also state '${t}'`);
		for (const t of types) if (t !== 'benchmark' && t !== 'textbook' && !want.has(t) && !rows.some((r) => T.TYPE_OF_FORM[r.form] === t) && !(t === 'solver' && solverLevelsOf(e.id))) bad.push(`${e.id}: '${t}' is not stated by its cases`);
	}
	const listed = new Set(cat.LISTED_ENTRIES.map((e) => e.id));
	for (const id of Object.keys(T.EXAMPLE_TYPES)) if (!listed.has(id)) bad.push(`${id}: typed but not listed`);
	for (const id of SOLVER_LEVEL_IDS) if (!listed.has(id)) bad.push(`${id}: levels of another solver, but not listed`);
	for (const [id, n] of Object.entries(T.EXAMPLE_NOTES)) if (!listed.has(id) || (n.see && !listed.has(n.see))) bad.push(`${id}: note names a model that is not listed`);
	assert.deepEqual(bad, []);
});

test('OR inside a filter, AND between filters and the search; counts ignore the own filter', () => {
	const all = cat.LISTED_ENTRIES, none = F.noFilters();
	const ids = (q: string, f: object) => F.filterEntries(all, q, { ...none, ...f }).map((e) => e.id);
	assert.equal(ids('', {}).length, all.length);
	const heat = ids('', { physics: ['heat'] }), rf = ids('', { physics: ['rf'] });
	assert.equal(ids('', { physics: ['heat', 'rf'] }).length, heat.length + rf.length);
	const d3 = ids('', { dim: ['3d'] });
	assert.deepEqual(ids('', { physics: ['heat', 'rf'], dim: ['3d'] }), d3.filter((x) => heat.includes(x) || rf.includes(x)));
	assert.ok(ids('nafems', { type: ['benchmark'] }).includes('nafems-t4'));
	const f = { ...none, physics: ['heat'], dim: ['3d'] }, n = F.filterCounts(all, '', f);
	for (const o of n.dim) assert.equal(o.n, ids('', { physics: ['heat'], dim: [o.id] }).length);
	for (const o of n.physics) assert.equal(o.n, ids('', { physics: [o.id], dim: ['3d'] }).length);
});

test('every value of a listed model has an option', () => {
	for (const d of F.FILTERS) for (const e of cat.LISTED_ENTRIES) for (const v of d.of(e)) assert.ok(d.options.some((o) => o.id === v), `${d.key}: ${v} (${e.id})`);
});

test('URL query: round trip, other parameters kept, unknown values dropped', () => {
	const f = { physics: ['heat', 'optics'], dim: ['3d'], type: ['measured'], result: [] };
	const p = F.toParams(' ring ', f, new URLSearchParams('keep=1&result=pass'));
	assert.equal(p.toString().replaceAll('%2C', ','), 'keep=1&q=ring&physics=heat,optics&dim=3d&type=measured');
	assert.deepEqual(F.fromParams(p), { query: 'ring', filters: f });
	assert.deepEqual(F.fromParams(new URLSearchParams('physics=nope,heat&dim=')).filters, { ...F.noFilters(), physics: ['heat'] });
	assert.equal(F.toParams('', F.noFilters(), new URLSearchParams('q=x&type=none')).toString(), '');
});
