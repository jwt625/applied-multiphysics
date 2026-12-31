// SPDX-License-Identifier: GPL-3.0-or-later
// Which material properties the physics on the domains of a material reads, asked from the engine instead of listed here:
// prepareRun binds the materials of a run, so it is called with the same params, physics settings, studies and
// couplings on a stand-in square or cube, and with a library that notes what is asked of it. Nothing is solved.
// null = not known (no mesh yet, no study, or the engine refused the stand-in model).
import { resolveEntityIds } from '@amp/geom';
import type { Mesh } from '@amp/spec/types';
import type { PhysicsExports } from './physics';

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
/** the model as one square or cube of this material, with the given physics, one study and the couplings between them */
function standIn(data: O, mat: O, study: Node, physics: Node[], couplings: Node[]): O {
	const { id, ref, T, alternative } = mat;
	const { dim, axisym } = data.geometry as { dim: number; axisym?: boolean };
	const cell = dim === 3 ? { type: 'box', settings: { size: ['1 m', '1 m', '1 m'], center: ['0 m', '0 m', '0 m'] } } : { type: 'rect', settings: { size: ['1 m', '1 m'], center: ['0.5 m', '0 m'] } };
	return {
		schema: data.schema, id: 'stand-in', title: 'stand-in', ...(data.params ? { params: data.params } : {}),
		geometry: { dim, ...(axisym ? { axisym } : {}), features: [{ id: 'cell', ...cell }] },
		materials: [{ id, ref, ...(T !== undefined ? { T } : {}), ...(alternative !== undefined ? { alternative } : {}), select: [D] }],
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
		if (physics.length) await prepare({ spec: standIn(data, mat, study, physics, couplings), physicsId: physics[0]!.id, studyId: study.id, library });
		return asked;
	};
	// while a form is filled in, a selection that is still empty can become any body
	const shares = (a: string[], b: string[]) => (names && !(a.length && b.length) ? true : mesh ? sharesDomain(a, b, mesh) : a.some((x) => b.includes(x)));
	const out = new Set<string>();
	const studies = list(data.studies).filter((s) => s.type !== 'parametric');
	if (!studies.length) return null;
	try {
		for (const study of studies) {
			const inStudy = list(data.physics).filter((p) => !study.physics || study.physics.includes(p.id));
			const here = inStudy.filter((p) => shares(strings(p.select), strings(mat.select)));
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
