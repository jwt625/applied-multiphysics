// SPDX-License-Identifier: GPL-3.0-or-later
// Parameter access for sliders and exact fields (state/params.ts): value, unit, slider span, pointer and the patches a
// slider or handle writes. Expected spans and SI conversions worked out by hand (lane T1, DevLog-038).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { classifyString, parseYaml } from '@amp/spec';
import { paramFromText, paramViews, paramValue, paramPatchSI } from '../src/lib/state/params.ts';
import { fmtBox, fmtExact, fmt, tickSig } from '../src/lib/gfx/ticks.ts';

const PARAMS = {
	n: 4,
	d: '2 mm',
	e: 'd * 2',
	r: { value: 3, unit: 'um', range: [1, 10] as [number, number], description: 'radius' },
	neg: -2,
	z: 0,
	x: { value: 'n + 1', unit: 'm' },
	k: '5'
};

test('paramViews: value, unit, expression, pointer, description per param form', () => {
	const v = Object.fromEntries(paramViews(PARAMS, PARAMS).map((p) => [p.name, p]));
	assert.deepEqual(Object.keys(v), ['n', 'd', 'e', 'r', 'neg', 'z', 'x', 'k']);
	assert.deepEqual([v.n!.value, v.n!.unit, v.n!.expr, v.n!.pointer], [4, '', null, '/params/n']);
	assert.deepEqual([v.d!.value, v.d!.unit, v.d!.pointer], [2, 'mm', '/params/d']);
	assert.deepEqual([v.e!.value, v.e!.expr, v.e!.span], [null, 'd * 2', null]);
	assert.deepEqual([v.r!.value, v.r!.unit, v.r!.pointer, v.r!.description], [3, 'um', '/params/r/value', 'radius']);
	assert.deepEqual([v.x!.value, v.x!.expr, v.x!.unit, v.x!.pointer], [null, 'n + 1', 'm', '/params/x/value']);
	assert.deepEqual([v.k!.value, v.k!.unit], [5, '1']);
	assert.deepEqual(paramViews(undefined, PARAMS), []);
});

test('paramViews: span = spec range, else 0.5x..2x of the ORIGINAL value (ordered for negatives), none for 0', () => {
	const v = Object.fromEntries(paramViews(PARAMS, PARAMS).map((p) => [p.name, p]));
	assert.deepEqual([v.r!.span, v.r!.spanFromSpec], [[1, 10], true]);
	assert.deepEqual([v.n!.span, v.n!.spanFromSpec], [[2, 8], false]);
	assert.deepEqual(v.d!.span, [1, 4]);
	assert.deepEqual(v.neg!.span, [-4, -1]);
	assert.equal(v.z!.span, null);
	// the span follows the original model, not the edited value
	const edited = Object.fromEntries(paramViews({ ...PARAMS, n: 100 }, PARAMS).map((p) => [p.name, p]));
	assert.deepEqual([edited.n!.value, edited.n!.span], [100, [2, 8]]);
	// without an original entry the current value is the base
	const fresh = Object.fromEntries(paramViews({ q: 10 }, {}).map((p) => [p.name, p]));
	assert.deepEqual(fresh.q!.span, [5, 20]);
});

test('paramValue: writes the param in its own form', () => {
	const v = Object.fromEntries(paramViews(PARAMS, PARAMS).map((p) => [p.name, p]));
	assert.equal(paramValue(v.n!, 7), 7);
	assert.equal(paramValue(v.d!, 3), '3 mm');
	assert.equal(paramValue(v.r!, 5), 5);
	// a unitless string param: the written string parses back to the same literal
	const k = paramValue(v.k!, 7);
	assert.equal(typeof k, 'string');
	assert.deepEqual(classifyString(k as string), { kind: 'literal', value: 7, unit: '1' });
});

test('paramPatchSI: SI value written in the param unit; expressions become a literal in the SI unit', () => {
	const L = [1, 0, 0, 0, 0];
	assert.deepEqual(paramPatchSI(PARAMS, 'n', 5, L), [{ op: 'replace', path: '/params/n', value: 5 }]);
	assert.deepEqual(paramPatchSI(PARAMS, 'd', 0.003, L), [{ op: 'replace', path: '/params/d', value: '3 mm' }]);
	// object param: whole object written (one pointer per gesture), value in its unit, range and description kept
	assert.deepEqual(paramPatchSI(PARAMS, 'r', 4e-6, L), [{ op: 'replace', path: '/params/r', value: { value: 4, unit: 'um', range: [1, 10], description: 'radius' } }]);
	// expression string: the user's drag replaces it by a literal in the SI unit of the dimension
	assert.deepEqual(paramPatchSI(PARAMS, 'e', 0.004, L), [{ op: 'replace', path: '/params/e', value: '0.004 m' }]);
	// expression object: value replaced, unit from the dimension
	assert.deepEqual(paramPatchSI(PARAMS, 'x', 2, L), [{ op: 'replace', path: '/params/x', value: { value: 2, unit: 'm' } }]);
	// 6 significant digits
	assert.deepEqual(paramPatchSI(PARAMS, 'n', 1 / 3, L), [{ op: 'replace', path: '/params/n', value: 0.333333 }]);
	assert.deepEqual(paramPatchSI(PARAMS, 'nope', 1, L), []);
	assert.deepEqual(paramPatchSI(undefined, 'n', 1, L), []);
});

