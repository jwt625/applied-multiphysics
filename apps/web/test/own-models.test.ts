// SPDX-License-Identifier: GPL-3.0-or-later
// New models and how the visitor's models are kept (state/new-model.ts, state/own-models.ts, DevLog-089 s.8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOpLog, parseYaml, replayJSONL, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { notAModel } from '../src/lib/own/files.ts';
import { modelIdOf, newModelText, SPACES } from '../src/lib/state/new-model.ts';
import { LOG_MAX, OWN_PREFIX, OwnModels, OwnSaver, type Store } from '../src/lib/state/own-models.ts';

const reg = physicsRegistry();

/** localStorage with a size limit, that keeps what it has when a write does not fit (as the standard says) */
function memory(limit = Infinity): Store & { map: Map<string, string>; limit: number } {
	const map = new Map<string, string>();
	return {
		map, limit,
		get length() { return map.size; },
		key: (i) => [...map.keys()][i] ?? null,
		getItem: (k) => map.get(k) ?? null,
		removeItem: (k) => void map.delete(k),
		setItem(k, v) {
			let n = k.length + v.length;
			for (const [a, b] of map) if (a !== k) n += a.length + b.length;
			if (n > this.limit) throw Object.assign(new Error('exceeded the quota'), { name: 'QuotaExceededError' });
			map.set(k, v);
		}
	};
}
let clock = 0, ids = 0;
const tab = (store: Store | null, name = 'A') => new OwnModels(store, { tab: name, site: '9.9.9', now: () => `2026-12-27T00:00:${String(clock++).padStart(2, '0')}Z`, newId: () => `m${++ids}` });
const text = (title: string) => newModelText('2d', title);
const made = (o: OwnModels, t: string) => { const r = o.create({ text: text(t) }); assert.equal(r.state, 'copied'); return r as { id: string; rev: number }; };

test('a new model is valid, says only which space it is in, and lists nothing as given', () => {
	for (const s of SPACES) {
		const v = validateSpec(yaml(newModelText(s.id, 'Beam: "2" # x')), reg);
		assert.deepEqual(v.issues, [], s.id);
		assert.equal(v.spec!.title, 'Beam: "2" # x');
		assert.deepEqual([v.spec!.geometry.dim, v.spec!.geometry.axisym ?? false, v.spec!.geometry.features.length], [s.id === '3d' ? 3 : 2, s.id === '2d-axisym', 0]);
		assert.deepEqual(Object.keys(v.spec!).sort(), ['geometry', 'id', 'materials', 'physics', 'schema', 'title']);
	}
	assert.deepEqual(['Hot arm 2', '3D Beam!', '', '梁'].map(modelIdOf), ['hot-arm-2', 'd-beam', 'model', 'model']);
});

test('kept, listed newest first, opened again; Undo goes on after a reload', async () => {
	const store = memory(), a = tab(store), one = made(a, 'One');
	made(a, 'Two');
	const log = await createOpLog(text('One'), { registry: reg });
	await log.apply([{ op: 'add', path: '/params', value: { w: '2 mm' } }], { actor: 'user' });
	const r = a.save(one.id, one.rev, { text: log.text, log: log.toJSONL() });
	assert.deepEqual(r, { state: 'saved', rev: 2 });
	assert.deepEqual(tab(store, 'B').list().models.map((m) => [m.title, m.rev, m.space, m.unfiled]), [['One', 2, '2d', true], ['Two', 1, '2d', true]]);
	const back = a.open(one.id);
	assert.equal(back.state, 'ok');
	const again = await replayJSONL((back as { record: { log: string } }).record.log, { registry: reg });
	assert.ok(again.ok);
	await again.log!.undo({ actor: 'user' });
	assert.equal(again.log!.text, text('One'));
	a.filed(one.id, 2);
	assert.equal(a.list().models.find((m) => m.id === one.id)!.unfiled, false);
	a.save(one.id, 2, { text: log.text });
	assert.equal(a.list().models.find((m) => m.id === one.id)!.unfiled, true);
	a.remove(one.id);
	assert.deepEqual(a.open(one.id), { state: 'missing' });
});

