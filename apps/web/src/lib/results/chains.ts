// SPDX-License-Identifier: GPL-3.0-or-later
// Chains of result datasets as the tree and the shortcuts see them (DevLog-087): what a dataset is, which datasets fit
// on it, the box around its body (for default lines, planes and offsets), and which setups of a model go together with
// an array, a revolution or a mirror. The values themselves come from the adapter in the post worker.
import { resolveQuantity, type ScopeValue } from '@amp/spec';
import type { Mesh } from '@amp/spec/types';
import { resolveEntityIds } from '@amp/geom';
import { cellPeriods, turnedCopies, turnZ, type CellPeriod } from '@amp/post/array';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? (x.filter(isObj) as O[]) : []);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');

export const datasetsIn = (data: unknown): O[] => arr(isObj(data) && isObj(data.results) ? data.results.datasets : undefined);
export const DATASET_LABEL: Record<string, string> = {
	solution: 'Solution', cutpoint: 'Cut Point', cutline: 'Cut Line', edge: 'Edge', cutplane: 'Cut Plane', revolve: 'Revolution', mirror: 'Mirror', array: 'Array', join: 'Join'
};

export interface ChainShape {
	kind: 'domain' | 'line' | 'points' | 'plane' | null;
	/** number of coordinates of the picture: 2 for a plane, else those of the points */
	dim: number;
	/** number of coordinates of a point on it */
	embed: number;
	/** a section (r, z) */
	axisym: boolean;
	arrayed: boolean;
	revolved: boolean;
	/** a solution or a join of solutions: domains and boundaries can be selected on it */
	entities: boolean;
}

/** What a dataset is, by its chain down to the solution. */
export function datasetShape(data: unknown, id: string | undefined, depth = 0): ChainShape {
	const d = datasetsIn(data).find((x) => x.id === id), g = isObj(data) && isObj(data.geometry) ? data.geometry : {}, gd = Number(g.dim ?? 2) || 2;
	const none: ChainShape = { kind: null, dim: gd, embed: gd, axisym: false, arrayed: false, revolved: false, entities: false };
	if (!d || depth > 32) return none;
	if (d.type === 'solution') return { ...none, kind: 'domain', axisym: !!g.axisym, entities: true };
	const src = datasetShape(data, str(d.type === 'join' ? d.a : d.data), depth + 1), cut = { ...src, entities: false };
	switch (d.type) {
		case 'join': return src;
		case 'cutline': case 'edge': return { ...cut, kind: 'line' };
		case 'cutpoint': return { ...cut, kind: 'points' };
		case 'cutplane': return { ...cut, kind: 'plane', dim: 2 };
		case 'revolve': return { ...cut, kind: 'domain', dim: 3, embed: 3, axisym: false, revolved: true };
		case 'mirror': return cut;
		case 'array': return { ...cut, arrayed: true };
		default: return none;
	}
}

/** Why a dataset of this type cannot be put on a dataset of this shape ('' = it can). */
export function misfit(type: string, s: ChainShape, sourceType: string): string {
	const body = s.kind === 'domain' && s.dim >= 2;
	switch (type) {
		case 'cutpoint': return s.kind === 'domain' || s.kind === 'plane' ? '' : 'needs a body or a cut plane';
		case 'cutline': return body || s.kind === 'plane' ? '' : 'needs a 2D or 3D body, or a cut plane';
		case 'edge': return s.entities && s.dim === 2 ? '' : 'needs a 2D solution';
		case 'cutplane': return body && s.dim === 3 ? '' : 'needs a 3D body';
		case 'revolve': return s.kind === 'domain' && s.axisym ? '' : 'needs an axisymmetric section';
		case 'mirror': return body ? '' : 'needs a 2D or 3D body';
		case 'array': return s.arrayed ? 'already repeated: give that array a second direction' : !body || sourceType === 'join' ? 'needs a 2D or 3D body' : '';
	}
	return '';
}

/** The datasets from this one down to the solution. */
export function chainTo(data: unknown, id: unknown): O[] {
	const all = datasetsIn(data), out: O[] = [];
	for (let d = all.find((x) => x.id === id); d && !out.includes(d); d = all.find((x) => x.id === (d!.type === 'join' ? d!.a : d!.data))) out.push(d);
	return out;
}
/** "Cut Plane cpl1, on Revolution rev1, on Solution sol" */
export const chainText = (data: unknown, id: unknown): string => chainTo(data, id).map((d) => `${DATASET_LABEL[str(d.type)] ?? str(d.type)} ${str(d.id)}`).join(', on ');

