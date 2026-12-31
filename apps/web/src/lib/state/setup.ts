// SPDX-License-Identifier: GPL-3.0-or-later
// The model behind the start page (DevLog-089 s.10): for a choice of space, shape, physics, couplings and study a complete
// model with example values, and the change from one choice to another. The change merges three models: the default of the
// old choice, the model as it is, the default of the new choice. What the visitor changed stays where its entry still
// exists; names of faces and bodies follow their part in the shape. What cannot stay is named.
// Example values are parameters with the origin EXAMPLE; an edit takes that origin away (state/origins.ts). Values of
// materials come from the library alone.
import { applyPatch, parseYaml, type Registry } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { physicsInfo } from '../icons/map.ts';
import { diffPatch, jsonEq } from './diff.ts';
import { arr, clone, isObj, str, type O } from './edit-base.ts';
import { couplingsBetween, modelIdOf, newModelPatch, newModelText, studyChoices, type Space } from './new-model.ts';
import { RECIPES, STUDY_SETTINGS, MATERIAL_CHOICE, type Example } from './setup-recipes.ts';
import { shapeOf, SHAPES, type Shape } from './setup-shapes.ts';

export const EXAMPLE = { basis: 'user', source: 'Example value' } as const;
export const STEPS = [
	{ id: 'geometry', name: 'Geometry' }, { id: 'physics', name: 'Physics' }, { id: 'materials', name: 'Materials' }, { id: 'study', name: 'Study' }
] as const;
export type Step = (typeof STEPS)[number]['id'];
export const isStep = (x: unknown): x is Step => STEPS.some((s) => s.id === x);
/** the step that shows an entry of the model */
export const stepOf = (pointer: string): Step => (/^\/(geometry|params)/.test(pointer) ? 'geometry' : /^\/(physics|couplings)/.test(pointer) ? 'physics' : pointer.startsWith('/materials') ? 'materials' : 'study');

export interface Picks { space: Space; /** id of SHAPES, 'empty', or 'own' for shapes made otherwise */ shape: string; physics: string[]; couplings: string[]; study: string }
export const FIRST_PICKS: Picks = { space: '3d', shape: 'block', physics: ['heat'], couplings: [], study: 'stationary' };

const typesIn = (x: unknown) => arr(x).filter(isObj).map((e) => str(e.type));
/** The choice a model stands for, read from the model itself. */
export function picksOf(data: unknown): Picks {
	const d = isObj(data) ? data : {}, g = isObj(d.geometry) ? d.geometry : {}, F = arr(g.features).filter(isObj);
	const space: Space = g.dim === 3 ? '3d' : g.axisym === true ? '2d-axisym' : '2d';
	const same = (s: Shape) => s.features.length === F.length && s.features.every((f, i) => f.id === F[i]!.id && f.type === F[i]!.type);
	return { space, shape: !F.length ? 'empty' : (SHAPES.find((s) => s.spaces.includes(space) && same(s))?.id ?? 'own'), physics: [...new Set(typesIn(d.physics))], couplings: typesIn(d.couplings), study: typesIn(d.studies).find((t) => t !== 'parametric') ?? '' };
}

const idOf = (type: string) => `${type.replace(/[^A-Za-z0-9_]/g, '_')}1`;

