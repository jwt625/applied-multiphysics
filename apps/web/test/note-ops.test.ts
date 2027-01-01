// SPDX-License-Identifier: GPL-3.0-or-later
// Sources, assumptions and open points (state/note-ops.ts, state/notes.ts, DevLog-099): a model that is opened and not
// edited keeps its text, every change is one entry of the operation log, and Undo gives the text back byte for byte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createOpLog, parseYaml, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { applyTreeOp, modelAddMenu, treeOpPatch, type EditHost, type TreeOp } from '../src/lib/state/edit-ops.ts';
import { noteFields, noteTarget, NOTE_BLOCKS, sourcePointer, sourcesOf, today, type NoteBlock } from '../src/lib/state/note-ops.ts';
import { leadTo, linkPieces, originWord, placeName, placeOf, placesOf } from '../src/lib/state/notes.ts';
import { paramOrigin } from '../src/lib/state/origins.ts';

const dir = new URL('../../../sims/', import.meta.url);
const sim = (id: string) => readFileSync(new URL(`${id}.yaml`, dir), 'utf8');
const reg = physicsRegistry();
const validate = (d: unknown) => validateSpec(d, reg).issues;
type D = Record<string, any>;
const EMPTY = 'schema: amp-spec/0\nid: m\ntitle: M\nparams:\n  a: 5 mm\n  b: 2 mm\ngeometry:\n  dim: 2\n  features: []\n';

async function open(text: string) {
	const log = await createOpLog(text, { registry: reg });
	const h: EditHost = { get data() { return log.data; }, apply: (p, reason) => log.apply(p, { actor: 'user', reason }) };
	/** one operation: one entry of the log, Undo gives the text back, Redo the data; lines that differ afterwards */
	const once = async (op: TreeOp) => {
		const before = log.text, n = log.ops.length, r = await applyTreeOp(h, op, { reg, validate });
		assert.ok(r.ok, JSON.stringify(r));
		assert.equal(log.ops.length, n + 1);
		const after = log.data, text = log.text;
		await log.undo({ actor: 'user' });
		assert.equal(log.text, before, `undo of ${JSON.stringify(op)}`);
		await log.redo({ actor: 'user' });
		assert.deepEqual(log.data, after);
		const was = new Set(before.split('\n')), now = new Set(text.split('\n'));
		return { ...r, d: after as D, reason: log.ops[n]!.reason, lines: [[...was].filter((l) => !now.has(l)).length, [...now].filter((l) => !was.has(l)).length] };
	};
	const no = (op: TreeOp, why: RegExp) => { const r = treeOpPatch(log.data, op, { reg, validate }); assert.equal(r.ok, false, JSON.stringify(op)); assert.match((r as { reason: string }).reason, why); };
	return { log, once, no, get d() { return log.data as D; } };
}

test('every model of the library: nothing is rewritten by reading, and every entry fits its form', async () => {
	let entries = 0;
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const text = readFileSync(new URL(f, dir), 'utf8'), log = await createOpLog(text, { registry: reg }), d = log.data as D;
		const all: Array<[NoteBlock, string]> = [...Object.keys(sourcesOf(d)).map((k): [NoteBlock, string] => ['provenance', sourcePointer(k)]), ...(['assumptions', 'missing'] as const).flatMap((b) => ((d[b] ?? []) as unknown[]).map((_, i): [NoteBlock, string] => [b, `/${b}/${i}`]))];
		for (const [block, at] of all) {
			const t = noteTarget(d, at);
			assert.ok(t, `${f} ${at}`);
			// what the form shows, given back unchanged, is no edit
			const r = treeOpPatch(d, { op: 'set', pointer: at, settings: noteFields(block, t.value) }, { reg });
			assert.ok(!r.ok && r.reason === 'nothing changes', `${f} ${at}: ${JSON.stringify(r)}`);
			if (block === 'provenance') { assert.ok(placeOf(d, t.key).ok, `${f} ${t.key}`); assert.match(originWord((t.value as D).basis), /^[A-Z][a-z]/, f); }
			entries++;
		}
		assert.equal(log.text, text, f);
		assert.equal(log.ops.length, 0);
	}
	assert.ok(entries > 4000, String(entries));
});

