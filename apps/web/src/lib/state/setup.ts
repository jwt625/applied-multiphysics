// SPDX-License-Identifier: GPL-3.0-or-later
// The choices of the start page and the model they stand for (DevLog-089 s.10). The page holds only the choices; the model
// is written once, at "Create model", complete with example values and conditions, so that it solves as it is.
// Example values are parameters with the origin EXAMPLE; an edit takes that origin away (state/origins.ts). Values of
// materials come from the library alone.
import { applyPatch, parseYaml, type Registry } from '@amp/spec';
import { axesOf, startAxes, type AxesState } from './crystal-axes.ts';
import { physicsInfo, STUDIES } from '../icons/map.ts';
import { arr, clone, isObj, str, type O } from './edit-base.ts';
import { couplingsBetween, modelIdOf, newModelPatch, newModelText, SPACES, studyChoices, type Space } from './new-model.ts';
import { lackOf, MATERIAL_CHOICE, OWN_ID, RECIPES, STUDY_SETTINGS, VACUUM_ID, type Example } from './setup-recipes.ts';
import { NOTES, SETS, USE } from './setup-materials.ts';
import { shapeFor } from './setup-shapes.ts';

export const EXAMPLE = { basis: 'user', source: 'Example value' } as const;
export const STEPS = [
	{ id: 'geometry', name: 'Geometry' }, { id: 'physics', name: 'Physics' }, { id: 'materials', name: 'Material' }, { id: 'study', name: 'Study' }
] as const;
export type Step = (typeof STEPS)[number]['id'];
export const isStep = (x: unknown): x is Step => STEPS.some((s) => s.id === x);

export interface Picks {
	space: Space;
	/** the physics of the tile */
	main: string;
	/** coupled effects, each brings the physics it needs beside the main one */
	couplings: string[];
	/** id of a library material, VACUUM_ID or OWN_ID; '' = the usual one */
	material: string;
	study: string;
	/** how a material with a direction lies (crystal-axes.ts); none or unknown = the usual way */
	axes?: string;
}
export const FIRST_PICKS: Picks = { space: '3d', main: 'heat', couplings: [], material: '', study: 'stationary' };
/** choices kept by the browser, or null when they are not such */
export function readPicks(text: string | null): Picks | null {
	try {
		const p = JSON.parse(text ?? '') as Picks;
		return SPACES.some((x) => x.id === p.space) && p.main in RECIPES && [p.material, p.study].every((x) => typeof x === 'string') && Array.isArray(p.couplings) ? p : null;
	} catch { return null; }
}

/** sources before what they act on */
const CHAIN = ['circuit', 'equation', 'semiconductor', 'magnetostatics', 'currents', 'moisture', 'heat', 'electrostatics', 'elastic', 'hyperelastic', 'acoustics', 'em-modes', 'emw-2d', 'emw-axisym', 'emw'];
type Use = Parameters<typeof studyChoices>[3];
type Chosen = Omit<Picks, 'study' | 'material'>;

/** All physics of a choice, and the couplings that hang together with the main one. */
export function physicsOf(p: Chosen, reg: Registry): { physics: string[]; couplings: string[] } {
	const set = new Set([p.main]), open = new Set(p.couplings), couplings: string[] = [];
	for (let found = true; found;) {
		found = false;
		for (const c of open) { const ends = reg.get('coupling', c)?.for ?? []; if (ends.some((t) => set.has(t))) { ends.forEach((t) => set.add(t)); open.delete(c); couplings.push(c); found = true; } }
	}
	return { physics: [...set].sort((a, b) => CHAIN.indexOf(a) - CHAIN.indexOf(b)), couplings };
}
const inSpace = (reg: Registry, space: Space, type: string) => { const r = reg.get('physics', type); return !!r && !r.planned && (!r.dims || (r.dims.includes(space) && !r.plannedDims?.includes(space))); };
export const physicsIn = (reg: Registry, space: Space): string[] => reg.list('physics').map((r) => r.type).filter((t) => t in RECIPES && inSpace(reg, space, t));

