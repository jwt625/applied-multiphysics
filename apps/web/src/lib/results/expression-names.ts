// SPDX-License-Identifier: GPL-3.0-or-later
// What can be typed into a field that takes an expression: the list of ui/ExpressionList.svelte. Nothing here is a list of its
// own. After Compute the names come from the solution and each one passes the evaluator (compileFieldExpr) as the field
// will use it; before Compute they are those that the study is sure to give (sureResults). Words: packages/physics, result-words.ts.
//   result expressions   physics by physics, then place and time, parameters, functions
//   parameter formulas   parameters that resolve, without the one being written and those made from it; functions
import { RESULT_FUNCTIONS, symbolsFor, units, type ParamInfo } from '@amp/spec';
import { EXPRESSION_FUNCTIONS } from '@amp/core/expr';
import { aheadOf, azimuthalOrder, compileFieldExpr, oneName, ownerOf, partnerOf, scalarPerStep } from '@amp/post';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import type { PhysicsExports } from '../engine/physics.ts';
import { physicsInfo } from '../icons/map.ts';
import { paramViews } from '../state/params.ts';
import type { Solved } from './api.ts';
import { datasetStudy, unsolvedStudy } from '../state/study-results.ts';
import { datasetShape, physicsOf } from './chains.ts';
import { fmtBox } from '../gfx/ticks.ts';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? x.filter(isObj) : []);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');

export interface ExprName {
	/** what goes into the field */ insert: string;
	/** plain words */ text: string;
	/** SI unit; '' = none */ unit: string;
	/** characters from the end of `insert` to the cursor (between the brackets of a function) */ back?: number;
	/** the value of a parameter, in place of the unit */ value?: string;
}
export interface ExprGroup { id: string; title: string; names: ExprName[]; /** why it is short or empty */ note?: string }
type Words = Pick<PhysicsExports, 'resultWord' | 'sureResults'>;

export interface ResultNamesIn {
	data: unknown;
	/** place of the field: /results/plots/0/items/1/expr */
	pointer: string;
	sol?: Solution | null; mesh?: Mesh | null;
	/** the study that `sol` answers for, or all of them */ solved?: Solved;
	params?: ReadonlyMap<string, ParamInfo>;
	words: Words | null;
}

/** Words of the functions; the names are those of the parser. */
export const FUNCTION_WORDS: Record<string, string> = {
	abs: 'size, without the sign; of a wave its amplitude', real: 'real part', imag: 'imaginary part', arg: 'phase of a wave, in rad', conj: 'complex conjugate', sqrt: 'square root', exp: 'e to the power of', log: 'natural logarithm', log10: 'logarithm to base 10',
	sin: 'sine of an angle in rad', cos: 'cosine of an angle in rad', tan: 'tangent of an angle in rad', atan2: 'angle of a point: atan2(y, x)', min: 'smallest of several', max: 'largest of several', if: 'if(condition, then, else)', d: 'derivative: d(field, x)',
};
/** A wave has one name; what it is made of comes with functions. */
const WAVE = '; complex: real(), imag(), abs() and arg() give its parts';
/** the plain name of a real part whose imaginary part is stored under another name */
const REAL_PART = '; the real part: imag(), abs() and arg() give the rest';
/** the field along a guide */
const AHEAD = '; its amplitude: it runs a quarter period ahead of Ex, which real(), imag() and arg() count in';
const functionsOf = (names: readonly string[]): ExprGroup => ({
	id: 'functions', title: 'Functions and constants',
	names: [...names.map((n): ExprName => ({ insert: `${n}()`, back: 1, text: FUNCTION_WORDS[n] ?? '', unit: '' })), { insert: 'pi', text: 'circle constant', unit: '', value: '3.14159' }],
});

/** Parameters that have a value; without `but` and those computed from it. */
export function paramNames(data: unknown, params: ReadonlyMap<string, ParamInfo> | undefined, but = ''): ExprGroup {
	const uses = (n: string, seen = new Set<string>()): boolean => n === but || (!seen.has(n) && !!seen.add(n) && (params?.get(n)?.refs ?? []).some((r) => uses(r, seen)));
	const views = paramViews((isObj(data) ? data.params : undefined) as never, undefined);
	return {
		id: 'params', title: 'Parameters',
		names: views.filter((p) => params?.has(p.name) && !(but && uses(p.name))).map((p) => ({ insert: p.name, text: p.description || (p.expr ? `= ${p.expr}` : ''), unit: p.value !== null ? p.unit : units.formatUnit(params!.get(p.name)!.dim), ...(p.value !== null ? { value: fmtBox(p.value) } : {}) })),
	};
}
/** For a field that takes a parameter formula. */
export const formulaNames = (data: unknown, params: ReadonlyMap<string, ParamInfo> | undefined, but = ''): ExprGroup[] => [paramNames(data, params, but), functionsOf(EXPRESSION_FUNCTIONS)];

