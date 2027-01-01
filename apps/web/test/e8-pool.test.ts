// SPDX-License-Identifier: GPL-3.0-or-later
// Worker pool for parametric sweeps (engine/pool.ts, lane E8 DevLog-054) with mock workers: outcomes in sweep order
// whatever the completion order, identical outcomes to a serial pool (size 1), at most `size` runs in flight, cancel
// (in-flight runs get C6 cancel, pending points never start, workers terminated), worker errors, pool size rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshPerPoint, pointsAtOnce, WorkerPool, poolSize, type WorkerLike } from '../src/lib/engine/pool.ts';
import { evalRoom, SweepEvalQueue } from '../src/lib/workbench/sweep-evals.ts';

type Msg = { type: string; id: string; specText?: string };

/** Mock runner: answers a run with a result whose scalar is a function of the spec text, after a delay from the text. */
class MockWorker implements WorkerLike {
	onmessage: ((ev: MessageEvent) => void) | null = null;
	onerror: ((ev: ErrorEvent) => void) | null = null;
	terminated = false;
	received: Msg[] = [];
	static inFlight = 0;
	static maxInFlight = 0;
	postMessage(m: unknown): void {
		const msg = m as Msg;
		this.received.push(msg);
		if (msg.type !== 'run') return;
		MockWorker.inFlight++;
		MockWorker.maxInFlight = Math.max(MockWorker.maxInFlight, MockWorker.inFlight);
		const x = Number(msg.specText);
		const reply = (data: unknown) => { if (!this.terminated) this.onmessage?.({ data } as MessageEvent); };
		setTimeout(() => {
			if (this.terminated || this.received.some((r) => r.type === 'cancel' && r.id === msg.id)) { MockWorker.inFlight--; return; }
			reply({ type: 'progress', id: msg.id, stage: 'solve', frac: 1, ts: 't' });
			MockWorker.inFlight--;
			if (x < 0) { this.onerror?.({ message: 'boom' } as ErrorEvent); return; }
			if (x === 13) reply({ type: 'error', id: msg.id, message: 'thirteen', stage: 'solve', ts: 't' });
			else reply({ type: 'result', id: msg.id, solution: { scalars: { y: { value: x * x, unit: '1' } } }, ts: 't' });
		}, x >= 0 ? (7 * x) % 11 : 1);
	}
	terminate(): void { this.terminated = true; }
}

const values = (o: Array<{ kind: string; solution?: { scalars: { y: { value: number } } }; message?: string }>) => o.map((r) => (r.kind === 'result' ? r.solution!.scalars.y.value : r.kind === 'error' ? `error:${r.message}` : r.kind));

test('pool: outcomes in sweep order, identical to a serial pool, at most size in flight', async () => {
	const xs = [5, 1, 9, 3, 0, 7, 2, 8, 6, 4, 13, 10];
	const jobs = xs.map((x) => ({ specText: String(x), options: {} }));
	const mk: MockWorker[] = [];
	const factory = () => { const w = new MockWorker(); mk.push(w); return w; };
	MockWorker.maxInFlight = 0;
	const order: number[] = [];
	const par = await new WorkerPool(factory, 4).run(jobs, (i) => order.push(i));
	assert.deepEqual(order, xs.map((_, i) => i));
	assert.equal(MockWorker.maxInFlight, 4);
	assert.equal(mk.length, 4);
	MockWorker.maxInFlight = 0;
	const ser = await new WorkerPool(factory, 1).run(jobs);
	assert.equal(MockWorker.maxInFlight, 1);
	assert.deepEqual(values(par as never), values(ser as never));
	assert.deepEqual(values(par as never), xs.map((x) => (x === 13 ? 'error:thirteen' : x * x)));
});

test('pool: cancel ends in-flight and pending points as cancelled, sends C6 cancel, terminates the busy workers', async () => {
	const mk: MockWorker[] = [];
	const pool = new WorkerPool(() => { const w = new MockWorker(); mk.push(w); return w; }, 2);
	const jobs = [10, 10, 10, 10, 10].map((x) => ({ specText: String(x), options: {} }));
	const seen: string[] = [];
	const p = pool.run(jobs, (i, o) => seen.push(`${i}:${o.kind}`));
	setTimeout(() => pool.cancel(), 2);
	const out = await p;
	assert.deepEqual(out.map((o) => o.kind), ['cancelled', 'cancelled', 'cancelled', 'cancelled', 'cancelled']);
	assert.deepEqual(seen, ['0:cancelled', '1:cancelled', '2:cancelled', '3:cancelled', '4:cancelled']);
	const runs = mk.flatMap((w) => w.received.filter((m) => m.type === 'run'));
	assert.equal(runs.length, 2, 'pending points never start');
	for (const w of mk) assert.ok(w.received.some((m) => m.type === 'cancel'));
	await new Promise((r) => setTimeout(r, 600));
	assert.ok(mk.every((w) => w.terminated));
	// the pool still works after a cancel (fresh workers)
	const again = await pool.run([{ specText: '3', options: {} }]);
	assert.deepEqual(values(again as never), [9]);
});

