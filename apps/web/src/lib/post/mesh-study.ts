// SPDX-License-Identifier: GPL-3.0-or-later
// Mesh convergence of the values of a solved study (DevLog-092 s.8): the same study on nested meshes, every value of
// each level kept, and for the chosen value the observed order, the extrapolated value and the error of the finest mesh,
// or the reason why there is none. Order and extrapolation come from the evaluation harness (eval/src/metrics.ts). What
// a level will cost is estimated from the solved ones.
import { NO_ORDER, observedOrder, richardsonRule } from '../../../../../packages/eval/src/metrics.ts';
import type { Mesh, Solution } from '@amp/spec/types';
import { gbText, memoryLimit } from '../state/memory-limit.ts';
import type { CaseRef, LevelRecord } from './accuracy.ts';

/** One value of the study on one mesh. */
export interface LevelValue { name: string; label?: string; group?: string; unit: string; value: number | null; why?: string; tip: string }
export interface MeshLevel {
	/** element size over the one of the model */
	h: number; dof: number; cells: number; ms: number;
	/** the mesh is the one of the level before with every cell split */
	nested: boolean;
	/** largest direct factor with the work space of its solve, bytes; 0 without one */
	factor: number;
	values: Record<string, LevelValue>;
	/** modes of an eigenvalue study, in solver order */
	modes?: Pick<LevelRecord, 'values' | 'unit' | 'tags'>;
}
export interface MeshStudy {
	status: 'running' | 'done' | 'stopped';
	levels: MeshLevel[];
	/** element size being solved; levels planned */
	next: number | null; hs: number[];
	/** why the levels end before the planned ones, '' when they do not */
	reason: string;
	dim: number;
	/** order of the elements */
	element: number;
	/** a time study: its step keeps its own error */
	time: boolean;
	startedAt: number;
	/** start of the level being solved */
	nextAt: number;
	/** model and shown run it belongs to; study and sweep point in words, '' when there is only one */
	spec: string; of: string; label: string;
}

/** element sizes that can be asked for */
export const STUDY_SIZES = [1, 0.5, 0.25, 0.125];
/** 0.25 -> "element size 1/4" */
export const sizeText = (h: number): string => `element size ${h === 1 ? '1' : `1/${Math.round(1 / h)}`}`;

// ---- values ----------------------------------------------------------------------------------------------------

type Modes = NonNullable<MeshLevel['modes']>;
/** a mode farther away than this share of its frequency is another one (accuracy.ts) */
const MATCH_REL = 0.05;
const gapTo = (m: Modes, k: number): number => m.values.reduce((g, v, i) => (i !== k && m.tags?.[i] === m.tags?.[k] ? Math.min(g, Math.abs(v - m.values[k]!)) : g), Infinity);
const nearest = (m: Modes, f: number, tag: number | undefined): number => {
	let best = -1;
	m.values.forEach((v, i) => { if (m.tags?.[i] === tag && (best < 0 || Math.abs(v - f) < Math.abs(m.values[best]! - f))) best = i; });
	return best;
};
/** Mode k of `a` in `b`: the nearest one of the same kind. Modes of `a` that share it (a pair split by the mesh) take the nearest ones in their order. */
function partner(a: Modes, b: Modes, k: number): number {
	const f = a.values[k]!, tag = a.tags?.[k], j = nearest(b, f, tag);
	if (j < 0) return -1;
	const mine = a.values.map((_, i) => i).filter((i) => a.tags?.[i] === tag && nearest(b, a.values[i]!, tag) === j).sort((x, y) => a.values[x]! - a.values[y]! || x - y);
	if (mine.length < 2) return j;
	const mid = mine.reduce((n, i) => n + a.values[i]!, 0) / mine.length;
	const theirs = b.values.map((_, i) => i).filter((i) => b.tags?.[i] === tag).sort((x, y) => Math.abs(b.values[x]! - mid) - Math.abs(b.values[y]! - mid) || x - y).slice(0, mine.length).sort((x, y) => b.values[x]! - b.values[y]! || x - y);
	return theirs[mine.indexOf(k)] ?? -1;
}
/** Number of mode k of the first level on every level; `why`: it cannot be told from others. */
function follow(ms: readonly Modes[], k: number): { at: number[]; why: string } {
	const at = [k], f0 = ms[0]!.values[k]!;
	if (!(Math.abs(f0) > 1e-6 * Math.max(...ms[0]!.values.map(Math.abs)))) return { at: ms.map(() => k), why: 'a mode at zero frequency has no error of the mesh' };
	for (let l = 1; l < ms.length; l++) {
		const j = partner(ms[l - 1]!, ms[l]!, at[l - 1]!);
		if (j < 0 || Math.abs(ms[l]!.values[j]! - f0) > MATCH_REL * Math.abs(f0)) return { at, why: 'the mode cannot be found on every mesh' };
		at.push(j);
	}
	// closer to another mode than its own change, and the two do not grow together as a pair does: they may have changed places
	const f = at.map((j, l) => ms[l]!.values[j]!), n = f.length;
	if (n > 1 && gapTo(ms[n - 1]!, at[n - 1]!) > 2 * Math.abs(f[n - 1]! - f[n - 2]!)) {
		for (let l = 1; l < n; l++) if (gapTo(ms[l - 1]!, at[l - 1]!) < 2 * Math.abs(f[l]! - f[l - 1]!)) return { at, why: 'another mode lies closer than the change between the meshes, so the two may have changed places' };
	}
	return { at, why: '' };
}