test('paramPatchSI: affine units (degC) subtract the offset', () => {
	// 300 K -> 26.85 degC
	const p = paramPatchSI({ T: '20 degC' }, 'T', 300, [0, 0, 0, 0, 1]);
	assert.equal(p.length, 1);
	const c = classifyString(p[0]!.value as string);
	assert.equal(c.kind, 'literal');
	if (c.kind === 'literal') { assert.equal(c.unit, 'degC'); assert.ok(Math.abs(c.value - 26.85) < 1e-9); }
});

test('numbers in the parameter boxes: exact where they fit, never cut', () => {
	const cases: Array<[number, string]> = [[1e17, '1e17'], [1e16, '1e16'], [2.5e19, '2.5e19'], [0.15, '0.15'], [193.5, '193.5'], [100000, '1e5'], [123456, '123456'], [0, '0'], [-2, '-2'],
		[0.0000356, '3.56e-5'], [0.00000155, '1.55e-6'], [299792458, '2.9979e8'], [3.477723756, '3.477724'], [-0.46630766, '-0.46631'], [2943.1524, '2943.152'], [1152043.498788998, '1152043'], [0.000008161870601597343, '8.162e-6']];
	for (const [v, t] of cases) assert.equal(fmtBox(v), t, String(v));
	for (const [v] of cases) assert.equal(Number(fmtExact(v)), v);
});

test('no parameter of a shipped model is cut in its box (8 characters)', () => {
	const dir = new URL('../../../sims/', import.meta.url);
	let n = 0;
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const sim = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as { params?: never };
		for (const p of paramViews(sim.params, undefined)) {
			if (p.value === null) continue;
			n++;
			const t = fmtBox(p.value);
			assert.ok(t.length <= 8, `${f} ${p.name}: ${t}`);
			assert.ok(Math.abs(Number(t) - p.value) <= 5e-3 * Math.abs(p.value), `${f} ${p.name}: ${t} for ${p.value}`);
			assert.equal(Number(fmtExact(p.value)), p.value, `${f} ${p.name}`);
		}
	}
	assert.ok(n > 1000);
});

test('labels of a colour scale: three figures, more only where neighbouring ticks would read the same', () => {
	assert.equal(tickSig([0, 0.2, 0.4, 1]), 3);
	const wire = [488.12, 488.2, 488.4, 488.6, 488.7], sig = tickSig(wire);
	assert.equal(sig, 4); assert.deepEqual(wire.map((t) => fmt(t, sig)), ['488.1', '488.2', '488.4', '488.6', '488.7']);
	assert.equal(tickSig([300, 300]), 3, 'a constant field');
	assert.equal(tickSig([300, 300 + 1e-11]), 3, 'rounding noise');
	assert.equal(tickSig([1e5, 1.0001e5, 1.0002e5]), 5);
});

test('a value typed as text: with a unit, or a formula; nothing typed is dropped', () => {
	assert.equal(paramFromText({}, '5 mm'), '5 mm');
	assert.equal(paramFromText({}, '5'), 5);
	assert.equal(paramFromText('5 mm', '6'), '6 mm');
	assert.equal(paramFromText('5 mm', '2*a'), '2*a');
	assert.deepEqual(paramFromText({ value: 5, unit: 'mm', range: [1, 9], description: 'd' }, '6 mm'), { value: 6, unit: 'mm', range: [1, 9], description: 'd' });
	assert.deepEqual(paramFromText({ value: 5, unit: 'mm', range: [1, 9], description: 'd' }, '6 um'), { value: 6, unit: 'um', description: 'd' });
	assert.deepEqual(paramFromText({ value: 5, unit: 'mm', range: [1, 9], description: 'd' }, 'a/2'), { value: 'a/2', description: 'd' });
	assert.deepEqual(paramFromText({ value: 5, unit: 'mm', description: 'd' }, ''), { description: 'd' });
	assert.deepEqual(paramViews({ p: {} } as never, undefined).map((p) => [p.value, p.expr, p.unit]), [[null, null, '']]);
});
