// SPDX-License-Identifier: GPL-3.0-or-later
// Downloads of a material or one of its properties. Values and units as stored, one CSV line per number (a curve
// gives one line per point), sources and licences in comment lines on top; the YAML holds the same content nested.
import { licenceUrl } from './licences.ts';
import type { Cond, MaterialData, Row, Source } from './types.ts';

const ABOUT = 'Collected for applied-multiphysics (https://github.com/jwt625/applied-multiphysics). Numbers and citations only; cite the original source of each value.';
/** our own part only; the terms of the sources follow with each source */
export const LICENCE = 'Licence of this compilation and its table format: CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). It does not cover the rights of the original sources: their terms are listed with each source below and still apply, including attribution where a source asks for it.';
const CHANGES = 'Changes to the sources: numbers were extracted from text, tables, figures or data files, and converted to common units where the source uses others.';
/** `nr` counts the values of the material; the points of a curve share it, and only the first one carries the long texts. */
export const CSV_COLUMNS = ['nr', 'property', 'component', 'role', 'form', 'process', 'thickness_um', 'value', 'value_high', 'unit', 'T_K', 'T_K_high', 'wavelength_um', 'wavelength_um_high', 'frequency_Hz', 'frequency_Hz_high', 'other_axis', 'other_x', 'status', 'basis', 'uncertainty', 'uncertainty_unit', 'conditions', 'method', 'source', 'locator', 'note'] as const;

const cell = (v: unknown): string => { const s = v === undefined || v === null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const nrOf = (d: MaterialData) => new Map(d.rows.map((r, i) => [r, i + 1]));
const line1 = (s: string) => s.replace(/\s+/g, ' ').trim();
const role = (r: Row) => (r.lib === 'default' ? 'used in simulations' : r.lib === 'alternative' ? 'alternative of the simulation library' : 'collected value');
type Pair = [number | '', number | ''];
const pair = (c: Cond | undefined): Pair => (c === undefined ? ['', ''] : typeof c === 'number' ? [c, ''] : c);

const pick = (d: MaterialData, prop?: string) => {
	const rows = d.rows.filter((r) => !prop || r.prop === prop), used = new Set(rows.flatMap((r) => r.source));
	return { rows, sources: Object.entries(d.sources).filter(([k]) => used.has(k)) };
};
const sourceText = (s: Source) => line1([s.citation, s.url ?? '', `licence: ${[s.licence || 'not stated', licenceUrl(s.licence)].filter(Boolean).join(', ')}`].filter(Boolean).join(' | '));

export function toCsv(d: MaterialData, prop?: string): string {
	const { rows, sources } = pick(d, prop);
	const out = [`# ${d.name}`, `# ${ABOUT}`, `# ${LICENCE}`, `# ${CHANGES}`, '# nr: number of the value. A curve has one line per point with the same nr; process, conditions, method, locator and note stand on its first line.', ...sources.map(([k, s]) => `# source ${k}: ${sourceText(s)}`), ...(prop ? [] : d.pointers.map((p) => `# values not published here (${p.note}): ${sourceText(d.sources[p.source]!)}`)), CSV_COLUMNS.join(',')];
	const nr = nrOf(d);
	for (const r of rows) {
		const u = r.unc, unc: [string | number, string] = u?.abs !== undefined ? [u.abs, r.unit] : u?.rel !== undefined ? [Number((u.rel * 100).toPrecision(12)), '%'] : u?.range ? [`${u.range[0]}..${u.range[1]}`, r.unit] : ['', ''];
		const put = (v: Pair, a: { T?: number; wavelength?: number; frequency?: number; thickness?: number; other?: number }, first = true) => { const long = (s?: string) => (first ? s : ''); out.push([
			nr.get(r), r.prop, r.comp, role(r), r.form, long(r.process), a.thickness ?? r.thickness, ...v, r.unit,
			...pair(a.T ?? r.T), ...pair(a.wavelength ?? r.wavelength), ...pair(a.frequency ?? r.frequency),
			a.other === undefined ? '' : r.curve!.label, a.other, r.status + (r.unrecorded ? ', source type not recorded' : ''), r.basis, ...unc, long(r.conditions), long(r.method), r.source.join(' '), long(r.locator), long(r.note)].map(cell).join(',')); };
		const c = r.curve;
		if (c) c.x.forEach((x, i) => put([c.y[i]!, ''], { [c.axis]: x }, i === 0)); else put(pair(r.value), {});
	}
	return `${out.join('\n')}\n`;
}

type Y = string | number | boolean | undefined | Y[] | { [k: string]: Y };
/** Block YAML with JSON scalars and one-line number lists: enough for these files, no library needed in the browser. */
export function yaml(v: Y, pad = ''): string {
	if (Array.isArray(v)) return v.every((x) => typeof x !== 'object') ? `[${v.map((x) => JSON.stringify(x)).join(', ')}]` : v.map((x) => `\n${pad}- ${yaml(x, `${pad}  `).replace(/^\n\s*/, '')}`).join('');
	if (v && typeof v === 'object') return Object.entries(v).filter(([, x]) => x !== undefined && x !== '').map(([k, x]) => { const s = yaml(x, `${pad}  `); return `\n${pad}${k}:${s.startsWith('\n') ? '' : ' '}${s}`; }).join('') || '{}';
	return JSON.stringify(v ?? null);
}

export function toYaml(d: MaterialData, prop?: string): string {
	const { rows, sources } = pick(d, prop);
	const axis = { T: 'T_K', wavelength: 'wavelength_um', frequency: 'frequency_Hz', thickness: 'thickness_um' } as const;
	const nr = nrOf(d);
	const doc: Y = {
		material: d.name, about: ABOUT, licence: LICENCE, changes: CHANGES,
		sources: Object.fromEntries(sources.map(([k, s]): [string, Y] => [k, { citation: line1(s.citation), url: s.url, licence: s.licence || 'not stated', licence_url: licenceUrl(s.licence), access: s.access }])),
		not_published_here: prop || !d.pointers.length ? undefined : d.pointers.map((p): Y => ({ values: p.note, citation: line1(d.sources[p.source]!.citation), url: d.sources[p.source]!.url })),
		values: rows.map((r): Y => ({
			nr: nr.get(r), property: r.prop, component: r.comp, role: role(r), form: r.form, process: r.process, thickness_um: r.thickness,
			value: r.value, unit: r.unit,
			curve: r.curve ? { x: r.curve.axis === 'other' ? r.curve.label : axis[r.curve.axis], xs: r.curve.x, ys: r.curve.y } : undefined,
			T_K: r.T, wavelength_um: r.wavelength, frequency_Hz: r.frequency, status: r.status + (r.unrecorded ? ', source type not recorded' : ''), basis: r.basis,
			uncertainty: r.unc ? { abs: r.unc.abs, rel: r.unc.rel, range: r.unc.range } : undefined, uncertainty_note: r.uncNote,
			conditions: r.conditions, method: r.method, source: r.source, locator: r.locator, note: r.note,
		})),
	};
	return `${yaml(doc).trimStart()}\n`;
}