/** A complete model for a choice. Without a shape there is nothing to put a value on: everything stands without values. */
export function defaultModel(p: Picks, reg: Registry, own?: O): O {
	const title = `${p.physics.map((t) => physicsInfo(t).short).join(', ') || 'New model'}${p.shape === 'empty' || p.shape === 'own' ? '' : `, ${shapeOf(p.shape)!.name.toLowerCase()}`}`;
	const empty = parseYaml(newModelText(p.space, title)).data as O;
	const bare = applyPatch(empty, newModelPatch(empty, reg, p)).doc as O;
	const shape = shapeOf(p.shape);
	if (!shape) return own ? { ...bare, geometry: own } : bare;
	const values: Example[] = [...shape.params], add = (v: readonly Example[]) => { for (const x of v) if (!values.some((y) => y.name === x.name)) values.push(x); };
	const c = { ...p, shape };
	const made = p.physics.map((t) => ({ type: t, id: idOf(t), r: RECIPES[t]?.(c) }));
	for (const m of made) if (m.r) add(m.r.values);
	const st = STUDY_SETTINGS[p.study]?.(c);
	if (st) add(st.values);
	const mat = MATERIAL_CHOICE(c);
	if (mat) add(mat.values);
	const cs = arr(bare.couplings).filter(isObj).map((x) => (x.settings && 'Tref' in RECIPE_COUPLING ? { ...x, settings: RECIPE_COUPLING.Tref(str(x.type)) ?? x.settings } : x));
	if (cs.some((x) => JSON.stringify(x).includes('"T_ref"'))) add([T_REF]);
	// the last physics of a chain is what the others lead to: its plot comes first
	const plots = (cs.length ? [...made].reverse() : made).flatMap((m) => m.r?.plots.map((q, i) => ({ id: `${m.id}_${i ? `view${i + 1}` : 'view'}`, type: p.space === '3d' ? 'plot3d' : 'plot2d', label: q.label, data: 'sol1', items: q.items.map((it, j) => ({ id: `${m.id}_v${i + 1}_${j + 1}`, ...it, ...('expr' in it ? { expr: String(it.expr).replaceAll('$', m.id) } : {}) })) })) ?? []);
	const params = Object.fromEntries(values.map((v) => [v.name, { value: v.value, ...(v.unit ? { unit: v.unit } : {}), description: v.label }]));
	return {
		schema: bare.schema, id: modelIdOf(title), title, params,
		geometry: { ...(bare.geometry as O), features: clone(shape.features) },
		materials: mat ? mat.materials : [],
		physics: arr(bare.physics).filter(isObj).map((x, i) => { const m = made[i]!; return m.r ? { id: x.id, type: x.type, select: m.r.select ?? shape.bodies, ...(m.r.settings ? { settings: m.r.settings } : x.settings ? { settings: x.settings } : {}), bcs: m.r.bcs } : { ...x, select: shape.bodies }; }),
		...(cs.length ? { couplings: cs } : {}),
		mesh: { size: { hmax: shape.hmax } },
		...(p.study && p.physics.length ? { studies: [{ ...(arr(bare.studies)[0] as O), ...(st ? { settings: st.settings } : {}) }] } : { studies: [] }),
		...(plots.length && p.study ? { results: { datasets: [{ id: 'sol1', type: 'solution', data: str((arr(bare.studies)[0] as O | undefined)?.id) }], plots } } : {}),
		provenance: { values: Object.fromEntries(values.map((v) => [`params.${v.name}`, { ...EXAMPLE }])) },
	};
}
const T_REF: Example = { name: 'T_ref', value: 300, unit: 'K', label: 'Temperature of the unloaded state' };
const RECIPE_COUPLING = { Tref: (type: string): O | null => (['thermal-expansion', 'thermo-optic'].includes(type) ? { Tref: 'T_ref' } : null) };

// ---- the change to another choice

/** sources before what they act on */
const CHAIN = ['circuit', 'equation', 'semiconductor', 'magnetostatics', 'currents', 'moisture', 'heat', 'electrostatics', 'elastic', 'hyperelastic', 'acoustics', 'em-modes', 'emw-2d', 'emw-axisym', 'emw'];
type Use = Parameters<typeof studyChoices>[3];
export interface Next { data: O; /** what the visitor had changed and is gone now, in plain words */ dropped: string[] }

/** The choice made whole again: physics that do not exist in the space go, couplings between chosen physics come, the study is one that solves them. */
export function fitPicks(p: Picks, was: Picks, reg: Registry, use: Use): { picks: Picks; dropped: string[] } {
	const dropped: string[] = [];
	const can = (t: string) => { const r = reg.get('physics', t); return !!r && !r.planned && (!r.dims || (r.dims.includes(p.space) && !r.plannedDims?.includes(p.space))); };
	const physics = p.physics.filter((t) => can(t) || (dropped.push(`${physicsInfo(t).full}: not in this space`), false));
	physics.sort((a, b) => CHAIN.indexOf(a) - CHAIN.indexOf(b));
	const all = couplingsBetween(reg, p.space, physics), before = couplingsBetween(reg, was.space, was.physics);
	// a coupling the visitor took out stays out
	const couplings = all.filter((c) => p.couplings.includes(c) || !before.includes(c));
	const shape = p.shape === 'empty' || (p.shape === 'own' && p.space === was.space) || shapeOf(p.shape)?.spaces.includes(p.space) ? p.shape : SHAPES.find((s) => s.spaces.includes(p.space) && s.like === shapeOf(p.shape)?.like)?.id ?? SHAPES.find((s) => s.spaces.includes(p.space))!.id;
	const empty = parseYaml(newModelText(p.space, '')).data, st = physics.length ? studyChoices(empty, reg, { physics, couplings }, use) : [];
	const study = st.some((x) => x.type === p.study && !x.no) ? p.study : (st.find((x) => !x.no)?.type ?? '');
	return { picks: { space: p.space, shape, physics, couplings, study }, dropped };
}

const keyed = (x: unknown): x is O[] => Array.isArray(x) && x.every((e) => isObj(e) && typeof e.id === 'string');
const SAY: Record<string, string> = { settings: '', params: '', values: '' };

