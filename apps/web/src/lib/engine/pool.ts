// SPDX-License-Identifier: GPL-3.0-or-later
// Pool of runner workers for parametric sweeps (lane E8, DevLog-054): N workers (C6 runner, the same worker as
// EngineClient), each solving one sweep point at a time; points are handed out in sweep order and outcomes are
// delivered in sweep order (a point that finishes early waits for the earlier ones), so a caller sees the same
// sequence as a serial loop over EngineClient.run. Every point is an independent run of the same deterministic code,
// so its solution is identical to the serial run's. Cancel = C6 `cancel` to every in-flight run, then the workers are
// terminated after 500 ms without an answer (as EngineClient). The worker factory is injected (tests use mock workers).
import type { Mesh } from '@amp/spec/types';
import type { FromRunner, RunOptions } from './protocol';
import type { RunHandlers, RunOutcome } from './client';
import { memoryLimit } from '../state/memory-limit.ts';

/** The part of a Worker the pool uses. */
export interface WorkerLike {
	postMessage(m: unknown): void;
	terminate(): void;
	onmessage: ((ev: MessageEvent) => void) | null;
	onerror: ((ev: ErrorEvent) => void) | null;
}
export type WorkerFactory = () => WorkerLike;

/** One sweep point: the spec text of the run, its options and its handlers (progress / mesh of that point). */
export interface PoolJob {
	specText: string;
	options: RunOptions;
	handlers?: RunHandlers;
}

/** Upper bound of pool workers (each worker holds its own engine, mesh and factor: memory grows with N). */
export const POOL_MAX = 4;

/**
 * Number of workers for `jobs` points: min(jobs, POOL_MAX, logical cores - 1, device memory in GB / 2), at least 1.
 * `hardwareConcurrency` and `deviceMemory` (Chrome, rounded, capped at 8) default to the browser's values.
 */
export function poolSize(jobs: number, hardwareConcurrency?: number, deviceMemoryGB?: number): number {
	const nav = (globalThis as { navigator?: { hardwareConcurrency?: number; deviceMemory?: number } }).navigator;
	const hc = hardwareConcurrency ?? nav?.hardwareConcurrency ?? 2;
	const mem = deviceMemoryGB ?? nav?.deviceMemory;
	let n = Math.min(jobs, POOL_MAX, Math.max(1, hc - 1));
	if (typeof mem === 'number' && mem > 0) n = Math.min(n, Math.max(1, Math.floor(mem / 2)));
	return Math.max(1, n);
}

/**
 * A fresh worker for every sweep point on a device that reports 2 GB of memory or less (Chrome's `deviceMemory`): the
 * solver memory of earlier points stays with a worker until its garbage collection runs, which made a 16-point sweep
 * peak about 200 MB higher. Other devices keep their workers, which saves the start of the engine at each point.
 */
export function freshPerPoint(deviceMemoryGB?: number): boolean {
	const mem = deviceMemoryGB ?? (globalThis as { navigator?: { deviceMemory?: number } }).navigator?.deviceMemory;
	return typeof mem === 'number' && mem > 0 && mem <= 2;
}

/** The page with all its workers is to stay below the limit of the visitor (state/memory-limit.ts); this much of it takes the page itself, bytes. */
export const PAGE_OWN = 3e8;
/** From this much memory per point on, every point gets a fresh worker, ended with the point: a used one keeps up to twice the memory of a run. */
const HEAVY_BYTES = 3e8;
/** Memory of one sweep point (bytes), from its mesh. Measured 2026-12-27 on 3D solids of 6000 to 11000 nodes: 52 to 67 kB per node; 2D is lighter. */
export const pointBytes = (mesh: { dim: number; nodes: ArrayLike<number> }): number => (mesh.nodes.length / mesh.dim) * (mesh.dim === 3 ? 6e4 : 1e4);
/** Points of that memory that fit at once, beside `held` bytes of results that the page keeps of other studies. */
export const pointsAtOnce = (bytes: number, held = 0): number => Math.max(1, Math.floor((memoryLimit() - PAGE_OWN - held) / bytes));

/** How a point ended, without its solution. */
export type Ended = Pick<RunOutcome, 'kind' | 'ms'>;

interface Slot {
	w: WorkerLike;
	job: number;
	id: string;
	t0: number;
	meshed: boolean;
}

let seq = 0;

export class WorkerPool {
	private readonly factory: WorkerFactory;
	private readonly now: () => string;
	private slots: Slot[] = [];
	private idle: WorkerLike[] = [];
	private live: WorkerLike[] = [];
	private batch: { jobs: PoolJob[]; out: (RunOutcome | Ended | undefined)[]; keep: boolean; next: number; emitted: number; given: Set<number>; onPoint?: (i: number, o: RunOutcome) => void; done: (o: Ended[]) => void; t0: number } | null = null;
	readonly size: number;
	/** each point gets a new worker (freshPerPoint) */
	readonly fresh: boolean;
	/** false: no further point starts for now (the argument counts the points started and not yet handed over); the
	 *  caller calls wake() when that may have changed. A sweep that solves faster than its points are read waits here. */
	room: ((ahead: number) => boolean) | null = null;
	/** true: the first point runs alone until its mesh tells how many fit into the memory (pointsAtOnce) */
	measured = false;
	/** bytes of the results that the page keeps of other studies, asked each time a worker could be added */
	held: () => number = () => 0;
	/** memory of a point of this batch, from the largest mesh so far; null: not known yet */
	private bytes: number | null = null;
	/** points with the option `sweep`: every worker takes a part of the range, [next, end), from its front; one that is through takes over the
	 *  rear half of the longest part left. Neighbours then follow each other in a worker, which starts from what it solved before. */
	private parts: Map<WorkerLike, [number, number]> | null = null;

