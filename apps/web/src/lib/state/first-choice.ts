// SPDX-License-Identifier: GPL-3.0-or-later
// A new results entry starts with what the visitor has to choose left open (results/plot-ops.ts fills in the first body or
// edge). One that is there by itself would be averaged or drawn along with the one that is chosen then.
import type { Mesh } from '@amp/spec/types';
import type { JsonPatchOp } from '@amp/spec/types';
import { arr, isObj, type O } from './edit-base.ts';

/** With a single body or edge there is no choice, and it stays. */
export function leaveOpen(node: O | null, mesh: Pick<Mesh, 'entities'> | null | undefined): O | null {
	if (!isObj(node) || !mesh) return node;
	const { domains, boundaries } = mesh.entities;
	if (Array.isArray(node.over) && domains.length > 1) return { ...node, over: [] };
	if (node.type === 'edge' && Array.isArray(node.select) && boundaries.length > 1) return { ...node, select: [] };
	// a place that is made up would be read as a value
	if (node.type === 'cutpoint' && Array.isArray(node.points)) return { ...node, points: [] };
	// the middle of a body that stands around 0 is 0, not the rounding of its ends
	if (node.type === 'slice' && Array.isArray(node.at)) return { ...node, at: node.at.map((a) => (isObj(a) && typeof a.value === 'number' && Math.abs(a.value) < 1e-9 ? { ...a, value: 0 } : a)) };
	return node;
}
const FILLS: ReadonlySet<unknown> = new Set(['surface', 'volume']);
/** A plot draws one picture that fills the bodies: a new one is it, and those before it are switched off. */
export function alone(data: unknown, pointer: string, type: string): { ops: JsonPatchOp[]; ids: string[] } {
	const m = /^\/results\/plots\/(\d+)\/items\/\d+$/.exec(pointer), plot = m && isObj(data) && isObj(data.results) ? arr(data.results.plots)[Number(m[1])] : null, out = { ops: [] as JsonPatchOp[], ids: [] as string[] };
	if (!isObj(plot) || !FILLS.has(type) || (plot.type !== 'plot2d' && plot.type !== 'plot3d')) return out;
	arr(plot.items).forEach((x, i) => { if (isObj(x) && FILLS.has(x.type) && x.enabled !== false) { out.ids.push(String(x.id)); out.ops.push({ op: Object.hasOwn(x, 'enabled') ? 'replace' : 'add', path: `/results/plots/${m![1]}/items/${i}/enabled`, value: false }); } });
	return out;
}
