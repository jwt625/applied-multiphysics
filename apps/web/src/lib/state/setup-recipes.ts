// SPDX-License-Identifier: GPL-3.0-or-later
// What each physics and each study starts with on the start page: the conditions without which it has no solution, their
// example values (round numbers, no data), and the first plot. `$` in a plotted expression is the id of the physics.
import type { O } from './edit-base.ts';
import type { Space } from './new-model.ts';
import type { Shape } from './setup-shapes.ts';

export interface Example { name: string; value: number; unit: string; /** what it is, as shown in the form */ label: string }
export interface Choice { space: Space; shape: Shape; physics: string[]; couplings: string[]; study: string }
export interface Recipe { values: Example[]; settings?: O; select?: string[]; bcs: O[]; plots: Array<{ label: string; items: O[] }> }

const x = (name: string, value: number, unit: string, label: string): Example => ({ name, value, unit, label });
const fed = (c: Choice, coupling: string) => c.couplings.includes(coupling);
const size = (c: Choice, s: string) => { const n = c.space === '3d' ? ['x', 'y', 'z'] : c.space === '2d-axisym' ? ['r', 'z'] : ['x', 'y']; return `sqrt(${n.map((k) => `$.${s}.${k}^2`).join(' + ')})`; };

export const RECIPES: Readonly<Record<string, (c: Choice) => Recipe>> = {
	heat: (c) => {
		// a body heated from within is cooled at both ends
		const own = !fed(c, 'joule-heating');
		const from = c.study === 'time';
		return {
			...(from ? { settings: { T0: 'T_0' } } : {}),
			values: [...(from ? [x('T_0', 300, 'K', 'Temperature at the start')] : []), ...(own ? [x('T_hot', 350, 'K', 'Hot side')] : []), x('T_cold', 300, 'K', own ? 'Cold side' : 'Temperature of the ends')],
			bcs: own ? [{ id: 'hot', type: 'temperature', select: c.shape.parts.a, settings: { T: 'T_hot' } }, { id: 'cold', type: 'temperature', select: c.shape.parts.b, settings: { T: 'T_cold' } }]
				: [{ id: 'cold', type: 'temperature', select: [...c.shape.parts.a, ...c.shape.parts.b], settings: { T: 'T_cold' } }],
			plots: [{ label: 'Temperature', items: [{ type: 'surface', expr: '$.T', unit: 'K' }] }],
		};
	},
	elastic: (c) => ({
		values: fed(c, 'thermal-expansion') ? [] : [x('p_load', 1, 'MPa', 'Pressure on the load side')],
		settings: { model: c.space === '3d' ? '3d' : c.space === '2d-axisym' ? 'axisym' : 'plane-strain' },
		bcs: [{ id: 'held', type: 'fixed', select: c.shape.parts.a }, ...(fed(c, 'thermal-expansion') ? [] : [{ id: 'load', type: 'pressure', select: c.shape.parts.b, settings: { p: 'p_load' } }])],
		plots: [{ label: 'Displacement', items: [{ type: 'surface', expr: size(c, 'u'), unit: 'um' }, { type: 'deformation', expr: '$.u', scale: 'auto' }] }],
	}),
	currents: (c) => ({
		values: [x('V_0', 20, 'mV', 'Voltage')],
		bcs: [{ id: 'ground', type: 'ground', select: c.shape.parts.a }, { id: 'voltage', type: 'potential', select: c.shape.parts.b, settings: { V: 'V_0' } }],
		plots: [{ label: 'Voltage', items: [{ type: 'surface', expr: '$.V', unit: 'mV' }] }],
	}),
	electrostatics: (c) => ({
		values: [x('V_1', 1, 'V', 'Voltage')],
		bcs: [{ id: 'zero_volt', type: 'ground', select: c.shape.parts.a }, { id: 'electrode', type: 'potential', select: c.shape.parts.b, settings: { V: 'V_1' } }],
		plots: [{ label: 'Voltage', items: [{ type: 'surface', expr: '$.V', unit: 'V' }] }],
	}),
};

export const STUDY_SETTINGS: Readonly<Record<string, (c: Choice) => { values: Example[]; settings: O }>> = {
	time: () => ({ values: [x('t_end', 10, 's', 'End time'), x('dt', 0.2, 's', 'Time step')], settings: { start: '0 s', stop: 't_end', dt: 'dt', method: 'bdf2' } }),
	eigen: () => ({ values: [], settings: { nModes: 6 } }),
};

/** Values a physics reads from its materials: each group is met by one of its lists. */
export function needsOf(physics: readonly string[], study: string, couplings: readonly string[] = []): string[][][] {
	const out: string[][][] = [], put = (...g: string[][]) => { if (!out.some((y) => JSON.stringify(y) === JSON.stringify(g))) out.push(g); }, moves = study !== 'stationary';
	for (const p of physics) {
		if (p === 'heat') { put(['k']); if (moves) { put(['rho']); put(['cp']); } }
		if (p === 'elastic') { put(['E', 'nu'], ['C']); if (moves) put(['rho']); }
		if (p === 'currents') put(['sigma'], ['rho_e']);
		if (p === 'electrostatics') put(['eps_r']);
		if (p === 'acoustics') { put(['rho']); put(['c']); }
		if (p === 'em-modes') put(['n'], ['eps_r']);
		if (p === 'emw' || p === 'emw-2d' || p === 'emw-axisym') put(['eps_r'], ['n']);
		if (p === 'moisture') { put(['D_moisture']); put(['C_sat']); }
	}
	if (couplings.includes('thermal-expansion')) put(['alpha']);
	if (couplings.includes('thermo-optic')) put(['dndT']);
	if (couplings.includes('piezoelectric')) put(['e_piezo']);
	return out;
}

/** library materials in the order they are taken, each with what it has: the first one that has all is the default */
const USUAL: ReadonlyArray<[string, readonly string[]]> = [
	['aluminum', ['k', 'rho', 'cp', 'E', 'nu', 'alpha', 'rho_e']],
	['fused-silica', ['k', 'rho', 'cp', 'E', 'nu', 'alpha', 'eps_r', 'n', 'dndT']],
	['pzt-4', ['rho', 'eps_r', 'C', 'e_piezo']],
	['air', ['rho', 'c', 'k', 'cp', 'n']],
];
export const fits = (needs: string[][][], has: (p: string) => boolean): string[] => needs.filter((g) => !g.some((l) => l.every(has))).map((g) => (g[0]!.filter((p) => !has(p)).join(', ')));
export function MATERIAL_CHOICE(c: Choice): { values: Example[]; materials: O[] } | null {
	const needs = needsOf(c.physics, c.study, c.couplings);
	if (!c.physics.length) return null;
	const id = USUAL.find(([, has]) => !fits(needs, (p) => has.includes(p)).length)?.[0];
	return { values: [x('T_mat', 300, 'K', 'Temperature of the values')], materials: [{ id: 'mat1', ...(id ? { ref: `materials/${id}`, T: 'T_mat' } : {}), select: c.shape.bodies }] };
}
