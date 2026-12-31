// SPDX-License-Identifier: GPL-3.0-or-later
// Models compared with a published value or a calculation (not with measured data, see ../measured): the numbers of every
// comparison that is made on the model as it opens. ./compared.json is written by scripts/compared-models.ts from the
// evaluation cases (reference, unit, limit) and a run of the browser smoke (computed value); nothing in it is typed.
// Pure. The hover card and the workbench show these rows; the smoke takes the recorded misses from them.
import data from './compared.json' with { type: 'json' };
import { fmt, fmtEng } from '../gfx/ticks.ts';
import { unitLabel } from '../gfx/units.ts';
import { solverLevelsOf } from './solver-levels.ts';

export interface ComparedRow {
	case: string;
	metric: string;
	/** what the reference is: `form` of the case reference */
	form: string;
	reference: number;
	unit: string;
	/** within the limit when one of the two holds; `after`: the limit is for the value of refined meshes */
	limit: { rel?: number; abs?: number; /** at least this, for an order of convergence */ min?: number; after?: string };
	/** counts for the result of the model */
	gated: boolean;
	computed: number;
	/** the calculation gives two bounds; `reference` is the one farther from the computed value */
	bounds?: [number, number];
	/** name and source of the compared quantity, for cases written for the library */
	label?: string;
	source?: string;
	/** computed in a finished run that differs from the model of the site; the browser smoke cannot repeat it */
	frozen?: true;
}
export interface ComparedModel { /** ISO date of the run */ date: string; rows: ComparedRow[] }
const MODELS = data as unknown as Record<string, ComparedModel>;
/** A model compared only with a solver whose values are not published has no rows; its table shows the levels (./solver-levels.ts). */
export function comparedOf(sim: string): ComparedModel | null {
	const s = solverLevelsOf(sim);
	return MODELS[sim] ?? (s?.metrics.length ? { date: s.date, rows: [] } : null);
}
export const COMPARED_IDS: readonly string[] = Object.keys(MODELS);

/** mesh: outside on the one mesh solved here, but the limit is for the value of refined meshes */
export type ComparedStatus = 'pass' | 'fail' | 'mesh' | 'info';
export const isWithin = (r: Pick<ComparedRow, 'reference' | 'limit' | 'computed' | 'bounds'>): boolean => {
	if (r.bounds) return r.computed >= r.bounds[0] && r.computed <= r.bounds[1];
	const d = Math.abs(r.computed - r.reference);
	return (r.limit.rel !== undefined && d <= r.limit.rel * Math.abs(r.reference)) || (r.limit.abs !== undefined && d <= r.limit.abs) || (r.limit.min !== undefined && r.computed >= r.limit.min);
};
export const statusOf = (r: ComparedRow): ComparedStatus => (!r.gated ? 'info' : isWithin(r) ? 'pass' : r.limit.after ? 'mesh' : 'fail');
export const STATUS_TEXT: Readonly<Record<ComparedStatus, { text: string; tag: string; tip: string }>> = {
	pass: { text: 'within limit', tag: 'pass', tip: '' },
	fail: { text: 'outside limit', tag: 'fail', tip: '' },
	mesh: { text: 'outside on this mesh', tag: 'warn', tip: 'The limit is for the value that refined meshes lead to. This is the value of the one mesh the model opens with' },
	info: { text: 'no limit', tag: 'info', tip: 'No limit was set before the result was known' },
};

/** What the reference is, as a heading. */
export const KIND: Readonly<Record<string, string>> = {
	paper_measured: 'Measured in the paper', paper_sim: "Not measured: the authors' own simulation", closed_form: 'Not measured: calculated with a formula',
	benchmark: 'Not measured: published benchmark value', solver_ref: 'Not measured: calculated with another solver',
};

/** Rows whose reference is something else than `form` says; the case file states it in words. */
const KIND_OF: Readonly<Record<string, Readonly<Record<string, string>>>> = { 'CP-43': { Z0_real: 'Not measured: design target of the authors' } };
export const kindOf = (r: Pick<ComparedRow, 'case' | 'metric' | 'form'>): string => KIND_OF[r.case]?.[r.metric] ?? KIND[r.form] ?? r.form;

