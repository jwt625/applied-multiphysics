// SPDX-License-Identifier: GPL-3.0-or-later
// Plots of cut planes, mirrored, revolved and chained bodies (DevLog-087): which expressions a picture needs, and the
// triangles of a dataset as the 2D and 3D renderers take them. The copies, phases and rotations are already in the values
// (results/adapter.ts); a moving picture combines the real and imaginary parts at the instant like any other field
// (gfx/wave.ts). Pure (test/dataset-picture.test.ts).
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import type { DatasetValues } from '../results/api.ts';
import type { RefinedDisplay } from '../post/field2d.ts';
import type { ChainShape } from '../results/chains.ts';
import { displacement, motionScale } from './motion.ts';
import { storedName } from '@amp/post/pairs';
import { driven, interleave, vectorPeak, waveOf, waveOfFormula, type Wave } from './wave.ts';
import { pickStep } from './step-pick.ts';
import type { Drawable } from './viewer3d.ts';

export interface PictureAsk {
	/** the plotted quantity as a complex field, when the expression names one: it can move */
	wave: Wave | null;
	/** displacement: real part and, for a driven solid, imaginary part; drawn at `phase` when it stands still */
	move: { phase: number; re: FieldData; im: FieldData | null } | null;
	/** expressions asked for next to the plotted one: Re of each wave part, Im of each, then the displacement */
	more: string[];
	waveIm: boolean; moveIm: boolean; comps: number;
}

/** `id.u` and the number of components when the expression is the length of a vector, sqrt(id.u.x^2 + id.u.y^2 + ...), as the shortcuts write it. */
export function lengthOf(expr: string): { of: string; n: number } | null {
	const m = /^\s*sqrt\(([^()]*)\)\s*$/.exec(expr), t = m?.[1]!.split('+').map((x) => /^\s*((?:[A-Za-z_]\w*\.)?[A-Za-z_]\w*)\.(x|y|z|r|phi)\^2\s*$/.exec(x));
	return t?.length && t.every((x) => x && x[1] === t[0]![1]) && new Set(t.map((x) => x![2])).size === t.length ? { of: t[0]![1]!, n: t.length } : null;
}

/** The wave behind an expression that is the length of a stored vector, written out: the vector at step `step`. null for any other
 *  expression and for a vector that is real and no mode shape (`eigen`). `steps`: number of steps of the solution. */
export function waveOfLength(expr: string, fields: readonly FieldData[], step: number, eigen: boolean, steps: number): Wave | null {
	const len = lengthOf(expr), at = len?.of.lastIndexOf('.') ?? -1;
	if (!len) return null;
	const id = at < 0 ? undefined : len.of.slice(0, at), f = pickStep(fields.filter((x) => x.name === len.of.slice(at + 1) && (x.physics === undefined || id === undefined || x.physics === id)), step).field;
	return f && len.n > 1 && f.components === len.n ? waveOf(fields, f, -1, eigen && (steps <= 1 || f.step !== undefined)) : null;
}

/** Said below a plot that moves. */
export const standing = (names: readonly string[]): string => `${names.join(', ')} ${names.length > 1 ? 'are stored as sizes or means over a period and stand' : 'is stored as a size or a mean over a period and stands'} still`;