function merge(base: unknown, mine: unknown, next: unknown, at: string[], gone: (at: string[]) => void): unknown {
	if (jsonEq(mine, base)) return next;
	if (jsonEq(next, base)) return mine;
	if (keyed(mine) && keyed(next) && (base === undefined || keyed(base))) {
		const B = new Map((base ?? []).map((e) => [e.id, e])), M = new Map(mine.map((e) => [e.id, e])), N = new Set(next.map((e) => e.id)), out: O[] = [];
		for (const n of next) { const b = B.get(n.id), m = M.get(n.id); if (m) out.push(merge(b, m, n, [...at, str(n.id)], gone) as O); else if (!b) out.push(n); }
		for (const m of mine) if (!N.has(m.id)) { if (!B.has(m.id)) out.push(m); else if (!jsonEq(m, B.get(m.id))) gone([...at, str(m.id)]); }
		return out;
	}
	if (isObj(mine) && isObj(next)) {
		const b = isObj(base) ? base : {}, out: O = {};
		if (mine.type !== next.type) { gone(at); return next; }
		for (const [k, n] of Object.entries(next)) { if (k in mine) out[k] = merge(b[k], mine[k], n, [...at, k], gone); else if (!(k in b)) out[k] = n; }
		for (const [k, m] of Object.entries(mine)) if (!(k in next)) { if (!(k in b)) out[k] = m; else if (!jsonEq(m, b[k])) gone([...at, k]); }
		return out;
	}
	return mine;
}

/** names of the old shape as the names of the same parts of the new one; '' for a part that has no counterpart */
function carry(from: Shape | null, to: Shape | null): (id: string) => string {
	const map = new Map<string, string>();
	if (from && to) for (const k of ['a', 'b', 'side', 'body'] as const) from.parts[k]!.forEach((id, i) => { const t = to.parts[k]?.[i] ?? to.parts[k]?.[0]; if (t && !map.has(id)) map.set(id, t); });
	return (id) => (from === to ? id : (map.get(id) ?? ''));
}
/** every selection of the model with its names carried over */
function carried(data: O, f: (id: string) => string, lost?: (entry: string) => void): O {
	const walk = (v: unknown, entry: string): unknown => {
		if (Array.isArray(v)) return v.map((x) => walk(x, entry));
		if (!isObj(v)) return v;
		const me = typeof v.id === 'string' ? v.id : entry;
		return Object.fromEntries(Object.entries(v).map(([k, x]) => {
			if (!['select', 'over', 'wall'].includes(k) || !Array.isArray(x)) return [k, walk(x, me)];
			const to = x.map((y) => f(String(y))).filter(Boolean);
			if (to.length < x.length) lost?.(me);
			return [k, [...new Set(to)]];
		}));
	};
	return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, k === 'geometry' || k === 'params' ? v : walk(v, k)]));
}

/** The model after another choice. */
export function changePicks(data: O, want: Partial<Picks>, reg: Registry, use: Use): Next & { picks: Picks } {
	const was = picksOf(data), { picks, dropped } = fitPicks({ ...was, ...want }, was, reg, use);
	const geometry = data.geometry as O, base0 = defaultModel(was, reg, geometry), next = defaultModel(picks, reg, geometry);
	const a = shapeOf(was.shape), b = shapeOf(picks.shape), f = was.shape === picks.shape ? (x: string) => x : carry(a, b);
	const lost = new Set<string>(), known = new Set<string>();
	const base = carried(base0, f, (e) => known.add(e)), mine = carried(data, f, (e) => lost.add(e));
	const gone: string[][] = [], out = merge(base, mine, next, [], (at) => gone.push(at)) as O;
	const moved = was.shape !== picks.shape || was.space !== picks.space;
	out.geometry = moved ? next.geometry : geometry;
	if (moved && was.shape === 'own') dropped.push(`your shapes (${arr(geometry.features).filter(isObj).map((x) => str(x.id)).slice(0, 4).join(', ')})`);
	// a selection that lost all its names goes back to the one of the default
	for (const [i, p] of arr(out.physics).entries()) if (isObj(p)) for (const [j, c] of arr(p.bcs).entries()) if (isObj(c) && Array.isArray(c.select) && !c.select.length) {
		const d = arr((arr(next.physics)[i] as O | undefined)?.bcs).filter(isObj).find((x) => x.id === c.id);
		if (d) (arr(p.bcs)[j] as O).select = d.select;
	}
	// a parameter that something kept still reads stays
	const text = JSON.stringify({ ...out, params: null, provenance: null, title: null }), P = { ...(isObj(out.params) ? out.params : {}) }, mineP = isObj(data.params) ? data.params : {};
	for (const [k, v] of Object.entries(mineP)) if (!(k in P) && new RegExp(`(?<![\\w.])${k}(?![\\w.])`).test(text)) P[k] = v;
	if (Object.keys(P).length) out.params = P;
	const labels = (k: string) => str((isObj(mineP[k]) ? (mineP[k] as O).description : '') as string) || k;
	for (const at of gone) {
		if (at[0] === 'provenance' || at[0] === 'results' || at[0] === 'title' || at[0] === 'geometry') continue;
		dropped.push(at[0] === 'params' ? labels(at[1]!) : at.filter((x) => !(x in SAY) && !['physics', 'materials', 'studies', 'couplings', 'bcs', 'mesh'].includes(x)).join(' '));
	}
	for (const e of lost) if (!known.has(e)) dropped.push(`faces of ${e}`);
	return { data: out, dropped: [...new Set(dropped.filter(Boolean))], picks };
}
export const changePatch = (data: O, next: O): JsonPatchOp[] => diffPatch(data, next);
