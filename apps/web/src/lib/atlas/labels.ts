// SPDX-License-Identifier: GPL-3.0-or-later
// Plain names, symbols and display units of the collected properties, and the short class of a form and process.
import type { IconName } from '../icons/map.ts';

type Def = [name: string, symbol: string, group: string, unit?: string];
export const GROUPS = ['Optical', 'Thermal', 'Mechanical', 'Electrical', 'Coupling', 'Semiconductor', 'Process', 'Other'] as const;
/** icons of the group headings (lib/icons); Other has none */
export const GROUP_ICONS: Readonly<Partial<Record<(typeof GROUPS)[number], IconName>>> = {
	Optical: 'optical', Thermal: 'heat', Mechanical: 'elastic', Electrical: 'currents', Coupling: 'couple-both', Semiconductor: 'semiconductor', Process: 'process',
};

/** display unit '' = as stored */
const DEFS: Record<string, Def> = {
	n: ['Refractive index', 'n', 'Optical', '1'],
	kappa: ['Extinction coefficient', 'k', 'Optical', '1'],
	dndT: ['Thermo-optic coefficient', 'dn/dT', 'Optical', '1/K'],
	n_ratio: ['Refractive index relative to fused silica', 'n / n0', 'Optical', '1'],
	k: ['Thermal conductivity', 'k', 'Thermal', 'W/(m*K)'],
	k_eff: ['Effective thermal conductivity, with boundary resistance', 'k eff', 'Thermal', 'W/(m*K)'],
	k_ratio: ['Thermal conductivity ratio', 'k ratio', 'Thermal', '1'],
	cp: ['Specific heat capacity', 'cp', 'Thermal', 'J/(kg*K)'],
	rho_cp: ['Volumetric heat capacity', 'rho cp', 'Thermal', 'J/(m^3*K)'],
	alpha: ['Thermal expansion coefficient', 'alpha', 'Thermal', 'ppm/K'],
	alpha_inf: ['Thermal expansion, high-temperature limit', 'alpha inf', 'Thermal', 'ppm/K'],
	Tg: ['Glass transition temperature', 'Tg', 'Thermal', 'K'],
	rho: ['Density', 'rho', 'Mechanical', 'kg/m^3'],
	rho_ratio: ['Density ratio', 'rho ratio', 'Mechanical', '1'],
	specific_gravity: ['Specific gravity', 'SG', 'Mechanical', '1'],
	E: ["Young's modulus", 'E', 'Mechanical', 'GPa'],
	nu: ["Poisson's ratio", 'nu', 'Mechanical', '1'],
	G: ['Shear modulus', 'G', 'Mechanical', 'GPa'],
	K_S: ['Bulk modulus', 'K', 'Mechanical', 'GPa'],
	M_biaxial: ['Biaxial modulus', 'E/(1-nu)', 'Mechanical', 'GPa'],
	M_indentation: ['Indentation modulus', 'M', 'Mechanical', 'GPa'],
	E_reduced: ['Reduced modulus from indentation', 'Er', 'Mechanical', 'GPa'],
	E_tangent: ['Tangent modulus', 'Et', 'Mechanical', 'GPa'],
	C: ['Elastic stiffness', 'C', 'Mechanical', 'GPa'],
	C_from_velocity: ['Elastic stiffness from sound velocity', 'C', 'Mechanical', 'GPa'],
	C_T_coefficient: ['Temperature coefficient of stiffness', 'dC/(C dT)', 'Mechanical', 'ppm/K'],
	s_E: ['Elastic compliance', 's', 'Mechanical', '1/TPa'],
	c: ['Speed of sound', 'v', 'Mechanical', 'm/s'],
	tcv: ['Temperature coefficient of sound velocity', 'dv/(v dT)', 'Mechanical', 'ppm/K'],
	sigma_y: ['Yield stress', 'sigma y', 'Mechanical', 'MPa'],
	sigma_y_indentation: ['Yield stress from indentation', 'sigma y', 'Mechanical', 'MPa'],
	sigma_uts: ['Tensile strength', 'sigma u', 'Mechanical', 'MPa'],
	n_hardening: ['Hardening exponent', 'n', 'Mechanical', '1'],
	stress_strain: ['Stress against strain', 'sigma', 'Mechanical', 'MPa'],
	sigma_residual: ['Residual stress', 'sigma 0', 'Mechanical', 'MPa'],
	dsigma_dT_elastic: ['Elastic stress change with temperature', 'dsigma/dT', 'Mechanical', 'MPa/K'],
	T_stress_free: ['Stress-free temperature', 'T0', 'Mechanical', 'K'],
	G_glassy: ['Shear modulus, glassy', 'G0', 'Mechanical', 'MPa'],
	G_rubbery: ['Shear modulus, rubbery', 'G inf', 'Mechanical', 'MPa'],
	G_storage: ['Shear storage modulus', "G'", 'Mechanical', 'MPa'],
	eps_r: ['Relative permittivity', 'eps r', 'Electrical', '1'],
	tan_delta: ['Loss tangent', 'tan d', 'Electrical', '1'],
	mu_r: ['Relative permeability', 'mu r', 'Electrical', '1'],
	sigma: ['Electrical conductivity', 'sigma', 'Electrical', 'S/m'],
	sigma_sheet: ['Sheet conductance', 'sigma s', 'Electrical', 'S'],
	rho_e: ['Electrical resistivity', 'rho', 'Electrical', 'nohm*m'],
	rho_e_ratio_selfanneal: ['Resistivity ratio after self-anneal', 'rho ratio', 'Electrical', '1'],
	tcr: ['Temperature coefficient of resistance', 'TCR', 'Electrical', 'ppm/K'],
	E_bd: ['Breakdown field', 'E bd', 'Electrical', 'MV/cm'],
	E_a: ['Activation energy of conductivity', 'Ea', 'Electrical', 'eV'],
	Q_electromigration: ['Activation energy of electromigration', 'Q', 'Electrical', 'eV'],
	p_pe: ['Photoelastic coefficients', 'p', 'Coupling', '1'],
	r_eo: ['Electro-optic (Pockels) coefficients', 'r', 'Coupling', 'pm/V'],
	e_piezo: ['Piezoelectric stress constants', 'e', 'Coupling', 'C/m^2'],
	e_piezo_eff: ['Effective piezoelectric constant of a film', 'e31,f', 'Coupling', 'C/m^2'],
	d_piezo: ['Piezoelectric strain constants', 'd', 'Coupling', 'pm/V'],
	n_i: ['Intrinsic carrier density', 'ni', 'Semiconductor', '1/cm^3'],
	E_g_0: ['Band gap at 0 K', 'Eg', 'Semiconductor', 'V'],
	N_V: ['Valence band density of states', 'Nv', 'Semiconductor', '1/cm^3'],
	m_n_t: ['Electron mass, transverse', 'mt', 'Semiconductor', '1'],
	m_n_l: ['Electron mass, longitudinal', 'ml', 'Semiconductor', '1'],
	m_p_heavy: ['Heavy hole mass', 'mhh', 'Semiconductor', '1'],
	m_p_light: ['Light hole mass', 'mlh', 'Semiconductor', '1'],
	v_sat_n: ['Electron saturation velocity', 'vsat', 'Semiconductor', 'm/s'],
	v_sat_p: ['Hole saturation velocity', 'vsat', 'Semiconductor', 'm/s'],
	C_auger_n: ['Auger coefficient, two electrons and a hole', 'Cn', 'Semiconductor', 'cm^6/s'],
	C_auger_p: ['Auger coefficient, two holes and an electron', 'Cp', 'Semiconductor', 'cm^6/s'],
	C_auger_ambipolar: ['Auger coefficient, ambipolar', 'Ca', 'Semiconductor', 'cm^6/s'],
	B_rad: ['Radiative recombination coefficient', 'B', 'Semiconductor', 'cm^3/s'],
	tau_extrinsic: ['Extrinsic carrier lifetime', 'tau', 'Semiconductor', 's'],
	Rq_surface: ['Surface roughness, RMS', 'Rq', 'Process', 'nm'],
	Q_diffusion: ['Activation energy of diffusion', 'Q', 'Process', 'eV'],
	deltaD0_diffusion: ['Diffusion prefactor times boundary width', 'd D0', 'Process', 'm^3/s'],
	mu: ['Dynamic viscosity', 'mu', 'Process', 'Pa*s'],
	gel_time: ['Gel time', 't gel', 'Process', 's'],
	cure_shrinkage: ['Cure shrinkage', 'shrinkage', 'Process', '1'],
	filler_mass_fraction: ['Filler mass fraction', 'w', 'Process', '1'],
	filler_size_max: ['Largest filler particle', 'd max', 'Process', 'um'],
};

