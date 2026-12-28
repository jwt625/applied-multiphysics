// SPDX-License-Identifier: GPL-3.0-or-later
// Display helpers: length unit chosen from the model size, categorical domain colours (UI only, no meaning).
export function lengthUnit(size: number): { unit: string; f: number } {
	if (size < 1e-4) return { unit: 'um', f: 1e6 };
	if (size < 0.2) return { unit: 'mm', f: 1e3 };
	if (size < 2) return { unit: 'cm', f: 1e2 };
	return { unit: 'm', f: 1 };
}

const BODIES = 10;
export function domainColors(n: number): string[] {
	return Array.from({ length: n }, (_, i) => token(`--body-${(i % BODIES) + 1}`));
}

const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** Display form of a unit string, the one used everywhere (display only; the model file keeps ASCII): micro sign, degree
 *  sign, ohm sign, raised whole exponents, middle dot, no unit for "1". */
export function unitLabel(u: string | null | undefined): string {
	if (!u || u === '1') return '';
	return u
		.replace(/(^|[^A-Za-z])u(?=[A-Za-z])(?!nit)/g, '$1µ')
		.replace(/\bdeg([CF])\b/g, '°$1')
		.replace(/(^|[^A-Za-z]|[fpnumkMGµ])[oO]hms?(?![A-Za-z])/g, '$1Ω')
		.replace(/\^(-?\d+)(?![\d./])/g, (_, n: string) => [...n].map((c) => SUP[c]).join(''))
		.replace(/\*/g, '·');
}
/** A quantity as typed in the model ("0.5 um", {value, unit} as text): the same number, its unit in display form. */
export function quantityLabel(text: string): string {
	const m = /^([-+]?[\d.]+(?:[eE][-+]?\d+)?)\s+([A-Za-z][^\s]*)$/.exec(text.trim());
	return m ? `${m[1]} ${unitLabel(m[2])}` : text;
}import { token } from '../ui/palette.ts';

