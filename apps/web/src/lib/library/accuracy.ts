// SPDX-License-Identifier: GPL-3.0-or-later
// Accuracy levels (DevLog-091): how far a simulated value is from its reference, in four steps. Pure, and computed from
// the two numbers every time it is shown, never stored: a value that moves takes its level with it.
//
// The rule, the same for every value: error = |simulated - reference| / scale.
//   scale = |reference|, with two exceptions, both read from the data:
//   - an absolute temperature counts from the lowest surrounding temperature the model states (air, cold side or
//     start, ./temperatures.json, read from the model file), and from 0 degC only where it states none: against 0 K every
//     temperature near that of a room would look accurate. A temperature difference is a value like any other.
//   - a reference of zero is measured on the largest reference of the same quantity (the points of one curve). A small
//     one is not: currents of a diode grow by decades, and each counts for itself. Alone, such a value has no level.
// Values in dB and phases are taken as the numbers that are printed: 0.6 dB on a loss of 6 dB is 10 %.

/** 0.1 %, 1 %, 10 % and worse, best first */
export type Level = 'l3' | 'l2' | 'l1' | 'off';
export const LEVELS: ReadonlyArray<{ id: Level; max: number; text: string; tip: string }> = [
	{ id: 'l3', max: 1e-3, text: '0.1 %', tip: 'within 0.1 % of the reference' },
	{ id: 'l2', max: 1e-2, text: '1 %', tip: 'within 1 % of the reference' },
	{ id: 'l1', max: 1e-1, text: '10 %', tip: 'within 10 % of the reference' },
	{ id: 'off', max: Infinity, text: '> 10 %', tip: 'more than 10 % from the reference' },
];
export const levelInfo = (l: Level): (typeof LEVELS)[number] => LEVELS.find((x) => x.id === l)!;

/** Two numbers with what is needed to find their scale. */
export interface Pair { simulated: number | null; reference: number | null; unit: string; /** short name, `T_...` for an absolute temperature */ metric: string; /** the values of one quantity of one source share it */ series: string; /** surroundings of the model in K, for an absolute temperature */ base?: number | null }
/** share of the largest one below which a reference is zero but for the arithmetic */
const ZERO = 1e-12;
export const isTemperature = (p: Pick<Pair, 'unit' | 'metric'>): boolean => p.unit === 'degC' || (p.unit === 'K' && /^T(_|$)/.test(p.metric));
/** Temperature that counts as zero, in the unit of the value. */
const zeroOf = (p: Pair): number => (isTemperature(p) ? (p.base ?? 273.15) - (p.unit === 'degC' ? 273.15 : 0) : 0);

/** (simulated - reference) / scale; null without two numbers or without a scale. `all`: the values it is shown with. */
export function errorOf(p: Pair, all: readonly Pair[] = [p]): number | null {
	if (p.simulated === null || p.reference === null || !Number.isFinite(p.simulated) || !Number.isFinite(p.reference)) return null;
	const size = (q: Pair) => Math.abs((q.reference ?? 0) - zeroOf(q));
	const top = Math.max(...all.filter((q) => q.series === p.series && q.unit === p.unit).map(size), size(p));
	const scale = size(p) < ZERO * top ? top : size(p);
	return scale > 0 ? (p.simulated - p.reference) / scale : null;
}
/** The last digits of the arithmetic do not decide. */
export const levelOf = (error: number): Level => LEVELS.find((l) => Math.abs(error) <= l.max * (1 + 1e-9))!.id;

export type Counts = Record<Level, number>;
export const noCounts = (): Counts => ({ l3: 0, l2: 0, l1: 0, off: 0 });
export function countLevels(levels: Iterable<Level>): Counts { const c = noCounts(); for (const l of levels) c[l]++; return c; }
export const totalOf = (c: Counts): number => LEVELS.reduce((n, l) => n + c[l.id], 0);
/** Level of the value that is furthest off; null without a value. */
export const worstOf = (c: Counts): Level | null => [...LEVELS].reverse().find((l) => c[l.id] > 0)?.id ?? null;
