// SPDX-License-Identifier: GPL-3.0-or-later
// Which material properties the physics on the domains of a material reads, asked from the engine instead of listed here:
// prepareRun binds the materials of a run, so it is called with the same params, physics settings, studies and
// couplings on a stand-in square or cube, and with a library that notes what is asked of it. Nothing is solved.
// null = not known (no mesh yet, no study, or the engine refused the stand-in model).
import { resolveEntityIds } from '@amp/geom';
import type { Mesh } from '@amp/spec/types';
import type { PhysicsExports } from './physics';
import { needsOf } from '../state/setup-recipes.ts';

type O = Record<string, unknown>;
type Node = O & { id: string; type: string; select?: string[]; physics?: string[]; settings?: O; from?: string; to?: string };
const list = (x: unknown): Node[] => (Array.isArray(x) ? (x as Node[]) : []);
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);

/** two selections share a domain of the mesh (pieces of a cut domain have names that only the mesh knows) */
export function sharesDomain(a: readonly string[], b: readonly string[], mesh: Pick<Mesh, 'entities'>): boolean {
	const at = new Set(resolveEntityIds(mesh.entities, 'domains', a).indices);
	return resolveEntityIds(mesh.entities, 'domains', b).indices.some((i) => at.has(i));
}

const D = 'dom:cell';
/** the model as one square or cube of this material (with its own values, when it has any), with the given physics, one study and the couplings between them */
function standIn(data: O, mat: O, study: Node, physics: Node[], couplings: Node[]): O {
	const { id, ref, T, alternative } = mat;
	const { dim, axisym } = data.geometry as { dim: number; axisym?: boolean };
	const cell = dim === 3 ? { type: 'box', settings: { size: ['1 m', '1 m', '1 m'], center: ['0 m', '0 m', '0 m'] } } : { type: 'rect', settings: { size: ['1 m', '1 m'], center: ['0.5 m', '0 m'] } };
	return {
		schema: data.schema, id: 'stand-in', title: 'stand-in', ...(data.params ? { params: data.params } : {}),
		geometry: { dim, ...(axisym ? { axisym } : {}), features: [{ id: 'cell', ...cell }] },
		materials: [{ id, ...(ref !== undefined ? { ref } : {}), ...(mat.override !== undefined ? { override: mat.override } : ref === undefined ? { override: {} } : {}), ...(T !== undefined ? { T } : {}), ...(alternative !== undefined ? { alternative } : {}), select: [D] }],
		physics: physics.map((p) => ({ id: p.id, type: p.type, select: [D], ...(p.settings ? { settings: p.settings } : {}) })),
		...(couplings.length ? { couplings } : {}),
		mesh: { size: { hmax: '2 m' } },
		studies: [{ ...study, physics: physics.map((p) => p.id) }],
	};
}


/** Properties read on this material, whether their values come from the library file or from an override. `names` (for a
 *  form): without a mesh the domains are compared by their names, which misses the pieces of a cut domain, and an empty
 *  selection counts as every body. */
export async function propsInUse(engine: Pick<PhysicsExports, 'prepareRun'> | null, data: O, mat: O, mesh: Pick<Mesh, 'entities'> | null, file: (id: string) => unknown, names = false): Promise<Set<string> | null> {
	const prepare = engine?.prepareRun;
	if (!prepare || (!mesh && !names) || typeof mat.ref !== 'string') return null;
	const reads = async (study: Node, physics: Node[], couplings: Node[]): Promise<Set<string>> => {
		const asked = new Set<string>();
		const library = { getProperty: (_: string, p: string) => { asked.add(p); return { value: 0 }; }, get: file };
		if (physics.length) await prepare({ spec: standIn(data, { ...mat, override: undefined }, study, physics, couplings), physicsId: physics[0]!.id, studyId: study.id, library });
		return asked;
	};
	// while a form is filled in, a selection that is still empty can become any body
	const empty = (x: Node | O) => names && Array.isArray(x.select) && !x.select.length;
	const shares = (a: string[], b: string[]) => (mesh ? sharesDomain(a, b, mesh) : a.some((x) => b.includes(x)));
	const out = new Set<string>();
	const studies = list(data.studies).filter((s) => s.type !== 'parametric');
	if (!studies.length) return null;
	try {
		for (const study of studies) {
			const inStudy = list(data.physics).filter((p) => !study.physics || study.physics.includes(p.id));
			const here = inStudy.filter((p) => empty(p) || empty(mat) || shares(strings(p.select), strings(mat.select)));
			if (!here.length) continue;
			const has = (ps: Node[], id: unknown) => ps.some((p) => p.id === id);
			const couplings = list(data.couplings).filter((c) => has(inStudy, c.from) && has(inStudy, c.to) && (has(here, c.from) || has(here, c.to)));
			// physics at the other end of a coupling, on other domains: needed for the coupling, its own properties are not read here
			const beyond = inStudy.filter((p) => !has(here, p.id) && couplings.some((c) => c.from === p.id || c.to === p.id));
			const own = await reads(study, here, []);
			for (const p of own) out.add(p);
			if (!couplings.length) continue;
			try {
				const other = await reads(study, beyond, []);
				for (const p of await reads(study, [...here, ...beyond], couplings)) if (!other.has(p)) out.add(p);
			// a coupling that is not filled in yet
			} catch (e) { if (!names) throw e; }
		}
	} catch { return null; }
	return out;
}

