// SPDX-License-Identifier: GPL-3.0-or-later
// What each physics and each study starts with on the start page: the conditions without which it has no solution, their
// example values (round numbers, no data), and the first plot. `$` in a plotted expression is the id of the physics.
import type { O } from './edit-base.ts';
import type { Space } from './new-model.ts';
import type { Shape } from './setup-shapes.ts';

export interface Example { name: string; value: number; unit: string; /** what it is, as shown in the form */ label: string }
export interface Choice { space: Space; shape: Shape; physics: string[]; couplings: string[]; study: string }
export interface Recipe { values: Example[]; settings?: O; select?: string[]; bcs: O[]; plots: Array<{ label: string; /** a line graph instead of a picture */ line?: true; steps?: unknown; items: O[] }> }
/** a sentence instead of a recipe: why this choice has no default that can be solved */
type Make = (c: Choice) => Recipe | string;

const x = (name: string, value: number, unit: string, label: string): Example => ({ name, value, unit, label });
const fed = (c: Choice, coupling: string) => c.couplings.includes(coupling);
const size = (c: Choice, s: string) => { const n = c.space === '3d' ? ['x', 'y', 'z'] : c.space === '2d-axisym' ? ['r', 'z'] : ['x', 'y']; return `sqrt(${n.map((k) => `$.${s}.${k}^2`).join(' + ')})`; };
const surf = (expr: string, unit: string, more: O = {}): O => ({ type: 'surface', expr, unit, ...more });
const swing = { colormap: 'balance' };
const bent = (expr: string): O => ({ type: 'deformation', expr, scale: 'auto' });
const outside = (c: Choice) => [...c.shape.parts.a, ...c.shape.parts.b, ...c.shape.parts.side];
/** a crystal that turns voltage into movement has its axis from one electrode to the other */
const ALONG = { x: { x: [0, 0, 1], y: [1, 0, 0] }, y: { y: [0, 0, 1], x: [1, 0, 0] }, z: { z: [0, 0, 1], x: [1, 0, 0] } } as const;
const N_MODES = 6;
/** the last moment of a study in time; the first of several modes; of bands the first one at the end of the path, for at its start a solid only shifts */
const last = (c: Choice) => (c.study === 'time' ? { steps: 'last' } : c.study === 'bands' ? { steps: N_MODES } : ['eigen', 'mode'].includes(c.study) ? { steps: 'first' } : {});
/** bodies of a solid and a fluid that act on each other */
const wet = (c: Choice) => fed(c, 'acoustic-structure');
const TWO = 'needs a solid and a fluid body: take the shape Two layers';
/** a pair of flat faces opposite each other, through which a cell repeats */
const pair = (c: Choice): string[] | null => c.shape.repeats ?? null;
const CELL = 'needs a shape with two flat faces opposite each other';
/** frequency at which the shape, taken as a guide with metal walls from one end to the other, carries one wave */
const guided = (c: Choice) => (c.shape.like === 'two' ? 5 : 10);
const search = (c: Choice): Example => x('f_s', guided(c), 'GHz', 'Look for waves near');

