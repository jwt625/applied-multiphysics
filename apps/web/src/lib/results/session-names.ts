// SPDX-License-Identifier: GPL-3.0-or-later
// The names for expression fields from the open model and its displayed result (expression-names.ts).
import { loadPhysics } from '../engine/physics';
import type { NameSource } from '../ui/name-source';
import type { Session } from '../workbench/session.svelte';
import { datasetStudy, unsolvedStudy } from '../state/study-results';
import { physicsOf } from './chains';
import { formulaNames, resultNames } from './expression-names';
import { formulaNotes } from './formula-notes';

export const namesOf = (s: () => Session): NameSource => ({
	results: (pointer) => async () => { const words = await loadPhysics(), x = s(); return resultNames({ data: x.model.data, pointer, sol: x.solution, mesh: x.mesh, solved: x.answers, params: x.activeParams, words }); },
	notes: (pointer, text) => {
		const x = s(), at = /^\/results\/plots\/(\d+)\/items\/(\d+)\/expr$/.exec(pointer), d = x.model.data as { results?: { plots?: Array<{ data?: unknown; items?: Array<{ data?: unknown }> }> } } | null, g = at && d?.results?.plots?.[Number(at[1])];
		if (!g || !x.solution || !x.mesh) return [];
		const set = String(g.items?.[Number(at[2])]?.data ?? g.data ?? ''), study = datasetStudy(d, set);
		if (!study || unsolvedStudy(d, set, x.answers) !== null) return [];
		const P = physicsOf(d, study);
		return formulaNotes(text, x.solution, x.mesh, { params: x.activeParams, ...(P.length === 1 ? { physicsId: String(P[0]!.id) } : {}) });
	},
	formula: (but) => () => formulaNames(s().model.data, s().model.parsed?.params, but),
});