test('pool: a worker error fails only its point; the remaining points run on a fresh worker', async () => {
	const pool = new WorkerPool(() => new MockWorker(), 2);
	const out = await pool.run([1, -1, 2, 3].map((x) => ({ specText: String(x), options: {} })));
	assert.deepEqual(values(out as never), [1, 'error:boom', 4, 9]);
});

test('pool: size rule', () => {
	assert.equal(poolSize(10, 12, 16), 4);
	assert.equal(poolSize(2, 12, 16), 2);
	assert.equal(poolSize(10, 2, 16), 1);
	assert.equal(poolSize(10, 12, 4), 2);
	assert.equal(poolSize(0, 12, 16), 1);
	assert.equal(poolSize(10, 1), 1);
});

test('pool: without keep, a solution is let go once its point was handed over', async () => {
	const xs = [3, 13, 1, 2];
	const seen: unknown[] = [];
	const out = await new WorkerPool(() => new MockWorker(), 2).run(xs.map((x) => ({ specText: String(x), options: {} })), (_, o) => seen.push(o), false);
	assert.deepEqual(values(seen as never), [9, 'error:thirteen', 1, 4]);
	assert.deepEqual(out.map((o) => Object.keys(o).sort()), xs.map(() => ['kind', 'ms']));
	assert.deepEqual(out.map((o) => o.kind), ['result', 'error', 'result', 'result']);
});

test('pool: a fresh worker per point on devices of 2 GB or less gives the same outcomes and leaves one worker per slot', async () => {
	assert.deepEqual([undefined, 0.5, 1, 2, 4, 8].map((g) => freshPerPoint(g)), [false, true, true, true, false, false]);
	const xs = [5, 1, 9, 13, 0, 7];
	const jobs = xs.map((x) => ({ specText: String(x), options: {} }));
	for (const size of [1, 2]) {
		const mk: MockWorker[] = [];
		const pool = new WorkerPool(() => { const w = new MockWorker(); mk.push(w); return w; }, size, undefined, true);
		const order: number[] = [];
		const out = await pool.run(jobs, (i) => order.push(i));
		assert.deepEqual(values(out as never), [25, 1, 81, 'error:thirteen', 0, 49]);
		assert.deepEqual(order, xs.map((_, i) => i));
		assert.equal(mk.length, xs.length);
		assert.ok(mk.every((w) => w.received.filter((m) => m.type === 'run').length === 1));
		assert.equal(mk.filter((w) => !w.terminated).length, size);
		pool.dispose();
		assert.ok(mk.every((w) => w.terminated));
	}
});

test('pool with room: a sweep that solves faster than its points are evaluated waits, and no point is skipped', async () => {
	const CAP = 8, done = new Set<number>(), skipped: number[] = [];
	let most = 0;
	const pool = new WorkerPool(() => new MockWorker(), 4);
	const q = new SweepEvalQueue<{ tok: number; i: number }>(
		async (j) => { await new Promise((r) => setTimeout(r, 6)); done.add(j.i); }, (j) => done.has(j.i), CAP,
		{ skip: (j) => skipped.push(j.i), taken: () => pool.wake() });
	const room = evalRoom(q, CAP, { watched: true });
	const jobs = Array.from({ length: 40 }, () => ({ specText: '0', options: {} }));
	const onPoint = (i: number) => { q.push({ tok: 1, i }); most = Math.max(most, q.size); };
	pool.room = room;
	const out = await pool.run(jobs, onPoint, false);
	while (done.size < 40 && !skipped.length) await new Promise((r) => setTimeout(r, 5));
	assert.equal(out.length, 40);
	assert.deepEqual(skipped, []);
	assert.ok(most <= CAP);
	// the same sweep without it leaves points out (the fault seen with a two-parameter sweep of 105 points)
	done.clear();
	pool.room = null;
	await pool.run(jobs, onPoint, false);
	assert.ok(skipped.length > 0);
	pool.dispose();
});

test('pool: large meshes: fewer points at once, each on a worker of its own; small ones as many as the pool takes', async () => {
	for (const [nodes, most, workers] of [[11262, 2, 6], [30000, 1, 6], [1000, 4, 4]] as const) {
		let busy = 0, max = 0, alone = true, ended = 0;
		const mk: WorkerLike[] = [];
		const pool = new WorkerPool(() => {
			const w: WorkerLike = { onmessage: null, onerror: null, terminate: () => { ended++; }, postMessage: (m) => {
				const id = (m as Msg).id, say = (data: unknown) => w.onmessage?.({ data } as MessageEvent);
				max = Math.max(max, ++busy);
				setTimeout(() => { if (mk[0] === w && busy > 1 && id === first) alone = false; first ??= id; say({ type: 'mesh', id, mesh: { dim: 3, nodes: { length: 3 * nodes } } }); }, 2);
				setTimeout(() => { busy--; say({ type: 'result', id, solution: {} }); }, 8);
			} };
			mk.push(w);
			return w;
		}, 4);
		let first: string | undefined;
		pool.measured = true;
		const out = await pool.run([1, 2, 3, 4, 5, 6].map((x) => ({ specText: String(x), options: {} })));
		assert.equal(out.filter((o) => o.kind === 'result').length, 6);
		assert.equal(max, most, `${nodes} nodes`);
		assert.ok(alone && mk.length >= workers, `${mk.length} workers`);
		// none that solved a large mesh stays with its memory after the sweep
		assert.equal(ended, workers === 6 ? 6 : 0);
	}
	assert.equal(pointsAtOnce(1e10), 1);
});