const MODE = 'effective index', GROUP = 'group index';
/** Names of the compared quantities in plain words, per case. Every row needs one (test/compared.test.ts). */
const NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
	'AC-01': { p_over_rho_c: 'Largest pressure over that of a plane wave', p_over_rho_c_min: 'Smallest pressure over that of a plane wave' },
	'AC-02': { f_mode1: 'Frequency, mode 1', f_mode2: 'Frequency, mode 2', f_mode3: 'Frequency, mode 3', f_mode4: 'Frequency, mode 4', f_mode5: 'Frequency, mode 5', f_mode6: 'Frequency, mode 6', f_mode7: 'Frequency, mode 7', f_mode8: 'Frequency, mode 8', f_mode9: 'Frequency, mode 9', f_mode10: 'Frequency, mode 10' },
	'CP-06': { f1_short: 'First frequency, electrodes connected', f2_short: 'Second frequency, electrodes connected', f1_open: 'First frequency, electrodes open', f2_open: 'Second frequency, electrodes open' },
	'EM-61': { L_geom: 'Inductance', L_total_london: 'Inductance with superconducting films', L_kin: 'Kinetic inductance of the films' },
	'HT-61': { u_max: 'Largest value of the solution' },
	'PK-02': { cu_srr: 'Radial stress in the copper', cu_szz: 'Axial stress in the copper', si_szz: 'Axial stress in the silicon', rim_ur: 'Radial displacement of the rim', si_srr_2a: 'Radial stress in the silicon, two radii out', si_sphi_2a: 'Hoop stress in the silicon, two radii out' },
	'PK-05': { dT_mean: 'Mean temperature rise of the dies' },
	'PK-06': { w_curv: 'Curvature at the centre' },
	'PK-08': { R_bump: 'Thermal resistance per bump', R_1D: 'Thermal resistance per bump, formula without spreading' },
	'PK-09': { uz_pad_wide: 'Rise of the pad centre, wide pad', uz_ox_wide: 'Rise of the oxide at the rim, wide pad' },
	'PK-10': { dT_heater: 'Mean temperature rise of the heater, 1 mW' },
	'PK-11': { dT_heater: 'Mean temperature rise of the heater, 1 mW' },
	'RF-70': { 'sigma2d_back': 'Scattering width, back', 'sigma2d_fwd': 'Scattering width, forward', 'sigma2d_total': 'Total scattering width' },
	'SC-02': { 'J_0.1V': 'Current density, 0.1 V', 'J_0.2V': 'Current density, 0.2 V', 'J_0.3V': 'Current density, 0.3 V', 'J_0.4V': 'Current density, 0.4 V', 'J_0.5V': 'Current density, 0.5 V' },
	'TR-01': { 'pfr.C_L_over_C0': 'Outlet concentration, plug flow', 'danckwerts.C_L_over_C0_Pe1': 'Outlet concentration, Peclet number 1', 'danckwerts.C_0_over_C0_Pe1': 'Inlet concentration, Peclet number 1', 'danckwerts.C_L_over_C0_Pe10': 'Outlet concentration, Peclet number 10', 'danckwerts.C_0_over_C0_Pe10': 'Inlet concentration, Peclet number 10', 'danckwerts.C_L_over_C0_Pe100': 'Outlet concentration, Peclet number 100', 'danckwerts.C_0_over_C0_Pe100': 'Inlet concentration, Peclet number 100' },
	'TR-61': { L2_error_rate_Q1_global_refinement: 'Order of convergence of the solution, linear elements', H1_error_rate_Q2_global_refinement: 'Order of convergence of the gradient, quadratic elements', L2_error_Q1_16384_cells: 'Remaining error, linear elements, 16384 cells', L2_error_Q2_16384_cells: 'Remaining error, quadratic elements, 16384 cells' },
	'WO-05': { f1: 'Frequency, resonance 1', Q1: 'Quality factor, resonance 1', meep_f1: 'Frequency, resonance 1, time-domain solver', meep_Q1: 'Quality factor, resonance 1, time-domain solver', f2: 'Frequency, resonance 2', Q2: 'Quality factor, resonance 2', meep_f2: 'Frequency, resonance 2, time-domain solver', meep_Q2: 'Quality factor, resonance 2, time-domain solver', f3: 'Frequency, resonance 3', Q3: 'Quality factor, resonance 3', meep_f3: 'Frequency, resonance 3, time-domain solver', meep_Q3: 'Quality factor, resonance 3, time-domain solver' },
	'WO-70': { 'sigma2d_back_0': 'Scattering width, back, 1.3 um', 'sigma2d_fwd_0': 'Scattering width, forward, 1.3 um', 'sigma2d_total_0': 'Total scattering width, 1.3 um', 'sigma2d_back_1': 'Scattering width, back, 1.55 um', 'sigma2d_fwd_1': 'Scattering width, forward, 1.55 um', 'sigma2d_total_1': 'Total scattering width, 1.55 um', 'sigma2d_back_2': 'Scattering width, back, 1.8 um', 'sigma2d_fwd_2': 'Scattering width, forward, 1.8 um', 'sigma2d_total_2': 'Total scattering width, 1.8 um' },
	'WO-71': { 'S11_abs.l1300': 'Reflected amplitude, straight, 1.3 um', 'S21_abs.l1300': 'Transmitted amplitude, straight, 1.3 um', 'S11_11_abs.l1300': 'Reflected amplitude, oblique, 1.3 um', 'S21_11_abs.l1300': 'Transmitted amplitude, oblique, 1.3 um', 'S11_abs.l1450': 'Reflected amplitude, straight, 1.45 um', 'S21_abs.l1450': 'Transmitted amplitude, straight, 1.45 um', 'S11_11_abs.l1450': 'Reflected amplitude, oblique, 1.45 um', 'S21_11_abs.l1450': 'Transmitted amplitude, oblique, 1.45 um', 'S11_abs.l1550': 'Reflected amplitude, straight, 1.55 um', 'S21_abs.l1550': 'Transmitted amplitude, straight, 1.55 um', 'S11_11_abs.l1550': 'Reflected amplitude, oblique, 1.55 um', 'S21_11_abs.l1550': 'Transmitted amplitude, oblique, 1.55 um', 'S11_abs.l1700': 'Reflected amplitude, straight, 1.7 um', 'S21_abs.l1700': 'Transmitted amplitude, straight, 1.7 um', 'S11_11_abs.l1700': 'Reflected amplitude, oblique, 1.7 um', 'S21_11_abs.l1700': 'Transmitted amplitude, oblique, 1.7 um', 'S11_abs.l1850': 'Reflected amplitude, straight, 1.85 um', 'S21_abs.l1850': 'Transmitted amplitude, straight, 1.85 um', 'S11_11_abs.l1850': 'Reflected amplitude, oblique, 1.85 um', 'S21_11_abs.l1850': 'Transmitted amplitude, oblique, 1.85 um', R_quarter_wave: 'Reflectance at the design wavelength' },
	'WO-72': { 'S11_abs.l1500': 'Reflected amplitude, 1.5 um', 'S21_abs.l1500': 'Amplitude to the upper output, 1.5 um', 'S11_abs.l1550': 'Reflected amplitude, 1.55 um', 'S21_abs.l1550': 'Amplitude to the upper output, 1.55 um', 'S11_abs.l1600': 'Reflected amplitude, 1.6 um', 'S21_abs.l1600': 'Amplitude to the upper output, 1.6 um' },
	'WO-73': { 'lam24.L0': 'Resonance wavelength, order 24', 'lam24_iso.L0': 'Resonance wavelength, order 24, against the ring alone', 'drop24.L0': 'Power dropped at the resonance, order 24', 'Q24.L0': 'Loaded quality factor, order 24', 'Qhm24.L0': 'Loaded quality factor from the half width, order 24', 'lam23.L0': 'Resonance wavelength, order 23', 'lam23_iso.L0': 'Resonance wavelength, order 23, against the ring alone', 'drop23.L0': 'Power dropped at the resonance, order 23', 'Q23.L0': 'Loaded quality factor, order 23', 'Qhm23.L0': 'Loaded quality factor from the half width, order 23', 'fsr.L0': 'Free spectral range' },
	'WO-74': { neff_1_0: `Input guide, ${MODE}`, up_1540: 'Power sent upwards, 1540 nm', up_1550: 'Power sent upwards, 1550 nm', up_1570: 'Power sent upwards, 1570 nm', up_1600: 'Power sent upwards, 1600 nm', up_1610: 'Power sent upwards, 1610 nm' },
	'WO-85': { loss90_te_R1p0: 'Loss of a 90 deg bend, TE, radius 1 um', loss90_te_R1p25: 'Loss of a 90 deg bend, TE, radius 1.25 um', loss90_te_R1p5: 'Loss of a 90 deg bend, TE, radius 1.5 um', loss90_te_R2p0: 'Loss of a 90 deg bend, TE, radius 2 um', loss90_tm_R2p0: 'Loss of a 90 deg bend, TM, radius 2 um', loss90_tm_R3p0: 'Loss of a 90 deg bend, TM, radius 3 um', loss90_tm_R5p0: 'Loss of a 90 deg bend, TM, radius 5 um', loss90_tm_R7p5: 'Loss of a 90 deg bend, TM, radius 7.5 um', loss90_tm_R10p0: 'Loss of a 90 deg bend, TM, radius 10 um' },
	'WO-86': { VpiL_0: 'Half-wave voltage times length, push-pull', dneffdV_0: 'Change of the effective index per volt', neff_0: `TE0 ${MODE}` },
	'WO-88': { neff_0: `Slot mode, ${MODE}` },
	'WO-89': { ng_0: `TE0 ${GROUP}` },
	'WO-90': { gap_lower: 'Lower edge of the band gap', gap_upper: 'Upper edge of the band gap', pwe_limit_lower: 'Lower edge of the band gap, plane waves', pwe_limit_upper: 'Upper edge of the band gap, plane waves' },
	'WO-91': { band3_X: 'Band 3 at X', band8_X: 'Band 8 at X', band3_M: 'Band 3 at M', band8_M: 'Band 8 at M' },
	'WO-92': { r_abs: 'Reflected amplitude', tau_abs: 'Transmitted amplitude' },
	'WO-93': { gap_lower: 'Lower edge of the band gap', gap_upper: 'Upper edge of the band gap' },
	'CP-02': { sigma_zz_A: 'Axial stress at point A' },
	'CP-03': { T_center: 'Temperature at the centre', T_surface: 'Temperature at the surface' },
	'CP-21': { sigma_yy_D: 'Stress just outside the hot spot' },
	'CP-43': { VpiL_push_pull: 'Half-wave voltage times length, push-pull', n_g_optical: 'Group index of the guided mode', Z0_real: 'Line impedance', VpiL_measured: 'Half-wave voltage times length, fabricated device' },
	'EM-01': { C_per_m: 'Capacitance per length', L_per_m: 'Inductance per length', Z0: 'Line impedance' },
	'EM-02': { C_aa: 'Self capacitance, sphere a', C_bb: 'Self capacitance, sphere b', C_ab: 'Mutual capacitance' },
	'EM-03': { M_ab_filament_exact: 'Mutual inductance', M_ab: 'Mutual inductance, small-loop formula', L_aa: 'Self inductance, ring a', L_bb: 'Self inductance, ring b' },
	'EM-04': { B_center: 'Flux density at the centre', Bz_probe: 'Axial flux density off the axis', Br_probe: 'Radial flux density off the axis' },
	'EM-05': { By_center_re: 'Flux density in the bore, part in phase', By_center_im: 'Flux density in the bore, part a quarter period off', loss_per_length: 'Loss per length' },
	'HT-01': { T_E: 'Temperature at point E', T_E_nafems: 'Temperature at point E, printed value' },
	'HT-02': { 'T_x0.08_t32': 'Temperature 0.08 m from the cold end, 32 s', T_C_nafems: 'Same point, printed value' },
	'HT-03': { 'T_B.k55.6.sigma_codata': 'Temperature at end B', T_B_nafems: 'Temperature at end B, printed value' },
	'HT-04': { 'T_x0.0223_t2000': 'Temperature 0.0223 m deep, 2000 s', 'T_x0.0859_t2000': 'Temperature 0.0859 m deep, 2000 s', 'T_x0.1866_t2000': 'Temperature 0.1866 m deep, 2000 s', 'T_x0.3462_t2000': 'Temperature 0.3462 m deep, 2000 s' },
	'PK-01': { cu_srr: 'Radial stress in the copper', cu_szz: 'Axial stress in the copper', si_srr_2a: 'Radial stress in the silicon, two radii out', si_sphi_2a: 'Hoop stress in the silicon, two radii out', rim_ur: 'Radial displacement of the rim' },
	'PK-03': { L_per_m: 'Inductance per length', C_per_m: 'Capacitance per length', Z0: 'Line impedance' },
	'PK-04': { L_per_m: 'Inductance per length', C_per_m: 'Capacitance per length', Z0: 'Line impedance' },
	'PK-07': { L_per_m: 'Inductance per length', L_per_m_hj: 'Inductance per length, formula', C_per_m: 'Capacitance per length, formula', Z0: 'Line impedance, formula' },
	'RF-01': {},
	'RF-02': { fc_TE10: 'Cutoff frequency TE10', fc_TE20: 'Cutoff frequency TE20', fc_TE01: 'Cutoff frequency TE01' },
	'RF-03': { Z0_anisotropic: 'Line impedance' },
	'RF-21': { f_TM010: 'Frequency TM010', f_TE111: 'Frequency TE111', f_TM011: 'Frequency TM011', f_TM110: 'Frequency TM110', f_TE211: 'Frequency TE211', f_TE011: 'Frequency TE011', Q_dielectric: 'Quality factor from dielectric loss' },
	'RF-62': { C_per_length: 'Capacitance per length', Z0: 'Line impedance' },
	'SC-01': { 'E_max_PB_0V.epsr11.7': 'Peak field without a voltage' },
	'SM-01': { syy_hole_side: 'Stress at the hole on the load axis', ux_at_L_0: 'Displacement along x at the side edge', uy_at_0_L: 'Displacement along y at the top edge' },
	'SM-02': { sigma_yy_D: 'Stress at point D' },
	'SM-22': { sigma_yy_D: 'Stress at point D' },
	'SM-21': { DX_A: 'Radial displacement at A', DX_B: 'Radial displacement at B', DX_D: 'Displacement along x at D', DY_D: 'Displacement along y at D', DX_F: 'Displacement along x at F', SIXX_A: 'Radial stress at A', SIYY_A: 'Hoop stress at A' },
	'WO-01': { neff_TE0: `TE0 ${MODE}`, neff_TM0: `TM0 ${MODE}` },
	'WO-41': { n_eff_A: `First mode, ${MODE}`, n_eff_C: `First mode, ${MODE}` },
	'WO-65': { n_eff_TE0: `TE0 ${MODE}`, ng_energy: `TE0 ${GROUP}` },
	'WO-80': { neff_0: `Plasmon ${MODE}`, kappaEff_0: 'Plasmon index, imaginary part (loss)', Lprop_0: 'Propagation length' },
	'WO-81': { neff_0: `Guided mode, ${MODE}`, kappaEff_0: 'Guided mode index, imaginary part (leakage)' },
	'WO-82': { neff_0: `TE0 ${MODE}`, ng_0: `TE0 ${GROUP}`, teFraction_0: 'TE0 polarization fraction', neff_tidy3d: `TE0 ${MODE}, second solver`, ng_tidy3d: `TE0 ${GROUP}, second solver`, teFraction_tidy3d: 'TE0 polarization fraction, second solver' },
	'WO-83': { neff_0: `TE0 ${MODE}`, ng_0: `TE0 ${GROUP}`, teFraction_0: 'TE0 polarization fraction', neff_tidy3d: `TE0 ${MODE}, second solver`, ng_tidy3d: `TE0 ${GROUP}, second solver`, teFraction_tidy3d: 'TE0 polarization fraction, second solver' },
	'WO-84': { neff_0: `Even mode, ${MODE}`, neff_1: `Odd mode, ${MODE}` },
};
export const nameOf = (r: Pick<ComparedRow, 'case' | 'metric' | 'label'>): string | null => r.label ?? NAMES[r.case]?.[r.metric] ?? null;

