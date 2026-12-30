// SPDX-License-Identifier: GPL-3.0-or-later
// `steps` of a plot, an item, a dataset or an evaluation as the settings show it (StepField.svelte), and back. The model
// file counts from 0, the page from 1. A form that the list cannot show stays as text.
import { parseYaml } from '@amp/spec';
import { text } from './field-values.ts';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const whole = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0;

export type StepForm = { kind: 'unset' | 'all' | 'first' | 'last' } | { kind: 'one'; step: number } | { kind: 'several' | 'values' | 'text'; text: string };
export function stepForm(v: unknown): StepForm {
	if (v === undefined) return { kind: 'unset' };
	if (v === 'all' || v === 'first' || v === 'last') return { kind: v };
	if (whole(v)) return { kind: 'one', step: v };
	if (Array.isArray(v) && v.length === 1 && whole(v[0])) return { kind: 'one', step: v[0] };
	if (Array.isArray(v) && v.length && v.every(whole)) return { kind: 'several', text: v.map((k) => k + 1).join(', ') };
	if (isObj(v) && Object.keys(v).length === 2 && Array.isArray(v.values) && v.values.length && v.values.every((x) => typeof x === 'number') && typeof v.unit === 'string') return { kind: 'values', text: `${v.values.join(', ')}${v.unit ? ` ${v.unit}` : ''}` };
	return { kind: 'text', text: text(v) };
}
/** "1, 3, 5 to 8" -> [0, 2, 4, 5, 6, 7]; null when it is no list of numbers from 1 */
export function severalFromText(s: string): number[] | null {
	const out: number[] = [];
	for (const p of s.replace(/\s*(?:to|-)\s*/g, '-').split(/[\s,;]+/).filter(Boolean)) {
		const m = /^(\d+)(?:-(\d+))?$/.exec(p), a = Number(m?.[1]), b = Number(m?.[2] ?? m?.[1]);
		if (!m || a < 1 || b < a || b - a > 10000) return null;
		for (let k = a; k <= b; k++) if (!out.includes(k - 1)) out.push(k - 1);
	}
	return out.length ? out : null;
}
/** "1.2, 3 MHz" -> {values: [1.2, 3], unit: MHz}; null when it is not that. Without a unit: `unit` */
export function valuesFromText(s: string, unit: string): { values: number[]; unit: string } | null {
	const next = /[\s,;]*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/y, v: number[] = [];
	let at = 0;
	for (let m = next.exec(s); m; m = next.exec(s)) { v.push(Number(m[1])); at = next.lastIndex; }
	const u = s.slice(at).trim() || unit;
	return v.length && v.every(Number.isFinite) && !/^[.,;+-]/.test(u) ? { values: v, unit: u || '1' } : null;
}
/** the text of the last resort, as the model file writes it */
export function formFromText(s: string): unknown {
	if (!s.trim()) return undefined;
	const y = parseYaml(`v: ${s.trim()}\n`);
	return !y.issues.length && isObj(y.data) ? y.data.v : s.trim();
}
