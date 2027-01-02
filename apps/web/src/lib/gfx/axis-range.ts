// SPDX-License-Identifier: GPL-3.0-or-later
// The range that an axis or a colour scale runs over, and the multiples of a step in it, for all plots. Values that are
// the same everywhere still differ by rounding: an axis over that difference shows noise, and its steps are too small to
// change a number of that size, so that a loop over them would never end.

/** differences below this part of the value are rounding: of results in double precision, and of pictures, which the
 *  graphics card computes in single precision */
export const ROUNDING = 1e-11, ROUNDING_PICTURE = 1e-6;
/** a range below this has one tick; the strongest zoom, which shows a part of ROUNDING, still has its own */
export const TOO_NARROW = ROUNDING / 2;

/** All values from `a` to `b` are one value but for rounding. `log`: a and b are decimal logarithms, where a difference
 *  is a ratio of the values whatever their size. */
export const isConstant = (a: number, b: number, part = ROUNDING, log = false): boolean => !(Math.abs(b - a) > part * Math.max(Math.abs(a), Math.abs(b), log ? 1 : 0));

/** The range to draw for values from `a` to `b`: `room` beyond each end as a part of it; a constant lies in the middle of
 *  a range of its own size (`around`, as a part of the value). */
export function axisRange(a: number, b: number, { room = 0.04, around = 0.05, part = ROUNDING, log = false }: { room?: number; around?: number; part?: number; log?: boolean } = {}): [number, number] {
	if (!Number.isFinite(a) || !Number.isFinite(b)) return [0, 1];
	if (a > b) [a, b] = [b, a];
	const d = isConstant(a, b, part, log) ? around * (Math.max(Math.abs(a), Math.abs(b)) || 1) : (b - a) * room;
	const lo = a - d, hi = b + d;
	// beyond what a number can hold, or too small to be told apart
	return Number.isFinite(hi - lo) && hi > lo ? [lo, hi] : a === b ? [a - 1, b + 1] : [a, b];
}

/** no axis has more ticks, and no plot more contour lines */
const MOST = 1000;
/** Multiples of `step` from `a` to `b`, `slack` steps beyond the ends. Ends for every input; none where the step is too
 *  small to change numbers of this size, or where there would be too many. */
export function multiples(a: number, b: number, step: number, { below = 1e-9, above = 1e-9, most = MOST }: { below?: number; above?: number; most?: number } = {}): number[] {
	const first = Math.ceil(a / step - below), n = Math.floor(b / step + above) - first + 1;
	if (!(step > 0) || !(n > 0) || n > most || !Number.isSafeInteger(first) || !Number.isSafeInteger(first + n)) return [];
	return Array.from({ length: n }, (_, i) => (first + i) * step).filter(Number.isFinite);
}
