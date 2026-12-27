// SPDX-License-Identifier: GPL-3.0-or-later
// What a property section draws and writes: display values, which axis, one series per stored row (rows are never
// joined or averaged), and the texts of a row.
import { unitLabel } from '../gfx/units.ts';
import type { Axis, Cond, MaterialData, PropMeta, Row, Status } from './types.ts';

export const AXES: ReadonlyArray<{ id: Axis; name: string; head: string; unit: string }> = [
	{ id: 'T', name: 'Temperature', head: 'T', unit: 'K' },
	{ id: 'wavelength', name: 'Wavelength', head: 'λ', unit: 'um' },
	{ id: 'frequency', name: 'Frequency', head: 'f', unit: 'Hz' },
	{ id: 'thickness', name: 'Thickness', head: 'Thickness', unit: 'um' },
];
export const STATUS_TIP: Record<Status, string> = {
	measured: 'Measured, read in the original publication',
	calculated: 'Calculated, derived or fitted',
	quoted: 'Quoted: from a database, another publication, a datasheet or a handbook',
};

export function num(v: number, digits = 6): string {
	if (v === 0) return '0';
	const a = Math.abs(v);
	if (a >= 1e6 || a < 1e-3) return v.toExponential(digits - 1).replace(/\.?0+e/, 'e').replace('e+', 'e');
	return String(Number(v.toPrecision(digits)));
}
const range = (c: Cond, f = 1, digits = 6): string => (typeof c === 'number' ? num(c * f, digits) : `${num(c[0] * f, digits)} to ${num(c[1] * f, digits)}`);

/** Stored number -> display unit; coefficients keep their own unit. */
export const factorOf = (p: PropMeta, r: Row): number => p.units[r.unit] ?? 1;
export const unitOf = (p: PropMeta, r: Row): string => (r.unit in p.units ? p.unit : r.unit);
/** eV: the tables store gap energies as a voltage */
export const unitText = (p: PropMeta, u: string): string => (p.id === 'E_g_0' && u === 'V' ? 'eV' : unitLabel(u));

export function valueText(p: PropMeta, r: Row): string {
	const f = factorOf(p, r);
	if (r.value !== undefined) return range(r.value, f);
	const c = r.curve!;
	let lo = Infinity, hi = -Infinity;
	for (const y of c.y) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
	return `${range([lo, hi], f, 4)} (${c.x.length} pts)`;
}
export function uncText(p: PropMeta, r: Row): string {
	const u = r.unc;
	if (!u) return '';
	return [u.abs !== undefined ? num(u.abs * factorOf(p, r), 3) : '', u.rel !== undefined ? `${num(u.rel * 100, 3)} %` : '', u.range ? range(u.range, factorOf(p, r)) : ''].filter(Boolean).join(', ');
}
export function axisText(r: Row, a: Axis): string {
	if (r.curve?.axis === a) return range([Math.min(...r.curve.x), Math.max(...r.curve.x)], 1, 4);
	const v = r[a];
	return v === undefined ? '' : range(v);
}
export const sample = (r: Row): string => [r.libName ?? '', r.libName ? '' : r.process || r.form, r.thickness !== undefined ? `${num(r.thickness)} µm thick` : ''].filter(Boolean).join(', ');

/** Label and text of everything stated about a row, in reading order. */
export function details(d: MaterialData, p: PropMeta, r: Row): Array<[string, string]> {
	const u = unitText(p, unitOf(p, r)), unc = uncText(p, r);
	const out: Array<[string, string]> = [
		['Value', `${valueText(p, r)} ${u}`.trim()],
		['Uncertainty', unc && `${unc}${r.unc?.abs !== undefined || r.unc?.range ? ` ${u}` : ''}${r.uncNote ? ` (${r.uncNote})` : ''}`],
		['Component', r.comp],
		['Sample', sample(r)],
		...AXES.filter((a) => a.id !== 'thickness').map((a): [string, string] => [a.name, axisText(r, a.id) && `${axisText(r, a.id)} ${unitLabel(a.unit)}`]),
		['Conditions', r.conditions ?? ''],
		['Method', r.method ?? ''],
		['Status', r.status + (r.unrecorded ? ', source type not recorded' : r.basis === r.status || !r.basis || (r.status === 'quoted' && r.basis === 'measured') ? '' : ` (${r.basis.replace(/_/g, ' ')})`)],
		['Remark', r.note ?? ''],
		['Source', r.source.map((s) => d.sources[s]?.citation ?? '').join('; ')],
		['Found at', r.locator ?? ''],
	];
	return out.filter(([, v]) => v);
}

