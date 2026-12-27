// SPDX-License-Identifier: GPL-3.0-or-later
// Materials tab: tables and library entries -> pages, status, units, filters, downloads, attribution, and that nothing
// private or internal reaches the site. Invented values are in this file only; the last tests read materials/ itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseYaml } from '@amp/spec';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.(ts|js|mjs|json|svelte)$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { buildAtlas, shortCitation, statusOf, unitFactor } = await import('../src/lib/atlas/build.ts');
const { leaks, modelsByMaterial, privateIndex, readPublic, loadFrom } = await import('../src/lib/atlas/disk.server.ts');
const { LISTED_ENTRIES } = await import('../src/lib/library/catalog.ts');
const { facetCounts, facetsOf, fromQuery, matches, noFacets, sorted, toQuery } = await import('../src/lib/atlas/filter.ts');
const { CSV_COLUMNS, LICENCE, toCsv, toYaml } = await import('../src/lib/atlas/export.ts');
const { licenceUrl, parseLicences } = await import('../src/lib/atlas/licences.ts');
const { axesFor, commonOf, details, drawn, tipOf, valueText, wantsLog } = await import('../src/lib/atlas/view.ts');
const { labelOfValue, NO_RECORDS, parseRecords } = await import('../src/lib/atlas/records.ts');
const { clean } = await import('../src/lib/atlas/words.ts');
const { INTERNAL, internal, needles, scan } = await import('../scripts/private-check.ts');
const { parseCsv } = await import('../../../packages/materials/src/observations.ts');

const repo = resolve(import.meta.dirname, '../../..');
const HEAD = parseCsv(readFileSync(join(repo, 'materials/observations/silicon.csv'), 'utf8')).header;
const SRC = parseCsv(readFileSync(join(repo, 'materials/observations/silicon.sources.csv'), 'utf8')).header;
const csv = (head: readonly string[], rows: Array<Record<string, string>>) => [head.join(','), ...rows.map((r) => { for (const k of Object.keys(r)) assert.ok(head.includes(k), k); return head.map((h) => `"${r[h] ?? 'N/A'}"`).join(','); })].join('\n');
const base = { property: 'k', form: 'film', process: 'PECVD', basis: 'measured', read_status: 'primary_read', source_id: 'doe1999', unit: 'W/(m*K)' };
const tables = new Map([
	['testium.csv', csv(HEAD, [
		{ ...base, obs_id: 'testium--k--001', value: '1.5', T_K: '300', uncertainty: '10%', uncertainty_origin: 'stated', thickness_um: '0.5' },
		{ ...base, obs_id: 'testium--k--002', value: '0.02', unit: 'W/(cm*K)', T_K: '350', read_status: 'secondary' },
		{ ...base, obs_id: 'testium--k--003', curve: 'curves/testium--k--003.csv', basis: 'fitted', note: 'DUPLICATE: testium--k--001 is a point of it' },
	])],
	['curves/testium--k--003.csv', 'T_K,k\n300,1.4\n400,1.2\n'],
	['testium.sources.csv', csv(SRC, [
		{ source_id: 'doe1999', citation: 'J. Doe, A. Roe, Heat in testium, J. Test 1, 2 (1999)', doi_or_url: '10.1000/test', year: '1999', note: '' },
		{ source_id: 'acme', citation: 'Acme, Testium sheet', doi_or_url: 'https://example.org/t', note: 'values not published here (conductivity of the bulk)' },
	])],
]);
const small = buildAtlas({ library: new Map(), tables });
const { data: d, summary: m } = small.materials[0]!;

test('tables become rows with status, conditions and uncertainty; a source without values stays a pointer', () => {
	assert.deepEqual(small.problems, []);
	assert.deepEqual([m.values, m.points, m.sources, m.pointers], [3, 2, 1, 1]);
	assert.deepEqual(d.rows.map((r) => r.status), ['measured', 'quoted', 'calculated']);
	assert.deepEqual(d.rows.map((r) => r.id), ['1', '2', '3']);
	assert.deepEqual([d.rows[0]!.T, d.rows[0]!.thickness, d.rows[0]!.unc], [300, 0.5, { rel: 0.1 }]);
	assert.equal(d.sources[d.rows[0]!.source[0]!]!.url, 'https://doi.org/10.1000/test');
	assert.equal(d.pointers[0]!.note, 'conductivity of the bulk');
	assert.match(buildAtlas({ library: new Map(), tables: new Map([...tables].filter(([f]) => !f.startsWith('curves/'))) }).problems.join(), /curve file missing/);
});

