// SPDX-License-Identifier: GPL-3.0-or-later
// The choices of the start page and the model they stand for (DevLog-089 s.10). The page holds only the choices; the model
// is written once, at "Create model", complete with example values and conditions, so that it solves as it is.
// Example values are parameters with the origin EXAMPLE; an edit takes that origin away (state/origins.ts). Values of
// materials come from the library alone.
import { applyPatch, parseYaml, type Registry } from '@amp/spec';
import { physicsInfo } from '../icons/map.ts';
import { arr, clone, isObj, str, type O } from './edit-base.ts';
import { couplingsBetween, modelIdOf, newModelPatch, newModelText, SPACES, studyChoices, type Space } from './new-model.ts';
import { lackOf, MATERIAL_CHOICE, needsOf, RECIPES, STUDY_SETTINGS, VACUUM_ID, type Example } from './setup-recipes.ts';
import { EMPTY, shapeOf, SHAPES } from './setup-shapes.ts';

export const EXAMPLE = { basis: 'user', source: 'Example value' } as const;
export const STEPS = [
	{ id: 'geometry', name: 'Geometry' }, { id: 'physics', name: 'Physics' }, { id: 'materials', name: 'Material' }, { id: 'study', name: 'Study' }
] as const;
export type Step = (typeof STEPS)[number]['id'];
export const isStep = (x: unknown): x is Step => STEPS.some((s) => s.id === x);

