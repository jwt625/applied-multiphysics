// SPDX-License-Identifier: GPL-3.0-or-later
// The picture of a geometry that is not ready to be meshed (DevLog-089 s.9): with the mesh of the model when that can be
// built; else with a size taken from the extent of the shapes, for the picture only. Shapes that cannot be built are left
// out and named, sketches of a 3D model that no shape uses yet are drawn flat. The names of bodies and faces are those of
// the geometry kernel in every case, so what is picked on such a picture stays valid. Bodies that lie in each other are all
// drawn, with the part they share (overlap.ts).
import { activeData, resolveParams } from '@amp/spec';
import type { Mesh } from '@amp/geom';
import { featureFromSpec, geometryFromSpec, makeResolver, solidShapes, solidType, type FeatureNodeLike } from '@amp/geom/spec';
import { meshFromSpec } from '@amp/mesh/spec';
import { apart, closure, joined, layered, meeting, outline, raised, sharedRows, standing, type Overlap } from './overlap.ts';

export interface PictureLeft { id: string; why: string }
export interface Picture {
	/** why the mesh is one for the picture only; '' = the mesh of the model */
	auto: string;
	/** sketches drawn flat: no bodies of the 3D model */
	sketch: boolean;
	/** shapes that are not in the picture */
	left: PictureLeft[];
	/** bodies that lie in each other: all are drawn, the model cannot be solved yet */
	overlap: Overlap[];
}
type O = Record<string, unknown>;
type Geo = { dim: number; axisym?: boolean; features: FeatureNodeLike[] };
/** cells along the diagonal of the picture; more for flat pictures */
const ACROSS = 14, ACROSS_2D = 20;
/** a grid of boxes above this is not built for a look at the geometry */
const MOST = 3e6;
/** bodies drawn by themselves at most, and pairs looked at */
const MOST_OVER = 40, MOST_PAIRS = 300;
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

type Solid = Extract<Built, { dim: 3 }>['solids'][number];
type Box = Extract<Solid, { type: 'box' }>;
const isBox = (s: Solid): s is Box => s.type === 'box';
/** the first two boxes that lie in each other by more than rounding */
function boxesMeet(G: Built): [Box, Box] | null {
	if (G.dim !== 3 || G.stack || !G.solids.every(isBox)) return null;
	const B = G.solids as Box[], tol = 1e-9 * Math.hypot(...extent(G));
	for (let i = 0; i < B.length; i++) for (let j = 0; j < i; j++) if ((['x', 'y', 'z'] as const).every((k) => Math.min(B[i]![k][1], B[j]![k][1]) - Math.max(B[i]![k][0], B[j]![k][0]) > tol)) return [B[j]!, B[i]!];
	return null;
}
interface Drawable { geo: Geo; G: Built; sketch: boolean; left: PictureLeft[]; /** bodies drawn by themselves over the others, and every shape that is drawn */ over: Array<{ id: string; geo: Geo }>; all: FeatureNodeLike[] }