/** Value `key` on every level, coarse to fine; a mode is followed from the first level. `why`: values that do not belong together. */
export function valuesOf(levels: readonly MeshLevel[], key: string): { values: Array<number | null>; unit: string; why: string } {
	const ms = levels.map((l) => l.modes).filter((x) => x !== undefined), all = ms.length > 0 && ms.length === levels.length;
	const m = /^mode:(\d+)$/.exec(key);
	if (m) {
		if (!all) return { values: levels.map(() => null), unit: '', why: '' };
		const r = follow(ms, Number(m[1]));
		return { values: levels.map((_, l) => (r.at[l] === undefined ? null : (ms[l]!.values[r.at[l]!] ?? null))), unit: ms[0]!.unit, why: r.why };
	}
	const vs = levels.map((l) => l.values[key]);
	const lost = all && ms.length > 1 && ms[0]!.values.some((_, k) => follow(ms, k).at.some((j) => j !== k)) ? 'the modes change their order between the meshes, so a value read by the number of its mode cannot be compared' : '';
	return { values: vs.map((v) => v?.value ?? null), unit: vs.find((v) => v)?.unit ?? '', why: lost || vs.find((v) => v?.why)?.why || '' };
}

/** Values that can be chosen, in the order of the first level: modes, evaluated items, scalars of the physics. */
export function choices(levels: readonly MeshLevel[]): Array<{ key: string; v: LevelValue }> {
	const L = levels[0];
	if (!L) return [];
	const modes = (L.modes?.values ?? []).map((value, k) => ({ key: `mode:${k}`, v: { name: `mode ${k + 1}`, unit: L.modes!.unit, value, tip: 'Followed through the meshes by its value' } }));
	return [...modes, ...Object.entries(L.values).filter(([, v]) => v.value !== null).map(([key, v]) => ({ key, v }))];
}

// ---- order -----------------------------------------------------------------------------------------------------

/** changes below this share of the value are round-off and the tolerance of the solvers */
const SETTLED = 1e-9;
/** quadratic elements give at most order 4 in integrals and frequencies */
const MAX_ORDER = 5;
/** two orders in a row may differ by this share */
const AGREE = 0.25;

export interface OrderResult {
	order: number | null; extrapolated: number | null;
	/** estimated error of the finest mesh, in the unit of the value */
	error: number | null;
	/** why there is no order, in plain words */
	why: string;
	/** what to know about the order */
	note: string;
}

