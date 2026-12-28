// SPDX-License-Identifier: GPL-3.0-or-later
// Picture of each Play view: drag handles, region of interest, mirroring, mesh error sequence. No physical value is
// introduced here: handles map positions to the params that define them in sims/*.yaml.
import type { ParamInfo } from '@amp/spec';
import type { Handle } from '../gfx/Canvas2D.svelte';
import type { AccuracyDef } from '../post/accuracy';
import { SHORTEST } from './setup.ts';

type P = Map<string, ParamInfo>;

export interface HandleDef {
	id: string;
	tip: string;
	/** handle position (m) and ring from the resolved params (SI); null = not for the present settings */
	at(p: P, on: (id: string) => boolean): Omit<Handle, 'id' | 'tip'> | null;
	/** new SI values from the dragged world point (m); more than one when two ends share a definition */
	set(x: number, y: number, p: P): Record<string, number>;
}

const si = (p: P, k: string) => p.get(k)?.si ?? NaN;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** shares of a side in steps of a thousandth */
const r3 = (v: number) => Math.round(1000 * v) / 1000;

/** Both ends of a heater. `end` is the end in use; a part of the edge next to each corner stays free (setup.ts). */
function heaterEnds(e: 'bottom' | 'right' | 'top' | 'left'): HandleDef[] {
	const s = e === 'bottom' ? '' : `_${e}`, flat = e === 'bottom' || e === 'top', L = flat ? 'Lx' : 'Ly', from = `x_from${s}`, end = `x_end${s}`;
	const at = (k: string): HandleDef['at'] => (p, on) => { if (!on(`heater_${e}`)) return null; const v = si(p, k) * si(p, L); return flat ? { x: v, y: e === 'top' ? si(p, 'Ly') : 0, axis: 'x' } : { x: e === 'right' ? si(p, 'Lx') : 0, y: v, axis: 'y' }; };
	const share = (x: number, y: number, p: P) => (flat ? x : y) / si(p, L);
	return [
		// the start moves and the end stays
		{ id: `start_${e}`, tip: `Drag: start of the ${e} heater`, at: at(from), set: (x, y, p) => { const b = si(p, end), a = r3(clamp(share(x, y, p), si(p, 'free'), b - SHORTEST)); return { [`x_hot${s}`]: a, [`w_hot${s}`]: r3(b - a) }; } },
		{ id: `end_${e}`, tip: `Drag: end of the ${e} heater`, at: at(end), set: (x, y, p) => { const a = si(p, from); return { [`w_hot${s}`]: r3(clamp(share(x, y, p), a + SHORTEST, 1 - si(p, 'free')) - a) }; } }
	];
}
/** the middle of an edge, or of its heater, whose two handles then stand on both sides */
const middle = (p: P, on: (id: string) => boolean, e: 'right' | 'top') => (on(`heater_${e}`) ? (si(p, `x_from_${e}`) + si(p, `x_end_${e}`)) / 2 : 0.5);

