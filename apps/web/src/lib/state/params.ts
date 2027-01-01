// SPDX-License-Identifier: GPL-3.0-or-later
// Parameter access for sliders and exact fields: the editable numeric value of a param, its unit, its slider span and
// the pointer an edit goes to. Slider span: the spec's `range` when given; otherwise 0.5x to 2x of the value in the
// original model (a UI choice, stated in the tooltip; no physical meaning).
import { classifyString, units } from '@amp/spec';

export interface ParamView {
	name: string;
	/** numeric value in `unit`, or null for an expression param */
	value: number | null;
	unit: string;
	expr: string | null;
	pointer: string;
	span: [number, number] | null;
	spanFromSpec: boolean;
	description: string;
}

type Def = number | string | { value?: number | string; unit?: string; range?: [number, number]; description?: string };

function numeric(d: Def): { value: number | null; unit: string; expr: string | null; pointer: (k: string) => string } {
	if (typeof d === 'number') return { value: d, unit: '', expr: null, pointer: (k) => `/params/${k}` };
	if (typeof d === 'string') {
		const c = classifyString(d);
		if (c.kind === 'literal') return { value: c.value, unit: c.unit, expr: null, pointer: (k) => `/params/${k}` };
		return { value: null, unit: '', expr: d, pointer: (k) => `/params/${k}` };
	}
	if (typeof d.value === 'number') return { value: d.value, unit: d.unit ?? '', expr: null, pointer: (k) => `/params/${k}/value` };
	return { value: null, unit: d.unit ?? '', expr: d.value === undefined ? null : d.value, pointer: (k) => `/params/${k}/value` };
}

export function paramViews(params: Record<string, Def> | undefined, original: Record<string, Def> | undefined): ParamView[] {
	if (!params) return [];
	return Object.entries(params).map(([name, d]) => {
		const n = numeric(d);
		const range = typeof d === 'object' && d.range ? (d.range as [number, number]) : null;
		const o = original?.[name] !== undefined ? numeric(original[name]!) : null;
		const base = o?.value ?? n.value;
		const span: [number, number] | null = range ?? (base !== null && base !== 0 ? (base > 0 ? [0.5 * base, 2 * base] : [2 * base, 0.5 * base]) : null);
		return { name, value: n.value, unit: n.unit, expr: n.expr, pointer: n.pointer(name), span, spanFromSpec: !!range, description: typeof d === 'object' && d.description ? d.description : '' };
	});
}

/** Spec value for a new numeric param value, in the param's own form (a unitless string param stays a string, "7"). */
export function paramValue(p: ParamView, v: number): unknown {
	if (p.pointer.endsWith('/value')) return v;
	if (p.unit === '1') return String(v);
	return p.unit ? `${v} ${p.unit}` : v;
}

/** The whole definition of a param after `text` was typed for its value: a number in its unit, "5 mm", or a formula. */
export function paramFromText(def: unknown, text: string): unknown {
	const t = text.trim(), o = typeof def === 'object' && def !== null ? (def as { value?: unknown; unit?: string; range?: unknown }) : null;
	const c = classifyString(t), n = Number(t);
	const own = o ? o.unit : typeof def === 'string' ? ((x) => (x.kind === 'literal' && x.unit !== '1' ? x.unit : undefined))(classifyString(def)) : undefined;
	const bare = t !== '' && Number.isFinite(n);
	if (!o || !Object.keys(o).length) return bare ? (own ? `${t} ${own}` : typeof def === 'string' ? t : n) : t;
	const { value: _v, unit: _u, range, ...rest } = o;
	if (t === '') return rest;
	if (bare) return { ...o, value: n };
	// a range is in the unit of the value, and a formula has none
	if (c.kind === 'literal') return { value: c.value, unit: c.unit, ...(range !== undefined && c.unit === own ? { range } : {}), ...rest };
	return { value: t, ...rest };
}

