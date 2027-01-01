// SPDX-License-Identifier: GPL-3.0-or-later
// Main-thread client of the runner worker (C6). One run in flight per client; a new run cancels the previous one.
// Cancel = C6 `cancel` (AbortSignal in the worker), then terminate and restart the worker after 500 ms without an
// answer (a module that does not poll its signal cannot block the UI). Parametric sweeps can run on a pool of workers
// (runSweep, pool.ts; DevLog-054).
import type { Mesh, ProgressMore, Solution } from '@amp/spec/types';
import type { Picture } from './picture.ts';
import { nowIso, type FromRunner, type RunOptions } from './protocol.ts';
import { watchCode } from '../shell/code-gone.ts';
import { memoryLimit } from '../state/memory-limit.ts';
import { freshPerPoint, PAGE_OWN, POOL_MAX, WorkerPool, poolSize, type Ended, type PoolJob } from './pool.ts';

/**
 * Idle time after a sweep before the pool's workers are terminated (each holds its own engine, mesh and factor). A
 * sweep started within this time reuses them; after it, the next sweep starts fresh workers. Design choice.
 */
export const POOL_IDLE_MS = 10_000;

export interface RunHandlers {
	progress?: (stage: string, frac: number, msg: string | undefined, ts: string, more?: ProgressMore) => void;
	mesh?: (mesh: Mesh, quality: Float64Array, ms: { parse: number; geometry: number; mesh: number }, source: string, picture?: Picture) => void;
	/** a sweep point ended (at once; the sweep hands its outcomes over in point order) */
	done?: (o: RunOutcome) => void;
}

export type RunOutcome =
	| { kind: 'result'; solution: Solution; ms: number }
	| { kind: 'unavailable'; reasons: string[]; ms: number }
	| { kind: 'meshed'; ms: number }
	| { kind: 'error'; message: string; stage?: string; ms: number }
	| { kind: 'cancelled'; ms: number };

let seq = 0;

export class EngineClient {
	private worker: Worker | null = null;
	private current: { id: string; done: (o: RunOutcome) => void; h: RunHandlers; t0: number; meshOnly: boolean; meshed: boolean } | null = null;

	private ensure(): Worker {
		if (this.worker) return this.worker;
		const w = watchCode(new Worker(new URL('./runner.worker.ts', import.meta.url), { type: 'module', name: 'amp-runner' }));
		w.onmessage = (ev: MessageEvent<FromRunner>) => this.onMessage(ev.data);
		w.onerror = (ev) => {
			const c = this.current;
			// no message: its script could not be loaded, so it will never answer; the next run starts another one
			if (!ev.message && this.worker === w) { w.terminate(); this.worker = null; }
			if (c) { this.current = null; c.done({ kind: 'error', message: ev.message || 'a part of the page could not be loaded', stage: 'worker', ms: performance.now() - c.t0 }); }
		};
		this.worker = w;
		return w;
	}

	private onMessage(m: FromRunner) {
		const c = this.current;
		if (!c || m.id !== c.id) return;
		const ms = performance.now() - c.t0;
		if (m.type === 'progress') c.h.progress?.(m.stage, m.frac, m.msg, m.ts, m.more);
		else if (m.type === 'mesh') {
			c.meshed = true;
			c.h.mesh?.(m.mesh, m.quality, m.ms, m.source, m.picture);
			if (c.meshOnly) { this.current = null; c.done({ kind: 'meshed', ms }); }
		} else if (m.type !== 'mesh-again') { // that one comes in sweeps only, which the pool runs
			this.current = null;
			if (m.type === 'result') c.done({ kind: 'result', solution: m.solution, ms });
			else if (m.type === 'unavailable') c.done({ kind: 'unavailable', reasons: m.reasons, ms });
			else c.done({ kind: 'error', message: m.message, ...(m.stage ? { stage: m.stage } : {}), ms });
		}
	}

	/** the models whose large mesh the visitor allowed (all points of a sweep), also for the client that solves a point
	 *  again; `next`: those of the run that comes now */
	private static large: ReadonlySet<string> = new Set();
	private next = false;
	/** the next Compute builds its mesh however large it is, and so does every later one of the same model */
	allowLarge(): void { this.next = true; }

	/** what a run may take beside the page and the results it keeps */
	private memory(o: RunOptions): RunOptions { return o.meshOnly ? o : { ...o, memory: { limit: memoryLimit(), used: PAGE_OWN + this.held() } }; }