	constructor(factory: WorkerFactory, size: number, now: () => string = () => new Date().toISOString(), fresh = false) {
		this.fresh = fresh;
		this.factory = factory;
		this.size = Math.max(1, Math.floor(size));
		this.now = now;
	}

	get busy(): boolean {
		return this.batch !== null;
	}

	/**
	 * Run all jobs; resolves with the outcomes in job order. onPoint(i, outcome) is called in job order (outcome i
	 * after outcomes 0 .. i-1; points that run in parts of a range are delivered as they end). A running batch is cancelled first. `keep` false: a solution is let go once onPoint has
	 * it, and the result says only how each point ended (a long sweep would otherwise hold every solution to its end).
	 */
	run(jobs: PoolJob[], onPoint: ((i: number, o: RunOutcome) => void) | undefined, keep: false): Promise<Ended[]>;
	run(jobs: PoolJob[], onPoint?: (i: number, o: RunOutcome) => void): Promise<RunOutcome[]>;
	run(jobs: PoolJob[], onPoint?: (i: number, o: RunOutcome) => void, keep = true): Promise<Ended[]> {
		this.cancel();
		return new Promise((done) => {
			this.bytes = null;
			this.parts = jobs.length && jobs.every((j) => j.options.sweep) ? new Map() : null;
			this.batch = { jobs, out: new Array(jobs.length), keep, next: 0, emitted: 0, given: new Set(), ...(onPoint ? { onPoint } : {}), done, t0: performance.now() };
			if (!jobs.length) return this.finish(this.batch);
			// in parts the others start once the first says how many fit
			const n = this.parts && this.measured ? 1 : Math.min(this.size, jobs.length);
			while (this.live.length < n) this.spawn();
			for (const w of [...this.idle]) this.dispatch(w);
		});
	}

	/** Cancel the batch: in-flight runs get C6 `cancel`, pending ones never start; all unfinished points are 'cancelled'. */
	cancel(): void {
		const b = this.batch;
		if (!b) return;
		this.batch = null;
		const ms = performance.now() - b.t0;
		const running = this.slots;
		this.slots = [];
		for (const s of running) s.w.postMessage({ type: 'cancel', id: s.id, ts: this.now() });
		// workers with a cancelled run leave the pool at once and are terminated after 500 ms (the run stops at its next
		// signal check; a module that does not poll its signal cannot hold a worker); idle workers stay for the next batch
		const ws = running.map((s) => s.w);
		this.live = this.live.filter((w) => !ws.includes(w));
		this.idle = this.idle.filter((w) => !ws.includes(w));
		for (const w of ws) { w.onmessage = null; w.onerror = null; }
		if (ws.length) setTimeout(() => { for (const w of ws) w.terminate(); }, 500);
		for (let i = 0; i < b.jobs.length; i++) if (!b.out[i]) b.out[i] = { kind: 'cancelled', ms };
		this.emit(b);
		b.done(b.out as Ended[]);
	}

	/** Terminate every worker. */
	dispose(): void {
		this.cancel();
		for (const w of this.live) w.terminate();
		this.live = [];
		this.idle = [];
	}

	/** Start points on the idle workers (as far as `room` allows). */
	wake(): void {
		for (const w of [...this.idle]) this.dispatch(w);
	}

	private spawn(): void {
		const w = this.factory();
		w.onmessage = (ev: MessageEvent) => this.onMessage(w, ev.data as FromRunner);
		w.onerror = (ev: ErrorEvent) => {
			const s = this.slots.find((x) => x.w === w);
			// the worker is unusable after an uncaught error: drop it, start a fresh one for the remaining points
			this.live = this.live.filter((x) => x !== w);
			this.idle = this.idle.filter((x) => x !== w);
			w.terminate();
			if (s) this.complete(s, { kind: 'error', message: ev.message || 'worker error', stage: 'worker', ms: performance.now() - s.t0 });
			const b = this.batch;
			if (b && b.next < b.jobs.length) { this.spawn(); this.dispatch(this.idle[this.idle.length - 1]!); }
		};
		this.live.push(w);
		this.idle.push(w);
	}

