// SPDX-License-Identifier: GPL-3.0-or-later
// Mesh convergence of the values of a solved study (DevLog-092 s.8): the same study on nested meshes, every value of
// each level kept, and for the chosen value the observed order, the extrapolated value and the error of the finest mesh,
// or the reason why there is none. Order and extrapolation come from the evaluation harness (eval/src/metrics.ts), the
// modes are followed through the levels by accuracy.ts. What a level will cost is estimated from the solved ones.
import { NO_ORDER, observedOrder, richardsonRule } from '../../../../../packages/eval/src/metrics.ts';
import type { Mesh, Solution } from '@amp/spec/types';
import { series, type LevelRecord } from './accuracy.ts';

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
	/** model, study and sweep point it belongs to */
	spec: string; of: string;
}

// ---- values ----------------------------------------------------------------------------------------------------

/** Value `key` on every level, coarse to fine; a mode by its frequency on the first level. `why`: it cannot be followed. */
export function valuesOf(levels: readonly MeshLevel[], key: string): { values: Array<number | null>; unit: string; why: string } {
	const m = /^mode:(\d+)$/.exec(key);
	if (m) {
		const first = levels[0], recs = levels.map((l) => ({ h: l.h, dof: l.dof, ms: l.ms, meshHash: '', cells: l.cells, ...(l.modes ?? { values: [], unit: '' }) }));
		if (!first) return { values: [], unit: '', why: '' };
		const s = series({ levels: recs, def: { metric: '', quantity: { eigen: true }, label: '' } }, first.h, Number(m[1]));
		return s.reason ? { values: levels.map((l, i) => (i ? null : (l.modes?.values[Number(m[1])] ?? null))), unit: s.unit, why: /^0 Hz/.test(s.reason) ? 'a mode at zero frequency has no error of the mesh' : 'the mode cannot be followed through the meshes' } : { values: s.values, unit: s.unit, why: '' };
	}
	const vs = levels.map((l) => l.values[key]);
	const lost = levels.length > 1 && levels[0]?.modes && !sameModes(levels) ? 'the modes change their order between the meshes, so a value read by the number of its mode cannot be compared' : '';
	return { values: vs.map((v) => v?.value ?? null), unit: vs.find((v) => v)?.unit ?? '', why: lost || vs.find((v) => v?.why)?.why || '' };
}

/** Every mode of the first level keeps its number on all the others. */
function sameModes(levels: readonly MeshLevel[]): boolean {
	const [a, ...rest] = levels.map((l) => l.modes?.values ?? []);
	return rest.every((b) => a!.every((v, i) => { let best = 0; b.forEach((x, k) => { if (Math.abs(x - v) < Math.abs(b[best]! - v)) best = k; }); return best === i || Math.abs(b[best]! - (b[i] ?? NaN)) <= 1e-9 * Math.abs(v); }));
}

/** Values that can be chosen, in the order of the first level: modes, evaluated items, scalars of the physics. */
export function choices(levels: readonly MeshLevel[]): Array<{ key: string; v: LevelValue }> {
	const L = levels[0];
	if (!L) return [];
	const modes = (L.modes?.values ?? []).map((value, k) => ({ key: `mode:${k}`, v: { name: `mode ${k + 1}`, unit: L.modes!.unit, value, tip: 'Followed through the meshes by its nearest value' } }));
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

/** largest memory a level may take on this page, bytes */
export const MEMORY_LIMIT = 2e9;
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
	// time: solving grows with the unknowns at least and with the work of a factor at most
	const g = prev ? Math.max(1, last.ms / prev.ms) ** (1 / Math.log2(prev.h / last.h)) : 0;
	const [lo, hi] = g ? [g, Math.min(g * 1.8, solid ? 40 : 8)] : solid ? [4, 20] : [2, 6];
	return { dof, bytes, ms: [last.ms * lo ** k, last.ms * Math.max(lo, hi) ** k] };
}

/** Why a level is left out, '' when it fits. */
export function tooLarge(c: Cost): string {
	if (c.bytes > MEMORY_LIMIT) return `needs about ${(c.bytes / 1e9).toFixed(1)} GB of memory, more than the ${MEMORY_LIMIT / 1e9} GB set for this page`;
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
