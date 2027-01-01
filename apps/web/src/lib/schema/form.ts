// SPDX-License-Identifier: GPL-3.0-or-later
// Settings forms generated from the registry's JSON Schema (`specJsonSchema`, draft 2020-12, DevLog-011 s.1.4): walk
// $ref, properties, items/prefixItems and discriminated oneOf (by `type.const`) down to the subschema at a JSON Pointer;
// classify leaves into widgets by the schema (x-amp-quantity, x-amp-selection, enum, primitive types). A value that can
// have several forms (a switch or a group, a count or a list, one value or two) is a choice between them; values under
// names (of physics, materials, properties) are a map; workbench/FieldTree.svelte draws both, and lists of entries.
// Anything else is edited as a YAML snippet of that subtree. No field is invented: only what the schema declares is shown.
export type JS = Record<string, unknown>;

export type Widget =
	/** `bare`: a number without a unit is allowed beside one with a unit, and stays one */
	| { kind: 'quantity'; dim: string; dimensionless: boolean; bare?: boolean }
	/** `list`: the model takes a list only, not one unit for all; `numbers`: plain numbers, no formulas */
	| { kind: 'vector'; dim: string; n: number | null; list?: boolean; numbers?: boolean }
	| { kind: 'selection'; kinds: string[] }
	/** `numbers`: the choices are numbers in the model */
	| { kind: 'enum'; options: string[]; numbers?: boolean }
	/** a fixed number of words, such as the two ends of a part */
	| { kind: 'words'; n: number }
	/** a list of numbers, each one of these */
	| { kind: 'each'; options: number[]; max: number }
	| { kind: 'either'; forms: Form[] }
	| { kind: 'map' }
	| { kind: 'boolean' }
	| { kind: 'number'; integer: boolean; min?: number; max?: number }
	| { kind: 'string'; untrusted: boolean; pattern?: string }
	| { kind: 'idlist' }
	| { kind: 'object' }
	/** all of something, none of it, or the named ones */
	| { kind: 'some'; options: string[] }
	/** a list of entries without rows in the tree, such as planes, crystal axes or doping: each entry has its own fields */
	| { kind: 'rows'; max?: number }
	/** `items`: a list of quantities, or of points (`point`), in this unit; `n`: components of a point that are not those of the space */
	| { kind: 'snippet'; items?: { dim: string; point: boolean; n?: number } };

/** One form of a value that can have several. `value`: a fixed one, which the choice itself writes; else the form has an editor. */
export interface Form { label: string; schema: JS; value?: string | number | boolean }

export interface Field {
	key: string;
	pointer: string;
	schema: JS;
	widget: Widget;
	required: boolean;
	description?: string;
	value: unknown;
}

const isObj = (x: unknown): x is JS => !!x && typeof x === 'object' && !Array.isArray(x);
/** what a form with these keys is called; others are named by their keys */
const FORM_WORDS: Readonly<Record<string, string>> = { 'dndlambda, dkappadlambda, library': 'by material', 'perp, par': 'across and along the axis', 'cutoff, keep': 'with limits' };
/** quantities that the model takes as text or with a unit, and whose schema does not say the unit */
const UNIT_OF: ReadonlyArray<[RegExp, string]> = [[/conductivity/i, 'W/(m*K)'], [/heat capacity/i, 'J/(kg*K)']];
/** lists of entries whose regions can be faces too; those of all others are bodies */
const ALSO_FACES: ReadonlySet<string> = new Set(['response']);
const scalar = (v: unknown) => typeof v === 'number' || typeof v === 'string' || (isObj(v) && ('expr' in v || ('value' in v && !Array.isArray(v.value))));
const esc = (k: string | number) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');

export class SchemaWalker {
	readonly root: JS;
	private defs: Record<string, JS>;

	constructor(root: JS) {
		this.root = root;
		this.defs = (root.$defs as Record<string, JS>) ?? {};
	}

	deref(s: JS): JS {
		let cur = s;
		for (let i = 0; i < 16 && typeof cur.$ref === 'string'; i++) {
			const ref = cur.$ref as string;
			const m = /^#\/\$defs\/(.+)$/.exec(ref);
			const target = m ? this.defs[m[1]!] : undefined;
			if (!target) break;
			const { $ref: _r, ...rest } = cur;
			cur = { ...target, ...rest };
		}
		return cur;
	}

