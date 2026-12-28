// SPDX-License-Identifier: GPL-3.0-or-later
// Values per frequency (or angle) of a run that is still going on (DevLog-092 s.12): the finished steps are joined to a
// solution without fields, so that a line plot reads them by the same path as the finished solution.
import type { Solution, StepResult } from '@amp/spec/types';
import { DRAW_MS } from './convergence.ts';

export interface LiveSteps {
	/** grows with every update */
	seq: number;
	/** steps finished so far, and all of them */
	done: number; of: number;
	/** the newest step */
	k: number;
	/** study that is solved, null: the first; specification it was started with */
	study: string | null; spec: string;
	/** all steps, the single values of the finished ones, no field */
	solution: Solution;
}

/** The finished steps of one run on their way to the plots, handed on together, at most every DRAW_MS. */
export class StepFeed {
	private queue: StepResult[] = [];
	private done = new Set<number>();
	private seq = 0;
	private scalars: Solution['scalars'] = {};
	private timer: ReturnType<typeof setTimeout> | null = null;
	private last = -Infinity;
	private head: Pick<LiveSteps, 'study' | 'spec'>;
	private meshHash: () => string;
	private put: (v: LiveSteps) => void;
	constructor(head: Pick<LiveSteps, 'study' | 'spec'>, meshHash: () => string, put: (v: LiveSteps) => void) { this.head = head; this.meshHash = meshHash; this.put = put; }

	take(s: StepResult): void {
		this.queue.push(s);
		this.timer ??= setTimeout(() => { this.timer = null; this.flush(); }, Math.max(0, this.last + DRAW_MS - performance.now()));
	}
	/** the run is over: what came last is shown too */
	close(): void { this.stop(); if (this.queue.length) this.flush(); }
	stop(): void { if (this.timer !== null) clearTimeout(this.timer); this.timer = null; }

	private flush(): void {
		this.last = performance.now();
		const s = this.queue.at(-1)!;
		this.scalars = { ...this.scalars };
		for (const q of this.queue) { Object.assign(this.scalars, q.scalars); this.done.add(q.k); }
		this.queue = [];
		const { kind, unit, name } = s;
		this.put({
			...this.head, seq: ++this.seq, done: this.done.size, of: s.values.length, k: s.k,
			solution: {
				meshHash: this.meshHash(), fields: [], scalars: this.scalars, timing: {}, stats: { dof: 0, solver: '' }, run: {} as Solution['run'],
				steps: { kind, unit, values: Float64Array.from(s.values), ...(name !== undefined ? { name } : {}) }
			}
		});
	}
}
