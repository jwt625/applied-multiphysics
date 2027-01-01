// SPDX-License-Identifier: GPL-3.0-or-later
// A material value that depends on direction (workbench/TensorValue.svelte): the symmetry and its components, as the
// model file has them. A component that is not typed yet is left out, and the file then says that it is missing.
import { jsonEq } from './diff.ts';
import { isObj, type O } from './edit-base.ts';
import { quantityFromText } from '../ui/field-values.ts';

export interface Tensor { symmetry: string; unit?: string; components: O }
export const isTensor = (v: unknown): v is Tensor => isObj(v) && typeof v.symmetry === 'string' && isObj(v.components);

/** symmetries and components in words; others are called as in the file */
const WORDS: Readonly<Record<string, string>> = { uniaxial: 'along and across an axis', perp: 'across', par: 'along' };
export const symmetryWord = (x: string): string => WORDS[x] ?? x.replace(/-/g, ' ');

/** The value in another form: '' = one value for all directions. undefined = nothing of the former one fits, and the
 *  first value typed writes the new form. */
export function inForm(v: unknown, symmetry: string, names: readonly string[]): unknown {
	if (!symmetry) {
		const all = isTensor(v) ? Object.values(v.components) : [], one = all[0];
		if (!isTensor(v) || one === undefined || !all.every((x) => jsonEq(x, one))) return undefined;
		return v.unit && v.unit !== '1' && typeof one === 'number' ? { value: one, unit: v.unit } : one;
	}
	if (isTensor(v)) {
		const kept = names.filter((n) => v.components[n] !== undefined);
		return kept.length ? { ...v, symmetry, components: Object.fromEntries(kept.map((n) => [n, v.components[n]])) } : undefined;
	}
	// along and across the axis the same: this means what one value meant
	return v !== undefined && symmetry === 'uniaxial' ? { symmetry, components: Object.fromEntries(names.map((n) => [n, v])) } : undefined;
}

/** What a new form leaves out: the components that it has no place for, or the one value for all directions; '' = nothing. */
export function leftOut(before: unknown, after: unknown): string {
	if (before === undefined || after === undefined || before === after) return '';
	if (!isTensor(after)) return isTensor(before) && !Object.values(before.components).every((x) => jsonEq(x, Object.values(before.components)[0])) ? Object.keys(before.components).map(symmetryWord).join(', ') : '';
	if (!isTensor(before)) return Object.values(after.components).some((x) => jsonEq(x, before)) ? '' : 'the one value for all directions';
	return Object.keys(before.components).filter((c) => !(c in after.components)).map(symmetryWord).join(', ');
}

/** One component typed; an empty text takes it away, and the last one the value (undefined). */
export function withComponent(v: unknown, symmetry: string, names: readonly string[], name: string, text: string): Tensor | undefined {
	const was = isTensor(v) && v.symmetry === symmetry ? v : { symmetry, components: {} as O }, old = was.components[name];
	// a bare number keeps the unit that this component had for itself
	const next = quantityFromText(text, old);
	const c = Object.fromEntries(names.flatMap((n) => { const x = n === name ? next : was.components[n]; return x === undefined || x === '' ? [] : [[n, x]]; }));
	return Object.keys(c).length ? { ...was, components: c } : undefined;
}

/** The unit of the numbers; empty = the base unit. The numbers stay. */
export function withUnit(v: Tensor, unit: string): Tensor {
	const { unit: _u, components, ...rest } = v;
	return unit.trim() ? { ...rest, unit: unit.trim(), components } : { ...rest, components };
}

/** The file wants a unit for bare numbers: without one they are in the base unit, as the field says. */
export const inBaseUnit = (v: Tensor, base: string): Tensor =>
	(base !== '1' && !v.unit && Object.values(v.components).some((x) => typeof x === 'number') ? withUnit(v, base) : v);
