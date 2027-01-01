// SPDX-License-Identifier: GPL-3.0-or-later
// About how many elements the mesh of a model will have, from its sizes and the extent of the shapes, before it is built.
// A length typed in um in place of mm, or a parameter that is changed, can ask for a mesh that fills the memory: the picture
// then takes a size of its own, and Compute asks first. The mesher counts (countOf of @amp/mesh): with the planes of a
// grid of boxes, or the size field of a sketch, so every refinement that it reads is in the number, and a shape that is cut
// out is not. A flat mesh is not estimated: its mesher stops by itself, and nobody could say "anyway" to it.
import { resolveParams } from '@amp/spec';
import { geometryFromSpec, makeResolver, type FeatureNodeLike } from '@amp/geom/spec';
import { countOf } from '@amp/mesh/spec';
import { boxMeshLimit } from '@amp/physics/common/mesh';

type O = Record<string, unknown>;
type Geo = { dim: number; axisym?: boolean; features: FeatureNodeLike[] };
export type Built = ReturnType<typeof geometryFromSpec>;
/** Above this number the mesh is not built before the visitor says so; no model of the library comes near it. */
export const MANY = 3e6;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);

/** sizes along the axes, m */
export function extent(G: Built): number[] {
	const span = (b: ArrayLike<number>) => [b[2]! - b[0]!, b[3]! - b[1]!];
	if (G.dim === 2) return span(G.geometry.bbox);
	if (G.revolve) { const b = G.revolve.geometry.bbox; return [2 * b[2]!, 2 * b[2]!, b[3]! - b[1]!]; }
	if (G.stack) {
		const L = G.stack.layers, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
		for (const l of L) if (l.sketch) { const b = l.sketch.bbox; for (const k of [0, 1]) { lo[k] = Math.min(lo[k]!, b[k]!); hi[k] = Math.max(hi[k]!, b[k + 2]!); } }
		return [hi[0]! - lo[0]!, hi[1]! - lo[1]!, L.at(-1)!.z[1] - L[0]!.z[0]];
	}
	const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
	for (const s of G.solids) {
		const r = s.type === 'box' ? [s.x, s.y, s.z] : ['x', 'y', 'z'].map((a, k): [number, number] => (a === s.axis ? [s.base[k]!, s.base[k]! + s.height] : [s.base[k]! - s.radius, s.base[k]! + s.radius]));
		r.forEach(([a, b], k) => { lo[k] = Math.min(lo[k]!, a, b); hi[k] = Math.max(hi[k]!, a, b); });
	}
	return hi.map((x, k) => x - lo[k]!);
}

/** physics whose solve splits each cell of a grid of boxes into six tetrahedra (packages/physics, prepare.ts) */
const SPLIT: ReadonlySet<unknown> = new Set(['elastic', 'emw']);
const list = (x: unknown): O[] => (Array.isArray(x) ? x.filter(isObj) : []);
function splits(spec: O, G: Built, study: string | undefined): '' | 'grid' | 'block' {
	if (G.dim !== 3 || G.stack || G.revolve || G.solids.some((s) => s.type !== 'box')) return '';
	const all = list(spec.studies), on = all.find((x) => x.id === study) ?? all[0], ids = Array.isArray(on?.physics) ? on.physics : null, P = list(spec.physics).filter((p) => !ids?.length || ids.includes(p.id));
	const quadratic = (p: O) => p.type !== 'semiconductor' && (!isObj(p.settings) || p.settings.order !== 1), alone = G.solids.length === 1;
	if (!P.some((p) => SPLIT.has(p.type) || (alone && quadratic(p)))) return '';
	// one block without refinements is split at once and has a limit of its own
	return alone && quadratic(P[0]!) && !list(isObj(spec.mesh) ? spec.mesh.refine : null).length ? 'block' : 'grid';
}
/** `cells`: about how many the mesh will have, 0 = not known, or flat; `over`: why it cannot be built at all, '' = it can. */
export interface Plan { cells: number; over: string }
/** `geo`, `built`: what is meshed, when it is built already. `study`: of the solve with this study, '' = of the first one; without it of the mesh alone. */
export function meshPlan(spec: O, o: { geo?: Geo; built?: Built; study?: string } = {}): Plan {
	const geo = o.geo ?? (spec.geometry as Geo), mesh = isObj(spec.mesh) ? spec.mesh : {};
	if (!geo?.features?.length || !isObj(mesh.size) || mesh.size.hmax === undefined || geo.dim === 2) return { cells: 0, over: '' };
	const G = o.built ?? geometryFromSpec(geo, makeResolver(resolveParams((spec.params ?? {}) as never).scope)), n = countOf({ ...spec, geometry: geo }, { built: G });
	const split = o.study === undefined ? '' : splits(spec, G, o.study);
	return { cells: n.cells * (split ? 6 : 1), over: said(split === 'block' ? boxMeshLimit(n.cells, 'tet10') : n.over) };
}
const said = (e: Error | null): string => e?.message.replace(/^mesh: /, '') ?? '';
export const meshEstimate = (spec: O, o: { geo?: Geo; built?: Built; study?: string } = {}): number => meshPlan(spec, o).cells;
/** what is said of a mesh that is not built at once; '' = it is */
export const tooMany = (n: number): string => (n > MANY ? `the mesh size of the model gives about ${n < 1e9 ? `${Math.round(n / 1e6)} million` : `1e${Math.round(Math.log10(n))}`} elements` : '');