/** Coefficients that only mean something with their law: family name and the prefix dropped from the coefficient. */
const PARAMS: ReadonlyArray<[RegExp, string]> = [
	[/^n_i_/, 'Intrinsic carrier density'],
	[/^E_g_/, 'Band gap against temperature'],
	[/^dE_g_/, 'Band gap narrowing'],
	[/^N_C_poly_/, 'Conduction band density of states'],
	[/^N_V_poly_/, 'Valence band density of states'],
	[/^mu_klaassen_/, 'Unified mobility model'],
	[/^mu_n_/, 'Electron mobility'],
	[/^mu_p_/, 'Hole mobility'],
	[/^v_sat_n_/, 'Electron saturation velocity'],
	[/^v_sat_p_/, 'Hole saturation velocity'],
	[/^(C_auger|g)_/, 'Auger recombination'],
	[/^alpha_ii_/, 'Impact ionisation'],
	[/^fc_/, 'Free-carrier index and absorption'],
	[/^n_sellmeier_/, 'Refractive index formula'],
	[/^alpha_okada_/, 'Thermal expansion formula'],
	[/^(prony|G_prony|K_prony)_/, 'Viscoelastic series'],
	[/^(wlf|arrhenius)_/, 'Time-temperature shift'],
	[/^log10_/, 'Time-temperature shift'],
	[/^cure_/, 'Cure kinetics'],
	[/^dibenedetto_/, 'Glass transition against cure'],
];

