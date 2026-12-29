// SPDX-License-Identifier: GPL-3.0-or-later
// Client of the post worker: probes are coalesced (one in flight, the latest pending one replaces older ones).
import type { Mesh } from '@amp/spec/types';
import type { Field2D, RefinedDisplay } from './field2d';
import type { FromPost, ToPost } from './post.worker';
import { noteFailure, watchCode } from '../shell/code-gone.ts';

type ProbeHit = Extract<FromPost, { type: 'probe' }>;
type WithoutReq<T> = T extends unknown ? Omit<T, 'req'> : never;

export type PostWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;

/**
 * A dead worker answers nothing. An error is reported by its event; a worker that ends without one (killed for memory,
 * terminated) is noticed by a lock it holds for its whole life: the browser frees the lock when the worker ends, and
 * only then does this side get it. No time limit, so a slow evaluation is never taken for a dead worker. Either way
 * every pending call fails, and the next call starts a new worker with the mesh and fields of the old one.
 */
export class PostClient {
	private w: PostWorker | null = null;
	private closed = false;
	private readonly make: (name: string) => PostWorker;
	/** the end of the worker would be noticed: only then may other work wait for its answers */
	watched = false;
	/** what a new worker needs before the next call, in this order */
	private mesh: ToPost | null = null;
	private pair: ToPost | null = null;
	private field: ToPost | null = null;
	private req = 0;
	private waiting = new Map<number, (m: FromPost) => void>();
	private probeBusy = false;
	private probeNext: { x: number; y: number; cb: (h: ProbeHit) => void } | null = null;

	constructor(make: (name: string) => PostWorker = (name) => watchCode(new Worker(new URL('./post.worker.ts', import.meta.url), { type: 'module', name }))) {
		this.make = make;
		this.start();
	}

	private start(): PostWorker {
		const name = `amp-post-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, w = this.make(name);
		this.w = w;
		w.onerror = (ev) => this.died(w, (ev as ErrorEvent).message);
		w.onmessageerror = () => this.died(w, 'unreadable answer');
		w.onmessage = (ev: MessageEvent<FromPost>) => {
			const m = ev.data;
			if (m.type === 'alive') {
				this.watched = this.w === w;
				void navigator.locks.request(name, () => this.died(w, 'it ended without a message')).catch(() => { if (this.w === w) this.watched = false; });
				return;
			}
			if (m.type === 'error' && noteFailure(m.message)) m.message = 'a part of the page could not be loaded';
			const f = this.waiting.get(m.req);
			if (f) { this.waiting.delete(m.req); f(m); }
		};
		for (const m of [this.mesh, this.pair, this.field]) if (m) w.postMessage(m, []);
		return w;
	}

	private died(w: PostWorker, why: string) {
		if (this.w !== w) return;
		this.w = null;
		this.watched = false;
		w.terminate();
		this.displays.clear();
		const calls = [...this.waiting];
		this.waiting.clear();
		for (const [req, f] of calls) f({ type: 'error', req, message: `the evaluation worker stopped (${why || 'worker error'})` });
	}

	private send(m: ToPost) { if (!this.closed) (this.w ?? this.start()).postMessage(m, []); }
	/** state the worker keeps: noted first, so that a worker started for it gets it once */
	private keep(k: 'mesh' | 'pair' | 'field', m: ToPost) {
		this[k] = m;
		if (this.w) this.send(m);
	}

	setMesh(mesh: Mesh) { this.displays.clear(); this.pair = this.field = null; this.keep('mesh', { type: 'mesh', mesh }); }
	setField(field: (Field2D & { comp: number }) | null) { this.keep('field', { type: 'field', field }); }
	/** Keep the Re / Im pair of the shown complex field in the worker (once per pair / step; hover reads it by `key`). */
	setPair(key: number, pair: { re: Field2D; im: Field2D } | null) { this.keep('pair', { type: 'pair', key, pair }); }

	probe(x: number, y: number, cb: (h: ProbeHit) => void) {
		if (this.probeBusy) { this.probeNext = { x, y, cb }; return; }
		this.probeBusy = true;
		const req = ++this.req;
		this.waiting.set(req, (m) => {
			this.probeBusy = false;
			if (m.type === 'probe') cb(m);
			const n = this.probeNext;
			this.probeNext = null;
			if (n) this.probe(n.x, n.y, n.cb);
		});
		this.send({ type: 'probe', req, x, y });
	}

	call<T extends FromPost['type']>(m: WithoutReq<Extract<ToPost, { req: number }>>): Promise<Extract<FromPost, { type: T }>> {
		const req = ++this.req;
		return new Promise((res, rej) => {
			this.waiting.set(req, (r) => (r.type === 'error' ? rej(new Error(r.message)) : res(r as Extract<FromPost, { type: T }>)));
			this.send({ ...m, req } as ToPost);
		});
	}

	/** Refined display of the current 2D mesh at level r, built in the worker (cached per mesh and r). */
	private displays = new Map<number, Promise<RefinedDisplay>>();
	display(r: number): Promise<RefinedDisplay> {
		let p = this.displays.get(r);
		if (!p) {
			p = this.call<'display'>({ type: 'display', r }).then((m) => ({ r: m.r, np: m.np, nT: m.nT, pos: m.pos, bary: m.bary, reg: m.reg, sub: m.sub, c0: m.c0 }));
			this.displays.set(r, p);
		}
		return p;
	}

	dispose() { const w = this.w; this.closed = true; this.w = null; this.watched = false; w?.terminate(); }
}