export const RECIPES: Readonly<Record<string, Make>> = {
	heat: (c) => {
		// a body heated from within is cooled at both ends
		const own = !fed(c, 'joule-heating'), from = c.study === 'time', beat = c.study === 'frequency';
		return {
			...(from ? { settings: { T0: 'T_0' } } : {}),
			values: [...(from ? [x('T_0', 300, 'K', 'Temperature at the start')] : []), ...(own ? [x('T_hot', 350, 'K', 'Hot side')] : []), ...(beat ? [x('dT', 10, 'K', 'Swing of the hot side')] : []), x('T_cold', 300, 'K', own ? 'Cold side' : 'Temperature of the ends')],
			bcs: own ? [{ id: 'hot', type: 'temperature', select: c.shape.parts.a, settings: { T: 'T_hot', ...(beat ? { amplitude: 'dT' } : {}) } }, { id: 'cold', type: 'temperature', select: c.shape.parts.b, settings: { T: 'T_cold' } }]
				: [{ id: 'cold', type: 'temperature', select: [...c.shape.parts.a, ...c.shape.parts.b], settings: { T: 'T_cold' } }],
			plots: [beat ? { label: 'Swing of the temperature', items: [surf('$.T_abs', 'K')] } : { label: 'Temperature', ...last(c), items: [surf('$.T', 'K')] }],
		};
	},
	elastic: (c) => {
		if (wet(c) && c.shape.bodies.length < 2) return TWO;
		if (wet(c) && fed(c, 'piezoelectric')) return 'no example of a piezoelectric solid in a fluid here';
		if (c.study === 'frequency' && c.space === '2d-axisym') return 'a solid at a frequency is solved in 2D and 3D, not axisymmetric';
		if (c.study === 'frequency' && fed(c, 'thermal-expansion')) return 'thermal expansion starts from a steady state or a study in time';
		if (c.space === '2d-axisym' && fed(c, 'piezoelectric')) return 'the piezoelectric effect is solved in 2D and 3D, not axisymmetric';
		if (fed(c, 'optomechanical')) return 'no example of this coupling here; models with it are in the library';
		const settings = { model: c.space === '3d' ? '3d' : c.space === '2d-axisym' ? 'axisym' : 'plane-strain', ...(fed(c, 'piezoelectric') ? { crystals: [{ material: 'mat1', ...structuredClone(ALONG[c.shape.axis]) }] } : {}) }, driven = c.study === 'frequency';
		if (c.study === 'bands') {
			const two = pair(c);
			return two ? { values: [], settings, bcs: [{ id: 'cell', type: 'periodic', select: two }], plots: [{ label: 'Movement of the first wave', ...last(c), items: [surf(fed(c, 'piezoelectric') ? '$.normu' : '$.normU', 'm'), bent('$.u_re')] }] } : CELL;
		}
		// what another physics already loads is held at one end only
		const load = c.study !== 'eigen' && !['thermal-expansion', 'moisture-swelling', 'piezoelectric', 'acoustic-structure'].some((k) => fed(c, k));
		return {
			values: load ? [x('p_load', 1, 'MPa', 'Pressure on the load side')] : [], settings, ...(wet(c) ? { select: [c.shape.bodies[0]!] } : {}),
			bcs: [{ id: 'held', type: 'fixed', select: c.shape.parts.a }, ...(load ? [{ id: 'load', type: 'pressure', select: c.shape.parts.b, settings: { p: 'p_load' } }] : [])],
			plots: [driven ? { label: 'Displacement, amplitude', items: [surf('$.normu', 'um'), bent('$.u_re')] }
				: c.study === 'eigen' ? { label: 'Shape of the first mode', ...last(c), items: [surf(size(c, 'u'), 'm'), bent('$.u')] }
				: { label: 'Displacement', ...last(c), items: [surf(size(c, 'u'), 'um'), bent('$.u')] }],
		};
	},
	currents: (c) => ({
		values: [x('V_0', 20, 'mV', 'Voltage')],
		bcs: [{ id: 'ground', type: 'ground', select: c.shape.parts.a }, { id: 'voltage', type: 'potential', select: c.shape.parts.b, settings: { V: 'V_0' } }],
		plots: [{ label: 'Voltage', items: [surf('$.V', 'mV')] }],
	}),
	electrostatics: (c) => {
		const still = c.study === 'eigen' || c.study === 'bands';
		return {
			values: still ? [] : [x('V_1', 1, 'V', 'Voltage')],
			// both electrodes joined by a wire: the vibrations of a body in short circuit
			bcs: still ? [{ id: 'zero_volt', type: 'ground', select: [...c.shape.parts.a, ...c.shape.parts.b] }]
				: [{ id: 'zero_volt', type: 'ground', select: c.shape.parts.a }, { id: 'electrode', type: fed(c, 'piezoelectric') ? 'terminal' : 'potential', select: c.shape.parts.b, settings: { V: 'V_1' } }],
			plots: [{ label: 'Voltage', ...last(c), items: [surf(c.study === 'frequency' || c.study === 'bands' ? '$.V_abs' : '$.V', 'V')] }],
		};
	},
	acoustics: (c) => {
		if (wet(c) && c.shape.bodies.length < 2) return TWO;
		if (c.study === 'frequency' && c.space !== '2d' && !wet(c)) return 'sound at a frequency is solved in 2D only; its modes in every space';
		const rings = c.study === 'eigen', select = wet(c) ? { select: [c.shape.bodies[1]!] } : {};
		// the open end holds the pressure at 0; all other sides are hard by themselves
		if (rings) return { values: [], ...select, bcs: [{ id: 'open', type: 'pressure', select: c.shape.parts.b, settings: { p: '0 Pa' } }], plots: [{ label: 'Pressure of the first mode', ...last(c), items: [surf('$.p', 'Pa', swing)] }] };
		return { values: [x('p_0', 1, 'Pa', 'Sound pressure')], ...select, bcs: [{ id: 'source', type: 'pressure', select: wet(c) ? c.shape.parts.b : c.shape.parts.a, settings: { p: 'p_0' } }], plots: [{ label: 'Sound pressure, amplitude', items: [surf('$.p_abs', 'Pa')] }] };
	},
	magnetostatics: (c) => ({
		values: [x('I_0', 100, 'A', 'Current')],
		bcs: [{ id: 'coil', type: 'coil-current', select: [c.shape.bodies[0]!], settings: { turns: 1, current: 'I_0' } }, { id: 'far', type: 'magnetic-insulation', select: outside(c) }],
		plots: [{ label: 'Magnetic flux density', items: [surf('$.normB', 'mT')] }],
	}),
	'em-modes': (c) => (fed(c, 'thermo-optic') || fed(c, 'electro-optic') ? 'no example of this coupling here; models with it are in the library'
		: { values: [], bcs: [{ id: 'metal', type: 'pec', select: outside(c) }], plots: [{ label: 'Electric field of the first mode', ...last(c), items: [surf('$.normE', 'V/m')] }] }),
	emw: (c) => {
		if (c.study === 'bands') {
			const two = pair(c);
			return two ? { values: [], bcs: [{ id: 'cell', type: 'periodic', select: two }, { id: 'metal', type: 'pec', select: outside(c).filter((f) => !two.includes(f)) }], plots: [{ label: 'Electric field of the first wave', ...last(c), items: [surf('$.normE', 'V/m')] }] } : CELL;
		}
		if (c.study === 'eigen') return { values: [], bcs: [{ id: 'metal', type: 'pec', select: outside(c) }], plots: [{ label: 'Electric field of the first mode', ...last(c), items: [surf(size(c, 'E_nodal'), 'V/m')] }] };
		const mode = c.shape.like === 'round' ? 'numeric' : 'rectangular';
		return {
			values: [],
			bcs: [{ id: 'wave_in', type: 'port', select: c.shape.parts.a, settings: { mode, excite: true } }, { id: 'wave_out', type: 'port', select: c.shape.parts.b, settings: { mode } }, { id: 'metal', type: 'pec', select: c.shape.parts.side }],
			plots: [{ label: 'Electric field, amplitude', items: [surf('$.normE', 'V/m')] }],
		};
	},
	'emw-2d': (c) => {
		const settings = { polarization: 'TM' }, plots = [{ label: 'Electric field', ...last(c), items: [surf('$.Ez_re', 'V/m', swing)] }];
		if (c.study === 'bands') {
			const two = pair(c);
			return two ? { values: [], settings, bcs: [{ id: 'cell', type: 'periodic', select: two }, { id: 'metal', type: 'pec', select: outside(c).filter((f) => !two.includes(f)) }], plots } : CELL;
		}
		if (c.study === 'eigen') return { values: [], settings, bcs: [{ id: 'metal', type: 'pec', select: outside(c) }], plots };
		// round: a plane wave meets a metal post and leaves through the outer edge
		if (c.shape.like === 'round') return {
			values: [x('E_0', 1, 'V/m', 'Field of the incoming wave')], settings,
			bcs: [{ id: 'incoming', type: 'plane-wave', select: c.shape.bodies, settings: { direction: '0 deg', amplitude: 'E_0' } }, { id: 'metal', type: 'pec', select: c.shape.parts.a }, { id: 'open', type: 'scattering', select: c.shape.parts.b }], plots,
		};
		return { values: [], settings, bcs: [{ id: 'wave_in', type: 'port', select: c.shape.parts.a, settings: { excite: true } }, { id: 'wave_out', type: 'port', select: c.shape.parts.b }, { id: 'metal', type: 'pec', select: c.shape.parts.side }], plots };
	},
	'emw-axisym': (c) => ({
		values: [], settings: { azimuthal: [0, 1] }, bcs: [{ id: 'metal', type: 'pec', select: outside(c) }],
		plots: [{ label: 'Electric field of the first mode', ...last(c), items: [surf('sqrt($.E_rphiz.r^2 + $.E_rphiz.phi^2 + $.E_rphiz.z^2)', 'V/m')] }],
	}),
	// -div(grad u) = E u with u = 0 at the edge: the vibrations of a drum of this shape
	equation: (c) => ({ values: [], settings: { parts: [{ select: c.shape.bodies, c: { re: 1 }, d: { re: 1 } }] }, bcs: [{ id: 'edge', type: 'zero', select: outside(c) }], plots: [{ label: 'First solution', ...last(c), items: [surf('$.u_re', '1', swing)] }] }),
	circuit: (c) => ({
		values: [x('V_s', 1, 'V', 'Voltage of the source'), x('R_1', 50, 'ohm', 'Resistor'), x('C_1', 1, 'nF', 'Capacitor')],
		settings: { elements: [{ id: 'source', between: ['in', 'gnd'], V: 'V_s' }, { id: 'R1', between: ['in', 'out'], R: 'R_1' }, { id: 'C1', between: ['out', 'gnd'], C: 'C_1' }] },
		bcs: [{ id: 'node_out', type: 'circuit-node', select: c.shape.bodies, settings: { node: 'out' } }],
		plots: [{ label: 'Voltage of the drawn part against frequency', line: true, items: [{ type: 'global', expr: '$.V_out_abs', unit: 'V' }] }, { label: 'Voltage, amplitude', items: [surf('$.V_abs', 'V')] }],
	}),
	semiconductor: (c) => ({
		values: [x('N_d', 1e15, '1/cm^3', 'Donors'), x('V_a', 0.1, 'V', 'Voltage')],
		settings: { doping: [{ select: c.shape.bodies, type: 'donor', N: 'N_d' }], mobility: { kind: 'low-field', donor: 'phosphorus' } },
		bcs: [{ id: 'zero_volt', type: 'contact', select: c.shape.parts.a, settings: { V: '0 V' } }, { id: 'anode', type: 'contact', select: c.shape.parts.b, settings: { V: 'V_a' } }],
		plots: [{ label: 'Potential', items: [surf('$.psi', 'V')] }],
	}),
	moisture: (c) => ({
		values: [x('w_wet', 1, '1', 'Moisture of the wet side'), x('w_dry', 0, '1', 'Moisture of the dry side')],
		bcs: [{ id: 'wet', type: 'saturation', select: c.shape.parts.a, settings: { w: 'w_wet' } }, { id: 'dry', type: 'saturation', select: c.shape.parts.b, settings: { w: 'w_dry' } }],
		plots: [{ label: 'Moisture', ...last(c), items: [surf('$.w', '1')] }],
	}),
	hyperelastic: (c) => ({
		values: [x('u_b', 1, 'mm', 'Movement of the moved side')], settings: { model: 'plane-strain' },
		bcs: [{ id: 'held', type: 'fixed', select: c.shape.parts.a }, { id: 'moved', type: 'displacement', select: c.shape.parts.b, settings: { uy: 'u_b' } }],
		plots: [{ label: 'Displacement', items: [surf('$.normu', 'mm'), bent('$.u')] }],
	}),
};

