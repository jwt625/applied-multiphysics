// SPDX-License-Identifier: GPL-3.0-or-later
// A new results entry starts with what the visitor has to choose left open (results/plot-ops.ts fills in the first body or
// edge). One that is there by itself would be averaged or drawn along with the one that is chosen then.
import type { Mesh } from '@amp/spec/types';
import { isObj, type O } from './edit-base.ts';

/** With a single body or edge there is no choice, and it stays. */
export function leaveOpen(node: O | null, mesh: Pick<Mesh, 'entities'> | null | undefined): O | null {
	if (!isObj(node) || !mesh) return node;
	const { domains, boundaries } = mesh.entities;
	if (Array.isArray(node.over) && domains.length > 1) return { ...node, over: [] };
	if (node.type === 'edge' && Array.isArray(node.select) && boundaries.length > 1) return { ...node, select: [] };
	return node;
}