export const HANDLES: Record<string, HandleDef[]> = {
	'kirsch-plate': [
		{
			id: 'hole', tip: 'Drag: diameter of the hole',
			at: (p, on) => { const r = si(p, 'D') / 2; return on('ellipse') ? { x: r, y: 0, axis: 'x' } : { x: r * Math.SQRT1_2, y: r * Math.SQRT1_2, axis: 'radial', cx: 0, cy: 0, ring: r }; },
			set: (x, y) => ({ D: 2 * Math.hypot(x, y) })
		},
		{ id: 'ratio', tip: 'Drag: height of the hole', at: (p, on) => (on('ellipse') ? { x: 0, y: (si(p, 'q_hole') * si(p, 'D')) / 2, axis: 'y' } : null), set: (_x, y, p) => ({ q_hole: (2 * y) / si(p, 'D') }) }
	],
	'helmholtz-coil': [
		{ id: 'spacing', tip: 'Drag: distance of the coils', at: (p) => ({ x: si(p, 'R'), y: si(p, 'd') / 2, axis: 'y' }), set: (_x, y) => ({ d: 2 * y }) },
		{ id: 'radius', tip: 'Drag: radius of the coils', at: (p) => ({ x: si(p, 'R'), y: -si(p, 'd') / 2, axis: 'x' }), set: (x) => ({ R: x }) }
	],
	'si-rib-waveguide': [
		{ id: 'height', tip: 'Drag: height of the rib', at: (p) => ({ x: 0, y: si(p, 'H'), axis: 'y' }), set: (_x, y) => ({ H: y }) },
		{ id: 'width', tip: 'Drag: width of the rib', at: (p) => ({ x: si(p, 'w_rib') / 2, y: (si(p, 'H') + si(p, 't_slab')) / 2, axis: 'x' }), set: (x) => ({ w_rib: 2 * x }) },
		{ id: 'slab', tip: 'Drag: thickness of the slab', at: (p) => ({ x: 0.75 * si(p, 'w_rib'), y: si(p, 't_slab'), axis: 'y' }), set: (_x, y) => ({ t_slab: y }) }
	],
	'heat-plate-fin': [
		{ id: 'width', tip: 'Drag: width of the plate', at: (p, on) => ({ x: si(p, 'Lx'), y: middle(p, on, 'right') * si(p, 'Ly'), axis: 'x' }), set: (x) => ({ Lx: x }) },
		{ id: 'height', tip: 'Drag: height of the plate', at: (p, on) => ({ x: middle(p, on, 'top') * si(p, 'Lx'), y: si(p, 'Ly'), axis: 'y' }), set: (_x, y) => ({ Ly: y }) },
		...(['bottom', 'right', 'top', 'left'] as const).flatMap(heaterEnds),
		{ id: 'mark', tip: 'Drag: point whose temperature is the headline', at: (p) => ({ x: si(p, 'x_mark') * si(p, 'Lx'), y: si(p, 'y_mark') * si(p, 'Ly'), axis: 'xy' }), set: (x, y, p) => ({ x_mark: r3(clamp(x / si(p, 'Lx'), 0, 1)), y_mark: r3(clamp(y / si(p, 'Ly'), 0, 1)) }) }
	],
	'cylinder-cavity': [
		{ id: 'radius', tip: 'Drag: radius of the cavity', at: (p) => ({ x: si(p, 'a'), y: si(p, 'd') / 2, axis: 'x' }), set: (x) => ({ a: x }) },
		{ id: 'height', tip: 'Drag: height of the cavity', at: (p) => ({ x: 0.7 * si(p, 'a'), y: si(p, 'd'), axis: 'y' }), set: (_x, y) => ({ d: y }) }
	]
};

/**
 * Region of interest of the Play canvas (m, in the mirrored frame when the view mirrors): the camera frames it on load
 * and after a drag that moves it; the colour range is taken over it (stated in the colorbar tooltip). "All" frames the
 * whole model instead.
 */