	/** Branch of a oneOf/anyOf that matches the value (discriminated by type.const), or null. */
	branch(s: JS, value: unknown): JS | null {
		const alts = (s.oneOf ?? s.anyOf) as JS[] | undefined;
		if (!alts) return null;
		if (isObj(value) && typeof value.type === 'string') {
			for (const a0 of alts) {
				const a = this.deref(a0);
				const t = (a.properties as JS | undefined)?.type as JS | undefined;
				if (t && t.const === value.type) return a;
			}
		}
		return null;
	}

	/** Forms of a union that can be told apart, each fixed or with an editor; null = it has others too. */
	private forms(alts: readonly JS[]): Form[] | null {
		const out: Form[] = [];
		for (const a0 of alts) {
			const a = this.deref(a0);
			if (a.const !== undefined) { out.push({ label: a.const === true ? 'on' : a.const === false ? 'off' : String(a.const), schema: a, value: a.const as string }); continue; }
			if (a.type === 'boolean') { out.push({ label: 'on', schema: a, value: true }, { label: 'off', schema: a, value: false }); continue; }
			const w = this.widget(a);
			if (w.kind === 'enum') { out.push(...w.options.map((o) => ({ label: o, schema: a, value: w.numbers ? Number(o) : o }))); continue; }
			if (!this.editable(a)) return null;
			const keys = Object.entries((a.properties ?? {}) as Record<string, JS>), fixed = keys.find(([, p]) => p.const !== undefined), names = keys.map(([k]) => k).join(', ');
			out.push({ schema: a, label: w.kind === 'object' ? String(fixed?.[1].const ?? FORM_WORDS[names] ?? names) : ({ quantity: 'one value', number: 'number', vector: 'vector', map: 'by name', string: 'one for all' } as Record<string, string>)[w.kind] ?? 'values' });
		}
		return out.length > 1 && new Set(out.map((f) => f.label)).size === out.length ? out : null;
	}
	/** the form that a value has; -1 = none of them, or no value */
	which(forms: readonly Form[], v: unknown): number {
		if (v === undefined) return -1;
		const fixed = forms.findIndex((f) => f.value !== undefined && f.value === v);
		return fixed >= 0 ? fixed : forms.findIndex((f) => {
			if (f.value !== undefined) return false;
			const k = this.widget(f.schema).kind, props = (f.schema.properties ?? {}) as Record<string, JS>;
			return k === 'quantity' ? scalar(v) : k === 'number' ? typeof v === 'number' : k === 'string' ? typeof v === 'string' : k === 'vector' ? Array.isArray(v) || (isObj(v) && Array.isArray(v.value)) : k === 'map' ? isObj(v)
				: k === 'object' ? isObj(v) && Object.keys(v).every((x) => Object.hasOwn(props, x)) && Object.entries(props).every(([x, p]) => this.deref(p).const === undefined || this.deref(p).const === v[x]) : Array.isArray(v);
		});
	}
	/** what the fields of a form stand on: its fixed values, such as the symmetry of a tensor */
	fixed(f: Form): JS { return Object.fromEntries(Object.entries((f.schema.properties ?? {}) as Record<string, JS>).flatMap(([k, p]) => { const c = this.deref(p).const; return c === undefined ? [] : [[k, c]]; })); }
	/** the value has fields of its own, no line of code */
	private editable(s0: JS, depth = 0): boolean {
		const s = this.deref(s0), w = this.widget(s);
		if (w.kind === 'snippet') { const it = s.type === 'array' && isObj(s.items) ? this.deref(s.items as JS) : null; return !!w.items || it?.type === 'number' || it?.type === 'integer'; }
		if (w.kind === 'object') return depth < 4 && Object.values(s.properties as Record<string, JS>).every((p) => this.editable(p, depth + 1));
		return true;
	}
	/** the schema that holds for this value: of a union, the alternative that it has */
	private inside(s: JS, value: unknown): JS {
		const b = this.branch(s, value);
		if (b || !(s.anyOf ?? s.oneOf) || !(isObj(value) || Array.isArray(value)) || s['x-amp-quantity']) return b ?? s;
		const w = this.widget(s), i = w.kind === 'either' ? this.which(w.forms, value) : -1;
		return w.kind === 'either' && i >= 0 ? w.forms[i]!.schema : s;
	}