export const materialKey = (p: Chosen & { study: string }, reg: Registry): string => `${p.space} ${physicsOf(p, reg).physics.join('+')} ${p.study}`;
/** What a material does not give for a choice, '' = nothing: said beside it, never in the way of it (setup-materials.ts). */
export function materialNote(p: Chosen & { study: string }, reg: Registry, id: string): string {
	const use = USE[materialKey(p, reg)], i = use === undefined ? undefined : SETS[use]![id];
	return i === undefined ? '' : NOTES[i]!;
}

/** The studies that the solver can do for a choice. */
export function studiesOf(p: Chosen, reg: Registry, use: Use): string[] {
	const { physics, couplings } = physicsOf(p, reg);
	const shape = shapeFor(p.space, couplings), bare = parseYaml(newModelText(p.space, '')).data;
	return studyChoices(bare, reg, { physics, couplings }, use).filter((x) => !x.no && !lackOf({ space: p.space, shape, physics, couplings, study: x.type })).map((x) => x.type);
}
/** The physics of a space that can be solved there. */
export const physicsFor = (reg: Registry, space: Space, use: Use): string[] => physicsIn(reg, space).filter((main) => studiesOf({ space, main, couplings: [] }, reg, use).length);
/** Couplings that can be switched on beside what is chosen, or are on; `with`: the physics each one brings. */
export function couplingsFor(p: Chosen, reg: Registry, use: Use): Array<{ type: string; on: boolean; with: string }> {
	const { physics, couplings } = physicsOf(p, reg), all = physicsIn(reg, p.space);
	return couplingsBetween(reg, p.space, all).flatMap((type) => {
		const ends = reg.get('coupling', type)!.for!, on = couplings.includes(type), near = physicsOf({ ...p, couplings: couplings.filter((c) => c !== type) }, reg).physics;
		if (!on && (!ends.some((t) => physics.includes(t)) || !studiesOf({ ...p, couplings: [...couplings, type] }, reg, use).length)) return [];
		return [{ type, on, with: ends.find((t) => !near.includes(t)) ?? ends.find((t) => t !== p.main)! }];
	});
}

/** the same waves in another space */
const LIKE = [['emw', 'emw-2d', 'emw-axisym']];
export interface Fit { picks: Picks; /** what gave way to the change, in plain words */ note: string }
/**
 * The choice made whole again after a change of the space, the physics or a coupling: a physics that is solved in the
 * space, the couplings and the study that still go with it. The material stays whatever it is.
 */
export function fitPicks(want: Picks, reg: Registry, use: Use): Fit {
	const p = { ...want }, can = physicsFor(reg, p.space, use);
	let note = '';
	if (!can.includes(p.main)) {
		const like = LIKE.find((l) => l.includes(p.main))?.find((t) => can.includes(t));
		if (!like) note = `${physicsInfo(p.main).short} is not solved in this space, Heat is chosen instead`;
		p.main = like ?? 'heat';
	}
	const chosen = physicsOf(p, reg).couplings;
	p.couplings = [];
	// one after the other: each needs a physics that is there
	for (const c of chosen) if (couplingsFor(p, reg, use).some((x) => x.type === c)) p.couplings = [...p.couplings, c];
	const st = studiesOf(p, reg, use);
	if (!st.includes(p.study)) p.study = st[0] ?? '';
	return { picks: p, note };
}

/** The space and the chosen physics with their couplings, and nothing else: no shape, material, condition, mesh, study or plot. */
export function emptyModel(picks: Picks, reg: Registry): O {
	const p = physicsOf(picks, reg), title = p.physics.map((t) => physicsInfo(t).short).join(', '), empty = parseYaml(newModelText(picks.space, title)).data as O;
	const { mesh: _mesh, ...rest } = applyPatch(empty, newModelPatch(empty, reg, { ...p, study: '' })).doc as O;
	return rest;
}

