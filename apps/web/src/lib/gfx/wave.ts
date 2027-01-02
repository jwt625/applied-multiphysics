// SPDX-License-Identifier: GPL-3.0-or-later
// The shown quantity as the complex solution behind it (lane array-and-animate, 2026-12-27), for the harmonic animation
// Re(u e^(j phi)), phi = omega t, and for the copies of a periodic array. A quantity is a list of components, each with a
// real and an imaginary part. A frame first forms the instantaneous components and then the value from them: a component,
// a length, or von Mises. The length of a rotating vector is not |u| times a cosine, so a stored magnitude is never
// animated itself: |u| is traced back to u, and von Mises to the stress components. Pure (test/wave.test.ts).
import type { FieldData } from '@amp/spec/types';
import { aheadOf, MATERIAL, ownerOf, partnerOf } from '@amp/post/pairs';
import type { WaveMode } from './renderer2d.ts';

export interface WavePart { re: FieldData; im: FieldData | null; /** component of the fields */ k: number }
export interface Wave {
	/** what the plot names: a part of u (Re, Im), |u|, the phase, the length of a vector, von Mises */
	kind: 'part' | 'abs' | 'arg' | 'norm' | 'mises';
	parts: WavePart[];
	/** phase at which the plot stands still: 0 for Re, -pi/2 for Im */
	phase0: number;
	/** the field runs ahead of the stored numbers by this phase; they are its amplitude, which the still plot shows */
	lead?: number;
	/** name of the complex field */
	base: string;
	/** a formula: its name or text, which stays the label while it moves */
	label?: string;
}
export type Factor = { re: number; im: number };

const same = (a: FieldData, b: FieldData) => (a.step ?? 0) === (b.step ?? 0) && a.physics === b.physics;
const mate = (fields: readonly FieldData[], f: FieldData, name: string) => fields.find((x) => x.name === name && same(x, f) && x.space === f.space);
const partsOf = (re: FieldData, im: FieldData | null, comp: number): WavePart[] => (re.components === 1 ? [{ re, im, k: 0 }] : comp >= 0 ? [{ re, im, k: comp }] : Array.from({ length: re.components }, (_, k) => ({ re, im, k })));

/** Stress component names (complex parts: `<name>_re`, `<name>_im`) in the order the renderers combine: normal stresses, then shear. */
export const STRESS: Record<'2d' | '3d' | 'axisym', string[]> = { '2d': ['sxx', 'syy', 'szz', 'sxy'], '3d': ['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'], axisym: ['srr', 'sphi', 'szz', 'srz'] };

/** Complex stress components of a step as a von Mises wave, or null when one is missing. */
export function stressWave(fields: readonly FieldData[], step: number, physics?: string): Wave | null {
	const of = (n: string) => fields.find((x) => x.name === n && (x.step ?? 0) === step && (physics === undefined || x.physics === physics) && x.components === 1);
	for (const names of [STRESS['3d'], STRESS['2d'], STRESS.axisym]) {
		const parts = names.map((n) => ({ re: of(`${n}_re`), im: of(`${n}_im`), k: 0 }));
		if (parts.every((p) => p.re && p.im)) return { kind: 'mises', parts: parts as WavePart[], phase0: 0, base: 'mises' };
	}
	return null;
}

/** Von Mises stress at phase 0 as a field, for a driven solution that stores the complex stress components and no `mises`. */
export function driven(fields: readonly FieldData[]): FieldData[] {
	const out: FieldData[] = [];
	for (const f of fields) {
		if (!/^s(xx|rr)_re$/.test(f.name) || fields.some((x) => /^mises/.test(x.name) && same(x, f))) continue;
		const w = stressWave(fields, f.step ?? 0, f.physics);
		if (!w || w.parts.some((p) => p.re.data.length !== f.data.length || p.im!.data.length !== f.data.length)) continue;
		const { elementNodal: _el, ...rest } = f;
		out.push({ ...rest, name: 'mises', data: Float64Array.from(f.data, (_, i) => waveValue(w.parts.map((p) => p.re.data[i]!), null, 'mises', [1, 0])) });
	}
	return out;
}

