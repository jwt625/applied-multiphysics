// SPDX-License-Identifier: GPL-3.0-or-later
// Iterations of a run for the Convergence tab (DevLog-092): the parts that the runner sends while it solves are joined
// here, so that a failed or cancelled run keeps its curves; a finished one brings the whole record in its solution.
import type { ConvergenceCurve, ConvergencePart } from '@amp/spec/types';

/** `curves` with the new parts, as new objects (the plots compare by identity). */
export function joinParts(curves: readonly ConvergenceCurve[], parts: readonly ConvergencePart[]): ConvergenceCurve[] {
	const out = [...curves];
	for (const p of parts) {
		const c = out[p.index];
		if (!c && p.from) continue;   // the start of this curve never came
		out[p.index] = {
			...p.head,
			x: [...(c?.x.slice(0, p.from) ?? []), ...p.x], y: [...(c?.y.slice(0, p.from) ?? []), ...p.y],
			solves: [...(c?.solves.slice(0, p.solvesFrom) ?? []), ...p.solves]
		};
	}
	return out;
}

type Kind = ConvergenceCurve['kind'];
export type Slot = Pick<ConvergenceCurve, 'kind' | 'name' | 'quantity' | 'unit'> & { physics?: string };
export interface Range { x: [number, number]; y: [number, number] }
/** What the plots of a run show: `live` is the followed sweep point, -1 for a single run. */
export interface CurveView {
	points: ReadonlyMap<number, ConvergenceCurve[]>; live: number; study: string;
	/** every curve that appeared in the run, in order: each keeps its place in the plots and the legend */
	slots: readonly Slot[];
	/** axis ranges over all points of the run */
	ranges: Readonly<Partial<Record<Kind, Range>>>;
}
export const NO_CURVES: CurveView = { points: new Map(), live: -1, study: '', slots: [], ranges: {} };

/** The end of an axis that counts: 10, 20, 50, 100, 200 ... */
export function countEnd(n: number): number {
	const d = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(1, n))));
	return [1, 2, 5, 10].map((k) => k * d).find((v) => v >= n)!;
}
/** `r` widened by a point: whole decades upwards and downwards, iteration counts in steps; the same object when it holds the point. */
export function widen(r: Range | undefined, x: number, y: number): Range | undefined {
	const okY = y > 0 && Number.isFinite(y);
	if (r && x <= r.x[1] && (!okY || (y >= r.y[0] && y <= r.y[1]))) return r;
	if (!r && !okY) return r;
	const lo = okY ? 10 ** Math.floor(Math.log10(y)) : r!.y[0], hi = okY ? 10 ** Math.ceil(Math.log10(y)) : r!.y[1];
	return { x: [0, Math.max(r?.x[1] ?? 0, countEnd(x))], y: [Math.min(r?.y[0] ?? lo, lo), Math.max(r?.y[1] ?? hi, hi === lo ? 10 * hi : hi)] };
}

/** The axes of a run that is over: x ends just behind its longest point, the same for all points of a sweep. */
export function endAtData(ranges: CurveView['ranges'], points: CurveView['points']): CurveView['ranges'] {
	const end: Partial<Record<Kind, number>> = {};
	for (const cs of points.values()) for (const c of cs) if (c?.x.length) end[c.kind] = Math.max(end[c.kind] ?? 0, c.x.at(-1)!);
	return Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, end[k as Kind] ? { ...r, x: [0, 1.02 * end[k as Kind]!] } : r]));
}

/** Plots of the run in which some solve did not reach its tolerance, or a step failed. */
export function missedKinds(points: CurveView['points']): Set<Kind> {
	const out = new Set<Kind>();
	for (const cs of points.values()) for (const c of cs) if (c?.solves.some((s) => s.ok === false)) out.add(c.kind);
	return out;
}

/** Shortest time between two updates of the plots, ms. */
export const DRAW_MS = 100;