/** What to evaluate for expression `expr` on a dataset of this shape. `deform`: the vector of a deformation item (2D plots). */
export function pictureAsk(sol: Solution, step: number, said: string, shape: ChainShape, physics: readonly string[], eigen: boolean, deformBy: string | null): PictureAsk {
	const expr = storedName(said, sol.fields, step), deform = deformBy === null ? null : storedName(deformBy, sol.fields, step);
	const out: PictureAsk = { wave: null, move: null, more: [], waveIm: false, moveIm: false, comps: shape.kind === 'plane' ? 3 : shape.embed };
	const len = lengthOf(expr), m = /^\s*(?:([A-Za-z_]\w*)\.)?([A-Za-z_]\w*?)(?:\.(x|y|z|r|phi))?\s*$/.exec(len?.of ?? expr), all = [...sol.fields, ...driven(sol.fields)];
	const own = (x: FieldData, id: string | undefined) => x.physics === undefined || id === undefined || x.physics === id, pre = (f: FieldData, id: string | undefined) => (id ?? f.physics ?? (physics.length === 1 ? physics[0] : undefined));
	const name = (id: string | undefined, f: string, c = '') => `${id ? `${id}.` : ''}${f}${c ? `.${c}` : ''}`;
	if (m) {
		const f = pickStep(all.filter((x) => x.name === m[2] && own(x, m[1])), step).field, sel = m[3];
		if (f && (len ? f.components === len.n && f.components > 1 : (f.components === 1) === !sel)) {
			const id = pre(f, m[1]), w = waveOf(all, f, sel ? 0 : -1, eigen && ((sol.steps?.values.length ?? 0) <= 1 || f.step !== undefined));
			if (w && w.parts.length <= 6) {
				const n = w.parts[0]!.re.components, names = n === 1 ? [''] : sel ? [sel] : shape.revolved || shape.axisym ? (n === 3 ? ['r', 'phi', 'z'] : ['r', 'z']) : ['x', 'y', 'z'].slice(0, n);
				const of = (g: FieldData | null, k: number) => name(id, g!.name, n === 1 ? '' : names[k] ?? names[0]!);
				out.wave = w; out.waveIm = w.parts.some((p) => p.im);
				out.more.push(...w.parts.map((p, k) => of(p.re, k)), ...(out.waveIm ? w.parts.map((p, k) => of(p.im, k)) : []));
			}
		}
	}
	const d = deform !== null ? /^\s*(?:([A-Za-z_]\w*)\.)?([A-Za-z_]\w*?)(_re|_im)?\s*$/.exec(deform) : null;
	let re: FieldData | null = null, im: FieldData | null = null, id: string | undefined, still = 0;
	if (d) {
		// the real or the imaginary part of a complex movement: both parts are needed to move it, the still picture shows the one asked for
		re = pickStep(all.filter((x) => x.name === d[2]! + (d[3] ? '_re' : '') && own(x, d[1]) && x.components > 1), step).field;
		if (re && d[3]) im = all.find((x) => x.name === `${d[2]}_im` && x.physics === re!.physics && (x.step ?? 0) === (re!.step ?? 0)) ?? null;
		if (im && d[3] === '_im') still = -Math.PI / 2;
		if (re) id = pre(re, d[1]);
	} else if (deform === null && shape.dim === 3) {
		// a solid body is drawn in its deformed shape, as the solution itself is; a revolved one from the displacement (r, z)
		const u = displacement(sol.fields, step, m?.[2]) ?? null, two = !u && shape.revolved ? pickStep(sol.fields.filter((x) => x.name === 'u' && x.components === 2 && x.unit === 'm'), step).field : null;
		re = u?.re ?? two; im = u?.im ?? null;
		if (re) { id = pre(re, undefined); still = u?.phase ?? 0; }
	}
	if (re) {
		out.move = { phase: still, re, im };
		const C = ['x', 'y', 'z'].slice(0, out.comps);
		if (shape.axisym && out.comps === 2) C.splice(0, 2, 'r', 'z');
		// a plane strain displacement has no third component on a flat body
		out.more.push(...C.map((c) => name(id, re!.name, c)), ...(im ? C.map((c) => name(id, im!.name, c)) : []));
		out.moveIm = !!im;
	}
	return out;
}

export interface Picture {
	id: string; label: string; expr: string; unit: string; step: number;
	ask: PictureAsk;
	/** displayed values per point: scale a, offset b on SI */
	values: Float32Array;
	a: number; normalized: boolean;
	/** scaled by the largest value of the solved part, not of the dataset */
	whole: boolean;
	wave: { re: Float32Array; im: Float32Array | null; nc: number } | null;
	/** the wave of a formula that is linear in the fields */
	formula: Wave | null;
	/** displacement per point, m: 3 (3D) or 2 (in the picture) components */
	disp: Float32Array | null; dispIm: Float32Array | null;
	flat: { d: RefinedDisplay; box: [number, number, number, number]; none: Uint32Array; lines: Float64Array; ends: Int32Array; /** boundary index per line */ of: Int32Array; axes: [string, string] } | null;
	body: { pos: Float32Array; nrm: Float32Array; edges: Int32Array; c0: [number, number, number]; half: [number, number, number] } | null;
	/** largest change of phase per metre between the copies, rad/m */
	turn: number;
	notes: string[];
}

