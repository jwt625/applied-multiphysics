// SPDX-License-Identifier: GPL-3.0-or-later
// Values of an expression on a slice through a 3D body.
import type { CellPoints, NodalValues } from '../results/api.ts';

export type OnCut = { /** at the drawn points */ points: Float64Array } | { /** at the nodes, to be drawn as a field */ nodes: Float64Array; note: string } | { error: string };

/** Values with the infinite ones (the logarithm of 0) moved to the lowest or highest finite value, the ends of the colours. */
export function finiteEnds(v: Float64Array): Float64Array {
	let lo = Infinity, hi = -Infinity;
	for (const x of v) if (Number.isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; }
	return hi < lo ? v : v.map((x) => (x === -Infinity ? lo : x === Infinity ? hi : x));
}

/** Reads an item at the instant `now` of a running period (null: as it stands). Another quantity than the plotted one (`same`
 *  false) that has no value at that instant is read as it stands. */
export const atInstant = (ask: (at: CellPoints | 'cells' | undefined, phase: number | null) => Promise<NodalValues>, now: number | null, same: boolean) => async (at?: CellPoints | 'cells'): Promise<NodalValues> => {
	const v = await ask(at, now);
	return now === null || same || (v.values && !v.error) ? v : ask(at, null);
};

/**
 * An expression is read at the drawn points, each in its own cell. Between the nodes a quadratic field can pass below
 * zero where all its nodal values are positive; a logarithm or root then has no value there. Such an expression is taken
 * at the nodes and interpolated, as on a 2D map and as for the range of its colours.
 */
export async function onCut(at: CellPoints, read: (at?: CellPoints) => Promise<NodalValues>): Promise<OnCut> {
	if (!at.cell.length) return { points: new Float64Array(0) };
	const p = await read(at);
	if (p.values && !p.error) return { points: finiteEnds(p.values) };
	const n = await read();
	if (n.values && !n.error) return { nodes: finiteEnds(n.values), note: 'values of the expression at the nodes, interpolated: between them it is not defined everywhere' };
	return { error: p.error ?? n.error ?? 'no values' };
}
