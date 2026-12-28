// SPDX-License-Identifier: GPL-3.0-or-later
// Time left of a run with countable, alike steps: points of a sweep (several at once) or the steps of one solve.
// Only what was measured in this run is used. Times in ms on a clock the caller passes in.
// - cost of a coming step: median of the recent finished ones; the first step of each worker counts less (it holds the
//   setup); a steady trend is followed; in a sweep over several parameters the point with the same inner value counts
// - time left: the waiting steps are handed to the workers in order, after what the running ones still need
// - `spread`: relative half width of the estimate; a large one is shown as a range
/** steps that must be finished before anything is said */
const MIN_STEPS = 2;
/** runs expected to take less than this in total get no estimate */
export const MIN_TOTAL_MS = 10_000;
const MAX_SAMPLES = 64;
/** share of its time so far that a step beyond its expected cost is given on top */
const OVERRUN = 0.1;

interface Sample { i: number; d: number; first: boolean }
export interface Estimate { left: number; spread: number; /** finished steps it rests on */ from: number; /** the cost changes steadily: 1 more, -1 less */ trend: -1 | 0 | 1 }

const median = (a: readonly number[]): number => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2; };

/** Expected cost of step i, its relative scatter and the trend. `used`: time so far of the running steps. */
function costs(samples: readonly Sample[], used: readonly number[], period: number) {
	const later = samples.filter((s) => !s.first), first = samples.filter((s) => s.first).map((s) => s.d);
	const recent = later.slice(-Math.max(9, later.length >> 1)), ds = recent.map((s) => s.d);
	const x = (i: number): number => i % period;
	let level = ds.length >= 2 || !first.length ? median(ds) : ds.length ? 0.25 * median(first) + 0.75 * ds[0]! : median(first);
	// a running step that already took longer than the typical one is known to cost at least that much
	const over = used.filter((u) => u > level);
	if (over.length) level = median([...(ds.length ? ds : first), ...over]);
	// trend: nearly all pairs of steps rise (or fall) with the index, by more than 20 %. A first step that is the cheapest
	// one holds no visible setup and takes part. Along a line or by a constant factor, whichever fits better
	const rises = first.length > 0 && ds.length > 0 && Math.max(...first) <= Math.min(...ds);
	const line = rises ? samples.slice(-Math.max(9, samples.length >> 1)) : recent;
	let fit: ((i: number) => number) | null = null, trend: -1 | 0 | 1 = 0;
	if (line.length >= 3) {
		const pairs: Array<[number, number, number]> = [];
		for (let a = 0; a < line.length; a++) for (let b = a + 1; b < line.length; b++) {
			const p = line[a]!, q = line[b]!, dx = x(q.i) - x(p.i);
			if (dx && p.d > 0 && q.d > 0) pairs.push([(q.d - p.d) / dx, Math.log(q.d / p.d) / dx, dx]);
		}
		const up = pairs.reduce((n, p) => n + Math.sign(p[0]), 0), xs = line.map((s) => x(s.i)), wide = Math.max(...xs) - Math.min(...xs);
		if (pairs.length >= 3 && Math.abs(up) >= (line.length === 3 ? 1 : 0.75) * pairs.length && Math.abs(median(pairs.map((p) => p[0]))) * wide > 0.2 * level) {
			const k = median(pairs.map((p) => p[0])), g = median(pairs.map((p) => p[1]));
			const c = median(line.map((s) => s.d - k * x(s.i))), h = median(line.map((s) => Math.log(s.d) - g * x(s.i)));
			const byLine = (i: number): number => c + k * x(i), byFactor = (i: number): number => Math.exp(h + g * x(i));
			const miss = (f: (i: number) => number): number => median(line.map((s) => Math.abs(s.d - f(s.i))));
			trend = up > 0 ? 1 : -1;
			fit = miss(byFactor) < miss(byLine) ? byFactor : byLine;
		}
	}
	const known = ds.length ? ds : first, lo = 0.3 * Math.min(...known), hi = 4 * Math.max(...known, ...over);
	// a full row of a sweep over several parameters: the newest point with the same inner value
	const same = new Map<number, number>();
	if (later.length >= period) for (const s of later) same.set(x(s.i), s.d);
	const cost = (i: number): number => same.get(x(i)) ?? Math.min(hi, Math.max(lo, fit ? fit(i) : level));
	const seen = later.length >= 2 ? recent : samples;
	// two steps where the second took longer: a coming rise cannot be told from chance
	const doubt = rises && samples.length === 2 ? 1 - first[0]! / ds[0]! : 0;
	const scatter = level > 0 ? Math.max(doubt, (1.48 * median(seen.map((s) => Math.abs(s.d - cost(s.i))))) / level) : 0;
	return { cost, flat: median(known), scatter, trend };
}

export class Remaining {
	private readonly total: number;
	private readonly period: number;
	private samples: Sample[] = [];
	/** finished steps that say what a step costs */
	solved = 0;
	private begun: number | null = null;
	/** at most this many steps ran at the same time */
	parallel = 1;
	private running = new Map<number, { t: number; first: boolean }>();
	private open: Set<number>;
	private idle = 0;
	/** count of one solve: finished steps and when the count last moved */
	private count: { done: number; t: number } | null = null;

	/** `total` steps; `period`: length of the innermost axis of a sweep over several parameters. `counted`: the steps
	 *  of one solve (mark); else points that start and end on their own (start, end) */
	constructor(total: number, counted = false, period = total) {
		this.total = total;
		this.period = Math.max(1, period);
		this.open = new Set(counted ? [] : Array.from({ length: total }, (_, k) => k));
	}

