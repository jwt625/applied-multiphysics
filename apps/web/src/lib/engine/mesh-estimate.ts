// SPDX-License-Identifier: GPL-3.0-or-later
// About how many elements the mesh of a model will have, from its sizes and the extent of the shapes, before it is built.
// A length typed in um in place of mm, or a parameter that is changed, can ask for a mesh that fills the memory: the picture
// then takes a size of its own, and Compute asks first. Only the order of magnitude counts: a shape is taken as the box
// around it, and what is refined has a ring of finer elements around it.
import { resolveParams } from '@amp/spec';
import { geometryFromSpec, makeResolver, type FeatureNodeLike } from '@amp/geom/spec';
import { closure } from './overlap.ts';

type O = Record<string, unknown>;
type Geo = { dim: number; axisym?: boolean; features: FeatureNodeLike[] };
export type Built = ReturnType<typeof geometryFromSpec>;
/** Above this number the mesh is not built before the visitor says so; no model of the library comes near it. */
export const MANY = 3e6;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
/** triangles on an area for edges of this length, and elements across the ring around a fine line */
const TRI = 2.6, RING = 12;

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

/** `geo`, `G0`: what is meshed, when it is built already. 0 = not known. */
export function meshEstimate(spec: O, geo = spec.geometry as Geo, G0?: Built): number {
	const mesh = (isObj(spec.mesh) ? spec.mesh : {}) as { size?: O; refine?: Array<{ select?: string[]; h?: unknown; enabled?: unknown }> };
	if (!geo?.features?.length || mesh.size?.hmax === undefined) return 0;
	const R = makeResolver(resolveParams((spec.params ?? {}) as never).scope), q = (v: unknown, or: number) => { try { const x = R.q(v as never); return x > 0 ? x : or; } catch { return or; } };
	const h = q(mesh.size.hmax, 0);
	if (!h) return 0;
	const G = G0 ?? geometryFromSpec(geo, R), E = extent(G), fine = (mesh.refine ?? []).filter((r) => r.enabled !== false && Array.isArray(r.select)).map((r) => ({ select: r.select!, h: q(r.h, h) })).filter((r) => r.h < h);
	if (G.dim === 3 && !G.stack && !G.revolve && G.solids.every((s) => s.type === 'box')) {
		const hz = q(mesh.size.hmaxZ, h);
		return E.reduce((a, l, k) => a * Math.ceil(l / (k === 2 ? hz : h)), 1);
	}
	/** box around the sketch that a name belongs to */
	const size = new Map<string, number[] | null>();
	const around = (name: string): number[] | null => {
		const id = name.replace(/^\w+:/, '').split(/[.#]/)[0]!;
		if (!size.has(id)) { let e: number[] | null = null; if (geo.features.some((f) => f.id === id)) try { e = extent(geometryFromSpec({ dim: 2, features: closure(geo.features, [id]) }, R)); } catch { /* no sketch by itself */ } size.set(id, e); }
		return size.get(id)!;
	};
	// the plane that is meshed: of a turned body its half section, of a cylinder its circle
	const c = G.dim === 3 && !G.stack && !G.revolve ? G.solids[0]! : null, rod = c && c.type !== 'box' ? c : null;
	const flat = rod ? [2 * rod.radius, 2 * rod.radius] : G.dim === 3 && G.revolve ? [E[0]! / 2, E[2]!] : E.slice(0, 2);
	let n = (TRI * flat[0]! * flat[1]!) / h ** 2;
	for (const f of fine) for (const name of f.select) {
		if (name.startsWith('pnt:')) continue;
		const e = around(name) ?? (name.startsWith('dom:') ? null : flat);
		if (!e) continue;
		const w = e.map((x, k) => Math.min(x, flat[k]!));
		n += name.startsWith('dom:') ? (TRI * w[0]! * w[1]!) / f.h ** 2 : (RING * Math.max(w[0]!, w[1]!)) / f.h;
	}
	if (G.dim === 2) return n;
	const cells = G.stack ? G.stack.layers.reduce((a, l) => a + (l.gap ? 0 : (l.nz ?? Math.ceil((l.z[1] - l.z[0]) / (l.dz ?? h)))), 0) : G.revolve ? Math.max(3, G.revolve.sectors ?? 0, Math.ceil((G.revolve.angle * E[0]!) / 2 / h)) : Math.ceil((rod?.height ?? 0) / h);
	return 3 * n * cells;
}
/** what is said of a mesh that is not built at once; '' = it is */
export const tooMany = (n: number): string => (n > MANY ? `the mesh size of the model gives about ${n < 1e9 ? `${Math.round(n / 1e6)} million` : `1e${Math.round(Math.log10(n))}`} elements` : '');