/** What the rows of a form stand for. Of a material whose bodies no physics has yet (`early`): what the physics of the
 *  model read on any body. Without a study that solves them: what each of them needs in general. */
export async function readsOf(engine: Parameters<typeof propsInUse>[0], data: O, mat: O, mesh: Pick<Mesh, 'entities'> | null): Promise<{ reads: Set<string> | null; early: boolean }> {
	const own = await propsInUse(engine, data, mat, mesh, () => undefined, true);
	if (own?.size) return { reads: own, early: false };
	const all = list(data.physics), on = strings(mat.select), shares = (p: Node) => !p.select?.length || !on.length || (mesh ? sharesDomain(p.select, on, mesh) : p.select.some((x) => on.includes(x)));
	if (!all.length) return { reads: own, early: false };
	const early = !all.some(shares), any = !early ? null : await propsInUse(engine, { ...data, physics: all.map((p) => ({ ...p, select: [] })) }, { ...mat, select: [] }, mesh, () => undefined, true);
	const named = () => new Set(needsOf([...new Set(all.filter((p) => early || shares(p)).map((p) => p.type))], '', list(data.couplings).map((c) => c.type)).flatMap((g) => g[0] ?? []));
	return { reads: any?.size ? any : named(), early };
}

export interface LibraryGap {
	mat: string; /** the value to be typed */ prop: string; /** why the library does not give it, in plain words; '' = it has none */ why: string; /** a temperature of the material settles it */ needsT: boolean;
	/** the place that settles it when it is no value of the material: a setting of a physics */
	setting?: { physics: string; key: string };
	/** the study takes 0 only */
	zero?: boolean;
	/** the study can be solved without it */
	note?: boolean;
}
const WAVES = ['emw', 'emw-2d', 'emw-axisym'];
const whyNot = (m: string): string => (/N\/A|no property|does not hold|no model/.test(m) ? '' : /outside/.test(m) ? (/lambda/.test(m) ? 'the library has it for light of other wavelengths only' : /\bT =/.test(m) ? 'the library has it at another temperature only' : 'the library has it for another range only')
	: /depends on the frequency/.test(m) ? 'the one of the library depends on the frequency' : /depends on (the )?T|depends on the temperature/.test(m) ? 'the one of the library depends on the temperature' : '');
/** Values a study needs and the materials do not give as the model stands: absent, outside their range, or of a form the
 *  study cannot take. Found on the same stand-in, before any mesh or solve. */
