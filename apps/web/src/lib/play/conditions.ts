// SPDX-License-Identifier: GPL-3.0-or-later
// The conditions of a model in plain words, read from the model itself: type, label and settings of every condition that
// is on, with the values its parameters have now. The description and the labels in the picture both come from here, so
// neither can say anything else than what is solved.
import { activeData, resolveQuantity, units, type ParamInfo } from '@amp/spec';
import type { Mesh } from '@amp/spec/types';
import { fmt, fmtEng } from '../gfx/ticks.ts';
import { unitLabel } from '../gfx/units.ts';

type P = ReadonlyMap<string, ParamInfo>;
interface Bc { id: string; type: string; label?: string; select: string[]; settings?: Record<string, unknown> }
interface Data { params?: Record<string, unknown>; geometry?: { axisym?: boolean }; physics?: Array<{ id: string; type: string; bcs?: Bc[] }>; materials?: Array<{ id: string; label?: string; ref?: string; override?: Record<string, unknown> }> }

export interface Condition {
	id: string;
	type: string;
	/** what it acts on: the label of the model file */
	where: string;
	/** one sentence with the present values */
	text: string;
	/** the same, short enough for the picture; '' = not worth a label there */
	short: string;
	select: string[];
	/** stays at the rim of the picture when its edge lies outside */
	far: boolean;
}

export const scopeFrom = (params: P) => new Map([...params].map(([k, v]) => [k, { si: v.si, dim: v.dim }]));
/** A setting as text: a parameter in its own unit, a temperature in degC, anything else with a prefix. */
export function quantityText(v: unknown, data: unknown, params: P): { si: number; text: string } | null {
	try {
		const r = resolveQuantity(v as never, scopeFrom(params) as never);
		if (r.na) return null;
		const def = typeof v === 'string' ? (data as Data).params?.[v.trim()] : undefined, own = def && typeof def === 'object' ? (def as { unit?: string }).unit : undefined;
		const dim = units.formatUnit(r.dim), unit = own ?? (dim === 'K' ? 'degC' : '');
		if (unit) { const u = units.parseUnit(unit); return { si: r.si, text: `${fmt((r.si - u.offset) / u.factor, 4)} ${unitLabel(unit)}`.trim() }; }
		const e = fmtEng(r.si, dim === 'kg*m^-1*s^-2' ? 'Pa' : dim, 4);
		return { si: r.si, text: `${e.num} ${unitLabel(e.unit)}`.trim() };
	} catch { return null; }
}