export const FOCUS: Record<string, (p: P) => [number, number, number, number]> = {
	// square of five hole sizes centred on the hole (full plate shown by mirroring)
	'kirsch-plate': (p) => { const D = si(p, 'D') * Math.max(1, si(p, 'q_hole')); return [-2.5 * D, -2.5 * D, 2.5 * D, 2.5 * D]; },
	// both coils and the axis, both sides of the axis
	'helmholtz-coil': (p) => { const R = si(p, 'R'), d = si(p, 'd'); const z = Math.max(0.5 * d + 0.55 * R, 0.9 * R); return [-1.55 * R, -z, 1.55 * R, z]; },
	// the full section of the cavity, with room for the handles on its walls
	'cylinder-cavity': (p) => { const a = si(p, 'a'), d = si(p, 'd'); return [-1.06 * a, -0.04 * d, 1.06 * a, 1.04 * d]; },
	// the whole plate (re-framed after Lx / Ly change)
	'heat-plate-fin': (p) => { const x = si(p, 'Lx'), y = si(p, 'Ly'); return [-0.04 * x, -0.04 * y, 1.04 * x, 1.04 * y]; },
	// the rib and the guided field around it
	'si-rib-waveguide': (p) => { const w = si(p, 'w_rib'), H = si(p, 'H'), W = si(p, 'W_win'); const hw = Math.min(W / 2, 1.15 * w); return [-hw, -Math.min(si(p, 'D_sub'), 1.2 * H), hw, Math.min(si(p, 'H_cov'), 1.8 * H)]; },
	// core, cladding and heater (lane LP, DevLog-030): 1.5 heater widths each side; from (t_wg + t_c) below the core to
	// one heater thickness above the heater
	'si-microheater-to': (p) => { const wh = si(p, 'w_h'), up = si(p, 't_wg') + si(p, 't_c'); return [-1.5 * wh, -up, 1.5 * wh, up + 2 * si(p, 't_h')]; },
	// the rib in the electrode gap (lane LP, DevLog-030): the gap g wide (electrode edges at x = +-g/2), from mid box to
	// two electrode thicknesses above the slab
	'tfln-mzm-eo': (p) => { const g = si(p, 'g'); return [-g / 2, -si(p, 't_box') / 2, g / 2, si(p, 't_film') - si(p, 'h_rib') + 2 * si(p, 't_el')]; },
	// the guide in the right gap, whose mode is solved: one gap width to each side, from the oxide to above the electrodes
	'tfln-mzm-pushpull': (p) => { const g = si(p, 'g'), x = si(p, 'xa'); return [x - g, -0.6 * g, x + g, 0.5 * g]; },
	// both loops and the axis, right half
	'helmholtz-em04': (p) => { const R = si(p, 'R'), z = si(p, 'zc') + 0.55 * R; return [0, -z, 1.55 * R, z]; },
	// the ten wires of the coil with a pitch of air around them; the tube with half a radius of air around it
	'coil-current-crowding': (p) => { const c = si(p, 'ra') + si(p, 'p') / 2, h = 3.2 * si(p, 'p'); return [c - h, -h, c + h, h]; },
	'eddy-hollow-cylinder': (p) => { const r = 1.5 * si(p, 'ro'); return [-r, -r, r, r]; },
	// LN film and both electrodes (lane LP, DevLog-030): out to the electrode outer edges, from one film thickness below
	// the film to one electrode thickness above the electrodes
	'ln-fbar-2d': (p) => { const x = si(p, 'w_gap') / 2 + si(p, 'w_metal'), t = si(p, 't_LN'); return [-x, -2 * t, x, si(p, 'g_metal') + 2 * si(p, 't_metal')]; },
	// models checked against measured data (DevLog-082): the feature that was measured, not the whole window
	// heater and core, half a heater width to each side
	'tin-heater-si-strip': (p) => { const wh = si(p, 'w_h'), up = si(p, 't_wg') + si(p, 'g_h') + si(p, 't_h') + si(p, 't_top'); return [-wh, -si(p, 't_box'), wh, up]; },
	// core and both doped strips
	'doped-si-heater-rib': (p) => { const x = 1.3 * (si(p, 'w_wg') / 2 + si(p, 'b') + si(p, 'w_n')); return [-x, -si(p, 't_box'), x, 0.8 * si(p, 't_box')]; },
	// nitride core with one core width of oxide around it
	'sin-ring-thermal-noise': (p) => { const w = si(p, 'w_top'), t = si(p, 't_wg'); return [-1.5 * w, -w, 1.5 * w, t + 0.2 * w]; },
	// core and guided field (half model, mirror plane at x = 0)
	'si-strip-ng-dispersion': (p) => { const w = si(p, 'w_core'), t = si(p, 't_core'); return [0, -2 * t, 1.6 * w, 3 * t]; },
	// rib, oxide and top of the substrate, without the absorbing layers
	'ln-rib-substrate-leakage': (p) => [0, -si(p, 't_box') - si(p, 'Ws'), si(p, 'Wx'), si(p, 'Wt')],
	// signal electrode and both gaps with their ribs
	'tfln-mzm-7um-gap': (p) => { const x = si(p, 'ws') / 2 + 1.6 * si(p, 'g'); return [-x, -0.45 * x, x, 0.45 * x]; },
	'ln-on-sapphire-mzm-4um': (p) => { const x = si(p, 'ws') / 2 + 1.6 * si(p, 'g'); return [-x, -0.45 * x, x, 0.45 * x]; },
	// centre conductor (right half) and gap
	'sc-cpw-resonator-line': (p) => { const x = si(p, 'w') / 2 + 2 * si(p, 's'); return [0, -0.4 * x, x, 0.35 * x]; },
	// silicon fin, insulator and the metal and oxide next to them
	'al-si-plasmonic-slot': (p) => { const h = si(p, 'h_core'); return [0, -0.4 * h, 0.9 * h, 1.3 * h]; },
	// half core and guided field
	'ln-strip-backward-phase-matching': () => [0, -0.9e-6, 1.6e-6, 1.1e-6],
	// the four rings, both sides of the metal
	'octagon-spiral-rings': (p) => { const w = si(p, 'w'), s = si(p, 's'), r = 0.5 * si(p, 'kring') * (si(p, 'di') + 7 * w + 6 * s) + 5 * w; return [0, -0.4 * r, r, 0.4 * r]; },
	// centre conductor (right half), gap and crystal of the first of the four sections
	'rutile-cpw-quarter-wave': (p) => { const x = si(p, 'w') / 2 + 5 * si(p, 's'); return [0, -0.6 * x, x, 0.3 * x]; },
	// the laser coupon, the attach layers and the top of the substrate
	'laser-coupon-on-substrate': () => [-20e-6, -20e-6, 46e-6, 8e-6],
	// fingers, nitride, oxide and silicon with the top of the wafer (one period wide)
	'aln-on-soi-surface-waves': (p) => { const q = si(p, 'p'); return [0, -(si(p, 't_aln') + si(p, 't_ox') + si(p, 't_si') + si(p, 't_box')), q, 2 * si(p, 't_al')]; },
	// core and guided field of the bent strip
	'si-ring-tight-bend': (p) => { const w = si(p, 'w_core'); return [-1.6 * w, -1.2 * w, 1.6 * w, 1.6 * w]; },
	// heaters: the guides or the ring, the heater above and the top of the wafer
	'folded-spiral-heater-switch': () => [-75e-6, -45e-6, 75e-6, 6e-6],
	'silicon-spiral-heater-switch': () => [-12e-6, -8e-6, 12e-6, 4e-6],
	'thick-silicon-rib-heater': () => [-14e-6, -10e-6, 14e-6, 4e-6],
	'polymer-heater-sinusoidal': (p) => { const h = si(p, 'H'); return [0, 0, 1.6 * h, h]; },
	'graphene-heater-ring': (p) => { const r = si(p, 'R0'); return [0, -0.8 * r, 2 * r, 0.12 * r]; },
	'sic-ring-heater': (p) => { const r = si(p, 'R0'); return [0.6 * r, -0.4 * r, 1.4 * r, 0.12 * r]; },
	// one electrode gap with the guide in it
	'visible-ln-mzm-oxide-gap': (p) => { const g = si(p, 'g'), x = si(p, 'ws') / 2 + g / 2; return [x - 0.8 * g, -0.45 * g, x + 0.8 * g, 0.5 * g]; },
	'nitride-loaded-ln-mzm': (p) => { const g = si(p, 'g'), x = si(p, 'ws') / 2 + g / 2; return [x - 0.8 * g, -0.45 * g, x + 0.8 * g, 0.5 * g]; }
};