	/** point i began */
	start(i: number, t: number): void {
		if (!this.open.delete(i)) return;
		this.begun ??= t;
		// a worker without a point before: its first one holds the setup
		const first = this.idle <= 0;
		if (!first) this.idle--;
		this.running.set(i, { t, first });
		this.parallel = Math.max(this.parallel, this.running.size);
	}
	/** point i ended; only a solved one says what a point costs */
	end(i: number, t: number, solved: boolean): void {
		this.open.delete(i);
		const r = this.running.get(i);
		if (!r) return;
		this.running.delete(i);
		this.idle++;
		if (solved) { this.samples.push({ i, d: t - r.t, first: r.first }); this.solved++; }
	}
	/** `done` steps of one solve are finished; several may have ended since the last call */
	mark(done: number, t: number): void {
		const c = this.count;
		this.begun ??= t;
		if (c && done > c.done) {
			const n = done - c.done;
			this.samples.push({ i: c.done + (n - 1) / 2, d: (t - c.t) / n, first: c.done === 0 });
			this.solved = done;
			if (this.samples.length > MAX_SAMPLES) {   // long time studies: neighbours are joined
				const s = this.samples, out: Sample[] = [s[0]!];
				for (let k = 1; k < s.length; k += 2) { const a = s[k]!, b = s[k + 1]; out.push(b ? { i: (a.i + b.i) / 2, d: (a.d + b.d) / 2, first: false } : a); }
				this.samples = out;
			}
		}
		if (!c || done !== c.done) this.count = { done, t };
	}
	/** finished steps of one solve */
	get done(): number { return this.count?.done ?? 0; }

	at(t: number): Estimate | null {
		if (this.solved < MIN_STEPS || !this.samples.length) return null;
		const c = this.count;
		const now = c ? (c.done < this.total ? [{ i: c.done, used: t - c.t }] : []) : [...this.running].map(([i, r]) => ({ i, used: t - r.t }));
		const wait = c ? Math.max(0, this.total - c.done - 1) : this.open.size;
		if (!now.length && !wait) return null;
		const m = costs(this.samples, now.map((r) => r.used), this.period);
		const span = (cost: (i: number) => number): number => {
			const free = now.map((r) => Math.max(cost(r.i) - r.used, OVERRUN * r.used));
			if (c) {   // one after the other; a long count is sampled
				const n = Math.min(wait, 200);
				let s = 0;
				for (let k = 0; k < n; k++) s += cost(c.done + 1 + Math.floor(((k + 0.5) * wait) / n));
				return free[0]! + (n ? (s * wait) / n : 0);
			}
			while (free.length < this.parallel) free.push(0);
			for (const i of [...this.open].sort((a, b) => a - b)) free[free.indexOf(Math.min(...free))]! += cost(i);
			return Math.max(...free);
		};
		const left = span(m.cost), units = Math.max(1, (now.length + wait) / this.parallel);
		const grown = m.trend && left > 0 ? (0.5 * Math.abs(left - span(() => m.flat))) / left : 0;
		const spread = Math.min(0.6, Math.hypot(m.scatter / Math.sqrt(units), m.scatter / Math.sqrt(this.samples.length), grown));
		return { left, spread, from: this.solved, trend: m.trend };
	}
	/** time since the first step began */
	elapsed(t: number): number { return this.begun === null ? 0 : t - this.begun; }
}

const roundTo = (s: number): number => (s < 60 ? 5 : s < 180 ? 10 : s < 600 ? 30 : s < 3600 ? 60 : 300);
const words = (s: number): string => {
	if (s < 60) return `${s} s`;
	if (s < 3600) return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
	return s % 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${s / 3600} h`;
};

/** The words for `s` seconds, `spread` > 0 as a range. */
export function leftText(s: number, spread = 0): string {
	if (s < 5) return 'a few seconds left';
	if (spread > 0) {
		const lo = s * (1 - spread), hi = s * (1 + spread), [u, unit, f] = hi < 90 ? [10, 's', 10] : hi < 5400 ? [60, 'min', 1] : [3600, 'h', 1];
		const a = Math.floor(lo / (u as number)) * (f as number), b = Math.ceil(hi / (u as number)) * (f as number);
		return a > 0 ? `about ${a} to ${b} ${unit} left` : `less than ${b} ${unit} left`;
	}
	return `about ${words(s)} left`;
}

/** What is shown: the end time is smoothed, and the rounded value changes only when it is clearly off. */
export class ShownLeft {
	private end: number | null = null;
	private t = 0;
	private value = -1;
	private spread = 0;
	text = '';

	update(e: Estimate | null, elapsed: number, t: number): string {
		if (!e) return (this.text = '');
		if (this.end === null) {
			if (elapsed + e.left < MIN_TOTAL_MS || e.left < 5000) return '';
			this.end = t + e.left;
		} else {
			const tau = Math.min(12_000, Math.max(1500, 0.15 * e.left));
			this.end += (t + e.left - this.end) * (1 - Math.exp(-Math.max(0, t - this.t) / tau));
		}
		this.t = t;
		const s = Math.max(0, this.end - t) / 1000, step = roundTo(s), wide = e.spread > (this.spread ? 0.12 : 0.2) ? e.spread : 0;
		const moved = this.value < 0 || s < this.value - 0.6 * step || s > this.value + 1.1 * step;
		if (moved || !!wide !== !!this.spread || Math.abs(wide - this.spread) > 0.15 || !this.text) {
			this.value = Math.round(s / step) * step;
			this.spread = wide;
			this.text = leftText(this.value, wide);
		}
		return this.text;
	}
}