	/** The next point of worker w when the points run in parts; -1: none is left. */
	private nextOfPart(w: WorkerLike, n: number): number {
		const parts = this.parts!;
		let own = parts.get(w);
		if (!own || own[0] >= own[1]) {
			if (!parts.size) own = [0, n];
			else {
				const long = [...parts.values()].reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)), mid = long[0] + ((long[1] - long[0]) >> 1);
				own = [mid, long[1]];
				long[1] = mid;
			}
			parts.set(w, own);
		}
		return own[0] < own[1] ? own[0]++ : -1;
	}

	private dispatch(w: WorkerLike): void {
		const b = this.batch;
		if (this.measured && this.slots.length >= (this.bytes === null ? 1 : pointsAtOnce(this.bytes, this.held()))) return;
		if (!b || b.next >= b.jobs.length || (this.room && !this.room(b.next - b.emitted))) return;
		const job = this.parts ? this.nextOfPart(w, b.jobs.length) : b.next;
		b.next++;
		const id = `p${++seq}`;
		this.idle = this.idle.filter((x) => x !== w);
		this.slots.push({ w, job, id, t0: performance.now(), meshed: false });
		const j = b.jobs[job]!;
		w.postMessage({ type: 'run', id, specText: j.specText, options: j.options, ts: this.now() });
	}

	/** the last mesh of each worker, for points that share it */
	private meshes = new WeakMap<WorkerLike, { mesh: Mesh; quality: Float64Array }>();
	private onMessage(w: WorkerLike, m: FromRunner): void {
		if (m.type === 'mesh') this.meshes.set(w, { mesh: m.mesh, quality: m.quality });
		const s = this.slots.find((x) => x.w === w && x.id === m.id);
		const b = this.batch;
		if (!s || !b) return;
		const h = b.jobs[s.job]!.handlers ?? {};
		const ms = performance.now() - s.t0;
		if (m.type === 'progress') {
			// the solver of a point says what it takes
			if (m.more?.bytes && this.measured && this.parts) { this.bytes = Math.max(this.bytes ?? 0, m.more.bytes); this.more(b.jobs.length - b.next); }
			h.progress?.(m.stage, m.frac, m.msg, m.ts, m.more);
		}
		else if (m.type === 'mesh' || m.type === 'mesh-again') {
			const { mesh, quality } = this.meshes.get(w)!;
			s.meshed = true;
			if (this.measured && !this.parts) { this.bytes = Math.max(this.bytes ?? 0, pointBytes(mesh)); this.wake(); }
			h.mesh?.(mesh, quality, m.ms, m.source);
			if (b.jobs[s.job]!.options.meshOnly) this.complete(s, { kind: 'meshed', ms });
		} else if (m.type === 'result') this.complete(s, { kind: 'result', solution: m.solution, ms });
		else if (m.type === 'unavailable') this.complete(s, { kind: 'unavailable', reasons: m.reasons, ms });
		else if (m.type === 'error') this.complete(s, { kind: 'error', message: m.message, ...(m.stage ? { stage: m.stage } : {}), ms });
	}

	private complete(s: Slot, o: RunOutcome): void {
		const b = this.batch;
		this.slots = this.slots.filter((x) => x !== s);
		if (!b) return;
		b.out[s.job] = o;
		b.jobs[s.job]!.handlers?.done?.(o);
		if (this.live.includes(s.w)) {
			let w = s.w;
			const heavy = this.measured && !this.parts && (this.bytes ?? 0) > HEAVY_BYTES, more = b.next < b.jobs.length;
			if (heavy || (this.fresh && more)) {
				this.live = this.live.filter((x) => x !== w);
				w.onmessage = null;
				w.onerror = null;
				w.terminate();
				// after the last point no heavy worker stays: the next sweep would start on top of its memory
				if (more) { this.spawn(); w = this.idle[this.idle.length - 1]!; }
			} else this.idle.push(w);
			if (this.live.includes(w)) this.dispatch(w);
		}
		this.emit(b);
		if (b.emitted === b.jobs.length) this.finish(b);
		else if ((this.room || this.measured) && this.batch === b) this.wake();
	}

	/** Workers for further parts of the range, as many as there is memory for. */
	private more(left: number): void {
		const n = Math.min(this.size, pointsAtOnce(this.bytes!, this.held())) - this.slots.length;
		while (this.idle.length < Math.min(n, left)) this.spawn();
		this.wake();
	}

	/** Deliver outcomes in job order up to the first missing one; those of parts as they come. */
	private emit(b: NonNullable<WorkerPool['batch']>): void {
		if (this.parts) {
			for (let i = 0; i < b.jobs.length; i++) {
				const o = b.out[i] as RunOutcome | undefined;
				if (!o || b.given.has(i)) continue;
				b.given.add(i); b.emitted++;
				if (!b.keep) b.out[i] = { kind: o.kind, ms: o.ms };
				b.onPoint?.(i, o);
			}
			return;
		}
		while (b.emitted < b.jobs.length && b.out[b.emitted]) {
			const i = b.emitted++;
			const o = b.out[i] as RunOutcome;
			if (!b.keep) b.out[i] = { kind: o.kind, ms: o.ms };
			b.onPoint?.(i, o);
		}
	}

	/** Resolve batch b if it is still the current one (an onPoint callback may have cancelled it or started another). */
	private finish(b: WorkerPool['batch']): void {
		if (!b || this.batch !== b) return;
		this.batch = null;
		b.done(b.out as Ended[]);
	}
}