const WAVES = ['emw', 'emw-2d', 'emw-axisym'], PATH = (v: number) => ({ label: v ? '0.5' : '0', k: [v] });
export const STUDY_SETTINGS: Readonly<Record<string, (c: Choice) => { values: Example[]; settings: O }>> = {
	time: () => ({ values: [x('t_end', 10, 's', 'End time'), x('dt', 0.2, 's', 'Time step')], settings: { start: '0 s', stop: 't_end', dt: 'dt', method: 'bdf2' } }),
	eigen: (c) => (c.physics.some((p) => WAVES.includes(p)) ? { values: [search(c)], settings: { nModes: N_MODES, shift: 'f_s' } } : { values: [], settings: { nModes: N_MODES } }),
	mode: () => ({ values: [x('lambda_0', 30, 'mm', 'Wavelength in vacuum')], settings: { wavelength: 'lambda_0', nModes: 2 } }),
	bands: () => ({ values: [], settings: { kPath: [PATH(0), PATH(0.5)], interpolate: 4, nBands: N_MODES } }),
	frequency: (c) => {
		const p = c.physics, f = p.some((t) => WAVES.includes(t)) ? x('f', guided(c), 'GHz', 'Frequency') : p.includes('circuit') ? x('f', 1, 'MHz', 'Frequency') : p.includes('heat') ? x('f', 0.1, 'Hz', 'Frequency') : x('f', 1, 'kHz', 'Frequency');
		// what a circuit does shows in how it answers to several frequencies
		return { values: [f], settings: { values: p.includes('circuit') ? [0.1, 0.3, 1, 2, 3, 5, 10, 30].map((k) => (k === 1 ? 'f' : `${k}*f`)) : ['f'] } };
	},
};