/** The wave behind a stored field: a part `<u>_re`, `<u>_im`, `<u>_abs`, the length `norm<U>` of a stored vector, `mises`, or a real mode shape. null: a real quantity. */
export function waveOf(fields: readonly FieldData[], f: FieldData, comp: number, eigen: boolean): Wave | null {
	// a permittivity, and its loss, turn with no phase
	if (MATERIAL.test(f.name)) return null;
	// the real part under the plain name, the imaginary one under another: both are needed to move either
	const own = ownerOf(fields, f), by = own ? f : partnerOf(fields, f), lead = aheadOf(fields, f) ? { lead: Math.PI / 2 } : {};
	if (by) return { kind: 'part', parts: partsOf(own ?? f, by, comp), phase0: own ? -Math.PI / 2 : 0, base: (own ?? f).name, ...lead };
	const m = /^(.*)_(re|im|abs)$/.exec(f.name);
	if (m) {
		const re = mate(fields, f, `${m[1]}_re`), im = mate(fields, f, `${m[1]}_im`);
		if (re && im && re.data.length === im.data.length) return { kind: m[2] === 'abs' ? 'abs' : 'part', parts: partsOf(re, im, m[2] === 'abs' ? -1 : comp), phase0: m[2] === 'im' ? -Math.PI / 2 : 0, base: m[1]! };
	}
	if (/^mises/.test(f.name) && f.components === 1) { const w = stressWave(fields, f.step ?? 0, f.physics); if (w) return w; }
	if (/^norm./.test(f.name) && f.components === 1) {
		const base = f.name.slice(4).toLowerCase();
		for (const re of fields) {
			const b = re.name.replace(/_re$/, '');
			if (!same(re, f) || re.space !== f.space || re.components < 2 || b.toLowerCase() !== base) continue;
			const im = re.name === b ? null : (mate(fields, re, `${b}_im`) ?? null);
			if (re.name !== b ? !im : !eigen) continue;
			if (isNorm(f, re, im)) return { kind: 'norm', parts: partsOf(re, im, -1), phase0: 0, base: b };
		}
	}
	// von Mises or a length of a real mode has no sign: it goes with |cos|
	return eigen ? { kind: f.components === 1 && /^(mises|norm)/.test(f.name) ? 'norm' : 'part', parts: partsOf(f, null, comp), phase0: 0, base: f.name, ...lead } : null;
}

/** `n` is the length of the complex vector re + j im at the nodes (checked on up to 400 of them). */
function isNorm(n: FieldData, re: FieldData, im: FieldData | null): boolean {
	const c = re.components, N = n.data.length;
	if (re.data.length !== N * c) return false;
	let e = 0, mx = 0;
	for (let i = 0, st = Math.max(1, Math.floor(N / 400)); i < N; i += st) {
		let s = 0;
		for (let k = 0; k < c; k++) s += re.data[c * i + k]! ** 2 + (im ? im.data[c * i + k]! ** 2 : 0);
		e = Math.max(e, Math.abs(Math.sqrt(s) - n.data[i]!)); mx = Math.max(mx, Math.abs(n.data[i]!));
	}
	return mx > 0 && e <= 1e-6 * mx;
}

/** The wave of a complex pair shown as one of its parts (quick view). */
export function waveOfPair(p: { re: FieldData; im: FieldData; base: string }, part: 're' | 'im' | 'abs' | 'arg' | 'inst', comp: number): Wave {
	return { kind: part === 'abs' ? 'abs' : part === 'arg' ? 'arg' : 'part', parts: partsOf(p.re, p.im, comp), phase0: part === 'im' ? -Math.PI / 2 : 0, base: p.base };
}

/** The wave of a formula that is linear in the fields (results/adapter.ts `movingOf`): its parts at the nodes, in SI. */
export function waveOfFormula(m: { of: 'part' | 'abs'; re: Float64Array; im: Float64Array | null }, like: Pick<FieldData, 'space' | 'step'>, label: string): Wave {
	const part = (data: Float64Array, name: string): FieldData => ({ name, unit: '', space: like.space, components: 1, data, ...(like.step !== undefined ? { step: like.step } : {}) }) as FieldData;
	return { kind: m.of, parts: [{ re: part(m.re, 'formula_re'), im: m.im && part(m.im, 'formula_im'), k: 0 }], phase0: 0, base: label, label };
}

export const isComplex = (w: Wave | null): boolean => !!w && w.parts.some((p) => p.im !== null);
const cis = (t: number): [number, number] => [Math.cos(t), Math.sin(t)];