/** Unit in which a row is shown, with the prefix of the reference, and the factor to it. */
function unitOf(r: ComparedRow): { unit: string; scale: number } {
	const [base, per] = r.unit.split('/', 2) as [string, string?], root = /^ohm$/i.test(base) ? 'Ohm' : base;
	const e = fmtEng(r.reference, root, 15), k = r.reference !== 0 ? Number(e.num) / r.reference : 1;
	const unit = unitLabel(e.unit + (per !== undefined ? `/${per}` : ''));
	return { unit, scale: k };
}

/** Texts of one row: both values with the prefix of the reference and with enough digits to show their difference. */
export function shownRow(r: ComparedRow): { label: string; reference: string; computed: string; unit: string; error: string; limit: string } {
	const { unit, scale: k } = unitOf(r);
	const rel = r.reference !== 0 ? (r.computed - r.reference) / Math.abs(r.reference) : null;
	const n = rel ? Math.min(10, Math.max(4, Math.ceil(-Math.log10(Math.abs(rel))) + 2)) : 5;
	const limit = [...(r.limit.rel !== undefined ? [`${fmt(100 * r.limit.rel)} %`] : []), ...(r.limit.abs !== undefined ? [unit ? `${fmt(k * r.limit.abs)} ${unit}` : `${fmt(r.limit.abs)} abs.`] : []), ...(r.limit.min !== undefined ? [`at least ${fmt(r.limit.min)}`] : [])].join(' or ') || (r.bounds ? 'between the bounds' : '');
	return { label: nameOf(r) ?? '', reference: r.bounds ? r.bounds.map((b) => fmt(k * b, n)).join(' to ') : fmt(k * r.reference, n), computed: fmt(k * r.computed, n), unit, error: rel === null ? 'N/A' : `${rel > 0 ? '+' : ''}${fmt(100 * rel, 3)}`, limit };
}

