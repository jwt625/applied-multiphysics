// SPDX-License-Identifier: GPL-3.0-or-later
// Formulas of drawn points (state/formula.ts): the text a drawing writes, and that it has the value of what it was made from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { resolveParams, resolveQuantity } from '@amp/spec';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const F = await import('../src/lib/state/formula.ts');
const scope = resolveParams({ X: '40 um', w: '3 um', h: '220 nm', q: 0.4 } as never).scope;
const si = (v: unknown) => { const r = resolveQuantity(v, scope); if (r.na) throw new Error('N/A'); return r.si; };
const add = (a: unknown, b: unknown, k = 1) => F.textOf(F.plus(F.sumOf(a)!, F.sumOf(b)!, k));

test('sums are written the way people write them', () => {
	assert.equal(add('X/2 - w/2', 'w'), 'X/2 + w/2');
	assert.equal(add('X/2', 'X/2'), 'X');
	assert.equal(add('X', 'X', -1), '0 m');
	assert.equal(add('0 um', '5 um'), '5 um');
	assert.equal(add('X', '5 um'), 'X + 5 um');
	assert.equal(add('-w/2', '0 um'), '-w/2');
	assert.equal(add({ value: 3, unit: 'um' }, '200 nm'), '3.2 um');
	assert.equal(F.textOf(F.times(F.sumOf('X + w')!, 0.5)), 'X/2 + w/2');
	assert.equal(F.textOf(F.times(F.sumOf('w')!, 0.75)), '3*w/4');
	assert.equal(add('q*w', 'q*w'), '2*q*w');
	assert.equal(add('0.1 um', '0.2 um'), '0.3 um');
});

test('what is no sum stays as typed, and every result has the right value', () => {
	const L = ['X/2 - w', 'sqrt(q)*w', 'X/(1 + q)', '(w + h)*2', '3 um', '2[nm] + X', '-(w - h)/3', 'w*q^2', 'max(w, h)', 'X - (w - h)', '0 m', { value: 2, unit: 'mm' }];
	for (const a of L) for (const b of L) for (const k of [1, -1, 0.5]) {
		const t = add(a, b, k), want = si(a) + k * si(b);
		assert.ok(Math.abs(si(t) - want) < 1e-11 * Math.max(Math.abs(si(a)), Math.abs(si(b)), 1e-9), `${JSON.stringify(a)} + ${k} ${JSON.stringify(b)} -> ${t}: ${si(t)} instead of ${want}`);
	}
	assert.equal(F.sumOf('w +'), null);
	assert.ok(F.isPlain('5 um') && F.isPlain({ value: 1, unit: 'mm' }) && !F.isPlain('w') && !F.isPlain('w/2 + 1 um'));
});