test('pool: a sweep in parts starts alone, then takes as many workers as its memory allows, each with neighbours; every point once', async () => {
	// with the results of other studies in the page (third number) there is less room
	for (const [bytes, most, held] of [[4e8, 4, 0], [6e8, 2, 0], [1.5e9, 1, 0], [4e8, 3, 5e8], [8e8, 1, 2e8], [8e8, 2, 0], [8e8, 1, 5e9]] as const) {
		const mk: Array<{ ran: number[] }> = [], now = { n: 0, max: 0 }, n = 13;
		const factory = () => {
			const ran: number[] = []; mk.push({ ran });
			const w = { onmessage: null as ((e: MessageEvent) => void) | null, onerror: null, terminate() {}, postMessage(m: unknown) {
				const msg = m as Msg; if (msg.type !== 'run') return;
				const i = Number(msg.specText), say = (d: object) => w.onmessage?.({ data: { id: msg.id, ts: 't', ...d } } as MessageEvent);
				ran.push(i); now.max = Math.max(now.max, ++now.n);
				setTimeout(() => { say({ type: 'progress', stage: 'memory', frac: 0, more: { bytes } }); setTimeout(() => { now.n--; say({ type: 'result', solution: { scalars: { y: { value: i, unit: '1' } } } }); }, 2); }, 1);
			} };
			return w;
		};
		const pool = new WorkerPool(factory, 4); pool.measured = true; pool.held = () => held;
		const seen: number[] = [], out = await pool.run(Array.from({ length: n }, (_, i) => ({ specText: String(i), options: { sweep: 's' } })), (i, o) => { seen.push(i); assert.equal(o.kind === 'result' && o.solution.scalars.y!.value, i); }, false);
		assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
		assert.equal(out.filter((o) => o.kind === 'result').length, n);
		assert.equal(now.max, most); assert.equal(mk.length, most);
		const jumps = mk.flatMap(({ ran }) => ran.slice(1).map((v, k) => v - ran[k]!)).filter((d) => d !== 1).length;
		assert.ok(jumps <= 2 * (most - 1), `${jumps} jumps: ${mk.map((m) => m.ran.join()).join(' | ')}`);
	}
});

test('pool: a cancelled sweep in parts ends every point once', async () => {
	const pool = new WorkerPool(() => new MockWorker(), 2), seen: string[] = [];
	const p = pool.run([10, 10, 10, 10].map((x) => ({ specText: String(x), options: { sweep: 's' } })), (i, o) => seen.push(`${i}:${o.kind}`));
	setTimeout(() => pool.cancel(), 1);
	assert.deepEqual((await p).map((o) => o.kind), Array(4).fill('cancelled')); assert.deepEqual(seen, [0, 1, 2, 3].map((i) => `${i}:cancelled`));
});

test('pool: a point of a sweep that shares the mesh of the point before gets that mesh', async () => {
	const meshes: unknown[] = [], mesh = { dim: 3, nodes: new Float64Array(3) }, quality = new Float64Array(1), ms = { parse: 0, geometry: 0, mesh: 0 };
	const make = (): WorkerLike => {
		let n = 0;
		const w: WorkerLike = { onmessage: null, onerror: null, terminate() {}, postMessage(m) {
			const { type, id } = m as Msg; if (type !== 'run') return;
			queueMicrotask(() => { for (const d of [n++ ? { type: 'mesh-again', id, ms, source: 's' } : { type: 'mesh', id, mesh, quality, ms, source: 's' }, { type: 'result', id, solution: { scalars: { y: { value: 1, unit: '1' } } } }]) w.onmessage?.({ data: d } as MessageEvent); });
		} };
		return w;
	};
	const jobs = [1, 2, 3].map((x) => ({ specText: String(x), options: { sweep: '1' }, handlers: { mesh: (m: unknown, q: unknown) => void meshes.push(m, q) } }));
	const out = await new WorkerPool(make, 1).run(jobs as never);
	assert.deepEqual(out.map((o) => o.kind), ['result', 'result', 'result']);
	assert.equal(meshes.length, 6); assert.ok(meshes.every((m, i) => m === (i % 2 ? quality : mesh)));
});