/** Values a physics reads from its materials: each group is met by one of its lists. */
export function needsOf(physics: readonly string[], study: string, couplings: readonly string[] = []): string[][][] {
	const out: string[][][] = [], put = (...g: string[][]) => { if (!out.some((y) => JSON.stringify(y) === JSON.stringify(g))) out.push(g); }, moves = study !== 'stationary' && study !== 'mode', electric = couplings.includes('piezoelectric');
	for (const p of physics) {
		if (p === 'heat') { put(['k']); if (moves) { put(['rho']); put(['cp']); } }
		if (p === 'elastic') { if (electric) put(['C']); else put(['E', 'nu'], ['C']); if (moves && !physics.includes('heat')) put(['rho']); }
		if (p === 'currents') put(['sigma'], ['rho_e']);
		if (p === 'electrostatics') put(['eps_r']);
		if (p === 'acoustics') { put(['rho']); put(['c']); }
		if (p === 'magnetostatics') put(['mu_r']);
		if (p === 'em-modes') put(['n'], ['eps_r']);
		if (WAVES.includes(p)) put(['eps_r'], ['n']);
		if (p === 'semiconductor') { put(['eps_r']); put(['mobility_low_field']); }
		if (p === 'moisture') { put(['D_moisture']); put(['C_sat']); }
		if (p === 'hyperelastic') { put(['C10']); put(['C01']); put(['bulk_modulus']); }
	}
	if (couplings.includes('thermal-expansion')) put(['alpha']);
	if (couplings.includes('thermo-optic')) put(['dndT']);
	if (couplings.includes('electro-optic')) put(['r_eo']);
	if (couplings.includes('moisture-swelling')) put(['beta_moisture']);
	if (electric) put(['e_piezo']);
	return out;
}

