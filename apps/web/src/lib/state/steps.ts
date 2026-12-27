// SPDX-License-Identifier: GPL-3.0-or-later
// Steps of a run as the Progress tab shows them. The engine only reports stages while it works: it does not close a
// stage, some physics report nothing, and some fractions are fixed marks. So the state of a step is set here:
// - a step is done when a later one begins or the run delivers its result; failed when the run ends in it; skipped
//   when the run ends before it; cancelled when the user stops it; a sweep is partial when some points have no result
// - a fraction is shown only when the engine counts something: the same stage came again with a larger fraction
// - the names are plain words; the stage as the engine calls it is in `tip`
import type { RunOutcome } from '../engine/client';

export type StepState = 'waiting' | 'running' | 'done' | 'failed' | 'skipped' | 'cancelled' | 'partial';
/** state as the tab shows it; for a partial sweep the number of points that failed */
export const stateText = (s: Step): string => (s.state === 'partial' ? `${s.failed} failed` : s.state);
export interface Step { key: string; label: string; state: StepState; /** 0..1, null = not known */ frac: number | null; note: string; tip: string; ts: string; /** a sweep: points that failed */ failed?: number }

const STAGE: Readonly<Record<string, string>> = { model: 'setting up', assemble: 'assembling', factor: 'factorizing', solve: 'solving', done: '' };
const words = (stage: string, rest: string) => [Object.hasOwn(STAGE, stage) ? STAGE[stage]! : stage, rest].filter(Boolean).join(', ');

/** message of the runner before the solve: physics in solve order, those solved as one system together */
export const orderMsg = (groups: string[][]): string => groups.map((g) => g.join('+')).join(' ');
const orderOf = (msg: string | undefined): string[][] => (msg ? msg.split(' ').map((g) => g.split('+')) : [[]]);

export class RunSteps {
	steps: Step[];
	private groups: string[][] = [[]];
	private last = new Map<string, { stage: string; frac: number }>();
	private name: (pid: string) => string;
	private show: (r: RunSteps) => void;
	private notes: string[] = [];

	/** `name`: plain name of a physics of the model */
	constructor(show: (r: RunSteps) => void, name: (pid: string) => string, solve = true) {
		this.show = show;
		this.name = name;
		this.steps = [this.step('parse', 'Read the model', 'running'), this.step('mesh', 'Build the mesh')];
		if (solve) this.steps.push(this.step('solve', 'Solve'));
		show(this);
	}
	private step(key: string, label: string, state: StepState = 'waiting'): Step { return { key, label, state, frac: null, note: '', tip: '', ts: '' }; }
	private at(key: string): Step | undefined { return this.steps.find((s) => s.key === key); }

	/** step k runs: those before it are done, those after it wait */
	private run(k: number, ts: string): void {
		this.steps.forEach((s, i) => {
			if (i < k) this.close(s, 'done');
			else if (i === k) { if (s.state !== 'running') { s.state = 'running'; s.ts = ts; } }
			else s.state = 'waiting';
		});
	}
	private close(s: Step, state: StepState): void {
		if (s.state === 'done' && state === 'done') return;
		s.state = state;
		s.frac = null;
		if (s.key.startsWith('solve') && state === 'done') s.note = '';
	}

	event(stage: string, frac: number, msg: string | undefined, ts: string): void {
		const tip = `${stage}${msg ? `: ${msg}` : ''}`;
		if (stage === 'parse' || stage === 'mesh') {
			const k = this.steps.findIndex((s) => s.key === stage), s = this.steps[k]!;
			this.run(k, ts);
			s.ts = ts;
			s.tip = tip;
			if (frac >= 1) { this.close(s, 'done'); if (stage === 'mesh') s.note = (msg ?? '').split(',')[0]!; }
		} else if (stage === 'prepare') {
			if (msg) this.notes.push(msg);
			let s = this.at('prepare');
			if (!s) { s = this.step('prepare', 'Prepare the inputs', 'done'); s.ts = ts; this.steps.splice(this.steps.findIndex((x) => x.key === 'mesh') + 1, 0, s); }
			s.note = this.notes.join('; ');
			s.tip = `prepare: ${this.notes.join('\n')}`;
		} else if (stage === 'order') {
			this.groups = orderOf(msg);
			const k = this.steps.findIndex((s) => s.key.startsWith('solve'));
			this.steps.splice(k, this.steps.length - k, ...this.groups.map((g, i) => this.step(`solve${i}`, g.length ? `Solve: ${g.map(this.name).join(' + ')}` : 'Solve')));
			this.run(k, ts);
			this.steps[k]!.tip = this.groups[0]!.join(' + ');
		} else {
			// a study of several physics puts the physics id in front of its message
			const m = /^([^:\s]+)(?:: ([\s\S]*))?$/.exec(msg ?? '');
			const g = m ? this.groups.findIndex((x) => x.includes(m[1]!)) : -1;
			const several = this.groups.length > 1 || this.groups[0]!.length > 1;
			const first = this.steps.findIndex((s) => s.key.startsWith('solve'));
			if (first < 0) return;
			const i = several && g >= 0 ? g : 0, s = this.steps[first + i]!;
			this.run(first + i, ts);
			const id = several && g >= 0 ? m![1]! : '';
			const prev = this.last.get(id);
			if (prev?.stage !== stage) s.frac = null;
			else if (frac > prev.frac) s.frac = Math.min(1, frac);
			else if (frac < prev.frac) s.frac = null;
			this.last.set(id, { stage, frac });
			s.tip = tip;
			s.note = words(stage, several && g >= 0 ? (m![2] ?? '') : (msg ?? ''));
			// the end of one physics; two physics solved together end with the system
			if (stage === 'done' && this.groups[i]!.length < 2) {
				if (i + 1 < this.groups.length) this.run(first + i + 1, ts);
				else this.close(s, 'done');
			}
		}
		this.show(this);
	}

