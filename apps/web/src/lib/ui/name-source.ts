// SPDX-License-Identifier: GPL-3.0-or-later
// Where the fields of a form get the names for their list (ExpressionList.svelte): set once by the form that holds the model.
import { getContext, setContext } from 'svelte';
import type { ExprGroup } from '../results/expression-names.ts';
import type { Field } from '../schema/form.ts';

/** looks the names up when the list opens */
export type Names = () => ExprGroup[] | Promise<ExprGroup[]>;
export interface NameSource {
	/** for the field of a results item at this place */ results(pointer: string): Names;
	/** what to know about the picture of this formula of a plot */ notes?(pointer: string, text: string): string[];
	/** for a parameter formula; without one parameter and those made from it */ formula(but?: string): Names;
}
const KEY = Symbol('names for expressions');
export const giveNames = (s: NameSource): void => { setContext(KEY, s); };
export const nameSource = (): NameSource | undefined => getContext<NameSource | undefined>(KEY);

const marked = (s: unknown): boolean => { const x = (s ?? {}) as Record<string, unknown>; return x['x-amp-expression'] === 'results' || /\/ResultExpr$/.test(String(x.$ref ?? '')); };
/** the field takes an expression of results (the schema says so), alone or next to a fixed word */
export const takesResults = (f: Field): boolean => marked(f.schema) || ((f.schema.anyOf ?? f.schema.oneOf ?? []) as unknown[]).some(marked);