export async function libraryGaps(engine: Pick<PhysicsExports, 'prepareRun'> | null, data: O, studyId: string | null, mesh: Pick<Mesh, 'entities'> | null, library: NonNullable<Parameters<NonNullable<PhysicsExports['prepareRun']>>[0]['library']>): Promise<LibraryGap[]> {
	const prepare = engine?.prepareRun, all = list(data.studies), study = all.find((s) => s.id === studyId) ?? all[0], out: LibraryGap[] = [];
	const inner = study?.type === 'parametric' ? all.find((s) => s.id === study.settings?.study) : study, mats = list(data.materials);
	if (!prepare || !inner) return out;
	const { dim, axisym } = (data.geometry ?? {}) as { dim?: number; axisym?: boolean };
	/** a piece or a layer of a body, by its name */
	const part = (x: string, whole: string) => x.startsWith(`${whole}#`) || x.startsWith(`${whole}.`);
	const joins = (a: string[] | undefined, b: string[] | undefined) => !a?.length || !b?.length || (mesh ? sharesDomain(a, b, mesh) : a.some((x) => b.some((y) => x === y || part(x, y) || part(y, x))));
	const solved = list(data.physics).filter((p) => !inner.physics || inner.physics.includes(p.id));
	const coupled = list(data.couplings).filter((c) => [c.from, c.to].every((x) => solved.some((p) => p.id === x)));
	const listed = (x: Node, mat: string) => list((x.settings as O | undefined)?.crystals).some((k) => (k as O).material === mat);
	const some = new Set<string>(), flat: LibraryGap[] = [];
	for (const mat of mats) {
		const here = solved.filter((p) => joins(p.select, mat.select)), on = (id: unknown) => here.some((p) => p.id === id);
		if (!here.length) continue;
		const own = (mat.override ?? {}) as O, ref = typeof mat.ref === 'string', gap = (prop: string, why = '', more: Partial<LibraryGap> = {}) => { if (!out.some((g) => g.mat === mat.id && g.prop === prop)) out.push({ mat: mat.id, prop, why, needsT: false, ...more }); };
		const given = coupled.filter((c) => on(c.to) || (c.type === 'piezoelectric' && on(c.from))).map((c) => c.type), types = here.map((p) => p.type), waves = types.some((t) => WAVES.includes(t));
		type Run = { materials: Record<string, Record<string, number>>; missing?: Record<string, Record<string, string>> };
		const ask = async (m: O) => (await prepare({ spec: standIn(data, m, inner, here, coupled.filter((c) => on(c.from) && on(c.to))), physicsId: here[0]!.id, studyId: inner.id, library })) as unknown as Run;
		let run: Run, faulty = false;
		// an own value that is wrong is said by the check of the model; the others are still looked at
		try { run = await ask(mat).catch((e: Error) => { if (!Object.keys(own).length || !/^spec invalid/.test(e.message)) throw e; faulty = true; return ask({ ...mat, override: {} }); }); }
		catch (e) {
			// some values stop the run at once
			const m = (e as Error).message;
			if (/no wavelength for the library material|no search frequency for/.test(m)) gap('eps_r', `the study names no frequency, so the library value cannot be taken`);
			else if (/has no permittivity at/.test(m)) gap('eps_r', whyNot(m) || (/outside/.test(m) ? 'the library has an index for light only' : ''));
			else if (/no refractive index of material/.test(m)) gap('n', whyNot(m));
			else if (/its conductivity could not be read/.test(m)) gap('sigma', whyNot(m), { needsT: /depends on/.test(m) });
			continue;
		}
		const M = run.materials[mat.id] ?? {}, lost = run.missing?.[mat.id] ?? {};
		const parts = (p: string) => Object.keys(M).some((k) => k.startsWith(`${p}.`)), file = ref ? (library as { get?(id: string): { properties?: Record<string, { value?: unknown }> } }).get?.(String(mat.ref).replace(/^materials\//, ''))?.properties : undefined;
		// tables that only a coupling reads, and the stand-in may be without it
		const table = (p: string) => ['C', 'e_piezo', 'beta_moisture'].includes(p) && (own[p] !== undefined || (file?.[p] !== undefined && file[p]!.value !== 'N/A'));
		const has = (p: string) => p in M || parts(p) || table(p) || (faulty && p in own);
		for (const g of needsOf(types, inner.type, given)) {
			let alt = g;
			// a stiffness matrix counts where the crystal axes are set; there it is asked for
			if (g.some((l) => l.includes('C'))) { const solid = here.find((p) => p.type === 'elastic'), by = coupled.find((c) => c.type === 'piezoelectric' && (on(c.to) || on(c.from))); alt = solid && listed(solid, mat.id) ? [['C']] : by || own.C !== undefined || own.compliance !== undefined ? [['E', 'nu'], ['C'], ['compliance']] : [['E', 'nu']]; }
			// sound in one material: its density only sets the scale of the modes
			if (alt[0]?.[0] === 'rho' && inner.type === 'eigen' && types.every((t) => t === 'acoustics') && mats.length === 1) continue;
			if (alt[0]?.[0] === 'k' && here.some((p) => p.type === 'heat' && p.settings?.conductivityOfT)) continue;
			if (alt[0]?.[0] === 'mobility_low_field') {
				const law = (kind: string) => { try { (library as unknown as { getModel(id: string, kind: string, o?: O): unknown }).getModel(String(mat.ref).replace(/^materials\//, ''), kind, { carrier: 'hole' }); return true; } catch (e) { return !/no model|not found|unknown/.test((e as Error).message); } };
				const semi = here.find((p) => p.type === 'semiconductor')!, st = (semi.settings ?? {}) as O;
				// an insulator beside the doped bodies has no carriers
				if (!list(st.doping).some((x) => joins(x.select, mat.select))) continue;
				if (st.ni === undefined && !(ref && law('intrinsic_density'))) gap('intrinsic_density', '', { setting: { physics: semi.id, key: 'ni' } });
				if (st.mobility && (st.mobility as O).kind !== 'constant' && !(ref && law('mobility_low_field'))) gap('mobility_low_field', '', { setting: { physics: semi.id, key: 'mobility' } });
				continue;
			}
			if (alt.some((l) => l.every(has))) continue;
			for (const p of alt[0]!) if (!has(p)) {
				const why = whyNot(lost[p] ?? alt.map((l) => lost[l[0]!]).find((x) => x && whyNot(x)) ?? '');
				if (p === 'e_piezo' || p === 'beta_moisture') flat.push({ mat: mat.id, prop: p, why, needsT: false });
				else gap(p, p === 'E' && file?.C !== undefined ? 'the library has a stiffness matrix, which counts once the solid physics lists the crystal axes' : why, { needsT: /depends on the temperature/.test(why) });
			}
		}
		for (const p of ['e_piezo', 'beta_moisture']) if (has(p)) some.add(p);
		// ---- values that are there in a form this study does not take
		const one = 'it depends on the direction, and this physics takes one number';
		const single = (p: string) => !(p in M) && parts(p);
		for (const p of here) {
			if (p.type === 'heat' && single('k') && !p.settings?.conductivity) gap('k', one);
			if (p.type === 'currents' && single('sigma')) gap('sigma', one);
			if (['semiconductor', 'emw-axisym'].includes(p.type) || (p.type === 'electrostatics' && axisym) || (p.type === 'emw' && inner.type === 'frequency')) { if (single('eps_r')) gap('eps_r', one); }
			else if ((p.type === 'electrostatics' || (p.type === 'emw' && dim === 3)) && (single('eps_r') || (p.type === 'emw' && single('n'))) && !listed(p, mat.id) && !list(data.couplings).some((c) => (c.from === p.id || c.to === p.id) && ((c.type === 'piezoelectric' && coupled.includes(c)) || listed(c, mat.id))))
				gap('orientation', '', { setting: { physics: p.id, key: 'crystals' } });
		}
		for (const p of here) if (p.type === 'em-modes' && single('n') && !listed(p, mat.id) && !list(data.couplings).some((c) => (c.from === p.id || c.to === p.id) && listed(c, mat.id))) gap('orientation', '', { setting: { physics: p.id, key: 'crystals' } });
		// the mode solvers in 2D take one number, or an index for each direction
		if ((types.includes('em-modes') || types.includes('emw-2d')) && single('eps_r') && !has('n')) gap(types.includes('em-modes') ? 'n' : 'eps_r', whyNot(lost.n ?? '') || one);
		if (given.includes('piezoelectric') && single('tan_delta')) gap('tan_delta', one);
		if (types.includes('semiconductor') && mat.T === undefined && list(here.find((p) => p.type === 'semiconductor')!.settings?.doping).some((x) => joins(x.select, mat.select))) gap('T', '', { needsT: true });
		if ((types.includes('magnetostatics') || (types.includes('emw') && inner.type !== 'frequency') || types.includes('emw-axisym')) && !has('mu_r')) gap('mu_r', whyNot(lost.mu_r ?? ''));
		if ((types.includes('emw-2d') && inner.type === 'eigen') || (waves && inner.type === 'bands')) for (const p of ['tan_delta', 'kappa']) if ((M[p] ?? 0) > 0 || Object.keys(M).some((k) => k.startsWith(`${p}.`) && M[k]! > 0)) gap(p, '', { zero: true });
	}
	// a body beside the piezoelectric or the swelling one needs no such values
	out.push(...flat.filter((g) => !some.has(g.prop)).map((g) => (mats.length > 1 ? { ...g, note: true } : g)));
	return out;
}