/** What can tell one point of a plot from another, besides its position. */
type Fact = 'comp' | 'crystal' | 'T' | 'wavelength' | 'frequency' | 'thickness' | 'source';
const FACTS: ReadonlyArray<[Fact, string]> = [['comp', 'Component'], ['crystal', 'Crystal'], ['T', 'T'], ['wavelength', 'λ'], ['frequency', 'f'], ['thickness', 'Thickness'], ['source', '']];
/** a constant that counts only where the crystal is held, or only where it is free to move */
function crystal(r: Row): string {
	const free = /\bunclamped\b|\bconstant stress\b/.test(r.conditions ?? ''), held = /\bclamped\b|\bconstant strain\b/.test(r.conditions ?? '');
	return free === held ? '' : free ? 'unclamped' : 'clamped';
}
const cut = (t: string, n = 40): string => (t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`);
/** first source; a long name keeps its year */
function sourceText(d: MaterialData, r: Row): string {
	const t = d.sources[r.source[0]!]?.short ?? '', more = r.source.length > 1 ? ` and ${r.source.length - 1} more` : '';
	const year = /,? (\d{4}[a-z]?|undated[a-z]?)$/.exec(t)?.[0] ?? '', room = 40 - more.length;
	return (t.length <= room ? t : cut(t.slice(0, t.length - year.length), room - year.length) + year) + more;
}
function fact(d: MaterialData, r: Row, k: Fact): string {
	if (k === 'comp') return r.comp;
	if (k === 'crystal') return crystal(r);
	if (k === 'source') return r.source.map((s) => d.sources[s]?.short ?? '').join(', ');
	const t = axisText(r, k);
	return t && `${t} ${unitLabel(AXES.find((a) => a.id === k)!.unit)}`;
}

export type Common = Partial<Record<Fact, string>>;
/** Facts that all drawn points share: said once above the plot instead of at every point. The line of a constant is no
 *  point; its tooltip names what differs. */
export function commonOf(d: MaterialData, series: readonly Series[], axis: Axis): Common {
	const out: Common = {};
	for (const [k] of FACTS) {
		if (k === axis) continue;
		const all = new Set(series.filter((s) => !s.constant).map((s) => fact(d, s.row, k))), [one] = all;
		if (all.size === 1 && one) out[k] = one;
	}
	return out;
}
/** The shared facts in one line, without those the page already says elsewhere. */
export const commonText = (c: Common, skip: readonly string[]): string => FACTS.filter(([k]) => c[k] && !skip.includes(k)).map(([k, name]) => (k === 'comp' || k === 'crystal' || !name ? c[k] : `${k === 'thickness' ? 'thickness' : name} ${c[k]}`)).join(', ');

export interface Tip { lines: Array<[string, string]>; source: string; used: boolean }
/** Tooltip of a point (`at`: position on a curve): value, position, at most two lines of conditions, short source.
 *  Everything else about the row is in details(). */
export function tipOf(d: MaterialData, p: PropMeta, s: Series, at: [number, number] | null, axis: Axis, common: Common): Tip {
	const r = s.row, u = unitText(p, p.unit), a = AXES.find((x) => x.id === axis)!, unc = r.unc;
	const pm = unc?.abs !== undefined ? ` ± ${num(unc.abs * factorOf(p, r), 3)}` : '';
	const y = at && r.curve ? num(at[1]) : valueText(p, r);
	const value = [`${y}${pm} ${u}`.trim(), unc?.rel !== undefined ? `± ${num(unc.rel * 100, 3)} %` : '', unc?.range ? `(${range(unc.range, factorOf(p, r))})` : ''].filter(Boolean).join(' ');
	const x = at && r.curve ? num(at[0]) : axisText(r, axis);
	const cond = FACTS.flatMap(([k, name]): Array<[Fact, string, string]> => { const v = k === axis || k === 'source' ? '' : fact(d, r, k); return v && v !== common[k] ? [[k, name, v]] : []; });
	// two lines at most: what belongs together is joined
	if (cond[0]?.[0] === 'comp' && cond[1]?.[0] === 'crystal') cond.splice(0, 2, ['comp', 'Component', `${cond[0][2]}, ${cond[1][2]}`]);
	if (cond.length > 2) cond.splice(1, cond.length - 1, [cond[1]![0], cond[1]![1], [cond[1]![2], ...cond.slice(2).map(([k, name, v]) => (k === 'thickness' ? `${v} thick` : `${name} ${v}`))].join(', ')]);
	return {
		lines: [['Value', cut(value)], [a.head, x ? `${x} ${unitLabel(a.unit)}` : 'not stated'], ...cond.map(([, name, v]): [string, string] => [name, cut(v)])],
		source: fact(d, r, 'source') === common.source ? '' : sourceText(d, r),
		used: r.lib === 'default',
	};
}

export interface Series {
	row: Row;
	x: number[];
	y: number[];
	/** horizontal and vertical extent of single values stated as a range */
	xr?: [number, number];
	yr?: [number, number];
	/** uncertainty bar at each point: [low, high] */
	err?: (i: number) => [number, number] | null;
	line: boolean;
	/** a constant without a stated range: across the whole plot */
	constant?: boolean;
}

const mid = (c: Cond): number => (typeof c === 'number' ? c : (c[0] + c[1]) / 2);

/** The row on this axis, or null when it states no position there. */
export function seriesOf(p: PropMeta, r: Row, axis: Axis): Series | null {
	const f = factorOf(p, r), u = r.unc;
	if (!(r.unit in p.units)) return null;
	const bar = (y: number): [number, number] | null => {
		if (!u) return null;
		if (u.range && r.value !== undefined) return [u.range[0] * f, u.range[1] * f];
		const h = u.abs !== undefined ? u.abs * f : u.rel !== undefined ? Math.abs(y) * u.rel : 0;
		return h > 0 ? [y - h, y + h] : null;
	};
	if (r.curve) {
		if (r.curve.axis !== axis) return null;
		const y = r.curve.y.map((v) => v * f);
		return { row: r, x: r.curve.x, y, line: true, ...(u ? { err: (i: number) => bar(y[i]!) } : {}) };
	}
	const v = r.value!, at = r[axis], y = mid(v) * f;
	const yr = typeof v === 'number' ? {} : { yr: [v[0] * f, v[1] * f] as [number, number] };
	if (at === undefined) return r.lib === 'default' ? { row: r, x: [], y: [y], line: true, constant: true } : null;
	return { row: r, x: [mid(at)], y: [y], line: false, ...yr, ...(typeof at === 'number' ? {} : { xr: at }), ...(u ? { err: () => bar(y) } : {}) };
}

export const drawn = (p: PropMeta, rows: readonly Row[], axis: Axis): Series[] => rows.flatMap((r) => seriesOf(p, r, axis) ?? []);

/** Enough to plot: three positions along the axis. */
export function plottable(series: readonly Series[]): boolean {
	const xs = new Set<number>();
	for (const s of series) { if (s.constant) continue; for (const x of s.x) { xs.add(x); if (xs.size >= 3) return true; } }
	return false;
}

/** Axes this property can be drawn on, the one the simulation curve runs along first, then by number of rows (curves count double). */
export function axesFor(p: PropMeta, rows: readonly Row[]): Axis[] {
	return AXES.map((a) => { const s = drawn(p, rows, a.id).filter((x) => !x.constant); return { id: a.id, ok: plottable(s), n: s.length + s.filter((x) => x.line).length + (s.some((x) => x.line && x.row.lib === 'default' && !x.row.twin) ? 1e6 : 0) }; })
		.filter((a) => a.ok).sort((a, b) => b.n - a.n).map((a) => a.id);
}

/** Logarithmic by default when the values cover more than two decades, along x more than a factor of 20. */
export function wantsLog(series: readonly Series[], which: 'x' | 'y'): boolean {
	let lo = Infinity, hi = 0;
	for (const s of series) for (const v of s[which]) { if (v <= 0) { if (which === 'y') return false; continue; } lo = Math.min(lo, v); hi = Math.max(hi, v); }
	return hi / lo > (which === 'x' ? 20 : 100);
}