/**
 * Symmetry mirroring of a 2D view (display only; DevLog-015 s.1.1 item 7). `planes`: the model's symmetry planes
 * (x = 0 and / or y = 0, from its BCs or its axis). `parity(field, comp)` gives the sign of the field under the
 * reflection across each plane, [sx, sy] (1 even, -1 odd), or null when the field has no stated parity (then the view
 * is not mirrored). comp -1 = magnitude.
 */
export interface MirrorDef { planes: { x: boolean; y: boolean }; tip: string; parity(field: string, comp: number): [number, number] | null }
export const MIRROR: Record<string, MirrorDef> = {
	'kirsch-plate': {
		planes: { x: true, y: true },
		tip: 'Full plate drawn from the quarter model by mirroring across its symmetry planes x = 0 and y = 0 (roller BCs sym_x, sym_y). sxy and u_x / u_y change sign under the matching reflection; the other stresses and magnitudes do not',
		parity: (f, c) => {
			if (f === 'u') return c === 0 ? [-1, 1] : c === 1 ? [1, -1] : [1, 1];
			if (f === 'sxy') return [-1, -1];
			return ['sxx', 'syy', 'szz', 'mises'].includes(f) ? [1, 1] : null;
		}
	},
	'helmholtz-coil': {
		planes: { x: true, y: false },
		tip: 'Section through the axis: the axisymmetric (r, z) solution mirrored to r < 0. Br and A_phi change sign across the axis (radial and azimuthal directions reverse); |B| and Bz do not; field lines are contours of r A_phi',
		parity: (f) => (f === 'Br' || f === 'A_phi' ? [-1, 1] : f === 'normB' || f === 'Bz' ? [1, 1] : null)
	}
};