/**
 * The curves of one run on their way to the plots. Parts are collected and handed on together, at most every DRAW_MS.
 * With several sweep points at once one of them is followed to its end, shown once more complete, and then the newest
 * one at work that was not shown yet: no point comes back.
 */
export class CurveFeed {
	private view: CurveView;
	private queue: Array<{ point: number; parts: readonly ConvergencePart[] }> = [];
	private ended = new Set<number>();
	private seen = new Set<number>();
	private endShown = false;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private last = -Infinity;
	private put: (v: CurveView) => void;
	constructor(study: string, put: (v: CurveView) => void) { this.view = { ...NO_CURVES, study }; this.put = put; put(this.view); }

	take(parts: readonly ConvergencePart[], point = -1): void { this.queue.push({ point, parts }); this.plan(); }
	/** the point is solved, or failed */
	end(point: number): void { this.ended.add(point); this.plan(); }
	/** the run is over: everything is shown now */
	close(): void { if (this.queue.length) this.flush(); this.stop(); }
	stop(): void { if (this.timer !== null) clearTimeout(this.timer); this.timer = null; }

	private plan(): void {
		this.timer ??= setTimeout(() => { this.timer = null; this.flush(); }, Math.max(0, this.last + DRAW_MS - performance.now()));
	}
	flush(): void {
		this.last = performance.now();
		const v = this.view, points = new Map(v.points), slots = [...v.slots], ranges = { ...v.ranges };
		for (const { point, parts } of this.queue) {
			points.set(point, joinParts(points.get(point) ?? [], parts));
			for (const p of parts) {
				const h = p.head;
				if (!slots.some((q) => same(q, h))) slots.push({ kind: h.kind, name: h.name, quantity: h.quantity, unit: h.unit, ...(h.physics ? { physics: h.physics } : {}) });
				let g = ranges[h.kind];
				p.x.forEach((x, i) => { g = widen(g, x, p.y[i]!); });
				if (g) { for (const q of p.solves) if (q.tol !== undefined) g = widen(g, 0, q.tol); ranges[h.kind] = g!; }
			}
		}
		this.queue = [];
		let live = v.live;
		const fresh = [...points.keys()].filter((k) => k >= 0 && !this.seen.has(k) && !this.ended.has(k) && points.get(k)!.some((c) => c?.x.length));
		if (live < 0 || (this.ended.has(live) && this.endShown)) {
			if (fresh.length) { live = Math.max(...fresh); this.seen.add(live); this.endShown = false; }
		} else if (this.ended.has(live)) { this.endShown = true; if (fresh.length) this.plan(); }
		this.view = { ...v, points, slots, ranges, live };
		this.put(this.view);
	}
}
const same = (a: Slot, b: Slot): boolean => a.kind === b.kind && a.name === b.name && (a.physics ?? '') === (b.physics ?? '');
/** The curves of a point in the places of the run; one without points yet is empty. */
export const inSlots = (slots: readonly Slot[], curves: readonly ConvergenceCurve[]): ConvergenceCurve[] => slots.map((q) => curves.find((c) => same(c, q)) ?? { ...q, x: [], y: [], solves: [] });

export const KINDS = ['nonlinear', 'linear', 'modes', 'ramp', 'time'] as const;
export const KIND_TITLE: Readonly<Record<ConvergenceCurve['kind'], string>> = { nonlinear: 'Nonlinear iterations', linear: 'Linear iterations', modes: 'Mode search', ramp: 'Voltage steps', time: 'Time steps' };
/** Axis of the count of each plot. */
export const COUNT_LABEL: Readonly<Record<ConvergenceCurve['kind'], string>> = { nonlinear: 'nonlinear iterations', linear: 'linear iterations', modes: 'vectors tried', ramp: 'voltage steps tried', time: 'time step' };

export interface CurveSeries {
	name: string; tip: string; x: number[]; y: number[];
	/** tolerance over the same iterations; empty when there is none */
	tol: { x: number[]; y: number[] };
	/** last iterations of solves that did not reach it */
	missed: { x: number[]; y: number[] };
	/** where the k-th drawn point belongs, in words */
	where: (k: number) => string;
}