	run(specText: string, options0: RunOptions, h: RunHandlers = {}): Promise<RunOutcome> {
		if (this.next && !options0.meshOnly) { EngineClient.large = new Set([specText]); this.next = false; }
		const options = !options0.meshOnly && EngineClient.large.has(specText) ? { ...this.memory(options0), anyway: true } : this.memory(options0);
		this.cancel();
		const w = this.ensure();
		const id = `r${++seq}`;
		return new Promise((done) => {
			this.current = { id, done, h, t0: performance.now(), meshOnly: !!options.meshOnly, meshed: false };
			w.postMessage({ type: 'run', id, specText, options, ts: nowIso() });
		});
	}

	cancel(): void {
		this.pool?.cancel();
		const c = this.current;
		if (!c || !this.worker) return;
		this.current = null;
		this.worker.postMessage({ type: 'cancel', id: c.id, ts: nowIso() });
		const w = this.worker;
		const timer = setTimeout(() => {
			if (this.worker === w && this.current === null) { w.terminate(); this.worker = null; }
		}, 500);
		void timer;
		c.done({ kind: 'cancelled', ms: performance.now() - c.t0 });
	}

	get busy(): boolean {
		return this.current !== null || !!this.pool?.busy;
	}

	private pool: WorkerPool | null = null;
	/** bytes of results kept of other studies: a sweep takes fewer workers beside them */
	held: () => number = () => 0;
	private poolIdle: ReturnType<typeof setTimeout> | null = null;

	/**
	 * Parametric sweep on a pool of runner workers (DevLog-054): every job is one run (as `run`), up to poolSize(jobs)
	 * runs in parallel; resolves with the outcomes in job order and calls onPoint(i, outcome) in job order (the same
	 * sequence as a serial loop over `run`, identical solutions). A running single run or sweep is cancelled first;
	 * `cancel` stops the sweep (unfinished points end 'cancelled'). `workers` overrides the pool size (1 = serial);
	 * Points with the option `sweep` are handed out in parts of the range and delivered as they end (see WorkerPool).
	 * `fresh` gives every point a new worker, which returns the memory of the last one, and ends the worker of the single runs.
	 */
	runSweep(jobs: PoolJob[], onPoint?: (i: number, o: RunOutcome) => void, workers?: number, room: ((ahead: number) => boolean) | null = null, fresh = freshPerPoint()): Promise<Ended[]> {
		this.cancel();
		this.clearPoolIdle();
		// workers whose points hand on their solver end with the sweep as well
		const heavy = fresh || jobs.some((j) => j.options.sweep);
		if (heavy) { this.worker?.terminate(); this.worker = null; }
		// the pool size follows the device rule (or the workers toggle), not the job count: WorkerPool.run starts at most
		// min(size, jobs) workers, so a sweep with fewer points reuses the pool instead of recreating it
		const n = workers ?? poolSize(POOL_MAX);
		if (!this.pool || this.pool.size !== n || this.pool.fresh !== fresh) {
			this.pool?.dispose();
			this.pool = new WorkerPool(() => watchCode(new Worker(new URL('./runner.worker.ts', import.meta.url), { type: 'module', name: 'amp-runner-pool' })), n, nowIso, fresh);
		}
		const pool = this.pool;
		pool.room = room;
		pool.held = () => this.held();
		pool.measured = workers === undefined;   // a number set by hand is kept
		if (this.next) EngineClient.large = new Set(jobs.map((j) => j.specText));
		const all = jobs.map((j) => ({ ...j, options: { ...this.memory(j.options), ...(EngineClient.large.has(j.specText) ? { anyway: true } : {}) } }));
		this.next = false;
		return pool.run(all, onPoint, false).then((out) => {
			// after a sweep with a new worker per point the last one goes at once, with its matrices
			if (heavy && this.pool === pool && !pool.busy) { pool.dispose(); this.pool = null; return out; }
			// idle workers are released POOL_IDLE_MS after the sweep (unless another sweep started meanwhile)
			if (this.pool === pool && !pool.busy) {
				this.clearPoolIdle();
				this.poolIdle = setTimeout(() => {
					this.poolIdle = null;
					if (this.pool === pool && !pool.busy) { pool.dispose(); this.pool = null; }
				}, POOL_IDLE_MS);
			}
			return out;
		});
	}

	/** The caller of runSweep has room for more points (see WorkerPool.room). */
	wakeSweep(): void {
		this.pool?.wake();
	}

	private clearPoolIdle(): void {
		if (this.poolIdle !== null) { clearTimeout(this.poolIdle); this.poolIdle = null; }
	}

	dispose(): void {
		this.clearPoolIdle();
		this.worker?.terminate();
		this.worker = null;
		this.pool?.dispose();
		this.pool = null;
	}
}