export function orderOf(f: ReadonlyArray<number | null>, h: readonly number[], o: { nested: boolean; time: boolean; element: number }): OrderResult {
	const none = (why: string): OrderResult => ({ order: null, extrapolated: null, error: null, why, note: '' });
	if (f.some((x) => x === null || !Number.isFinite(x))) return none('a mesh gave no value');
	const v = f as number[], n = v.length;
	if (n < 3) return none(NO_ORDER.too_few_levels);
	if (!o.nested) return none('the meshes are not refinements of each other');
	if (o.time) return none('the time step has an error of its own, which does not shrink with the mesh');
	if (Math.abs(v[n - 1]! - v[n - 2]!) <= SETTLED * Math.max(...v.map(Math.abs))) return none('the value no longer changes with the mesh');
	const r = richardsonRule(v, [...h]);
	if (r.p_obs === null || r.f_ext === null || r.u_abs === null) return none(NO_ORDER[r.p_obs_reason ?? 'not_converged']);
	const p = r.p_obs;
	if (p > MAX_ORDER) return none('the change shrinks faster than the elements allow: the first meshes are too coarse for an order');
	if (n > 3) {
		const q = observedOrder(v.slice(0, -1), h.slice(0, -1));
		if (q.p === null || Math.abs(q.p / p - 1) > AGREE) return none(`the order is not settled: ${q.p === null ? 'none' : q.p.toFixed(1)} from the first three meshes, ${p.toFixed(1)} from the last three`);
	}
	const low = p < 0.75 * o.element ? 'Lower than these elements give for a smooth field. A sharp corner or edge is the usual cause.' : '';
	return { order: p, extrapolated: r.f_ext, error: r.u_abs, why: '', note: low };
}

// ---- cost ------------------------------------------------------------------------------------------------------

/** as in the Play views: larger levels are not tried in a browser */
export const DOF_LIMIT = 1_000_000;

/** Bytes of the typed arrays in a mesh and the fields of a solution. */
export function bytesOf(...roots: unknown[]): number {
	const seen = new Set<unknown>();
	let n = 0;
	const walk = (o: unknown, d: number): void => {
		if (!o || typeof o !== 'object' || d > 5 || seen.has(o)) return;
		seen.add(o);
		if (ArrayBuffer.isView(o)) { if (!seen.has(o.buffer)) { seen.add(o.buffer); n += o.buffer.byteLength; } return; }
		for (const x of Object.values(o)) walk(x, d + 1);
	};
	for (const r of roots) walk(r, 0);
	return n;
}

export interface Cost { dof: number; bytes: number; /** ms, from and to */ ms: [number, number] }
/**
 * What the study costs at element size h, from the finest solved level. Growth per halving of the elements, measured on
 * eight library models 2026-12-27 (DevLog-092 s.8): factor 4.8 to 5.3 times in 2D and 18.6 to 20 times in 3D, more than nested
 * dissection promises for large meshes (N log N, N^(4/3)); memory besides the factor about 1 to 4 kB per unknown in 2D
 * and 5 to 8 kB in 3D. The exponents and the bytes per unknown below lie at the upper end.
 */
export function costOf(levels: readonly MeshLevel[], h: number, dim: number): Cost {
	const last = levels.at(-1)!, prev = levels.at(-2), k = Math.log2(last.h / h), solid = dim === 3;
	const dof = last.dof * 2 ** (dim * k);
	const bytes = last.factor * 2 ** (dim * k * (solid ? 1.5 : 1.2)) + dof * (solid ? 8000 : 3000);
	// time per halving, measured on the same models: 2 to 5.4 times in 2D, 4 to 14 in 3D; then from the last two levels
	const g = prev ? Math.max(1, last.ms / prev.ms) ** (1 / Math.log2(prev.h / last.h)) : 0;
	const [lo, hi] = g ? [g, Math.min(g * 1.8, solid ? 40 : 8)] : solid ? [4, 14] : [2, 5.4];
	return { dof, bytes, ms: [last.ms * lo ** k, last.ms * Math.max(lo, hi) ** k] };
}

/** Size that the solver states before it computes its matrix (physics common/memory.ts), bytes; 0 without one. */
export const toldBytes = (msg: string): number => 1e9 * Number(/memory: about ([\d.]+) GB/.exec(msg)?.[1] ?? 0);

