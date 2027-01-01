// SPDX-License-Identifier: GPL-3.0-or-later
// The picture of a geometry that is not ready to be meshed (DevLog-089 s.9): with the mesh of the model when that can be
// built; else with a size taken from the extent of the shapes, for the picture only. Shapes that cannot be built are left
// out and named, sketches of a 3D model that no shape uses yet are drawn flat. The names of bodies and faces are those of
// the geometry kernel in every case, so what is picked on such a picture stays valid.
import { activeData, resolveParams } from '@amp/spec';
import type { Mesh } from '@amp/geom';
import { featureFromSpec, geometryFromSpec, makeResolver, solidShapes, solidType, type FeatureNodeLike } from '@amp/geom/spec';
import { meshFromSpec } from '@amp/mesh/spec';

export interface PictureLeft { id: string; why: string }
export interface Picture {
	/** why the mesh is one for the picture only; '' = the mesh of the model */
	auto: string;
	/** sketches drawn flat: no bodies of the 3D model */
	sketch: boolean;
	/** shapes that are not in the picture */
	left: PictureLeft[];
}
type O = Record<string, unknown>;
type Geo = { dim: number; axisym?: boolean; features: FeatureNodeLike[] };
/** cells along the diagonal of the picture; more for flat pictures */
const ACROSS = 14, ACROSS_2D = 20;
/** a grid of boxes above this is not built for a look at the geometry */
const MOST = 3e6;
const SOLIDS = new Set(['box', 'cylinder', 'extrude', 'revolve']);
const text = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^(geom|mesh): /, '');

const build = (geo: Geo, spec: O) => geometryFromSpec(geo, makeResolver(resolveParams((spec.params ?? {}) as never).scope));
type Built = ReturnType<typeof build>;
/** the same; a solid without a size is refused here, not only by the mesh */
function solidly(geo: Geo, spec: O): Built {
	const G = build(geo, spec), none = G.dim === 3 && G.solids.find((s) => !(s.type === 'box' ? [s.x, s.y, s.z].every(([a, b]) => b > a) : s.radius > 0 && s.height > 0));
	if (none) throw new Error(`${none.id}: its size must be above 0`);
	return G;
}

/** sizes along the axes, m */
function extent(G: Built): number[] {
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

/** shapes that use `id`, directly or through others */
function withUsers(F: readonly FeatureNodeLike[], id: string): Set<string> {
	const out = new Set([id]);
	const names = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(names) : v && typeof v === 'object' ? Object.values(v).flatMap(names) : []);
	for (let n = -1; n !== out.size;) { n = out.size; for (const f of F) if (!out.has(f.id) && names(f.settings).some((x) => out.has(x) || [...out].some((o) => x.startsWith(`dom:${o}`)))) out.add(f.id); }
	return out;
}

