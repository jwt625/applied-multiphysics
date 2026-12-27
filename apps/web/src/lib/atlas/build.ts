// SPDX-License-Identifier: GPL-3.0-or-later
// Observation tables + library entries -> pages of the Materials tab. Pure: files come in as text (disk.server.ts
// reads them while the site is built). Values are copied as stored; nothing is averaged, converted or joined.
import { createLibrary, parseMaterialText, parseQuantity, parseUnit, fromSI, toSI, PROPERTY_BY_NAME, type AltLeaf, type Component, type EvalOptions, type Leaf, type Library, type MaterialDoc } from '@amp/materials';
import { parseCondition, parseCsv, parseNumber, toRow } from '../../../../../packages/materials/src/observations.ts';
import { componentLabel, GROUP_LABEL, GROUPS, kindOf, labelOf } from './labels.ts';
import { PAGES, pageOfLib, type PageRule } from './pages.ts';
import { slug } from './licences.ts';
import { labelOfValue, NO_RECORDS, type Records } from './records.ts';
import { clean } from './words.ts';
import type { Axis, Cond, Curve, MaterialData, MaterialSummary, ModelLink, PropMeta, Row, Source, Status } from './types.ts';
import { FRESH } from '@amp/spec/fresh';

export interface AtlasInput {
	/** materials/*.yaml by id */
	library: ReadonlyMap<string, string>;
	/** materials/observations/ by relative path */
	tables: ReadonlyMap<string, string>;
	/** models that use a library entry, by entry id */
	models?: ReadonlyMap<string, ModelLink[]>;
	/** how the sources of the library entries were read */
	records?: Records;
}
export interface Atlas { materials: Array<{ summary: MaterialSummary; data: MaterialData }>; problems: string[] }

const na = (s: string | undefined): string => (!s || s === 'N/A' ? '' : s);
const p12 = (v: number): number => Number(v.toPrecision(12));

const CALCULATED = new Set(['calculated', 'derived', 'fitted']);
/** Quoted from another publication or a database, or known from the abstract only: quoted, whatever the basis. Then
 * calculated or fitted; measured; and all else (datasheet, handbook) quoted. */
export function statusOf(basis: string, read: string): Status {
	if (read !== 'primary_read') return 'quoted';
	return CALCULATED.has(basis) ? 'calculated' : basis === 'measured' ? 'measured' : 'quoted';
}

/** "Hall 1967": the surname as the citation spells it (the source key names it), else the first author or publisher; the
 * journal when the citation names no author. Without a year: that of an arXiv number, else "undated". */