test('sources: add, change, give to another value, copy, delete', async () => {
	const m = await open(EMPTY);
	m.no({ op: 'add', parent: '/provenance', type: 'source' }, /needs the value it belongs to/);
	m.no({ op: 'add', parent: '/provenance', type: 'source', id: 'params.zz', settings: { basis: 'user' } }, /names nothing/);
	m.no({ op: 'add', parent: '/provenance', type: 'source', id: 'params.a' }, /needs the kind of origin/);
	m.no({ op: 'add', parent: '/provenance', type: 'source', id: 'params.a', settings: { basis: 'guess' } }, /source basis/);
	const a = await m.once({ op: 'add', parent: '/provenance', type: 'source', id: 'params.a', settings: { basis: 'paper' } });
	assert.deepEqual(a.d.provenance, { values: { 'params.a': { basis: 'paper', date: today() } } }, 'no source is made up');
	assert.equal(a.reason, 'add source of params.a');
	m.no({ op: 'add', parent: '/provenance', type: 'source', id: 'params.a', settings: { basis: 'user' } }, /has a source already/);
	const at = sourcePointer('params.a');
	await m.once({ op: 'set', pointer: at, settings: { source: 'Doe, doi 10.1000/xyz', date: '2026-01-02' } });
	const n = await m.once({ op: 'set', pointer: at, settings: { note: 'as printed' } });
	assert.deepEqual(n.d.provenance.values['params.a'], { basis: 'paper', date: '2026-01-02', source: 'Doe, doi 10.1000/xyz', note: 'as printed' }, 'a note does not change the date of the origin');
	const g = await m.once({ op: 'set', pointer: at, settings: { note: '' } });
	assert.equal('note' in g.d.provenance.values['params.a'], false);
	m.no({ op: 'set', pointer: at, settings: { basis: '' } }, /delete the entry instead/);
	m.no({ op: 'set', pointer: at, settings: { date: '1 May' } }, /source date/);
	m.no({ op: 'set', pointer: at, settings: { page: '3' } }, /source/);
	m.no({ op: 'duplicate', pointer: at }, /needs the value/);
	const c = await m.once({ op: 'duplicate', pointer: at, id: 'params.b' });
	assert.deepEqual(c.d.provenance.values['params.b'], c.d.provenance.values['params.a']);
	m.no({ op: 'rename', pointer: at, id: 'params.b' }, /already/);
	const r = await m.once({ op: 'rename', pointer: at, id: 'params' });
	assert.deepEqual(Object.keys(r.d.provenance.values).sort(), ['params', 'params.b']);
	m.no({ op: 'move', pointer: sourcePointer('params'), by: 1 }, /no order/);
	await m.once({ op: 'delete', pointer: sourcePointer('params') });
	const e = await m.once({ op: 'delete', pointer: sourcePointer('params.b') });
	assert.equal('provenance' in e.d, false);
	assert.equal(m.log.text, EMPTY, 'the file is the one before the first source');
	assert.deepEqual(validate(e.d), []);
});