/** A level of so many bytes is above the limit of this page: why, else ''. */
export const aboveLimit = (bytes: number): string => (bytes > memoryLimit() ? `needs about ${(bytes / 1e9).toFixed(1)} GB of memory, more than the limit of ${gbText(memoryLimit())} in Settings` : '');
/** Why a level is left out, '' when it fits. */
export function tooLarge(c: Cost): string {
	const much = aboveLimit(c.bytes); if (much) return much;
	if (c.dof > DOF_LIMIT) return `has about ${(c.dof / 1e6).toFixed(1)} million unknowns, more than the ${DOF_LIMIT / 1e6} million set for a browser`;
	return '';
}
/** The planned levels that fit, coarse to fine, their costs, and why the first other one does not. */
export function planLevels(levels: readonly MeshLevel[], hs: readonly number[], dim: number): { fit: Array<{ h: number; cost: Cost }>; out: string; outH: number | null } {
	const fit: Array<{ h: number; cost: Cost }> = [], at = levels.at(-1);
	if (!at) return { fit, out: '', outH: null };
	for (const h of hs.filter((x) => x < at.h)) {
		const cost = costOf(levels, h, dim), why = tooLarge(cost);
		if (why) return { fit, out: why, outH: h };
		fit.push({ h, cost });
	}
	return { fit, out: '', outH: null };
}

/** Time of the levels still to solve, ms from and to; `elapsed`: time so far of the one being solved. */
export function timeLeft(levels: readonly MeshLevel[], hs: readonly number[], elapsed: number, dim: number): [number, number] {
	const todo = levels.length ? hs.filter((h) => h < levels.at(-1)!.h) : [];
	return todo.reduce<[number, number]>((n, h, k) => {
		const [a, b] = costOf(levels, h, dim).ms, used = k ? 0 : elapsed;
		return [n[0] + Math.max(0, a - used), n[1] + Math.max(0.1 * used, b - used)];
	}, [0, 0]);
}

// ---- reference and table -----------------------------------------------------------------------------------------

/** Reference of the paired case for a value: the same name, or for a mode the nearest frequency within 2 %; in the unit of the value. */
export function referenceFor(refs: readonly CaseRef[], key: string, name: string, value: number, unit: string, toSI: (v: number, unit: string) => { v: number; dim: string } | null): number | null {
	const one = toSI(1, unit || '1'), zero = toSI(0, unit || '1');
	if (!one || !zero) return null;
	let best: number | null = null;
	for (const r of refs) {
		const si = toSI(r.value, r.unit || '1');
		if (!si || si.dim !== one.dim) continue;
		const v = (si.v - zero.v) / (one.v - zero.v);
		if (key.startsWith('mode:') ? Math.abs(v - value) <= 0.02 * Math.abs(v) : r.metric.toLowerCase() === name.toLowerCase()) if (best === null || Math.abs(v - value) < Math.abs(best - value)) best = v;
	}
	return best;
}

const cell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
/** Every value on every level, as computed. */
export function studyCsv(m: MeshStudy): string {
	const rows = ['value,group,unit,element size relative to the model,unknowns,elements,result,order,extrapolated,estimated error,no order because'];
	for (const { key, v } of choices(m.levels)) {
		const { values, unit, why } = valuesOf(m.levels, key), o = resultOf(m, key);
		m.levels.forEach((l, i) => rows.push([v.label ?? v.name, v.group ?? '', unit, String(l.h), String(l.dof), String(l.cells), values[i] === null || values[i] === undefined ? '' : String(values[i]), ...[o.order, o.extrapolated, o.error].map((x) => (x === null ? '' : String(x))), why || o.why].map(cell).join(',')));
	}
	return `${rows.join('\n')}\n`;
}
/** Order of a chosen value, or the reason why there is none. */
export function resultOf(m: MeshStudy, key: string): OrderResult {
	const { values, why } = valuesOf(m.levels, key);
	return why ? { order: null, extrapolated: null, error: null, why, note: '' } : orderOf(values, m.levels.map((l) => l.h), { nested: m.levels.every((l) => l.nested), time: m.time, element: m.element });
}