	/** Subschema at a pointer of the data (null when the schema does not reach it). */
	at(data: unknown, pointer: string): JS | null {
		let s: JS | null = this.deref(this.root);
		let cur: unknown = data;
		if (pointer === '') return s;
		for (const raw of pointer.slice(1).split('/')) {
			if (!s) return null;
			const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
			s = this.deref(this.inside(s, cur));
			if (Array.isArray(cur)) {
				const i = Number(k);
				const pre = s.prefixItems as JS[] | undefined;
				s = pre?.[i] ? this.deref(pre[i]!) : isObj(s.items) ? this.deref(s.items as JS) : null;
				cur = cur[i];
			} else {
				const props = s.properties as Record<string, JS> | undefined;
				s = props?.[k] ? this.deref(props[k]!) : isObj(s.additionalProperties) ? this.deref(s.additionalProperties as JS) : null;
				cur = isObj(cur) ? cur[k] : undefined;
			}
			if (s && cur !== undefined) s = this.deref(this.inside(s, cur));
		}
		return s;
	}

	widget(s0: JS): Widget {
		const s = this.deref(s0);
		if (typeof s['x-amp-quantity'] === 'string') return { kind: 'quantity', dim: s['x-amp-quantity'] as string, dimensionless: !!s['x-amp-dimensionless'] };
		if (Array.isArray(s['x-amp-selection'])) return { kind: 'selection', kinds: s['x-amp-selection'] as string[] };
		if (Array.isArray(s.enum)) return { kind: 'enum', options: (s.enum as unknown[]).map(String) };
		const alts = (s.anyOf ?? s.oneOf) as JS[] | undefined;
		if (alts) {
			const all = alts.map((a) => this.deref(a)), named = all.find((a) => a.type === 'array' && isObj(a.items) && Array.isArray(this.deref(a.items as JS).enum));
			if (named && all.length === 2 && all.some((a) => a.type === 'boolean')) return { kind: 'some', options: (this.deref(named.items as JS).enum as unknown[]).map(String) };
			if (all.every((a) => typeof a.const === 'number')) return { kind: 'enum', options: all.map((a) => String(a.const)), numbers: true };
			if (all.every((a) => a.type === 'string')) return { kind: 'snippet' };
			const q = all.find((a) => typeof a['x-amp-quantity'] === 'string');
			if (q && all.length === 2 && all.some((a) => a.type === 'number')) return { kind: 'quantity', dim: q['x-amp-quantity'] as string, dimensionless: !!q['x-amp-dimensionless'], bare: true };
			const withUnit = (a: JS) => { const k = isObj(a.properties) ? Object.keys(a.properties).sort().join() : ''; return k === 'unit,value' || k === 'expr,unit'; };
			if (all.some(withUnit) && all.every((a) => withUnit(a) || (a.type === 'string' && a.const === undefined))) return { kind: 'quantity', dim: UNIT_OF.find(([r]) => r.test(String(s.description ?? '')))?.[1] ?? '*', dimensionless: false };
			const pairs = all.map((a) => this.widget(a));
			if (pairs.every((w) => w.kind === 'vector' && w.list && w.dim === (pairs[0] as { dim: string }).dim)) return { ...(pairs[0] as Widget & { kind: 'vector' }), n: null };
			for (const a0 of alts) {
				const a = this.deref(a0);
				if (a.type === 'array' && isObj(a.items)) {
					const it = this.deref(a.items as JS);
					if (typeof it['x-amp-quantity'] === 'string') return { kind: 'vector', dim: it['x-amp-quantity'] as string, n: typeof a.minItems === 'number' && a.minItems === a.maxItems ? (a.minItems as number) : null };
				}
			}
			const forms = this.forms(all);
			return forms ? { kind: 'either', forms } : { kind: 'snippet' };
		}
		if (s.type === 'boolean') return { kind: 'boolean' };
		if (s.type === 'number' || s.type === 'integer') {
			const w: Widget = { kind: 'number', integer: s.type === 'integer' };
			if (typeof s.minimum === 'number') w.min = s.minimum;
			if (typeof s.maximum === 'number' && s.maximum < 1e15) w.max = s.maximum;
			return w;
		}
		if (s.type === 'string') return { kind: 'string', untrusted: !!s['x-amp-untrusted'], ...(typeof s.pattern === 'string' ? { pattern: s.pattern } : {}) };
		if (s.type === 'array' && Array.isArray(s.prefixItems)) {
			const parts = (s.prefixItems as JS[]).map((p) => this.deref(p)), n = parts.length, dim = parts[0]?.['x-amp-quantity'];
			if (typeof dim === 'string' && parts.every((p) => p['x-amp-quantity'] === dim)) return { kind: 'vector', dim, n, list: true };
			if (n && parts.every((p) => p.type === 'number')) return { kind: 'vector', dim: '1', n, list: true, numbers: true };
			if (n && parts.every((p) => p.type === 'string')) return { kind: 'words', n };
		}
		if (s.type === 'array' && isObj(s.items)) {
			const it = this.deref(s.items as JS), q = it['x-amp-quantity'], v = it['x-amp-vector'], most = typeof s.maxItems === 'number' ? s.maxItems : Infinity;
			if (it.type === 'string') return { kind: 'idlist' };
			if (it.type === 'number' && most === s.minItems) return { kind: 'vector', dim: '1', n: most, list: true, numbers: true };
			// two or three, as many as the body has directions
			if (it.type === 'number' && s.minItems === 2 && most === 3) return { kind: 'vector', dim: '1', n: null, list: true, numbers: true };
			const one = it.anyOf || it.type === 'array' ? this.widget(it) : null;
			if (one?.kind === 'enum' && one.numbers && most < 10) return { kind: 'each', options: one.options.map(Number), max: most };
			if (one?.kind === 'quantity' && typeof q !== 'string' && most <= 3) return { kind: 'vector', dim: one.dim, n: null, list: true };
			if (one?.kind === 'vector' && one.numbers) return { kind: 'snippet', items: { dim: '1', point: true, n: one.n! } };
			const props = isObj(it.properties) ? Object.values(it.properties as Record<string, JS>) : [];
			if (props.length && props.every((p) => this.editable(p))) return { kind: 'rows', ...(typeof s.maxItems === 'number' ? { max: s.maxItems } : {}) };
			if (typeof q === 'string' || typeof v === 'string') return { kind: 'snippet', items: { dim: (q ?? v) as string, point: typeof v === 'string', ...(typeof it['x-amp-length'] === 'number' ? { n: it['x-amp-length'] } : {}) } };
		}
		if (s.type === 'object' && isObj(s.properties)) return { kind: 'object' };
		if (s.type === 'object' && isObj(s.additionalProperties) && this.editable(s.additionalProperties as JS)) return { kind: 'map' };
		return { kind: 'snippet' };
	}