/** Vacuum is no material of the library: its two values are 1 by definition. */
export const VACUUM: Readonly<Record<string, number>> = { eps_r: 1, mu_r: 1 };
export const VACUUM_ID = 'vacuum';
export const VACUUM_ORIGIN = { basis: 'standard', source: 'By definition of vacuum' } as const;
/** materials in the order they are taken, each with what it has: the first one that has all is the default */
export const USUAL: ReadonlyArray<[string, readonly string[]]> = [
	['aluminum', ['k', 'rho', 'cp', 'E', 'nu', 'alpha', 'rho_e']],
	['fused-silica', ['k', 'rho', 'cp', 'E', 'nu', 'alpha', 'eps_r']],
	['', Object.keys(VACUUM)],
	['silicon', ['k', 'rho', 'cp', 'E', 'nu', 'C', 'alpha', 'eps_r', 'mobility_low_field']],
	['pzt-4', ['rho', 'eps_r', 'C', 'e_piezo']],
	['air', ['rho', 'c', 'k', 'cp']],
];
export const fits = (needs: string[][][], has: (p: string) => boolean): string[] => needs.filter((g) => !g.some((l) => l.every(has))).map((g) => (g[0]!.filter((p) => !has(p)).join(', ')));

/** who needs what on which bodies: a solid and a fluid stand apart, else one material for all */
const groups = (c: Choice): Array<{ needs: string[][][]; select: string[] }> => (wet(c) && c.shape.bodies.length > 1
	? [{ needs: needsOf(c.physics.filter((p) => p !== 'acoustics'), c.study, c.couplings), select: [c.shape.bodies[0]!] }, { needs: needsOf(['acoustics'], c.study), select: [c.shape.bodies[1]!] }]
	: [{ needs: needsOf(c.physics, c.study, c.couplings), select: c.shape.bodies }]);