test('values are shown in one unit, each row is a series of its own, bars follow the stated uncertainty', () => {
	const p = d.props[0]!, s = drawn(p, d.rows, 'T');
	assert.equal(valueText(p, d.rows[1]!), '2');
	assert.deepEqual(s.map((x) => x.y), [[1.5], [2], [1.4, 1.2]]);
	assert.deepEqual(s[0]!.err!(0)!.map((v) => Number(v.toFixed(9))), [1.35, 1.65]);
	assert.deepEqual(axesFor(p, d.rows), ['T']);
	assert.deepEqual(axesFor(p, d.rows.slice(0, 2)), []);
	assert.equal(wantsLog(s, 'x'), false);
	assert.equal(unitFactor('GPa', 'Pa'), 1e9);
	assert.equal(unitFactor('GPa', 'K'), null);
	const t = Object.fromEntries(details(d, p, d.rows[2]!));
	assert.equal(t.Remark, 'partly listed a second time on this page, as shorter curves or single values');
});

test('labels: second-hand and abstract-only values are quoted whatever their basis; simulation values follow their record', () => {
	assert.deepEqual(['measured', 'calculated', 'fitted', 'derived', 'handbook'].map((b) => statusOf(b, 'primary_read')), ['measured', 'calculated', 'calculated', 'calculated', 'quoted']);
	for (const b of ['measured', 'calculated', 'fitted', 'derived']) for (const r of ['secondary', 'primary_abstract', '']) assert.equal(statusOf(b, r), 'quoted');
	const r = parseRecords({ schema: 'amp-library-sources/0', entries: [{ material: 'a', property: 'k', status: 'quoted', note: 'recommended' }, { material: 'a', property: 'k', alternative: 'x', status: 'measured' }],
		sources: [{ used_in: ['a/doe', 'b/doe'], kind: 'original' }, { used_in: ['a/roe'], kind: 'compilation' }] });
	const of = (...a: [string, string, string, string, string[]]) => { const l = labelOfValue(r, ...a); return [l.status, l.unrecorded ?? false]; };
	assert.deepEqual(of('a', 'k', '', 'measured', ['doe']), ['quoted', false]);
	assert.deepEqual(of('a', 'k', 'x', 'measured', ['roe']), ['measured', false]);
	assert.deepEqual(of('b', 'E', '', 'measured', ['doe']), ['measured', false]);
	assert.deepEqual(of('a', 'E', '', 'measured', ['doe', 'roe']), ['quoted', false]);
	assert.deepEqual(of('b', 'E', '', 'measured', ['new']), ['quoted', true]);
	assert.deepEqual(labelOfValue(NO_RECORDS, 'a', 'k', '', 'measured', ['doe']), { status: 'quoted', note: '', unrecorded: true });
	assert.throws(() => parseRecords({ schema: 'amp-library-sources/0', entries: [{ material: 'a', property: 'k', status: 'good' }] }), /status good/);
});

test('short names of sources', () => {
	assert.equal(shortCitation('hall1967', 'J. J. Hall, Electronic effects, Phys. Rev. 161, 756 (1967)', '1967'), 'Hall 1967');
	assert.equal(shortCitation('malhaire_buckled2023', 'C. Malhaire et al., Stress using buckled membranes (2023)', '2023'), 'Malhaire 2023');
	assert.equal(shortCitation('buckled2023', 'C. Malhaire et al., Stress using buckled membranes (2023)', '2023'), 'Malhaire 2023');
	assert.equal(shortCitation('x', 'Krayden (distributor; former page), sheet', ''), 'Krayden, undated');
	assert.equal(shortCitation('x', 'Measuring the permittivity of fused silica, Appl. Phys. Lett. (2024)', '2024'), 'Appl. Phys. Lett. 2024');
	assert.equal(shortCitation('x', 'R. J. Doe, Films', '', 'https://doi.org/10.48550/arXiv.2010.02526'), 'Doe 2020');
	assert.equal(shortCitation('vm', 'Ansys Manual, Release 2025 R1, VM175 (cites Boucher, IEEE (1981))', '1981'), 'Ansys Manual 2025');
});