export type Scope = ReadonlyMap<string, ScopeValue>;
const NONE: Scope = new Map();
export function siVec(v: unknown, scope: Scope = NONE): number[] | null {
	try {
		const one = (q: unknown) => { const r = resolveQuantity(q as never, scope); return r.na ? NaN : r.si; };
		const w = Array.isArray(v) ? v.map(one) : isObj(v) && Array.isArray(v.value) ? (v.value as number[]).map((x) => one({ value: x, unit: v.unit })) : null;
		return w && w.length && w.every(Number.isFinite) ? w : null;
	} catch { return null; }
}

export interface Box { lo: number[]; hi: number[] }
const corners = (b: Box): number[][] => b.lo.reduce<number[][]>((L, _, k) => L.flatMap((p) => [[...p, b.lo[k]!], [...p, b.hi[k]!]]), [[]]);
const around = (P: number[][]): Box => ({ lo: P[0]!.map((_, k) => Math.min(...P.map((p) => p[k]!))), hi: P[0]!.map((_, k) => Math.max(...P.map((p) => p[k]!))) });
const memo = new WeakMap<Mesh, { data: unknown; p: number[][] }>();
/** Translations of the periodic faces of the model. */
export function periodSteps(data: unknown, mesh: Mesh): number[][] {
	let m = memo.get(mesh);
	if (!m || m.data !== data) { let p: number[][] = []; try { p = cellPeriods(data, mesh).map((x) => Array.from(x.d)); } catch { /* the model does not say */ } memo.set(mesh, (m = { data, p })); }
	return m.p;
}

/** Turn from side to side when the model is one sector of a ring. */
function sectorOf(data: unknown, mesh: Mesh): CellPeriod['turn'] { try { return cellPeriods(data, mesh).find((p) => p.turn)?.turn; } catch { return undefined; } }

/** Box around the body of a chain, m (a cut keeps the box of the body it goes through). null: not known. */
export function bodyBox(data: unknown, id: unknown, mesh: Mesh | null | undefined, scope: Scope = NONE): Box | null {
	if (!mesh) return null;
	const d = mesh.dim, N = mesh.nodes, lo = Array<number>(d).fill(Infinity), hi = Array<number>(d).fill(-Infinity);
	for (let i = 0; i < N.length; i++) { const k = i % d; lo[k] = Math.min(lo[k]!, N[i]!); hi[k] = Math.max(hi[k]!, N[i]!); }
	let b: Box = { lo, hi };
	if (!Number.isFinite(lo[0]!)) return null;
	for (const x of chainTo(data, id).reverse()) {
		if (x.type === 'revolve') b = { lo: [-b.hi[0]!, -b.hi[0]!, b.lo[1]!], hi: [b.hi[0]!, b.hi[0]!, b.hi[1]!] };
		else if (x.type === 'mirror') for (const p of arr(x.planes)) {
			const n = siVec(p.normal, scope), at = p.point === undefined ? b.lo.map(() => 0) : siVec(p.point, scope), l = n ? Math.hypot(...n) : 0;
			if (!n || !at || !(l > 0) || n.length !== b.lo.length) continue;
			const P = corners(b);
			b = around([...P, ...P.map((q) => { const s = q.reduce((t, v, k) => t + ((v - at[k]!) * n[k]!) / l, 0); return q.map((v, k) => v - (2 * s * n[k]!) / l); })]);
		} else if (x.type === 'array') {
			const T = Array.isArray(x.offsets) ? undefined : sectorOf(data, mesh);
			if (T) {
				const n = Math.min(T.sectors, Math.max(1, Math.round(Number((Array.isArray(x.copies) ? x.copies : [1])[0])))), P = corners(b);
				b = around(turnedCopies(n, T, { re: 1, im: 0 }, [T.centre[0]!, T.centre[1]!, 0]).flatMap(({ rot }) => P.map((q) => { const v = turnZ(q.map((y, a) => (a < 2 ? y - T.centre[a]! : y)), rot); return v.map((y, a) => (a < 2 ? y + T.centre[a]! : y)); })));
				continue;
			}
			const D = Array.isArray(x.offsets) ? x.offsets.map((o) => siVec(o, scope)) : periodSteps(data, mesh), C = Array.isArray(x.copies) ? x.copies.map(Number) : [];
			D.forEach((o, i) => {
				const n = C[i] ?? 1;
				if (!o || !(n > 1) || o.length !== b.lo.length) return;
				// the solved cell stands in the middle
				const from = -Math.floor((n - 1) / 2), P = corners(b);
				b = around([from, from + n - 1].flatMap((k) => P.map((q) => q.map((v, a) => v + k * o[a]!))));
			});
		}
	}
	return b;
}

