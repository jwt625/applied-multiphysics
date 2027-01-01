// SPDX-License-Identifier: GPL-3.0-or-later
// A material value that depends on direction (state/tensor-value.ts): symmetry, components and unit, as typed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { applyPatch, createOpLog, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { setOwnValue } from '../src/lib/state/material-ops.ts';
import { isUnfinished } from '../src/lib/state/open-items.ts';
import { leftOut, inBaseUnit, inForm, isTensor, withComponent, withUnit } from '../src/lib/state/tensor-value.ts';

const reg = physicsRegistry(), names = (p: string, s: string) => reg.get('property', p)!.tensor![s]!;
const file = (f: string) => readFileSync(new URL(`../../../sims/${f}`, import.meta.url), 'utf8');

test('every tensor of the models, typed component by component, is the one of the file', async () => {
	let n = 0;
	for (const f of readdirSync(new URL('../../../sims', import.meta.url)).filter((x) => x.endsWith('.yaml'))) {
		const text = file(f);
		if (!text.includes('symmetry:')) continue;
		const d = (await createOpLog(text, { registry: reg })).data as any;
		for (const m of d.materials) for (const [p, v] of Object.entries(m.override ?? {})) {
			if (!isTensor(v)) continue;
			let made: any;
			const list = names(p, v.symmetry);
			for (const c of list) made = withComponent(made, v.symmetry, list, c, String(v.components[c]));
			assert.deepEqual(v.unit ? withUnit(made, v.unit) : made, v, `${f} ${p}`);
			n++;
		}
	}
	assert.ok(n > 20, String(n));
});

test('one value becomes two along and across the axis and back; another symmetry keeps the components it has too', () => {
	const two = inForm('1.5', 'uniaxial', ['perp', 'par']);
	assert.deepEqual(two, { symmetry: 'uniaxial', components: { perp: '1.5', par: '1.5' } });
	assert.equal(inForm(two, '', []), '1.5');
	assert.deepEqual(inForm({ symmetry: 'uniaxial', unit: 'W/(m*K)', components: { perp: 2, par: 2 } }, '', []), { value: 2, unit: 'W/(m*K)' });
	assert.equal(inForm({ symmetry: 'uniaxial', components: { perp: 2, par: 3 } }, '', []), undefined, 'two values are not one');
	const hex = { symmetry: 'hexagonal-6mm', unit: 'GPa', components: { C11: 1, C12: 2, C13: 3, C33: 4, C44: 5 } };
	assert.deepEqual(inForm(hex, 'cubic', names('C', 'cubic')), { symmetry: 'cubic', unit: 'GPa', components: { C11: 1, C12: 2, C44: 5 } });
	assert.equal(inForm(undefined, 'cubic', names('C', 'cubic')), undefined);
});

test('typed and cleared: a missing component is unfinished, the last one cleared takes the value away, Undo restores the text', async () => {
	const text = file('aln-on-soi-surface-waves.yaml'), log = await createOpLog(text, { registry: reg }), d = log.data as any;
	const i = d.materials.findIndex((m: any) => isTensor(m.override?.C)), C = d.materials[i].override.C, list = names('C', C.symmetry);
	const gone = withComponent(C, C.symmetry, list, 'C13', '');
	await log.apply(setOwnValue(d, `/materials/${i}`, 'C', gone), { actor: 'user', reason: 'x' });
	const is = validateSpec(log.data, reg).issues.filter((x) => x.severity !== 'notice' && x.pointer.startsWith(`/materials/${i}/override/C`));
	assert.ok(is.length && is.every((x) => isUnfinished(x, log.data)), JSON.stringify(is));
	await log.undo({ actor: 'user' });
	assert.equal(log.text, text);
	assert.equal(withComponent({ symmetry: 'cubic', components: { C11: 1 } }, 'cubic', names('C', 'cubic'), 'C11', ' '), undefined);
	const other = applyPatch(d, setOwnValue(d, `/materials/${i}`, 'C', withComponent(C, C.symmetry, list, 'C11', '2*300 GPa'))).doc as any;
	assert.equal(other.materials[i].override.C.components.C11, '2*300 GPa');
	assert.deepEqual(withComponent({ symmetry: 'uniaxial', components: { perp: { value: 1, unit: 'pm' } } }, 'uniaxial', ['perp', 'par'], 'perp', '3')!.components.perp, { value: 3, unit: 'pm' });
});

test('bare numbers get the base unit that the field names, others stay as typed; a new number keeps the unit of the old one', () => {
	const u = (v: any, c: string, t: string, unit = '1/K') => inBaseUnit(withComponent(v, 'uniaxial', ['perp', 'par'], c, t)!, unit);
	const one = u(undefined, 'perp', '4e-6');
	assert.deepEqual(one, { symmetry: 'uniaxial', unit: '1/K', components: { perp: 4e-6 } });
	assert.deepEqual(inBaseUnit(withUnit(one, ''), '1/K'), one, 'the unit box cleared');
	assert.equal(u(undefined, 'perp', '4 ppm/K').unit, undefined);
	assert.equal(u(undefined, 'perp', '3', '1').unit, undefined);
	assert.deepEqual(u({ symmetry: 'uniaxial', components: { perp: '160 GPa' } }, 'perp', '170', 'Pa').components, { perp: '170 GPa' });
});

test('a form with fewer components names what it leaves out', () => {
	const sym = Object.keys(reg.get('property', 'C')!.tensor!), many = sym.sort((a, b) => names('C', b).length - names('C', a).length), big = many[0]!, small = many.at(-1)!;
	const all = { symmetry: big, unit: 'GPa', components: Object.fromEntries(names('C', big).map((n, i) => [n, i + 1])) }, now = inForm(all, small, names('C', small));
	assert.deepEqual(leftOut(all, now).split(', ').sort(), names('C', big).filter((n) => !names('C', small).includes(n)).sort());
	assert.equal(leftOut(all, all), '');
	assert.equal(leftOut(2, { symmetry: 'uniaxial', components: { perp: 2, par: 2 } }), '');
	assert.equal(leftOut(2, { symmetry: 'uniaxial', components: { perp: 3 } }), 'the one value for all directions');
	assert.equal(leftOut(undefined, now), '');
});
