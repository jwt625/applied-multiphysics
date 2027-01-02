// SPDX-License-Identifier: GPL-3.0-or-later
// Changes that do not fit their example any more stay until the visitor decides (state/left-changes.ts). The same in the
// page, over two reloads: scripts/keep-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leftOf, putAside, throwAway } from '../src/lib/state/left-changes.ts';
import type { Store } from '../src/lib/state/own-models.ts';

function memory(limit = Infinity): Store {
	const map = new Map<string, string>();
	return { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null, removeItem: (k) => void map.delete(k), setItem(k, v) { if (v.length > limit) throw new Error('quota'); map.set(k, v); } };
}
const one = { code: 'aaa', text: 'x'.repeat(500), date: '2027-01-02T00:00:00Z' };

test('changes put aside stay beside later ones until they are thrown away, one by one', () => {
	const s = memory();
	assert.ok(putAside(s, 'plate', one) && putAside(s, 'plate', one) && putAside(s, 'plate', { ...one, code: 'bbb' }));
	assert.deepEqual(leftOf(s, 'plate').map((x) => x.code), ['aaa', 'bbb']);
	assert.deepEqual(leftOf(s, 'other'), []);
	throwAway(s, 'plate', 'aaa'); assert.deepEqual(leftOf(s, 'plate').map((x) => x.code), ['bbb']);
	throwAway(s, 'plate', 'bbb'); assert.equal(s.length, 0);
});

test('little room: the changes without the text; no room or no storage: said, and nothing that was there is lost', () => {
	const s = memory(200);
	assert.ok(putAside(s, 'plate', one)); assert.deepEqual(leftOf(s, 'plate'), [{ code: 'aaa', date: one.date }]);
	assert.equal(putAside(s, 'plate', { ...one, code: 'b'.repeat(300) }), false); assert.equal(leftOf(s, 'plate').length, 1);
	assert.equal(putAside(null, 'plate', one), false);
});