/** The physics that a study solves (of a sweep: those of the study it repeats; without a study: those of the first one). */
export const physicsOf = (data: unknown, study: string | null | undefined): O[] => {
	const all = isObj(data) ? arr(data.studies) : [], st = all.find((x) => x.id === study) ?? all[0], own = all.find((x) => x.id === (isObj(st?.settings) ? st.settings.study : undefined)) ?? st;
	const ids = Array.isArray(own?.physics) ? own.physics.map(String) : [];
	return (isObj(data) ? arr(data.physics) : []).filter((p) => ids.includes(str(p.id)));
};
/** Whether the solved physics repeats from cell to cell (before a solve: any physics of the model). */
export const isPeriodic = (data: unknown, study: string | null | undefined): boolean => (study ? physicsOf(data, study) : isObj(data) ? arr(data.physics) : []).some((p) => arr(p.bcs).some((b) => b.type === 'periodic'));
/** Sides of the solved body on which every physics of the study says "plane of symmetry": the normals, a point on them, and the sign of the motion. */
export function symmetryPlanes(data: unknown, mesh: Mesh | null | undefined, study?: string | null): Array<{ axis: number; at: number; sign: 1 | -1 }> {
	if (!mesh || mesh.dim < 2) return [];
	const phys = physicsOf(data, study), d = mesh.dim, b = bodyBox(null, null, mesh), out: Array<{ axis: number; at: number; sign: 1 | -1 }> = [];
	if (!phys.length || !b) return out;
	const size = Math.max(...b.hi.map((h, k) => h - b.lo[k]!)), t = mesh.facets.type, npf = t === 'line2' ? 2 : t === 'line3' || t === 'tri3' ? 3 : t === 'quad4' ? 4 : 6, F = mesh.facets.conn, nf = F.length / npf;
	const sets = phys.map((p) => ({ type: str(p.type), bcs: arr(p.bcs).map((c) => ({ type: str(c.type), held: isObj(c.settings) ? c.settings : {}, on: new Set(resolveEntityIds(mesh.entities, 'boundaries', Array.isArray(c.select) ? c.select.map(String) : []).indices) })) }));
	// a section (r, z) can only be mirrored along z
	for (let axis = mesh.axisym ? 1 : 0; axis < d; axis++) for (const at of [b.lo[axis]!, b.hi[axis]!]) {
		if (out.some((o) => o.axis === axis)) continue;
		const side = new Set<number>();
		for (let f = 0; f < nf; f++) { let flat = true; for (let a = 0; a < npf && flat; a++) flat = Math.abs(mesh.nodes[d * F[npf * f + a]! + axis]! - at) < 1e-9 * size; if (flat) side.add(mesh.facets.boundary[f]!); }
		if (!side.size) continue;
		const all = [...side];
		let named = false;
		const ok = sets.every((p) => {
			const mark = p.bcs.filter((c) => c.type === 'roller' || c.type === 'pmc'), other = p.bcs.filter((c) => !mark.includes(c) && all.some((q) => c.on.has(q)));
			const whole = all.every((q) => mark.some((c) => c.on.has(q)));
			if (whole) named = true;
			// a scalar physics that says nothing about this side has no flux through it
			return !other.length && (whole || (['heat', 'moisture', 'electrostatics', 'currents'].includes(p.type) && !mark.some((c) => all.some((q) => c.on.has(q)))));
		});
		if (ok && named) { out.push({ axis, at, sign: 1 }); continue; }
		// a solid alone, held along the side and free across it, is the half of an antisymmetric motion
		const p = sets[0]!, along = ['ux', 'uy', 'uz'].slice(0, d).filter((_, k) => k !== axis);
		const odd = (c: (typeof p.bcs)[number]) => c.type === 'displacement' && Object.keys(c.held).length === along.length && along.every((k) => /^0(\.0*)?(\s|$)/.test(String((isObj(c.held[k]) ? c.held[k].value : c.held[k]) ?? '')));
		if (sets.length === 1 && p.type === 'elastic' && !mesh.axisym && all.every((q) => p.bcs.some((c) => odd(c) && c.on.has(q))) && !p.bcs.some((c) => !odd(c) && all.some((q) => c.on.has(q)))) out.push({ axis, at, sign: -1 });
	}
	return out;
}
