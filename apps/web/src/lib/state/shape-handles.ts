// SPDX-License-Identifier: GPL-3.0-or-later
// Handles on a drawn shape: which numbers of the model a handle moves, and the patch that brings it to a place.
//   a plain number is changed itself, in its own unit; a parameter alone ("w") is changed in the parameters, so every
//   shape that reads it follows; a formula has no single number to change: the handle is grey in that direction and says so.
import { classifyString, resolveParams, units } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { clone, isObj, type O } from './edit-base.ts';
import { flatShapes, lengthOf, type Flat, type Scope, type Unit } from './draw.ts';
import { getAt } from './diff.ts';
import { isPlain } from './formula.ts';
import { paramPatchSI } from './params.ts';

/** one number of the model: where it stands, and its component */
interface Slot { at: string; i: number | null; name: string }
type Kind = { kind: 'plain' } | { kind: 'param'; name: string } | { kind: 'fixed'; why: string };
export interface ShapeHandle {
	id: string; x: number; y: number; tip: string;
	/** it cannot be moved: why */ off?: string;
	/** it moves along this axis only */ axis?: 'x' | 'y' | 'xy' | 'radial';
	cx?: number; cy?: number; ring?: number;
}
const point = (p: string, i: number): [Slot, Slot] => [{ at: `${p}/settings/points/${i}`, i: 0, name: 'x' }, { at: `${p}/settings/points/${i}`, i: 1, name: 'y' }];
const vec = (p: string, key: string, n: [string, string]): [Slot, Slot] => [{ at: `${p}/settings/${key}`, i: 0, name: n[0] }, { at: `${p}/settings/${key}`, i: 1, name: n[1] }];
const read = (data: unknown, s: Slot): unknown => { const v = getAt(data, s.at); if (s.i === null) return v; return Array.isArray(v) ? v[s.i] : isObj(v) && Array.isArray(v.value) ? { value: v.value[s.i], unit: v.unit } : undefined; };

