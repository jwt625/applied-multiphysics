// SPDX-License-Identifier: GPL-3.0-or-later
// An evaluation that gets another dataset (Settings.svelte): `over` names domains or boundaries of a solution, which a
// cut line, a cut plane or cut points do not have. It is taken out in the same operation; back on a solution it is asked
// for again by the check of the model.
import { setOp, getAt } from '../state/diff.ts';
import type { JsonPatchOp } from '@amp/spec/types';
import { datasetShape } from './plot-ops.ts';

type O = Record<string, unknown>;

/** Patch that goes with setting `pointer` to `value`; empty when nothing follows. */
export function followDataset(data: unknown, pointer: string, value: unknown): JsonPatchOp[] {
	const m = /^(\/results\/evaluations\/\d+)(\/items\/\d+)?\/data$/.exec(pointer);
	if (!m) return [];
	const group = getAt(data, m[1]!) as O | undefined, items = Array.isArray(group?.items) ? (group.items as O[]) : [];
	const id = value === undefined && m[2] ? group?.data : value;
	if (typeof id !== 'string') return [];
	const kind = datasetShape(data, id).kind;
	if (kind === null || kind === 'domain') return [];
	// a dataset of the group holds for the items that name none
	const at = m[2] ? [Number(m[2].slice(7))] : items.flatMap((it, i) => (it.data === undefined ? [i] : []));
	return at.flatMap((i) => (items[i]?.over === undefined ? [] : setOp(data, `${m[1]}/items/${i}/over`, undefined)));
}