test('assumptions and open points: add, change, copy, move, delete', async () => {
	const m = await open(EMPTY);
	for (const [block, type, text] of [['assumptions', 'assumption', 'text'], ['missing', 'open-point', 'what']] as const) {
		m.no({ op: 'add', parent: `/${block}`, type }, /needs its text/);
		const a = await m.once({ op: 'add', parent: `/${block}`, type, settings: { [text]: 'one: first' } });
		assert.deepEqual([a.d[block], a.pointer], [[{ [text]: 'one: first' }], `/${block}/0`]);
		await m.once({ op: 'add', parent: `/${block}`, type, settings: { [text]: 'two' } });
		const s = await m.once({ op: 'set', pointer: `/${block}/1`, settings: { [text]: 'two, longer' } });
		assert.equal(s.d[block][1][text], 'two, longer');
		m.no({ op: 'set', pointer: `/${block}/1`, settings: { [text]: ' ' } }, /delete the entry instead/);
		m.no({ op: 'set', pointer: `/${block}/7`, settings: { [text]: 'x' } }, /no entry/);
		const c = await m.once({ op: 'duplicate', pointer: `/${block}/0` });
		assert.deepEqual(c.d[block].map((x: D) => x[text]), ['one: first', 'one: first', 'two, longer']);
		const v = await m.once({ op: 'move', pointer: `/${block}/2`, by: -1 });
		assert.deepEqual(v.d[block].map((x: D) => x[text]), ['one: first', 'two, longer', 'one: first']);
		m.no({ op: 'move', pointer: `/${block}/2`, by: 1 }, /already last/);
		for (const left of [2, 1, 0]) assert.equal((await m.once({ op: 'delete', pointer: `/${block}/0` })).d[block].length, left);
	}
	await m.once({ op: 'add', parent: '/assumptions', type: 'assumption', settings: { text: 'flat' } });
	const p = await m.once({ op: 'set', pointer: '/assumptions/0', settings: { paths: ['params.a', 'geometry'] } });
	assert.deepEqual(p.d.assumptions, [{ text: 'flat', paths: ['params.a', 'geometry'] }]);
	m.no({ op: 'set', pointer: '/assumptions/0', settings: { paths: ['params.zz'] } }, /names nothing/);
	assert.deepEqual((await m.once({ op: 'set', pointer: '/assumptions/0', settings: { paths: [] } })).d.assumptions, [{ text: 'flat' }]);
	await m.once({ op: 'add', parent: '/missing', type: 'open-point', settings: { what: 'N/A', needed_for: ['solution'] } });
	assert.deepEqual((await m.once({ op: 'set', pointer: '/missing/0', settings: { path: 'params.b', needed_for: [] } })).d.missing, [{ what: 'N/A', path: 'params.b' }]);
	m.no({ op: 'set', pointer: '/missing/0', settings: { needed_for: ['lunch'] } }, /open point needed_for/);
	m.no({ op: 'rename', pointer: '/missing/0', id: 'x' }, /has no name/);
	m.no({ op: 'set', pointer: '/params/a', settings: { value: 1 } }, /source, an assumption or an open point/);
	assert.deepEqual(validate(m.d), []);
});

test('in files of the library a change touches its own line, and a plain text stays one', async () => {
	const c = await open(sim('chip-warpage-2d')), at = sourcePointer('params.W_sub');
	assert.deepEqual((await c.once({ op: 'set', pointer: at, settings: { locator: 'p.2', date: '2026-11-07' } })).lines, [1, 1]);
	assert.deepEqual((await c.once({ op: 'delete', pointer: at })).lines, [1, 0]);
	const key = Object.keys(c.d.params).find((k) => !paramOrigin(c.d, k)) ?? 'W_sub';
	assert.deepEqual((await c.once({ op: 'add', parent: '/provenance', type: 'source', id: `params.${key}`, settings: { basis: 'user', date: '2026-12-31' } })).lines, [0, 1]);
	const t = await open(sim('devsim-diode-1d')), i = t.d.assumptions.findIndex((x: unknown) => typeof x === 'string');
	assert.ok(i >= 0);
	const r = await t.once({ op: 'set', pointer: `/assumptions/${i}`, settings: { text: 'other words' } });
	assert.deepEqual([r.d.assumptions[i], r.lines], ['other words', [1, 1]]);
	assert.deepEqual((await t.once({ op: 'set', pointer: `/assumptions/${i}`, settings: { paths: ['geometry'] } })).d.assumptions[i], { text: 'other words', paths: ['geometry'] });
});

test('a parameter that gets another name keeps its source, its assumptions and its open points', async () => {
	const m = await open(EMPTY), paper = { basis: 'paper', source: 'p. 3', date: '2026-01-02' };
	await m.once({ op: 'add', parent: '/provenance', type: 'source', id: 'params.a', settings: paper });
	await m.once({ op: 'add', parent: '/assumptions', type: 'assumption', settings: { text: 'x', paths: ['params.a'] } });
	await m.once({ op: 'add', parent: '/missing', type: 'open-point', settings: { what: 'x', path: 'params.a' } });
	const r = await m.once({ op: 'rename', pointer: '/params/a', id: 'width' });
	assert.deepEqual([r.d.provenance.values, r.d.assumptions[0].paths, r.d.missing[0].path], [{ 'params.width': paper }, ['params.width'], 'params.width']);
});

