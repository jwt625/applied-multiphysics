// SPDX-License-Identifier: GPL-3.0-or-later
// The names for expression fields from the open model and its displayed result (expression-names.ts).
import { loadPhysics } from '../engine/physics';
import type { NameSource } from '../ui/name-source';
import type { Session } from '../workbench/session.svelte';
import { formulaNames, resultNames } from './expression-names';

export const namesOf = (s: () => Session): NameSource => ({
	results: (pointer) => async () => { const words = await loadPhysics(), x = s(); return resultNames({ data: x.model.data, pointer, sol: x.solution, mesh: x.mesh, solved: x.solvedStudy, params: x.activeParams, words }); },
	formula: (but) => () => formulaNames(s().model.data, s().model.parsed?.params, but),
});
