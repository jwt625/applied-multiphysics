// SPDX-License-Identifier: GPL-3.0-or-later
// Nice ticks and number formatting for colorbars, probes and timings (3 significant figures, s.6).

/** Nice tick values in [a, b], about n of them. */
export function niceTicks(a: number, b: number, n = 6): number[] {
	if (!(Number.isFinite(a) && Number.isFinite(b)) || a === b) return Number.isFinite(a) ? [a] : [];
	const lo = Math.min(a, b), hi = Math.max(a, b);
	const raw = (hi - lo) / Math.max(1, n);
	const mag = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? 10 * mag;
	const out: number[] = [];
	for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9 * step; v += step) out.push(Math.abs(v) < 1e-12 * step ? 0 : v);
	return out;
}

/** Decade ticks for a log axis. */
export function logTicks(a: number, b: number): number[] {
	if (!(a > 0 && b > a)) return [];
	const out: number[] = [];
	for (let e = Math.ceil(Math.log10(a)); e <= Math.floor(Math.log10(b)); e++) out.push(10 ** e);
	return out;
}

/** 3 significant figures; exponent form outside [1e-3, 1e5). */
export function fmt(v: number, sig = 3): string {
	if (!Number.isFinite(v)) return String(v);
	if (v === 0) return '0';
	const a = Math.abs(v);
	if (a >= 1e5 || a < 1e-3) return v.toExponential(sig - 1).replace('e+', 'e');
	return Number(v.toPrecision(sig)).toString();
}

/** 0 for a value that is only rounding noise of its own field, whose values run from lo to hi. That is known in two cases:
 *  the field has both signs (-1e-17 to 1), or it is a solved mode scaled to 1 (`scaled`), whose entries are not exact to
 *  1e-12. A small end of a field of one sign is a real value: carriers from 1e8 to 1e24 per m^3. */
export function noRound(v: number, lo: number, hi: number, scaled = false): number {
	return Math.abs(v) < 1e-12 * Math.max(Math.abs(lo), Math.abs(hi)) && (scaled || (lo < 0 && hi > 0)) ? 0 : v;
}

/** Significant figures for the labels of a scale: 3, or as many more as neighbouring ticks need to read differently. */
export function tickSig(ticks: readonly number[], max = 8): number {
	for (let sig = 3; sig <= max; sig++) if (ticks.every((t, i) => !i || t === ticks[i - 1] || fmt(t, sig) !== fmt(ticks[i - 1]!, sig))) return sig;
	return 3; // equal but for rounding noise
}

const noPlus = (s: string) => s.replace('e+', 'e');

/** The exact value of a number in the shorter of its two forms: 1e17 instead of 100000000000000000, 0.15 as it is. */
export function fmtExact(v: number): string {
	if (!Number.isFinite(v)) return String(v);
	const a = Math.abs(v), plain = noPlus(String(v)), exp = noPlus(v.toExponential());
	return (a >= 1e5 || (a > 0 && a < 1e-3)) && exp.length < plain.length ? exp : plain;
}

/** Label of an axis tick: 4 figures in the shorter of the two forms (5e-4, not 5.000e-4). */
export const axisLabel = (v: number): string => fmtExact(Number(v.toPrecision(4)));
/** px left of the y axis that its labels need (10 px mono font: 6.1 px per character, tick and gap) */
export const axisMargin = (labels: readonly string[]): number => Math.max(46, ...labels.map((t) => Math.ceil(6.1 * t.length) + 10));

/** A number for a narrow box: the exact value where it fits in `max` characters, else rounded until it does (the box
 *  then shows the exact value on hover). */
export function fmtBox(v: number, max = 8): string {
	const exact = fmtExact(v);
	for (let t = exact, sig = max; ; t = fmtExact(Number(v.toPrecision(sig--)))) if (t.length <= max || sig < 1) return t;
}

export function fmtMs(ms: number): string {
	return ms < 10 ? `${ms.toFixed(1)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

const PREFIX: Array<[number, string]> = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']];
/** SI units that take engineering prefixes in the display (others, e.g. K, degC, 1, compound units, stay as they are). */
const PREFIXABLE = new Set(['Pa', 'm', 'J', 'W', 'Hz', 'T', 'V', 'A', 'N', 's', 'F', 'H', 'Wb', 'S', 'Ohm', 'C', 'V/m', 'A/m']);

/** Engineering display of an SI value: mantissa in [1, 1000) with a prefix (3.02e6 Pa -> "3.02", "MPa"). */
export function fmtEng(v: number, unit: string, sig = 3): { num: string; unit: string } {
	if (!PREFIXABLE.has(unit) || !Number.isFinite(v) || v === 0) return { num: fmt(v, sig), unit };
	const a = Math.abs(v);
	const [f, p] = PREFIX.find(([k]) => a >= k * 0.9995) ?? PREFIX[PREFIX.length - 1]!;
	const m = v / f;
	return { num: Number(m.toPrecision(sig)).toString(), unit: p + unit };
}

const HERTZ: Readonly<Record<string, number>> = { kHz: 1e3, MHz: 1e6, GHz: 1e9, THz: 1e12 };
/** Factor and unit for an axis of frequencies up to `max` Hz: kHz, MHz, GHz or THz; other units stay as they are. */
export function hertzOf(unit: string, max: number): [number, string] {
	const u = unit === 'Hz' ? fmtEng(max, 'Hz').unit : unit;
	return [HERTZ[u] ?? 1, HERTZ[u] ? u : unit];
}
