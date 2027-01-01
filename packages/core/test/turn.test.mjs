// SPDX-License-Identifier: GPL-3.0-or-later
// One run at a time: order, an error, a run stopped while it runs, and one stopped while it waits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inTurn } from '../src/turn.ts';

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
test('runs take turns', async () => {
  let inside = 0; const order = [], run = (name, ms, fail) => async () => { assert.equal(++inside, 1); order.push(name); await pause(ms); inside--; if (fail) throw new Error(name); return name; };
  const stop = new AbortController(), a = inTurn(run('a', 20, true)), b = inTurn(run('b', 1), stop.signal), c = inTurn(run('c', 1));
  stop.abort(new Error('stopped')); await assert.rejects(b, /stopped/); assert.deepEqual(order, ['a']);   // c does not pass a
  await assert.rejects(a, /^Error: a$/); assert.equal(await c, 'c'); assert.deepEqual(order, ['a', 'c']);
});
