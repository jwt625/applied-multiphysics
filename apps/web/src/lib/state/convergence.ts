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

export const KINDS = ['nonlinear', 'linear', 'time'] as const;
export const KIND_TITLE: Readonly<Record<ConvergenceCurve['kind'], string>> = { nonlinear: 'Nonlinear iterations', linear: 'Linear iterations', time: 'Time steps' };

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
		c.kind === 'time' ? '' : `${n} ${n === 1 ? 'solve' : 'solves'}${bad ? `, ${bad} did not reach the tolerance` : ''}`,
		c.dropped ? `${c.dropped} more solves are not kept, to save memory` : ''
	].filter(Boolean).join('\n');
	const where = (k: number): string => {
		if (c.kind === 'time') return y[k]! > 0 ? `step of ${Number((1 / y[k]!).toPrecision(4))} s` : '';
		const j = at[k] ?? 0, s = c.solves[j];
		return s ? [n > 1 && !c.dropped ? `solve ${j + 1} of ${n}` : '', s.at ?? '', s.tol === undefined ? '' : `tolerance ${s.tol < 1e-3 ? s.tol.toExponential() : s.tol}`, s.ok === false ? 'not reached' : ''].filter(Boolean).join(', ') : '';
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
