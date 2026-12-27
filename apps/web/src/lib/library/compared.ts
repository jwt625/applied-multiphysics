// SPDX-License-Identifier: GPL-3.0-or-later
// Models compared with a published value or a calculation (not with measured data, see ../measured): the numbers of every
// comparison that is made on the model as it opens. ./compared.json is written by scripts/compared-models.ts from the
// evaluation cases (reference, unit, limit) and a run of the browser smoke (computed value); nothing in it is typed.
// Pure. The hover card and the workbench show these rows; the smoke takes the recorded misses from them.
import data from './compared.json' with { type: 'json' };
import { fmt, fmtEng } from '../gfx/ticks.ts';
import { unitLabel } from '../gfx/units.ts';

export interface ComparedRow {
	case: string;
	metric: string;
	/** what the reference is: `form` of the case reference */
	form: string;
	reference: number;
	unit: string;
	/** within the limit when one of the two holds; `after`: the limit is for the value of refined meshes */
	limit: { rel?: number; abs?: number; after?: string };
	/** counts for the result of the model */
	gated: boolean;
	computed: number;
}
export interface ComparedModel { /** ISO date of the run */ date: string; rows: ComparedRow[] }
const MODELS = data as Record<string, ComparedModel>;
export const comparedOf = (sim: string): ComparedModel | null => MODELS[sim] ?? null;
export const COMPARED_IDS: readonly string[] = Object.keys(MODELS);

/** mesh: outside on the one mesh solved here, but the limit is for the value of refined meshes */
export type ComparedStatus = 'pass' | 'fail' | 'mesh' | 'info';
export const isWithin = (r: Pick<ComparedRow, 'reference' | 'limit' | 'computed'>): boolean => {
	const d = Math.abs(r.computed - r.reference);
	return (r.limit.rel !== undefined && d <= r.limit.rel * Math.abs(r.reference)) || (r.limit.abs !== undefined && d <= r.limit.abs);
};
export const statusOf = (r: ComparedRow): ComparedStatus => (!r.gated ? 'info' : isWithin(r) ? 'pass' : r.limit.after ? 'mesh' : 'fail');
export const STATUS_TEXT: Readonly<Record<ComparedStatus, { text: string; tag: string; tip: string }>> = {
	pass: { text: 'within limit', tag: 'pass', tip: '' },
	fail: { text: 'outside limit', tag: 'fail', tip: '' },
	mesh: { text: 'outside on this mesh', tag: 'warn', tip: 'The limit is for the value that refined meshes lead to. This is the value of the one mesh the model opens with' },
	info: { text: 'not graded', tag: 'info', tip: 'Shown for information, does not count' },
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
	'RF-21': { f_TM010: 'Frequency TM010', f_TE111: 'Frequency TE111', f_TM011: 'Frequency TM011', f_TM110: 'Frequency TM110', f_TE211: 'Frequency TE211', f_TE011: 'Frequency TE011' },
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
export const nameOf = (r: Pick<ComparedRow, 'case' | 'metric'>): string | null => NAMES[r.case]?.[r.metric] ?? null;

/** Texts of one row: both values with the prefix of the reference and with enough digits to show their difference. */
export function shownRow(r: ComparedRow): { label: string; reference: string; computed: string; unit: string; error: string; limit: string } {
	const [base, per] = r.unit.split('/', 2) as [string, string?], root = /^ohm$/i.test(base) ? 'Ohm' : base;
	const e = fmtEng(r.reference, root, 15), k = r.reference !== 0 ? Number(e.num) / r.reference : 1;
	const rel = r.reference !== 0 ? (r.computed - r.reference) / Math.abs(r.reference) : null;
	const n = rel ? Math.min(10, Math.max(4, Math.ceil(-Math.log10(Math.abs(rel))) + 2)) : 5;
	const unit = unitLabel(e.unit + (per !== undefined ? `/${per}` : ''));
	const limit = [...(r.limit.rel !== undefined ? [`${fmt(100 * r.limit.rel)} %`] : []), ...(r.limit.abs !== undefined ? [unit ? `${fmt(k * r.limit.abs)} ${unit}` : `${fmt(r.limit.abs)} abs.`] : [])].join(' or ');
	return { label: nameOf(r) ?? '', reference: fmt(k * r.reference, n), computed: fmt(k * r.computed, n), unit, error: rel === null ? 'N/A' : `${rel > 0 ? '+' : ''}${fmt(100 * rel, 3)}`, limit };
}

/** Graded values outside their limit on the mesh the model opens with, while refined meshes bring every one within it. */
const missOnMesh = (sim: string): ComparedRow[] => {
	const rows = (comparedOf(sim)?.rows ?? []).filter((r) => r.gated);
	return rows.some((r) => statusOf(r) === 'fail') ? [] : rows.filter((r) => statusOf(r) === 'mesh');
};
/** The result word needs an addition: a visitor who solves the model as it opens does not get a value within the limit. */
export const needsRefined = (sim: string): boolean => missOnMesh(sim).length > 0;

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

/** Rows the hover card shows: the graded values outside their limit, of a model that is recorded as outside. */
export const cardRows = (sim: string, status: string): ComparedRow[] => (status === 'fail' ? (comparedOf(sim)?.rows ?? []).filter((r) => ['fail', 'mesh'].includes(statusOf(r))) : []);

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
	(model?.rows ?? []).filter((r) => statusOf(r) === 'fail').flatMap((r) => {
		const x = seen.filter((y) => y.case === r.case && y.metric === r.metric);
		return x.some((y) => !y.casePending) ? [] : [`recorded miss not compared: ${r.case} ${r.metric}${x.length ? ', its case is pending' : ''}`];
	});
