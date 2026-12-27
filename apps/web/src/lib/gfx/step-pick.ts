// SPDX-License-Identifier: GPL-3.0-or-later
// Which stored values of a field belong to a step of the solution. The step is always the index in the solution's own
// list of steps, not the place in the field's list: in a coupled solution a field can have only some of the steps (the
// optical and the mechanical modes of a disk) or none (the voltage behind optical modes).
import { singleStep } from '@amp/spec';
import type { FieldData, Solution } from '@amp/spec/types';
import { plotSteps } from '../results/adapter.ts';

/** Steps a field is stored at, ascending; empty for a field without steps. */
export const stepsIn = (list: readonly FieldData[]): number[] => list.flatMap((f) => (f.step === undefined ? [] : [f.step])).sort((a, b) => a - b);

/** "0 to 3", "0, 4": steps in words. */
export function stepText(steps: readonly number[]): string {
	return steps.length > 2 && steps.at(-1)! - steps[0]! === steps.length - 1 ? `${steps[0]} to ${steps.at(-1)}` : steps.join(', ');
}

/**
 * The entry of one field (all entries of `list` have the same name and physics) at a step. A field without steps holds for
 * every step. A field that has steps but not this one gives no entry and the reason: never the values of another step.
 */
export function pickStep(list: readonly FieldData[], step: number | 'last', name = list[0]?.name ?? ''): { field: FieldData | null; missing: string } {
	if (!list.length) return { field: null, missing: '' };
	const have = stepsIn(list);
	if (!have.length) return { field: list[0]!, missing: '' };
	const k = step === 'last' ? have.at(-1)! : step, f = list.find((x) => x.step === k);
	return f ? { field: f, missing: '' } : { field: null, missing: `${name} has no step ${k} (it has ${stepText(have)})` };
}

/**
 * The step a 2D or 3D plot draws: the one it names, by index or by value (results/adapter.ts, as line plots and tables).
 * Of several it draws one: the step of the toolbar (`at`) when it is among them, else the first; `of` counts them. No step
 * when the plot names none; a selection that cannot be read gives the reason.
 */
export function plotStep(sel: unknown, sol: Solution | null | undefined, at?: number): { step?: number | 'last'; of?: number; error?: string } {
	if (!sol) { const step = singleStep(sel); return step === undefined ? {} : { step }; }
	try {
		const all = plotSteps(sel, sol);
		if (!all?.length) return {};
		return all.length === 1 ? { step: all[0]! } : { step: at !== undefined && all.includes(at) ? at : all[0]!, of: all.length };
	} catch (e) { return { error: (e as Error).message }; }
}