const words = (s: string) => s.replace(/_/g, ' ').trim();

export interface Label { name: string; symbol: string; group: string; unit: string; param: boolean; family: string }
export function labelOf(prop: string): Label {
	const d = DEFS[prop];
	if (d) return { name: d[0], symbol: d[1], group: d[2], unit: d[3] ?? '', param: false, family: '' };
	const p = PARAMS.find(([re]) => re.test(prop));
	if (p) return { name: words(prop.replace(p[0], '')) || words(prop), symbol: words(prop.replace(p[0], '')), group: 'Other', unit: '', param: true, family: p[1] };
	const w = words(prop);
	return { name: w.charAt(0).toUpperCase() + w.slice(1), symbol: w, group: 'Other', unit: '', param: false, family: '' };
}
export const known = (prop: string): boolean => prop in DEFS || PARAMS.some(([re]) => re.test(prop));

/** Tensor components: these properties show one component at a time. */
export const TENSOR: ReadonlySet<string> = new Set(['C', 's_E', 'p_pe', 'r_eo', 'e_piezo', 'd_piezo']);

const DIRECTION: Record<string, string> = { o: 'ordinary', e: 'extraordinary', perp: 'perpendicular to c', par: 'parallel to c', iso: '', 'N/A': '' };
export function componentLabel(prop: string, c: string): string {
	if (/^(n|kappa|dndT)$/.test(prop)) { if (c === 'perp') return 'ordinary'; if (c === 'par') return 'extraordinary'; }
	return DIRECTION[c] ?? c;
}

/** Process classes in the order the words appear in the text: "thermal oxidation; evaporated Cr/Au" is a thermal oxide. */
const PROCESS: ReadonlyArray<[RegExp, string]> = [
	[/thermal(ly)? (oxid|grown)|(dry|wet)[ -]oxid/i, 'thermal oxide'],
	[/LPCVD|low[- ]pressure c/i, 'LPCVD'],
	[/PECVD|plasma[- ]enhanced|HDP|high[- ]density plasma/i, 'PECVD'],
	[/sputter/i, 'sputtered'],
	[/evaporat/i, 'evaporated'],
	[/\bALD\b|atomic[- ]layer/i, 'ALD'],
	[/epitax|MOCVD|\bMBE\b/i, 'epitaxial'],
	[/plat(ed|ing)|electrodepos|acid (sulfate )?bath|damascene|through-silicon via/i, 'plated'],
	[/roll(ed|ing)/i, 'rolled'],
	[/silicon-on-insulator|\bSOI\b|oxygen-implanted/i, 'silicon on insulator'],
	[/ion[- ]sliced|x-cut film|z-cut film|thin-film lithium/i, 'crystal film'],
	[/APCVD|\bCVD\b|TEOS|undoped silicate/i, 'other CVD'],
	[/sol[- ]gel/i, 'sol-gel'],
];
export function kindOf(form: string, process: string, group: string): string {
	if (form === 'plated') return 'plated';
	if (form === 'cured' || form === 'laminate') return form;
	const film = form.startsWith('film');
	let best = '', at = Infinity;
	for (const [re, k] of PROCESS) { const i = process.search(re); if (i >= 0 && i < at) { at = i; best = k; } }
	if (best && (film || form === 'N/A' || best === 'rolled')) return best;
	if (film) return 'film, process not stated';
	if (form === 'bulk' || form.startsWith('bulk') || form === 'wafer') {
		if (group === 'glass') return 'bulk glass';
		if (/polycryst|swaged|sinter|ceramic/i.test(process)) return 'bulk';
		if (group === 'crystal' || group === 'semiconductor' || /single crystal/i.test(process)) return 'crystal';
		return 'bulk';
	}
	return 'form not stated';
}

export const GROUP_LABEL: Record<string, string> = { metal: 'Metals', semiconductor: 'Semiconductors', crystal: 'Crystals', piezoelectric: 'Crystals', glass: 'Glasses', dielectric_film: 'Dielectric films', polymer: 'Polymers', ceramic: 'Ceramics', gas: 'Fluids', liquid: 'Fluids' };