/** Section of a round cavity: at the angle opposite, a mode of order m has (-1)^m times the same components. */
export const cavityMirror = (m: number): MirrorDef => ({
	planes: { x: true, y: false },
	tip: 'Full section through the axis: the solved half is mirrored at the axis. A mode of order m around the axis has opposite fields on the two sides when m is odd',
	parity: (f, c) => { const k = m % 2 ? -1 : 1; return f !== 'E_rphiz' ? null : c === -1 ? [1, 1] : [k, k]; }
});

/**
 * Full-accuracy sequence per hero (post/accuracy.ts): the quantity whose discretization error is estimated and the
 * paired case metric whose tolerance it is compared with. The cavity Play view solves cylinder-cavity-axisym (RF-21).
 */
export const ACCURACY: Record<string, AccuracyDef> = {
	'kirsch-plate': { metric: 'K_t', quantity: { headline: 'kt' }, label: 'kt' },
	'heat-plate-fin': { metric: 'T_E', quantity: { headline: 'T_E' }, label: 'T_E' },
	'helmholtz-coil': { metric: 'B_center', quantity: { headline: 'B_center' }, label: 'B_center' },
	'si-rib-waveguide': { metric: 'neff_fund_vs_t_slab', quantity: { scalar: 'neff_0' }, label: 'neff_0' },
	'cylinder-cavity': { metric: 'f_TM010', quantity: { eigen: true }, label: 'f' },
	'box-acoustics': { metric: 'f_mode1', quantity: { eigen: true }, label: 'f' }
};

/** Plain names of the fields in the picture. */
export const FIELD_WORDS: Record<string, Record<string, string>> = {
	'heat-plate-fin': { T: 'Temperature' },
	'kirsch-plate': { u: 'Displacement', sxx: 'Stress along x', syy: 'Stress along y', sxy: 'Shear stress', szz: 'Stress through', mises: 'Von Mises stress', s1: 'Largest stress', s2: 'Smallest stress' },
	'helmholtz-coil': { A_phi: 'Vector potential', Br: 'Field outwards', Bz: 'Field along axis', normB: 'Field strength' },
	'si-rib-waveguide': { Ex: 'E sideways', Ey: 'E upwards', Ez: 'E along guide', Hx: 'H sideways', Hy: 'H upwards', Hz: 'H along guide', normE: 'E strength' },
	'cylinder-cavity': { E_rphiz: 'Electric field', E_nodal: 'Electric field' },
	'box-acoustics': { p: 'Sound pressure' }
};

/** Probe-relative contour band per hero (display only): field contours at probe value x (1 -/+ rel). */
export const BAND: Record<string, { probe: string; field: string; rel: number; tip: string }> = {
	'helmholtz-coil': { probe: 'B_center', field: 'normB', rel: 0.01, tip: 'Uniform region: yellow contours where |B| = B_center x (1 -/+ 1 %); |B| stays within 1 % of the centre value between them around the centre (B_center is the probe result at r = z = 0)' }
};