export function kindOf(data: unknown, s: Slot): Kind {
	const v = read(data, s), t = typeof v === 'string' ? v.trim() : '', params = (isObj(data) && isObj(data.params) ? data.params : {}) as O;
	if (/^[A-Za-z_]\w*$/.test(t) && Object.hasOwn(params, t)) {
		const d = params[t], p = isObj(d) ? d.value : d;
		return typeof p === 'number' || (typeof p === 'string' && classifyString(p).kind === 'literal') ? { kind: 'param', name: t } : { kind: 'fixed', why: `${s.name} is ${t}, itself a formula` };
	}
	if (v !== undefined && isPlain(v) && !/[-+*/^(]/.test(t.replace(/^[-+]/, '').replace(/[eE][-+]/g, ''))) return { kind: 'plain' };
	return { kind: 'fixed', why: `${s.name} follows ${t || 'a formula'}` };
}
function write(data: unknown, s: Slot, si: number, u: Unit): JsonPatchOp {
	const v = getAt(data, s.at), n = (x: number) => Number(x.toPrecision(9)), inUnit = (unit: string) => { try { return n(si / units.parseUnit(unit).factor); } catch { return n(si); } };
	if (isObj(v) && Array.isArray(v.value)) return { op: 'replace', path: `${s.at}/value/${s.i}`, value: inUnit(String(v.unit)) };
	const own = s.i === null ? v : (v as unknown[])[s.i], path = s.i === null ? s.at : `${s.at}/${s.i}`;
	if (isObj(own) && typeof own.unit === 'string') return { op: 'replace', path: `${path}/value`, value: inUnit(own.unit) };
	const c = typeof own === 'string' ? classifyString(own) : null, unit = c?.kind === 'literal' && c.unit !== '1' && c.value !== 0 ? c.unit : u.unit;
	return { op: 'replace', path, value: `${inUnit(unit)} ${unit}` };
}

interface Way { slots: Slot[]; axis: 'x' | 'y' | 'r' }
/** what a handle moves: for each direction the numbers, the first one that can be changed alone is enough */
function ways(data: unknown, f: Flat, id: string): { x: Way | null; y: Way | null; why: string[]; tip: string; both?: { size: Slot; mid: Slot } } | null {
	const one = (slots: Slot[], axis: Way['axis'], why: string[]): Way | null => { const k = slots.map((s) => kindOf(data, s)), free = slots.filter((_, i) => k[i]!.kind !== 'fixed'); if (free.length) return { slots: free, axis }; for (const x of k) if (x.kind === 'fixed') why.push(x.why); return null; };
	const pair = (s: [Slot, Slot], what: string) => { const why: string[] = [], x = one([s[0]], 'x', why); let y = one([s[1]], 'y', why); const a = x && kindOf(data, x.slots[0]!), b = y && kindOf(data, y.slots[0]!); if (a?.kind === 'param' && b?.kind === 'param' && a.name === b.name) { y = null; why.push(`y is ${a.name} too`); } return { x, y, why, tip: said(what, [x, y]) }; };
	const said = (what: string, w: Array<Way | null>) => { const p = [...new Set(w.flatMap((q) => (q ? q.slots.slice(0, 1) : [])).map((s) => kindOf(data, s)).flatMap((k) => (k.kind === 'param' ? [k.name] : [])))]; return p.length ? `${what}: changes ${p.join(' and ')}` : what; };
	const m = /^v(\d+)$/.exec(id);
	if (m) return pair(point(f.pointer, Number(m[1])), `point ${m[1]}`);
	if (id === 'step') return pair(vec(f.pointer, 'step', ['step along x', 'step along y']), 'step to the second copy');
	if (id === 'mid') return pair(vec(f.pointer, 'center', ['x', 'y']), 'middle');
	const side = /^(left|right|top|bottom)$/.exec(id)?.[1];
	if (side) {
		const k = side === 'left' || side === 'right' ? 0 : 1, size = vec(f.pointer, 'size', ['width', 'height'])[k]!, mid = vec(f.pointer, 'center', ['x', 'y'])[k]!, why: string[] = [], w = one([size], k ? 'y' : 'x', why);
		const both = kindOf(data, size).kind === 'plain' && kindOf(data, mid).kind === 'plain' ? { size, mid } : undefined;
		return { x: k ? null : w, y: k ? w : null, why, tip: `${said(k ? 'height' : 'width', [w])}${w && !both ? ', about the middle' : ''}`, ...(both ? { both } : {}) };
	}
	const r = id === 'rx' || id === 'ry' ? vec(f.pointer, 'semiAxes', ['first half axis', 'second half axis'])[id === 'rx' ? 0 : 1]! : id === 'r' ? { at: `${f.pointer}/settings/radius`, i: null, name: 'radius' } : null;
	if (!r) return null;
	const why: string[] = [], w = one([r], 'r', why);
	return { x: w, y: null, why, tip: said(r.name, [w]) };
}
function places(f: Flat): Array<{ id: string; x: number; y: number }> {
	if (f.type === 'polygon' || f.type === 'polyline') return f.pts.map((p, i) => ({ id: `v${i}`, x: p.x, y: p.y }));
	if (f.type === 'array') return [{ id: 'step', ...f.step!.to }];
	const mid = f.pts[f.type === 'rect' ? 8 : 0]!, out = [{ id: 'mid', x: mid.x, y: mid.y }];
	if (f.type === 'rect') return [...out, ...(['bottom', 'right', 'top', 'left'] as const).map((id, i) => ({ id, x: f.pts[4 + i]!.x, y: f.pts[4 + i]!.y }))];
	const c = f.round!, on = (t: number) => ({ x: c.x + c.rx * Math.cos(t) * Math.cos(c.rot) - c.ry * Math.sin(t) * Math.sin(c.rot), y: c.y + c.rx * Math.cos(t) * Math.sin(c.rot) + c.ry * Math.sin(t) * Math.cos(c.rot) });
	if (f.type === 'ellipse') return [...out, { id: 'rx', ...on(0) }, { id: 'ry', ...on(Math.PI / 2) }];
	return [...out, { id: 'r', ...on(f.type === 'arc' ? (c.from + c.to) / 2 : 0) }];
}

/** The handles of a shape; more than `most` points would cover the picture. */
export function shapeHandles(data: unknown, f: Flat, most = 200): ShapeHandle[] {
	const all = places(f);
	if (all.length > most) return [];
	return all.flatMap((p): ShapeHandle[] => {
		const w = ways(data, f, p.id);
		if (!w) return [];
		const c = f.round;
		if (!w.x && !w.y) return [{ ...p, tip: `${w.tip}\nnot to be moved here: ${w.why.join(', ')}`, off: w.why.join(', ') }];
		const only = w.why.length ? `\nonly along ${w.x ? 'x' : 'y'}: ${w.why.join(', ')}` : '';
		return [{ ...p, tip: `${w.tip}${only}`, axis: w.x?.axis === 'r' ? 'radial' : w.x && w.y ? 'xy' : w.x ? 'x' : 'y', ...(w.x?.axis === 'r' && c ? { cx: c.x, cy: c.y, ring: Math.hypot(p.x - c.x, p.y - c.y) } : {}) }];
	});
}

const patched = (data: unknown, ops: readonly JsonPatchOp[]): unknown => {
	const d = clone(data) as O;
	for (const op of ops) { const keys = op.path.slice(1).split('/'), last = keys.pop()!; let at: any = d; for (const k of keys) at = at[k]; at[last] = (op as { value: unknown }).value; }
	return d;
};
/** The patch that brings a handle to x, y as far as its numbers allow; [] = it cannot be moved, or it is there. */
export function dragPatch(data: unknown, scope: Scope, pointer: string, id: string, x: number, y: number, u: Unit): JsonPatchOp[] {
	const shape = (d: unknown): Flat | undefined => { try { return flatShapes(d, d === data ? scope : resolveParams((d as { params?: never }).params ?? ({} as never)).scope).find((s) => s.pointer === pointer); } catch { return undefined; } };
	const f = shape(data), w = f && ways(data, f, id);
	if (!f || !w || (!w.x && !w.y)) return [];
	const least = 1e-9 * Math.max(1e-30, ...f.segs.map(Math.abs));
	if (w.both) {
		// the other side stays where it is
		const k = id === 'left' || id === 'right' ? 0 : 1, to = k ? y : x, o = f.pts[4 + ['top', 'left', 'bottom', 'right'].indexOf(id)]!, far = k ? o.y : o.x, up = id === 'right' || id === 'top' ? 1 : -1, size = up * (to - far);
		return size > least ? [write(data, w.both.size, size, u), write(data, w.both.mid, (to + far) / 2, u)] : [];
	}
	let ops: JsonPatchOp[] = [];
	for (const [way, to] of [[w.x, x], [w.y, y]] as const) {
		if (!way) continue;
		const s = way.slots[0]!, k = kindOf(data, s), now = lengthOf(read(data, s), scope);
		if (typeof now !== 'number') continue;
		/** how far the handle is from where it is wanted, for a value of the number */
		const off = (d: unknown): number => {
			const g = shape(d), p = g && places(g).find((q) => q.id === id);
			if (!g || !p) return NaN;
			if (way.axis === 'r') { const c = g.round!; return id === 'r' ? c.rx - Math.hypot(x - c.x, y - c.y) : (id === 'rx' ? c.rx : c.ry) - ((x - c.x) * (p.x - c.x) + (y - c.y) * (p.y - c.y)) / Math.hypot(p.x - c.x, p.y - c.y); }
			return (way.axis === 'x' ? p.x : p.y) - to;
		};
		const set = (v: number): JsonPatchOp[] => (k.kind === 'param' ? paramPatchSI((data as { params?: Record<string, unknown> }).params, k.name, v, units.parseUnit('m').dim) as JsonPatchOp[] : [write(data, s, v, u)]);
		// the place depends on the number in a straight line for a plain one; a parameter can also stand in the middle or in
		// other shapes, so the place is found by trying
		const span = Math.max(Math.abs(now), Math.abs(off(data)), least) , size = way.axis === 'r' || /^(left|right|top|bottom)$/.test(id);
		let a = now, fa = off(data), b = now + 0.1 * span, fb = off(patched(data, set(b)));
		for (let i = 0; i < 12 && Number.isFinite(fb) && Math.abs(fb) > 1e-7 * span && fb !== fa; i++) { let c = b - (fb * (b - a)) / (fb - fa); if (size && c <= 0) c = b / 4; [a, fa] = [b, fb]; b = c; fb = off(patched(data, set(b))); }
		if (!Number.isFinite(b) || Math.abs(fb) > 1e-3 * span || (size && b <= least)) continue;
		ops = [...ops, ...set(b)];
	}
	return ops.filter((o) => JSON.stringify(getAt(data, o.path)) !== JSON.stringify((o as { value: unknown }).value) || ops.length > 1);
}