test('storage full: first without the operations, then the last save stays, is said, and is tried again', () => {
	const store = memory(), a = tab(store), m = made(a, 'One');
	const other = made(a, 'Other');
	store.limit = [...store.map].reduce((n, [k, v]) => n + k.length + v.length, 0) + 200;
	assert.deepEqual(a.save(m.id, 1, { text: text('One a'), log: 'x'.repeat(1000) }), { state: 'saved', rev: 2, short: true });
	const long = `${text('One b')}# ${'x'.repeat(1000)}\n`;
	const states: string[] = [];
	const s = new OwnSaver(a, { id: m.id, rev: 2 }, () => ({ text: long }), (x) => states.push(x.state));
	s.changed();
	assert.equal(s.unsaved, true);
	assert.match((s.last as { reason: string }).reason, /full.*download/);
	assert.equal((a.open(m.id) as { record: { text: string } }).record.text, text('One a'));
	assert.equal(a.open(other.id).state, 'ok', 'no other model is removed for room');
	store.limit = Infinity;
	s.changed();
	assert.deepEqual([states, s.unsaved], [['full', 'saved'], false]);
	assert.equal((a.save(m.id, 3, { text: long, log: 'y'.repeat(LOG_MAX + 1) }) as { short?: boolean }).short, true);
});

test('storage blocked: said at the first save, nothing thrown', () => {
	assert.equal(tab(null).create({ text: text('One') }).state, 'blocked');
	assert.equal(tab(null).save('m', 1, { text: text('One') }).state, 'blocked');
	assert.deepEqual(tab(null).list(), { models: [], bad: [] });
	const throws = (): never => { throw new Error('denied'); };
	const no = { get length(): number { return throws(); }, key: throws, getItem: throws, setItem: throws, removeItem: throws } as Store;
	assert.equal(tab(no).create({ text: text('One') }).state, 'blocked');
	assert.deepEqual(tab(no).list(), { models: [], bad: [] });
	// takes the write and keeps nothing
	const sink = { ...memory(), length: 0, getItem: () => null, setItem: () => {} } as Store;
	assert.equal(tab(sink).create({ text: text('One') }).state, 'blocked');
});

test('two tabs on one model: neither overwrites the other; the later one goes on as a copy', () => {
	const store = memory(), a = tab(store, 'A'), b = tab(store, 'B'), m = made(a, 'One');
	let ta = text('One'), tb = text('One');
	const sa = new OwnSaver(a, m, () => ({ text: ta })), sb = new OwnSaver(b, m, () => ({ text: tb }));
	ta = text('From A'); sa.changed();
	assert.equal(sb.elsewhere(OWN_PREFIX + m.id), 'changed');
	assert.equal(sa.elsewhere(OWN_PREFIX + m.id), '');
	assert.equal(sb.elsewhere('other'), '');
	tb = text('From B'); sb.changed();
	assert.equal(sb.last.state, 'copied');
	assert.notEqual(sb.id, m.id);
	ta = text('From A 2'); sa.changed();
	tb = text('From B 2'); sb.changed();
	assert.deepEqual([sa.last.state, sb.last.state], ['saved', 'saved']);
	assert.deepEqual(a.list().models.map((x) => [x.title, !!x.copy]).sort(), [['From A 2', false], ['From B 2', true]]);
	// deleted in the other tab while it is edited here: kept under a new id
	b.remove(m.id);
	ta = text('From A 3'); sa.changed();
	assert.deepEqual([sa.last.state, a.list().models.length], ['copied', 2]);
});

test('a drag is written at intervals, and its last step when the page closes', async () => {
	const store = memory(), a = tab(store), m = made(a, 'One');
	let t = '', n = 0;
	const s = new OwnSaver(a, m, () => ({ text: t }), () => n++, 20);
	for (let i = 0; i < 50; i++) { t = text(`Step ${i}`); s.changed(true); }
	assert.deepEqual([n, s.unsaved], [0, true]);
	s.flush();
	assert.equal((a.open(m.id) as { record: { title: string } }).record.title, 'Step 49');
	t = text('Later'); s.changed(true);
	await new Promise((r) => setTimeout(r, 40));
	assert.deepEqual([n, s.unsaved], [2, false]);
	s.flush();
	assert.equal(n, 2, 'nothing new, nothing written');
});