	/** end of the run */
	finish(o: Pick<RunOutcome, 'kind'>): void {
		for (const s of this.steps) {
			if (o.kind === 'result' || o.kind === 'meshed') this.close(s, 'done');
			else if (s.state === 'running') this.close(s, o.kind === 'cancelled' ? 'cancelled' : 'failed');
			else if (s.state === 'waiting') this.close(s, 'skipped');
		}
		this.show(this);
	}
	/** the step at work, for one line of text */
	get current(): Step | undefined { return this.steps.find((s) => s.state === 'running'); }
}

/** A sweep: the count of finished points, then one step per point with the step it is at. */
export class SweepSteps {
	steps: Step[];
	private inner: RunSteps[];
	private show: (r: SweepSteps) => void;
	private ended = 0;
	private failed = 0;
	constructor(show: (r: SweepSteps) => void, name: (pid: string) => string, points: string[]) {
		this.show = show;
		const row = (key: string, label: string, state: StepState): Step => ({ key, label, state, frac: null, note: '', tip: '', ts: '' });
		this.steps = [row('sweep', 'Sweep', 'running'), ...points.map((p, i) => row(`p${i}`, `Point ${i + 1}: ${p}`, 'waiting'))];
		this.inner = points.map(() => new RunSteps(() => {}, name));
		this.count();
	}
	private count(): void {
		const n = this.steps.length - 1, s = this.steps[0]!;
		s.frac = s.state === 'running' && n ? this.ended / n : null;
		const of = (x: StepState) => this.steps.slice(1).filter((p) => p.state === x).length;
		s.failed = this.failed;
		s.note = [`${of('done')} of ${n} points solved`, ...(['failed', 'cancelled', 'skipped'] as const).filter(of).map((x) => `${of(x)} ${x}`)].join(', ');
		this.show(this);
	}
	event(i: number, stage: string, frac: number, msg: string | undefined, ts: string): void {
		const s = this.steps[i + 1]!, r = this.inner[i]!;
		r.event(stage, frac, msg, ts);
		if (s.state === 'waiting') { s.state = 'running'; s.ts = ts; if (!this.steps[0]!.ts) this.steps[0]!.ts = ts; }
		const c = r.current;
		if (c) { s.note = [c.label, c.note].filter(Boolean).join(', '); s.frac = c.frac; s.tip = c.tip; }
		this.show(this);
	}
	point(i: number, o: Pick<RunOutcome, 'kind'> & { message?: string; reasons?: string[] }): void {
		const s = this.steps[i + 1]!;
		if (s.state !== 'waiting' && s.state !== 'running') return;
		if (o.kind === 'cancelled') { s.state = s.state === 'running' ? 'cancelled' : 'skipped'; s.frac = null; this.count(); return; }
		this.ended++;
		s.frac = null;
		s.state = o.kind === 'result' ? 'done' : 'failed';
		s.note = o.kind === 'result' ? '' : (o.message ?? o.reasons?.join('; ') ?? '');
		s.tip = s.note;
		if (o.kind !== 'result') this.failed++;
		this.count();
	}
	finish(cancelled = false): void {
		for (const s of this.steps.slice(1)) if (s.state === 'running') { s.state = 'cancelled'; s.frac = null; } else if (s.state === 'waiting') s.state = 'skipped';
		this.steps[0]!.state = cancelled ? 'cancelled' : this.ended && this.failed === this.ended ? 'failed' : this.failed ? 'partial' : 'done';
		this.count();
	}
}
