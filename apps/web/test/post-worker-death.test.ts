// SPDX-License-Identifier: GPL-3.0-or-later
// The evaluation worker can end while calls wait for it: with an error event, or silently (killed for memory,
// terminated), noticed by the lock it holds while it lives (post/client.ts). Mock worker with the locks of Node: the
// sweep goes on, points without values say why, later calls and the next sweep get a new worker, and a slow
// evaluation is not taken for a dead one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorkerPool, type WorkerLike } from '../src/lib/engine/pool.ts';
import { PostClient, type PostWorker } from '../src/lib/post/client.ts';
import { evalRoom, SweepEvalQueue } from '../src/lib/workbench/sweep-evals.ts';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type Msg = { type: string; req?: number };

class MockPost {
	onmessage: PostWorker['onmessage'] = null;
	onerror: PostWorker['onerror'] = null;
	onmessageerror: PostWorker['onmessageerror'] = null;
	received: string[] = [];
	dead = false;
	private free: () => void = () => {};
	private readonly ms: number;
	constructor(name: string, ms: number) {
		this.ms = ms;
		void navigator.locks.request(name, () => { setTimeout(() => this.say({ type: 'alive', req: 0 }), 0); return new Promise<void>((r) => { this.free = r; if (this.dead) r(); }); });
	}
	private say(data: unknown) { if (!this.dead) this.onmessage?.call(this as never, { data } as MessageEvent); }
	postMessage(m: Msg) {
		this.received.push(m.type);
		if (m.req !== undefined) setTimeout(() => this.say({ type: 'evalAt', req: m.req, values: [1] }), this.ms).unref();
	}
	/** no event on the other side, as in a browser */
	terminate() { this.dead = true; this.free(); }
}
class MockRunner implements WorkerLike {
	onmessage: WorkerLike['onmessage'] = null;
	onerror: WorkerLike['onerror'] = null;
	postMessage(m: unknown) {
		const { type, id } = m as { type: string; id: string };
		if (type === 'run') setTimeout(() => this.onmessage?.({ data: { type: 'result', id, solution: {}, ts: 't' } } as MessageEvent), 1);
	}
	terminate() {}
}

function setup(ms = 3) {
	const workers: MockPost[] = [];
	const post = new PostClient((name) => { const w = new MockPost(name, ms); workers.push(w); return w as unknown as PostWorker; });
	const pool = new WorkerPool(() => new MockRunner(), 4);
	const value = new Map<number, string>(), CAP = 8;
	let tok = 0;
	const skipped: number[] = [];
	const q = new SweepEvalQueue<{ tok: number; i: number }>(async (j) => {
		const v = await post.call<'evalAt'>({ type: 'evalAt', field: null as never, comp: 0, points: [] }).then(() => 'value', (e: Error) => e.message);
		if (j.tok === tok) value.set(j.i, v);
	}, (j) => j.tok !== tok || value.has(j.i), CAP, { skip: (j) => skipped.push(j.i), taken: () => pool.wake() });
	/** as the workbench runs a sweep */
	const sweep = (n: number) => {
		tok++; value.clear(); q.clear();
		const my = tok;
		pool.room = evalRoom(q, CAP, post);
		return pool.run(Array.from({ length: n }, () => ({ specText: '0', options: {} })), (i, o) => { if (o.kind === 'result') q.push({ tok: my, i }); }, false);
	};
	const cancel = () => { tok++; q.clear(); pool.cancel(); };
	const until = async (ok: () => boolean, what: string) => { for (let k = 0; !ok(); k++) { assert.ok(k < 400, what); await wait(5); } };
	const alive = () => until(() => post.watched, 'the worker reports its lock'), gone = () => until(() => !post.watched, 'the end of the worker is noticed');
	const settled = async (n: number) => { for (let k = 0; k < 400 && value.size < n; k++) await wait(5); };
	return { post, workers, value, skipped, sweep, cancel, settled, alive, gone, end: () => { pool.dispose(); post.dispose(); } };
}
const bounded = <T>(p: Promise<T>) => Promise.race([p, wait(2000).then(() => { throw new Error('the sweep hangs'); })]);

for (const how of ['silently', 'with an error'] as const) test(`evaluation worker ends ${how} during a sweep: every point is solved, the lost one says why, a new worker goes on`, async () => {
	const h = setup();
	await h.alive();
	const run = h.sweep(40);
	while (h.value.size < 3) await wait(1);
	const w = h.workers[0]!;
	if (how === 'silently') w.terminate(); else w.onerror!.call(w as never, { message: 'boom' } as ErrorEvent);
	const out = await bounded(run);
	await h.settled(40 - h.skipped.length);
	assert.equal(out.filter((o) => o.kind === 'result').length, 40);
	assert.equal(h.workers.length, 2);
	const lost = [...h.value.values()].filter((v) => v !== 'value');
	assert.equal(lost.length, 1);
	assert.match(lost[0]!, how === 'silently' ? /evaluation worker stopped \(it ended/ : /evaluation worker stopped \(boom/);
	assert.equal(h.value.size + h.skipped.length, 40, 'every point has a value or a state');
	h.end();
});

test('worker ends silently, the sweep is cancelled: the next sweep solves and evaluates every point', async () => {
	const h = setup();
	await h.alive();
	const run = h.sweep(40);
	while (h.value.size < 3) await wait(1);
	h.workers[0]!.terminate();
	h.cancel();
	await run;
	await h.gone();
	await h.post.call<'evalAt'>({ type: 'evalAt', field: null as never, comp: 0, points: [] });
	await h.alive();
	h.skipped.length = 0;
	const out = await bounded(h.sweep(40));
	await h.settled(40);
	assert.equal(out.filter((o) => o.kind === 'result').length, 40);
	assert.deepEqual([[...h.value.values()].filter((v) => v === 'value').length, h.skipped], [40, []]);
	h.end();
});

test('a worker that cannot be watched holds no sweep back, dead or not', async () => {
	const h = setup(1e6);
	h.workers[0]!.onmessage = null;   // never reports its lock
	await wait(5);
	assert.equal(h.post.watched, false);
	const out = await bounded(h.sweep(40));
	assert.equal(out.length, 40);
	assert.equal(h.skipped.length, 40 - 8 - 1);
	h.end();
});

test('a slow evaluation keeps its worker; a new worker gets mesh and field before the next call, once', async () => {
	const h = setup(60);
	await h.alive();
	assert.deepEqual((await h.post.call<'evalAt'>({ type: 'evalAt', field: null as never, comp: 0, points: [] })).values, [1]);
	assert.equal(h.workers.length, 1);
	h.post.setMesh({} as never);
	h.workers[0]!.terminate();
	await h.gone();
	h.post.setField(null);
	assert.equal(h.workers.length, 1, 'no new worker without a call');
	await h.post.call({ type: 'evalAt', field: null as never, comp: 0, points: [] });
	assert.deepEqual(h.workers[1]!.received, ['mesh', 'field', 'evalAt']);
	h.post.dispose();
	await wait(5);
	h.post.setField(null);
	assert.equal(h.workers.length, 2);
	h.end();
});