export interface Picks {
	space: Space;
	/** id of SHAPES, or 'empty' */
	shape: string;
	/** the physics of the tile */
	main: string;
	/** coupled effects, each brings the physics it needs beside the main one */
	couplings: string[];
	/** id of a library material or VACUUM_ID, for all bodies; '' = the usual one */
	material: string;
	study: string;
}
export const FIRST_PICKS: Picks = { space: '3d', shape: 'block', main: 'heat', couplings: [], material: '', study: 'stationary' };
/** choices kept by the browser, or null when they are not such */
export function readPicks(text: string | null): Picks | null {
	try {
		const p = JSON.parse(text ?? '') as Picks;
		return SPACES.some((x) => x.id === p.space) && (p.shape === 'empty' || shapeOf(p.shape)?.spaces.includes(p.space)) && p.main in RECIPES && [p.material, p.study].every((x) => typeof x === 'string') && Array.isArray(p.couplings) ? p : null;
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

/** The studies of a choice, each with the reason when its example could not be solved. */
export function studiesOf(p: Chosen, reg: Registry, use: Use): Array<{ type: string; no: string }> {
	const { physics, couplings } = physicsOf(p, reg);
	const shape = shapeOf(p.shape) ?? EMPTY, bare = parseYaml(newModelText(p.space, '')).data;
	return studyChoices(bare, reg, { physics, couplings }, use).map((x) => ({ type: x.type, no: x.no || (shape === EMPTY ? '' : lackOf({ space: p.space, shape, physics, couplings, study: x.type })) }));
}
/** Why a choice of physics cannot be filled with an example, '' when it can. */
export function whyNot(p: Chosen, reg: Registry, use: Use): string {
	const st = studiesOf(p, reg, use);
	return st.some((x) => !x.no) ? '' : (st.find((x) => x.no)?.no ?? 'no study solves it');
}
/** Couplings that can be switched on beside what is chosen, or are on; `with`: the physics each one brings. */
export function couplingsFor(p: Chosen, reg: Registry, use: Use): Array<{ type: string; on: boolean; with: string }> {
	const { physics, couplings } = physicsOf(p, reg), all = physicsIn(reg, p.space);
	return couplingsBetween(reg, p.space, all).flatMap((type) => {
		const ends = reg.get('coupling', type)!.for!, on = couplings.includes(type), near = physicsOf({ ...p, couplings: couplings.filter((c) => c !== type) }, reg).physics;
		if (!on && (!ends.some((t) => physics.includes(t)) || whyNot({ ...p, couplings: [...couplings, type] }, reg, use))) return [];
		return [{ type, on, with: ends.find((t) => !near.includes(t)) ?? ends.find((t) => t !== p.main)! }];
	});
}

/** the same waves in another space */
const LIKE = [['emw', 'emw-2d', 'emw-axisym']];
export interface Fit { picks: Picks; /** what gave way to the change, in plain words */ note: string }
/**
 * The choice made whole again after a change, so that it can always be created and solved: a shape of the space, a physics
 * that has an example there, the couplings and the study that still go with it. `lacks`: does this material miss a value.
 */
export function fitPicks(want: Picks, reg: Registry, use: Use, lacks: (id: string, needs: string[][][]) => boolean = () => false): Fit {
	const p = { ...want }, notes: string[] = [], old = shapeOf(p.shape);
	if (p.shape !== 'empty' && !old?.spaces.includes(p.space)) p.shape = (SHAPES.find((s) => s.spaces.includes(p.space) && s.like === old?.like) ?? SHAPES.find((s) => s.spaces.includes(p.space))!).id;
	if (!inSpace(reg, p.space, p.main)) p.main = LIKE.find((l) => l.includes(p.main))?.find((t) => inSpace(reg, p.space, t)) ?? p.main;
	const chosen = physicsOf(p, reg).couplings;
	p.couplings = [];
	if (!inSpace(reg, p.space, p.main) || whyNot(p, reg, use)) { notes.push(`${physicsInfo(p.main).short} has no example here, Heat is chosen instead`); p.main = 'heat'; }
	// one after the other: each needs a physics that is there
	else for (const c of chosen) if (couplingsFor(p, reg, use).some((x) => x.type === c)) p.couplings = [...p.couplings, c];
	const st = studiesOf(p, reg, use);
	if (!st.some((x) => x.type === p.study && !x.no)) p.study = st.find((x) => !x.no)?.type ?? '';
	const { physics, couplings } = physicsOf(p, reg);
	if (p.material && lacks(p.material, needsOf(physics, p.study, couplings))) { p.material = ''; notes.push('the material had not all values for this, the usual one is chosen again'); }
	return { picks: p, note: notes.join('; ') };
}

const recipe = (type: string, c: Parameters<typeof lackOf>[0]) => { const r = RECIPES[type]?.(c); return typeof r === 'string' ? undefined : r; };
const idOf = (type: string) => `${type.replace(/[^A-Za-z0-9_]/g, '_')}1`;
/** The model of a choice. Without a shape there is nothing to put a condition or a value on: only the material is named. */
export function defaultModel(picks: Picks, reg: Registry): O {
	const p = { ...picks, ...physicsOf(picks, reg) };
	const title = `${p.physics.map((t) => physicsInfo(t).short).join(', ')}${p.shape === 'empty' ? '' : `, ${shapeOf(p.shape)!.name.toLowerCase()}`}`;
	const empty = parseYaml(newModelText(p.space, title)).data as O;
	const bare = applyPatch(empty, newModelPatch(empty, reg, p)).doc as O;
	const shape = shapeOf(p.shape);
	const written = (v: Example[]) => Object.fromEntries(v.map((x) => [x.name, { value: x.value, ...(x.unit ? { unit: x.unit } : {}), description: x.label }]));
	const origins = (v: Example[], more: Record<string, O> = {}) => ({ values: { ...Object.fromEntries(v.map((x) => [`params.${x.name}`, { ...EXAMPLE }])), ...more } });
	if (!shape) {
		const mat = MATERIAL_CHOICE({ ...p, shape: EMPTY }, p.material);
		return mat ? { ...bare, ...(mat.values.length ? { params: written(mat.values) } : {}), materials: mat.materials, provenance: origins(mat.values, mat.origins) } : bare;
	}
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
	return {
		schema: bare.schema, id: modelIdOf(title), title, params: written(values),
		geometry: { ...(bare.geometry as O), features: clone(shape.features) },
		materials: mat ? mat.materials : [],
		physics: arr(bare.physics).filter(isObj).map((x, i) => { const m = made[i]!; return m.r ? { id: x.id, type: x.type, select: m.r.select ?? shape.bodies, ...(m.r.settings ? { settings: m.r.settings } : x.settings ? { settings: x.settings } : {}), bcs: m.r.bcs } : { ...x, select: shape.bodies }; }),
		...(cs.length ? { couplings: cs } : {}),
		mesh: { size: { hmax: shape.hmax } },
		...(p.study && p.physics.length ? { studies: [{ ...(arr(bare.studies)[0] as O), ...(st ? { settings: st.settings } : {}) }] } : { studies: [] }),
		...(plots.length && p.study ? { results: { datasets: [{ id: 'sol1', type: 'solution', data: str((arr(bare.studies)[0] as O | undefined)?.id) }], plots } } : {}),
		provenance: origins(values, mat?.origins),
	};
}
const T_REF: Example = { name: 'T_ref', value: 300, unit: 'K', label: 'Temperature of the unloaded state' };
const TREF = () => ({ settings: { Tref: 'T_ref' } });
const COUPLING_SETTINGS: Readonly<Record<string, () => O>> = { 'thermal-expansion': TREF, 'thermo-optic': TREF };