export function shortCitation(key: string, citation: string, year: string, url = ''): string {
	const cite = citation.replace(/\(cites [\s\S]*$/, ''), first = cite.split(/, /)[0]!;
	const doi = /^Paper with DOI (\S+)/.exec(cite);
	if (doi) return `DOI ${doi[1]}`;
	const arxiv = /arxiv[.:/ ]*(?:abs\/)?(\d\d)\d\d\.\d{4,5}/i.exec(`${url} ${cite}`)?.[1];
	const y = (/^\d{4}$/.test(year) && (cite === citation || cite.includes(year)) ? year : '') || /\b(?:19|20)\d\d\b(?=\)?\.?\s*$)/.exec(cite)?.[0] || (arxiv ? `20${arxiv}` : '') || (cite === citation ? '' : (/\b(?:19|20)\d\d\b/.exec(cite)?.[0] ?? ''));
	const end = (name: string) => (y && name.includes(y) ? name : `${name}${y ? '' : ','} ${y || 'undated'}`);
	const stem = key.replace(/^rii_/, '').replace(/(19|20)\d\d[a-z]?.*$/, '').replace(/[^a-z]/g, '');
	const fold = (s: string) => s.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
	const word = stem.length > 1 ? cite.split(/[\s,;()/]+/).find((w) => /^\p{Lu}/u.test(w) && !/\d|-[a-z]{3}/.test(w) && fold(w) === stem) : undefined;
	if (word) return end(word.replace(/[.,;:]+$/, ''));
	const words = first.split(/\s+/);
	if (words.length > 3 && words.some((w) => /^[a-z]{5,}$/.test(w)) && !/ et al\b| \(/.test(first)) {
		const journal = cite.split(/, /).slice(1).find((s) => /[A-Z][a-z]*\. /.test(s) || /^arXiv/i.test(s));
		return end(journal ? journal.replace(/[ :]+[\d(].*$/, '') : `${words.slice(0, 4).join(' ')} ...`);
	}
	const lead = cite.replace(/^((?:[A-Z][a-z]?\.[- ]?)+)/, '').split(/,| \(|\. (?=[A-Z][a-z])| and /)[0]!.replace(/ (Jr|et al)\.?$/, '')
		.replace(/^The /, '').replace(/ (?:Company|Incorporated|Corporation.*|GmbH|Group)$/, '');
	return end(lead.replace(/[.,;:]+$/, ''));
}

const doiUrl = (s: string): string | undefined => (/^10\.\d{4,9}\/\S+$/.test(s) ? `https://doi.org/${s}` : /^https?:\/\/\S+$/.test(s) ? s : undefined);

const AXES: Record<string, Axis> = { T_K: 'T', wavelength_um: 'wavelength', frequency_Hz: 'frequency' };
const AXIS_TEXT: Record<string, string> = { strain: 'Strain', omega_reduced_rad_s: 'Reduced angular frequency (rad/s)', conversion_1: 'Conversion', time_s: 'Time (s)' };

function readCurve(text: string | undefined): Curve | string {
	if (text === undefined) return 'curve file missing';
	const t = parseCsv(text);
	if (t.header.length !== 2) return `curve has ${t.header.length} columns`;
	const i = t.header.findIndex((h) => h in AXES), a = i < 0 ? 0 : i, b = 1 - a, h = t.header[a]!;
	const x: number[] = [], y: number[] = [];
	for (const r of t.rows) {
		const u = parseNumber(r.cells[a] ?? ''), v = parseNumber(r.cells[b] ?? '');
		if (u === null || v === null) return 'curve holds text';
		x.push(u); y.push(v);
	}
	const axis = AXES[h];
	return axis ? { axis, x, y } : { axis: 'other', label: AXIS_TEXT[h] ?? h.replace(/_/g, ' '), x, y };
}

const cond = (s: string | undefined): Cond | undefined => { const c = parseCondition(s || 'N/A'); return c === null || c === 'N/A' ? undefined : c; };

/** Factor stored unit -> display unit; null when the two are not comparable. */
export function unitFactor(from: string, to: string): number | null {
	if (from === to) return 1;
	try {
		const a = parseUnit(from), b = parseUnit(to);
		return a.offset === 0 && b.offset === 0 && a.dim.every((d, i) => Math.abs(d - b.dim[i]!) < 1e-9) ? p12(a.factor / b.factor) : null;
	} catch { return null; }
}

class Page {
	rows: Row[] = [];
	sources: Record<string, Source> = {};
	private keys = new Map<string, string>();
	sets: MaterialData['sets'] = [];
	missing: MaterialData['missing'] = [];
	pointers: MaterialData['pointers'] = [];

	addSource(key: string, s: Omit<Source, 'short'>): string {
		const id = `${s.url ?? s.citation}|${s.licence ?? ''}`;
		const had = this.keys.get(id);
		if (had) return had;
		const base = shortCitation(key, s.citation, s.year ?? '', s.url);
		// two different publications with one short name get a letter
		const same = Object.values(this.sources).filter((o) => o.short.replace(/[b-z]$/, '') === base);
		const twin = Object.values(this.sources).find((o) => s.url && o.url === s.url && o.year === s.year);
		const short = twin ? twin.short : same.length ? `${base}${String.fromCharCode(97 + new Set(same.map((o) => o.short)).size)}` : base;
		const k = `s${this.keys.size + 1}`;
		this.keys.set(id, k);
		this.sources[k] = { citation: s.citation, short, ...(s.url ? { url: s.url } : {}), ...(s.year ? { year: s.year } : {}), ...(s.access ? { access: s.access } : {}), ...(s.licence ? { licence: s.licence } : {}) };
		return k;
	}
}

const sourceOf = (s: Record<string, string>): Omit<Source, 'short'> => ({ citation: s.citation!, url: doiUrl(s.doi_or_url!), year: na(s.year), access: na(s.access), licence: na(s.licence) });

function addTable(page: Page, group: string, id: string, files: ReadonlyMap<string, string>, problems: string[]): void {
	const text = files.get(`${id}.csv`);
	if (text === undefined) return;
	const src = parseCsv(files.get(`${id}.sources.csv`) ?? '');
	const meta = new Map(src.rows.map((r) => { const o = toRow(src.header, r.cells); return [o.source_id!, o] as const; }));
	// keys of sources inside remarks ("see altermatt2003") read as author and year
	const t = parseCsv(text);
	const cited = new Map(t.rows.map(({ cells }) => { const r = toRow(t.header, cells), s = meta.get(r.source_id!); return [/[^-]+--\d+$/.exec(r.obs_id!)?.[0] ?? '', s ? shortCitation(r.source_id!, s.citation!, s.year!, s.doi_or_url) : '']; }));
	/** "n_i--001, 006 to 008" in a remark -> "the values of Doe 1999, Roe 2001" */
	const named = (s: string): string => s.replace(/(?<![\w-])(\w+)--(\d+)((?:(?:, | and | to )\d{3}(?!\d))*)/g, (_all, p: string, first: string, more: string) => {
		const nums = [Number(first)];
		for (const [, sep, n] of more.matchAll(/(, | and | to )(\d{3})/g)) { if (sep === ' to ') for (let i = nums.at(-1)! + 1; i < Number(n); i++) nums.push(i); nums.push(Number(n)); }
		const who = [...new Set(nums.map((n) => cited.get(`${p}--${String(n).padStart(3, '0')}`)).filter(Boolean))];
		return who.length ? `the ${nums.length > 1 ? 'values' : 'value'} by ${who.join(', ')}` : `${nums.length > 1 ? 'other values' : 'another value'} on this page`;
	});
	const plain = (s: string | undefined): string => named(clean(na(s))).replace(/\b(?:rii_)?([a-z]{2,})((?:19|20)\d\d)[a-z]?\b/g, (all, a: string, y: string) => {
		const m = meta.get(all);
		return m ? shortCitation(all, m.citation!, m.year!) : `${a.charAt(0).toUpperCase()}${a.slice(1)} ${y}`;
	});
	for (const [key, s] of meta) {
		const m = /values not published here(?: \(([^)]*)\))?/.exec(s.note!);
		if (m) page.pointers.push({ source: page.addSource(key, sourceOf(s)), note: clean(m[1] ?? '') });
	}
	const members = new Map<string, Row[]>();
	const setOf = new Map<Row, string>();
	for (const { line, cells } of t.rows) {
		const r = toRow(t.header, cells);
		const s = meta.get(r.source_id!);
		const row: Row = {
			id: r.obs_id!, prop: r.property!, comp: componentLabel(r.property!, r.component!), form: na(r.form), process: plain(r.process),
			kind: kindOf(r.form!, r.process!, group), unit: r.unit!, basis: r.basis!, status: statusOf(r.basis!, r.read_status!),
			source: s ? [page.addSource(r.source_id!, sourceOf(s))] : [],
		};
		if (!s) problems.push(`${id} line ${line}: source not in the sources file`);
		if (na(r.curve)) {
			const c = readCurve(files.get(r.curve!));
			if (typeof c === 'string') problems.push(`${id} line ${line}: ${c}`); else row.curve = c;
		} else {
			const v = cond(r.value);
			if (v === undefined) { problems.push(`${id} line ${line}: no value`); continue; }
			row.value = v;
		}
		for (const [k, col] of [['T', 'T_K'], ['wavelength', 'wavelength_um'], ['frequency', 'frequency_Hz']] as const) { const v = cond(r[col]); if (v !== undefined) row[k] = v; }
		const th = parseNumber(r.thickness_um ?? '');
		if (th !== null) row.thickness = th;
		const u = na(r.uncertainty), n = parseNumber(u.replace(/\s*%$/, ''));
		if (n !== null) row.unc = u.endsWith('%') ? { rel: p12(n / 100) } : { abs: n };
		if (n !== null && r.uncertainty_origin !== 'stated') row.uncNote = r.uncertainty_origin === 'reading' ? 'reading of the plot' : plain(r.uncertainty_origin);
		const fitted = na(r.fitted_to) ? `fitted to: ${plain(r.fitted_to)}` : '';
		for (const [k, v] of [['conditions', plain(r.conditions)], ['method', plain(r.method)], ['locator', plain(r.locator)], ['note', [fitted, plain(r.note)].filter(Boolean).join('; ')]] as const) if (v) row[k] = v;
		page.rows.push(row);
		const l = labelOf(row.prop), key = na(r.set_id) || (l.param ? `${l.family}|${r.source_id}` : '');
		if (key) { members.set(key, [...(members.get(key) ?? []), row]); setOf.set(row, key); }
	}
	// sets with at least one coefficient are listed as sets; sets of plain properties (a stiffness tensor) are ordinary rows
	for (const rows of members.values()) {
		const first = rows.find((r) => labelOf(r.prop).param);
		if (!first) continue;
		const parts = (first.conditions ?? '').split('; ');
		const formula = parts.filter((p) => p.includes('=')).join('; ');
		const common = (k: 'T' | 'wavelength', unit: string) => { const v = first[k]; return typeof v === 'number' && rows.every((r) => r[k] === v) ? `${v} ${unit}` : ''; };
		const what = [parts[0] && !parts[0].includes('=') && parts[0].length < 60 ? parts[0] : '', first.comp, common('wavelength', 'um'), common('T', 'K')].filter(Boolean).join(', ');
		const source = first.source[0] ?? '';
		page.sets.push({ family: labelOf(first.prop).family, title: [page.sources[source]?.short ?? '', what].filter(Boolean).join(', '), formula, source });
		for (const r of rows) r.set = page.sets.length - 1;
	}
}

const VAR_AXIS = { T: 'T', lambda: 'wavelength', f: 'frequency' } as const;
/** SI -> axis unit (K, um, Hz) */
const AXIS_SI = { T: 1, lambda: 1e-6, f: 1 } as const;
type Var = keyof typeof VAR_AXIS;

/** Conditions a fit of two variables is read at when the other one is drawn. */
export const READ_AT = { T: 293.15, lambda: 1.55e-6, f: 1e6 } as const;

interface LibValue { value?: number; curve?: Curve; at: Partial<Record<Var, number>> }

/** The stored leaf as the solvers evaluate it (getProperty): a number, or samples over its own range. */
function libValues(lib: Library, id: string, prop: string, leaf: Leaf | AltLeaf, comp: string | undefined, c: Component | undefined): LibValue[] {
	const form = c !== undefined && typeof c === 'object' ? c : c === undefined ? leaf : null;
	const opts: EvalOptions = { ...(comp ? { component: comp } : {}), ...('use' in leaf ? { alternative: (leaf as AltLeaf).id } : {}) };
	const at = (o: EvalOptions): number => p12(lib.getProperty(id, prop, { ...opts, ...o }).value as number);
	const vars: Array<{ v: Var; pts: number[]; lo: number; hi: number }> = [];
	const si = (x: number, unit: string) => toSI(x, parseUnit(unit));
	if (form?.table) vars.push({ v: form.table.x, pts: form.table.xs.map((x) => si(x, form.table!.x_unit)), lo: si(form.table.xs[0]!, form.table.x_unit), hi: si(form.table.xs.at(-1)!, form.table.x_unit) });
	for (const f of form?.fit?.vars ?? []) {
		let lo = si(f.range[0], f.unit), hi = si(f.range[1], f.unit);
		const v = leaf.valid?.[f.name];
		if (v && 'range' in v) { lo = Math.max(lo, si(v.range[0], v.unit)); hi = Math.min(hi, si(v.range[1], v.unit)); }
		const N = hi > lo ? 160 : 0, log = lo > 0 && hi / lo > 3;
		vars.push({ v: f.name, lo, hi, pts: Array.from({ length: N + 1 }, (_, i) => (i === N ? hi : log ? lo * (hi / lo) ** (i / N) : lo + (hi - lo) * (i / Math.max(1, N)))) });
	}
	if (!vars.length) return [{ ...FRESH, value: at({}), at: {} }];
	return vars.flatMap((a): LibValue[] => {
		const fixed: Partial<Record<Var, number>> = {};
		for (const b of vars) if (b !== a) fixed[b.v] = Math.min(b.hi, Math.max(b.lo, READ_AT[b.v]));
		if (a.pts.length < 2 && vars.length > 1) return [];
		const x: number[] = [], y: number[] = [];
		for (const q of a.pts) {
			// the end points of data stated in air fall just outside after the conversion to vacuum wavelength: left out
			try { y.push(at({ ...fixed, [a.v]: q })); x.push(p12(q / AXIS_SI[a.v])); } catch (e) { if ((e as Error).name !== 'MaterialRangeError') throw e; }
		}
		// a zero of the fit comes out as a rounding remainder
		const top = Math.max(...y.map(Math.abs)) * 1e-12;
		return x.length > 1 ? [{ curve: { axis: VAR_AXIS[a.v], x, y: y.map((v) => (Math.abs(v) < top ? 0 : v)) }, at: fixed }] : x.length ? [{ ...FRESH, value: y[0]!, at: { ...fixed, [a.v]: a.pts[0]! } }] : [];
	});
}

/** What the engine does with data stated in air (packages/materials library.ts): remark of the value. */
function airNote(prop: string, l: Leaf | AltLeaf, points: number): string {
	if (l.n_medium !== 'air') return '';
	const what = prop === 'n' || prop === 'kappa' ? 'the simulation converts wavelength and index from air to vacuum, so the values differ slightly from the printed table' : 'the simulation converts the wavelength from air to vacuum, not the value';
	return `source data are air values; ${what}${l.table && points && points < l.table.xs.length ? '; the point at the end of the range is left out' : ''}`;
}

function addLibrary(page: Page, group: string, doc: MaterialDoc, lib: Library, records: Records, problems: string[]): void {
	const cite = (keys: string | string[] | undefined): string[] => ([] as string[]).concat(keys ?? []).flatMap((k) => {
		const s = doc.sources[k];
		if (!s) return [];
		return [page.addSource(k.replace(/_/g, ''), { citation: s.citation, url: s.doi ? doiUrl(s.doi) : s.url, year: /\b((19|20)\d\d)\b(?!.*\b(19|20)\d\d\b)/.exec(s.citation)?.[1], access: { open: 'open', vendor_open: 'open', paywalled: 'paywalled', local_cache: 'N/A' }[s.access].replace('N/A', ''), licence: records.sources.get(`${doc.id}/${k}`)?.licence || s.licence })];
	});
	for (const [prop, leaf] of Object.entries(doc.properties)) {
		const unit = PROPERTY_BY_NAME.get(prop)!.unit;
		if (leaf.value === 'N/A') page.missing.push({ name: labelOf(prop).name, why: clean(leaf.missing ?? '') });
		for (const l of [leaf, ...leaf.alternatives] as Array<Leaf | AltLeaf>) {
			if (l.value === 'N/A') continue;
			const comps: Array<[string | undefined, Component | undefined]> = l.tensor ? Object.entries(l.tensor.components) : [[undefined, undefined]];
			for (const [comp, c] of comps) {
				if (c === 'N/A' || (typeof c === 'object' && c.value === 'N/A')) { if (l === leaf) page.missing.push({ name: `${labelOf(prop).name}, ${componentLabel(prop, comp!)}`, why: clean(leaf.missing ?? '') }); continue; }
				let vals: LibValue[];
				try { vals = libValues(lib, doc.id, prop, l, comp, c); } catch (e) { problems.push(`${doc.id} ${prop}: ${(e as Error).message}`); continue; }
				vals.forEach((v, i) => {
					const alt = 'use' in l ? (l as AltLeaf) : null;
					const cText = l.conditions?.text ?? '';
					const label = labelOfValue(records, doc.id, prop, alt?.id ?? '', l.basis ?? '', ([] as string[]).concat(l.source ?? []), l.reading);
					const form = group === 'dielectric_film' || doc.id.endsWith('-film') ? 'film' : 'bulk';
					const row: Row = {
						id: ['library', doc.id, prop, comp, alt?.id, i ? i + 1 : ''].filter(Boolean).join('--'), prop, comp: comp ? componentLabel(prop, comp) : '',
						form, process: '', kind: kindOf(form, `${doc.name}`, group), unit, basis: l.basis ?? '', status: label.status, ...(label.unrecorded ? { unrecorded: true as const } : {}),
						source: cite(l.source), lib: alt ? 'alternative' : 'default', libName: doc.name,
					};
					if (v.curve) row.curve = v.curve; else row.value = v.value!;
					if (i) row.twin = page.rows.at(-i)!.id;
					for (const k of ['T', 'lambda', 'f'] as const) {
						if (v.curve?.axis === VAR_AXIS[k]) continue;
						const fixed = v.at[k], w = l.valid?.[k], q = l.conditions?.[k];
						if (fixed !== undefined) row[VAR_AXIS[k]] = p12(fixed / AXIS_SI[k]);
						else if (w && 'range' in w) {
							const [a, b] = w.range.map((x) => p12(fromSI(toSI(x, parseUnit(w.unit)), parseUnit(k === 'T' ? 'K' : k === 'f' ? 'Hz' : 'um')))) as [number, number];
							row[VAR_AXIS[k]] = a === b ? a : [a, b];
						} else if (q) { const n = parseQuantity(q); if (n) row[VAR_AXIS[k]] = p12(n.si / AXIS_SI[k]); }
					}
					const u = l.uncertainty;
					if (u && !('na' in u)) {
						const f = unitFactor(u.unit ?? l.unit, unit) ?? 1;
						row.unc = { ...(u.abs !== undefined ? { abs: p12(u.abs * f) } : {}), ...(u.rel !== undefined ? { rel: u.rel } : {}), ...(u.range && parseUnit(l.unit).offset === 0 ? { range: [p12(u.range[0] * f), p12(u.range[1] * f)] as [number, number] } : {}) };
						if (u.note) row.uncNote = clean(u.note);
					}
					const kind = l.cte_kind === 'secant' ? `mean from ${l.T_ref ?? 'the reference temperature'}` : l.cte_kind === 'instantaneous' ? 'instantaneous' : '';
					const both = vals.length > 1 ? `fit in ${vals.map((x) => ({ T: 'temperature', wavelength: 'wavelength', frequency: 'frequency', thickness: 'thickness', other: '' })[x.curve!.axis]).join(' and ')}, drawn at one value of the other` : '';
					const conditions = clean([cText, kind, both].filter(Boolean).join('; '));
					if (conditions) row.conditions = conditions;
					const loc = (typeof c === 'object' && c.locator) || l.locator;
					if (loc) row.locator = clean(loc);
					const note = [alt ? `alternative: ${alt.use}` : '', label.note, airNote(prop, l, v.curve?.x.length ?? 0), l.analog_of ? `value of ${l.analog_of}` : '', l.derivation ?? '', l.note ?? '', l.valid?.note ?? '', l.above_T && !alt ? `above ${l.valid?.T && 'range' in l.valid.T ? `${l.valid.T.range[1]} ${l.valid.T.unit}` : 'this range'}: ${l.above_T.note}` : ''].filter(Boolean).join('; ');
					if (note) row.note = clean(note);
					page.rows.push(row);
				});
			}
		}
	}
}

/** Pages of the tables and entries that exist: the listed rules first, then one page for everything else. */
export function pageRules(libIds: readonly string[], tableIds: readonly string[]): PageRule[] {
	const lib = new Set(libIds), tab = new Set(tableIds), used = new Set<string>();
	const out: PageRule[] = [];
	for (const p of PAGES) {
		const l = (p.lib ?? []).filter((x) => lib.has(x)), t = (p.tables ?? []).filter((x) => tab.has(x));
		l.forEach((x) => used.add(`l:${x}`)); t.forEach((x) => used.add(`t:${x}`));
		if (l.length || t.length) out.push({ ...p, lib: l, tables: t });
	}
	const rest = new Map<string, PageRule>();
	const at = (id: string) => rest.get(id) ?? (rest.set(id, { id, lib: [], tables: [] }), rest.get(id)!);
	for (const x of lib) if (!used.has(`l:${x}`)) at(pageOfLib(x)).lib!.push(x);
	for (const x of tab) if (!used.has(`t:${x}`)) at(x.replace(/^optical-/, '')).tables!.push(x);
	return [...out, ...rest.values()];
}

const pretty = (id: string) => { const s = id.replace(/[-_]/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

export function buildAtlas(input: AtlasInput): Atlas {
	const problems: string[] = [];
	const docs: MaterialDoc[] = [];
	for (const [id, text] of input.library) {
		const r = parseMaterialText(text, id);
		if (r.ok && r.doc) docs.push(r.doc); else problems.push(`${id}: ${r.issues.map((i) => `${i.path} ${i.message}`).join('; ')}`);
	}
	const lib = createLibrary(docs);
	const byId = new Map(docs.map((d) => [d.id, d]));
	const tableIds = [...input.tables.keys()].filter((f) => /^[^/]+\.csv$/.test(f) && !f.endsWith('.sources.csv')).map((f) => f.replace(/\.csv$/, ''));
	const materials = pageRules([...byId.keys()], tableIds).map((rule) => {
		const own = rule.lib!.map((x) => byId.get(x)!);
		const cls = rule.class ?? own[0]?.class ?? '';
		const page = new Page();
		for (const d of own) addLibrary(page, d.class, d, lib, input.records ?? NO_RECORDS, problems);
		for (const t of rule.tables!) addTable(page, cls, t, input.tables, problems);

		const props = new Map<string, PropMeta>();
		for (const r of page.rows) {
			let m = props.get(r.prop);
			if (!m) {
				const l = labelOf(r.prop);
				m = { id: r.prop, name: l.name, symbol: l.symbol, group: l.group, unit: l.unit || r.unit, units: {}, ...(l.param ? { param: true as const } : {}) };
				props.set(r.prop, m);
			}
			if (!(r.unit in m.units)) {
				const f = unitFactor(r.unit, m.unit);
				if (f !== null) m.units[r.unit] = f; else if (!m.param) problems.push(`${r.id}: unit ${r.unit} cannot be shown in ${m.unit}`);
			}
		}
		const order = (m: PropMeta) => GROUPS.indexOf(m.group as (typeof GROUPS)[number]);
		const list = [...props.values()].sort((a, b) => order(a) - order(b));
		const name = rule.name ?? own[0]?.name ?? pretty(rule.id);
		const count = new Map<string, number>();
		const counted = page.rows.filter((r) => !r.twin);
		for (const r of counted) count.set(r.prop, (count.get(r.prop) ?? 0) + 1);
		const models = new Map<string, ModelLink>();
		for (const x of rule.lib!) for (const m of input.models?.get(x) ?? []) models.set(m.id, m);
		const summary: MaterialSummary = {
			id: rule.id, name, group: GROUP_LABEL[cls] ?? 'Other', about: clean(own.map((d) => (d.description ?? '').replace(/\s+/g, ' ')).filter(Boolean).join(' ')), lib: rule.lib!,
			kinds: [...new Set(page.rows.map((r) => r.kind))].filter((k) => k !== 'form not stated').sort(),
			props: list.filter((m) => !m.param).map((m) => ({ id: m.id, name: m.name, n: count.get(m.id)! })),
			values: counted.length, points: page.rows.reduce((n, r) => n + (r.lib ? 0 : (r.curve?.x.length ?? 0)), 0),
			sources: new Set(page.rows.flatMap((r) => r.source.map((s) => page.sources[s]!.short))).size,
			pointers: page.pointers.length, models: [...models.values()],
			families: [...new Set(page.sets.map((s) => s.family))].map((f) => ({ id: `f-${slug(f)}`, name: f, n: page.sets.filter((s) => s.family === f).length })),
		};
		// the ids of the tables stay in the repository: the page and the downloads number the values
		const nr = new Map(page.rows.map((r, i) => [r.id, String(i + 1)]));
		for (const r of page.rows) { r.id = nr.get(r.id)!; if (r.twin) r.twin = nr.get(r.twin)!; }
		const data: MaterialData = { id: rule.id, name, props: list, rows: page.rows, sources: page.sources, sets: page.sets, pointers: page.pointers, missing: page.missing };
		return { summary, data };
	});
	materials.sort((a, b) => a.summary.name.localeCompare(b.summary.name, 'en'));
	return { materials, problems };
}
