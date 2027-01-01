// SPDX-License-Identifier: GPL-3.0-or-later
// Fields inside fields (schema/form.ts, workbench/FieldTree.svelte): entries of a list with regions, pairs, groups and
// complex numbers, forms of a value, values under names. The lines that the editors get, what an edit writes, and that
// the file reads the same after it and after Undo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOpLog, specJsonSchema, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { setOp } from '../src/lib/state/diff.ts';
import { isUnfinished } from '../src/lib/state/open-items.ts';
import { SchemaWalker, type Field } from '../src/lib/schema/form.ts';
import { nested, without } from '../src/lib/schema/nested.ts';

const reg = physicsRegistry(), w = new SchemaWalker(specJsonSchema(reg) as Record<string, unknown>);
const open = (id: string) => createOpLog(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), { registry: reg });
const at = (d: unknown, p: string) => p.split('/').slice(1).reduce<any>((x, k) => x?.[k], d);
const physics = (d: any, type: string) => d.physics.findIndex((p: any) => p.type === type);
const kinds = (fs: Field[]) => Object.fromEntries(fs.map((f) => [f.key, f.widget.kind]));
/** the field at a pointer, as the form of its entry makes it */
const field = (d: unknown, p: string): Field => { const up = p.slice(0, p.lastIndexOf('/')), key = p.slice(up.length + 1); return w.fields(d, up, at(d, up)).find((f) => f.key === key)!; };

test('entries of a list: each has the lines its schema asks for', async () => {
	const diode = (await open('devsim-diode-1d')).data, s = `/physics/${physics(diode, 'drift-diffusion') < 0 ? 0 : physics(diode, 'drift-diffusion')}/settings`;
	assert.equal(field(diode, `${s}/doping`).widget.kind, 'rows');
	const first = kinds(w.fields(diode, `${s}/doping/0`, at(diode, `${s}/doping/0`)));
	assert.equal(first.select, 'selection');
	assert.equal(first.type, 'enum');
	const levels = (await open('complex-potential-levels')).data, parts = `/physics/0/settings/parts`;
	assert.equal(kinds(w.fields(levels, `${parts}/0`, at(levels, `${parts}/0`))).select, 'selection');
	const ring = (await open('stretched-film-ring-in-tube')).data, c = `/physics/${(ring as any).physics.findIndex((p: any) => p.settings?.crystals)}/settings/crystals/0`;
	const axes = w.fields(ring, c, at(ring, c)).filter((f) => ['x', 'z'].includes(f.key));
	assert.deepEqual(axes.map((f) => [f.widget.kind, (f.widget as { n: number }).n, (f.widget as { numbers?: boolean }).numbers]), [['vector', 3, true], ['vector', 3, true]]);
});

test('no entry of a list and no form of a value is left without lines, in any model of the library', async () => {
	const { readdirSync } = await import('node:fs');
	const left = new Set<string>();
	for (const f of readdirSync(new URL('../../../sims', import.meta.url)).filter((x) => x.endsWith('.yaml'))) {
		const d = (await open(f.slice(0, -5))).data as any;
		const go = (x: Field): void => {
			if (x.widget.kind === 'rows') (x.value as unknown[] | undefined)?.forEach((e, i) => { assert.ok(e && typeof e === 'object' && !Array.isArray(e)); const fs = w.fields(d, `${x.pointer}/${i}`, e); for (const k of Object.keys(e)) if (!fs.some((y) => y.key === k)) left.add(`${x.pointer} ${k}`); fs.forEach(go); });
			if (x.widget.kind === 'either' && x.value !== undefined && w.which(x.widget.forms, x.value) < 0) left.add(`${f} ${x.pointer}`);
		};
		for (const [i, p] of d.physics.entries()) { w.fields(d, `/physics/${i}/settings`, p.settings ?? {}).forEach(go); (p.bcs ?? []).forEach((b: any, j: number) => w.fields(d, `/physics/${i}/bcs/${j}/settings`, b.settings ?? {}).forEach(go)); }
	}
	assert.deepEqual([...left], []);
});

test('a value typed in an entry is one operation: the file keeps the rest, and Undo brings its text back', async () => {
	const log = await open('stretched-film-ring-in-tube'), text = log.text, d = log.data as any, p = `/physics/${d.physics.findIndex((x: any) => x.settings?.crystals)}/settings/crystals`;
	await log.apply(setOp(log.data, `${p}/0/x`, [1, 1, 0]), { actor: 'user', reason: 'axes' });
	assert.deepEqual(at(log.data, `${p}/0/x`), [1, 1, 0]);
	assert.ok(validateSpec(log.data, reg).ok);
	await log.undo({ actor: 'user' });
	assert.equal(log.text, text);
});

test('what is added and not filled in yet is unfinished, not wrong', async () => {
	const d = structuredClone((await open('stretched-film-ring-in-tube')).data) as any, i = d.physics.findIndex((x: any) => x.settings?.crystals);
	const open1 = (entry: unknown) => { d.physics[i].settings.crystals = [entry]; return validateSpec(d, reg).issues.filter((x) => x.severity !== 'notice' && x.pointer.includes('crystals')); };
	for (const e of [{}, { material: '' }, { material: d.materials[0].id, x: [1, '', ''] }]) { const is = open1(e); assert.ok(is.length && is.every((x) => isUnfinished(x, d)), JSON.stringify(is)); }
	assert.ok(open1({ material: 'nothing' , x: [0, 0, 0] }).some((x) => !isUnfinished(x, d)));
});

test('a value in a group that is not there yet, and a group that loses its last value', () => {
	assert.deepEqual(nested({}, '/a/b', 1), { a: { b: 1 } });
	assert.deepEqual(nested({ kind: 'x', a: { c: 2 } }, '/a/b', 1), { kind: 'x', a: { c: 2, b: 1 } });
	assert.deepEqual(without({ a: { b: 1 }, c: 2 }, '/a/b'), { c: 2 });
	assert.deepEqual(without({ a: { b: 1, d: 3 } }, '/a/b'), { a: { d: 3 } });
	assert.deepEqual(without({ a: 1 }, '/x/y'), { a: 1 });
});