const boxOf = (P: ArrayLike<number>, d: number) => { const lo = Array<number>(d).fill(Infinity), hi = Array<number>(d).fill(-Infinity); for (let i = 0; i < P.length; i++) { const k = i % d; if (P[i]! < lo[k]!) lo[k] = P[i]!; if (P[i]! > hi[k]!) hi[k] = P[i]!; } return { lo, hi }; };
/** Name of a direction of the picture: x, y or z along an axis. */
const axisName = (u: readonly number[], other: string) => { const k = u.findIndex((x) => x > 1 - 1e-9); return k < 0 ? other : 'xyz'[k]!; };

/** Automatic deformation scale: 10 % of the solved bodies, as in the view of the solution; copies and a revolution do not
 *  count. Copies of a travelling wave: movement times wave number stays below 0.5, so that neighbours do not fold over
 *  each other. `on`: 1 per cell where the displacement is solved (null: all). */
export function bentScale(p: Pick<Picture, 'ask' | 'turn'>, m: Mesh, on: Uint8Array | null): number {
	const u = p.ask.move;
	if (!u) return 0;
	const im = u.im?.data ?? null, n = u.re.components, a = motionScale(m, on, u.re.data, im, n, m.dim), pk = p.turn > 0 ? vectorPeak(u.re.data, im, n) : 0;
	return pk > 0 ? Math.min(a, 0.5 / (p.turn * pk)) : a;
}

/** Range of the values on a revolved body between 1 % and 99 % of the drawn area inside a region (r0, z0, r1, z1) of its
 *  section: by area, because the mesh is much finer beside a wire than elsewhere. Null: nothing drawn there. */
export function regionShare(b: NonNullable<Picture['body']>, V: ArrayLike<number>, n: readonly number[]): { lo: number; hi: number } | null {
	const r1 = Math.max(Math.abs(n[0]!), Math.abs(n[2]!)), P = b.pos, T: Array<[number, number]> = [];
	let sum = 0;
	for (let i = 0; i < V.length; i += 3) {
		const v = (V[i]! + V[i + 1]! + V[i + 2]!) / 3, q = 3 * i, at = (k: number) => (P[q + k]! + P[q + 3 + k]! + P[q + 6 + k]!) / 3 + b.c0[k]!, z = at(2);
		if (!Number.isFinite(v) || z < n[1]! || z > n[3]! || Math.hypot(at(0), at(1)) > r1) continue;
		const e = [0, 1, 2].map((k) => P[q + 3 + k]! - P[q + k]!), f = [0, 1, 2].map((k) => P[q + 6 + k]! - P[q + k]!);
		const a = Math.hypot(e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!);
		T.push([v, a]); sum += a;
	}
	if (!(sum > 0)) return null;
	T.sort((a, b2) => a[0] - b2[0]);
	const upTo = (share: number) => { let s = 0; for (const [v, a] of T) { s += a; if (s >= share * sum) return v; } return T.at(-1)![0]; };
	return { lo: upTo(0.01), hi: upTo(0.99) };
}

/** The model with one more dataset, a cut plane on the body `on` at the distances `at` from the origin along `normal`, and its name. */
export function withSlices(data: unknown, on: string, normal: readonly number[], at: readonly number[]): { data: unknown; id: string } {
	const d = data as { results: { datasets: Array<{ id: string }> } }, id = 'slices_of_the_plot', l = Math.hypot(...normal), n = normal.map((x) => x / l);
	const plane = { id, type: 'cutplane', data: on, point: { value: n.map((x) => x * at[0]!), unit: 'm' }, normal: n, ...(at.length > 1 ? { offsets: at.slice(1).map((x) => ({ value: x - at[0]!, unit: 'm' })) } : {}) };
	return { data: { ...d, results: { ...d.results, datasets: [...d.results.datasets.filter((x) => x.id !== id), plane] } }, id };
}

/** Largest size of the finite values. */
export const topOf = (V: ArrayLike<number> | null | undefined): number => { let m = 0; for (let i = 0; V && i < V.length; i++) if (Math.abs(V[i]!) > m && Number.isFinite(V[i]!)) m = Math.abs(V[i]!); return m; };

/** Slices through a 3D body, beside its picture `p`: triangles with a value of the body in every corner, without hidden domains.
 *  `ask`: null when the slices show another quantity than the surface; they stand still then. */
