// SPDX-License-Identifier: GPL-3.0-or-later
// Displacement that deforms a 3D view. An eigenmode or a static solution has one real vector field. A driven solid has a
// complex one, stored as `<u>_re` and `<u>_im`: it moves as Re(u e^(j phi)) with the phase phi = omega t, and its real part
// alone can be nearly zero at a resonance. The view then takes the phase at which the motion is largest.
import type { FieldData } from '@amp/spec/types';
import { complexPart } from './complex.ts';
import { pickStep } from './step-pick.ts';
import { vectorPeak } from './wave.ts';

/** Amplitudes of a real mode at the phase phi: its shape swings to both sides with cos phi; a component goes with it, a
 *  magnitude (a length, von Mises) has no sign and goes with |cos phi|. */
export function realModeAt(phase: number, magnitude: boolean): { shape: number; value: number } {
	const shape = Math.cos(phase);
	return { shape, value: magnitude ? Math.abs(shape) : shape };
}

/** Phase in (-pi/2, pi/2] at which the sum over the nodes of |Re(u e^(j phi))|^2 is largest: minus half the argument of the sum of u . u. */
export function largestPhase(re: ArrayLike<number>, im: ArrayLike<number>): number {
	let a = 0, b = 0;
	for (let i = 0; i < re.length; i++) { const x = re[i]!, y = im[i]!; if (Number.isFinite(x) && Number.isFinite(y)) { a += x * x - y * y; b += 2 * x * y; } }
	const phi = -Math.atan2(b, a) / 2;
	return phi <= -Math.PI / 2 ? phi + Math.PI : phi;
}

/**
 * The displacement at a step, and the phase it is drawn at (null: a real field). `shown`: name of the drawn field; a plot
 * of the real or the imaginary part of the displacement or of another field deforms by that part of the displacement. `inst`: phase of the shown Re(u e^(j phi)). `at`: the phase of a picture that
 * is computed instant by instant (a real mode then has the size of that instant).
 */
export function displacement(fields: readonly FieldData[], step: number, shown?: string, inst?: number, at?: number): { field: FieldData; phase: number | null; /** the stored parts (im null: a real field) */ re: FieldData; im: FieldData | null } | null {
	const f = pickStep(fields.filter((x) => x.components === 3 && x.unit === 'm' && (x.space === 'H1P1' || x.space === 'H1P2')), step).field;
	if (!f) return null;
	const base = f.name.replace(/_(re|im)$/, ''), of = (part: string) => fields.find((x) => x.name === `${base}_${part}` && x.physics === f.physics && x.step === f.step && x.components === 3);
	const re = of('re'), im = of('im');
	const { elementNodal: _el, ...rest } = re ?? f;
	if (base === f.name || !re || !im) return { field: at === undefined || f.step === undefined ? f : { ...rest, data: f.data.map((x) => Math.cos(at) * x) }, phase: null, re: f, im: null };
	if (at !== undefined) return { field: { ...rest, name: base, data: complexPart(re.data, im.data, 'inst', at) }, phase: at, re, im };
	// the parts of every complex field belong to the same two moments, so the shape goes with a drawn stress too
	if (shown?.endsWith('_re')) return { field: re, phase: 0, re, im };
	if (shown?.endsWith('_im')) return { field: im, phase: -Math.PI / 2, re, im };
	const phase = shown === base && inst !== undefined ? inst : largestPhase(re.data, im.data);
	return { field: { ...rest, name: base, data: complexPart(re.data, im.data, 'inst', phase) }, phase, re, im };
}

/** The drawn vector field at the phase `at`, and the largest length it has over the period: arrows of a picture that is computed instant by instant. `shape`: a real field is the shape of a mode. */
export function vectorAt(fields: readonly FieldData[], f: FieldData, at: number, shape: boolean): { data: Float64Array; peak: number } {
	const m = /^(.*)_(re|im)$/.exec(f.name), of = (part: string) => (m ? (fields.find((x) => x.name === `${m[1]}_${part}` && x.physics === f.physics && x.step === f.step && x.components === f.components) ?? null) : null);
	const im = of('im'), re = m && im ? of('re') : f, c = f.components;
	if (!im && !shape) return { data: f.data, peak: vectorPeak(f.data, null, c) };
	const turn = at - (m?.[2] === 'im' ? Math.PI / 2 : 0), a = Math.cos(turn), b = Math.sin(turn);
	return { data: Float64Array.from(f.data, (_, i) => a * (re?.data[i] ?? 0) - b * (im?.data[i] ?? 0)), peak: vectorPeak(re?.data ?? im!.data, re ? (im?.data ?? null) : null, c) };
}

/** Whether a 3D result is drawn on the bent shape: a plot (`item` not null) when it has a deformation item, a field shown without one when it is the displacement itself, a part of it or its length. */
export function drawnDeformed(u: FieldData | null, f: FieldData | null, item: boolean | null): boolean {
	const base = (n: string) => n.replace(/_(re|im|abs)$/, '');
	return !!u && (item ?? (!!f && f.physics === u.physics && [base(u.name), `norm${base(u.name)}`].includes(base(f.name).replace(/^normU$/, 'normu'))));
}

/** Largest size of `at` over n nodes; nodes without a value (NaN, outside the solved part) do not count. */
export function largest(n: number, at: (i: number) => number): number {
	let mx = 0;
	for (let i = 0; i < n; i++) { const v = Math.abs(at(i)); if (v > mx) mx = v; }
	return mx;
}

/** Automatic deformation scale: at its largest, over all nodes and the whole period of Re(u e^(j phi)), the movement is
 *  10 % of the diagonal of the box around the cells where the displacement is solved (`on`; null: all). Air around a
 *  body does not count: with it a small body in a large box is bent beyond recognition. `comps`: 2 or 3, of the
 *  displacement; `dim`: of the mesh nodes, 2 with the three components (r, phi, z) of a section. */
export function motionScale(m: { nodes: ArrayLike<number>; cells: { conn: ArrayLike<number>; domain: ArrayLike<number> } }, on: ArrayLike<number> | null, re: ArrayLike<number>, im: ArrayLike<number> | null, comps: number, dim = comps): number {
	const { conn, domain } = m.cells, npe = conn.length / domain.length, lo = new Array<number>(dim).fill(Infinity), hi = new Array<number>(dim).fill(-Infinity);
	let peak = 0;
	for (let e = 0; e < domain.length; e++) if (!on || on[e]) for (let q = npe * e; q < npe * (e + 1); q++) {
		const n = conn[q]!;
		for (let k = 0; k < dim; k++) { const v = m.nodes[dim * n + k]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
		// the half axes of the ellipse that the node runs through: the larger one
		let a = 0, b = 0, c = 0;
		for (let k = 0; k < comps; k++) { const x = re[comps * n + k]!, y = im ? im[comps * n + k]! : 0; a += x * x; b += y * y; c += x * y; }
		const p = (a + b) / 2 + Math.hypot((a - b) / 2, c);
		if (p > peak) peak = p;
	}
	return peak > 0 ? (0.1 * Math.hypot(...hi.map((x, k) => x - lo[k]!))) / Math.sqrt(peak) : 0;
}