test('search and filters: every word, any choice within a filter, all filters together, and the URL holds them', () => {
	const none = { query: '', group: '', facets: noFacets() };
	const f = (x: object, facets: object = {}) => matches(m, { ...none, ...x, facets: { ...noFacets(), ...facets } });
	assert.ok(f({}) && f({ query: 'testium conductivity' }) && f({}, { process: ['pecvd', 'crystal'] }) && f({ group: 'other' }));
	assert.ok(!f({ query: 'testium density' }) && !f({}, { process: ['crystal'] }) && !f({}, { process: ['pecvd'], property: ['density'] }) && !f({ group: 'metals' }));
	const other = { ...m, name: 'A', values: 1, group: 'Metals', kinds: ['crystal'] }, list = [m, other], defs = facetsOf(list);
	assert.deepEqual(sorted(list, 'values', true).map((x) => x.values), [3, 1]);
	assert.deepEqual(defs.map((d) => d.options.map((o) => o.label)), [['crystal', 'PECVD'], ['Thermal conductivity']]);
	// a filter counts what the other choices leave, not its own
	const g = { ...none, facets: { process: ['crystal'], property: [] } };
	assert.deepEqual(facetCounts(list, defs, g).process.map((o) => o.n), [1, 1]);
	assert.deepEqual(facetCounts(list, defs, g).property.map((o) => o.n), [1]);
	const full = { query: 'a b', group: 'metals', facets: { process: ['crystal', 'pecvd'], property: ['thermal-conductivity'] } };
	assert.equal(toQuery(full), '?q=a+b&group=metals&process=crystal,pecvd&property=thermal-conductivity');
	assert.deepEqual(fromQuery(new URLSearchParams(toQuery(full)), list, defs), full);
	assert.deepEqual(fromQuery(new URLSearchParams('group=x&process=y,pecvd'), list, defs), { ...none, facets: { process: ['pecvd'], property: [] } });
	assert.equal(toQuery(none), '');
});