export function sliceOf(v: DatasetValues, p: Picture, ask: PictureAsk | null, bodies: Uint8Array | null): Drawable | null {
	if (!v.values || !v.picture || !p.body) return null;
	const keep: number[] = [], V = v.values, a = ask ? p.a : 1, c0 = p.body.c0;
	for (let t = 0; 3 * t < V.length; t++) { const i = 3 * t; if (Number.isFinite(V[i]! + V[i + 1]! + V[i + 2]!) && (!bodies || bodies[v.picture.domain[t]!])) keep.push(i, i + 1, i + 2); }
	const at = (L: ReadonlyArray<ArrayLike<number> | null>, s = 1): Float32Array | null => (L.length && L.every((x) => x) ? Float32Array.from({ length: L.length * keep.length }, (_, k) => s * L[k % L.length]![keep[Math.floor(k / L.length)]!]!) : null);
	const pos = Float32Array.from({ length: 3 * keep.length }, (_, k) => v.points[3 * keep[Math.floor(k / 3)]! + (k % 3)]! - c0[k % 3]!), val = at([V], a)!;
	if (!ask) return { pos, val, disp: null };
	const more = (v.more ?? []).map((x) => ('error' in x ? null : x.values)), np = ask.wave?.parts.length ?? 0, U = more.slice(np * (ask.waveIm ? 2 : 1)), C = ask.comps, sc = a * (v.factor ?? 1);
	const M = p.formula && v.motion?.kind === 'linear' ? v.motion : null, re = M ? at([M.re], sc) : p.wave ? at(more.slice(0, np), sc) : null;
	return { pos, val, disp: ask.move ? at(U.slice(0, C)) : null, dispIm: ask.move && ask.moveIm ? at(U.slice(C, 2 * C)) : null, wave: re ? { re, im: M ? M.im && at([M.im], sc) : ask.waveIm ? at(more.slice(np, 2 * np), sc) : null, nc: M ? 1 : np } : null };
}

/** Lines (`n` numbers each) without those of the boundaries in `off`. */
export function linesWithout<T extends Float64Array | Int32Array>(L: T, n: number, of: ArrayLike<number>, off: ReadonlySet<number> | null | undefined): T {
	return off?.size ? (L.filter((_, i) => !off.has(of[Math.floor(i / n)]!)) as T) : L;
}

/** The answer of the adapter as something to draw. `eigen`: a mode, drawn with its largest value at 1; `peak`: the largest value beside it (slices); `top`: the
 *  largest value of the solved part, which then is 1, as in the picture of that part. */
