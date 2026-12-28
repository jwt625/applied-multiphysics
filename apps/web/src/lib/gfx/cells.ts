// SPDX-License-Identifier: GPL-3.0-or-later
// Copies of a periodic cell for the graphics view (lane array-and-animate, 2026-12-27): counts, translations and factors
// from an array dataset or the view's own setting, and the reasons why an array is not drawn. The factors come from
// @amp/post/array (checked against the solved field). Pure (test/cells.test.ts).
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { cellCopies, cellFactors, turnedCopies, modeOverlap, realRepeat, type CellCopy, type CellPeriod, type Factor, type FactorSource } from '@amp/post/array';
import { isComplex, type Wave } from './wave.ts';

export type ArrayPhase = 'floquet' | 'off' | 'stated';
export interface ArrayAsk { copies: number[]; phase: ArrayPhase; /** stated wave vector (1/m) */ k?: number[] | null; /** stated translations (m) */ offsets?: number[][] | null }
export interface Cells {
	copies: CellCopy[];
	/** dx, dy, re, im per copy (2D) */
	inst2: Float32Array;
	/** middle of the array relative to the solved cell (m) */
	mid: number[];
	/** some copy differs by a phase or an amplitude */
	phased: boolean;
	source: FactorSource;
	k: number[] | null;
	factors: Factor[];
	/** distance from one copy to the next per direction (m): of a sector, along the rim */
	steps: number[];
	/** largest amplitude of a copy (1 without loss) */
	amp: number;
}
/** no more copies than this are drawn at once */
export const MAX_COPIES = 400;

export function arrayCells(ask: ArrayAsk, periods: CellPeriod[], mesh: Mesh, sol: Solution | null, field: FieldData | null, wave: Wave | null, comp = -1): Cells | { error: string } | null {
	const own = ask.offsets?.length ? ask.offsets : null;
	const D = own ?? periods.map((p) => p.d);
	const counts = D.map((_, i) => Math.max(1, Math.round(ask.copies[i] ?? 1)));
	const total = counts.reduce((a, b) => a * b, 1);
	if (!D.length || total <= 1) return null;
	const T = own ? undefined : periods.find((p) => p.turn)?.turn;
	if (T && mesh.dim !== 3) return { error: 'a sector is repeated around its axis in 3D models only' };
	if (T && periods.length > 1) return { error: 'a sector is repeated around its axis only' };
	// the component along the axis (z) is the same in every sector
	if (T && sol && field && (wave ? wave.kind !== 'mises' && wave.parts.length === 1 && wave.parts[0]!.re.components > 1 && wave.parts[0]!.k !== 2 : field.components > 1 && comp !== 2)) return { error: 'the x and y components point in another direction in every sector. Plot the length of the vector or its z component' };
	if (total > MAX_COPIES) return { error: `${total} copies are more than the ${MAX_COPIES} that are drawn` };
	const per: CellPeriod[] = own ? own.map((d, i) => ({ id: `direction ${i + 1}`, d, a: new Int32Array(0), b: new Int32Array(0) })) : periods;
	let factors: Factor[] = D.map(() => ({ re: 1, im: 0 })), source: FactorSource = 'off', k: number[] | null = null;
	if (sol && field && ask.phase !== 'off') {
		const step = field.step ?? 0;
		if (ask.phase === 'stated') {
			if (!ask.k) return { error: 'the wave vector of the array is not known' };
			const f = cellFactors(sol, step, mesh, per, ask.k);
			if ('error' in f) return f;
			({ factors, source, k } = f);
		} else if (periods.length || !own) {
			const f = cellFactors(sol, step, mesh, periods, 'floquet');
			if ('error' in f) return f;
			if (!own) ({ factors, source, k } = f);
			else if (f.k) { const g = cellFactors(sol, step, mesh, per, f.k); if (!('error' in g)) ({ factors } = g); source = f.source; k = f.k; }
			else if (f.factors.some((x) => Math.hypot(x.re - 1, x.im) > 1e-6)) return { error: 'the wave vector is not stated by the solution, so the phase of these offsets is not known' };
		}
		if (!isComplex(wave)) {
			const why = realRepeat(field, own ? [] : periods, factors);
			if (why) return { error: `${why}. Plot the complex field, or set the phase to off` };
		}
	}
	const box = T ? [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < mesh.nodes.length; i += 3) { lo = Math.min(lo, mesh.nodes[i]!); hi = Math.max(hi, mesh.nodes[i]!); } return [lo, hi] as const; }) : [];
	const steps = T ? [2 * Math.sin(Math.PI / T.sectors) * Math.hypot(...[0, 1].map((i) => Math.max(...box[i]!.map((x) => Math.abs(x - T.centre[i]!)))))] : D.map((d) => Math.hypot(...d));
	const copies = T ? turnedCopies(counts[0]!, T, factors[0]!, box.map(([a, b]) => (a + b) / 2)) : cellCopies(counts, D, factors), dim = mesh.dim, inst2 = new Float32Array(4 * copies.length), mid = new Array<number>(dim).fill(0);
	copies.forEach((c, i) => { inst2.set([c.off[0]!, c.off[1]!, c.re, c.im], 4 * i); for (let a = 0; a < dim; a++) mid[a]! += c.off[a]! / copies.length; });
	return { copies, inst2, mid, steps, source, k, factors, phased: factors.some((f, i) => counts[i]! > 1 && Math.hypot(f.re - 1, f.im) > 1e-9), amp: Math.max(...copies.map((c) => Math.hypot(c.re, c.im))) };
}