test('a record of a newer site or a damaged one is left as it is, with the reason and its text', () => {
	const store = memory(), a = tab(store), m = made(a, 'One'), key = OWN_PREFIX + m.id, good = store.map.get(key)!;
	const cases: Array<[string, string, RegExp]> = [
		[good.replace('amp-own/1', 'amp-own/2'), 'newer', /newer version of the site \(9\.9\.9\)/],
		[good.replace('amp-spec/0', 'amp-spec/99'), 'newer', /^made with a newer version of the site; reload the page to get it, or save the model as a file$/],
		[good.slice(0, 40), 'damaged', /cannot be read/],
		[JSON.stringify({ schema: 'amp-own/1', rev: 1 }), 'damaged', /not complete/],
		[JSON.stringify({ ...JSON.parse(good), text: 'a: [1' }), 'damaged', /text of the model cannot be read/]
	];
	for (const [raw, state, why] of cases) {
		store.map.set(key, raw);
		const r = a.open(m.id) as { state: string; reason: string; raw: string };
		assert.equal(r.state, state);
		assert.match(r.reason, why);
		assert.ok(r.raw.length > 4);
		assert.equal(a.list().bad.length, 1);
		assert.equal(a.save(m.id, 1, { text: text('Mine') }).state, 'copied');
		assert.equal(store.map.get(key), raw, 'never written over');
	}
});

test('a model saved in the first form still opens', () => {
	const store = memory();
	// as written on 2026-12-27; this record stays as it is when the format changes
	store.map.set('amp-own:first', '{"schema":"amp-own/1","id":"first","title":"Plate","space":"2d","created":"2026-12-27T17:00:00Z","changed":"2026-12-27T17:05:00Z","rev":7,"tab":"t1","site":"0.2.7","text":"schema: amp-spec/0\\nid: plate\\ntitle: \\"Plate\\"\\ngeometry:\\n  dim: 2\\n  features: [{id: rect1, type: rect, settings: {size: [1 mm, 2 mm], center: [0 mm, 0 mm]}}]\\nmaterials: []\\nphysics: []\\n"}');
	const r = tab(store).open('first');
	assert.equal(r.state, 'ok');
	const t = (r as { record: { text: string } }).record.text;
	assert.deepEqual(validateSpec(yaml(t), reg).issues, []);
});

function yaml(t: string): unknown { return parseYaml(t).data; }

test('deleted or unreadable in another tab is not "changed", and what is open can be kept', () => {
	const store = memory(), a = tab(store, 'A'), b = tab(store, 'B'), m = made(a, 'One');
	const s = new OwnSaver(a, m, () => ({ text: text('One') }));
	assert.equal(s.elsewhere(), '');
	b.remove(m.id);
	assert.equal(s.elsewhere(OWN_PREFIX + m.id), 'deleted');
	assert.equal(s.elsewhere(null), 'deleted', 'the whole storage was cleared');
	assert.equal(s.keep().state, 'copied');
	assert.deepEqual([s.elsewhere(), a.list().models.map((x) => [x.title, !!x.copy])], ['', [['One', false]]]);
	store.setItem(OWN_PREFIX + s.id, '{"schema":"amp-own/1","te');
	assert.equal(s.elsewhere(), 'unreadable');
});

test('a save reads none of the other models again', () => {
	const store = memory(), a = tab(store), ids = Array.from({ length: 20 }, (_, i) => made(a, `M${i}`));
	const b = tab(store); b.list();
	assert.equal(b.reads, 20);
	const one = b.open(ids[3]!.id); assert.equal(one.state, 'ok');
	b.save(ids[3]!.id, 1, { text: text('Other') });
	assert.deepEqual([b.list().models.length, b.reads], [20, 20]);
	// what another tab wrote is read, and only that
	a.save(ids[5]!.id, 1, { text: text('From A') });
	assert.ok(b.list().models.some((x) => x.title === 'From A'));
	assert.equal(b.reads, 21);
	a.remove(ids[6]!.id);
	assert.equal(b.list().models.length, 19);
});

test('a file: why it cannot be opened, in plain words', () => {
	assert.equal(notAModel(newModelText('2d', 'One')), '');
	assert.equal(notAModel(newModelText('2d', 'One').replace('amp-spec/0', 'amp-spec/99')), 'made with a newer version of the site; reload the page to get it');
	for (const t of ['a: 1\n', 'schema: amp-eval/0\n', '- 1\n']) assert.equal(notAModel(t), 'this is not a model file of this site');
	assert.match(notAModel('schema: amp-spec/0\na: [1'), /^line \d+: /);
});