/** electromagnetic waves start in an empty guide or box */
const usual = (needs: string[][][], physics: readonly string[]) => { const ok = USUAL.filter(([, has]) => !fits(needs, (p) => has.includes(p)).length).map(([id]) => id); return ok.includes('') && physics.some((p) => p === 'em-modes' || WAVES.includes(p)) ? '' : ok[0]; };

/** ids of the usual materials of a choice, '' = vacuum */
export const usualOf = (c: Choice): Array<string | undefined> => groups(c).filter((g) => g.needs.length).map((g) => usual(g.needs, c.physics));
/** The materials of a choice: `chosen` for all bodies, or the usual ones ('') */
export function MATERIAL_CHOICE(c: Choice, chosen = ''): { values: Example[]; materials: O[]; origins: Record<string, O> } | null {
	const G = (chosen ? [{ needs: needsOf(c.physics, c.study, c.couplings), select: c.shape.bodies }] : groups(c)).filter((g) => g.needs.length);
	if (!G.length) return null;
	const ids = chosen ? [chosen === VACUUM_ID ? '' : chosen] : usualOf(c), origins: Record<string, O> = {};
	const materials = G.map((g, i): O => {
		const id = `mat${i + 1}`;
		if (ids[i] !== '') return { id, ...(ids[i] ? { ref: `materials/${ids[i]}`, T: 'T_mat' } : {}), select: g.select };
		for (const p of Object.keys(VACUUM)) origins[`materials.${id}.override.${p}`] = { ...VACUUM_ORIGIN };
		return { id, label: 'Vacuum', override: { ...VACUUM }, select: g.select };
	});
	return { values: ids.some((i) => i) ? [x('T_mat', 300, 'K', 'Temperature of the values')] : [], materials, origins };
}

/** names of material values in words */
export const PLAIN: Readonly<Record<string, string>> = {
	k: 'thermal conductivity', rho: 'density', cp: 'heat capacity', E: "Young's modulus", nu: "Poisson's ratio", C: 'stiffness', alpha: 'thermal expansion', sigma: 'conductivity', rho_e: 'resistivity', eps_r: 'permittivity', mu_r: 'permeability', c: 'speed of sound', n: 'refractive index',
	dndT: 'change of the index with temperature', r_eo: 'electro-optic coefficients', e_piezo: 'piezoelectric coefficients', mobility_low_field: 'carrier mobility', D_moisture: 'moisture diffusivity', C_sat: 'moisture at saturation', beta_moisture: 'swelling by moisture', C10: 'rubber constants C10', C01: 'C01', bulk_modulus: 'bulk modulus'
};
/** Why the defaults of a choice cannot be solved ('' = they can): said at the choice, before it is made. */
export function lackOf(c: Choice): string {
	const say = (names: string) => names.split(', ').map((n) => PLAIN[n] ?? n).join(', ');
	for (const p of c.physics) { const r = RECIPES[p]?.(c); if (typeof r === 'string') return r; if (!r) return 'no example values for it'; }
	for (const g of groups(c)) if (usual(g.needs, c.physics) === undefined) {
		const none = fits(g.needs, (p) => USUAL.some(([, has]) => has.includes(p)));
		return none.length ? `the library has no material with ${none.map(say).join(', ')}` : `no material of the library has all of ${g.needs.map((n) => n.map((l) => l.map((q) => PLAIN[q] ?? q).join(' and ')).join(' or ')).join(', ')}`;
	}
	return '';
}