/** The shapes that can be built, and why the others cannot. `boxes`: also look for boxes that lie in each other, which only the mesher refuses. */
function drawable(geo: Geo, spec: O, boxes = false): Drawable {
	const over: Drawable['over'] = [];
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
		try {
			const G = solidly(now, spec), two = boxes ? boxesMeet(G) : null;
			if (!two) return { geo: now, G, sketch, left, over, all: geo.features.filter((f) => !left.some((l) => l.id === f.id)) };
			why = `equal-priority overlap ${two[0].id} / ${two[1].id} - 1 cells`;
		} catch (e) { why = text(e); }
		if (!alone) {
			alone = true;
			const bad = F.flatMap((f) => { const w = own(f); return w === null ? [] : [{ id: f.id, why: w }]; });
			for (const b of bad) if (F.some((f) => f.id === b.id)) dropWith(b.id, b.why);
			if (!F.length) throw new Error(why);
			if (bad.length) continue;
		}
		// bodies that lie in each other: the smallest is drawn by itself
		const met = meeting(F, why);
		if (met && over.length < MOST_OVER) {
			const size = (id: string) => { try { return extent(solidly({ ...now, dim: solid(F.find((f) => f.id === id)!) ? 3 : 2, features: closure(F, [id]) }, spec)).reduce((a, l) => a * l, 1); } catch { return 0; } };
			const small = met.map((id) => ({ id, v: size(id) })).sort((a, b) => a.v - b.v || F.findIndex((f) => f.id === b.id) - F.findIndex((f) => f.id === a.id))[0]!.id;
			const two = apart(F, small, met), own = two && { ...now, features: two.own };
			if (two && own && fault(own) === null) { over.push({ id: small, geo: own }); F = two.rest; continue; }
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

/** which bodies lie in each other, each pair once, with the outline of what they share */
function overlaps(D: Drawable, geo0: Geo, spec: O, h: number): Overlap[] {
	const L = D.all, out: Overlap[] = [], size = { hmax: { value: h, unit: 'm' } }, flatOne = !L.some((f) => layered(f)) && geo0.dim === 2;
	const ext = L.find((f) => f.type === 'extrude'), set = (ext?.settings ?? {}) as O, plain = !!ext && (set.axis ?? 'z') === 'z' && !set.bend && !set.map;
	const inSketch = new Set(L.filter(layered).flatMap((f) => { const s = f.settings as { sketch?: string[]; layers?: Array<{ sketch?: string[] }> }; return [...(s.sketch ?? []), ...(s.layers ?? []).flatMap((l) => l.sketch ?? [])]; }));
	const bodies = standing(L).filter((f) => !inSketch.size || inSketch.has(f.id));
	/** outline of what two flat shapes share */
	const shared = (F: FeatureNodeLike[], a: string, b: string): number[] => {
		try { return outline(meshFromSpec({ ...spec, physics: [], geometry: { dim: 2, features: [...F, { id: 'part_of_both', type: 'intersection', settings: { inputs: [a, b] } }] }, mesh: { size } }, { order: 1 })); } catch { return []; }
	};
	let tries = MOST_PAIRS;
	D.over.forEach((o, n) => {
		for (const f of bodies) {
			if (f.id === o.id || D.over.findIndex((x) => x.id === f.id) > n || tries-- <= 0) continue;
			const [a, b] = [f.id, o.id], F = closure(L, [a, b]), rows = sharedRows(L, a, b);
			if (rows && !rows.length) continue;
			const flat = flatOne || inSketch.size > 0;
			let why = '', G: Built | null = null;
			try { G = solidly({ dim: flat ? 2 : 3, features: F }, spec); const two = boxesMeet(G); if (two) why = `equal-priority overlap ${two[0].id} / ${two[1].id} - 1 cells`; } catch (e) { why = text(e); }
			if (!meeting(F, why)) continue;
			let lines: number[] = [];
			if (flatOne) lines = shared(F, a, b);
			else if (flat) {
				// z of the layers as the drawn stack has them
				const S = D.G.dim === 3 ? D.G.stack : undefined, two = plain && rows && S ? shared(F, a, b) : [];
				if (two.length) lines = rows!.flatMap((i) => (S!.layers[i] ? raised(two, S!.layers[i]!.z as [number, number], (u, v, z) => [u, v, z]) : []));
			} else lines = solidsShare(F, a, b, spec, h);
			out.push({ a, b, lines: Float64Array.from(lines) });
		}
	});
	return out;
}
/** the same for boxes and cylinders that stand along one axis */
function solidsShare(F: FeatureNodeLike[], a: string, b: string, spec: O, h: number): number[] {
	const of = (id: string) => { const G = solidly({ dim: 3, features: closure(F, [id]) }, spec); return G.dim === 3 ? G.solids : []; }, m = (value: number) => ({ value, unit: 'm' }), out: number[] = [];
	for (const p of of(a)) for (const q of of(b)) {
		const round = [p, q].filter((s): s is Exclude<Solid, Box> => s.type === 'cylinder'), k = round.length ? 'xyz'.indexOf(round[0]!.axis) : 2, [u, v] = [[1, 2], [0, 2], [0, 1]][k]!;
		if (round.some((s) => 'xyz'.indexOf(s.axis) !== k)) continue;
		const span = (s: Solid): [number, number] => (s.type === 'box' ? s[(['x', 'y', 'z'] as const)[k]!] : [s.base[k]!, s.base[k]! + s.height]), z: [number, number] = [Math.max(span(p)[0], span(q)[0]), Math.min(span(p)[1], span(q)[1])];
		if (!(z[1] - z[0] > 1e-9 * h)) continue;
		const flat = (s: Solid, id: string) => { if (s.type === 'cylinder') return { id, type: 'circle', settings: { radius: m(s.radius), center: [m(s.base[u!]!), m(s.base[v!]!)] } }; const X = s[(['x', 'y', 'z'] as const)[u!]!], Y = s[(['x', 'y', 'z'] as const)[v!]!]; return { id, type: 'rect', settings: { size: [m(X[1] - X[0]), m(Y[1] - Y[0])], center: [m((X[0] + X[1]) / 2), m((Y[0] + Y[1]) / 2)] } }; };
		try {
			const M = meshFromSpec({ params: {}, physics: [], geometry: { dim: 2, features: [flat(p, 'p'), flat(q, 'q'), { id: 'both', type: 'intersection', settings: { inputs: ['p', 'q'] } }] }, mesh: { size: { hmax: m(h) } } }, { order: 1 });
			out.push(...raised(outline(M), z, (x, y, w) => { const P = [0, 0, 0]; P[u!] = x; P[v!] = y; P[k] = w; return P; }));
		} catch { /* only touching: nothing is shared */ }
	}
	return out;
}

/** Mesh for the Geometry and Mesh views of a model that validates (`data` of `runnable(..., 'geometry')`). */
export function pictureMesh(data: O): { mesh: Mesh; picture: Picture } {
	const spec = activeData(data) as O, geo0 = spec.geometry as Geo;
	// shapes lie in each other: then also look for boxes that do, which would stop the mesher later
	const D0 = drawable(geo0, spec), D = D0.over.length ? drawable(geo0, spec, true) : D0;
	if (D.over.length) return together(D, geo0, spec);
	try { return oneMesh(D, data, spec); } catch (e) {
		if (!meeting(D.geo.features, text(e))) throw e;
		const B = drawable(geo0, spec, true);
		if (!B.over.length) throw e;
		return together(B, geo0, spec);
	}
}
/** a size for the picture from the extent of the shapes */
function sized(spec: O, geo: Geo, h: number): Mesh {
	const m = (value: number) => ({ value, unit: 'm' });
	// thin layers in a large model need a smaller smallest size before their sides can be drawn
	for (const [a, b] of [[1, 0], [1, 3e3], [1 / 3, 1e5]] as const) try {
		return meshFromSpec({ ...spec, geometry: geo, physics: [], mesh: { size: { hmax: m(h * a), ...(b ? { hmin: m(h / b) } : {}) } } }, { order: 1 });
	} catch (e) { if (a < 1) throw e; }
	throw new Error('the geometry cannot be drawn');
}
const sizeOf = (G: Built) => Math.hypot(...extent(G)) / (G.dim === 2 ? ACROSS_2D : ACROSS);
/** bodies that lie in each other, each with a mesh of its own; the smallest last, so that it is on top of a flat picture */
function together(D: Drawable, geo0: Geo, spec: O): { mesh: Mesh; picture: Picture } {
	const own = D.over.map((o) => { const G = solidly(o.geo, spec), E = extent(G); return { geo: o.geo, h: sizeOf(G), v: E.reduce((a, l) => a * l, 1) }; }).sort((a, b) => b.v - a.v), h = sizeOf(D.G);
	const mesh = joined([sized(spec, D.geo, h), ...own.map((o) => sized(spec, o.geo, Math.min(h, o.h)))]);
	// sketches of different layers may lie over each other
	return { mesh, picture: { auto: D.sketch ? 'sketches over each other' : 'bodies lie in each other', sketch: D.sketch, left: D.left, overlap: D.sketch ? [] : overlaps(D, geo0, spec, h) } };
}
function oneMesh({ geo, G, sketch, left }: Drawable, data: O, spec: O): { mesh: Mesh; picture: Picture } {
	const E = extent(G), size = ((spec.mesh as O | undefined)?.size ?? {}) as O;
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
			return { mesh: meshFromSpec(whole ? data : { ...spec, geometry: geo, physics: [], mesh: { size } }, { order: 1 }), picture: { auto: '', sketch, left, overlap: [] } };
		} catch (e) { auto = text(e); }
	}
	return { mesh: sized(spec, geo, sizeOf(G)), picture: { auto, sketch, left, overlap: [] } };
}