test('places have plain names and lead to their entry; only web addresses and DOIs become links', () => {
	const d = parseYaml(sim('chip-warpage-2d')).data as D, name = (p: string) => placeName(placeOf(d, p));
	assert.equal(name('params.W_sub'), 'W_sub');
	assert.equal(name('geometry'), 'all of geometry');
	assert.equal(name('materials.core.override.E'), 'Materials, core: E');
	assert.equal(name('materials.core.override'), 'Materials, core: own values');
	assert.equal(placeOf(d, 'params.gone').ok, false);
	const many = { geometry: { dim: 3, features: [{ id: 'chip', type: 'extrude', settings: { layers: [{ id: 'film', thickness: '1 um' }] } }] }, physics: [{ id: 'em', type: 'emw', select: ['dom:a'], bcs: [{ id: 'w', type: 'pec', select: ['bnd:a'] }] }], mesh: { size: { hmax: '1 mm' }, refine: [{ select: ['dom:a'], h: '2 um' }] }, results: { datasets: [{ id: 'pts', type: 'cutpoint', points: [[0, 0], [1, 2]] }], plots: [] } };
	const said = new Map(placesOf(many).map((p) => [p.path, placeName(p)]));
	for (const [path, text] of [['geometry.features', 'Geometry, all shapes'], ['geometry.features.chip.settings.layers.film.thickness', 'Geometry, chip, film: thickness'], ['physics.em.bcs', 'Physics, em: all conditions'], ['physics.em.bcs.w.select', 'Physics, em, w: selection'], ['mesh.refine.0.h', 'Mesh, refine 1 h'], ['results.datasets.pts.points.1', 'Results, pts: points 2'], ['results.plots', 'Results, all plots']] as const) assert.equal(said.get(path), text);
	assert.equal(new Set(said.values()).size, said.size, 'no two places read the same');
	const i = d.materials.findIndex((x: D) => x.id === 'core');
	assert.deepEqual(leadTo(d, 'materials.core.override.E'), { pointer: `/materials/${i}`, key: 'prop:E' });
	assert.deepEqual(leadTo(d, 'params.W_sub'), { pointer: '/params/W_sub' });
	const all = placesOf(d);
	assert.ok(all.length > 50 && all.every((p) => p.ok));
	assert.equal(new Set(all.map((p) => p.path)).size, all.length);
	const links = (t: string) => { const L = linkPieces(t); assert.equal(L.map((p) => p.text).join(''), t); return L.flatMap((p) => p.href ?? []); };
	assert.deepEqual(links('Doe (doi:10.1109/ECTC.2011.5898527), p. 2'), ['https://doi.org/10.1109/ECTC.2011.5898527']);
	assert.deepEqual(links('10.1016/0022-3697(75)90012-5.'), ['https://doi.org/10.1016/0022-3697(75)90012-5']);
	assert.deepEqual(links('see https://doi.org/10.1000/a and http://example.org/x_(y).'), ['https://doi.org/10.1000/a', 'http://example.org/x_(y)']);
	// half of a surrogate pair, as a cut text leaves it
	assert.deepEqual(links('10.1000/a\ud800b and 10.1000/c'), ['https://doi.org/10.1000/c']);
	for (const t of ['javascript:alert(1)', 'ftp://example.org/a', 'data:text/html,x', 'file:///etc/passwd', 'javascript://10', 'page 10.2', '']) assert.deepEqual(links(t), [], t);
});

test('the menus of the agent name the type of each block', () => {
	for (const [block, b] of Object.entries(NOTE_BLOCKS)) assert.deepEqual(modelAddMenu(parseYaml(EMPTY).data, reg, `/${block}`).map((e) => e.type), [b.type]);
});