/** One sentence on the phase of the copies (tooltip of the array control). */
export function phaseText(c: Cells): string {
	const turned = !!c.copies[0]?.rot;
	const deg = c.factors.map((f) => `${((-Math.atan2(f.im, f.re) * 180) / Math.PI).toFixed(1)}°`).join(', ');
	const src = { bands: turned ? 'waves around the axis of the shown solution' : 'wave vector of the shown solution', port: 'tangential wave vector of the drive', sides: 'factor between the two sides of the solved field', stated: 'stated wave vector', off: 'no phase: plain repeat' }[c.source];
	return c.source === 'off' ? src : `${src}: the phase falls by ${deg} from one ${turned ? 'sector' : 'cell'} to the next`;
}

/**
 * The mode of `b` that continues mode `step` of `a` on the same mesh: the largest overlap of the cell-periodic parts of
 * the shapes (a swept wave vector or parameter). null when the solutions store no comparable shapes.
 */
export function followMode(a: Solution, step: number, b: Solution, nodes: ArrayLike<number>, dim: number): number | null {
	const shapes = (s: Solution) => {
		const out = new Map<number, { re: ArrayLike<number>; im: ArrayLike<number> | null; components: number; name: string }>();
		for (const f of s.fields) {
			if (f.space === 'DG0' || f.step === undefined || out.has(f.step) || /_(im|abs)$|^norm/.test(f.name)) continue;
			const im = f.name.endsWith('_re') ? s.fields.find((x) => x.name === `${f.name.slice(0, -3)}_im` && x.step === f.step && x.physics === f.physics) : null;
			out.set(f.step, { re: f.data, im: im?.data ?? null, components: f.components, name: f.name });
		}
		return out;
	};
	const kOf = (s: Solution, i: number): number[] => { const w = (s as unknown as { wave2d?: { bands?: { k?: number[][]; fieldSteps?: Array<{ step: number; k: number }>; turn?: unknown } } }).wave2d?.bands, q = w?.fieldSteps?.find((x) => x.step === i); return (q && !w?.turn && w?.k?.[q.k]) || new Array<number>(dim).fill(0); };
	const from = shapes(a).get(step);
	if (!from) return null;
	let best: number | null = null, most = 0;
	for (const [i, to] of shapes(b)) {
		if (to.name !== from.name) continue;
		const o = modeOverlap(nodes, dim, from, kOf(a, step), to, kOf(b, i));
		if (o > most) { most = o; best = i; }
	}
	return best;
}