/** How far off a difference of two temperatures ("dT_...") is, in its unit, when its limit is absolute only; null for any other value. */
export function diffOf(r: ComparedRow): { value: number; unit: string } | null {
	if (!/^dT(_|$)/.test(r.metric) || !/^(m?K|degC)$/.test(r.unit) || !r.gated || r.bounds || r.limit.abs === undefined || r.limit.rel !== undefined || r.limit.min !== undefined) return null;
	const { unit, scale } = unitOf(r);
	return { value: scale * (r.computed - r.reference), unit };
}

/** What the card adds to the result word when the mesh the model opens with is outside a limit that is for refined meshes. */
export function meshTip(sim: string, status: string): string | null {
	const rows = (comparedOf(sim)?.rows ?? []).filter((r) => r.gated), s = rows.map(statusOf), n = (x: ComparedStatus) => s.filter((y) => y === x).length;
	if (!n('mesh') || n('fail')) return null;
	if (status === 'pass') {
		const off = Math.max(...rows.filter((r) => r.reference !== 0).map((r) => Math.abs(r.computed / r.reference - 1)));
		return `Every graded value is within its limit with refined meshes. On the mesh the model opens with: ${n('pass')} of ${s.length}${Number.isFinite(off) ? `, up to ${fmt(100 * off, 2)} % off` : ''}`;
	}
	return status === 'fail' ? 'At least one graded value is outside its limit on the finest mesh of the recorded run' : null;
}