/** The shapes that can be built, and why the others cannot. */
function drawable(geo: Geo, spec: O): { geo: Geo; G: Built; sketch: boolean; left: PictureLeft[] } {
	const left: PictureLeft[] = [], R = makeResolver(resolveParams((spec.params ?? {}) as never).scope);
	let F = [...geo.features], alone = false, tries = 400;
	const drop = (ids: Set<string>, why: (id: string) => string) => { for (const f of F) if (ids.has(f.id)) left.push({ id: f.id, why: why(f.id) }); F = F.filter((f) => !ids.has(f.id)); };
	const dropWith = (id: string, why: string) => drop(withUsers(F, id), (x) => (x === id ? why : `uses ${id}, which cannot be built`));
	const fault = (g: Geo): string | null => { try { solidly(g, spec); return null; } catch (e) { return text(e); } };
	/** a body, also a row of boxes or cylinders */
	const solid = (f: FeatureNodeLike) => SOLIDS.has(f.type) || solidType(geo.features, f) !== null;
	/** what is wrong with a shape by itself, whatever stands beside it */
	const own = (f: FeatureNodeLike): string | null => {
		if (f.type === 'extrude' || f.type === 'revolve') return null;
		if (geo.dim === 3 && SOLIDS.has(f.type)) return fault({ dim: 3, features: [f] });
		// with what it repeats; when that is at fault itself, it is named first
		if (f.type === 'array') return fault({ dim: solid(f) ? 3 : 2, features: F.filter((x) => x === f || withUsers(F, x.id).has(f.id)) });
		try { featureFromSpec(f, R); } catch (e) { return text(e); }
		return F.some((x) => x !== f && withUsers([f], x.id).size > 1) ? null : fault({ dim: 2, features: [f] });
	};
	for (;;) {
		const flat = F.filter((f) => !solid(f)), sketch = geo.dim === 3 && flat.length > 0 && flat.length === F.length;
		if (geo.dim === 3 && flat.length && !sketch && !F.some((f) => f.type === 'extrude' || f.type === 'revolve')) drop(new Set(flat.map((f) => f.id)), () => 'a sketch that no extrude or revolve shape uses yet');
		const now: Geo = sketch ? { dim: 2, features: F } : { ...geo, features: F };
		let why = '';
		try { return { geo: now, G: solidly(now, spec), sketch, left }; } catch (e) { why = text(e); }
		if (!alone) {
			alone = true;
			const bad = F.flatMap((f) => { const w = own(f); return w === null ? [] : [{ id: f.id, why: w }]; });
			for (const b of bad) if (F.some((f) => f.id === b.id)) dropWith(b.id, b.why);
			if (!F.length) throw new Error(why);
			if (bad.length) continue;
		}
		// the last shape without which the others can be built
		let found = '';
		for (let k = F.length - 1; k >= 0 && tries > 0 && !found; k--, tries--) {
			const gone = withUsers(F, F[k]!.id), rest = F.filter((f) => !gone.has(f.id));
			if (rest.length && fault({ ...now, features: rest }) === null) found = F[k]!.id;
		}
		if (!found) throw new Error(left[0]?.why ?? why);
		dropWith(found, why);
	}
}

/** Mesh for the Geometry and Mesh views of a model that validates (`data` of `runnable(..., 'geometry')`). */
export function pictureMesh(data: O): { mesh: Mesh; picture: Picture } {
	const spec = activeData(data) as O, geo0 = spec.geometry as Geo;
	const { geo, G, sketch, left } = drawable(geo0, spec);
	const E = extent(G), diag = Math.hypot(...E), size = ((spec.mesh as O | undefined)?.size ?? {}) as O;
	const whole = !left.length && !sketch;
	let auto = '';
	if (size.hmax === undefined) auto = 'no mesh size yet';
	else {
		if (geo.dim === 3 && solidShapes(geo.features).every((f) => f.type === 'box')) {
			const h = makeResolver(resolveParams((spec.params ?? {}) as never).scope).q(size.hmax), n = E.reduce((a, l) => a * Math.ceil(l / h), 1);
			if (!(n < MOST)) auto = `the mesh size of the model gives about ${n.toExponential(0)} elements`;
		}
		if (!auto) try {
			// selections of refinements and periodic sides can name what is left out
			return { mesh: meshFromSpec(whole ? data : { ...spec, geometry: geo, physics: [], mesh: { size } }, { order: 1 }), picture: { auto: '', sketch, left } };
		} catch (e) { auto = text(e); }
	}
	const h = diag / (geo.dim === 2 ? ACROSS_2D : ACROSS), m = (value: number) => ({ value, unit: 'm' });
	// thin layers in a large model need a smaller smallest size before their sides can be drawn
	for (const [a, b] of [[1, 0], [1, 3e3], [1 / 3, 1e5]] as const) try {
		return { mesh: meshFromSpec({ ...spec, geometry: geo, physics: [], mesh: { size: { hmax: m(h * a), ...(b ? { hmin: m(h / b) } : {}) } } }, { order: 1 }), picture: { auto, sketch, left } };
	} catch (e) { if (a < 1) throw e; }
	throw new Error('the geometry cannot be drawn');
}