/** A curve as line pieces: one per solve, with a gap (NaN) between two. */
export function curveSeries(c: ConvergenceCurve, physics: (id: string) => string, several: boolean): CurveSeries {
	const x: number[] = [], y: number[] = [], tol = { x: [] as number[], y: [] as number[] }, missed = { x: [] as number[], y: [] as number[] }, at: number[] = [];
	c.solves.forEach((s, k) => {
		const to = c.solves[k + 1]?.from ?? c.x.length;
		if (to <= s.from) return;
		if (k) { x.push(NaN); y.push(NaN); at.push(k); }
		for (let i = s.from; i < to; i++) { x.push(c.x[i]!); y.push(c.y[i]!); at.push(k); }
		if (s.tol !== undefined) {
			// one line as long as the tolerance stays the same
			if (tol.x.length && tol.y.at(-1) !== s.tol) { tol.x.push(NaN); tol.y.push(NaN); }
			tol.x.push(c.x[s.from]!, c.x[to - 1]!); tol.y.push(s.tol, s.tol);
		}
		if (s.ok === false) { missed.x.push(c.x[to - 1]!); missed.y.push(c.y[to - 1]!); }
	});
	const n = c.solves.length, bad = c.solves.filter((s) => s.ok === false).length, who = c.physics ? physics(c.physics) : '';
	const tip = [
		`${who && !several ? `${who}: ` : ''}${c.quantity}`,
		c.kind === 'time' ? '' : c.kind === 'ramp' ? (bad ? `${bad} failed and were tried again with half the size` : '') : `${n} ${c.kind === 'modes' ? (n === 1 ? 'search' : 'searches') : n === 1 ? 'solve' : 'solves'}${bad ? `, ${bad} did not reach the tolerance` : ''}`,
		c.dropped ? `${c.dropped} more solves are not kept, to save memory` : ''
	].filter(Boolean).join('\n');
	const where = (k: number): string => {
		if (c.kind === 'time') return y[k]! > 0 ? `step of ${Number((1 / y[k]!).toPrecision(4))} s` : '';
		if (c.kind === 'ramp') return missed.x.includes(x[k]!) ? 'failed' : '';
		const j = at[k] ?? 0, s = c.solves[j];
		return s ? [n > 1 && !c.dropped ? `${c.kind === 'modes' ? 'search' : 'solve'} ${j + 1} of ${n}` : '', s.at ?? '', s.tol === undefined ? '' : `tolerance ${s.tol < 1e-3 ? s.tol.toExponential() : s.tol}`, s.ok === false ? 'not reached' : ''].filter(Boolean).join(', ') : '';
	};
	return { name: several && who ? `${who}: ${c.name}` : c.name, tip, x, y, tol, missed, where };
}

/** Axis label of the curves of one plot. */
export function yLabelOf(curves: readonly ConvergenceCurve[]): string {
	const q = [...new Set(curves.map((c) => c.quantity))];
	return q.length > 1 ? 'error' : `${q[0] ?? ''}${curves[0] && curves[0].unit !== '1' ? ` (${curves[0].unit})` : ''}`;
}

const cell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
/** All points of all curves, one line each, values as computed. */
export function curvesCsv(curves: readonly ConvergenceCurve[], physics: (id: string) => string): string {
	const rows = ['type,physics,curve,quantity,unit,solve,at,iteration,value,tolerance,reached'];
	for (const c of curves) c.solves.forEach((s, k) => {
		const to = c.solves[k + 1]?.from ?? c.x.length;
		for (let i = s.from; i < to; i++) rows.push([KIND_TITLE[c.kind], c.physics ? physics(c.physics) : '', c.name, c.quantity, c.unit, String(k + 1), s.at ?? '', String(c.x[i]), String(c.y[i]), s.tol === undefined ? '' : String(s.tol), s.ok === null ? '' : s.ok ? 'yes' : 'no'].map(cell).join(','));
	});
	return `${rows.join('\n')}\n`;
}