/** How a wave is drawn: standing still (as the plot names it), at a phase of its period, or scaled by a load factor. */
export function drawnAs(w: Wave, at: { phase: number } | { load: number } | null): { mode: WaveMode; cs: [number, number] } {
	const live: WaveMode = w.kind === 'mises' ? 'mises' : w.parts.length > 1 || w.kind === 'norm' ? 'norm' : 'signed';
	if (at && 'phase' in at) return { mode: live, cs: cis(at.phase + w.phase0 + (w.lead ?? 0)) };
	const cs: [number, number] = at ? [at.load, 0] : cis(w.phase0);
	return { mode: at || w.kind === 'part' || w.kind === 'mises' ? live : w.kind === 'arg' ? 'arg' : 'abs', cs };
}

/** squared length of the components, or squared von Mises (a quadratic form too): f(a, b) is its bilinear form */
function form(mode: 'norm' | 'mises', a: ArrayLike<number>, b: ArrayLike<number>): number {
	const n = a.length;
	let s = 0;
	if (mode === 'norm') { for (let i = 0; i < n; i++) s += a[i]! * b[i]!; return s; }
	for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) s += 0.5 * (a[i]! - a[j]!) * (b[i]! - b[j]!);
	for (let i = 3; i < n; i++) s += 3 * a[i]! * b[i]!;
	return s;
}

/** Value from complex components at one point: f = factor of the copy, cs = the instant (drawnAs). The renderers make the same combination. */
export function waveValue(re: readonly number[], im: readonly number[] | null, mode: WaveMode, cs: [number, number], f: Factor = { re: 1, im: 0 }): number {
	const R = re.map((r, i) => f.re * r - f.im * (im?.[i] ?? 0)), I = re.map((r, i) => f.re * (im?.[i] ?? 0) + f.im * r);
	if (mode === 'abs') return Math.sqrt(form('norm', R, R) + form('norm', I, I));
	if (mode === 'arg') return Math.atan2(I[0]!, R[0]!);
	const w = R.map((r, i) => cs[0] * r - cs[1] * I[i]!);
	return mode === 'signed' ? w[0]! : Math.sqrt(Math.max(0, form(mode, w, w)));
}

/** Interleave per-component arrays; null when every one is missing. */
export function interleave(a: ReadonlyArray<ArrayLike<number> | null>, scale = 1): Float32Array | null {
	const nc = a.length, n = Math.max(...a.map((x) => x?.length ?? 0));
	if (!n || a.every((x) => !x)) return null;
	const out = new Float32Array(n * nc);
	a.forEach((x, k) => { if (x) for (let i = 0; i < n; i++) out[nc * i + k] = scale * x[i]!; });
	return out;
}

/** Largest value over the points and over the whole period: |u| for a component or a magnitude, the exact largest length or von Mises of the instant otherwise. */
export function wavePeak(re: Float32Array, im: Float32Array | null, nc: number, mode: WaveMode): number {
	let mx = 0;
	const A = new Array<number>(nc), B = new Array<number>(nc).fill(0), q = mode === 'mises' ? 'mises' : 'norm';
	for (let i = 0; i < re.length; i += nc) {
		for (let k = 0; k < nc; k++) { A[k] = re[i + k]!; if (im) B[k] = im[i + k]!; }
		const a = form(q, A, A), b = im ? form(q, B, B) : 0;
		const v = mode === 'norm' || mode === 'mises' ? (a + b) / 2 + Math.hypot((a - b) / 2, im ? form(q, A, B) : 0) : a + b;
		if (v > mx) mx = v;
	}
	return Math.sqrt(mx);
}

/** Label of the animated quantity. */
export const waveLabel = (w: Wave): string => (w.label ? (w.kind === 'abs' ? `Re(${/^abs\((.*)\)$/.exec(w.label)?.[1] ?? w.label} e^jφ)` : w.label) : w.kind === 'mises' ? 'von Mises stress of Re(σ e^jφ)' : w.parts.length > 1 ? `|Re(${w.base} e^jφ)|` : `Re(${w.lead ? 'j ' : ''}${w.base}${w.parts[0]!.re.components > 1 ? ` component ${w.parts[0]!.k}` : ''} e^jφ)`);

/** Largest length of a vector field at the nodes (complex: |u|). */
export function vectorPeak(re: ArrayLike<number>, im: ArrayLike<number> | null, c: number): number {
	let m = 0;
	for (let i = 0; i < re.length; i += c) { let s = 0; for (let k = 0; k < c; k++) s += re[i + k]! ** 2 + (im ? im[i + k]! ** 2 : 0); if (s > m) m = s; }
	return Math.sqrt(m);
}