// ------------------------------------------------------------------------------------------------- recorded misses
/** Largest relative difference between a value of the smoke and the recorded one that counts as the same value. The same
 *  build gave the same digits here and on the CI runner (17 values compared, 2026-12-26); this leaves room for the last
 *  digits of another browser or processor. */
export const REPEAT = 1e-6;
export type MissVerdict = { known: true; text: string } | { known: false; text: string } | null;
/**
 * A graded value of the smoke against the recorded misses. null: nothing to say. known: outside the limit as recorded.
 * Otherwise a fault: a new miss, a recorded miss with another value, one that is within its limit now, or no number.
 */
export function judgeMiss(sim: string, x: { case: string; metric: string; reference: number; unit: string; within: boolean; value: number }, model: ComparedModel | null = comparedOf(sim)): MissVerdict {
	const rec = model?.rows.find((r) => r.case === x.case && r.metric === x.metric && r.reference === x.reference && statusOf(r) === 'fail');
	const what = `${x.case} ${x.metric}`, now = `${x.value} against ${x.reference} ${x.unit}`, again = 'run scripts/compared-models.ts and correct the result in the catalog';
	if (!Number.isFinite(x.value)) return { known: false, text: `${what} is not a number` };
	if (rec && !Number.isFinite(rec.computed)) return { known: false, text: `recorded miss without a number: ${what}; ${again}` };
	if (!rec) return x.within ? null : { known: false, text: `new miss: ${what} is ${now}, outside its limit` };
	if (x.within) return { known: false, text: `recorded miss now passes: ${what} is ${now}, within its limit (recorded ${rec.computed}); ${again}` };
	if (Math.abs(x.value - rec.computed) > REPEAT * Math.abs(rec.computed)) return { known: false, text: `recorded miss has moved: ${what} is ${now}, recorded ${rec.computed} (largest relative difference ${REPEAT}); find out why, then ${again}` };
	return { known: true, text: `${what}: ${now}, as recorded` };
}
/** Recorded misses of a model that the smoke did not compare: they must not disappear without a word. A value of a case
 *  that is pending does not count as compared, because nothing judges it. */
export const missesNotSeen = (sim: string, seen: ReadonlyArray<{ case: string; metric: string; casePending?: boolean }>, model: ComparedModel | null = comparedOf(sim)): string[] =>
	(model?.rows ?? []).filter((r) => !r.frozen && statusOf(r) === 'fail').flatMap((r) => {
		const x = seen.filter((y) => y.case === r.case && y.metric === r.metric);
		return x.some((y) => !y.casePending) ? [] : [`recorded miss not compared: ${r.case} ${r.metric}${x.length ? ', its case is pending' : ''}`];
	});