const recipe = (type: string, c: Parameters<typeof lackOf>[0]) => { const r = RECIPES[type]?.(c); return typeof r === 'string' ? undefined : r; };
const idOf = (type: string) => `${type.replace(/[^A-Za-z0-9_]/g, '_')}1`;
/** The model of a choice, complete with example values. */
export function defaultModel(picks: Picks, reg: Registry): O {
	const p = { ...picks, ...physicsOf(picks, reg) }, shape = shapeFor(p.space, p.couplings);
	const title = `${p.physics.map((t) => physicsInfo(t).short).join(', ')}, ${shape.name}`;
	const empty = parseYaml(newModelText(p.space, title)).data as O;
	const bare = applyPatch(empty, newModelPatch(empty, reg, p)).doc as O;
	const written = (v: Example[]) => Object.fromEntries(v.map((x) => [x.name, { value: x.value, ...(x.unit ? { unit: x.unit } : {}), description: x.label }]));
	const origins = (v: Example[], more: Record<string, O> = {}) => ({ values: { ...Object.fromEntries(v.map((x) => [`params.${x.name}`, { ...EXAMPLE }])), ...more } });
	const values: Example[] = [...shape.params], add = (v: readonly Example[]) => { for (const x of v) if (!values.some((y) => y.name === x.name)) values.push(x); };
	const c = { ...p, shape };
	const made = p.physics.map((t) => ({ type: t, id: idOf(t), r: recipe(t, c) }));
	for (const m of made) if (m.r) add(m.r.values);
	const st = STUDY_SETTINGS[p.study]?.(c);
	if (st) add(st.values);
	const mat = MATERIAL_CHOICE(c, p.material);
	if (mat) add(mat.values);
	const cs = arr(bare.couplings).filter(isObj).map((x) => ({ ...x, ...(COUPLING_SETTINGS[str(x.type)]?.() ?? {}) }));
	if (cs.some((x) => JSON.stringify(x).includes('"T_ref"'))) add([T_REF]);
	// the last physics of a chain is what the others lead to: its plot comes first
	const plots = (cs.length ? [...made].reverse() : made).flatMap((m) => m.r?.plots.map((q, i) => ({ id: `${m.id}_${i ? `view${i + 1}` : 'view'}`, type: q.line ? 'plot1d' : p.space === '3d' ? 'plot3d' : 'plot2d', label: q.label, data: 'sol1', ...(q.steps === undefined ? {} : { steps: q.steps }), items: q.items.map((it, j) => ({ id: `${m.id}_v${i + 1}_${j + 1}`, ...it, ...('expr' in it ? { expr: String(it.expr).replaceAll('$', m.id) } : {}) })) })) ?? []);
	const doc: O = {
		schema: bare.schema, id: modelIdOf(title), title, params: written(values),
		geometry: { ...(bare.geometry as O), features: clone(shape.features) },
		materials: mat ? mat.materials : [],
		physics: arr(bare.physics).filter(isObj).map((x, i) => { const m = made[i]!; return m.r ? { id: x.id, type: x.type, select: m.r.select ?? shape.bodies, ...(m.r.settings ? { settings: m.r.settings } : x.settings ? { settings: x.settings } : {}), bcs: m.r.bcs } : { ...x, select: shape.bodies }; }),
		...(cs.length ? { couplings: cs } : {}),
		// a band structure solves the cell once per wavevector
		mesh: { size: { hmax: p.study === 'bands' && p.space === '3d' ? `1.5*${shape.hmax}` : shape.hmax } },
		...(p.study && p.physics.length ? { studies: [{ ...(arr(bare.studies)[0] as O), ...(st ? { settings: st.settings } : {}) }] } : { studies: [] }),
		...(plots.length && p.study ? { results: { datasets: [{ id: 'sol1', type: 'solution', data: str((arr(bare.studies)[0] as O | undefined)?.id) }], plots } } : {}),
		provenance: origins(values, mat?.origins),
	};
	for (const m of arr(doc.materials).filter(isObj)) startAxes(doc, m, picks.axes);
	return doc;
}
/** The material of a choice that has a direction there, and how it lies; null = none. */
export function axesIn(picks: Picks, reg: Registry): (AxesState & { material: string }) | null {
	const doc = defaultModel(picks, reg);
	for (const m of arr(doc.materials).filter(isObj)) { const ax = axesOf(doc, m); if (ax && !ax.unsure) return { ...ax, material: str(m.ref).replace(/^materials\//, '') || OWN_ID }; }
	return null;
}
const T_REF: Example = { name: 'T_ref', value: 300, unit: 'K', label: 'Temperature of the unloaded state' };
const TREF = () => ({ settings: { Tref: 'T_ref' } });
const COUPLING_SETTINGS: Readonly<Record<string, () => O>> = { 'thermal-expansion': TREF, 'thermo-optic': TREF, 'moisture-swelling': () => ({ settings: { w_ref: 'w_dry' } }) };