export const AXIS: Record<string, string> = { x: 'along x', y: 'along y', z: 'along z', r: 'along r', phi: 'around the axis' };
const PLACE: Record<string, [string, string]> = { x: ['position along x', 'm'], y: ['position along y', 'm'], z: ['position along z', 'm'], r: ['distance from the axis', 'm'], t: ['time', 's'] };
/** a name the parser reads as one piece */
const readable = (s: string): boolean => /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(s);

/** every name that occurs in the model: they tell C_<a>_<b> apart */
export function idsOf(data: unknown): Set<string> {
	const out = new Set<string>();
	const walk = (x: unknown): void => {
		if (typeof x === 'string') { if (x.length < 48) { out.add(x); out.add(x.replace(/^\w+:/, '')); } }
		else if (Array.isArray(x)) x.forEach(walk);
		else if (isObj(x)) for (const [k, v] of Object.entries(x)) { out.add(k); walk(v); }
	};
	if (isObj(data)) for (const k of ['geometry', 'physics', 'couplings', 'studies']) walk(data[k]);
	return out;
}

/** What the field of a results item may read: by its dataset, its study and the kind of item. */
export function resultNames(o: ResultNamesIn): ExprGroup[] {
	const { data, sol, mesh, words } = o;
	const at = /^\/results\/(evaluations|plots)\/(\d+)\/items\/(\d+)\/(\w+)/.exec(o.pointer);
	const res = isObj(data) && isObj(data.results) ? data.results : {}, geo = isObj(data) && isObj(data.geometry) ? data.geometry : {};
	const group = at ? arr(res[at[1]!])[Number(at[2])] : undefined, item = group ? arr(group.items)[Number(at![3])] : undefined, type = str(item?.type);
	const dataset = str(item?.data) || str(group?.data), study = datasetStudy(data, dataset);
	const global = type === 'global', moves = type === 'deformation', whole = moves || type === 'arrow' || type === 'streamline';
	const params = { ...paramNames(data, o.params) }, tail = [params, functionsOf(whole ? [] : global ? EXPRESSION_FUNCTIONS : RESULT_FUNCTIONS)];
	if (!study) return [{ id: 'none', title: 'Results', names: [], note: dataset ? 'The dataset reads no study' : 'Choose a dataset first' }, ...tail];

	const shape = datasetShape(data, dataset), studies = arr(isObj(data) ? data.studies : []), P = physicsOf(data, study), one = P.length === 1;
	const st = studies.find((x) => x.id === study), inner = studies.find((x) => x.id === (isObj(st?.settings) ? st.settings.study : undefined)) ?? st;
	const couplings = [...new Set(arr(isObj(data) ? data.couplings : []).map((c) => str(c.type)))], ids = idsOf(data);
	const ready = !!sol && !!mesh && unsolvedStudy(data, dataset, o.solved) === null;
	const scope = o.params as never, compiles = (src: string): string | null => {
		try { return compileFieldExpr(sol!, src, { mesh: mesh!, params: scope, real: true, ...(one ? { physicsId: str(P[0]!.id) } : {}) }).unit; } catch { return null; }
	};
	// a name that the solution has too: the evaluator refuses it, a single value reads the result in its place
	if (ready) params.names = params.names.filter((n) => (global ? !Object.hasOwn(sol!.scalars, n.insert) && !(scalarPerStep(sol!) && Object.hasOwn(sol!.scalars, `${n.insert}_0`)) : compiles(n.insert) !== null));
	const axes = shape.axisym ? ['r', 'phi', 'z'] : shape.revolved ? ['x', 'y', 'z', 'r', 'phi'] : ['x', 'y', 'z'];
	/** a mode that turns about the axis: only its field E_rphiz can be read on the revolved body */
	const winds = (f: FieldData): boolean => shape.revolved && Array.from({ length: sol!.steps?.values.length ?? 1 }, (_, k) => azimuthalOrder(sol!, f, k)).some((m) => m !== 0);
	const same = (t: string): number => P.filter((p) => p.type === t).length;

	const groups = P.map((p): ExprGroup => {
		const id = str(p.id), kind = str(p.type), names: ExprName[] = [], look = [kind, ...couplings];
		const say = (n: string) => words?.resultWord?.(look, n, ids) ?? null;
		/** the words of a wave are those of a stored part without the part */
		const sayWave = (part: string) => { const w = say(part); return w && { ...w, text: w.text.replace(/, (real part|imaginary part|amplitude|phase)(?=$|,)/, '') + WAVE }; };
		const title = `${physicsInfo(kind).full}${same(kind) > 1 || P.length > 1 ? ` (${id})` : ''}`;
		const vector = (n: string, text: string, unit: string, parts: readonly string[], tail = ''): void => {
			if (whole) names.push({ insert: `${id}.${n}`, text: text + tail, unit });
			else for (const c of parts) names.push({ insert: `${id}.${n}.${c}`, text: `${text} ${AXIS[c]}${tail}`, unit });
		};
		if (!ready) {
			const sure = words?.sureResults?.(kind, str(inner?.type), `${Number(geo.dim ?? 2)}${geo.axisym ? 'ax' : ''}`, couplings) ?? { fields: [], scalars: [] };
			/** each name once, with its words */
			const once = (all: readonly string[]): Array<[string, ReturnType<typeof say>]> => { const one = oneName(all), m = new Map<string, ReturnType<typeof say>>(); for (const n of all) { const to = one.get(n); if (!m.has(to ?? n)) m.set(to ?? n, to ? sayWave(n) : say(n)); } return [...m]; };
			if (!global) for (const [n, word] of once(sure.fields)) {
				if (word?.vector) { if (!moves || word.unit === 'm') vector(n, word.text, word.unit ?? '', Number(geo.dim ?? 2) === 3 || shape.revolved ? ['x', 'y', 'z'] : geo.axisym ? ['r', 'z'] : ['x', 'y']); }
				else if (!whole) names.push({ insert: `${id}.${n}`, text: word?.text ?? '', unit: word?.unit ?? '' });
			}
			if (global) for (const [n, word] of once(sure.scalars)) names.push({ insert: `${id}.${n}`, text: word?.text ?? '', unit: word?.unit ?? '' });
			return { id, title, names, note: names.length ? `More names after Compute of ${study}` : `The names come with Compute of ${study}` };
		}
		const fields = new Map<string, FieldData>(), count = sol!.steps?.values.length ?? 1;
		/** a field that not every step has: said in the list, as the other steps give no value */
		const when = (n: string): string => {
			const at = count > 1 ? [...new Set(sol!.fields.filter((f) => (f.name === n || f.name === `${n}_im`) && (f.physics ?? (one ? id : '')) === id).map((f) => f.step ?? (f.physics === undefined && sol!.fields.some((x) => x.name === `${n}_im`) ? 0 : -1)))] : [];
			// without a step: a steady field next to the steps of another physics holds for all of them
			if (!at.length || at.length === count || at.includes(-1)) return '';
			const k = at.map((x) => x + 1).sort((a, b) => a - b), run = k.at(-1)! - k[0]! === k.length - 1;
			return k.length === 1 ? `, step ${k[0]} only` : run ? `, steps ${k[0]} to ${k.at(-1)} only` : ', not at every step';
		};
		for (const f of sol!.fields) if ((f.physics ?? (one ? id : '')) === id && !fields.has(f.name)) fields.set(f.name, f);
		// a plain field at other steps than the wave (at 0 Hz) and values on the edges of the mesh leave the name to the wave
		const stepsAt = (n: string) => new Set(sol!.fields.filter((f) => f.name === n && (f.physics ?? (one ? id : '')) === id).map((f) => f.step)), apart = (f: FieldData) => { const a = stepsAt(f.name); return f.space.startsWith('NED') || ![...stepsAt(`${f.name}_im`)].some((k) => a.has(k)); };
		const wave = oneName([...fields.values()].filter((f) => !fields.has(`${f.name}_im`) || !apart(f)).map((f) => f.name)), done = new Set<string>();
		if (!global) for (const f of fields.values()) {
			const name = wave.get(f.name) ?? f.name;
			if (done.has(name) || ownerOf(sol!.fields, f)) continue;
			// values on the edges of the mesh have no value at a point
			if (f.space.startsWith('NED') || !readable(f.name) || (f.name !== 'E_rphiz' && winds(f))) continue;
			done.add(name);
			const text = (wave.has(f.name) ? sayWave(f.name) : say(f.name))?.text ?? (wave.has(f.name) ? WAVE.slice(2) : ''), some = when(name);
			if (f.components > 1) {
				if (moves && !(f.unit === 'm' && f.space.startsWith('H1'))) continue;
				vector(name, text, f.unit, whole ? [] : axes.filter((c) => compiles(`${id}.${name}.${c}`) !== null), some);
			} else if (!whole && compiles(`${id}.${name}`) !== null) names.push({ insert: `${id}.${name}`, text: text + some + (aheadOf(sol!.fields, f) ? AHEAD : partnerOf(sol!.fields, f) ? REAL_PART : ''), unit: f.unit });
		}
		if (!whole) {
			const all = Object.entries(sol!.scalars), pre = `${id}.`, tagged = all.filter(([k]) => k.startsWith(pre));
			const stored = (tagged.length || !one ? tagged : all).map(([k, v]) => [k.startsWith(pre) ? k.slice(pre.length) : k, v.unit] as const), waves = oneName(stored.map(([k]) => k)), from = new Map<string, string>(), own = new Map<string, string>();
			for (const [k, unit] of stored) { const to = waves.get(k); if (to && !from.has(to)) from.set(to, k); if (!to || !own.has(to)) own.set(to ?? k, unit); }
			const text = (n: string) => (from.has(n) ? (sayWave(from.get(n)!)?.text ?? WAVE.slice(2)) : say(n)?.text);
			// one value per step: an item of single values reads the one of its step by the plain name
			const last = global && scalarPerStep(sol!) ? `_${sol!.steps!.values.length - 1}` : '';
			for (const [n, unit] of own) {
				if (!readable(n) || (!global && fields.has(n))) continue;
				const base = n.replace(/_\d+$/, '');
				if (last && base !== n && own.has(`${base}_0`) && own.has(base + last)) { if (n === `${base}_0`) names.push({ insert: pre + base, text: `${(from.has(n) ? text(n)?.replace(/, step 1(?=;|$)/, '') : say(base)?.text) ?? ''}, at the step`.replace(/^, /, ''), unit }); continue; }
				names.push({ insert: pre + n, text: text(n) ?? '', unit });
			}
		}
		return { id, title, names, ...(names.length ? {} : { note: global ? 'No single values in this result' : moves ? 'No displacement in this result' : 'Nothing here that this item can read' }) };
	});
	if (!whole && !global) {
		const has = [...symbolsFor(shape).keys(), ...(inner?.type === 'time' ? ['t'] : [])].filter((n) => !ready || compiles(n) !== null);
		groups.push({ id: 'place', title: 'Position and time', names: has.map((n) => ({ insert: n, text: n === 'r' && !shape.axisym ? `distance from the ${shape.embed === 2 ? 'origin' : 'z axis'}` : PLACE[n]![0], unit: PLACE[n]![1] })) });
	}
	// "displacement along x, steps 2 to 4 only; complex: ...": the note on the parts stands last
	for (const g of groups) g.names = g.names.map((n) => (n.text.includes(WAVE) ? { ...n, text: n.text.replace(WAVE, '') + WAVE } : n));
	return whole ? groups : [...groups, ...tail];
}