/** The definition after another unit was typed: the number stays, "5 mm" becomes "5 um". A formula has no unit of its own. */
export function paramUnit(def: unknown, unit: string): unknown {
	const u = unit.trim(), c = typeof def === 'string' ? classifyString(def) : null;
	if (typeof def === 'number') return u ? `${def} ${u}` : def;
	if (c?.kind === 'literal') return u ? `${c.value} ${u}` : c.value;
	if (typeof def !== 'object' || def === null || typeof (def as { value?: unknown }).value !== 'number') return def;
	const { unit: _u, ...rest } = def as { unit?: string };
	return u ? { ...rest, unit: u } : rest;
}

/** The definition with a text or a range; undefined takes it away. A short form such as "5 mm" is written out. */
export function paramWith(def: unknown, more: { description?: string; range?: [number, number] }): unknown {
	const c = typeof def === 'string' ? classifyString(def) : null;
	const o: Record<string, unknown> = typeof def === 'object' && def !== null ? { ...def } : c?.kind === 'literal' ? { value: c.value, ...(c.unit !== '1' ? { unit: c.unit } : {}) } : { value: def };
	for (const [k, v] of Object.entries(more)) if (v === undefined || v === '') delete o[k]; else o[k] = v;
	return o;
}

/** The two ends of a slider range as typed so far, while they make no range yet. */
export type HalfRange = readonly [string, string];
/** One end of the slider range was typed. `range`: the whole range is known (null = taken away); else `half` is kept until
 *  the other end comes, and `why` says what is still needed. */
export function rangeTyped(p: Pick<ParamView, 'span' | 'spanFromSpec' | 'unit'>, half: HalfRange | undefined, i: 0 | 1, text: string): { range?: [number, number] | null; half?: HalfRange; why?: string } {
	const t = text.trim();
	if (!t && p.spanFromSpec) return { range: null };
	const ends: [string, string] = half ? [...half] : ['', ''];
	ends[i] = t;
	if (!ends[0] && !ends[1]) return {};
	const end = (k: 0 | 1) => (ends[k] ? Number(ends[k]) : (p.span?.[k] ?? NaN)), r: [number, number] = [end(0), end(1)];
	if (r.every(Number.isFinite)) return { range: r };
	const bad = ends.find((x) => x && !Number.isFinite(Number(x)));
	return { half: ends, why: bad !== undefined ? `${bad} is no number${p.unit && p.unit !== '1' ? ` (in ${p.unit})` : ''}` : `type the ${ends[0] ? 'largest' : 'smallest'} value too: the slider needs both ends` };
}

/**
 * Patch setting param `name` to an SI value, written in the param's own unit (handles and Play sliders). The pointer
 * is the same for every step of a gesture (object params are written whole), so the steps coalesce into one op. A
 * param defined by an expression is replaced by a literal in its SI unit (the user's explicit drag breaks the link).
 */
export function paramPatchSI(params: Record<string, unknown> | undefined, name: string, siValue: number, dim: readonly number[]): { op: 'replace'; path: string; value: unknown }[] {
	const d = params?.[name];
	const sig = (v: number) => Number(v.toPrecision(6));
	if (d === undefined) return [];
	if (typeof d === 'number') return [{ op: 'replace', path: `/params/${name}`, value: sig(siValue) }];
	if (typeof d === 'string') {
		const c = classifyString(d);
		const unit = c.kind === 'literal' && c.unit !== '1' ? c.unit : units.formatUnit(dim);
		return [{ op: 'replace', path: `/params/${name}`, value: `${sig(fromUnitSI(siValue, unit))} ${unit}` }];
	}
	const o = d as { value: unknown; unit?: string };
	const unit = typeof o.value === 'number' && o.unit ? o.unit : units.formatUnit(dim);
	return [{ op: 'replace', path: `/params/${name}`, value: { ...o, value: sig(fromUnitSI(siValue, unit)), unit } }];
}

function fromUnitSI(v: number, unit: string): number {
	const u = units.parseUnit(unit);
	return (v - u.offset) / u.factor;
}
