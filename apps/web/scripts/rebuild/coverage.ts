// SPDX-License-Identifier: GPL-3.0-or-later
// Table of parts (DevLog-101, job 0A): which entries, settings and forms of a value the model files use, and which
// visible control of the workbench makes each. No browser. Nothing is judged by its name: every value of every model is
// typed through the functions that the form calls (schema/form.ts, schema/groups.ts, ui/field-values.ts, ui/table.ts,
// ui/step-form.ts, state/*-ops.ts), and what these write is compared with the value of the model; every entry is looked
// up in the menu of its row at the moment when it would be added, and added by the operation of that menu.
// What stands in a .svelte file cannot be called from here and is repeated: which editor a field gets (`control`, from
// workbench/Settings.svelte, workbench/FieldTree.svelte and ui/FieldEditor.svelte), the value field of a material (`ownValue`, MaterialForm.svelte),
// and the fields of the notes (`notes`, NotesForm.svelte). Change them together.
// All files of sims/ count. Those that the library does not list are marked: nothing of them goes to the library or the site.
//   node --no-warnings apps/web/scripts/rebuild/coverage.ts [--write] [--parts]
//     --write: DevLog/research/interface-coverage.json; --parts: every part that has no full control, one line each
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import type { Field, JS } from '../../src/lib/schema/form.ts';
import type { MenuEntry, PlotCtx } from '../../src/lib/results/plot-ops.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { applyPatch, classifyString, parseYaml, resolveParams, resolveQuantity, units, validateSpec, ENTITY_ID } = await import('@amp/spec');
const { physicsRegistry, RESULT_NAMES, studyReadiness } = await import('@amp/physics');
const { stepLength } = await import('@amp/geom/spec');
const { walkerOf } = await import('../../src/lib/schema/walker.ts');
const { fieldsOf, formItems, PROPERTY_GROUPS } = await import('../../src/lib/schema/groups.ts');
const V = await import('../../src/lib/ui/field-values.ts');
const TV = await import('../../src/lib/state/tensor-value.ts');
const T = await import('../../src/lib/ui/table.ts');
const S = await import('../../src/lib/ui/step-form.ts');
const { keyChoices, nameChoices, setChoices, wordsOf } = await import('../../src/lib/ui/names.ts');
const { viewLevel } = await import('@amp/spec/view-elements');
const { nested } = await import('../../src/lib/schema/nested.ts');
const { getAt, jsonEq, setOp } = await import('../../src/lib/state/diff.ts');
const { modelAddMenu, treeOpPatch } = await import('../../src/lib/state/edit-ops.ts');
const { idProblem } = await import('../../src/lib/state/edit-base.ts');
const { newModelText, SPACES } = await import('../../src/lib/state/new-model.ts');
const P = await import('../../src/lib/state/params.ts');
const W = await import('../../src/lib/state/sweep.ts');
const { optionProblems } = await import('../../src/lib/state/options.ts');
const { ORIGINS } = await import('../../src/lib/state/origins.ts');
const { NEEDS, placesOf } = await import('../../src/lib/state/notes.ts');
const { noteFields } = await import('../../src/lib/state/note-ops.ts');
const R = await import('../../src/lib/results/plot-ops.ts');
const { datasetShape } = await import('../../src/lib/results/chains.ts');
const { datasetStudy } = await import('../../src/lib/state/study-results.ts');
const { EXAMPLE_TYPES } = await import('../../src/lib/library/example-types.ts');

type O = Record<string, any>;
const ROOT = new URL('../../../../', import.meta.url), reg = physicsRegistry(), w = walkerOf(reg);
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? x : []);
const listed = new Set(Object.keys(EXAMPLE_TYPES));

/** control: a visitor can make it. list: it can, as a plain list "1, 2, 5 GHz" in one line. code: brackets or braces must
 *  be typed into one line. refused: a control is there and refuses or changes this value. none: there is no control. */
export type State = 'control' | 'list' | 'code' | 'refused' | 'none' | 'unknown';
interface Hit { state: State; /** the control */ by: string; why?: string; /** what it writes */ out?: unknown }
interface Part { path: string; form: string; state: State; by: string; why: string; n: number; models: Set<string>; others: Set<string>; example: { model: string; pointer: string; value: string } }

const parts = new Map<string, Part>();
/** parts of each model that no control makes */
const ofModel = new Map<string, Set<Part>>();
let model = '', D: O = {}, scope: ReturnType<typeof resolveParams>['scope'];

function note(path: string, form: string, h: Hit, pointer: string, value: unknown): void {
	const why = h.why ?? '', key = [path, form, h.state, h.by, why].join('|');
	let p = parts.get(key);
	if (!p) parts.set(key, (p = { path, form, state: h.state, by: h.by, why, n: 0, models: new Set(), others: new Set(), example: { model, pointer, value: JSON.stringify(value)?.slice(0, 160) ?? '' } }));
	if (listed.has(model) && !p.models.size) p.example = { model, pointer, value: JSON.stringify(value)?.slice(0, 160) ?? '' };
	p.n++;
	(listed.has(model) ? p.models : p.others).add(model);
	if (h.state !== 'control' && h.state !== 'list') { const m = ofModel.get(model) ?? new Set(); m.add(p); ofModel.set(model, m); }
}

// ---- the same meaning --------------------------------------------------------------------------------------------------