/** The names that fit what is typed, by name or by plain words; the best first inside each group. */
export function fitting(groups: readonly ExprGroup[], typed: string): ExprGroup[] {
	const t = typed.toLowerCase();
	if (!t) return [...groups];
	const rank = (n: ExprName): number => {
		const name = n.insert.toLowerCase().replace('()', ''), own = name.slice(name.indexOf('.') + 1), text = n.text.replace(WAVE, '').toLowerCase();   // its words are for reading: "arg" looks for the function
		return name === t || own === t ? 0 : name.startsWith(t) || own.startsWith(t) ? 1 : text.startsWith(t) || text.includes(` ${t}`) ? 2 : name.includes(t) ? 3 : text.includes(t) ? 4 : 9;
	};
	return groups.map(({ note: _, ...g }) => ({ ...g, names: g.names.map((n) => [rank(n), n] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, n]) => n) })).filter((g) => g.names.length);
}

/** The name the cursor touches, or a whole quantity such as "5 mm" (a picked name takes its place). */
export function wordAt(text: string, from: number, to = from): { from: number; to: number; typed: string } {
	if (from !== to) return { from, to, typed: /^[A-Za-z_][\w.]*$/.test(text.slice(from, to)) ? text.slice(from, to) : '' };
	if (/^\s*[-+]?[\d.]+(e[-+]?\d+)?\s*[A-Za-z%]*\s*$/i.test(text) && text.trim()) return { from: 0, to: text.length, typed: '' };
	const before = /[A-Za-z_][\w.]*$/.exec(text.slice(0, from))?.[0] ?? '', after = before || from === 0 || !/\w/.test(text[from - 1]!) ? (/^[\w.]+/.exec(text.slice(to))?.[0] ?? '') : '';
	return before || /^[A-Za-z_]/.test(after) ? { from: from - before.length, to: to + after.length, typed: before } : { from, to, typed: '' };
}
