// SPDX-License-Identifier: GPL-3.0-or-later
// Memory limit of the page (state/memory-limit.ts): what 'auto' is, what the browser keeps, and who reads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryNeeded, mayTake } from '../../../packages/physics/src/common/memory.ts';
import { isLarge, isOver } from '../src/lib/engine/picture-says.ts';
import { pointsAtOnce } from '../src/lib/engine/pool.ts';
import { aboveLimit } from '../src/lib/post/mesh-study.ts';
import { autoLimit, gbText, MEMORY_CHOICES, memoryChoice, memoryLimit, onMemoryLimit, setMemoryChoice } from '../src/lib/state/memory-limit.ts';

const G = globalThis as { localStorage?: unknown };
const withStorage = (store: unknown, f: () => void): void => {
	const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
	Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
	try { f(); } finally { setMemoryChoice('auto'); if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete G.localStorage; }
};

test('auto: half of the memory the browser names, 1 GB at least and 4 GB at most, 2 GB without, at most 2 GB in the hand', () => {
	assert.deepEqual([autoLimit({ deviceMemory: 8 }, false), autoLimit({ deviceMemory: 16 }, false), autoLimit({ deviceMemory: 2 }, false), autoLimit({}, false), autoLimit(undefined, false)], [4e9, 4e9, 1e9, 2e9, 2e9]);
	assert.deepEqual([autoLimit({ deviceMemory: 8 }, true), autoLimit({ deviceMemory: 2 }, true), autoLimit({}, true)], [2e9, 1e9, 2e9]);
	assert.deepEqual([0.25, 0.5, 1].flatMap((m) => [autoLimit({ deviceMemory: m }, false), autoLimit({ deviceMemory: m }, true)]), [1e9, 1e9, 1e9, 1e9, 1e9, 1e9]);
	assert.equal(autoLimit({ deviceMemory: 8, userAgentData: { mobile: true } }), 2e9);
});

test('a choice is kept by the browser and told to those who listen; auto leaves nothing behind', () => {
	const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
	withStorage(store, () => {
		let heard = 0; const stop = onMemoryLimit(() => heard++);
		for (const c of MEMORY_CHOICES) { setMemoryChoice(c); assert.equal(memoryChoice(), c); if (c !== 'auto') assert.deepEqual([memoryLimit(), kept.get('amp.memory-limit')], [c * 1e9, String(c)]); }
		assert.equal(heard, MEMORY_CHOICES.length);
		setMemoryChoice('auto'); assert.equal(kept.size, 0);
		setMemoryChoice(3 as never); assert.equal(memoryChoice(), 'auto');
		stop(); const n = heard; setMemoryChoice(4); assert.equal(heard, n);
	});
});

test('without storage the choice holds for this visit', () => {
	const no = (): never => { throw new Error('blocked'); };
	withStorage({ getItem: no, setItem: no, removeItem: no }, () => { setMemoryChoice(12); assert.equal(memoryLimit(), 12e9); });
});

test('workers of a sweep and levels of a mesh study follow the limit', () => {
	try {
		setMemoryChoice(2); assert.deepEqual([pointsAtOnce(8e8), pointsAtOnce(8e8, 5e8), aboveLimit(1.9e9)], [2, 1, '']);
		assert.match(aboveLimit(3e9), /about 3\.0 GB of memory, more than the limit of 2 GB in Settings/);
		setMemoryChoice(8); assert.deepEqual([pointsAtOnce(8e8), aboveLimit(3e9)], [9, '']);
	} finally { setMemoryChoice('auto'); }
	assert.deepEqual([gbText(2e9), gbText(2.34e9)], ['2 GB', '2.3 GB']);
});

test('a run above the limit is a question that "Compute anyway" answers', () => {
	const m = { limit: 2e9, used: 3e8 };
	assert.throws(() => mayTake(1.8e9, m), (e: Error) => e instanceof MemoryNeeded && isLarge([e.message]) && !isOver([e.message]));
	mayTake(1.6e9, m); mayTake(9e9, { ...m, anyway: true }); mayTake(9e9, undefined);
});