const near = (a: number, b: number) => a === b || Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));
const resolved = (v: unknown) => { try { return resolveQuantity(v, scope); } catch { return null; } };
const scalarQ = (v: unknown) => typeof v === 'number' || typeof v === 'string' || (isObj(v) && ('expr' in v || ('value' in v && !Array.isArray(v.value))));
/** {value: [..], unit} as a list of quantities */
const spread = (v: unknown): unknown => (isObj(v) && Array.isArray(v.value) && 'unit' in v && Object.keys(v).length === 2 ? v.value.map((x: unknown) => ({ value: x, unit: v.unit })) : v);
export function same(a0: unknown, b0: unknown): boolean {
	if (jsonEq(a0, b0)) return true;
	const a = spread(a0), b = spread(b0);
	if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
	if (scalarQ(a) && scalarQ(b)) {
		const p = resolved(a), q = resolved(b);
		return !!p && !!q && (p.na || q.na ? p.na === q.na : near(p.si, q.si) && units.dimEq(p.dim, q.dim));
	}
	return isObj(a) && isObj(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
}

// ---- forms of a value --------------------------------------------------------------------------------------------------

/** space and time in a formula, outside units in brackets */
const varsIn = (s: string) => [...new Set(s.replace(/\[[^\]]*\]/g, ' ').match(/(?<![\w.])[xyzrt](?![\w(.])/g) ?? [])].filter((n) => !scope.has(n));
function quantityForm(v: unknown): string {
	if (typeof v === 'number') return 'number';
	if (isObj(v) && 'expr' in v) return varsIn(String(v.expr)).length ? 'function of position or time, with a unit beside it' : 'formula with a unit beside it';
	if (isObj(v)) return v.value === 'N/A' ? 'not available' : 'number with unit';
	const c = classifyString(String(v));
	return c.kind === 'na' ? 'not available' : c.kind === 'literal' ? (c.unit === '1' ? 'number' : 'number with unit') : varsIn(String(v)).length ? 'function of position or time' : 'formula';
}
function formOf(f: Pick<Field, 'widget'>, v: unknown): string {
	const k = f.widget.kind;
	if (k === 'selection') return 'selection';
	if (k === 'enum' || k === 'some') return 'choice';
	if (k === 'boolean') return 'switch';
	if (k === 'number') return 'number';
	if (k === 'idlist') return 'list of names';
	if (k === 'quantity') return quantityForm(v);
	if (k === 'vector') { const L = spread(v); return Array.isArray(L) && L.some((x) => /formula|function/.test(quantityForm(x))) ? 'vector with formulas' : 'vector'; }
	if (k === 'string') return 'text';
	return shapeOf(v);
}
function shapeOf(v: unknown): string {
	if (Array.isArray(v)) return v.some(isObj) ? 'list of entries' : v.some(Array.isArray) ? 'list of points or lists' : 'list of values';
	return isObj(v) ? ('symmetry' in v ? 'tensor' : 'value' in v || 'expr' in v ? quantityForm(v) : 'group of named values') : typeof v === 'boolean' ? 'switch' : typeof v === 'number' ? 'number' : 'word or number';
}

// ---- typing one value into its field -------------------------------------------------------------------------------------

const qText = (v: unknown): string => (isObj(v) ? ('expr' in v ? `(${v.expr})*1[${v.unit}]` : v.value === 'N/A' ? 'N/A' : `${v.value} ${v.unit}`) : String(v));
const meant = (by: string, out: unknown, v: unknown, why = 'writes another value'): Hit => (same(out, v) ? { state: 'control', by, out } : { state: 'refused', by, why, out });

function typeQuantity(v: unknown, dim: string, by = 'value field'): Hit {
	if (isObj(v) && 'expr' in v) {
		// the field takes one text: the unit is multiplied in, which a unit with an offset does not allow
		try { if (units.parseUnit(v.unit).offset) return { state: 'refused', by, why: 'a formula in degrees cannot be typed; it must be written anew in K' }; } catch { /* said below */ }
		return { state: 'control', by, out: V.quantityFromText(qText(v), undefined, dim) };
	}
	return meant(by, V.quantityFromText(qText(v), undefined, dim), v);
}
function typeVector(v: unknown, n: number, dim: string): Hit {
	const L = spread(v);
	if (!Array.isArray(L)) return { state: 'refused', by: 'vector fields', why: 'not a vector' };
	let out: unknown;
	if (L.length !== n) out = V.vectorFromText(L.map(qText).join(', '), dim);
	else L.forEach((x, i) => { out = V.setComponent(out, i, qText(x), n, dim); });
	return meant('vector fields', out, v);
}
/** One line of text. Anything that needs brackets or braces is code. */
function typeLine(f: Field, v: unknown, n: number): Hit {
	const isList = f.schema.type === 'array', items = f.widget.kind === 'snippet' && f.widget.items ? { ...f.widget.items, n: f.widget.items.n ?? n } : undefined;
	const flat = Array.isArray(v) && v.every((x) => !Array.isArray(x) && (!isObj(x) || 'unit' in x)), plain = !isObj(v) && !Array.isArray(v), q = isObj(v) && 'unit' in v && !Array.isArray(v.value);
	const text = flat ? (v as unknown[]).map(qText).join(', ') : plain ? String(v) : q ? qText(v) : JSON.stringify(v);
	const out = V.structureFromText(text, isList, items);
	if (same(out, v)) return { state: plain || q ? 'control' : flat ? (isList ? 'list' : 'code') : 'code', by: 'one-line text', out, ...(flat && !isList ? { why: 'a list in brackets' } : plain || q || flat ? {} : { why: shapeOf(v) }) };
	const code = V.structureFromText(JSON.stringify(v), isList, items);
	return same(code, v) ? { state: 'code', by: 'one-line text', out: code, why: shapeOf(v) } : { state: 'refused', by: 'one-line text', why: 'writes another value', out };
}
/** The parts of a table, each cell typed in its turn. */
function typeTable(f: Field, t: NonNullable<ReturnType<typeof T.tableOf>>, v: unknown[], path: string): Hit {
	let rows: unknown[] = [];
	const names = new Map(Object.entries(D.params ?? {}).map(([k]) => [k, '']));
	for (const [r, want] of v.entries()) for (const [c, col] of t.columns.entries()) {
		const s = col.read(want);
		if (s !== '') rows = T.typeCell(t, r, c, s, names)(rows)!.rows;
	}
	// what a row has beside its columns: "More of this layer" (TableField.svelte), fields without lists of names
	for (const [r, want] of v.entries()) if (isObj(want)) for (const x of w.fields(D, `${f.pointer}/${r}`, want).filter((y) => y.value !== undefined && !t.shown.has(y.key))) {
		const h = control(x, `${path}[].${x.key}`);
		note(`${path}[].${x.key}`, formOf(x, x.value), h, x.pointer, x.value);
		if (isObj(rows[r]) && h.out !== undefined) (rows[r] as O)[x.key] = h.out;
	}
	const own = (L: unknown[]) => L.map((x) => (isObj(x) && t.kind !== 'points' ? Object.fromEntries(Object.entries(x).filter(([k]) => t.shown.has(k))) : x));
	return same(own(rows), own(v)) ? { state: 'control', by: `table of ${t.kind}`, out: rows } : { state: 'refused', by: `table of ${t.kind}`, why: 'a cell writes another value', out: rows };
}

const options = new Map<string, string>();
/** the choice is grey in this model, with the reason (state/options.ts); asked once per setting, choice and space */
function grey(f: Field, v: string | number, path: string): string {
	const key = `${path}|${v}|${D.geometry.dim}${D.geometry.axisym ?? ''}`;
	if (!options.has(key)) {
		// a setting that must be there stands at another of its choices before this one is picked
		const was = f.required && f.widget.kind === 'enum' ? f.widget.options.find((x) => x !== String(v)) : undefined;
		const numbers = f.widget.kind === 'enum' && f.widget.numbers, before = applyPatch(D, [was === undefined ? { op: 'remove', path: f.pointer } : { op: 'replace', path: f.pointer, value: numbers ? Number(was) : was }]).doc;
		options.set(key, optionProblems(before, reg, f.pointer, was, [String(v)], arr(D.studies)[0]?.id ?? null, studyReadiness as never, numbers).get(String(v)) ?? '');
	}
	return options.get(key)!;
}

const space = (pointer: string) => { const m = /^\/results\/datasets\/(\d+)/.exec(pointer); return m ? datasetShape(D, D.results.datasets[Number(m[1])].data).embed : Number(D.geometry?.dim ?? 2); };
const headsOf = () => (D.geometry?.axisym ? ['r', 'z'] : ['x', 'y', 'z']);

/** library files by their reference, for the names of published sets */
const fileOf = (ref: string) => { const url = new URL(`${ref}.yaml`, ROOT); return existsSync(url) ? (parseYaml(readFileSync(url, 'utf8')).data as O) : undefined; };
/** a field inside another one: noted as a part of its own */
function part(x: Field, path: string): unknown { const h = control(x, path); note(path, formOf(x, x.value), h, x.pointer, x.value); return h.out ?? x.value; }

/** Which editor a field gets and what it writes (workbench/Settings.svelte, FieldTree.svelte, ui/FieldEditor.svelte). */
function control(f: Field, path: string): Hit {
	const v = f.value as any, dim = space(f.pointer), k = f.widget.kind;
	{
		if (typeof f.schema['x-amp-ref'] === 'string') {
			const o = R.refOptions(D, f.pointer, f.schema['x-amp-ref'] as string).find((x) => x.id === v);
			return !o ? { state: 'refused', by: 'list of entries', why: 'not in the list' } : o.ok ? { state: 'control', by: 'list of entries', out: v } : { state: 'refused', by: 'list of entries', why: `grey: ${o.why}` };
		}
		if (f.key === 'steps' && /^\/results\/(plots|datasets|evaluations)\//.test(f.pointer)) {
			const s = S.stepForm(v), out = s.kind === 'several' ? S.severalFromText(s.text) : s.kind === 'values' ? S.valuesFromText(s.text, '1') : s.kind === 'one' ? s.step : s.kind === 'text' ? undefined : s.kind;
			return s.kind === 'text' ? { state: 'code', by: 'list of steps', why: 'as in the model file', out: v } : meant('list of steps', out, Array.isArray(v) && v.length === 1 ? v[0] : v);
		}
		const alts = (f.schema.anyOf ?? f.schema.oneOf) as JS[] | undefined;
		if (k === 'snippet' && alts?.length && alts.every((a) => { const x = w.deref(a); return x.type === 'string' || typeof x.const === 'string'; }) && typeof v === 'string') return { state: 'control', by: 'text field', out: v };
		const n = stepLengthOf(f) ?? dim, t = T.tableOf(f, { dim: n, names: headsOf() });
		if (t) return typeTable(f, t, v, path);
		const choices = ['rows', 'either', 'map', 'object'].includes(k) ? null : nameChoices(D, reg, f.pointer) ?? setChoices(D, f.pointer, fileOf);
		if (choices) {
			const want = Array.isArray(v) ? v.map(String) : [String(v)], lost = want.filter((x) => !choices.some((c) => c.id === x));
			return lost.length ? { state: 'refused', by: 'list of names', why: 'not in the list' } : { state: 'control', by: 'list of names', out: k === 'string' ? want[0] : want };
		}
		if (k === 'vector') { const h = typeVector(v, f.widget.kind === 'vector' ? (f.widget.n ?? n) : n, (f.widget as { dim: string }).dim); return f.widget.kind === 'vector' && f.widget.list ? meant(h.by, V.asList(h.out), v) : h; }
	}
	switch (f.widget.kind) {
		case 'rows': return { state: v.length > (f.widget.max ?? Infinity) ? 'refused' : 'control', by: 'one group of fields per entry', out: (v as O[]).map((e, i) => Object.fromEntries(w.fields(D, `${f.pointer}/${i}`, e).filter((x) => x.value !== undefined).map((x) => [x.key, part(x, `${path}[].${x.key}`)]))) };
		case 'either': {
			const i = w.which(f.widget.forms, v), form = f.widget.forms[i];
			if (!form) return { state: 'refused', by: 'choice of a form', why: 'none of the forms' };
			if (form.value !== undefined) return { state: 'control', by: 'choice of a form', out: form.value };
			const own = w.widget(form.schema);
			if (own.kind !== 'object') return { ...control({ ...f, schema: form.schema, widget: own }, path), by: 'choice of a form, with its fields' };
			let out: O = w.fixed(form);
			for (const x of w.fieldsOf(form.schema, f.pointer, v)) if (x.value !== undefined && x.schema.const === undefined) out = nested(out, x.pointer.slice(f.pointer.length), part(x, `${path}.${x.key}`));
			return { state: 'control', by: 'choice of a form, with its fields', out };
		}
		case 'map': {
			const keys = keyChoices(D, f.pointer, (type) => RESULT_NAMES[type]?.fields ?? [], fileOf), lost = keys && Object.keys(v).find((x) => !keys.some((c) => c.id === x));
			if (lost) return { state: 'refused', by: 'values by name', why: 'the name is not in the list' };
			return { state: 'control', by: 'values by name', out: Object.fromEntries(Object.keys(v).map((x) => [x, part(w.named(f.schema, f.pointer, x, v[x]), `${path}.*`)])) };
		}
		case 'object': return { state: 'control', by: 'group of fields', out: Object.fromEntries(w.fieldsOf(f.schema, f.pointer, v).filter((x) => x.value !== undefined).map((x) => [x.key, part(x, `${path}.${x.key}`)])) };
		case 'words': return { state: v.length === f.widget.n ? 'control' : 'refused', by: 'one text field per word', out: v };
		case 'each': return { state: (v as number[]).every((x) => f.widget.kind === 'each' && f.widget.options.includes(x)) ? 'control' : 'refused', by: 'one choice per number', out: v };
		case 'quantity': return typeQuantity(v, f.widget.bare ? '1' : f.widget.dim);
		case 'selection': {
			if (v.some((x: string) => !ENTITY_ID.test(x))) return { state: 'refused', by: 'selection', why: 'a name the field does not keep' };
			const bare = applyPatch(D, [{ op: 'remove', path: f.pointer }]).doc, r = treeOpPatch(bare, { op: 'select', pointer: f.pointer, set: v }, { reg });
			return r.ok ? meant('selection', getAt(applyPatch(bare, r.patch).doc, f.pointer), v) : { state: 'refused', by: 'selection', why: r.reason.replace(/'[^']*'/g, "'...'") };
		}
		case 'idlist': {
			if (/^\/(views\/(geometry|mesh)|results\/plots\/\d+\/view)\/(hide|show|highlight)$/.test(f.pointer)) return v.every((x: string) => viewLevel(x)) ? { state: 'control', by: 'list of parts, and the tools of the picture', out: v } : { state: 'refused', by: 'list of parts', why: 'no name of a part' };
			const out = v.join(' ').split(/[\s,]+/).filter(Boolean); return jsonEq(out, v) ? { state: v.length > 1 ? 'list' : 'control', by: 'names with spaces', out } : { state: 'refused', by: 'names with spaces', why: 'a text with spaces or commas is cut up', out };
		}
		case 'some': return meant('all, off or names', V.someFromText(V.someText(v)), v);
		case 'enum': { if (!f.widget.options.includes(String(v))) return { state: 'refused', by: 'choice', why: 'not in the list' }; if (typeof v !== (f.widget.numbers ? 'number' : 'string')) return { state: 'refused', by: 'choice', why: 'writes a text instead of a number' }; const no = grey(f, v, path); return no ? { state: 'refused', by: 'choice', why: `grey: ${no}` } : { state: 'control', by: 'choice', out: v }; }
		case 'boolean': return { state: 'control', by: 'on or off', out: v };
		case 'number': return typeof v === 'number' ? { state: 'control', by: 'number field', out: Number(String(v)) } : { state: 'refused', by: 'number field', why: 'a formula is not taken' };
		case 'string': return f.key === 'type' ? { state: 'control', by: 'chosen in the menu', out: v } : typeof v === 'string' && !v.includes('\n') ? { state: 'control', by: 'text field', out: v } : { state: 'refused', by: 'text field', why: 'one line only: line breaks are lost' };
		default: return typeLine(f, v, dim);
	}
}
function stepLengthOf(f: Field): number | null {
	const i = /^\/geometry\/features\/(\d+)\/settings\/step$/.exec(f.pointer)?.[1], F = (D.geometry?.features ?? []) as never[];
	return i === undefined ? null : stepLength(F, F[Number(i)]!);
}

/** Every value below `v` that is not below one of `done`: {pointer, value}. An empty group or list counts as a value. */
function leftOver(at: string, v: unknown, done: readonly string[]): Array<[string, unknown]> {
	if (done.some((p) => at === p)) return [];
	const kids = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : isObj(v) ? Object.entries(v) : [];
	if (!kids.length || !done.some((p) => p.startsWith(`${at}/`))) return [[at, v]];
	return kids.flatMap(([k, x]) => leftOver(`${at}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, x, done));
}

/** The form of one node of the tree. `own`: keys with rows or a form of their own; `hidden`: keys that the tree leaves out of the form. */
function form(pointer: string, path: string, own: readonly string[] = [], hidden: readonly string[] = []): void {
	const node = getAt(D, pointer) as O;
	const fields = fieldsOf(formItems(w, D, pointer, w.fields(D, pointer, node, new Set([...own, ...hidden])), pointer.startsWith('/materials/')));
	const name = (p: string) => `${path}${p.slice(pointer.length).replace(/\/\d+(?=\/|$)/g, '[]').replaceAll('/', '.')}`;
	const done = [...own.map((k) => `${pointer}/${k}`), `${pointer}/id`, `${pointer}/type`];
	for (const f of fields) {
		if (f.value === undefined || ['id', 'type'].includes(f.pointer.slice(pointer.length + 1))) continue;
		const p = name(f.pointer), h = control(f, p);
		done.push(f.pointer);
		note(p, formOf(f, f.value), h, f.pointer, f.value);
		if (h.out !== undefined) written.push([f.pointer, h.out]);
	}
	for (const [p, v] of leftOver(pointer, node, done)) {
		if (isObj(v) && !Object.keys(v).length && p === `${pointer}/settings`) continue;
		if (isObj(v) && !Object.keys(v).length) note(name(p), 'empty group', { state: 'none', by: '', why: 'a group is written only with a value in it' }, p, v);
		else note(name(p), shapeOf(v), { state: 'none', by: '', why: hidden.some((k) => p.startsWith(`${pointer}/${k}`)) ? 'left out of the form' : 'not reached by the form' }, p, v);
	}
}
/** values as the controls write them, put into a copy of the model at the end */
let written: Array<[string, unknown]> = [];

// ---- adding entries, in the order of the file ------------------------------------------------------------------------------

/** One entry: in the menu of its row, added by its operation, and at its place. `G` is the model so far. */
function add(G: O, parent: string, want: O, path: string, pick?: (e: { from?: string; to?: string }) => boolean): O {
	const menu = modelAddMenu(G, reg, parent).filter((e) => e.type === want.type || (parent === '/materials' && e.type === 'material')), e = menu.find((x) => !pick || pick(x)) ?? menu[0];
	const fail = (why: string): O => { note(path, 'entry', { state: menu.length ? 'refused' : 'none', by: 'menu of the row', why }, parent, want.id); return G; };
	const list = parent === '/geometry' ? '/geometry/features' : /^\/physics\/\d+$/.test(parent) ? `${parent}/bcs` : parent, n = arr(getAt(G, list)).length;
	const put = (d: O): O => applyPatch(d, setOp(d, list, [...arr(getAt(G, list)), bare(want)])).doc as O;
	if (!e) return put(fail('no entry of this type'));
	if (e.disabled) return put(fail(`grey: ${e.disabled}`));
	const r = treeOpPatch(G, { op: 'add', parent, type: e.type, ...(e.from ? { from: e.from } : {}), ...(e.to ? { to: e.to } : {}) }, { reg });
	if (!r.ok) return put(fail(r.reason));
	const made = applyPatch(G, r.patch).doc as O, at = Number(/(\d+)$/.exec(r.pointer)![1]);
	if (at !== n) {
		// put in front of a body: it can be moved down as long as nothing above uses it
		const down = treeOpPatch(made, { op: 'move', pointer: r.pointer, by: 1 }, { reg });
		if (!down.ok) return put(fail('added at another place, and it cannot be moved'));
	}
	const why = want.id === undefined ? '' : idProblem(G, want.id);
	if (why) return put(fail(`name refused: ${why}`));
	note(path, 'entry', { state: 'control', by: at === n ? 'menu of the row' : 'menu of the row, then Move down' }, parent, want.id);
	return put(G);
}
/** The size of the mesh and its refinements have no name; the model may have them already when it is new. */
function addMesh(G: O, type: 'size' | 'refine', path: string, at: string, want: unknown): O {
	const e = modelAddMenu(G, reg, '/mesh').find((x) => x.type === type), there = getAt(G, at) !== undefined;
	const r = there ? null : e && !e.disabled ? treeOpPatch(G, { op: 'add', parent: '/mesh', type }, { reg }) : { ok: false as const, reason: e ? `grey: ${e.disabled}` : 'no entry of this type' };
	const made = r?.ok ? (applyPatch(G, r.patch).doc as O) : G, ok = there || (!!r?.ok && getAt(made, at) !== undefined);
	note(path, 'entry', ok ? { state: 'control', by: there ? 'there in a new model' : 'menu of the row' } : { state: 'refused', by: 'menu of the row', why: r?.ok ? 'added at another place' : ((r as { reason?: string } | null)?.reason ?? '') }, at, null);
	return applyPatch(made, setOp(made, at, want)).doc as O;
}
/** an entry without the lists that have rows of their own */
const bare = (x: O): O => { const { bcs: _b, items: _i, ...rest } = x; return rest; };

/** A mesh and a solution with nothing but names, for the menus of the results: what they ask for is there after a solve. */
function stage(study: string | null): Pick<PlotCtx, 'mesh' | 'sol' | 'study'> {
	const names = (k: string) => [...new Set(JSON.stringify(D).match(new RegExp(`"${k}:[^"]+"`, 'g')) ?? [])].map((x) => ({ id: x.slice(1, -1) }));
	const dim = D.geometry.dim, st = arr(D.studies).find((x) => x.id === study), inner = st?.type === 'parametric' ? arr(D.studies).find((x) => x.id === st.settings?.study) : st;
	const ph = arr(D.physics).filter((p) => arr(inner?.physics).includes(p.id));
	const many = /^(u|u_re|u_im|u_phase|E|E_re|E_im|J|A|B|E_nodal|E_rphiz)$/;
	const fields = ph.flatMap((p) => (RESULT_NAMES[p.type]?.fields ?? []).map((name) => ({ name, physics: p.id, components: many.test(name) ? 3 : 1, space: 'H1P1' })));
	const scalars = Object.fromEntries(ph.flatMap((p) => (RESULT_NAMES[p.type]?.scalars ?? []).slice(0, 1).map((x) => [`${p.id}.${x.replace(/<[^>]*>/g, '1')}`, 0])));
	return { study, sol: { fields, scalars } as never, mesh: { dim, ...(D.geometry.axisym ? { axisym: true } : {}), nodes: Float64Array.from([...Array(dim).fill(0), ...Array(dim).fill(1e-3)]), cells: { type: dim === 3 ? 'tet4' : 'tri3', conn: new Int32Array(), domain: new Int32Array() }, facets: { type: dim === 3 ? 'tri3' : 'line2', conn: new Int32Array(), boundary: new Int32Array() }, entities: { domains: names('dom'), boundaries: names('bnd'), edges: names('edg'), points: names('pnt') }, hash: 'x' } as never };
}
function addResult(G: O, sec: 'datasets' | 'evaluations' | 'tables' | 'plots', want: O, path: string, group?: O): O {
	const type = group ? want.type : sec === 'evaluations' ? 'group' : sec === 'tables' ? 'table' : want.type;
	const gi = group ? arr(D.results[sec]).indexOf(group) : -1, list = group ? `/results/${sec}/${gi}/items` : `/results/${sec}`;
	const study = type === 'solution' ? want.data : datasetStudy(D, want.data ?? group?.data ?? arr(want.items)[0]?.data) ?? arr(D.studies)[0]?.id ?? null;
	const ctx = { data: G, ...stage(study), names: RESULT_NAMES, params: scope } as PlotCtx;
	const put = (): O => applyPatch(G, setOp(G, list, [...arr(getAt(G, list)), { ...bare(want), ...(sec !== 'tables' && 'items' in want ? { items: [] } : {}) }])).doc as O;
	let e: MenuEntry | undefined, on: MenuEntry | undefined;
	try {
		e = R.addMenu(ctx, sec, group?.id).find((x) => x.type === type);
		// a derived dataset is also offered by the row of the one it reads
		if (sec === 'datasets' && typeof want.data === 'string' && type !== 'solution') on = R.addMenu(ctx, 'datasets', undefined, want.data).find((x) => x.type === type && !x.disabled);
		const use = e && !e.disabled ? e : on;
		if (!use) { note(path, 'entry', { state: e ? 'refused' : 'none', by: 'menu of the row', why: e ? `grey: ${e.disabled}` : 'no entry of this type' }, list, want.id); return put(); }
		const made = R.addPatch(ctx, use);
		if (!made) { note(path, 'entry', { state: 'refused', by: 'menu of the row', why: 'nothing is made' }, list, want.id); return put(); }
		// what the template fills in and the model does not have must be one that can be emptied again
		const node = getAt(applyPatch(G, made.patch).doc, made.pointer) as O, W0 = { ...G, results: { ...G.results, [sec]: [node] } }, F = group ? [] : w.fields(W0, `/results/${sec}/0`, node);
		const stuck = F.filter((f) => f.required && !(f.key in want) && f.value !== undefined);
		// the entry gets its name by Rename (state/edit-ops.ts renameNodePatch), which asks the same question as a new one
		const taken = typeof want.id === 'string' ? idProblem(G, want.id) : '', why = stuck.length ? `fills in ${stuck.map((f) => f.key).join(', ')}` : taken ? `name refused: ${taken}` : '';
		note(path, 'entry', { state: why ? 'refused' : 'control', by: 'menu of the row', ...(why ? { why } : {}) }, list, want.id);
	} catch (err) { note(path, 'entry', { state: 'unknown', by: 'menu of the row', why: (err as Error).message.slice(0, 100) }, list, want.id); }
	return put();
}

// ---- blocks with a form of their own ------------------------------------------------------------------------------------------

function params(): void {
	for (const [name, v] of Object.entries((D.params ?? {}) as O)) {
		const at = `/params/${name}`, first = isObj(v) ? v.value : v, text = isObj(v) && typeof v.value === 'number' ? `${v.value}${v.unit ? ` ${v.unit}` : ''}` : String(first);
		let out = P.paramFromText(undefined, text);
		const r = treeOpPatch({ ...D, params: {} }, { op: 'add', parent: '/params', type: 'param', id: name, value: out as number }, { reg });
		const sub = new Map(scope);
		const a = resolveParams({ ...D.params, [name]: out }).scope.get(name), b = sub.get(name);
		const ok = r.ok && (a && b ? near(a.si, b.si) && units.dimEq(a.dim, b.dim) : a === b);
		note('params.value', isObj(v) && typeof v.value === 'string' && v.unit ? 'formula with a unit beside it' : quantityForm(first), ok ? { state: 'control', by: 'table of parameters' } : { state: 'refused', by: 'table of parameters', why: r.ok ? 'writes another value' : r.reason }, at, v);
		if (!isObj(v)) { written.push([at, out]); continue; }
		if (v.description !== undefined) { out = P.paramWith(out, { description: v.description }); note('params.description', 'text', v.description.includes('\n') ? { state: 'refused', by: 'text field', why: 'one line only: line breaks are lost' } : { state: 'control', by: 'text field' }, at, v.description); }
		if (v.range !== undefined) { const num = typeof v.value === 'number'; if (num) out = P.paramWith(out, { range: v.range }); note('params.range', 'two numbers', num ? { state: 'control', by: 'two number fields' } : { state: 'none', by: '', why: 'a formula has no slider range' }, at, v.range); }
		written.push([at, out]);
	}
}
function materials(G0: O): O {
	let G = G0;
	arr(D.materials).forEach((m, i) => {
		const at = `/materials/${i}`;
		G = add(G, '/materials', m, 'materials');
		form(at, 'materials', ['ref', 'override']);
		if (m.ref) note('materials.ref', 'choice', existsSync(new URL(`${m.ref}.yaml`, ROOT)) ? { state: 'control', by: 'search in the library' } : { state: 'refused', by: 'search in the library', why: 'not in the library' }, `${at}/ref`, m.ref);
		for (const [p, v] of Object.entries((m.override ?? {}) as O)) note(`materials.override.${p}`, isObj(v) && 'symmetry' in v ? 'tensor' : isObj(v) || !Array.isArray(v) ? quantityForm(v) : shapeOf(v), ownValue(p, v, `${at}/override/${p}`), `${at}/override/${p}`, v);
	});
	return G;
}
/** MaterialForm.svelte `typed` and `unit` */
function ownValue(p: string, v: any, at: string): Hit {
	const r = reg.get('property', p)!, by = 'value field of the material';
	if (!Object.values(PROPERTY_GROUPS).some((L) => L.includes(p))) return { state: 'none', by: '', why: 'not in the list of properties' };
	if (TV.isTensor(v) && r.tensor?.[v.symmetry]) {
		// workbench/TensorValue.svelte: the symmetry, each component as it is shown and typed back, the unit
		const names = r.tensor[v.symmetry]!;
		let made: any;
		for (const n of names) if (v.components[n] !== undefined) made = TV.withComponent(made, v.symmetry, names, n, V.text(v.components[n]));
		if (made && v.unit) made = TV.withUnit(made, v.unit);
		if (!same(made, v)) return { state: 'refused', by: 'table of components', why: 'writes another value', out: made };
		written.push([at, made]);
		return { state: 'control', by: 'table of components', out: made };
	}
	const scalar = scalarQ(v), t = scalar ? qText(v) : JSON.stringify(v);
	const out = /^\s*[{[]/.test(t) || r.scalar === false ? V.structureFromText(t, false) : V.quantityFromText(t, r.unit && r.unit !== '1' ? { unit: r.unit } : undefined);
	if (!same(out, v)) return { state: 'refused', by, why: 'writes another value', out };
	written.push([at, out]);
	return scalar ? { state: 'control', by, out } : { state: 'code', by, why: 'components typed with braces', out };
}
function studies(G0: O): O {
	let G = G0;
	arr(D.studies).forEach((st, i) => {
		const at = `/studies/${i}`;
		if (st.type !== 'parametric') { G = add(G, '/studies', st, `studies.${st.type}`); form(at, `studies.${st.type}`); return; }
		// workbench/SweepEditor.svelte: lists are shown joined by commas and read back
		const d = W.sweepDefOf(D, st.id)!, axes = d.axes.map((a) => ({ ...a, values: a.mode === 'values' ? W.parseValueList(a.values.join(', ')) : [] }));
		const r = W.setSweepPatch(G, { ...d, axes }), made = r.ok ? (applyPatch(G, r.patch).doc as O).studies.at(-1) : null;
		const ok = !!made && made.settings.study === st.settings.study && made.settings.sweep.length === st.settings.sweep.length && made.settings.sweep.every((a: O, k: number) => { const b = st.settings.sweep[k]; return a.param === b.param && same(a.values, b.values) && (a.range?.n === b.range?.n) && same(a.range?.start, b.range?.start) && same(a.range?.stop, b.range?.stop); });
		note('studies.parametric', 'entry', ok ? { state: 'control', by: 'sweep form' } : { state: 'refused', by: 'sweep form', why: r.ok ? 'writes another value' : r.reason.replace(/\d+ sweep points/, 'N sweep points').replace(/'[^']*'/g, "'...'") }, at, st.settings);
		G = applyPatch(G, setOp(G, '/studies', [...arr(G.studies), st])).doc as O;
		const rest = structuredClone(st); delete rest.settings.study; delete rest.settings.sweep; if (!Object.keys(rest.settings).length) delete rest.settings;
		const keep = D; D = { ...D, studies: arr(D.studies).map((x, k) => (k === i ? rest : x)) }; form(at, 'studies.parametric'); D = keep;
	});
	return G;
}
function results(G0: O): void {
	let G = G0;
	const r = (D.results ?? {}) as O;
	for (const sec of ['datasets', 'evaluations', 'tables', 'plots'] as const) arr(r[sec]).forEach((x, i) => {
		const path = `results.${sec}${x.type ? `.${x.type}` : ''}`, at = `/results/${sec}/${i}`, grouped = sec === 'evaluations' || sec === 'plots';
		G = addResult(G, sec, x, path);
		form(at, path, grouped ? ['items', 'view'] : []);
		if (x.view) form(`${at}/view`, `${path}.view`);
		if (grouped) arr(x.items).forEach((it, j) => { const p = `${path}.items.${it.type}`; G = addResult(G, sec, it, p, x); form(`${at}/items/${j}`, p); });
	});
}
function notes(): void {
	const places = new Set(placesOf(D).map((p) => p.path)), bases = new Set(ORIGINS.map((x) => x.id));
	const pick = (v: string): Hit => { const keys = (p: string) => JSON.stringify(placeKeys(p)); return places.has(v) || [...places].some((p) => keys(p) === keys(v)) ? { state: 'control', by: 'list of places' } : { state: 'none', by: '', why: 'the place is not in the list' }; };
	for (const [k, v] of Object.entries((D.provenance?.values ?? {}) as O)) {
		const at = `/provenance/values/${k}`, x = noteFields('provenance', v);
		note('provenance.place', 'choice', pick(k), at, k);
		for (const [f, y] of Object.entries(x)) note(`provenance.${f}`, f === 'basis' || f === 'status' ? 'choice' : 'text', f === 'basis' ? (bases.has(String(y)) ? { state: 'control', by: 'choice' } : { state: 'none', by: '', why: `not in the list: ${y}` }) : f === 'status' ? { state: 'none', by: '', why: 'the field shows only once it is set' } : { state: 'control', by: 'text field' }, at, y);
	}
	arr(D.assumptions).forEach((v, i) => { for (const [f, y] of Object.entries(noteFields('assumptions', v))) if (f === 'paths') for (const p of y as string[]) note('assumptions.paths', 'choice', pick(p), `/assumptions/${i}`, p); else note(`assumptions.${f}`, 'text', f === 'id' ? { state: 'none', by: '', why: 'the field shows only once it is set' } : { state: 'control', by: 'text field' }, `/assumptions/${i}`, y); });
	arr(D.missing).forEach((v, i) => { for (const [f, y] of Object.entries(noteFields('missing', v))) note(`missing.${f}`, f === 'path' || f === 'needed_for' ? 'choice' : 'text', f === 'path' ? pick(String(y)) : f === 'needed_for' ? ((y as string[]).every((z) => NEEDS.some((q) => q.id === z)) ? { state: 'control', by: 'buttons' } : { state: 'none', by: '', why: 'not in the list' }) : { state: 'control', by: 'text field' }, `/missing/${i}`, y); });
}
const { resolveDotted } = await import('@amp/spec');
const placeKeys = (p: string) => resolveDotted(D, p);

/** One model from New to its last plot; what the controls wrote must mean the same as the original. */
function walk(id: string, data: O): void {
	model = id; D = data; written = [];
	scope = resolveParams(D.params ?? {}).scope;
	const sp = D.geometry.dim === 3 ? '3d' : D.geometry.axisym ? '2d-axisym' : '2d';
	note('geometry.dim', 'choice', D.geometry.dim === 1 ? { state: 'refused', by: 'New', why: 'New has no 1D; the number can be typed under Geometry afterwards' } : SPACES.some((x) => x.id === sp) ? { state: 'control', by: 'New' } : { state: 'none', by: '' }, '/geometry/dim', D.geometry.dim);
	let G = { ...(parseYaml(newModelText(sp, D.title)).data as O), params: D.params ?? {} } as O;
	form('', 'model', ['schema', 'params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies', 'results', 'provenance', 'assumptions', 'missing', 'views']);
	// workbench/SavedView.svelte, in the settings of the picture's row
	for (const k of ['geometry', 'mesh'] as const) if (D.views?.[k]) form(`/views/${k}`, `views.${k}`);
	params();
	form('/geometry', 'geometry', ['features', 'dim', 'axisym']);
	arr(D.geometry.features).forEach((f, i) => { G = add(G, '/geometry', f, `geometry.${f.type}`); form(`/geometry/features/${i}`, `geometry.${f.type}`); });
	G = materials(G);
	arr(D.physics).forEach((p, i) => {
		G = add(G, '/physics', p, `physics.${p.type}`);
		form(`/physics/${i}`, `physics.${p.type}`, ['bcs']);
		arr(p.bcs).forEach((b, j) => { G = add(G, `/physics/${i}`, b, `physics.${p.type}.${b.type}`); form(`/physics/${i}/bcs/${j}`, `physics.${p.type}.${b.type}`); });
	});
	arr(D.couplings).forEach((c, i) => { G = add(G, '/couplings', c, `couplings.${c.type}`, (e) => e.from === c.from && e.to === c.to); form(`/couplings/${i}`, `couplings.${c.type}`); });
	if (D.mesh) {
		form('/mesh', 'mesh', ['size', 'refine']);
		if (D.mesh.size) { G = addMesh(G, 'size', 'mesh.size', '/mesh/size', D.mesh.size); form('/mesh/size', 'mesh.size'); }
		arr(D.mesh.refine).forEach((_, i) => { G = addMesh(G, 'refine', 'mesh.refine', `/mesh/refine/${i}`, D.mesh.refine[i]); form(`/mesh/refine/${i}`, 'mesh.refine'); });
	}
	G = studies(G);
	results(G);
	notes();
	// what was typed, all together, passes the same check as the original
	const typed = structuredClone(D), seen = (d: O) => new Set(validateSpec(d, reg).issues.map((x) => `${x.pointer} ${x.message}`));
	for (const [p, v] of written) { const up = getAt(typed, p.slice(0, p.lastIndexOf('/'))) as O; up[p.slice(p.lastIndexOf('/') + 1).replace(/~1/g, '/').replace(/~0/g, '~')] = structuredClone(v); }
	const was = seen(D), more = [...seen(typed)].filter((x) => !was.has(x));
	if (more.length) checks.push([id, more.slice(0, 3)]);
}
const checks: Array<[string, string[]]> = [];

const t0 = Date.now(), models = new Map<string, O>();
for (const f of readdirSync(new URL('sims/', ROOT)).filter((x) => x.endsWith('.yaml')).sort()) models.set(f.slice(0, -5), parseYaml(readFileSync(new URL(`sims/${f}`, ROOT), 'utf8')).data as O);
for (const [id, d] of models) walk(id, d);

// ---- gaps by cause ----------------------------------------------------------------------------------------------------------

/** build: the calculation cannot be built; results: a plot or a number is missing; views and notes: both are the same without it */
type Kind = 'build' | 'results' | 'views' | 'notes';
interface Cause { id: string; what: string; why: string; of: (p: Part) => boolean; kind: Kind; /** where the repair belongs: file and a text in it */ place: Array<[string, string]>; /** estimate */ size: 'S' | 'M' | 'L'; engine: boolean }
const LIB = 'apps/web/src/lib/', at = (p: Part, r: RegExp) => r.test(p.path);
const CAUSES: Cause[] = [
	{ id: 'crystal-axes', what: 'Crystal axes as three numbers [1, 1, 0] in a list of materials', why: 'a list gets fields only when each entry holds single values; three bare numbers count as no form, so the whole list is one line of text', of: (p) => at(p, /^physics\..*\.crystals$/), kind: 'build', place: [[`${LIB}schema/form.ts`, "return { kind: 'rows'"]], size: 'S', engine: false },
	{ id: 'lists-with-regions', what: 'Lists whose entries hold a region, a second list or complex numbers (absorbing layers of modes, doping, circuit elements, conductivity per region, graded media, parts of an equation, heating-up times)', why: 'the same rule: one entry with a selection, a pair or a group turns the list into one line of text', of: (p) => at(p, /^physics\.(?!.*crystals$)/) && p.state === 'code' && p.form === 'list of entries', kind: 'build', place: [[`${LIB}schema/form.ts`, "return { kind: 'rows'"], [`${LIB}workbench/Settings.svelte`, "'rows'"]], size: 'M', engine: false },
	{ id: 'leaning-walls', what: 'Leaning walls and narrowing layers of an extrusion', why: 'the table of layers has no form for slopes, and the map of levels has none at all', of: (p) => at(p, /^geometry\.extrude\.settings\.(map|layers\[\]\.slopes)$/), kind: 'build', place: [[`${LIB}ui/table.ts`, "kind: 'layers', one"]], size: 'L', engine: false },
	{ id: 'tensors', what: 'Material values that depend on direction (index, permittivity, stiffness, piezoelectric and electro-optic constants)', why: 'the value field of a material takes one text; symmetry and components are typed in braces', of: (p) => p.form === 'tensor', kind: 'build', place: [[`${LIB}workbench/MaterialForm.svelte`, 'function typed(']], size: 'M', engine: false },
	{ id: 'dispersion-group', what: 'Dispersion per material for the group index', why: 'the setting is a switch or a group of values per material; a choice between forms has no editor', of: (p) => at(p, /^physics\.em-modes\.settings\.dispersion$/), kind: 'build', place: [[`${LIB}schema/form.ts`, "return { kind: 'snippet' };"]], size: 'S', engine: false },
	{ id: 'mirror-parity', what: 'Even or odd fields across a mirror plane of the results', why: 'values under names of physics have no editor', of: (p) => at(p, /^results\.datasets\.mirror\.parity$/), kind: 'results', place: [[`${LIB}schema/form.ts`, "return { kind: 'snippet' };"]], size: 'S', engine: false },
	{ id: 'contour-levels', what: 'Number or values of contour lines', why: 'a choice between a count and a list of values has no editor', of: (p) => at(p, /\.contour\.levels$/), kind: 'results', place: [[`${LIB}schema/form.ts`, "return { kind: 'snippet' };"]], size: 'S', engine: false },
	{ id: 'material-alternative', what: 'Another published value set of a library material', why: 'names under names of properties have no editor', of: (p) => at(p, /^materials\.alternative$/), kind: 'build', place: [[`${LIB}workbench/MaterialForm.svelte`, 'function typed(']], size: 'S', engine: false },
	{ id: 'name-taken', what: 'A name that a layer or another inner entry has already', why: 'the forms want every name once in the whole model, the check of the file does not; another name does the same work', of: (p) => p.why.startsWith('name refused'), kind: 'build', place: [[`${LIB}state/edit-base.ts`, 'export function allIds('], ['packages/spec/src/duplicates.ts', 'export']], size: 'S', engine: false },
	{ id: 'views', what: 'Saved views: camera, zoom, hidden parts of geometry, mesh and plots', why: 'the tree leaves them out of the form and no button writes them', of: (p) => at(p, /(^model\.views|\.view)$/), kind: 'views', place: [[`${LIB}state/tree.ts`, "'missing', 'views'"], [`${LIB}state/tree.ts`, "['items', 'view']"]], size: 'M', engine: false },
	{ id: 'note-places', what: 'A source or an assumption for a place that the list does not offer', why: 'the list of places leaves out whole lists of conditions and sizes of a refinement', of: (p) => at(p, /^(provenance\.place|assumptions\.paths|missing\.path)$/), kind: 'notes', place: [[`${LIB}state/notes.ts`, 'export function placesOf']], size: 'S', engine: false },
	{ id: 'note-origins', what: 'Kinds of origin that the list does not offer', why: 'the list is shorter than what the files use', of: (p) => at(p, /^provenance\.basis$/), kind: 'notes', place: [[`${LIB}state/origins.ts`, 'export const ORIGINS']], size: 'S', engine: false },
];
const lineOf = (file: string, text: string): string => { const n = readFileSync(new URL(file, ROOT), 'utf8').split('\n').findIndex((l) => l.includes(text)); if (n < 0) throw new Error(`${file} has no "${text}"`); return `${file}:${n + 1}`; };
const causeOf = (p: Part): Cause | undefined => CAUSES.find((c) => c.of(p));

// ---- the twelve classes of DevLog-101, by the physics and the studies of the file; the first rule that fits ------------------------

const CLASSES = ['', 'Guided light in 2D, with heat, voltage or current', 'Waves in 2D: ports, gratings, scattering, resonances, bands', 'Waves in 3D, driven: ports, antennas, lines', 'Resonators for waves, 3D and axisymmetric', 'Electrostatics, currents, circuits', 'Magnetics and eddy currents', 'Heat: stationary, time, harmonic', 'Solids: stress, thermal stress, contact, moisture, rubber', 'Vibration and elastic bands', 'Piezoelectric devices', 'Sound, and sound with solids', 'Semiconductors, general equation, several physics in a chain'];
export function classOf(d: O): number {
	const has = new Set(arr(d.physics).map((p) => p.type)), st = new Set(arr(d.studies).map((x) => x.type)), wave = ['emw', 'emw-2d', 'emw-axisym'].some((x) => has.has(x));
	if (has.has('semiconductor') || has.has('equation')) return 12;
	if (has.has('em-modes')) return 1;
	if (wave && has.size > 1) return 12;
	if (has.has('currents') && has.size > 1) return 12;
	if (has.has('emw-2d')) return 2;
	if (wave) return st.has('frequency') ? 3 : 4;
	if (has.has('elastic') && has.has('electrostatics')) return 10;
	if (has.has('acoustics')) return 11;
	if (has.has('magnetostatics')) return 6;
	if (has.has('elastic') || has.has('hyperelastic') || has.has('moisture')) return ['eigen', 'bands', 'frequency'].some((x) => st.has(x)) ? 9 : 8;
	if (has.has('heat')) return 7;
	if (['electrostatics', 'currents', 'circuit'].some((x) => has.has(x))) return 5;
	throw new Error('no class');
}

// ---- result -----------------------------------------------------------------------------------------------------------------------

const bad = [...parts.values()].filter((p) => p.state !== 'control' && p.state !== 'list'), ids = (s: Set<string>) => [...s].sort();
const loose = bad.filter((p) => !causeOf(p));
const gaps = CAUSES.map((c) => {
	const mine = bad.filter((p) => causeOf(p) === c), m = new Set(mine.flatMap((p) => [...p.models])), o = new Set(mine.flatMap((p) => [...p.others]));
	return { id: c.id, what: c.what, why: c.why, kind: c.kind, state: [...new Set(mine.map((p) => p.state))].join(', '), parts: [...new Set(mine.map((p) => p.path))].sort(), stops: m.size + o.size, listed: m.size, unlisted: o.size, examples: [...ids(m), ...ids(o)].slice(0, 5), listedModels: ids(m), unlistedModels: ids(o), place: mine.length ? c.place.map(([f, t]) => lineOf(f, t)) : [], size: c.size, engine: c.engine };
}).filter((g) => g.stops).sort((a, b) => Number(a.kind === 'views' || a.kind === 'notes') - Number(b.kind === 'views' || b.kind === 'notes') || b.stops - a.stops);
const perModel = [...models.keys()].sort().map((id) => {
	const mine = [...(ofModel.get(id) ?? [])], n = (k: Kind) => mine.filter((p) => causeOf(p)?.kind === k).length;
	return { id, listed: listed.has(id), class: classOf(models.get(id)!), build: n('build'), results: n('results'), views: n('views'), notes: n('notes'), causes: [...new Set(mine.map((p) => causeOf(p)?.id ?? 'none named'))].sort() };
});
const stops = (m: (typeof perModel)[number]) => m.causes.filter((c) => !['views', 'note-places', 'note-origins'].includes(c));
const buildable = perModel.filter((m) => !stops(m).length), renamed = perModel.filter((m) => stops(m).length && stops(m).every((c) => c === 'name-taken')), whole = perModel.filter((m) => !m.causes.length);
const classes = CLASSES.slice(1).map((name, i) => { const L = perModel.filter((m) => m.class === i + 1); return { class: i + 1, name, models: L.length, listed: L.filter((m) => m.listed).length, unlisted: L.filter((m) => !m.listed).length, buildable: L.filter((m) => buildable.includes(m)).length, listedIds: L.filter((m) => m.listed).map((m) => m.id), unlistedIds: L.filter((m) => !m.listed).map((m) => m.id) }; });
const states = (['control', 'list', 'code', 'refused', 'none', 'unknown'] as State[]).map((s) => { const L = [...parts.values()].filter((p) => p.state === s); return { state: s, parts: L.length, ofListed: L.filter((p) => p.models.size).length }; });

console.log(`${models.size} models, ${parts.size} parts, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const s of states) console.log(`${s.state}: ${s.parts} parts, ${s.ofListed} of them in listed models`);
for (const g of gaps) console.log(`${g.stops} = ${g.listed} + ${g.unlisted} | ${g.kind} | ${g.id} | ${g.state} | ${g.size} | ${g.place.join(', ')}`);
for (const c of classes) console.log(`class ${c.class}: ${c.models} = ${c.listed} + ${c.unlisted}, ${c.buildable} buildable`);
const split = (L: typeof perModel) => `${L.length} = ${L.filter((m) => m.listed).length} + ${L.filter((m) => !m.listed).length}`, named = (L: typeof perModel) => JSON.stringify({ listed: L.filter((m) => m.listed).map((m) => m.id), unlisted: L.filter((m) => !m.listed).map((m) => m.id) });
console.log(`listed + unlisted. Buildable without views and notes: ${split(buildable)}; with another name: ${split(renamed)}; without any gap: ${split(whole)}`);
for (const p of loose) console.log('no cause named:', p.path, p.state, p.why);
for (const c of checks) console.log('typed values do not pass the check:', c[0], c[1].join(' || ').slice(0, 300));
if (process.argv.includes('--parts')) for (const p of [...parts.values()].filter((x) => x.state !== 'control').sort((a, b) => b.models.size - a.models.size)) console.log([p.models.size, p.others.size, p.state, p.path, p.form, p.by, p.why, p.example.model, p.example.value.slice(0, 90)].join(' | '));
if (process.argv.includes('--write')) {
	const rows = [...parts.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : b.models.size + b.others.size - a.models.size - a.others.size)).map((p) => ({ path: p.path, form: p.form, state: p.state, by: p.by, ...(p.why ? { why: p.why } : {}), uses: p.n, listed: p.models.size, unlisted: p.others.size, example: p.example }));
	const list = (L: unknown[]) => `[\n${L.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`;
	writeFileSync(new URL('DevLog/research/interface-coverage.json', ROOT), `{\n  "madeBy": "apps/web/scripts/rebuild/coverage.ts --write",\n  "files": ${models.size},\n  "listed": ${listed.size},\n  "unlisted": ${models.size - listed.size},\n  "states": ${list(states)},\n  "gaps": ${list(gaps)},\n  "classes": ${list(classes)},\n  "buildable": ${named(buildable)},\n  "buildableWithAnotherName": ${named(renamed)},\n  "withoutAnyGap": ${named(whole)},\n  "models": ${list(perModel)},\n  "parts": ${list(rows)}\n}\n`);
}