const OUT: Record<string, [number, number]> = { right: [1, 0], left: [-1, 0], top: [0, 1], bottom: [0, -1] };
type Words = Pick<Condition, 'text' | 'short'> & { far?: boolean };
function words(b: Bc, physics: string, q: (v: unknown) => { si: number; text: string } | null): Words {
	const s = b.settings ?? {}, na = 'N/A';
	switch (b.type) {
		case 'temperature': { const T = q(s.T)?.text ?? na; return { text: `held at ${T}`, short: /heater$/.test(b.label ?? '') ? `heater ${T}` : T }; }
		case 'convection': {
			const h = q(s.h), T = q(s.T_ext)?.text ?? na;
			if (h && h.si === 0) return { text: `air at ${T}, but with h = 0 no heat passes: the same as insulated`, short: 'insulated (h = 0)' };
			return { text: `in contact with air at ${T}, heat transfer coefficient h = ${h?.text ?? na}; it gives off heat where it is warmer than the air`, short: `air ${T}, h ${h?.text ?? na}` };
		}
		case 'insulation': return { text: 'insulated, no heat passes', short: 'insulated' };
		case 'roller': return { text: 'line of symmetry: points slide along it, none crosses it', short: '' };
		case 'free': return { text: 'free, nothing presses on it', short: '' };
		case 'boundary-load': {
			const t = Array.isArray(s.traction) ? s.traction.map(q) : [], n = OUT[/\.(\w+)(?:#.*)?$/.exec(b.select[0] ?? '')?.[1] ?? ''];
			const k = t.findIndex((x) => x && x.si !== 0);
			if (k < 0) return { text: 'free, no load', short: '' };
			const v = t[k]!, out = n ? v.si * (n[k as 0 | 1] ?? 0) : 0, size = v.text.replace(/^-/, '');
			return out > 0 ? { text: `pulled outwards with ${size}`, short: `pull ${size}`, far: true } : out < 0 ? { text: `pushed inwards with ${size}`, short: `push ${size}`, far: true } : { text: `loaded with ${v.text}`, short: v.text, far: true };
		}
		case 'coil-current': {
			const I = q(s.current), n = typeof s.turns === 'number' ? s.turns : null, size = I?.text.replace(/^-/, '') ?? na;
			if (I && I.si === 0) return { text: 'carries no current', short: 'no current' };
			return { text: `carries ${size}${n !== null && n !== 1 ? ` in each of ${n} turns` : ''}${I && I.si < 0 ? ', the other way round' : ''}`, short: `${size}${I && I.si < 0 ? ', reversed' : ''}` };
		}
		case 'magnetic-insulation': return { text: 'no field line crosses it; it stands for the far surroundings and is put far enough away', short: '' };
		case 'pec': if (physics === 'em-modes') return { text: 'metal, put far enough away not to matter; the solved window needs an end', short: '' };
			return { text: 'perfect conductor: the electric field along it is zero, and nothing is lost', short: 'metal' };
		case 'sound-hard': return { text: 'rigid, the air cannot move through it', short: 'rigid' };
		default: return { text: b.type, short: b.type };
	}
}

/** Conditions that are on, in the order of the model file. */
export function conditionsOf(data: unknown, params: P): Condition[] {
	const d = activeData(data) as Data, q = (v: unknown) => quantityText(v, data, params);
	return (d.physics ?? []).flatMap((p) => (p.bcs ?? []).map((b) => ({ id: b.id, type: b.type, where: b.label ?? b.id, select: b.select, far: false, ...words(b, p.type, q) })));
}

const PROP: Record<string, string> = { k: 'thermal conductivity', E: "Young's modulus", nu: "Poisson's ratio", n: 'refractive index', eps_r: 'relative permittivity', mu_r: 'relative permeability', tan_delta: 'loss tangent', c: 'speed of sound', rho: 'density' };
/** Materials with the values written in the model file. */
export function materialsOf(data: unknown, params: P): Array<{ name: string; text: string }> {
	return ((data as Data).materials ?? []).map((m) => ({
		name: m.label ?? m.ref?.replace(/^materials\//, '') ?? m.id,
		text: Object.entries(m.override ?? {}).map(([k, v]) => `${PROP[k] ?? k} ${quantityText(v, data, params)?.text ?? 'N/A'}`).join(', ')
	}));
}

/** Boundary ids of the mesh that a condition acts on; for a body, its outline. */
export function outlineOf(mesh: Mesh, select: readonly string[]): string[] {
	return mesh.entities.boundaries.filter((b) => select.some((x) => {
		const own = (y: string) => y === x || y.startsWith(`${x}#`) || (x.startsWith('dom:') && y.startsWith(`bnd:${x.slice(4)}.`));
		return own(b.id) || !!b.parent?.some(own);
	})).map((b) => b.id);
}

/** Label of a condition in the picture: a point on the edge and the side it stands on. */
export interface EdgeTag { id: string; x: number; y: number; side: 'l' | 'r' | 't' | 'b'; text: string; tip: string; far: boolean }
/** One label per condition and straight side it covers, 28 % along the side (its middle is kept free for a handle). */
export function edgeTags(mesh: Mesh, list: readonly Condition[]): EdgeTag[] {
	if (mesh.dim !== 2) return [];
	const N = mesh.nodes, f = mesh.facets, k = f.type === 'line3' ? 3 : 2, out: EdgeTag[] = [];
	let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
	for (let i = 0; i < N.length; i += 2) { x0 = Math.min(x0, N[i]!); x1 = Math.max(x1, N[i]!); y0 = Math.min(y0, N[i + 1]!); y1 = Math.max(y1, N[i + 1]!); }
	const box = new Map<number, [number, number, number, number]>();
	for (let i = 0; i < f.boundary.length; i++) {
		const b = f.boundary[i]!, q = box.get(b) ?? [Infinity, Infinity, -Infinity, -Infinity];
		for (let j = 0; j < k; j++) { const v = f.conn[k * i + j]!, x = N[2 * v]!, y = N[2 * v + 1]!; q[0] = Math.min(q[0], x); q[1] = Math.min(q[1], y); q[2] = Math.max(q[2], x); q[3] = Math.max(q[3], y); }
		box.set(b, q);
	}
	const at = new Map(mesh.entities.boundaries.map((b, i) => [b.id, i]));
	for (const c of list) {
		if (!c.short) continue;
		const tip = `${c.where}: ${c.text}`, body = c.select.every((s) => s.startsWith('dom:'));
		const boxes = outlineOf(mesh, c.select).map((id) => box.get(at.get(id)!)).filter((b): b is [number, number, number, number] => !!b);
		if (!boxes.length) continue;
		if (body) { const X = Math.max(...boxes.map((b) => b[2])), Y = Math.max(...boxes.map((b) => b[3])), Y0 = Math.min(...boxes.map((b) => b[1])); out.push({ id: `body:${c.id}`, x: X, y: (Y + Y0) / 2, side: 'r', text: c.short, tip, far: false }); continue; }
		// the longest piece on each side of the model
		const best = new Map<string, [number, number, number, number]>(), tol = 1e-9 * Math.max(x1 - x0, y1 - y0);
		for (const b of boxes) {
			const w = b[2] - b[0], h = b[3] - b[1];
			const side = w <= tol ? (b[0] - x0 <= tol && x1 - x0 > tol ? 'l' : 'r') : h <= tol ? (b[1] - y0 <= tol ? 'b' : 't') : 't';
			const o = best.get(side);
			if (!o || w + h > o[2] - o[0] + o[3] - o[1]) best.set(side, b);
		}
		for (const [side, b] of best) out.push({ id: c.id, side: side as EdgeTag['side'], x: b[0] + (side === 'l' || side === 'r' ? 0 : 0.28) * (b[2] - b[0]), y: b[1] + (side === 'l' || side === 'r' ? 0.72 : 1) * (b[3] - b[1]), text: c.short, tip, far: c.far });
	}
	return out;
}