test('downloads: one CSV line per number, stored units, YAML that parses, sources and licences in both', () => {
	const lines = toCsv(d).split('\n').filter((l) => l && !l.startsWith('#')), t = parseCsv(lines.join('\n'));
	assert.deepEqual(t.header, [...CSV_COLUMNS]);
	assert.equal(t.rows.length, 4);
	const col = (k: (typeof CSV_COLUMNS)[number]) => t.rows.map((r) => r.cells[CSV_COLUMNS.indexOf(k)]);
	assert.deepEqual(col('nr'), ['1', '2', '3', '3']);
	assert.deepEqual(col('value'), ['1.5', '0.02', '1.4', '1.2']);
	assert.deepEqual(col('unit')[1], 'W/(cm*K)');
	assert.deepEqual(col('T_K'), ['300', '350', '300', '400']);
	assert.ok(col('note')[2] && !col('note')[3]);
	assert.match(toCsv(d), /# source s\d+: J\. Doe.*10\.1000\/test.*licence: not stated/);
	assert.match(toCsv(d), /# values not published here/);
	assert.match(toCsv(d), /converted to common units/);
	const cc = { ...d, sources: { ...d.sources, [d.rows[0]!.source[0]!]: { ...d.sources[d.rows[0]!.source[0]!]!, licence: 'CC BY 4.0' } } };
	for (const t of [toCsv(cc), toYaml(cc)]) assert.match(t, /https:\/\/creativecommons\.org\/licenses\/by\/4\.0\//);
	assert.deepEqual(['CC BY-NC-ND 4.0', 'CC BY', 'database: CC0 1.0', 'all rights reserved'].map(licenceUrl), ['https://creativecommons.org/licenses/by-nc-nd/4.0/', 'https://creativecommons.org/licenses/', 'https://creativecommons.org/publicdomain/zero/1.0/', undefined]);
	const y = parseYaml(toYaml(d)).data as { values: Array<{ curve?: { xs: number[] }; value?: number }>; sources: object; not_published_here: object[] };
	assert.deepEqual(y.values.map((v) => v.value ?? v.curve!.xs), [1.5, 0.02, [300, 400]]);
	assert.deepEqual([Object.keys(y.sources).length, y.not_published_here.length], [1, 1]);
});

test('CC0 covers our compilation only: said in both downloads, the sources page text and the legal text; no source under other terms is marked CC0', () => {
	assert.match(LICENCE, /CC0 1\.0 .*does not cover the rights of the original sources/);
	const head = toCsv(d).split('\n').slice(0, 4);
	assert.ok(head.includes(`# ${LICENCE}`));
	assert.equal((parseYaml(toYaml(d)).data as { licence: string }).licence, LICENCE);
	assert.match(readFileSync(join(repo, 'materials/LICENSE'), 'utf8'), /^Creative Commons Legal Code\s+CC0 1\.0 Universal/);
	const md = readFileSync(join(repo, 'materials/observations/LICENSES.md'), 'utf8'), l = parseLicences(md, () => undefined);
	assert.ok(l.intro.some((p) => /released under CC0 1\.0/.test(p) && /terms of each source .* still apply/.test(p)));
	// a source is CC0 only for numbers taken from the refractiveindex.info database
	const own = (t: string) => /CC0/.test(t) && (/\bCC BY\b|all rights reserved/i.test(t) || !/refractiveindex\.info|database/.test(t));
	const stated = [...readPublic(repo).tables].filter(([f]) => f.endsWith('.sources.csv')).flatMap(([f, t]) => { const p = parseCsv(t), i = p.header.indexOf('licence'); assert.ok(i >= 0, f); return p.rows.map((r) => r.cells[i]!); });
	assert.deepEqual([...stated, ...l.sections.flatMap((s) => s.rows.map((r) => r.licence)), ...loadFrom(repo).materials.flatMap((m) => Object.values(m.data.sources).map((s) => s.licence))].filter((t) => own(t ?? '')), []);
	assert.deepEqual(l.sections.filter((s) => /CC BY|government|Other/.test(s.title)).flatMap((s) => s.rows.filter((r) => /CC0/.test(r.licence)).map((r) => r.source)), []);
});

test('attribution file is read; remarks lose file and row names', () => {
	const l = parseLicences('# T\n\nintro `a`\n\n| Group | Rows |\n|---|---|\n| [CC BY](#cc-by) | 2 |\n\n## CC BY\n\n| Source | Link | Tables | Rows | Licence |\n|---|---|---|---|---|\n| Doe | https://doi.org/10.1000/test | `x`, `y` | 2 | CC BY 4.0 |\n', (t) => ({ x: 'p', '`x`': 'p' })[t]);
	assert.deepEqual([l.title, l.groups.length, l.sections[0]!.id], ['T', 2, 'cc-by']);
	assert.deepEqual([l.sections[0]!.rows[0]!.source, l.sections[0]!.rows[0]!.rows], ['Doe', '2']);
	assert.equal(clean('DUPLICATE: default of materials/litao3.yaml; ok'), 'same data as the value used in simulations; ok');
	assert.equal(clean('Steel. The Kirsch hero (sims/kirsch-plate.yaml) does not depend on these.'), 'Steel.');
});

test('private values stop the build: ids, curves, links out of the folder, and a finished site that holds one', () => {
	const t = mkdtempSync(join(tmpdir(), 'amp-atlas-'));
	for (const x of ['materials/observations', 'materials-private/curves', 'site']) mkdirSync(join(t, x), { recursive: true });
	writeFileSync(join(t, 'materials-private/testium.csv'), csv(HEAD, [{ ...base, obs_id: 'testium--k--001', value: '1.5' }]));
	writeFileSync(join(t, 'materials-private/curves/testium--k--009.csv'), 'T_K,k\n1,11.5\n2,12.5\n3,13.5\n4,14.5\n');
	assert.deepEqual(leaks(tables, privateIndex(t)), ['testium--k--001']);
	assert.deepEqual(leaks(new Map([['curves/testium--k--009.csv', '']]), privateIndex(t)), ['curves/testium--k--009.csv']);
	// a pointer row without a value is allowed
	assert.deepEqual(leaks(new Map([['testium.csv', csv(HEAD, [{ ...base, obs_id: 'testium--k--001' }])]]), privateIndex(t)), []);
	for (const [f, v] of tables) if (!f.includes('/')) writeFileSync(join(t, 'materials/observations', f), v);
	assert.throws(() => loadFrom(t), /private material values/);
	symlinkSync(join(t, 'materials-private/testium.csv'), join(t, 'materials/observations/linked.csv'));
	assert.throws(() => readPublic(t), /not a public materials file/);

	const words = needles(t), put = (s: string) => { writeFileSync(join(t, 'site/a.json'), s); return scan(join(t, 'site'), words).map((h) => h.text); };
	assert.deepEqual(put('{"id":"testium--k--0012","y":[1,2]}'), []);
	assert.deepEqual(put('testium--k--0012 testium--k--001"'), ['testium--k--001']);
	assert.deepEqual(put('{"y":[11.5,12.5,13.5,14.5,1]}'), ['11.5,12.5,13.5,14.5']);
	assert.deepEqual(put('see materials-private/x'), ['materials-private']);
	mkdirSync(join(t, 'site/data/materials'), { recursive: true });
	const page = (s: string) => { writeFileSync(join(t, 'site/data/materials/x.csv'), s); return internal(join(t, 'site')).length; };
	assert.deepEqual(['with n_i--001', 'Decided on 2026-12-26: yes', 'x--k--001', 'a value; k = 2'].map(page), [1, 1, 1, 0]);
});

const atlas = loadFrom(repo);
test('the shipped materials: every table read, units shown, plain words, only models of the library', () => {
	assert.deepEqual(atlas.problems, []);
	assert.ok(atlas.materials.length >= 40);
	const ids = new Set(LISTED_ENTRIES.map((e) => e.id));
	for (const l of modelsByMaterial(repo).values()) for (const x of l) assert.ok(ids.has(x.id));
	const inner = /this file|\bleaf\b|\bleaves\b|\bRF-\d|sha256|materials\/[\w-]+\.yaml/;
	const rows = atlas.materials.flatMap(({ data }) => data.rows);
	const stored = [...readPublic(repo).tables].filter(([f]) => /^[^/]+\.csv$/.test(f) && !f.endsWith('.sources.csv')).reduce((n, [, t]) => n + parseCsv(t).rows.length, 0);
	assert.equal(rows.filter((r) => !r.lib).length, stored);
	for (const { summary: s, data } of atlas.materials) {
		for (const x of Object.values(data.sources)) assert.match(x.short, / \d{4}[a-z]?$|, undated[a-z]?$|^DOI 10\./, `${s.id}: ${x.short}`);
		const text = [s.name, s.about, ...s.models.map((x) => x.title), ...data.missing.map((x) => x.why), ...data.pointers.map((x) => x.note), ...data.sets.flatMap((x) => [x.title, x.formula]), ...data.props.map((p) => p.name),
			...data.rows.flatMap((r) => [r.process, r.form, r.comp, r.conditions, r.method, r.locator, r.note, r.uncNote]), ...Object.values(data.sources).flatMap((x) => [x.short, x.citation, x.licence])];
		for (const t of text) { assert.doesNotMatch(t ?? '', inner, s.id); assert.doesNotMatch(t ?? '', INTERNAL, s.id); }
		for (const t of [toCsv(data), toYaml(data), JSON.stringify(data)]) assert.equal(INTERNAL.exec(t)?.[0], undefined, s.id);
	}
});

test('tooltips of every plot: at most five short lines, nothing that is the same at every point, all of it also in the row', () => {
	let plots = 0, points = 0;
	for (const { summary: m, data } of atlas.materials) for (const p of data.props) {
		const rows = data.rows.filter((r) => r.prop === p.id), comps = [...new Set(rows.map((r) => r.comp))];
		for (const pick of comps.length > 1 ? [null, ...comps] : [null]) {
			const mine = pick === null ? rows : rows.filter((r) => r.comp === pick);
			for (const axis of axesFor(p, mine)) {
				const series = drawn(p, mine, axis), common = commonOf(data, series, axis), name = `${m.id} ${p.id} ${axis}`;
				plots++;
				const seen = new Map<string, number>(), all: string[][] = [];
				for (const s of series) for (const i of s.constant ? [-1] : s.x.keys()) {
					const t = tipOf(data, p, s, i < 0 ? null : [s.x[i]!, s.y[i]!], axis, common), text = [...t.lines.map(([k, v]) => `${k} ${v}`), ...(t.source ? [t.source] : [])];
					points++;
					assert.ok(t.lines.length + (t.source || t.used ? 1 : 0) <= 5, `${name}: ${text.join(' / ')}`);
					assert.ok(t.lines.every(([k, v]) => k && v && v.length <= 40) && t.source.length <= 40, `${name}: ${text.join(' / ')}`);
					assert.doesNotMatch(text.join(' '), /undefined|NaN|\bum\b/, name);
					if (!s.constant) { all.push(text.slice(2)); for (const x of new Set(text.slice(2))) seen.set(x, (seen.get(x) ?? 0) + 1); }
					// the conditions and the source are in the details of the row
					if (i > 0) continue;
					const more = details(data, p, s.row).map(([, v]) => v).join(' | ');
					for (const k of ['T', 'wavelength', 'frequency'] as const) { const v = t.lines.slice(2).find(([n]) => n === { T: 'T', wavelength: 'λ', frequency: 'f' }[k])?.[1]; if (v) assert.ok(more.includes(v.split(', ')[0]!), `${name}: ${v}`); }
					assert.ok(!s.row.comp || more.includes(s.row.comp));
					assert.ok(s.row.source.every((q) => more.includes(data.sources[q]!.citation)), name);
				}
				if (all.length > 1) for (const [x, n] of seen) assert.ok(n < all.length, `${name}: "${x}" at every point`);
			}
		}
	}
	assert.ok(plots > 150 && points > 50_000, `${plots} plots, ${points} points`);
});

test('silicon: the simulation curve carries the label of its source in the table, and says what is converted from air', () => {
	const { data: si } = atlas.materials.find((m) => m.summary.id === 'silicon')!, short = (r: { source: string[] }) => r.source.map((s) => si.sources[s]!.short).join();
	const k = si.rows.filter((r) => r.prop === 'k' && short(r) === 'Glassbrenner 1964');
	assert.ok(k.length > 1 && k.some((r) => r.lib === 'default'));
	assert.deepEqual([...new Set(k.map((r) => r.status))], ['measured']);
	const notes = (prop: string, lib: string) => si.rows.filter((r) => r.prop === prop && r.lib === lib).map((r) => r.note ?? '');
	assert.ok(notes('n', 'alternative').every((x) => /converts wavelength and index from air to vacuum/.test(x)));
	assert.ok(notes('n', 'default').every((x) => !/from air/.test(x)));                                               // Frey 2006 measured in vacuum
	// every simulation value has a record of how its source was read
	assert.deepEqual(atlas.materials.flatMap(({ summary, data }) => data.rows.filter((r) => r.unrecorded).map((r) => `${summary.id} ${r.prop}`)), []);
	// never "measured" for a simulation value when the tables call the same source quoted for the property
	for (const { summary, data } of atlas.materials) for (const r of data.rows.filter((x) => x.lib && x.status === 'measured')) {
		const same = data.rows.filter((x) => !x.lib && x.prop === r.prop && x.source.some((s) => r.source.some((q) => data.sources[q]!.short === data.sources[s]!.short)));
		assert.ok(!same.length || same.some((x) => x.status !== 'quoted'), `${summary.id} ${r.prop} ${data.sources[r.source[0]!]!.short}`);
	}
});