export function pictureOf(v: DatasetValues, ask: PictureAsk, o: { label: string; expr: string; eigen: boolean; axisym: boolean; peak?: number; top?: number }): Picture | { error: string } {
	if (v.error || !v.values) return { error: v.error ?? 'no values' };
	if (!v.picture && !v.body) return { error: `dataset ${v.id} is not a surface` };
	const n = v.values.length, notes: string[] = [...(v.notes ?? [])], extra = (v.more ?? []).map((x) => { if ('error' in x) { notes.push(x.error); return null; } return x.values; });
	const whole = o.eigen && (o.top ?? 0) > 0, mx = whole ? o.top! : Math.max(topOf(v.values), o.peak ?? 0), normalized = o.eigen && mx > 0, a = normalized ? 1 / mx : 1, values = Float32Array.from(v.values, (x) => a * x);
	const np = ask.wave?.parts.length ?? 0, W = extra.slice(0, np), WI = ask.waveIm ? extra.slice(np, 2 * np) : [], U = extra.slice(np * (ask.waveIm ? 2 : 1)), at = ask.wave && np && W.every((x) => x) && (!ask.waveIm || WI.every((x) => x));
	const sc = a * (v.factor ?? 1);
	const M = !ask.wave && v.motion?.kind === 'linear' ? v.motion : null;
	const wave = M ? { re: interleave([M.re], sc)!, im: M.im && interleave([M.im], sc), nc: 1 } : at ? { re: interleave(W, sc)!, im: ask.waveIm ? interleave(WI, sc) : null, nc: np } : null;
	const C = ask.comps, vec = (from: number): Float64Array[] | null => { const L = U.slice(from, from + C); return ask.move && L.length === C && L.every((x) => x) ? (L as Float64Array[]) : null; }, re = vec(0), im = ask.moveIm ? vec(C) : null;
	const out: Picture = { id: v.id, label: o.label, expr: o.expr, unit: normalized ? '' : v.unit, step: v.step, ask, values, a, normalized, whole, wave, formula: M && waveOfFormula(M, { space: 'H1P1' }, o.label), disp: null, dispIm: null, flat: null, body: null, turn: v.turn ?? 0, notes };
	if (v.body) {
		const b = boxOf(v.points, 3), c0 = [0, 1, 2].map((q) => (b.lo[q]! + b.hi[q]!) / 2) as [number, number, number];
		out.body = { pos: Float32Array.from(v.points, (x, i) => x - c0[i % 3]!), nrm: v.body.normal, edges: v.body.edges, c0, half: [0, 1, 2].map((q) => (b.hi[q]! - b.lo[q]!) / 2) as [number, number, number] };
		out.disp = re && interleave(re); out.dispIm = im && interleave(im);
		return out;
	}
	const P = v.picture!, b = boxOf(P.uv, 2), c0: [number, number] = [(b.lo[0]! + b.hi[0]!) / 2, (b.lo[1]! + b.hi[1]!) / 2], nT = n / 3, sub: number[] = [], none: number[] = [];
	for (let t = 0; t < nT; t++) (Number.isFinite(v.values[3 * t]! + v.values[3 * t + 1]! + v.values[3 * t + 2]!) ? sub : none).push(3 * t, 3 * t + 1, 3 * t + 2);
	const flat = { d: { r: 1, np: 3, nT, c0, pos: Float32Array.from(P.uv, (x, i) => x - c0[i % 2]!), sub: Uint32Array.from(sub), bary: Float32Array.from({ length: 2 * n }, (_, i) => (i % 6 === 2 || i % 6 === 5 ? 1 : 0)), reg: Float32Array.from({ length: n }, (_, i) => P.domain[Math.floor(i / 3)]!) } };
	// the ends of the drawn lines are corners of the triangles: they move with them
	const size = Math.max(b.hi[0]! - b.lo[0]!, b.hi[1]! - b.lo[1]!), key = (x: number, y: number) => `${Math.floor((x - b.lo[0]!) / (1e-7 * size) + 0.3183)},${Math.floor((y - b.lo[1]!) / (1e-7 * size) + 0.3183)}`;
	let ends = new Int32Array(0);
	if (re) { const at = new Map<string, number>(); for (let i = 0; i < n; i++) at.set(key(P.uv[2 * i]!, P.uv[2 * i + 1]!), i); ends = Int32Array.from({ length: P.lines.length / 2 }, (_, i) => at.get(key(P.lines[2 * i]!, P.lines[2 * i + 1]!)) ?? -1); }
	out.flat = { ...flat, box: [b.lo[0]!, b.lo[1]!, b.hi[0]!, b.hi[1]!], none: Uint32Array.from(none), lines: P.lines, ends, of: P.boundary, axes: P.axes ? [axisName(P.axes.u, 'u'), axisName(P.axes.v, 'v')] : o.axisym ? ['r', 'z'] : ['x', 'y'] };
	const inPlane = (L: Float64Array[] | null) => L && interleave(P.axes ? [P.axes.u, P.axes.v].map((e) => Float64Array.from({ length: n }, (_, i) => e.reduce((s, x, q) => s + x * L[q]![i]!, 0))) : L);
	out.disp = inPlane(re); out.dispIm = inPlane(im);
	return out;
}

/** Complex displacement (re x, re y, im x, im y) of the picture, for the moving layers of the 2D renderer. */
export const move4 = (p: Picture): Float32Array | null => (p.disp && p.flat ? Float32Array.from({ length: 2 * p.disp.length }, (_, i) => (i % 4 < 2 ? p.disp! : p.dispIm)?.[2 * Math.floor(i / 4) + (i % 2)] ?? 0) : null);

/** Value and domain at a point of a flat picture (linear in the drawn triangle); null outside. */
export function valueAt(p: Picture, x: number, y: number): { t: number; w: [number, number, number] } | null {
	const f = p.flat;
	if (!f) return null;
	const q = f.d.pos, X = x - f.d.c0[0], Y = y - f.d.c0[1];
	for (let t = 0; t < f.d.nT; t++) {
		const i = 6 * t, ax = q[i]! - X, ay = q[i + 1]! - Y, bx = q[i + 2]! - X, by = q[i + 3]! - Y, cx = q[i + 4]! - X, cy = q[i + 5]! - Y;
		const A = bx * cy - by * cx, B = cx * ay - cy * ax, C = ax * by - ay * bx, S = A + B + C, e = -1e-9 * Math.abs(S);
		if (S && ((A >= e && B >= e && C >= e) || (A <= -e && B <= -e && C <= -e))) return { t, w: [A / S, B / S, C / S] };
	}
	return null;
}