	/** Fields of the object at `pointer`; `skip` lists keys shown elsewhere (child tree nodes). */
	fields(data: unknown, pointer: string, value: unknown, skip: ReadonlySet<string> = new Set()): Field[] {
		const s0 = this.at(data, pointer);
		return s0 ? this.fieldsOf(s0, pointer, value, skip) : [];
	}
	/** The same for a part of the schema, also where the model has nothing yet. Of a map: one field per name it holds. */
	fieldsOf(s0: JS, pointer: string, value: unknown, skip: ReadonlySet<string> = new Set()): Field[] {
		const s = this.deref(this.inside(this.deref(s0), value));
		if (!s.properties && isObj(s.additionalProperties)) return (isObj(value) ? Object.keys(value) : []).map((k) => this.named(s, pointer, k, (value as JS)[k]));
		const props = (s.properties as Record<string, JS> | undefined) ?? {};
		const req = new Set((s.required as string[] | undefined) ?? []);
		const out: Field[] = [];
		for (const [key, ps0] of Object.entries(props)) {
			if (skip.has(key)) continue;
			const ps = this.deref(ps0);
			const v = isObj(value) ? value[key] : undefined;
			const sub = this.deref(this.branch(ps, v) ?? ps);
			const desc = typeof sub.description === 'string' ? sub.description : typeof ps.description === 'string' ? ps.description : undefined;
			const regions = key === 'select' && sub.type === 'array' && !sub['x-amp-selection'] && this.deref(sub.items as JS).type === 'string';
			out.push({ key, pointer: `${pointer}/${esc(key)}`, schema: sub, widget: regions ? { kind: 'selection', kinds: ALSO_FACES.has(pointer.split('/').at(-2) ?? '') ? ['dom', 'bnd'] : ['dom'] } : this.widget(sub), required: req.has(key), value: v, ...(desc ? { description: desc } : {}) });
		}
		return out;
	}
	/** the field of one name of a map */
	named(map: JS, pointer: string, key: string, value: unknown): Field {
		const schema = this.deref(this.deref(map).additionalProperties as JS);
		return { key, pointer: `${pointer}/${esc(key)}`, schema, widget: this.widget(schema), required: false, value, ...(typeof schema.description === 'string' ? { description: schema.description } : {}) };
	}
}
